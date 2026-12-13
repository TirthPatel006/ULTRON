import { describe, expect, it } from 'vitest';
import { clampPercent, getSettingsTarget, osSchemas, WindowsControlService } from './windows-control.js';

describe('native windows OS controls', () => {
  it('validates volume/brightness schemas and percentage bounds', () => {
    expect(clampPercent(-12)).toBe(0);
    expect(clampPercent(145)).toBe(100);
    expect(clampPercent(42.6)).toBe(43);
    expect(() => osSchemas.os_set_volume.parse({ level: 101 })).toThrow();
    expect(() => osSchemas.os_set_volume.parse({ level: 40 })).not.toThrow();
    expect(() => osSchemas.os_set_brightness.parse({ level: 60 })).not.toThrow();
    expect(() => osSchemas.os_power_action.parse({ action: 'lock' })).not.toThrow();
  });

  it('maps validated Windows settings URIs and reports real system info', async () => {
    expect(getSettingsTarget('bluetooth')).toBe('ms-settings:bluetooth');
    expect(getSettingsTarget('task_manager')).toBe('taskmgr.exe');
    const svc = new WindowsControlService();
    const info = await svc.execute('os_get_system_info', {}, async () => {}) as { cpuCores: number; totalMemoryGb: number };
    expect(info.cpuCores).toBeGreaterThan(0);
    expect(info.totalMemoryGb).toBeGreaterThan(0);
  });
});
