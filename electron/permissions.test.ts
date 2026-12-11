import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PermissionManager, toolToPermission } from './permissions.js';

describe('persistent permission manager', () => {
  it('persists routine permissions and respects allow_once and denial', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-perm-'));
    const file = path.join(dir, 'permissions.json');
    try {
      const pm = new PermissionManager(file);
      expect(pm.isConfigured()).toBe(false);
      expect(pm.check('screen_capture')).toBe('ask');

      pm.enableAllRoutine();
      expect(pm.isConfigured()).toBe(true);
      expect(pm.check('screen_capture')).toBe('allow');
      expect(pm.check('app_launching')).toBe('allow');
      expect(pm.check('keyboard_interaction')).toBe('allow');

      pm.setMode('screen_capture', 'denied');
      expect(pm.check('screen_capture')).toBe('deny');

      pm.setMode('mcp_integrations', 'allow_once');
      expect(pm.check('mcp_integrations')).toBe('allow');
      expect(pm.check('mcp_integrations')).toBe('ask');

      const reloaded = new PermissionManager(file);
      expect(reloaded.isConfigured()).toBe(true);
      expect(reloaded.check('screen_capture')).toBe('deny');
      expect(reloaded.check('app_launching')).toBe('allow');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('maps tools to capabilities and enforces alwaysConfirm on destructive actions', () => {
    expect(toolToPermission('launch_application')?.capability).toBe('app_launching');
    expect(toolToPermission('inspect_current_screen')?.capability).toBe('screen_capture');
    expect(toolToPermission('desktop_close_window')?.alwaysConfirm).toBe(true);
    expect(toolToPermission('desktop_copy_file')?.alwaysConfirm).toBe(true);
  });
});
