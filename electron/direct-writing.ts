import type { GoogleGenAI } from '@google/genai';
import { classifyTokenBudget, type ResponseLengthMode } from './longform.js';

export type WritingMode = 'live_streaming' | 'natural_typing' | 'fast_writing' | 'complete_paste';

export type DirectWritingState =
  | 'idle'
  | 'resolving_target'
  | 'launching_app'
  | 'waiting_for_window'
  | 'activating_target'
  | 'verifying_document'
  | 'streaming'
  | 'paused_focus'
  | 'paused_user'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'error';

export type DirectWritingStatus = {
  active: boolean;
  paused: boolean;
  state: DirectWritingState;
  mode: WritingMode;
  targetApp: string;
  targetWindow: string;
  wordsInserted: number;
  charsInserted: number;
  targetWords: number | null;
  lastError: string | null;
};

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function extractTargetWordCount(prompt: string): number | null {
  const match = prompt.match(/\b(\d{2,5})[- ]?words?\b/i);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) && n >= 20 && n <= 20000 ? n : null;
}

export function chunkBatchSizeForMode(mode: WritingMode): number {
  if (mode === 'natural_typing') return 28;
  if (mode === 'live_streaming') return 90;
  if (mode === 'fast_writing') return 320;
  return 100_000;
}

export class DirectWritingEngine {
  private state: DirectWritingState = 'idle';
  private mode: WritingMode = 'live_streaming';
  private targetApp = '';
  private targetWindow = '';
  private insertedText = '';
  private pendingBuffer = '';
  private targetWords: number | null = null;
  private lastError: string | null = null;
  private abortController?: AbortController;
  private resumeWaiters: Array<() => void> = [];
  private activeInsertFn?: (chunk: string) => Promise<void>;

  status(): DirectWritingStatus {
    return {
      active: this.state === 'resolving_target' || this.state === 'launching_app' || this.state === 'waiting_for_window' || this.state === 'activating_target' || this.state === 'verifying_document' || this.state === 'streaming' || this.state === 'paused_focus' || this.state === 'paused_user',
      paused: this.state === 'paused_focus' || this.state === 'paused_user',
      state: this.state,
      mode: this.mode,
      targetApp: this.targetApp,
      targetWindow: this.targetWindow,
      wordsInserted: countWords(this.insertedText),
      charsInserted: this.insertedText.length,
      targetWords: this.targetWords,
      lastError: this.lastError
    };
  }

  setMode(mode: WritingMode): DirectWritingStatus {
    this.mode = mode;
    return this.status();
  }

  pause(byUser = true): DirectWritingStatus {
    if (this.state === 'streaming' || this.state === 'verifying_document' || this.state === 'activating_target') {
      this.state = byUser ? 'paused_user' : 'paused_focus';
    }
    return this.status();
  }

  async resume(): Promise<DirectWritingStatus> {
    if (this.state === 'paused_user' || this.state === 'paused_focus') {
      this.state = 'streaming';
      const waiters = this.resumeWaiters.splice(0);
      for (const w of waiters) w();
      if (this.pendingBuffer && this.activeInsertFn) {
        await this.flushPending(this.activeInsertFn);
      }
    }
    return this.status();
  }

