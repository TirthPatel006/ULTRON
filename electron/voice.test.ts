import { describe, expect, it, vi } from 'vitest';
import { GeminiVoice } from './voice.js';

describe('Gemini Live tool responses', () => {
  it('executes a validated call and returns its result with the server call ID', async () => {
    const execute = vi.fn(async () => ({ value: 42 }));
    const sendToolResponse = vi.fn();
    const voice = new GeminiVoice(() => 'unused', vi.fn(), execute);
    const internals = voice as unknown as { session: { sendToolResponse: typeof sendToolResponse }; handleMessage(message: unknown): void };
    internals.session = { sendToolResponse };
    internals.handleMessage({ toolCall: { functionCalls: [{ id: 'call-1', name: 'calculate', args: { operation: 'multiply', a: 6, b: 7 } }] } });
    await vi.waitFor(() => expect(sendToolResponse).toHaveBeenCalledOnce());
    expect(execute).toHaveBeenCalledWith('calculate', { operation: 'multiply', a: 6, b: 7 }, expect.any(AbortSignal));
    expect(sendToolResponse).toHaveBeenCalledWith({ functionResponses: [{ id: 'call-1', name: 'calculate', response: { result: { value: 42 } } }] });
  });

  it('rejects an unregistered tool without invoking the executor', async () => {
    const execute = vi.fn();
    const sendToolResponse = vi.fn();
    const voice = new GeminiVoice(() => 'unused', vi.fn(), execute);
    const internals = voice as unknown as { session: { sendToolResponse: typeof sendToolResponse }; handleMessage(message: unknown): void };
    internals.session = { sendToolResponse };
    internals.handleMessage({ toolCall: { functionCalls: [{ id: 'call-2', name: 'shell', args: {} }] } });
    await vi.waitFor(() => expect(sendToolResponse).toHaveBeenCalledOnce());
    expect(execute).not.toHaveBeenCalled();
    expect(sendToolResponse.mock.calls[0][0].functionResponses[0].response.result.error).toBe('Unknown tool.');
  });

  it('aborts pending execution when speech is interrupted', async () => {
    let signal: AbortSignal | undefined;
    const execute = vi.fn(async (_name, _args, activeSignal: AbortSignal) => {
      signal = activeSignal;
      return await new Promise<unknown>(() => {});
    });
    const sendToolResponse = vi.fn();
    const sendRealtimeInput = vi.fn();
    const voice = new GeminiVoice(() => 'unused', vi.fn(), execute);
    const internals = voice as unknown as { session: { sendToolResponse: typeof sendToolResponse; sendRealtimeInput: typeof sendRealtimeInput }; handleMessage(message: unknown): void };
    internals.session = { sendToolResponse, sendRealtimeInput };
    internals.handleMessage({ toolCall: { functionCalls: [{ id: 'call-3', name: 'current_time', args: {} }] } });
    await vi.waitFor(() => expect(signal).toBeDefined());
    voice.interrupt();
    expect(signal?.aborted).toBe(true);
    expect(sendToolResponse).not.toHaveBeenCalled();
  });
});
