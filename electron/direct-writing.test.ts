import { describe, expect, it } from 'vitest';
import {
  chunkBatchSizeForMode,
  countWords,
  DirectWritingEngine,
  extractTargetWordCount
} from './direct-writing.js';

describe('direct streaming writing engine', () => {
  it('parses target word counts and writing mode batch sizes', () => {
    expect(extractTargetWordCount('Write a 500-word essay about AI')).toBe(500);
    expect(extractTargetWordCount('Create a Python script')).toBeNull();
    expect(countWords('Hello world   from ULTRON')).toBe(4);
    expect(chunkBatchSizeForMode('natural_typing')).toBeLessThan(chunkBatchSizeForMode('live_streaming'));
    expect(chunkBatchSizeForMode('live_streaming')).toBeLessThan(chunkBatchSizeForMode('fast_writing'));
  });

  it('prepares destination first, streams incremental chunks, and avoids duplicates', async () => {
    const engine = new DirectWritingEngine();
    const order: string[] = [];
    const inserted: string[] = [];

    const fakeAi = {
      models: {
        generateContentStream: async () => (async function* () {
          order.push('stream_chunk_1');
          yield { text: 'Artificial intelligence is transforming modern software development and scientific discovery across every major industry. ' };
          order.push('stream_chunk_2');
          yield { text: 'By combining perception, reasoning, and reliable automation, assistants help humans solve complex problems faster.', candidates: [{ finishReason: 'STOP' }] };
        })()
      }
    } as never;

    const result = await engine.run({
      ai: fakeAi,
      model: 'gemini-2.5-flash',
      prompt: 'Write a short essay about AI',
      targetApp: 'Notepad',
      mode: 'live_streaming',
      prepareTarget: async () => {
        order.push('prepare_target');
        return { windowTitle: 'Untitled - Notepad' };
      },
      isTargetFocused: async () => true,
      insertChunk: async chunk => {
        order.push('insert_chunk');
        inserted.push(chunk);
      }
    });

    expect(order[0]).toBe('prepare_target');
    expect(result.wordsInserted).toBeGreaterThan(20);
    expect(result.status.state).toBe('completed');
    expect(inserted.join('')).toContain('Artificial intelligence is transforming');
  });

  it('pauses on focus loss and resumes without duplicating text', async () => {
    const engine = new DirectWritingEngine();
    const inserted: string[] = [];
    let focused = true;

    const fakeAi = {
      models: {
        generateContentStream: async () => (async function* () {
          yield { text: 'First paragraph of the document that exceeds the live streaming chunk threshold easily and triggers immediate insertion. ' };
          focused = false;
          setTimeout(() => {
            focused = true;
            void engine.resume();
          }, 40);
          yield { text: 'Second paragraph written cleanly after the user refocuses the target editor window without duplicating anything.', candidates: [{ finishReason: 'STOP' }] };
        })()
      }
    } as never;

    const result = await engine.run({
      ai: fakeAi,
      model: 'gemini-2.5-flash',
      prompt: 'Write two paragraphs',
      targetApp: 'Notepad',
      mode: 'live_streaming',
      prepareTarget: async () => ({ windowTitle: 'Untitled - Notepad' }),
      isTargetFocused: async () => focused,
      insertChunk: async chunk => { inserted.push(chunk); }
    });

    const combined = inserted.join('');
    expect(combined.match(/First paragraph/g)?.length).toBe(1);
    expect(combined.match(/Second paragraph/g)?.length).toBe(1);
    expect(result.status.state).toBe('completed');
  });
});
