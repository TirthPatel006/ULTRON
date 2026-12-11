import { afterEach, expect, test, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BackgroundAiScheduler } from './background-ai.js';

const directories: string[] = [];
afterEach(() => { vi.useRealTimers(); for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true }); });
function temporaryPath() { const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-ai-jobs-')); directories.push(directory); return path.join(directory, 'jobs.json'); }

test('recovers a scheduled job after restart and persists its result', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
  const file = temporaryPath();
  const first = new BackgroundAiScheduler(file, async () => 'unused', () => {});
  const added = first.add({ title: 'Briefing', prompt: 'Summarize', model: 'gemini-test', dueAt: '2026-12-10T12:01:00Z' });
  const execute = vi.fn(async () => 'Done');
  const resumed = new BackgroundAiScheduler(file, execute, () => {});
  resumed.start();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(execute).toHaveBeenCalledOnce();
  expect(resumed.events()).toEqual([{ jobId: added.id, at: '2026-12-10T12:01:00.000Z', status: 'completed', result: 'Done' }]);
  expect(new BackgroundAiScheduler(file, execute, () => {}).events()).toHaveLength(1);
  resumed.stop();
});

test('recurring job skips missed intervals and cancellation stops future runs', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
  const execute = vi.fn(async () => 'OK');
  const scheduler = new BackgroundAiScheduler(temporaryPath(), execute, () => {});
  const job = scheduler.add({ title: 'Check', prompt: 'Status?', model: 'gemini-test', dueAt: '2026-12-10T12:01:00Z', repeatMinutes: 5 });
  scheduler.start();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(scheduler.list()[0].dueAt).toBe('2026-12-10T12:06:00.000Z');
  expect(scheduler.cancel(job.id)).toBe(true);
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(execute).toHaveBeenCalledOnce();
  scheduler.stop();
});

test('rejects malformed jobs before persistence', () => {
  const file = temporaryPath();
  const scheduler = new BackgroundAiScheduler(file, async () => '', () => {});
  expect(() => scheduler.add({ title: 'Bad', prompt: '', model: 'gemini-test', dueAt: 'not-a-date' })).toThrow();
  expect(fs.existsSync(file)).toBe(false);
});

test('cancels an active request and records cancellation after restart', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
  const file = temporaryPath();
  const execute = vi.fn((_job: unknown, signal: AbortSignal) => new Promise<string>((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })));
  const scheduler = new BackgroundAiScheduler(file, execute, () => {});
  const job = scheduler.add({ title: 'Cancel', prompt: 'Long task', model: 'gemini-test', dueAt: '2026-12-10T12:01:00Z' });
  scheduler.start();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(execute).toHaveBeenCalledOnce();
  expect(scheduler.cancel(job.id)).toBe(true);
  await Promise.resolve();
  expect(new BackgroundAiScheduler(file, execute, () => {}).events()).toEqual([{ jobId: job.id, at: '2026-12-10T12:01:00.000Z', status: 'cancelled', result: 'Cancelled by user' }]);
  scheduler.stop();
});
