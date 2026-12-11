import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const inputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(4000),
  model: z.string().trim().min(1).max(200),
  dueAt: z.string().datetime({ offset: true }),
  repeatMinutes: z.number().int().min(5).max(525600).optional()
}).strict();
const jobSchema = inputSchema.extend({ id: z.string().uuid(), completedAt: z.string().optional(), cancelledAt: z.string().optional() });
const eventSchema = z.object({ jobId: z.string().uuid(), at: z.string(), status: z.enum(['completed', 'failed', 'cancelled']), result: z.string().max(4000) });
export type AiJob = z.infer<typeof jobSchema>;
export type AiJobEvent = z.infer<typeof eventSchema>;

/** Runs explicitly scheduled prompts and keeps bounded, durable execution history. */
export class BackgroundAiScheduler {
  private jobs: AiJob[] = [];
  private history: AiJobEvent[] = [];
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly active = new Map<string, AbortController>();

  constructor(private readonly filePath: string,
    private readonly execute: (job: AiJob, signal: AbortSignal) => Promise<string>,
    private readonly onResult: (event: AiJobEvent, job: AiJob) => void) {
    try {
      const data = z.object({ jobs: z.array(jobSchema), history: z.array(eventSchema) }).parse(JSON.parse(fs.readFileSync(filePath, 'utf8')));
      this.jobs = data.jobs;
      this.history = data.history.slice(-500);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw new Error('Unable to load scheduled AI jobs', { cause: error });
    }
  }

  list(): AiJob[] { return this.jobs.map(job => ({ ...job })); }
  events(): AiJobEvent[] { return this.history.map(event => ({ ...event })); }

  add(value: unknown): AiJob {
    const input = inputSchema.parse(value);
    const job: AiJob = { ...input, id: randomUUID() };
    this.jobs.push(job);
    this.persist();
    this.plan();
    return { ...job };
  }

  cancel(id: string): boolean {
    const job = this.jobs.find(item => item.id === id && !item.cancelledAt && !item.completedAt);
    if (!job) return false;
    job.cancelledAt = new Date().toISOString();
    this.active.get(id)?.abort();
    this.history.push({ jobId: id, at: job.cancelledAt, status: 'cancelled', result: 'Cancelled by user' });
    this.history = this.history.slice(-500);
    this.persist();
    this.plan();
    return true;
  }

  start(): void { this.running = true; this.plan(); }
  stop(): void {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    for (const controller of this.active.values()) controller.abort();
    this.active.clear();
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const temp = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ jobs: this.jobs, history: this.history }), { mode: 0o600 });
    fs.renameSync(temp, this.filePath);
  }

  private plan(): void {
    if (this.timer) clearTimeout(this.timer);
    if (!this.running) return;
    const next = this.jobs.filter(job => !job.completedAt && !job.cancelledAt && !this.active.has(job.id)).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0];
    if (!next) return;
    const delay = Math.min(Math.max(Date.parse(next.dueAt) - Date.now(), 0), 2_147_483_647);
    this.timer = setTimeout(() => { void this.fire(); }, delay);
    this.timer.unref();
  }

  private async fire(): Promise<void> {
    if (!this.running) return;
    const now = Date.now();
    const due = this.jobs.filter(job => !job.completedAt && !job.cancelledAt && !this.active.has(job.id) && Date.parse(job.dueAt) <= now);
    for (const job of due) {
      const controller = new AbortController();
      this.active.set(job.id, controller);
      const timeout = setTimeout(() => controller.abort(), 60_000);
      timeout.unref();
      let status: AiJobEvent['status'] = 'completed';
      let result = '';
      try { result = (await this.execute({ ...job }, controller.signal)).slice(0, 4000); }
      catch (error) { status = controller.signal.aborted ? 'cancelled' : 'failed'; result = error instanceof Error ? error.message.slice(0, 4000) : String(error).slice(0, 4000); }
      finally { clearTimeout(timeout); this.active.delete(job.id); }
      if (job.cancelledAt || !this.running) { this.plan(); continue; }
      const firedAt = new Date().toISOString();
      if (job.repeatMinutes) {
        const interval = job.repeatMinutes * 60_000;
        const cycles = Math.floor((Date.now() - Date.parse(job.dueAt)) / interval) + 1;
        job.dueAt = new Date(Date.parse(job.dueAt) + cycles * interval).toISOString();
      } else job.completedAt = firedAt;
      const event = { jobId: job.id, at: firedAt, status, result };
      this.history.push(event);
      this.history = this.history.slice(-500);
      this.persist();
      this.onResult({ ...event }, { ...job });
      this.plan();
    }
    this.plan();
  }
}
