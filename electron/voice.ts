import { GoogleGenAI, Modality, type Session, type LiveServerMessage } from '@google/genai';
import { z } from 'zod';
import { toolSchemas, type ToolName } from './agent.js';
import { ULTRON_FUNCTION_DECLARATIONS } from './tools.js';

export type VoiceEvent =
  | { type: 'state'; value: 'idle' | 'connecting' | 'listening' | 'speaking' | 'error' }
  | { type: 'audio'; pcm: string; sampleRate: number }
  | { type: 'transcript'; text: string; speaker: 'user' | 'assistant' }
  | { type: 'interrupted' }
  | { type: 'error'; message: string };

const startSchema = z.object({
  model: z.string().min(1).max(200),
  voice: z.string().min(1).max(100).optional(),
  systemInstruction: z.string().max(8000).optional()
});
const audioSchema = z.object({ pcm: z.string().min(4).max(131072), sampleRate: z.literal(16000) });

/** One active Gemini Live session, with credentials kept in the main process. */
export class GeminiVoice {
  private session?: Session;
  private generation = 0;
  private lastActivity = 0;
  private idleTimer?: NodeJS.Timeout;
  private readonly toolControllers = new Map<string, AbortController>();
  constructor(private readonly apiKey: () => string, private readonly emit: (event: VoiceEvent) => void,
    private readonly executeTool?: (name: ToolName, args: unknown, signal: AbortSignal) => Promise<unknown>) {}

  async start(input: unknown): Promise<void> {
    const { model, voice, systemInstruction } = startSchema.parse(input);
    this.stop();
    const generation = ++this.generation;
    this.emit({ type: 'state', value: 'connecting' });
    const ai = new GoogleGenAI({ apiKey: this.apiKey() });
    try {
      const session = await ai.live.connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          ...(systemInstruction ? { systemInstruction } : {}),
          ...(this.executeTool ? { tools: [{ functionDeclarations: ULTRON_FUNCTION_DECLARATIONS }] } : {}),
          ...(voice ? { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } : {})
        },
        callbacks: {
          onmessage: message => { if (generation === this.generation) this.handleMessage(message); },
          onerror: event => { if (generation === this.generation) this.fail(event.message || 'Voice connection error'); },
          onclose: () => { if (generation === this.generation) this.stop(); }
        }
      });
      if (generation !== this.generation) { session.close(); return; }
      this.session = session;
      this.lastActivity = Date.now();
      this.idleTimer = setInterval(() => {
        if (Date.now() - this.lastActivity > 10 * 60_000) this.stop();
      }, 30_000);
      this.emit({ type: 'state', value: 'listening' });
    } catch (error) {
      if (generation === this.generation) this.fail(error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  sendAudio(input: unknown): void {
    const { pcm } = audioSchema.parse(input);
    if (!this.session) throw new Error('Voice session is disconnected.');
    const bytes = Buffer.from(pcm, 'base64');
    if (!bytes.length || bytes.length % 2 !== 0 || bytes.length > 98304) throw new Error('Invalid PCM audio chunk.');
    this.lastActivity = Date.now();
    this.session.sendRealtimeInput({ audio: { data: pcm, mimeType: 'audio/pcm;rate=16000' } });
  }

  sendVideoFrame(data: string, mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg'): void {
    if (!this.session) return;
    this.lastActivity = Date.now();
    this.session.sendRealtimeInput({ video: { data, mimeType } });
  }

  isConnected(): boolean {
    return Boolean(this.session);
  }

  endSpeech(): void {
    this.session?.sendRealtimeInput({ audioStreamEnd: true });
  }

  interrupt(): void {
    for (const controller of this.toolControllers.values()) controller.abort();
    this.toolControllers.clear();
    this.session?.sendRealtimeInput({ activityStart: {} });
    this.emit({ type: 'interrupted' });
    this.emit({ type: 'state', value: 'listening' });
  }

  stop(emitIdle = true): void {
    ++this.generation;
    for (const controller of this.toolControllers.values()) controller.abort();
    this.toolControllers.clear();
    if (this.idleTimer) clearInterval(this.idleTimer);
    this.idleTimer = undefined;
    this.session?.close();
    this.session = undefined;
    if (emitIdle) this.emit({ type: 'state', value: 'idle' });
  }

  private fail(message: string): void {
    this.emit({ type: 'error', message });
    this.emit({ type: 'state', value: 'error' });
    this.stop(false);
  }

  private handleMessage(message: LiveServerMessage): void {
    this.lastActivity = Date.now();
    for (const id of message.toolCallCancellation?.ids ?? []) {
      this.toolControllers.get(id)?.abort();
      this.toolControllers.delete(id);
    }
    if (message.toolCall?.functionCalls?.length && this.executeTool) {
      const session = this.session;
      const generation = this.generation;
      void (async () => {
        const responses: Array<{ id: string; name: string; response: { result: unknown } }> = [];
        for (const call of message.toolCall!.functionCalls ?? []) {
          const id = call.id;
          if (!id || generation !== this.generation) continue;
          const controller = new AbortController();
          this.toolControllers.set(id, controller);
          let result: unknown;
          try {
            if (!Object.hasOwn(toolSchemas, call.name ?? '')) throw new Error('Unknown tool.');
            result = await this.executeTool!(call.name as ToolName, call.args ?? {}, controller.signal);
          } catch (error) { result = { error: error instanceof Error ? error.message : String(error) }; }
          finally { this.toolControllers.delete(id); }
          if (!controller.signal.aborted) responses.push({ id, name: call.name ?? '', response: { result } });
        }
        if (generation === this.generation && session && responses.length) session.sendToolResponse({ functionResponses: responses });
      })().catch(error => this.emit({ type: 'error', message: error instanceof Error ? error.message : String(error) }));
    }
    const content = message.serverContent;
    if (content?.interrupted) this.emit({ type: 'interrupted' });
    if (content?.inputTranscription?.text) this.emit({ type: 'transcript', speaker: 'user', text: content.inputTranscription.text });
    if (content?.outputTranscription?.text) this.emit({ type: 'transcript', speaker: 'assistant', text: content.outputTranscription.text });
    for (const part of content?.modelTurn?.parts ?? []) {
      if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
        this.emit({ type: 'state', value: 'speaking' });
        this.emit({ type: 'audio', pcm: part.inlineData.data, sampleRate: 24000 });
      }
    }
    if (content?.turnComplete) this.emit({ type: 'state', value: 'listening' });
  }
}

