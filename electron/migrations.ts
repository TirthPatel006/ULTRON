import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export const CURRENT_SCHEMA_VERSION = 6;

export type MigrationReport = {
  fromVersion: number;
  toVersion: number;
  applied: number[];
  integrityOk: boolean;
  preservedRecords: {
    memories: number;
    notes: number;
    messages: number;
    preferences: number;
  };
};

export function runDatabaseAndConfigMigrations(userDataDir: string, currentAppVersion: string): MigrationReport {
  const dbPath = path.join(userDataDir, 'ultron.sqlite');
  const db = new Database(dbPath);
  try {
    db.exec('CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);');
    db.exec('CREATE TABLE IF NOT EXISTS preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL);');

    const row = db.prepare('SELECT value FROM metadata WHERE key = ?').get('schema-version') as { value?: string } | undefined;
    const fromVersion = row?.value ? Math.max(1, parseInt(row.value, 10) || 1) : 1;
    const applied: number[] = [];

    const runStep = (version: number, fn: () => void) => {
      if (fromVersion >= version) return;
      db.transaction(() => {
        fn();
        db.prepare('INSERT OR REPLACE INTO metadata(key, value) VALUES (?, ?)').run('schema-version', String(version));
        db.prepare('INSERT OR REPLACE INTO metadata(key, value) VALUES (?, ?)').run(`migrated-v${version}-at`, new Date().toISOString());
      })();
      applied.push(version);
    };

    // v2-v5: ensure conversations row 1 exists without touching existing rows
    runStep(2, () => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS conversations (
          id INTEGER PRIMARY KEY, title TEXT NOT NULL DEFAULT 'Conversation',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      db.prepare("INSERT OR IGNORE INTO conversations(id, title) VALUES (1, 'Default Conversation')").run();
    });

    runStep(4, () => {
      // Normalize legacy themePreset names inside preferences JSON if stored in preferences table
      const prefRow = db.prepare('SELECT value FROM preferences WHERE key = ?').get('companionAppearance') as { value?: string } | undefined;
      if (prefRow?.value) {
        try {
          const parsed = JSON.parse(prefRow.value) as Record<string, unknown>;
          if (parsed.themePreset === 'ultron_crimson') parsed.themePreset = 'crimson';
          if (parsed.themePreset === 'quantum_purple') parsed.themePreset = 'purple';
          if (parsed.themePreset === 'solar_gold') parsed.themePreset = 'gold';
          if (parsed.themePreset === 'monochrome') parsed.themePreset = 'white';
          parsed.appearanceMode = 'classic';
          db.prepare('INSERT OR REPLACE INTO preferences(key, value) VALUES (?, ?)').run('companionAppearance', JSON.stringify(parsed));
        } catch {
          // preserve raw preference on parse error
        }
      }
    });

    runStep(6, () => {
      // Preserve existing preferences.json unknown fields and add safe defaults for new keys only if absent
      const prefPath = path.join(userDataDir, 'preferences.json');
      if (fs.existsSync(prefPath)) {
        try {
          const prefs = JSON.parse(fs.readFileSync(prefPath, 'utf8')) as Record<string, unknown>;
          let changed = false;
          if (!prefs.hardwareConfig) {
            prefs.hardwareConfig = { mode: 'auto', hardwareAcceleration: true, autoAdjust: true };
            changed = true;
          }
          if (!prefs.updateConfig) {
            prefs.updateConfig = {
              mode: 'auto_download',
              channel: currentAppVersion.includes('-') ? 'beta' : 'stable',
              checkIntervalHours: 24,
              backupRetention: 3
            };
            changed = true;
          }
          if (changed) fs.writeFileSync(prefPath, JSON.stringify(prefs, null, 2), 'utf8');
        } catch {
          // leave preferences.json untouched if unreadable
        }
      }
    });

    db.prepare('INSERT OR REPLACE INTO metadata(key, value) VALUES (?, ?)').run('last-app-version', currentAppVersion);
    const integrityRow = db.pragma('integrity_check') as Array<{ integrity_check?: string }>;
    const integrityOk = integrityRow.some(r => r.integrity_check === 'ok');

    const countTable = (name: string): number => {
      try {
        const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
        if (!exists) return 0;
        const c = db.prepare(`SELECT COUNT(*) AS cnt FROM ${name}`).get() as { cnt?: number };
        return c?.cnt ?? 0;
      } catch {
        return 0;
      }
    };

    return {
      fromVersion,
      toVersion: Math.max(fromVersion, CURRENT_SCHEMA_VERSION),
      applied,
      integrityOk,
      preservedRecords: {
        memories: countTable('memories'),
        notes: countTable('notes'),
        messages: countTable('messages'),
        preferences: countTable('preferences')
      }
    };
  } finally {
    db.close();
  }
}
