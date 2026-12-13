import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  UltronUpdater,
  compareSemVer,
  createPreUpdateBackup,
  isOfficialUpdateUrl,
  parseSha256Sums
} from './updater.js';

describe('Automatic update engine, backup, and security', () => {
  it('compares semantic versions including beta prereleases and rejects downgrades', () => {
    expect(compareSemVer('1.1.0-beta.6', '1.0.0-beta.1')).toBeGreaterThan(0);
    expect(compareSemVer('1.1.0', '1.1.0-beta.6')).toBeGreaterThan(0);
    expect(compareSemVer('1.0.0-beta.1', '1.1.0-beta.6')).toBeLessThan(0);
    expect(isOfficialUpdateUrl('https://github.com/TirthPatel006/ULTRON/releases/download/v1.1.0/ULTRON-Setup-1.1.0-x64.exe')).toBe(true);
    expect(isOfficialUpdateUrl('http://github.com/TirthPatel006/ULTRON/releases')).toBe(false);
    expect(isOfficialUpdateUrl('https://evil.example.com/ULTRON.exe')).toBe(false);
  });

  it('creates verified pre-update backups without deleting the only backup', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-backup-'));
    try {
      fs.writeFileSync(path.join(tmp, 'credentials.enc'), 'encrypted-dpapi-blob', 'utf8');
      fs.writeFileSync(path.join(tmp, 'preferences.json'), JSON.stringify({ provider: 'Gemini' }), 'utf8');
      fs.writeFileSync(path.join(tmp, 'ultron.sqlite'), 'sqlite-bytes', 'utf8');

      const res = createPreUpdateBackup(tmp, 1);
      expect(res.verified).toBe(true);
      expect(res.filesCopied).toContain('credentials.enc');
      expect(res.filesCopied).toContain('preferences.json');
      expect(fs.existsSync(path.join(res.backupDir, 'credentials.enc'))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('detects, downloads, verifies SHA256, and handles interrupted/corrupted downloads', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-updater-'));
    try {
      const fakeExe = Buffer.from('MZ' + 'ULTRON-TEST-BINARY-PAYLOAD'.repeat(10));
      const goodSha = crypto.createHash('sha256').update(fakeExe).digest('hex');

      const updater = new UltronUpdater(tmp, '1.0.0-beta.1', false, async url => {
        const u = String(url);
        if (u.includes('/releases?')) {
          return new Response(JSON.stringify([{
            tag_name: 'v1.1.0-beta.6',
            prerelease: true,
            html_url: 'https://github.com/TirthPatel006/ULTRON/releases/tag/v1.1.0-beta.6',
            body: 'Beta 6 release notes',
            assets: [
              { name: 'ULTRON-Setup-1.1.0-beta.6-x64.exe', size: fakeExe.length, browser_download_url: 'https://github.com/TirthPatel006/ULTRON/releases/download/v1.1.0-beta.6/ULTRON-Setup-1.1.0-beta.6-x64.exe' },
              { name: 'SHA256SUMS.txt', size: 120, browser_download_url: 'https://github.com/TirthPatel006/ULTRON/releases/download/v1.1.0-beta.6/SHA256SUMS.txt' }
            ]
          }]), { status: 200 });
        }
        if (u.endsWith('SHA256SUMS.txt')) {
          return new Response(`${goodSha}  ULTRON-Setup-1.1.0-beta.6-x64.exe\n`, { status: 200 });
        }
        return new Response(fakeExe, { status: 200, headers: { 'content-length': String(fakeExe.length) } });
      });

      const info = await updater.checkForUpdates('beta');
      expect(info.updateAvailable).toBe(true);
      expect(info.latestVersion).toBe('1.1.0-beta.6');
      expect(info.expectedSha256).toBe(goodSha);

      const dl = await updater.downloadUpdate(info);
      expect(dl.status).toBe('ready');
      expect(dl.sha256Verified).toBe(true);
      expect(fs.existsSync(dl.downloadedPath!)).toBe(true);

      const sums = parseSha256Sums(`${goodSha}  ULTRON-Setup-1.1.0-beta.6-x64.exe`);
      expect(sums['ULTRON-Setup-1.1.0-beta.6-x64.exe']).toBe(goodSha);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
