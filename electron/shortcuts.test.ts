import { describe, expect, it, vi } from 'vitest';
import { defaultShortcuts, ShortcutManager } from './shortcuts.js';

describe('global shortcuts', () => {
  const actions = { voice: vi.fn(), input: vi.fn(), summon: vi.fn(), screen: vi.fn(), region: vi.fn(), companion: vi.fn(), cancel: vi.fn() };
  it('registers distinct shortcuts and invokes the mapped action', () => {
    const handlers = new Map<string, () => void>();
    const backend = { register: vi.fn((key: string, callback: () => void) => { handlers.set(key, callback); return true; }), unregister: vi.fn((key: string) => { handlers.delete(key); }) };
    const manager = new ShortcutManager(backend, actions);
    expect(manager.configure(defaultShortcuts)).toEqual({});
    handlers.get(defaultShortcuts.cancel)?.();
    expect(actions.cancel).toHaveBeenCalledOnce();
    handlers.get(defaultShortcuts.region)?.();
    expect(actions.region).toHaveBeenCalledOnce();
    manager.dispose();
    expect(handlers.size).toBe(0);
  });
  it('reports Windows conflicts and duplicate ULTRON bindings', () => {
    const backend = { register: vi.fn((key: string) => key !== defaultShortcuts.voice), unregister: vi.fn() };
    const manager = new ShortcutManager(backend, actions);
    const errors = manager.configure({ ...defaultShortcuts, input: defaultShortcuts.voice });
    expect(errors.voice).toMatch(/unavailable/);
    expect(errors.input).toMatch(/duplicates/);
  });
  it('rejects invalid accelerator strings', () => {
    const manager = new ShortcutManager({ register: vi.fn(() => true), unregister: vi.fn() }, actions);
    expect(() => manager.configure({ ...defaultShortcuts, voice: 'cmd.exe /c erase' })).toThrow();
  });
});
