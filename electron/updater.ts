import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type UpdateMode = 'manual' | 'auto_download' | 'full_auto';
export type UpdateChannel = 'beta' | 'stable';

export type UpdateConfig = {
  mode: UpdateMode;
  channel: UpdateChannel;
  checkIntervalHours: number;
  backupRetention: number;
};

export const defaultUpdateConfig: UpdateConfig = {
  mode: 'auto_download',
  channel: 'beta',
  checkIntervalHours: 24,
  backupRetention: 3
};

export type UpdateReleaseInfo = {
  currentVersion: string;
  latestVersion: string;
  prerelease: boolean;
  updateAvailable: boolean;
  url: string;
  notes: string;
  assetName?: string;
  assetUrl?: string;
  assetSize?: number;
  expectedSha256?: string;
  isPortable: boolean;
  checkedAt: string;
  detail?: string;
};

export type UpdateDownloadProgress = {
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'verifying' | 'ready' | 'installing' | 'up_to_date' | 'error';
  percent: number;
  bytesDownloaded: number;
  totalBytes: number;
  bytesPerSecond: number;
  downloadedPath?: string;
  sha256Verified?: boolean;
  error?: string;
};

export type PreUpdateBackupResult = {
  backupDir: string;
  createdAt: string;
  filesCopied: string[];
  verified: boolean;
};

export const OFFICIAL_REPO_SLUG = 'TirthPatel006/ULTRON';

export function isOfficialUpdateUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:') return false;
    const h = url.hostname.toLowerCase();
    if (h === 'github.com' && url.pathname.toLowerCase().startsWith(`/${OFFICIAL_REPO_SLUG.toLowerCase()}/`)) return true;
    if (h === 'api.github.com' && url.pathname.toLowerCase().startsWith(`/repos/${OFFICIAL_REPO_SLUG.toLowerCase()}/`)) return true;
    if (h === 'objects.githubusercontent.com' || h === 'release-assets.githubusercontent.com' || h.endsWith('.githubusercontent.com')) return true;
    return false;
  } catch {
    return false;
  }
}

export type ParsedSemVer = { major: number; minor: number; patch: number; pre: Array<string | number> };

export function parseSemVer(raw: string): ParsedSemVer | null {
  const clean = raw.trim().replace(/^v/i, '');
  const m = clean.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
  if (!m) return null;
  const pre = m[4]
    ? m[4].split('.').map(part => (/^\d+$/.test(part) ? Number(part) : part.toLowerCase()))
    : [];
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre };
}

export function compareSemVer(aRaw: string, bRaw: string): number {
  const a = parseSemVer(aRaw);
  const b = parseSemVer(bRaw);
  if (!a || !b) return aRaw.localeCompare(bRaw);
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;  // stable > prerelease
  if (b.pre.length === 0) return -1;
  const len = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < len; i++) {
    const av = a.pre[i];
    const bv = b.pre[i];
    if (av === undefined) return -1;
    if (bv === undefined) return 1;
    if (typeof av === 'number' && typeof bv === 'number') {
      if (av !== bv) return av - bv;
    } else {
      const cmp = String(av).localeCompare(String(bv));
      if (cmp !== 0) return cmp;
    }
  }
  return 0;
}

export function computeFileSha256(filePath: string): string {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex').toLowerCase();
}

export function parseSha256Sums(content: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const m = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (m) {
      map[path.basename(m[2].trim())] = m[1].toLowerCase();
    }
  }
  return map;
}

export function hasSufficientDiskSpace(dir: string, minBytes = 250 * 1024 * 1024): boolean {
  try {
    fs.mkdirSync(dir, { recursive: true });
    if (typeof fs.statfsSync === 'function') {
      const stat = fs.statfsSync(dir);
      return Number(stat.bavail) * Number(stat.bsize) >= minBytes;
    }
  } catch {
    // if statfs unsupported, do not block falsely
  }
  return true;
}

function copyDirSync(src: string, dst: string): string[] {
  const copied: string[] = [];
  if (!fs.existsSync(src)) return copied;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copied.push(...copyDirSync(s, d));
    } else {
      fs.copyFileSync(s, d);
      copied.push(d);
    }
  }
  return copied;
}

