import { describe, expect, it } from 'vitest';
import {
  createDragStateMachine,
  defaultCompanionAppearance,
  migrateAppearance,
  THEME_PRESETS
} from './companion.js';

describe('companion drag, classic orb restoration, and theme presets', () => {
  it('removes automatic cursor following from default appearance', () => {
    expect('cursorFollowing' in defaultCompanionAppearance).toBe(false);
  });

  it('restores Classic LED Orb as the sole appearance and safely migrates old modes', () => {
    expect(defaultCompanionAppearance.appearanceMode).toBe('classic');
    expect(Object.keys(THEME_PRESETS)).toHaveLength(7);
    const migrated = migrateAppearance({ appearanceMode: 'saturn', themePreset: 'quantum_purple', opacity: 0.85 });
    expect(migrated.appearanceMode).toBe('classic');
    expect(migrated.themePreset).toBe('purple');
    expect(migrated.opacity).toBe(0.85);
  });

  it('treats clicks under the 6px threshold as click without dragStart', () => {
    const sm = createDragStateMachine(6);
    sm.pointerDown(1, 100, 100, 0);
    expect(sm.pointerMove(1, 103, 102)).toBe('none');
    expect(sm.isDragging()).toBe(false);
    expect(sm.pointerUp(1, 1)).toBe('click');
    expect(sm.isDragging()).toBe(false);
    expect(sm.isPointerDown()).toBe(false);
  });

  it('starts and ends drag cleanly once movement reaches 6px', () => {
    const sm = createDragStateMachine(6);
    sm.pointerDown(1, 200, 200, 0);
    expect(sm.pointerMove(1, 206, 200)).toBe('drag-start');
    expect(sm.isDragging()).toBe(true);
    expect(sm.pointerUp(1, 1)).toBe('drag-end');
    expect(sm.isDragging()).toBe(false);
  });

  it('resets drag state on cancel, blur, or escape', () => {
    const sm = createDragStateMachine(6);
    sm.pointerDown(2, 50, 50, 0);
    expect(sm.pointerMove(2, 70, 50)).toBe('drag-start');
    expect(sm.cancel()).toBe('drag-end');
    expect(sm.isDragging()).toBe(false);
    expect(sm.isPointerDown()).toBe(false);
    expect(sm.cancel()).toBe('none');
  });
});