  stop(): DirectWritingStatus {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = undefined;
    }
    if (this.state !== 'completed' && this.state !== 'idle') {
      this.state = 'cancelled';
    }
    const waiters = this.resumeWaiters.splice(0);
    for (const w of waiters) w();
    return this.status();
  }

  private async waitIfPaused(signal: AbortSignal): Promise<void> {
    while ((this.state === 'paused_user' || this.state === 'paused_focus') && !signal.aborted) {
      await new Promise<void>(resolve => {
        const onAbort = () => resolve();
        signal.addEventListener('abort', onAbort, { once: true });
        this.resumeWaiters.push(() => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        });
      });
    }
    if (signal.aborted) throw new Error('Direct writing cancelled.');
  }

  private async flushPending(insertChunk: (chunk: string) => Promise<void>): Promise<void> {
    if (!this.pendingBuffer) return;
    const chunk = this.pendingBuffer;
    await insertChunk(chunk);
    this.insertedText += chunk;
    this.pendingBuffer = '';
  }

  async run(options: {
    ai: GoogleGenAI;
    model: string;
    prompt: string;
    targetApp: string;
    mode?: WritingMode;
    lengthMode?: ResponseLengthMode;
    maxOutputTokens?: number;
    systemInstruction?: string;
    prepareTarget: (setPhase?: (state: DirectWritingState, msg: string) => void) => Promise<{ windowTitle: string }>;
    isTargetFocused: () => Promise<boolean>;
    insertChunk: (chunk: string) => Promise<void>;
    onProgress?: (status: DirectWritingStatus, message: string) => void;
    signal?: AbortSignal;
  }): Promise<{
    wordsInserted: number;
    charsInserted: number;
    targetWindow: string;
    finishReason: string;
    status: DirectWritingStatus;
  }> {
    this.stop();
    const controller = new AbortController();
    this.abortController = controller;
    if (options.signal) {
      options.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    this.mode = options.mode ?? this.mode;
    this.targetApp = options.targetApp;
    this.targetWindow = options.targetApp;
    this.insertedText = '';
    this.pendingBuffer = '';
    this.targetWords = extractTargetWordCount(options.prompt);
    this.lastError = null;
    this.state = 'resolving_target';
    this.activeInsertFn = options.insertChunk;

    options.onProgress?.(this.status(), `Resolving ${options.targetApp}...`);
    const prep = await options.prepareTarget((phase, msg) => {
      this.state = phase;
      options.onProgress?.(this.status(), msg);
    });
    this.targetWindow = prep.windowTitle || options.targetApp;
    this.state = 'verifying_document';
    options.onProgress?.(this.status(), `Ready in ${this.targetWindow} — starting generation...`);
    this.state = 'streaming';

    const budget = classifyTokenBudget(options.prompt, options.lengthMode ?? 'auto', options.maxOutputTokens ?? 32768);
    const batchSize = chunkBatchSizeForMode(this.mode);
    let finishReason = 'STOP';
    let lastProgressWords = 0;

    const tryInsertChunk = async (chunk: string) => {
      if (!chunk) return;
      this.pendingBuffer += chunk;
      await this.waitIfPaused(controller.signal);
      const focused = await options.isTargetFocused();
      if (!focused) {
        this.state = 'paused_focus';
        options.onProgress?.(this.status(), `Paused writing — refocus ${this.targetWindow} to resume.`);
        await this.waitIfPaused(controller.signal);
      }
      await this.flushPending(options.insertChunk);
      const words = countWords(this.insertedText);
      if (words - lastProgressWords >= 35) {
        lastProgressWords = words;
        const msg = this.targetWords
          ? `Writing in progress — ${words} / ${this.targetWords} words`
          : `Writing in progress — ${words} words`;
        options.onProgress?.(this.status(), msg);
      }
    };

    try {
      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
        { role: 'user', parts: [{ text: options.prompt }] }
      ];

      for (let pass = 0; pass <= 3; pass++) {
        if (controller.signal.aborted) throw new Error('Direct writing cancelled.');
        if (pass > 0) {
          contents.push({ role: 'model', parts: [{ text: this.insertedText.slice(-3000) }] });
          contents.push({
            role: 'user',
            parts: [{ text: 'Continue seamlessly from the exact point where your previous output stopped. Do not repeat any sentences.' }]
          });
        }

        const stream = await options.ai.models.generateContentStream({
          model: options.model,
          contents,
          config: {
            ...(options.systemInstruction ? { systemInstruction: options.systemInstruction } : {}),
            maxOutputTokens: budget,
            abortSignal: controller.signal
          }
        });

        let passBuffer = '';
        let passText = '';
        for await (const chunk of stream) {
          if (controller.signal.aborted) throw new Error('Direct writing cancelled.');
          const delta = chunk.text ?? '';
          if (delta) {
            passText += delta;
            passBuffer += delta;
            if (this.mode !== 'complete_paste' && passBuffer.length >= batchSize) {
              const toWrite = passBuffer;
              passBuffer = '';
              await tryInsertChunk(toWrite);
            }
          }
          const reason = chunk.candidates?.[0]?.finishReason;
          if (reason) finishReason = String(reason);
        }

        if (passBuffer) {
          await tryInsertChunk(passBuffer);
        }
        if (finishReason !== 'MAX_TOKENS' || !passText.trim()) break;
      }

      this.state = 'completed';
      const finalStatus = this.status();
      options.onProgress?.(finalStatus, `Completed — ${finalStatus.wordsInserted} words written into ${this.targetWindow}.`);
      return {
        wordsInserted: finalStatus.wordsInserted,
        charsInserted: finalStatus.charsInserted,
        targetWindow: this.targetWindow,
        finishReason,
        status: finalStatus
      };
    } catch (error) {
      if (controller.signal.aborted) {
        this.state = 'cancelled';
      } else {
        this.state = 'error';
        this.lastError = error instanceof Error ? error.message : String(error);
      }
      throw error;
    } finally {
      this.activeInsertFn = undefined;
      if (this.abortController === controller) this.abortController = undefined;
    }
  }
}
