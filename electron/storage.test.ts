import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Storage } from './storage.js';

const opened: Array<{ directory: string; storage: Storage }> = [];
function temporaryStorage(): Storage {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-storage-test-'));
  const storage = new Storage(directory);
  opened.push({ directory, storage });
  return storage;
}
afterEach(() => {
  for (const { directory, storage } of opened.splice(0)) {
    storage.close();
    if (path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep)) fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('second brain storage', () => {
  it('indexes and reindexes Markdown notes without losing existing facts', () => {
    const storage = temporaryStorage();
    const fact = storage.createMemory('The codeword is cobalt.');
    const note = storage.createNote('Project plan', '# Launch\nReview the beta checklist');
    expect(storage.searchNotes('beta').map(item => item.id)).toEqual([note.id]);
    storage.updateNote(note.id, 'Project plan', '# Launch\nReview the release checklist');
    expect(storage.searchNotes('beta')).toEqual([]);
    expect(storage.searchNotes('release').map(item => item.id)).toEqual([note.id]);
    expect(storage.searchMemories('codeword').map(item => item.id)).toEqual([fact.id]);
  });

  it('searches conversations and includes notes in export', () => {
    const storage = temporaryStorage();
    storage.replaceMessages(1, [{ role: 'user', text: 'Review the sapphire document' }, { role: 'assistant', text: 'Done' }]);
    storage.createNote('Sapphire', 'Reference material');
    expect(storage.searchMessages('sapphire')).toMatchObject([{ role: 'user', text: 'Review the sapphire document' }]);
    expect(storage.searchMessages('%')).toEqual([]);
    expect(storage.exportData()).toMatchObject({ notes: [{ title: 'Sapphire' }] });
  });

  it('persists onboarding and memory preferences and reindexes edited facts', () => {
    const storage = temporaryStorage();
    storage.savePreferences({ provider: 'Gemini', model: 'gemini-3.5-flash-lite', onboardingComplete: true, memoryEnabled: false });
    const fact = storage.createMemory('Old meeting location is Pune.');
    storage.updateMemory(fact.id, 'New meeting location is Delhi.');
    expect(storage.searchMemories('Pune')).toEqual([]);
    expect(storage.searchMemories('Delhi').map(item => item.id)).toEqual([fact.id]);
    expect(storage.getPreferences()).toMatchObject({ onboardingComplete: true, memoryEnabled: false, model: 'gemini-3.5-flash-lite' });
  });
});
