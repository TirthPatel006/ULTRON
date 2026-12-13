export type VisualMode = 'manual' | 'live_sharing' | 'active_observation';

export type LiveVisionQuality = 'performance' | 'balanced' | 'high_detail';

export type QualityPresetConfig = {
  quality: LiveVisionQuality;
  maxWidth: number;
  maxHeight: number;
  jpegQuality: number;
  intervalMs: number;
  changeThreshold: number;
  keepaliveMs: number;
};

export const LIVE_VISION_PRESETS: Record<LiveVisionQuality, QualityPresetConfig> = {
  performance: {
    quality: 'performance',
    maxWidth: 960,
    maxHeight: 540,
    jpegQuality: 58,
    intervalMs: 2500,
    changeThreshold: 0.04,
    keepaliveMs: 12_000
  },
  balanced: {
    quality: 'balanced',
    maxWidth: 1280,
    maxHeight: 720,
    jpegQuality: 74,
    intervalMs: 1200,
    changeThreshold: 0.015,
    keepaliveMs: 8000
  },
  high_detail: {
    quality: 'high_detail',
    maxWidth: 1920,
    maxHeight: 1080,
    jpegQuality: 88,
    intervalMs: 900,
    changeThreshold: 0.006,
    keepaliveMs: 6000
  }
};