export function createPreUpdateBackup(userDataDir: string, retention = 3): PreUpdateBackupResult {
  const backupsRoot = path.join(userDataDir, 'backups');
  if (!hasSufficientDiskSpace(backupsRoot, 100 * 1024 * 1024)) {
    throw new Error('Insufficient free disk space for pre-update backup (requires at least 100 MB).');
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(backupsRoot, `pre-update-${stamp}`);
  fs.mkdirSync(backupDir, { recursive: true });

  const filesToCopy = [
    'ultron.sqlite',
    'preferences.json',
    'credentials.enc',
    'mcp-servers.enc',
    'permissions.json',
    'reminders.json',
    'ai-jobs.json',
    'skills-state.json'
  ];
  const filesCopied: string[] = [];
  for (const name of filesToCopy) {
    const src = path.join(userDataDir, name);
    if (fs.existsSync(src)) {
      const dst = path.join(backupDir, name);
      fs.copyFileSync(src, dst);
      if (fs.statSync(dst).size === fs.statSync(src).size) {
        filesCopied.push(name);
      }
    }
  }
  const skillsCopied = copyDirSync(path.join(userDataDir, 'skills'), path.join(backupDir, 'skills'));
  if (skillsCopied.length) filesCopied.push(`skills (${skillsCopied.length} files)`);

  // Retention cleanup: never delete the only valid backup
  try {
    const dirs = fs.readdirSync(backupsRoot, { withFileTypes: true })
      .filter(d => d.isDirectory() && d.name.startsWith('pre-update-'))
      .map(d => d.name)
      .sort()
      .reverse();
    const keep = Math.max(1, retention);
    for (const old of dirs.slice(keep)) {
      fs.rmSync(path.join(backupsRoot, old), { recursive: true, force: true });
    }
  } catch {
    // ignore cleanup errors
  }

  return {
    backupDir,
    createdAt: new Date().toISOString(),
    filesCopied,
    verified: filesCopied.length > 0
  };
}

export class UltronUpdater {
  private progress: UpdateDownloadProgress = {
    status: 'idle',
    percent: 0,
    bytesDownloaded: 0,
    totalBytes: 0,
    bytesPerSecond: 0
  };
  private latestRelease: UpdateReleaseInfo | null = null;
  private downloadAbort: AbortController | null = null;

  constructor(
    private readonly userDataDir: string,
    private readonly currentVersion: string,
    private readonly isPortable: boolean,
    private readonly fetchFn: typeof fetch = fetch
  ) {}

  getProgress(): UpdateDownloadProgress {
    return { ...this.progress };
  }

  getLatestRelease(): UpdateReleaseInfo | null {
    return this.latestRelease;
  }

  async checkForUpdates(channel: UpdateChannel = 'beta', repoSlug = OFFICIAL_REPO_SLUG): Promise<UpdateReleaseInfo> {
    if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repoSlug)) {
      throw new Error('Invalid update repository slug.');
    }
    this.progress = { ...this.progress, status: 'checking', error: undefined };
    const endpoint = channel === 'beta'
      ? `https://api.github.com/repos/${repoSlug}/releases?per_page=15`
      : `https://api.github.com/repos/${repoSlug}/releases/latest`;
    const res = await this.fetchFn(endpoint, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ULTRON-Desktop' },
      signal: AbortSignal.timeout(10_000)
    });
    if (res.status === 404) {
      this.progress = { ...this.progress, status: 'up_to_date' };
      return {
        currentVersion: this.currentVersion,
        latestVersion: this.currentVersion,
        prerelease: false,
        updateAvailable: false,
        url: `https://github.com/${repoSlug}/releases`,
        notes: '',
        isPortable: this.isPortable,
        checkedAt: new Date().toISOString(),
        detail: 'No published releases found yet.'
      };
    }
    if (!res.ok) {
      this.progress = { ...this.progress, status: 'error', error: `GitHub HTTP ${res.status}` };
      throw new Error(`GitHub update check failed (HTTP ${res.status}).`);
    }

    type GhAsset = { name?: string; browser_download_url?: string; size?: number };
    type GhRelease = { tag_name?: string; html_url?: string; body?: string; draft?: boolean; prerelease?: boolean; assets?: GhAsset[] };
    const raw = await res.json() as GhRelease | GhRelease[];
    const list = (Array.isArray(raw) ? raw : [raw]).filter(r => !r.draft && (channel === 'beta' || !r.prerelease));
    const best = list
      .filter(r => r.tag_name)
      .sort((a, b) => compareSemVer(String(b.tag_name), String(a.tag_name)))[0];

    const latestVersion = String(best?.tag_name ?? '').replace(/^v/i, '') || this.currentVersion;
    const updateAvailable = Boolean(best?.tag_name && compareSemVer(latestVersion, this.currentVersion) > 0);
    const assets = best?.assets ?? [];
    const targetPattern = this.isPortable ? /^ULTRON-Portable-.*-x64\.exe$/i : /^ULTRON-Setup-.*-x64\.exe$/i;
    const exeAsset = assets.find(a => a.name && targetPattern.test(a.name))
      ?? assets.find(a => a.name && /\.exe$/i.test(a.name) && (this.isPortable ? /portable/i.test(a.name) : /setup/i.test(a.name)));
    const sumsAsset = assets.find(a => a.name === 'SHA256SUMS.txt');

    let expectedSha256: string | undefined;
    if (sumsAsset?.browser_download_url && exeAsset?.name && isOfficialUpdateUrl(sumsAsset.browser_download_url)) {
      try {
        const sumRes = await this.fetchFn(sumsAsset.browser_download_url, { signal: AbortSignal.timeout(8000) });
        if (sumRes.ok) {
          const parsedSums = parseSha256Sums(await sumRes.text());
          expectedSha256 = parsedSums[exeAsset.name];
        }
      } catch {
        // checksum lookup optional if network fails
      }
    }

    const info: UpdateReleaseInfo = {
      currentVersion: this.currentVersion,
      latestVersion,
      prerelease: Boolean(best?.prerelease),
      updateAvailable,
      url: best?.html_url ?? `https://github.com/${repoSlug}/releases`,
      notes: String(best?.body ?? '').slice(0, 2400),
      assetName: exeAsset?.name,
      assetUrl: exeAsset?.browser_download_url && isOfficialUpdateUrl(exeAsset.browser_download_url) ? exeAsset.browser_download_url : undefined,
      assetSize: exeAsset?.size,
      expectedSha256,
      isPortable: this.isPortable,
      checkedAt: new Date().toISOString()
    };
    this.latestRelease = info;
    this.progress = {
      status: updateAvailable ? 'available' : 'up_to_date',
      percent: 0,
      bytesDownloaded: 0,
      totalBytes: exeAsset?.size ?? 0,
      bytesPerSecond: 0
    };
    return info;
  }

  cancelDownload(): void {
    this.downloadAbort?.abort();
    this.downloadAbort = null;
  }

  async downloadUpdate(release?: UpdateReleaseInfo, onProgress?: (p: UpdateDownloadProgress) => void): Promise<UpdateDownloadProgress> {
    const target = release ?? this.latestRelease;
    if (!target || !target.updateAvailable || !target.assetUrl || !target.assetName) {
      throw new Error('No compatible update asset is available to download.');
    }
    if (!isOfficialUpdateUrl(target.assetUrl)) {
      throw new Error('Rejected non-official or non-HTTPS update URL.');
    }
    const updatesDir = path.join(this.userDataDir, 'updates');
    if (!hasSufficientDiskSpace(updatesDir, Math.max(250 * 1024 * 1024, (target.assetSize ?? 120 * 1024 * 1024) * 2))) {
      throw new Error('Insufficient disk space to safely download and verify update.');
    }

    this.downloadAbort?.abort();
    const controller = new AbortController();
    this.downloadAbort = controller;

    const partPath = path.join(updatesDir, `${target.assetName}.part`);
    const finalPath = path.join(updatesDir, target.assetName);

    this.progress = { status: 'downloading', percent: 0, bytesDownloaded: 0, totalBytes: target.assetSize ?? 0, bytesPerSecond: 0 };
    onProgress?.(this.progress);

    try {
      const res = await this.fetchFn(target.assetUrl, { signal: controller.signal });
      if (!res.ok || !res.body) throw new Error(`Download failed (HTTP ${res.status}).`);
      const total = Number(res.headers.get('content-length')) || target.assetSize || 0;
      const ws = fs.createWriteStream(partPath);
      const reader = res.body.getReader();
      let downloaded = 0;
      const startedAt = Date.now();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (controller.signal.aborted) throw new Error('Download cancelled.');
        const chunk = Buffer.from(value);
        ws.write(chunk);
        downloaded += chunk.length;
        const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000);
        this.progress = {
          status: 'downloading',
          percent: total > 0 ? Math.min(99, Math.round((downloaded / total) * 100)) : 0,
          bytesDownloaded: downloaded,
          totalBytes: total,
          bytesPerSecond: Math.round(downloaded / elapsedSec)
        };
        onProgress?.(this.progress);
      }
      await new Promise<void>((resolve, reject) => {
        ws.on('finish', resolve);
        ws.on('error', reject);
        ws.end();
      });

      this.progress = { ...this.progress, status: 'verifying', percent: 100 };
      onProgress?.(this.progress);

      // Verify PE header ("MZ") + SHA256 if published
      const fd = fs.openSync(partPath, 'r');
      const header = Buffer.alloc(2);
      fs.readSync(fd, header, 0, 2, 0);
      fs.closeSync(fd);
      if (header.toString('ascii') !== 'MZ') {
        throw new Error('Downloaded file is not a valid Windows executable.');
      }
      if (target.expectedSha256) {
        const actual = computeFileSha256(partPath);
        if (actual !== target.expectedSha256.toLowerCase()) {
          throw new Error(`SHA256 mismatch (expected ${target.expectedSha256.slice(0, 12)}..., got ${actual.slice(0, 12)}...).`);
        }
      }

      fs.renameSync(partPath, finalPath);
      this.progress = {
        status: 'ready',
        percent: 100,
        bytesDownloaded: downloaded,
        totalBytes: total || downloaded,
        bytesPerSecond: this.progress.bytesPerSecond,
        downloadedPath: finalPath,
        sha256Verified: Boolean(target.expectedSha256)
      };
      onProgress?.(this.progress);
      return this.progress;
    } catch (err) {
      try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch { /* ignore */ }
      const msg = err instanceof Error ? err.message : String(err);
      this.progress = { ...this.progress, status: 'error', error: msg };
      onProgress?.(this.progress);
      throw err;
    } finally {
      if (this.downloadAbort === controller) this.downloadAbort = null;
    }
  }
}
