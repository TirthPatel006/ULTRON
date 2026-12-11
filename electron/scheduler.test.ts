import { afterEach, expect, test, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ReminderScheduler } from './scheduler.js';

const directories: string[] = [];
afterEach(() => { vi.useRealTimers(); for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true }); });
function temporaryPath() { const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-reminder-')); directories.push(directory); return path.join(directory, 'reminders.json'); }

test('persists reminders and recovers a due reminder after restart', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
  const file = temporaryPath();
  const first = new ReminderScheduler(file, () => {});
  const added = first.add({ title: 'Review notes', dueAt: '2026-12-10T12:01:00Z' });
  first.stop();
  const events: string[] = [];
  const resumed = new ReminderScheduler(file, event => events.push(event.reminder.id));
  resumed.start();
  vi.advanceTimersByTime(60_000);
  expect(events).toEqual([added.id]);
  expect(resumed.list()[0].completedAt).toBeDefined();
  resumed.stop();
});

test('cancellation prevents notification', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
  const events: string[] = [];
  const scheduler = new ReminderScheduler(temporaryPath(), event => events.push(event.reminder.id));
  const reminder = scheduler.add({ title: 'Cancel me', dueAt: '2026-12-10T12:01:00Z' });
  scheduler.start();
  expect(scheduler.cancel(reminder.id)).toBe(true);
  vi.advanceTimersByTime(60_000);
  expect(events).toEqual([]);
  scheduler.stop();
});