export async function previewGeminiVoice(
  apiKey: string,
  model: string,
  voice: string,
  prompt = 'Say briefly in one short sentence: ULTRON voice check, systems operational.'
): Promise<{ pcm: string; sampleRate: number }> {
  const ai = new GoogleGenAI({ apiKey });
  const chunks: Buffer[] = [];
  return await new Promise((resolve, reject) => {
    let settled = false;
    let session: Session | undefined;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try { session?.close(); } catch { /* ignore */ }
      if (err) reject(err);
      else if (!chunks.length) reject(new Error(`No audio returned for voice ${voice} on ${model}.`));
      else resolve({ pcm: Buffer.concat(chunks).toString('base64'), sampleRate: 24000 });
    };
    const timeout = setTimeout(() => {
      if (chunks.length) finish();
      else finish(new Error(`Voice preview timed out for ${voice}.`));
    }, 12000);

    void ai.live.connect({
      model,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } }
      },
      callbacks: {
        onmessage: message => {
          const content = message.serverContent;
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
              chunks.push(Buffer.from(part.inlineData.data, 'base64'));
            }
          }
          if (content?.turnComplete) finish();
        },
        onerror: event => finish(new Error(event.message || 'Voice preview failed.')),
        onclose: () => { if (!settled) finish(); }
      }
    }).then(connected => {
      session = connected;
      if (settled) { connected.close(); return; }
      connected.sendClientContent({
        turns: [{ role: 'user', parts: [{ text: prompt }] }],
        turnComplete: true
      });
    }).catch(error => finish(error instanceof Error ? error : new Error(String(error))));
  });
}
