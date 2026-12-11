import type { GoogleGenAI } from '@google/genai';

export type ResponseLengthMode = 'auto' | 'concise' | 'balanced' | 'detailed' | 'extended';

export type ResponseConfig = {
  lengthMode: ResponseLengthMode;
  textModel: string;
  maxOutputTokens: number;
  longFormEnabled: boolean;
  autoContinue: boolean;
  taskTimeoutMs: number;
  readLongAloud: boolean;
  displayCompleteTranscript: boolean;
};

export const defaultResponseConfig: ResponseConfig = {
  lengthMode: 'auto',
  textModel: '',
  maxOutputTokens: 16384,
  longFormEnabled: true,
  autoContinue: true,
  taskTimeoutMs: 120_000,
  readLongAloud: false,
  displayCompleteTranscript: true
};

export function classifyTokenBudget(prompt: string, mode: ResponseLengthMode = 'auto', configuredMax = 32768): number {
  const cap = Math.max(512, Math.min(32768, configuredMax));
  if (mode === 'concise') return Math.min(1024, cap);
  if (mode === 'balanced') return Math.min(4096, cap);
  if (mode === 'detailed') return Math.min(16384, cap);
  if (mode === 'extended') return Math.min(32768, cap);

  const lower = prompt.toLowerCase();
  if (/\b(report|documentation|comprehensive|in-depth|whitepaper|1000[- ]word|1500[- ]word|2000[- ]word)\b/.test(lower)) {
    return Math.min(32768, cap);
  }
  if (/\b(program|code|script|python|typescript|javascript|react|gui|calculator|class|function|implement|build an? app|100\+?\s*lines)\b/.test(lower)) {
    return Math.min(16384, cap);
  }
  if (/\b(essay|article|story|ielts|write\s+(?:a|an)\s+\d*[- ]?word|500[- ]word|250[- ]word|paragraphs?)\b/.test(lower)) {
    return Math.min(8192, cap);
  }
  if (/\b(explain|compare|describe|guide|tutorial|summarize|summary|how does|why does)\b/.test(lower)) {
    return Math.min(4096, cap);
  }
  return Math.min(2048, cap);
}

export function isLongFormRequest(prompt: string): boolean {
  return classifyTokenBudget(prompt, 'auto') >= 4096;
}

export type LongFormResult = {
  text: string;
  finishReason: string;
  continuations: number;
  wordCount: number;
  lineCount: number;
};

export async function generateLongFormContent(options: {
  ai: GoogleGenAI;
  model: string;
  prompt: string;
  systemInstruction?: string;
  maxOutputTokens: number;
  autoContinue?: boolean;
  maxContinuations?: number;
  signal?: AbortSignal;
  onChunk?: (accumulatedText: string) => void;
  onProgress?: (status: string) => void;
}): Promise<LongFormResult> {
  const maxContinuations = options.autoContinue === false ? 0 : (options.maxContinuations ?? 3);
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
    { role: 'user', parts: [{ text: options.prompt }] }
  ];

  let fullText = '';
  let finishReason = 'STOP';
  let continuations = 0;

  for (let pass = 0; pass <= maxContinuations; pass++) {
    if (options.signal?.aborted) throw new Error('Long-form generation cancelled.');
    if (pass > 0) {
      continuations++;
      options.onProgress?.(`Continuing long-form generation (part ${pass + 1})...`);
      contents.push({ role: 'model', parts: [{ text: fullText.slice(-3000) }] });
      contents.push({
        role: 'user',
        parts: [{ text: 'Continue seamlessly from the exact point where your previous output stopped. Do not repeat any already-written sentences or sections.' }]
      });
    } else {
      options.onProgress?.('Generating complete response...');
    }

    const stream = await options.ai.models.generateContentStream({
      model: options.model,
      contents,
      config: {
        ...(options.systemInstruction ? { systemInstruction: options.systemInstruction } : {}),
        maxOutputTokens: options.maxOutputTokens,
        abortSignal: options.signal
      }
    });

    let passText = '';
    for await (const chunk of stream) {
      if (options.signal?.aborted) throw new Error('Long-form generation cancelled.');
      const delta = chunk.text ?? '';
      if (delta) {
        passText += delta;
        options.onChunk?.(fullText ? `${fullText}${passText}` : passText);
      }
      const candidateReason = chunk.candidates?.[0]?.finishReason;
      if (candidateReason) finishReason = String(candidateReason);
    }

    fullText += passText;
    if (finishReason !== 'MAX_TOKENS' || !passText.trim()) break;
  }

  const trimmed = fullText.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const lineCount = trimmed ? trimmed.split(/\r?\n/).length : 0;
  return { text: trimmed, finishReason, continuations, wordCount, lineCount };
}
