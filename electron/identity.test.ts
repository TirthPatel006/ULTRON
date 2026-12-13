import { describe, expect, it } from 'vitest';
import { buildUltronIdentityInstruction } from './identity.js';

describe('centralized ULTRON identity', () => {
  it('distinguishes Tirth Patel as ULTRON creator from underlying cloud model providers', () => {
    const geminiPrompt = buildUltronIdentityInstruction({ provider: 'Gemini', model: 'gemini-3.1-flash-live-preview' });
    expect(geminiPrompt).toContain('created and developed by Tirth Patel');
    expect(geminiPrompt).toContain('gemini-3.1-flash-live-preview');
    expect(geminiPrompt).toContain('Google');
    expect(geminiPrompt).toContain('boss');

    const claudePrompt = buildUltronIdentityInstruction({ provider: 'Anthropic', model: 'claude-sonnet-4-20250514', userAddress: 'sir' });
    expect(claudePrompt).toContain('Tirth Patel');
    expect(claudePrompt).toContain('Anthropic');
    expect(claudePrompt).toContain('sir');
  });
});
