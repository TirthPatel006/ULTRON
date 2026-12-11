import fs from 'node:fs';
import path from 'node:path';

const MAX_LOG_BYTES = 512 * 1024;

/** Redact common API key and bearer token patterns before writing diagnostics. */
export function sanitizeDiagnosticText(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/sk-[0-9A-Za-z_-]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z._-]{12,}/gi, 'Bearer [REDACTED]')
    .replace(/(api[_-]?key|token|secret)\s*[:=]\s*["']?[^\s"']{8,}/gi, '$1=[REDACTED]');
}

export class StartupDiagnostics {
  private readonly logFile: string;
  private readonly entries: string[] = [];

  constructor(userDataDirectory: string) {
    const dir = path.join(userDataDirectory, 'logs');
    fs.mkdirSync(dir, { recursive: true });
    this.logFile = path.join(dir, 'startup.log');
    this.rotateIfNeeded();
  }

  private rotateIfNeeded(): void {
    try {
      if (fs.existsSync(this.logFile) && fs.statSync(this.logFile).size > MAX_LOG_BYTES) {
        const previous = `${this.logFile}.prev`;
        if (fs.existsSync(previous)) fs.unlinkSync(previous);
        fs.renameSync(this.logFile, previous);
      }
    } catch { /* Non-fatal log rotation failure. */ }
  }

  record(level: 'INFO' | 'WARN' | 'ERROR', event: string, detail?: unknown): void {
    const rawDetail = detail instanceof Error
      ? `${detail.name}: ${detail.message}${detail.stack ? `\n${detail.stack}` : ''}`
      : detail !== undefined ? String(detail) : '';
    const line = `[${new Date().toISOString()}] [${level}] ${event}${rawDetail ? ` — ${sanitizeDiagnosticText(rawDetail)}` : ''}`;
    this.entries.push(line);
    if (this.entries.length > 200) this.entries.shift();
    try {
      fs.appendFileSync(this.logFile, `${line}\n`, 'utf8');
    } catch { /* Never crash the app over log writes. */ }
  }

  recent(limit = 80): string[] {
    try {
      if (!fs.existsSync(this.logFile)) return this.entries.slice(-limit);
      const lines = fs.readFileSync(this.logFile, 'utf8').trim().split(/\r?\n/).filter(Boolean);
      return lines.slice(-limit);
    } catch {
      return this.entries.slice(-limit);
    }
  }

  path(): string {
    return this.logFile;
  }
}
