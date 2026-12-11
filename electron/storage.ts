import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type StoredMessage = { role: 'user' | 'assistant'; text: string };
export type Memory = { id: number; content: string; kind: string; createdAt: string; updatedAt: string };
export type Note = { id: number; title: string; content: string; createdAt: string; updatedAt: string };
export type MessageMatch = StoredMessage & { id: number; createdAt: string };

type MemoryRow = { id: number; content: string; kind: string; created_at: string; updated_at: string };
type NoteRow = { id: number; title: string; content: string; created_at: string; updated_at: string };

export class Storage {
  private readonly db: Database.Database;

  constructor(userDataDirectory: string) {
    fs.mkdirSync(userDataDirectory, { recursive: true });
    this.db = new Database(path.join(userDataDirectory, 'ultron.sqlite'));
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS conversations (
        id INTEGER PRIMARY KEY, title TEXT NOT NULL DEFAULT 'Conversation',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        text TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS memories (
        id INTEGER PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'fact', content TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS memory_search USING fts5(content, content='memories', content_rowid='id');
      CREATE TRIGGER IF NOT EXISTS memory_insert AFTER INSERT ON memories BEGIN
        INSERT INTO memory_search(rowid, content) VALUES (new.id, new.content);
      END;
      CREATE TRIGGER IF NOT EXISTS memory_delete AFTER DELETE ON memories BEGIN
        INSERT INTO memory_search(memory_search, rowid, content) VALUES ('delete', old.id, old.content);
      END;
      CREATE TRIGGER IF NOT EXISTS memory_update AFTER UPDATE ON memories BEGIN
        INSERT INTO memory_search(memory_search, rowid, content) VALUES ('delete', old.id, old.content);
        INSERT INTO memory_search(rowid, content) VALUES (new.id, new.content);
      END;
      CREATE TABLE IF NOT EXISTS task_history (
        id INTEGER PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS notes (
        id INTEGER PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS note_search USING fts5(title, content, content='notes', content_rowid='id');
      CREATE TRIGGER IF NOT EXISTS note_insert AFTER INSERT ON notes BEGIN
        INSERT INTO note_search(rowid, title, content) VALUES (new.id, new.title, new.content);
      END;
      CREATE TRIGGER IF NOT EXISTS note_delete AFTER DELETE ON notes BEGIN
        INSERT INTO note_search(note_search, rowid, title, content) VALUES ('delete', old.id, old.title, old.content);
      END;
      CREATE TRIGGER IF NOT EXISTS note_update AFTER UPDATE ON notes BEGIN
        INSERT INTO note_search(note_search, rowid, title, content) VALUES ('delete', old.id, old.title, old.content);
        INSERT INTO note_search(rowid, title, content) VALUES (new.id, new.title, new.content);
      END;
    `);
    this.migrateLegacySettings(path.join(userDataDirectory, 'settings.json'));
  }

  private migrateLegacySettings(file: string): void {
    if (this.db.prepare('SELECT 1 FROM metadata WHERE key = ?').get('legacy-settings-imported')) return;
    let legacy: Record<string, unknown> = {};
    if (fs.existsSync(file)) {
      try {
        const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) legacy = parsed as Record<string, unknown>;
      } catch { /* Preserve the original file for manual recovery. */ }
    }
    this.db.transaction(() => {
      for (const [key, value] of Object.entries(legacy)) {
        if (key === 'messages') continue;
        this.db.prepare('INSERT OR IGNORE INTO preferences(key, value) VALUES (?, ?)').run(key, JSON.stringify(value));
      }
      if (Array.isArray(legacy.messages)) {
        const messages = legacy.messages.filter((message): message is StoredMessage =>
          !!message && typeof message === 'object' &&
          (message.role === 'user' || message.role === 'assistant') &&
          typeof message.text === 'string'
        );
        this.replaceMessages(1, messages);
      }
      this.db.prepare('INSERT INTO metadata(key, value) VALUES (?, ?)').run('legacy-settings-imported', new Date().toISOString());
    })();
  }

  getPreferences(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const row of this.db.prepare('SELECT key, value FROM preferences').all() as { key: string; value: string }[]) {
      result[row.key] = JSON.parse(row.value);
    }
    return result;
  }

  savePreferences(preferences: Record<string, unknown>): void {
    this.db.transaction(() => {
      const statement = this.db.prepare('INSERT INTO preferences(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
      for (const [key, value] of Object.entries(preferences)) {
        if (key !== 'messages') statement.run(key, JSON.stringify(value));
      }
    })();
  }

  getMessages(conversationId = 1): StoredMessage[] {
    return this.db.prepare('SELECT role, text FROM messages WHERE conversation_id = ? ORDER BY id').all(conversationId) as StoredMessage[];
  }

  replaceMessages(conversationId: number, messages: StoredMessage[]): void {
    this.db.transaction(() => {
      this.db.prepare('INSERT OR IGNORE INTO conversations(id) VALUES (?)').run(conversationId);
      this.db.prepare('DELETE FROM messages WHERE conversation_id = ?').run(conversationId);
      const insert = this.db.prepare('INSERT INTO messages(conversation_id, role, text) VALUES (?, ?, ?)');
      for (const message of messages) insert.run(conversationId, message.role, message.text);
      this.db.prepare('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(conversationId);
    })();
  }

  createMemory(content: string, kind = 'fact'): Memory {
    const result = this.db.prepare('INSERT INTO memories(content, kind) VALUES (?, ?)').run(content, kind);
    return this.getMemory(Number(result.lastInsertRowid))!;
  }

  getMemory(id: number): Memory | undefined {
    const row = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(id) as MemoryRow | undefined;
    return row && this.mapMemory(row);
  }

  listMemories(): Memory[] {
    return (this.db.prepare('SELECT * FROM memories ORDER BY updated_at DESC, id DESC').all() as MemoryRow[]).map(this.mapMemory);
  }

  searchMemories(query: string): Memory[] {
    const terms = query.match(/[\p{L}\p{N}]+/gu)?.slice(0, 12) ?? [];
    if (!terms.length) return [];
    const expression = terms.map(term => `"${term}"`).join(' AND ');
    return (this.db.prepare('SELECT memories.* FROM memory_search JOIN memories ON memories.id = memory_search.rowid WHERE memory_search MATCH ? ORDER BY rank LIMIT 50').all(expression) as MemoryRow[]).map(this.mapMemory);
  }

  updateMemory(id: number, content: string): Memory | undefined {
    this.db.prepare('UPDATE memories SET content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(content, id);
    return this.getMemory(id);
  }

  searchMessages(query: string): MessageMatch[] {
    const needle = query.trim().slice(0, 200);
    if (!needle) return [];
    const escaped = needle.replace(/[\\%_]/g, character => `\\${character}`);
    return (this.db.prepare("SELECT id, role, text, created_at AS createdAt FROM messages WHERE text LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT 100").all(`%${escaped}%`) as MessageMatch[]);
  }

  createNote(title: string, content: string): Note {
    const result = this.db.prepare('INSERT INTO notes(title, content) VALUES (?, ?)').run(title, content);
    return this.getNote(Number(result.lastInsertRowid))!;
  }

  getNote(id: number): Note | undefined {
    const row = this.db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as NoteRow | undefined;
    return row && this.mapNote(row);
  }

  listNotes(): Note[] {
    return (this.db.prepare('SELECT * FROM notes ORDER BY updated_at DESC, id DESC').all() as NoteRow[]).map(this.mapNote);
  }

  searchNotes(query: string): Note[] {
    const terms = query.match(/[\p{L}\p{N}]+/gu)?.slice(0, 12) ?? [];
    if (!terms.length) return [];
    const expression = terms.map(term => `"${term}"`).join(' AND ');
    return (this.db.prepare('SELECT notes.* FROM note_search JOIN notes ON notes.id = note_search.rowid WHERE note_search MATCH ? ORDER BY rank LIMIT 50').all(expression) as NoteRow[]).map(this.mapNote);
  }

  updateNote(id: number, title: string, content: string): Note | undefined {
    this.db.prepare('UPDATE notes SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(title, content, id);
    return this.getNote(id);
  }

  deleteNote(id: number): boolean {
    return this.db.prepare('DELETE FROM notes WHERE id = ?').run(id).changes > 0;
  }

  deleteMemory(id: number): boolean {
    return this.db.prepare('DELETE FROM memories WHERE id = ?').run(id).changes > 0;
  }

  exportData(): object {
    return { preferences: this.getPreferences(), messages: this.getMessages(), memories: this.listMemories(), notes: this.listNotes() };
  }

  close(): void { this.db.close(); }

  private mapMemory(row: MemoryRow): Memory {
    return { id: row.id, content: row.content, kind: row.kind, createdAt: row.created_at, updatedAt: row.updated_at };
  }

  private mapNote(row: NoteRow): Note {
    return { id: row.id, title: row.title, content: row.content, createdAt: row.created_at, updatedAt: row.updated_at };
  }
}
