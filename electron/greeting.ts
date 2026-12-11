import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const DEFAULT_GREETING_TEXT = 'Hello, welcome boss.';

export class WakeGreetingCache {
  private readonly cacheDir: string;

  constructor(userDataDirectory: string) {
    this.cacheDir = path.join(userDataDirectory, 'cache');
    fs.mkdirSync(this.cacheDir, { recursive: true });
  }

  private fileFor(voice: string, text: string): string {
    const safeVoice = voice.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || 'charon';
    const hash = createHash('sha256').update(`${safeVoice}:${text}`).digest('hex').slice(0, 12);
    return path.join(this.cacheDir, `greeting-${safeVoice}-${hash}.pcm`);
  }

  getCached(voice: string, text = DEFAULT_GREETING_TEXT): { pcm: string; sampleRate: number } | null {
    const file = this.fileFor(voice, text);
    try {
      if (!fs.existsSync(file)) return null;
      const buf = fs.readFileSync(file);
      if (!buf.length) return null;
      return { pcm: buf.toString('base64'), sampleRate: 24000 };
    } catch {
      return null;
    }
  }

  save(voice: string, pcmBase64: string, text = DEFAULT_GREETING_TEXT): void {
    const file = this.fileFor(voice, text);
    const buf = Buffer.from(pcmBase64, 'base64');
    if (!buf.length) return;
    fs.mkdirSync(this.cacheDir, { recursive: true });
    fs.writeFileSync(file, buf, { mode: 0o600 });
  }

  async getOrCreate(
    voice: string,
    generate: (promptText: string) => Promise<{ pcm: string; sampleRate: number }>,
    text = DEFAULT_GREETING_TEXT
  ): Promise<{ pcm: string; sampleRate: number } | null> {
    const cached = this.getCached(voice, text);
    if (cached) return cached;
    try {
      const generated = await generate(`Say warmly and naturally, nothing else: ${text}`);
      this.save(voice, generated.pcm, text);
      return generated;
    } catch {
      return null;
    }
  }
}
