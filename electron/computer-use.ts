export type DisplayBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
  scaleFactor?: number;
};

export type CaptureFrameMetadata = {
  originalWidth: number;
  originalHeight: number;
  encodedWidth: number;
  encodedHeight: number;
  monitorId: string;
  monitorBounds: DisplayBounds;
  scaleFactor: number;
  capturedAtMs: number;
  targetWindowTitle?: string;
};

export function mapCapturePointToDesktop(params: {
  x: number;
  y: number;
  coordinateSpace: 'normalized_1000' | 'unit_0_1' | 'encoded_pixels' | 'original_pixels';
  meta: CaptureFrameMetadata;
  nowMs?: number;
  maxAgeMs?: number;
}): { x: number; y: number } {
  const { x, y, coordinateSpace, meta, nowMs = Date.now(), maxAgeMs = 8000 } = params;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Target coordinates must be finite numbers.');
  }
  if (nowMs - meta.capturedAtMs > maxAgeMs) {
    throw new Error(`Frame is stale (${nowMs - meta.capturedAtMs}ms old); capture a fresh frame before clicking.`);
  }
  let rx = 0;
  let ry = 0;
  if (coordinateSpace === 'normalized_1000') {
    rx = Math.max(0, Math.min(1000, x)) / 1000;
    ry = Math.max(0, Math.min(1000, y)) / 1000;
  } else if (coordinateSpace === 'unit_0_1') {
    rx = Math.max(0, Math.min(1, x));
    ry = Math.max(0, Math.min(1, y));
  } else if (coordinateSpace === 'encoded_pixels') {
    rx = Math.max(0, Math.min(meta.encodedWidth, x)) / Math.max(1, meta.encodedWidth);
    ry = Math.max(0, Math.min(meta.encodedHeight, y)) / Math.max(1, meta.encodedHeight);
  } else {
    rx = Math.max(0, Math.min(meta.originalWidth, x)) / Math.max(1, meta.originalWidth);
    ry = Math.max(0, Math.min(meta.originalHeight, y)) / Math.max(1, meta.originalHeight);
  }
  return {
    x: Math.round(meta.monitorBounds.x + rx * meta.monitorBounds.width),
    y: Math.round(meta.monitorBounds.y + ry * meta.monitorBounds.height)
  };
}

/**
 * Converts a coordinate from a captured frame (or normalized 0..1000 Gemini space)
 * into Windows virtual desktop coordinates, accounting for multi-monitor offsets,
 * negative monitor coordinates, and DPI scaling.
 */
export function toDesktopCoordinates(params: {
  x: number;
  y: number;
  coordinateSpace?: 'normalized_1000' | 'image_pixels' | 'desktop_pixels';
  imageWidth?: number;
  imageHeight?: number;
  displayBounds: DisplayBounds;
}): { x: number; y: number } {
  const { x, y, coordinateSpace = 'image_pixels', imageWidth = 1280, imageHeight = 720, displayBounds } = params;
  if (coordinateSpace === 'desktop_pixels') {
    return { x: Math.round(x), y: Math.round(y) };
  }
  if (coordinateSpace === 'normalized_1000') {
    const rx = Math.max(0, Math.min(1000, x)) / 1000;
    const ry = Math.max(0, Math.min(1000, y)) / 1000;
    return {
      x: Math.round(displayBounds.x + rx * displayBounds.width),
      y: Math.round(displayBounds.y + ry * displayBounds.height)
    };
  }
  const safeW = Math.max(1, imageWidth);
  const safeH = Math.max(1, imageHeight);
  const rx = Math.max(0, Math.min(safeW, x)) / safeW;
  const ry = Math.max(0, Math.min(safeH, y)) / safeH;
  return {
    x: Math.round(displayBounds.x + rx * displayBounds.width),
    y: Math.round(displayBounds.y + ry * displayBounds.height)
  };
}

export type CursorSample = { x: number; y: number };

export function detectManualCursorIntervention(
  expected: CursorSample | null,
  actual: CursorSample,
  thresholdPx = 45
): boolean {
  if (!expected) return false;
  return Math.hypot(actual.x - expected.x, actual.y - expected.y) >= thresholdPx;
}

export async function runWithBoundedRetry<T>(
  action: (attempt: number) => Promise<T>,
  verify: (result: T) => Promise<{ ok: boolean; reason?: string }>,
  maxAttempts = 2
): Promise<{ result: T; attempts: number; verified: boolean }> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt++) {
    try {
      const result = await action(attempt);
      const check = await verify(result);
      if (check.ok) {
        return { result, attempts: attempt, verified: true };
      }
      lastError = new Error(check.reason || 'Verification did not succeed.');
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
