import { describe, expect, it } from 'vitest';
import { computeThemeTokens, GLOBAL_THEMES } from './theme';

describe('global dynamic theme engine', () => {
  it('provides all 7 color presets and generates readable accent tokens', () => {
    expect(Object.keys(GLOBAL_THEMES)).toHaveLength(7);

    const crimson = computeThemeTokens(GLOBAL_THEMES.crimson.primary);
    expect(crimson['--accent']).toBe('#ff334f');
    expect(crimson['--accent-rgb']).toBe('255, 51, 79');

    const white = computeThemeTokens(GLOBAL_THEMES.white.primary);
    expect(white['--accent']).toBe('#ffffff');
    expect(white['--accent-ink']).toBe('#100609'); // dark ink on white accent
    expect(white['--selected-text']).toBe('#FFFFFF');

    const gold = computeThemeTokens(GLOBAL_THEMES.gold.primary);
    expect(gold['--accent-ink']).toBe('#100609'); // dark ink on bright gold accent
    expect(gold['--selected-text']).toBe('#FFFFFF');

    const emerald = computeThemeTokens(GLOBAL_THEMES.emerald.primary);
    expect(emerald['--orb-primary']).toBe('#22c55e');
  });
});
