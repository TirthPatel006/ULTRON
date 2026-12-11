import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export type DiscoveredApp = {
  id: string;
  name: string;
  source: 'start-menu' | 'store-app' | 'app-paths' | 'path' | 'custom';
  launchKind: 'path' | 'uwp';
  target: string;
  aliases: string[];
};

export type AppSearchMatch = {
  app: DiscoveredApp;
  score: number;
};

const ALIAS_GROUPS: Record<string, string[]> = {
  vscode: ['visual studio code', 'vs code', 'vscode', 'code', 'code editor'],
  brave: ['brave', 'brave browser'],
  chrome: ['google chrome', 'chrome'],
  edge: ['microsoft edge', 'edge'],
  calculator: ['calculator', 'calc'],
  notepad: ['notepad', 'text editor'],
  explorer: ['file explorer', 'explorer', 'files'],
  word: ['word', 'microsoft word', 'winword'],
  excel: ['excel', 'microsoft excel'],
  powerpoint: ['powerpoint', 'microsoft powerpoint'],
  spotify: ['spotify'],
  steam: ['steam'],
  idle: ['idle', 'python idle'],
  terminal: ['windows terminal', 'terminal', 'wt'],
  antigravity: ['antigravity']
};

export function normalizeAppName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function expandAliases(name: string): string[] {
  const norm = normalizeAppName(name);
  const extras = new Set<string>([norm]);
  for (const group of Object.values(ALIAS_GROUPS)) {
    if (group.some(term => norm === term || norm.includes(term))) {
      for (const term of group) extras.add(term);
    }
  }
  return [...extras];
}

function scoreMatch(queryNorm: string, queryTokens: string[], app: DiscoveredApp): number {
  const nameNorm = normalizeAppName(app.name);
  if (!nameNorm) return 0;
  if (nameNorm === queryNorm) return 1.0;

  for (const alias of app.aliases) {
    if (alias === queryNorm) return 0.96;
  }

  if (nameNorm.startsWith(queryNorm) && queryNorm.length >= 2) return 0.9;
  if (nameNorm.includes(queryNorm) && queryNorm.length >= 3) return 0.84;

  for (const alias of app.aliases) {
    if (alias.includes(queryNorm) && queryNorm.length >= 3) return 0.8;
  }

  const nameTokens = new Set([...nameNorm.split(' '), ...app.aliases.flatMap(a => a.split(' '))].filter(Boolean));
  if (!queryTokens.length) return 0;
  let hits = 0;
  for (const token of queryTokens) {
    if (nameTokens.has(token)) hits += 1;
    else if ([...nameTokens].some(nt => nt.startsWith(token) && token.length >= 3)) hits += 0.7;
  }
  const tokenScore = hits / queryTokens.length;
  if (tokenScore >= 0.99) return 0.82;
  if (tokenScore >= 0.5) return 0.55 + tokenScore * 0.2;
  return 0;
}

export function searchAppIndex(apps: DiscoveredApp[], query: string, limit = 8): AppSearchMatch[] {
  const expandedQueries = expandAliases(query);
  const bestById = new Map<string, AppSearchMatch>();
  for (const q of expandedQueries) {
    const qTokens = q.split(' ').filter(Boolean);
    for (const app of apps) {
      const score = scoreMatch(q, qTokens, app);
      if (score <= 0) continue;
      const existing = bestById.get(app.id);
      if (!existing || score > existing.score) {
        bestById.set(app.id, { app, score });
      }
    }
  }
  return [...bestById.values()]
    .sort((a, b) => b.score - a.score || a.app.name.localeCompare(b.app.name))
    .slice(0, limit);
}

