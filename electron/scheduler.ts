import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

export const reminderInput = z.object({
  title: z.string().trim().min(1).max(200),
  dueAt: z.string().datetime({ offset: true }),
  repeatMinutes: z.number().int().min(1).max(525600).optional(),
});
export type Reminder = z.infer<typeof reminderInput> & { id: string; completedAt?: string; cancelledAt?: string; paused?: boolean };
export type ReminderEvent = { reminder: Reminder; firedAt: string };

/** Persists reminder deadlines and resumes pending work after restart. */
export class ReminderScheduler {
  private reminders: Reminder[] = [];
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly filePath: string, private readonly onDue: (event: ReminderEvent) => void) {
    this.load();
  }

  private load(): void {
    try {
      const parsed = z.array(reminderInput.extend({ id: z.string().uuid(), completedAt: z.string().optional(), cancelledAt: z.string().optional(), paused: z.boolean().optional() })).parse(JSON.parse(fs.readFileSync(this.filePath, 'utf8')));
      this.reminders = parsed;
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return;
      throw new Error('Unable to load reminder history', { cause: error });
    }
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(this.reminders), { mode: 0o600 });
    fs.renameSync(tempPath, this.filePath);
  }

  list(): Reminder[] { return this.reminders.map(reminder => ({ ...reminder })); }

  add(value: unknown): Reminder {
    const input = reminderInput.parse(value);
    const reminder = { ...input, id: randomUUID() };
    this.reminders.push(reminder);
    this.persist();
    this.plan();
    return { ...reminder };
  }

  cancel(id: string): boolean {
    const reminder = this.reminders.find(item => item.id === id && !item.cancelledAt && !item.completedAt);
    if (!reminder) return false;
    reminder.cancelledAt = new Date().toISOString();
    this.persist();
    this.plan();
    return true;
  }

  setPaused(id: string, paused: boolean): boolean {
    const reminder = this.reminders.find(item => item.id === id && !item.cancelledAt && !item.completedAt);
    if (!reminder) return false;
    reminder.paused = paused;
    this.persist();
    this.plan();
    return true;
  }

  start(): void { this.running = true; this.plan(); }
  stop(): void { this.running = false; if (this.timer) clearTimeout(this.timer); this.timer = undefined; }

  private plan(): void {
    if (this.timer) clearTimeout(this.timer);
    if (!this.running) return;
    const next = this.reminders.filter(item => !item.completedAt && !item.cancelledAt && !item.paused).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0];
    if (!next) return;
    const delay = Math.min(Math.max(Date.parse(next.dueAt) - Date.now(), 0), 2_147_483_647);
    this.timer = setTimeout(() => this.fire(), delay);
    this.timer.unref();
  }

  private fire(): void {
    const now = Date.now();
    const due = this.reminders.filter(item => !item.completedAt && !item.cancelledAt && !item.paused && Date.parse(item.dueAt) <= now);
    for (const reminder of due) {
      const firedAt = new Date(now).toISOString();
      if (reminder.repeatMinutes) {
        const interval = reminder.repeatMinutes * 60_000;
        const cycles = Math.floor((now - Date.parse(reminder.dueAt)) / interval) + 1;
        reminder.dueAt = new Date(Date.parse(reminder.dueAt) + cycles * interval).toISOString();
      } else {
        reminder.completedAt = firedAt;
      }
      this.persist();
      this.onDue({ reminder: { ...reminder }, firedAt });
    }
    this.plan();
  }
}
