export type ScreenDiagnosticEntry = {
  at: string;
  stage: 'capture' | 'encode' | 'permission' | 'transmit' | 'analyze' | 'sharing';
  ok: boolean;
  sourceId?: string;
  dimensions?: string;
  mimeType?: string;
  bytes?: number;
  model?: string;
  latencyMs?: number;
  activeApp?: string;
  detail?: string;
};

export type ScreenContextSnapshot = {
  capturedAt: string;
  displayId: string;
  activeTitle: string;
  activeProcess: string;
  width: number;
  height: number;
  scaleFactor: number;
};

const SCREEN_INTENT_PATTERNS = [
  /\b(on my screen|on the screen|current screen|see my screen|look at (this|my screen)|what am i looking at)\b/i,
  /\b(what('?s| is) (wrong|displayed|shown|happening)|explain (this|the) (error|code|page|screen|dialog))\b/i,
  /\b(where (is|should i click)|show me where|highlight|read (this|the) (number|result|text|paragraph)|what about now)\b/i
];

export function hasScreenIntent(text: string): boolean {
  return SCREEN_INTENT_PATTERNS.some(pattern => pattern.test(text));
}

export class ScreenDiagnostics {
  private readonly entries: ScreenDiagnosticEntry[] = [];

  record(entry: Omit<ScreenDiagnosticEntry, 'at'>): void {
    this.entries.push({ ...entry, at: new Date().toISOString() });
    if (this.entries.length > 100) this.entries.shift();
  }

  recent(limit = 30): ScreenDiagnosticEntry[] {
    return this.entries.slice(-limit);
  }
}

export function fastFrameSignature(buf: Buffer): string {
  if (!buf.length) return '0';
  let acc = buf.length;
  const step = Math.max(1, Math.floor(buf.length / 64));
  for (let i = 0; i < buf.length; i += step) {
    acc = (acc * 31 + buf[i]) >>> 0;
  }
  return `${buf.length}:${acc.toString(16)}`;
}

export class LiveScreenSharing {
  private timer?: NodeJS.Timeout;
  private timeoutTimer?: NodeJS.Timeout;
  private lastSig = '';
  private active = false;
  private framesSent = 0;

  isActive(): boolean {
    return this.active;
  }

  status(): { active: boolean; framesSent: number } {
    return { active: this.active, framesSent: this.framesSent };
  }

  start(options: {
    intervalMs?: number;
    timeoutMs?: number;
    captureFrame: () => Promise<{ data: string; mimeType: 'image/jpeg' | 'image/png'; raw: Buffer } | null>;
    onFrame: (frame: { data: string; mimeType: 'image/jpeg' | 'image/png' }) => void;
    onStop?: (reason: string) => void;
  }): void {
    this.stop('restarted');
    this.active = true;
    this.lastSig = '';
    this.framesSent = 0;
    const intervalMs = Math.max(1000, Math.min(10000, options.intervalMs ?? 2500));
    const timeoutMs = Math.max(15000, Math.min(600_000, options.timeoutMs ?? 120_000));

    const tick = async () => {
      if (!this.active) return;
      try {
        const frame = await options.captureFrame();
        if (!frame || !this.active) return;
        const sig = fastFrameSignature(frame.raw);
        if (sig === this.lastSig) return;
        this.lastSig = sig;
        this.framesSent++;
        options.onFrame({ data: frame.data, mimeType: frame.mimeType });
      } catch {
        // Non-fatal frame capture skip; diagnostics recorded by caller.
      }
    };

    void tick();
    this.timer = setInterval(() => { void tick(); }, intervalMs);
    this.timeoutTimer = setTimeout(() => {
      this.stop('timeout');
      options.onStop?.('Screen sharing timed out.');
    }, timeoutMs);
  }

  stop(reason = 'stopped'): void {
    void reason;
    this.active = false;
    if (this.timer) { clearInterval(this.timer); this.timer = undefined; }
    if (this.timeoutTimer) { clearTimeout(this.timeoutTimer); this.timeoutTimer = undefined; }
  }
}
