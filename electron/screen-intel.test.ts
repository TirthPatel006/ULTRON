import { describe, expect, it, vi } from 'vitest';
import {
  computeFrameDifference,
  fastFrameSignature,
  hasScreenIntent,
  isLikelyBlankFrame,
  LiveScreenSharing,
  ScreenDiagnostics
} from './screen-intel.js';

describe('screen intelligence', () => {
  it('detects screen-related user intents cleanly', () => {
    expect(hasScreenIntent('Ultron, what is on my screen?')).toBe(true);
    expect(hasScreenIntent('What am I doing right now?')).toBe(true);
    expect(hasScreenIntent('Explain this error in VS Code')).toBe(true);
    expect(hasScreenIntent('Open Calculator')).toBe(false);
  });

  it('tracks diagnostics, perceptual differences, blank frames, and duplicate suppression', async () => {
    const diag = new ScreenDiagnostics();
    diag.record({ stage: 'capture', ok: true, dimensions: '1280x720', bytes: 24500 });
    expect(diag.recent(5)).toHaveLength(1);

    const a = Buffer.alloc(1024, 1);
    for (let i = 0; i < a.length; i++) a[i] = (i * 17) % 256;
    const b = Buffer.from(a);
    b[500] = (b[500] + 120) % 256;
    expect(fastFrameSignature(a)).toBe(fastFrameSignature(Buffer.from(a)));
    expect(computeFrameDifference(a, a)).toBe(0);
    expect(computeFrameDifference(a, b)).toBeGreaterThan(0);
    expect(isLikelyBlankFrame(Buffer.alloc(1024, 0))).toBe(true);
    expect(isLikelyBlankFrame(a)).toBe(false);

    const onFrame = vi.fn();
    const sharing = new LiveScreenSharing();
    sharing.start({
      intervalMs: 1000,
      quality: 'balanced',
      captureFrame: async () => ({ data: a.toString('base64'), mimeType: 'image/jpeg', raw: a }),
      onFrame
    });
    await new Promise(resolve => setTimeout(resolve, 40));
    expect(onFrame).toHaveBeenCalledTimes(1);
    expect(sharing.status().mode).toBe('live_sharing');

    // Duplicate frame should be suppressed
    expect(sharing.enqueueFrame({ data: a.toString('base64'), mimeType: 'image/jpeg', raw: a })).toBe(false);
    expect(sharing.status().framesSuppressed).toBeGreaterThanOrEqual(1);

    // Pause / resume
    sharing.pause();
    expect(sharing.isPaused()).toBe(true);
    sharing.resume();
    expect(sharing.isPaused()).toBe(false);

    sharing.stop('test');
    expect(sharing.isActive()).toBe(false);
  });

  it('supports bounded queue stale-frame dropping and active observation history', () => {
    const sharing = new LiveScreenSharing();
    sharing.start({
      intervalMs: 5000,
      mode: 'active_observation',
      observationObjective: 'Watch installer progress',
      captureFrame: async () => null,
      onFrame: () => {}
    });
    const f1 = Buffer.from(Array.from({ length: 512 }, (_, i) => (i * 13) % 256));
    const f2 = Buffer.from(Array.from({ length: 512 }, (_, i) => (i * 29 + 77) % 256));
    expect(sharing.enqueueFrame({ data: f1.toString('base64'), mimeType: 'image/jpeg', raw: f1 })).toBe(true);
    expect(sharing.enqueueFrame({ data: f2.toString('base64'), mimeType: 'image/jpeg', raw: f2 })).toBe(true);
    expect(sharing.status().framesDropped).toBe(1);
    sharing.stop('completed');
    const obs = sharing.getObservations();
    expect(obs).toHaveLength(1);
    expect(obs[0].status).toBe('completed');
  });
});
