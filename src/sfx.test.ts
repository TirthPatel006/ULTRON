import { describe, expect, it } from 'vitest';
import { DEFAULT_SOUND_SETTINGS, SOUND_RECIPES, normalizeSoundSettings, shouldPlaySound } from '../sfx.js';

describe('sound effects engine', () => {
  it('defines all required ULTRON sound events', () => {
    const required = [
      'startup', 'shutdown', 'materialize', 'dematerialize', 'wake',
      'mic_on', 'mic_off', 'listen_start', 'listen_stop', 'think_start',
      'tool_start', 'tool_done', 'success', 'error', 'notification',
      'crt_open', 'crt_close', 'ui_click', 'connected', 'disconnected', 'emergency_stop'
    ];
    for (const name of required) {
      expect(typeof SOUND_RECIPES[name]).toBe('function');
    }
  });

  it('respects category toggles, mute, quiet mode, and cooldowns', () => {
    const map = new Map<string, number>();
    const settings = normalizeSoundSettings({ ...DEFAULT_SOUND_SETTINGS, categories: { ...DEFAULT_SOUND_SETTINGS.categories, listening: false } });
    expect(shouldPlaySound('listen_start', settings, map, 1000)).toBe(false);
    expect(shouldPlaySound('success', settings, map, 1000)).toBe(true);

    const quiet = normalizeSoundSettings({ quietMode: true });
    expect(shouldPlaySound('ui_click', quiet, map, 1000)).toBe(false);
    expect(shouldPlaySound('error', quiet, map, 1000)).toBe(true);

    map.set('error', 1000);
    expect(shouldPlaySound('error', quiet, map, 1100)).toBe(false);
    expect(shouldPlaySound('error', quiet, map, 1500)).toBe(true);

    const muted = normalizeSoundSettings({ muted: true });
    expect(shouldPlaySound('startup', muted, map, 2000, true)).toBe(false);
  });
});