export type ScreenDiagnosticEntry = {
  at: string;
  stage: 'capture' | 'encode' | 'permission' | 'transmit' | 'analyze' | 'sharing' | 'observation';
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

export type ObservationEntry = {
  id: string;
  objective: string;
  startedAt: string;
  endedAt?: string;
  status: 'active' | 'completed' | 'cancelled' | 'timed_out';
  summary?: string;
};

export type LiveVisionState = 'idle' | 'starting' | 'active' | 'paused' | 'reconnecting' | 'unavailable';

export type LiveVisionStatus = {
  active: boolean;
  paused: boolean;
  liveState: LiveVisionState;
  mode: VisualMode;
  quality: LiveVisionQuality;
  sourceId: string;
  sourceLabel: string;
  framesSent: number;
  framesSuppressed: number;
  framesDropped: number;
  actualFps: number;
  avgLatencyMs: number;
  startupLatencyMs: number | null;
  lastFrameAt: string | null;
  freshnessMs: number | null;
  observationObjective: string | null;
};

const SCREEN_INTENT_PATTERNS = [
  /\b(on my screen|on the screen|current screen|see my screen|look at (this|my screen)|what am i looking at|what am i doing)\b/i,
  /\b(what('?s| is) (wrong|displayed|shown|happening)|explain (this|the|that) (error|code|page|screen|dialog|section))\b/i,
  /\b(where (is|should i click)|show me where|highlight|read (this|the) (number|result|text|paragraph)|what about now|watch this)\b/i
];

export function hasScreenIntent(text: string): boolean {
  return SCREEN_INTENT_PATTERNS.some(pattern => pattern.test(text));
}

export class ScreenDiagnostics {
  private readonly entries: ScreenDiagnosticEntry[] = [];

  record(entry: Omit<ScreenDiagnosticEntry, 'at'>): void {
    this.entries.push({ ...entry, at: new Date().toISOString() });
    if (this.entries.length > 150) this.entries.shift();
  }

  recent(limit = 40): ScreenDiagnosticEntry[] {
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

/** Normalized perceptual byte-delta (0..1) over evenly spaced samples. */
export function computeFrameDifference(prev: Buffer | null, next: Buffer): number {
  if (!prev || !prev.length || !next.length) return 1;
  const samples = 96;
  const len = Math.min(prev.length, next.length);
  const step = Math.max(1, Math.floor(len / samples));
  let diffSum = 0;
  let count = 0;
  for (let i = 0; i < len; i += step) {
    diffSum += Math.abs(prev[i] - next[i]) / 255;
    count++;
  }
  const sizeRatioDiff = Math.abs(prev.length - next.length) / Math.max(prev.length, next.length);
  return Math.min(1, (count ? diffSum / count : 0) * 0.75 + sizeRatioDiff * 0.6);
}

/** Detect completely blank/black frames (very low sample variance or tiny buffer). */
export function isLikelyBlankFrame(buf: Buffer): boolean {
  if (buf.length < 256) return true;
  const step = Math.max(1, Math.floor(buf.length / 64));
  let min = 255;
  let max = 0;
  for (let i = 0; i < buf.length; i += step) {
    const v = buf[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return max - min < 4;
}

export class LiveScreenSharing {
  private timer?: NodeJS.Timeout;
  private timeoutTimer?: NodeJS.Timeout;
  private lastSig = '';
  private lastRaw: Buffer | null = null;
  private lastSentAt = 0;
  private startedAtMs = 0;
  private startupLatencyMs: number | null = null;
  private liveState: LiveVisionState = 'idle';
  private active = false;
  private paused = false;
  private inFlight = false;
  private queuedFrame: { data: string; mimeType: 'image/jpeg' | 'image/png'; raw: Buffer; capturedAt: number } | null = null;
  private mode: VisualMode = 'manual';
  private quality: LiveVisionQuality = 'balanced';
  private sourceId = 'active_display';
  private sourceLabel = 'Active Display';
  private framesSent = 0;
  private framesSuppressed = 0;
  private framesDropped = 0;
  private latencySamples: number[] = [];
  private sentTimestamps: number[] = [];
  private lastPreviewDataUrl: string | null = null;
  private observationObjective: string | null = null;
  private observations: ObservationEntry[] = [];
  private activeObservationId: string | null = null;
  private currentOptions?: {
    intervalMs?: number;
    timeoutMs?: number;
    quality?: LiveVisionQuality;
    mode?: VisualMode;
    sourceId?: string;
    sourceLabel?: string;
    observationObjective?: string;
    captureFrame: () => Promise<{ data: string; mimeType: 'image/jpeg' | 'image/png'; raw: Buffer } | null>;
    onFrame: (frame: { data: string; mimeType: 'image/jpeg' | 'image/png' }) => void;
    onFirstFrame?: (latencyMs: number) => void;
    onStop?: (reason: string) => void;
  };

  isActive(): boolean {
    return this.active;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getLatestPreview(): string | null {
    return this.lastPreviewDataUrl;
  }

  getObservations(): ObservationEntry[] {
    return this.observations.slice(-20);
  }

  getPreset(): QualityPresetConfig {
    return LIVE_VISION_PRESETS[this.quality];
  }

  status(): LiveVisionStatus {
    const now = Date.now();
    const recentSent = this.sentTimestamps.filter(ts => now - ts <= 10_000);
    const actualFps = recentSent.length ? Number((recentSent.length / 10).toFixed(2)) : 0;
    const avgLatencyMs = this.latencySamples.length
      ? Math.round(this.latencySamples.reduce((a, b) => a + b, 0) / this.latencySamples.length)
      : 0;
    return {
      active: this.active,
      paused: this.paused,
      liveState: this.liveState,
      mode: this.mode,
      quality: this.quality,
      sourceId: this.sourceId,
      sourceLabel: this.sourceLabel,
      framesSent: this.framesSent,
      framesSuppressed: this.framesSuppressed,
      framesDropped: this.framesDropped,
      actualFps,
      avgLatencyMs,
      startupLatencyMs: this.startupLatencyMs,
      lastFrameAt: this.lastSentAt ? new Date(this.lastSentAt).toISOString() : null,
      freshnessMs: this.lastSentAt ? Math.max(0, now - this.lastSentAt) : null,
      observationObjective: this.observationObjective
    };
  }

  configure(patch: { quality?: LiveVisionQuality; sourceId?: string; sourceLabel?: string }): LiveVisionStatus {
    if (patch.quality && LIVE_VISION_PRESETS[patch.quality]) this.quality = patch.quality;
    if (patch.sourceId) this.sourceId = patch.sourceId;
    if (patch.sourceLabel) this.sourceLabel = patch.sourceLabel;
    if (this.active && this.currentOptions) {
      const opts = { ...this.currentOptions, quality: this.quality, sourceId: this.sourceId, sourceLabel: this.sourceLabel };
      this.start(opts);
    }
    return this.status();
  }

  pause(reason = 'paused'): void {
    void reason;
    if (!this.active) return;
    this.paused = true;
    this.liveState = 'paused';
    this.queuedFrame = null;
  }

  resume(): void {
    if (!this.active) return;
    this.paused = false;
    this.liveState = this.framesSent > 0 ? 'active' : 'starting';
  }

  enqueueFrame(frame: { data: string; mimeType: 'image/jpeg' | 'image/png'; raw: Buffer }): boolean {
    if (!this.active || this.paused) return false;
    if (isLikelyBlankFrame(frame.raw)) return false;

    const preset = this.getPreset();
    const sig = fastFrameSignature(frame.raw);
    const delta = computeFrameDifference(this.lastRaw, frame.raw);
    const sinceLast = Date.now() - this.lastSentAt;

    if (this.lastSentAt > 0 && sig === this.lastSig && sinceLast < preset.keepaliveMs) {
      this.framesSuppressed++;
      return false;
    }
    if (this.lastSentAt > 0 && delta < preset.changeThreshold && sinceLast < preset.keepaliveMs) {
      this.framesSuppressed++;
      return false;
    }

    if (this.queuedFrame) {
      // Bounded queue of size 1: drop older queued frame in favor of freshest frame.
      this.framesDropped++;
    }
    this.queuedFrame = { ...frame, capturedAt: Date.now() };
    return true;
  }

  private flushQueuedFrame(onFrame: (frame: { data: string; mimeType: 'image/jpeg' | 'image/png' }) => void): void {
    if (!this.queuedFrame || !this.active || this.paused) return;
    const frame = this.queuedFrame;
    this.queuedFrame = null;
    this.lastSig = fastFrameSignature(frame.raw);
    this.lastRaw = frame.raw;
    this.lastSentAt = Date.now();
    this.framesSent++;
    if (this.framesSent === 1 && this.startedAtMs > 0) {
      this.startupLatencyMs = Math.max(0, this.lastSentAt - this.startedAtMs);
      this.liveState = 'active';
      this.currentOptions?.onFirstFrame?.(this.startupLatencyMs);
    }
    this.lastPreviewDataUrl = `data:${frame.mimeType};base64,${frame.data}`;
    this.sentTimestamps.push(this.lastSentAt);
    if (this.sentTimestamps.length > 50) this.sentTimestamps.shift();
    const latency = Math.max(0, this.lastSentAt - frame.capturedAt);
    this.latencySamples.push(latency);
    if (this.latencySamples.length > 30) this.latencySamples.shift();
    onFrame({ data: frame.data, mimeType: frame.mimeType });
  }

  start(options: {
    intervalMs?: number;
    timeoutMs?: number;
    quality?: LiveVisionQuality;
    mode?: VisualMode;
    sourceId?: string;
    sourceLabel?: string;
    observationObjective?: string;
    captureFrame: () => Promise<{ data: string; mimeType: 'image/jpeg' | 'image/png'; raw: Buffer } | null>;
    onFrame: (frame: { data: string; mimeType: 'image/jpeg' | 'image/png' }) => void;
    onFirstFrame?: (latencyMs: number) => void;
    onStop?: (reason: string) => void;
  }): void {
    this.stop('restarted');
    this.currentOptions = options;
    this.active = true;
    this.paused = false;
    this.startedAtMs = Date.now();
    this.startupLatencyMs = null;
    this.liveState = 'starting';
    this.lastSig = '';
    this.lastRaw = null;
    this.lastSentAt = 0;
    this.framesSent = 0;
    this.framesSuppressed = 0;
    this.framesDropped = 0;
    this.latencySamples = [];
    this.sentTimestamps = [];
    this.queuedFrame = null;
    if (options.quality) this.quality = options.quality;
    this.mode = options.mode ?? (options.observationObjective ? 'active_observation' : 'live_sharing');
    if (options.sourceId) this.sourceId = options.sourceId;
    if (options.sourceLabel) this.sourceLabel = options.sourceLabel;
    this.observationObjective = options.observationObjective ?? null;

    if (this.mode === 'active_observation' && this.observationObjective) {
      this.activeObservationId = `obs-${Date.now()}`;
      this.observations.push({
        id: this.activeObservationId,
        objective: this.observationObjective,
        startedAt: new Date().toISOString(),
        status: 'active'
      });
      if (this.observations.length > 30) this.observations.shift();
    } else {
      this.activeObservationId = null;
    }

    const preset = this.getPreset();
    const intervalMs = Math.max(500, Math.min(10_000, options.intervalMs ?? preset.intervalMs));
    const timeoutMs = Math.max(15_000, Math.min(900_000, options.timeoutMs ?? 180_000));

    const tick = async () => {
      if (!this.active || this.paused || this.inFlight) return;
      this.inFlight = true;
      const started = Date.now();
      try {
        const frame = await options.captureFrame();
        if (!frame || !this.active || this.paused) return;
        const queued = this.enqueueFrame(frame);
        if (queued) {
          this.flushQueuedFrame(options.onFrame);
          const totalMs = Math.max(0, Date.now() - started);
          if (this.latencySamples.length) this.latencySamples[this.latencySamples.length - 1] = totalMs;
        }
      } catch {
        // Non-fatal frame capture skip; diagnostics recorded by caller.
      } finally {
        this.inFlight = false;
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
    if (this.activeObservationId) {
      const obs = this.observations.find(o => o.id === this.activeObservationId);
      if (obs && obs.status === 'active') {
        obs.endedAt = new Date().toISOString();
        obs.status = reason === 'timeout' ? 'timed_out' : reason === 'completed' ? 'completed' : 'cancelled';
      }
      this.activeObservationId = null;
    }
    this.active = false;
    this.paused = false;
    this.liveState = 'idle';
    this.inFlight = false;
    this.queuedFrame = null;
    this.mode = 'manual';
    this.observationObjective = null;
    if (this.timer) { clearInterval(this.timer); this.timer = undefined; }
    if (this.timeoutTimer) { clearTimeout(this.timeoutTimer); this.timeoutTimer = undefined; }
  }
}
