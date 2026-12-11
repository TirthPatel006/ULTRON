import { describe, expect, it, vi } from 'vitest';
import { DesktopAutomation, validateUserPath } from './automation.js';
import { AgentEngine } from './agent.js';

describe('desktop automation policy', () => {
  it('rejects unknown apps, websites with unsafe schemes, and arbitrary shortcuts', async () => {
    const native = vi.fn(async () => ({}));
    const desktop = new DesktopAutomation(native);
    await expect(desktop.execute('desktop_launch_app', { app: 'powershell' })).rejects.toThrow();
    await expect(desktop.execute('desktop_open_website', { url: 'file:///secrets' })).rejects.toThrow();
    await expect(desktop.execute('desktop_shortcut', { shortcut: 'alt_f4' })).rejects.toThrow();
    expect(native).not.toHaveBeenCalled();
  });
  it('only allows profile paths and rejects hidden configuration paths', () => {
    expect(() => validateUserPath('C:\\Windows\\System32', false)).toThrow('user profile');
    expect(() => validateUserPath(requireHome() + '\\.ssh\\id_rsa', false)).toThrow('Hidden');
  });
  it('requires approval before mutating desktop state', async () => {
    const native = vi.fn(async () => ({ moved: true }));
    const desktop = new DesktopAutomation(native);
    const storage = { searchMemories: vi.fn(() => []), createMemory: vi.fn() };
    const scheduler = { add: vi.fn() };
    const agent = new AgentEngine(storage as never, scheduler as never, async () => false, desktop);
    await expect(agent.run([{ name: 'desktop_move_mouse', arguments: { x: 1, y: 2 } }])).rejects.toThrow('Permission denied');
    expect(native).not.toHaveBeenCalled();
    expect(await agent.run([{ name: 'desktop_list_windows', arguments: {} }])).toEqual([{ moved: true }]);
    expect(native).toHaveBeenCalledTimes(1);
  });
  it('validates desktop arguments before requesting permission', async () => {
    const approve = vi.fn(async () => true);
    const desktop = new DesktopAutomation(vi.fn(async () => ({})));
    const agent = new AgentEngine({ searchMemories: vi.fn(() => []), createMemory: vi.fn() } as never, { add: vi.fn() } as never, approve, desktop);
    await expect(agent.run([{ name: 'desktop_launch_app', arguments: { app: 'cmd' } }])).rejects.toThrow();
    expect(approve).not.toHaveBeenCalled();
  });
  it('opens an allowlisted known folder through the desktop opener', async () => {
    const openPath = vi.fn(async () => '');
    const desktop = new DesktopAutomation(undefined, undefined, openPath);
    const result = await desktop.execute('desktop_open_known_folder', { folder: 'downloads' });
    expect(result).toEqual({ opened: 'Downloads' });
    expect(openPath).toHaveBeenCalledWith(expect.stringMatching(/Downloads$/));
  });
});

function requireHome() { return process.env.USERPROFILE || process.env.HOME || ''; }
