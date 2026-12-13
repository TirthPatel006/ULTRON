import { describe, expect, it } from 'vitest';
import {
  detectManualCursorIntervention,
  mapCapturePointToDesktop,
  runWithBoundedRetry,
  toDesktopCoordinates
} from './computer-use.js';

describe('Computer-use coordinates & safety', () => {
  it('converts normalized and image coordinates across multi-monitor and negative bounds', () => {
    // Secondary monitor positioned left of primary (-1920, 0)
    const leftMonitor = { x: -1920, y: 0, width: 1920, height: 1080, scaleFactor: 1.25 };
    expect(
      toDesktopCoordinates({ x: 500, y: 500, coordinateSpace: 'normalized_1000', displayBounds: leftMonitor })
    ).toEqual({ x: -960, y: 540 });

    expect(
      toDesktopCoordinates({ x: 640, y: 360, coordinateSpace: 'image_pixels', imageWidth: 1280, imageHeight: 720, displayBounds: leftMonitor })
    ).toEqual({ x: -960, y: 540 });
  });

  it('detects manual cursor intervention when user moves mouse significantly', () => {
    expect(detectManualCursorIntervention({ x: 200, y: 200 }, { x: 210, y: 205 })).toBe(false);
    expect(detectManualCursorIntervention({ x: 200, y: 200 }, { x: 420, y: 200 })).toBe(true);
  });

  it('performs bounded retry with post-action verification', async () => {
    let calls = 0;
    const res = await runWithBoundedRetry(
      async () => ({ step: ++calls }),
      async r => ({ ok: r.step >= 2, reason: 'retry needed' }),
      3
    );
    expect(res.verified).toBe(true);
    expect(res.attempts).toBe(2);
  });

  it('maps capture coordinates accurately across 100%, 125%, 150%, and 200% DPI scaling and rejects stale frames', () => {
    const scales = [1, 1.25, 1.5, 2];
    for (const scaleFactor of scales) {
      const dipWidth = Math.round(1920 / scaleFactor);
      const dipHeight = Math.round(1080 / scaleFactor);
      const pt = mapCapturePointToDesktop({
        x: 500,
        y: 250,
        coordinateSpace: 'normalized_1000',
        meta: {
          originalWidth: 1920,
          originalHeight: 1080,
          encodedWidth: 1280,
          encodedHeight: 720,
          monitorId: 'display-1',
          monitorBounds: { x: 0, y: 0, width: dipWidth, height: dipHeight, scaleFactor },
          scaleFactor,
          capturedAtMs: 1000
        },
        nowMs: 1500
      });
      expect(pt).toEqual({ x: Math.round(dipWidth * 0.5), y: Math.round(dipHeight * 0.25) });
    }

    expect(() =>
      mapCapturePointToDesktop({
        x: 500,
        y: 500,
        coordinateSpace: 'normalized_1000',
        meta: {
          originalWidth: 1920,
          originalHeight: 1080,
          encodedWidth: 1280,
          encodedHeight: 720,
          monitorId: 'display-1',
          monitorBounds: { x: 0, y: 0, width: 1536, height: 864, scaleFactor: 1.25 },
          scaleFactor: 1.25,
          capturedAtMs: 1000
        },
        nowMs: 15000,
        maxAgeMs: 8000
      })
    ).toThrow(/stale/i);
  });
});
