import { BrowserWindow, screen } from 'electron';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { z } from 'zod';

const finite = z.number().finite();
const point = z.object({ x: finite, y: finite });
const rectangle = z.object({ x: finite, y: finite, width: finite.positive(), height: finite.positive() });
const base = z.object({ id: z.string().min(1).max(80), color: z.enum(['red', 'blue']).default('blue') });
export const annotationSchema = z.discriminatedUnion('kind', [
  base.extend({ kind: z.literal('rectangle'), bounds: rectangle }),
  base.extend({ kind: z.literal('highlight'), bounds: rectangle }),
  base.extend({ kind: z.literal('circle'), center: point, radius: finite.positive() }),
  base.extend({ kind: z.literal('arrow'), from: point, to: point }),
  base.extend({ kind: z.literal('label'), at: point, text: z.string().trim().min(1).max(300) }),
]);
export type Annotation = z.infer<typeof annotationSchema>;
export type PixelBounds = { x: number; y: number; width: number; height: number };
export const modelTargetSchema = z.object({
  explanation: z.string().trim().min(1).max(2000),
  label: z.string().trim().min(1).max(100),
  confidence: z.number().min(0).max(1),
  bounds: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), width: z.number().min(0).max(1), height: z.number().min(0).max(1) })
}).refine(value => value.bounds.width > 0 && value.bounds.height > 0 && value.bounds.x + value.bounds.width <= 1 && value.bounds.y + value.bounds.height <= 1, 'Target must fit inside the capture.');
export type ModelTarget = z.infer<typeof modelTargetSchema>;

/** Model coordinates are normalized to the image and mapped to the selected display in DIP. */
export function targetToAnnotations(target: ModelTarget, display: PixelBounds): Annotation[] {
  if (target.confidence < 0.7) return [];
  const { x, y, width, height } = target.bounds;
  const bounds = { x: display.x + x * display.width, y: display.y + y * display.height, width: width * display.width, height: height * display.height };
  return [
    { id: 'model-target', kind: 'highlight', bounds, color: 'blue' },
    { id: 'model-label', kind: 'label', at: { x: bounds.x, y: Math.max(display.y, bounds.y - 20) }, text: target.label, color: 'red' }
  ];
}

/** Map pixels in a captured image to Windows device-independent desktop coordinates. */
export function capturedPixelToDip(pixel: { x: number; y: number }, image: { width: number; height: number }, display: PixelBounds): { x: number; y: number } {
  if (image.width <= 0 || image.height <= 0 || display.width <= 0 || display.height <= 0) throw new Error('Invalid capture or display dimensions.');
  return {
    x: display.x + pixel.x * display.width / image.width,
    y: display.y + pixel.y * display.height / image.height,
  };
}

export function mapAnnotationFromCapture(annotation: Annotation, image: { width: number; height: number }, display: PixelBounds): Annotation {
  const map = (value: { x: number; y: number }) => capturedPixelToDip(value, image, display);
  const sx = display.width / image.width;
  const sy = display.height / image.height;
  switch (annotation.kind) {
    case 'rectangle': case 'highlight': return { ...annotation, bounds: { ...map(annotation.bounds), width: annotation.bounds.width * sx, height: annotation.bounds.height * sy } };
    case 'circle': return { ...annotation, center: map(annotation.center), radius: annotation.radius * Math.min(sx, sy) };
    case 'arrow': return { ...annotation, from: map(annotation.from), to: map(annotation.to) };
    case 'label': return { ...annotation, at: map(annotation.at) };
  }
}

export type AnnotationOverlay = { show(value: unknown): void; clear(): void; close(): void };
const directory = path.dirname(fileURLToPath(import.meta.url));
/** One click-through overlay per display keeps negative monitor coordinates intact. */
export function createAnnotationOverlay(): AnnotationOverlay {
  const windows = new Map<number, BrowserWindow>();
  function ensureWindows(): void {
    for (const display of screen.getAllDisplays()) {
      if (windows.has(display.id)) continue;
      const window = new BrowserWindow({
        x: display.bounds.x, y: display.bounds.y, width: display.bounds.width, height: display.bounds.height,
        frame: false, transparent: true, show: false, skipTaskbar: true, alwaysOnTop: true, focusable: false,
        backgroundColor: '#00000000', webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(directory, 'annotation-preload.cjs') }
      });
      window.setIgnoreMouseEvents(true, { forward: true });
      window.setVisibleOnAllWorkspaces(true);
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      window.webContents.on('will-navigate', event => event.preventDefault());
      window.loadFile(path.join(directory, '../annotation.html'));
      windows.set(display.id, window);
    }
  }
  return {
    show(value: unknown): void {
      const annotations = z.array(annotationSchema).max(50).parse(value);
      ensureWindows();
      for (const display of screen.getAllDisplays()) {
        const window = windows.get(display.id)!;
        window.setBounds(display.bounds);
        const local = annotations.map(annotation => {
          const offset = { x: display.bounds.x, y: display.bounds.y };
          switch (annotation.kind) {
            case 'rectangle': case 'highlight': return { ...annotation, bounds: { ...annotation.bounds, x: annotation.bounds.x - offset.x, y: annotation.bounds.y - offset.y } };
            case 'circle': return { ...annotation, center: { x: annotation.center.x - offset.x, y: annotation.center.y - offset.y } };
            case 'arrow': return { ...annotation, from: { x: annotation.from.x - offset.x, y: annotation.from.y - offset.y }, to: { x: annotation.to.x - offset.x, y: annotation.to.y - offset.y } };
            case 'label': return { ...annotation, at: { x: annotation.at.x - offset.x, y: annotation.at.y - offset.y } };
          }
        });
        if (window.webContents.isLoadingMainFrame()) window.webContents.once('did-finish-load', () => window.webContents.send('annotation:draw', local));
        else window.webContents.send('annotation:draw', local);
        window.showInactive();
      }
    },
    clear(): void { for (const window of windows.values()) window.webContents.send('annotation:draw', []); },
    close(): void { for (const window of windows.values()) window.close(); windows.clear(); },
  };
}
