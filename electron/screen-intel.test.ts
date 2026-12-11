import { describe, expect, it } from 'vitest';
import { LiveScreenSharing, fastFrameSignature, hasScreenIntent } from './screen-intel.js';

describe('screen intelligence helpers', () => {
  it('detects natural screen-related user intents', () => {
    expect(hasScreenIntent('What is on my screen?')).toBe(true);
    expect(hasScreenIntent('What is wrong with this code?')).toBe(true);
    expect(hasScreenIntent('Show me where the error is')).toBe(true);
    expect(hasScreenIntent('What about now?')).toBe(true);
    expect(hasScreenIntent('Calculate 2 times 3')).toBe(false);
  });

  it('deduplicates identical frames in live screen sharing', async () => {
    const sharing = new LiveScreenSharing();
    const sameBuf = Buffer.from('same-frame-bytes');
    expect(fastFrameSignature(sameBuf)).toBe(fastFrameSignature(Buffer.from('same-frame-bytes')));
    let sent = 0;
    sharing.start({
      intervalMs: 1000,
      timeoutMs: 15000,
      captureFrame: async () => ({ data: sameBuf.toString('base64'), mimeType: 'image/jpeg', raw: sameBuf }),
      onFrame: () => { sent++; }
    });
    await new Promise(r => setTimeout(r, 40));
    expect(sent).toBe(1);
    sharing.stop();
    expect(sharing.isActive()).toBe(false);
  });
});