const discoveryScript = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$items = @()
if (Get-Command Get-StartApps -ErrorAction SilentlyContinue) {
  foreach ($a in (Get-StartApps)) {
    if ($a.Name -and $a.AppID) {
      $items += [pscustomobject]@{ name = [string]$a.Name; target = [string]$a.AppID; source = 'store-app'; launchKind = 'uwp' }
    }
  }
}
$regRoots = @(
  'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\*',
  'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\*'
)
foreach ($root in $regRoots) {
  foreach ($entry in (Get-ItemProperty $root)) {
    $exe = $entry.'(default)'
    if ($exe -and (Test-Path $exe)) {
      $base = [System.IO.Path]::GetFileNameWithoutExtension($exe)
      $items += [pscustomobject]@{ name = $base; target = [string]$exe; source = 'app-paths'; launchKind = 'path' }
    }
  }
}
$items | ConvertTo-Json -Depth 4 -Compress
`;

function runPowerShellDiscovery(): Promise<Array<{ name: string; target: string; source: 'store-app' | 'app-paths'; launchKind: 'uwp' | 'path' }>> {
  if (process.platform !== 'win32') return Promise.resolve([]);
  const encoded = Buffer.from(discoveryScript, 'utf16le').toString('base64');
  return new Promise(resolve => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const timer = setTimeout(() => { child.kill(); resolve([]); }, 8000);
    let stdout = '';
    child.stdout.on('data', chunk => {
      stdout += String(chunk);
      if (stdout.length > 512_000) child.kill();
    });
    child.on('error', () => { clearTimeout(timer); resolve([]); });
    child.on('exit', () => {
      clearTimeout(timer);
      try {
        const parsed = JSON.parse(stdout.trim() || '[]');
        const list = Array.isArray(parsed) ? parsed : [parsed];
        resolve(list.filter(item => item && typeof item.name === 'string' && typeof item.target === 'string'));
      } catch {
        resolve([]);
      }
    });
  });
}

function scanStartMenuDir(dir: string, depth = 0, out: DiscoveredApp[] = []): DiscoveredApp[] {
  if (depth > 3 || !fs.existsSync(dir)) return out;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanStartMenuDir(full, depth + 1, out);
    } else if (/\.(lnk|appref-ms|url)$/i.test(entry.name)) {
      const name = entry.name.replace(/\.(lnk|appref-ms|url)$/i, '');
      if (/uninstall|readme|help|manual|website|license/i.test(name)) continue;
      out.push({
        id: `start:${Buffer.from(full).toString('base64url').slice(0, 32)}`,
        name,
        source: 'start-menu',
        launchKind: 'path',
        target: full,
        aliases: expandAliases(name)
      });
    }
  }
  return out;
}

function scanPathExecutables(): DiscoveredApp[] {
  const pathEnv = process.env.PATH ?? '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean).slice(0, 20);
  const found: DiscoveredApp[] = [];
  const seen = new Set<string>();
  for (const dir of dirs) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isFile() || !/\.(exe|cmd)$/i.test(entry.name)) continue;
      const base = entry.name.replace(/\.(exe|cmd)$/i, '');
      const norm = base.toLowerCase();
      if (seen.has(norm)) continue;
      seen.add(norm);
      found.push({
        id: `path:${norm}`,
        name: base,
        source: 'path',
        launchKind: 'path',
        target: path.join(dir, entry.name),
        aliases: expandAliases(base)
      });
    }
  }
  return found;
}

export class WindowsAppDiscovery {
  private cache: DiscoveredApp[] = [];
  private lastRefresh = 0;
  private inflight?: Promise<DiscoveredApp[]>;

  constructor(private readonly customPaths: () => Array<{ name: string; path: string }> = () => []) {}

  async list(forceRefresh = false): Promise<DiscoveredApp[]> {
    if (!forceRefresh && this.cache.length > 0 && Date.now() - this.lastRefresh < 5 * 60_000) {
      return this.cache;
    }
    if (this.inflight) return this.inflight;
    this.inflight = this.discoverAll().finally(() => { this.inflight = undefined; });
    return this.inflight;
  }

  private async discoverAll(): Promise<DiscoveredApp[]> {
    const startMenuDirs = [
      process.env.APPDATA ? path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs') : '',
      process.env.PROGRAMDATA ? path.join(process.env.PROGRAMDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs') : ''
    ].filter(Boolean);

    const byKey = new Map<string, DiscoveredApp>();
    const add = (app: DiscoveredApp) => {
      const key = `${normalizeAppName(app.name)}:${app.launchKind}`;
      if (!byKey.has(key)) byKey.set(key, app);
    };

    for (const custom of this.customPaths()) {
      add({
        id: `custom:${normalizeAppName(custom.name)}`,
        name: custom.name,
        source: 'custom',
        launchKind: 'path',
        target: custom.path,
        aliases: expandAliases(custom.name)
      });
    }

    for (const dir of startMenuDirs) {
      for (const app of scanStartMenuDir(dir)) add(app);
    }

    const psItems = await runPowerShellDiscovery();
    for (const item of psItems) {
      const idPrefix = item.source === 'store-app' ? 'uwp' : 'reg';
      add({
        id: `${idPrefix}:${Buffer.from(item.target).toString('base64url').slice(0, 32)}`,
        name: item.name,
        source: item.source,
        launchKind: item.launchKind,
        target: item.target,
        aliases: expandAliases(item.name)
      });
    }

    for (const pathApp of scanPathExecutables()) {
      add(pathApp);
    }

    this.cache = [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
    this.lastRefresh = Date.now();
    return this.cache;
  }

  async search(query: string, limit = 8): Promise<AppSearchMatch[]> {
    const apps = await this.list(false);
    return searchAppIndex(apps, query, limit);
  }

  async resolveById(appId: string): Promise<DiscoveredApp | undefined> {
    const apps = await this.list(false);
    return apps.find(app => app.id === appId);
  }

  async launch(app: DiscoveredApp, openPath: (target: string) => Promise<string>): Promise<{ launched: string; id: string; source: string }> {
    if (app.launchKind === 'uwp') {
      await new Promise<void>((resolve, reject) => {
        const child = spawn('explorer.exe', [`shell:AppsFolder\\${app.target}`], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true
        });
        child.on('error', reject);
        child.unref();
        setTimeout(resolve, 150);
      });
      return { launched: app.name, id: app.id, source: app.source };
    }
    const err = await openPath(app.target);
    if (err) throw new Error(err);
    return { launched: app.name, id: app.id, source: app.source };
  }
}
