import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StartupDiagnostics, sanitizeDiagnosticText } from './diagnostics.js';

describe('startup diagnostics', () => {
  it('redacts API keys and bearer tokens', () => {
    const raw = 'Failed with AIzaSyDummyKey1234567890abcd and sk-proj-abcdef1234567890 and Bearer secret.jwt.token';
    const clean = sanitizeDiagnosticText(raw);
    expect(clean).not.toContain('AIzaSyDummyKey1234567890abcd');
    expect(clean).not.toContain('sk-proj-abcdef1234567890');
    expect(clean).not.toContain('secret.jwt.token');
    expect(clean).toContain('[REDACTED_GEMINI_KEY]');
    expect(clean).toContain('[REDACTED_API_KEY]');
  });

  it('persists startup events to logs/startup.log', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-diag-'));
    try {
      const diag = new StartupDiagnostics(dir);
      diag.record('INFO', 'app-ready', { pid: 123 });
      diag.record('ERROR', 'test-failure', new Error('boom'));
      const lines = diag.recent(20);
      expect(lines.some(line => line.includes('[INFO] app-ready'))).toBe(true);
      expect(lines.some(line => line.includes('[ERROR] test-failure'))).toBe(true);
      expect(fs.existsSync(diag.path())).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
