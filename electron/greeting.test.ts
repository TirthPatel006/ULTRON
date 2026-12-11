import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_GREETING_TEXT, WakeGreetingCache } from './greeting.js';

describe('wake-up greeting cache', () => {
  it('caches generated greeting PCM per voice and reuses without API calls', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-greet-'));
    try {
      const cache = new WakeGreetingCache(dir);
      const gen = vi.fn(async () => ({ pcm: Buffer.from([1, 2, 3, 4]).toString('base64'), sampleRate: 24000 }));

      const first = await cache.getOrCreate('Charon', gen, DEFAULT_GREETING_TEXT);
      expect(first?.pcm).toBeTruthy();
      expect(gen).toHaveBeenCalledTimes(1);

      const second = await cache.getOrCreate('Charon', gen, DEFAULT_GREETING_TEXT);
      expect(second?.pcm).toBe(first?.pcm);
      expect(gen).toHaveBeenCalledTimes(1);

      await cache.getOrCreate('Orus', gen, DEFAULT_GREETING_TEXT);
      expect(gen).toHaveBeenCalledTimes(2);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
