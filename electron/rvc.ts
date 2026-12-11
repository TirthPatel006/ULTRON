import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { z } from 'zod';

export const rvcConfigSchema = z.object({
  enabled: z.boolean().default(false), modelId: z.string().max(100).default(''),
  pitch: z.number().int().min(-12).max(12).default(0),
  device: z.enum(['auto', 'cuda:0', 'cpu']).default('auto'),
  strength: z.number().min(0).max(1).default(0.5),
  python: z.string().max(500).default('')
});
export type RvcConfig = z.infer<typeof rvcConfigSchema>;
export type RvcModel = { id: string; name: string; hasIndex: boolean };
type Audio = { pcm: string; sampleRate: number };

export class RvcEngine {
  private child?: ChildProcessWithoutNullStreams;
  private pending = new Map<number, { resolve: (audio: Audio) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
  private sequence = 0;
  private activeKey = '';
  private config: RvcConfig = rvcConfigSchema.parse({});
  constructor(private readonly modelDirectory: string, private readonly workerPath: string) {
    fs.mkdirSync(modelDirectory, { recursive: true });
  }
  configure(input: unknown): RvcConfig {
    const next = rvcConfigSchema.parse(input);
    if (JSON.stringify(next) !== JSON.stringify(this.config)) this.stop();
    this.config = next;
    return next;
  }
  settings(): RvcConfig { return { ...this.config }; }
  models(): RvcModel[] {
    return fs.readdirSync(this.modelDirectory, { withFileTypes: true }).filter(entry => entry.isDirectory()).flatMap(entry => {
      const directory = path.join(this.modelDirectory, entry.name);
      const files = fs.readdirSync(directory);
      return files.some(file => file.endsWith('.pth')) ? [{ id: entry.name, name: entry.name, hasIndex: files.some(file => file.endsWith('.index')) }] : [];
    });
  }
  importModel(modelFile: string, indexFile?: string): RvcModel {
    const source = fs.statSync(modelFile);
    if (!source.isFile() || path.extname(modelFile).toLowerCase() !== '.pth' || source.size < 1024 || source.size > 1024 ** 3) throw new Error('Choose a valid .pth model under 1 GB.');
    if (indexFile) {
      const index = fs.statSync(indexFile);
      if (!index.isFile() || path.extname(indexFile).toLowerCase() !== '.index' || index.size > 1024 ** 3) throw new Error('Choose a valid .index file under 1 GB.');
    }
    const name = path.basename(modelFile, '.pth').replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 70) || 'Voice';
    const id = `${name}-${Date.now().toString(36)}`;
    const destination = path.join(this.modelDirectory, id);
    fs.mkdirSync(destination);
    fs.copyFileSync(modelFile, path.join(destination, 'voice.pth'), fs.constants.COPYFILE_EXCL);
    if (indexFile) fs.copyFileSync(indexFile, path.join(destination, 'voice.index'), fs.constants.COPYFILE_EXCL);
    return { id, name, hasIndex: Boolean(indexFile) };
  }
  private modelPaths(): { model: string; index: string } {
    if (!/^[a-zA-Z0-9 _-]{1,100}$/.test(this.config.modelId)) throw new Error('Select an imported RVC model.');
    const directory = path.join(this.modelDirectory, this.config.modelId);
    if (!fs.statSync(directory).isDirectory()) throw new Error('RVC model is unavailable.');
    const model = path.join(directory, 'voice.pth');
    if (!fs.existsSync(model)) throw new Error('RVC model is unavailable.');
    const index = path.join(directory, 'voice.index');
    return { model, index: fs.existsSync(index) ? index : '' };
  }
  async convert(audio: Audio): Promise<Audio> {
    if (!this.config.enabled || !this.config.modelId) return audio;
    const bytes = Buffer.from(audio.pcm, 'base64');
    if (bytes.length < 2 || bytes.length % 2 || bytes.length > 24000 * 2 * 4 || audio.sampleRate !== 24000) throw new Error('Invalid Gemini PCM chunk.');
    const paths = this.modelPaths();
    const key = JSON.stringify({ ...this.config, paths });
    if (!this.child || key !== this.activeKey) this.startWorker(key, paths);
    const id = ++this.sequence;
    return new Promise<Audio>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('RVC conversion timed out.')); this.stop(); }, 15_000);
      this.pending.set(id, { resolve, reject, timer });
      this.child!.stdin.write(JSON.stringify({ id, pcm: audio.pcm, sampleRate: audio.sampleRate }) + '\n');
    });
  }
  private startWorker(key: string, paths: { model: string; index: string }): void {
    this.stop();
    const python = this.config.python || 'python';
    const child = spawn(python, [this.workerPath], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
    this.child = child;
    this.activeKey = key;
    const lines = readline.createInterface({ input: child.stdout });
    lines.on('line', line => {
      if (!line.startsWith('ULTRON_RVC:')) return;
      try {
        const result = JSON.parse(line.slice(11)) as { id: number; pcm?: string; sampleRate?: number; error?: string };
        const pending = this.pending.get(result.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pending.delete(result.id);
        if (result.error || !result.pcm || !result.sampleRate) pending.reject(new Error(result.error || 'RVC returned no audio.'));
        else pending.resolve({ pcm: result.pcm, sampleRate: result.sampleRate });
      } catch { /* ignore non-protocol output */ }
    });
    child.on('error', error => this.rejectAll(error));
    child.on('exit', () => { if (this.child === child) this.child = undefined; this.rejectAll(new Error('RVC worker exited.')); });
    child.stdin.write(JSON.stringify({ configure: { ...paths, pitch: this.config.pitch, device: this.config.device, strength: this.config.strength } }) + '\n');
  }
  private rejectAll(error: Error): void {
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
    this.pending.clear();
  }
  stop(): void {
    const child = this.child;
    this.child = undefined;
    this.activeKey = '';
    this.rejectAll(new Error('RVC conversion cancelled.'));
    child?.kill();
  }
}
