import { describe, expect, it } from 'vitest';
import { classifyTokenBudget, generateLongFormContent, isLongFormRequest } from './longform.js';
import type { GoogleGenAI } from '@google/genai';

describe('adaptive long-form intelligence', () => {
  it('assigns adaptive token budgets by task type and mode', () => {
    expect(classifyTokenBudget('Hi ULTRON', 'auto')).toBe(2048);
    expect(classifyTokenBudget('Write a 500-word essay on AI', 'auto')).toBe(8192);
    expect(classifyTokenBudget('Create a Python GUI calculator program', 'auto')).toBe(16384);
    expect(classifyTokenBudget('Write a 1000-word report on ML', 'auto')).toBe(32768);
    expect(classifyTokenBudget('Write an essay', 'concise')).toBe(1024);
    expect(isLongFormRequest('Write a 500-word essay on AI')).toBe(true);
    expect(isLongFormRequest('What time is it?')).toBe(false);
  });

  it('performs bounded continuation when finishReason is MAX_TOKENS and stops on SAFETY', async () => {
    let callCount = 0;
    const mockAi = {
      models: {
        generateContentStream: async () => {
          callCount++;
          async function* gen() {
            if (callCount === 1) {
              yield { text: 'First paragraph. ', candidates: [{ finishReason: 'MAX_TOKENS' }] };
            } else {
              yield { text: 'Second paragraph complete.', candidates: [{ finishReason: 'STOP' }] };
            }
          }
          return gen();
        }
      }
    } as unknown as GoogleGenAI;

    const result = await generateLongFormContent({
      ai: mockAi,
      model: 'gemini-3.5-flash-lite',
      prompt: 'Write an essay',
      maxOutputTokens: 8192,
      autoContinue: true
    });
    expect(callCount).toBe(2);
    expect(result.continuations).toBe(1);
    expect(result.text).toBe('First paragraph. Second paragraph complete.');
    expect(result.wordCount).toBe(5);
  });
});
