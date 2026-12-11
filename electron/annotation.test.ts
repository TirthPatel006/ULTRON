import { describe, expect, it } from 'vitest';
import { annotationSchema, capturedPixelToDip, mapAnnotationFromCapture, modelTargetSchema, targetToAnnotations } from './annotation.js';

describe('annotation coordinates', () => {
  it('maps image pixels to a display with negative origin and DPI scaling', () => {
    expect(capturedPixelToDip({ x: 960, y: 540 }, { width: 1920, height: 1080 }, { x: -1280, y: 100, width: 1280, height: 720 })).toEqual({ x: -640, y: 460 });
  });
  it('maps rectangle dimensions and position', () => {
    const item = annotationSchema.parse({ id: 'a', kind: 'rectangle', bounds: { x: 100, y: 200, width: 50, height: 60 } });
    expect(mapAnnotationFromCapture(item, { width: 1000, height: 1000 }, { x: -100, y: 50, width: 500, height: 500 })).toMatchObject({ bounds: { x: -50, y: 150, width: 25, height: 30 } });
  });
  it('rejects unsafe model generated commands', () => {
    expect(() => annotationSchema.parse({ id: 'x', kind: 'script', code: 'alert(1)' })).toThrow();
  });
  it('maps a confident normalized model target to a negative-origin display', () => {
    const target = modelTargetSchema.parse({ explanation: 'Click here', label: 'Settings', confidence: 0.9, bounds: { x: 0.25, y: 0.5, width: 0.1, height: 0.2 } });
    expect(targetToAnnotations(target, { x: -1280, y: 0, width: 1280, height: 720 })[0]).toMatchObject({ bounds: { x: -960, y: 360, width: 128, height: 144 } });
  });
  it('rejects off-screen or uncertain model targets', () => {
    expect(() => modelTargetSchema.parse({ explanation: 'Click', label: 'X', confidence: 0.9, bounds: { x: 0.9, y: 0, width: 0.2, height: 0.1 } })).toThrow();
    const uncertain = modelTargetSchema.parse({ explanation: 'Uncertain', label: 'X', confidence: 0.3, bounds: { x: 0.2, y: 0.2, width: 0.1, height: 0.1 } });
    expect(targetToAnnotations(uncertain, { x: 0, y: 0, width: 100, height: 100 })).toEqual([]);
  });
});
