import { describe, expect, it } from 'vitest';
import { resampleToPcm16 } from './voice';

describe('voice PCM conversion', () => {
  it('produces signed 16-bit samples at 16 kHz', () => {
    const input = new Float32Array(480);
    input.fill(0.5);
    const output = resampleToPcm16(input, 48000);
    expect(output.length).toBe(160);
    expect(output[0]).toBe(16384);
    expect(output[159]).toBe(16384);
  });

  it('clamps samples outside the PCM range', () => {
    const output = resampleToPcm16(new Float32Array([2, -2]), 16000);
    expect(output[0]).toBe(32767);
    expect(output[1]).toBe(-32767);
  });
});
