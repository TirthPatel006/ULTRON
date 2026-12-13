import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runDatabaseAndConfigMigrations } from './migrations.js';

describe('Versioned database and config migrations', () => {
  it('upgrades directly from v1.0.0-beta.1 schema preserving memories, notes, messages, and custom preferences', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-migrate-'));
    try {
      const dbPath = path.join(tmp, 'ultron.sqlite');
      const db = new Database(dbPath);
      db.exec(`
        CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE conversations (id INTEGER PRIMARY KEY, title TEXT NOT NULL);
        CREATE TABLE messages (id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL);
        CREATE TABLE memories (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, content TEXT NOT NULL);
        CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL);
      `);
      db.prepare('INSERT INTO conversations(id, title) VALUES (1, ?)').run('Beta 1 Chat');
      db.prepare('INSERT INTO messages(conversation_id, role, text) VALUES (1, ?, ?)').run('user', 'Hello ULTRON');
      db.prepare('INSERT INTO memories(kind, content) VALUES (?, ?)').run('fact', 'Boss prefers Python');
      db.prepare('INSERT INTO notes(title, content) VALUES (?, ?)').run('Project', 'Notes content');
      db.prepare('INSERT INTO preferences(key, value) VALUES (?, ?)').run('companionAppearance', JSON.stringify({ themePreset: 'solar_gold', customUnknownField: 42 }));
      db.close();

      fs.writeFileSync(path.join(tmp, 'preferences.json'), JSON.stringify({ onboardingComplete: true, customKeep: 'yes' }), 'utf8');

      const report = runDatabaseAndConfigMigrations(tmp, '1.1.0-beta.6');
      expect(report.fromVersion).toBe(1);
      expect(report.toVersion).toBe(6);
      expect(report.applied).toEqual([2, 4, 6]);
      expect(report.integrityOk).toBe(true);
      expect(report.preservedRecords.memories).toBe(1);
      expect(report.preservedRecords.notes).toBe(1);
      expect(report.preservedRecords.messages).toBe(1);

      const prefs = JSON.parse(fs.readFileSync(path.join(tmp, 'preferences.json'), 'utf8')) as Record<string, unknown>;
      expect(prefs.onboardingComplete).toBe(true);
      expect(prefs.customKeep).toBe('yes');
      expect(prefs.updateConfig).toBeTruthy();

      // Re-running migration is idempotent (no duplicate steps)
      const second = runDatabaseAndConfigMigrations(tmp, '1.1.0-beta.6');
      expect(second.applied).toEqual([]);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
