import { describe, expect, it } from 'vitest';
import { DEFAULT_GEMINI_VOICE, GEMINI_NATIVE_VOICES, findGeminiVoice, isKnownGeminiVoice } from './voices.js';

describe('gemini native voice catalog', () => {
  it('contains all 30 documented native Gemini voices with Charon default', () => {
    expect(GEMINI_NATIVE_VOICES).toHaveLength(30);
    expect(DEFAULT_GEMINI_VOICE).toBe('Charon');
    expect(isKnownGeminiVoice('Charon')).toBe(true);
    expect(isKnownGeminiVoice('Algenib')).toBe(true);
    expect(isKnownGeminiVoice('Orus')).toBe(true);
    expect(isKnownGeminiVoice('Zubenelgenubi')).toBe(true);
    expect(findGeminiVoice('orus')?.characteristic).toBe('Firm');
  });
});
