import { BrowserWindow, screen, ipcMain } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type CompanionState =
  | 'starting'
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'acting'
  | 'pointing'
  | 'searching'
  | 'success'
  | 'error'
  | 'sleeping'
  | 'disconnected'
  | 'materializing'
  | 'disappearing';

export type CompanionSize = 'small' | 'default' | 'large';

export type AnimationPreset = 'classic' | 'cinematic' | 'energy' | 'minimal' | 'performance';

export type CompanionAppearance = {
  size: CompanionSize;
  opacity: number;
  preset: AnimationPreset;
  particleDensity: number;
  pixelSize: number;
  coreBrightness: number;
  rotationSpeed: number;
  animationIntensity: number;
  audioReactivity: number;
  shapeMorphing: boolean;
  materializeSpeed: number;
  disintegrateSpeed: number;
  maxFps: number;
  glowIntensity: number;
  iceBlueAccent: boolean;
  cursorFollowing: boolean;
  idleMovement: boolean;
  clickThrough: boolean;
  fullscreenHide: boolean;
  reducedMotion: boolean;
  bubbleDurationMs: number;
  showStatusLabel: boolean;
  position?: { x: number; y: number };
};

export const defaultCompanionAppearance: CompanionAppearance = {
  size: 'default',
  opacity: 0.96,
  preset: 'cinematic',
  particleDensity: 1,
  pixelSize: 2,
  coreBrightness: 1,
  rotationSpeed: 1,
  animationIntensity: 1,
  audioReactivity: 1,
  shapeMorphing: true,
  materializeSpeed: 1,
  disintegrateSpeed: 1,
  maxFps: 60,
  glowIntensity: 1,
  iceBlueAccent: true,
  cursorFollowing: false,
  idleMovement: true,
  clickThrough: true,
  fullscreenHide: false,
  reducedMotion: false,
  bubbleDurationMs: 8500,
  showStatusLabel: false
};

export type CompanionController = {
  show(centerIfHidden?: boolean): void;
  hide(immediate?: boolean): void;
  toggle(): void;
  isVisible(): boolean;
  setState(state: CompanionState | 'executing' | 'waiting' | 'scanning' | 'interrupted'): void;
  setPreviewState(state: string | null): void;
  setResponse(text: string, streaming?: boolean): void;
  setTranscript(payload: { speaker: 'user' | 'assistant'; text: string; streaming?: boolean; final?: boolean; turnId?: number; interrupted?: boolean }): void;
  setProgress(text: string): void;
  setTranscriptSettings(settings: Record<string, unknown>): void;
  setAudioLevel(kind: 'mic' | 'voice', level: number): void;
  setAudioBands(bands: { rms: number; peak: number; low: number; mid: number; high: number }): void;
  setAppearance(patch: Partial<CompanionAppearance>): CompanionAppearance;
  getAppearance(): CompanionAppearance;
  resetPosition(): void;
  centerOnMonitor(): void;
  moveTo(x: number, y: number): void;
  moveNearPoint(targetX: number, targetY: number): void;
  moveNearCursor(): void;
  setSoundSettings(settings: Record<string, unknown>): void;
  playSound(name: string): void;
  openInput(): void;
  dispose(): void;
};

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const dimensions: Record<CompanionSize, { width: number; height: number }> = {
  small: { width: 280, height: 340 },
  default: { width: 340, height: 420 },
  large: { width: 420, height: 480 }
};

const validStates = new Set<string>([
  'starting', 'idle', 'listening', 'thinking', 'speaking', 'acting',
  'pointing', 'searching', 'scanning', 'success', 'error', 'sleeping',
  'disconnected', 'materializing', 'disappearing', 'interrupted'
]);

function normalizeState(state: string): string {
  if (state === 'executing') return 'acting';
  if (state === 'waiting') return 'sleeping';
  return validStates.has(state) ? state : 'idle';
}

function clampToWorkArea(x: number, y: number, width: number, height: number): { x: number; y: number } {
  const display = screen.getDisplayNearestPoint({ x: Math.round(x + width / 2), y: Math.round(y + height / 2) });
  const area = display.workArea;
  return {
    x: Math.round(Math.min(Math.max(x, area.x + 8), area.x + area.width - width - 8)),
    y: Math.round(Math.min(Math.max(y, area.y + 8), area.y + area.height - height - 8))
  };
}

export function createCompanion(handlers: {
  onSubmit: (text: string) => void;
  onTalkToggle: () => void;
  onContextMenu: (window: BrowserWindow) => void;
  onPositionSaved: (pos: { x: number; y: number }) => void;
  onWakeFromHidden?: () => void;
  initialAppearance?: Partial<CompanionAppearance>;
}): CompanionController {
  let appearance: CompanionAppearance = { ...defaultCompanionAppearance, ...(handlers.initialAppearance ?? {}) };
  let followTimer: NodeJS.Timeout | undefined;
  let dragTimer: NodeJS.Timeout | undefined;
  let hideTimer: NodeJS.Timeout | undefined;
  let moveAnimTimer: NodeJS.Timeout | undefined;
  let currentOpacity = appearance.opacity;
  let isInteractive = false;

  const dims = dimensions[appearance.size];
  const primary = screen.getPrimaryDisplay().workArea;
  const startPos = appearance.position
    ? clampToWorkArea(appearance.position.x, appearance.position.y, dims.width, dims.height)
    : { x: primary.x + primary.width - dims.width - 24, y: primary.y + primary.height - dims.height - 24 };

  const window = new BrowserWindow({
    width: dims.width,
    height: dims.height,
    x: startPos.x,
    y: startPos.y,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: true,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(moduleDirectory, 'companion-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  window.setMenu(null);
  window.setAlwaysOnTop(true, 'floating');
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  window.setOpacity(Math.max(0.2, Math.min(1, currentOpacity)));
  if (appearance.clickThrough) {
    window.setIgnoreMouseEvents(true, { forward: true });
  }
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  void window.loadFile(path.join(moduleDirectory, '../companion.html'));

  const send = (channel: string, value?: unknown) => {
    if (!window.isDestroyed()) window.webContents.send(channel, value);
  };

  window.webContents.once('did-finish-load', () => {
    send('companion:appearance', appearance);
    showCompanion();
  });

  const showCompanion = (centerIfHidden = false) => {
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = undefined; }
    if (!window.isDestroyed()) {
      const wasHidden = !window.isVisible();
      if (centerIfHidden && wasHidden) {
        const cursor = screen.getCursorScreenPoint();
        const area = screen.getDisplayNearestPoint(cursor).workArea;
        const bounds = window.getBounds();
        const cx = Math.round(area.x + (area.width - bounds.width) / 2);
        const cy = Math.round(area.y + (area.height - bounds.height) / 2);
        window.setPosition(cx, cy);
      }
      window.showInactive();
      send('companion:visibility', 'show');
      if (wasHidden) handlers.onWakeFromHidden?.();
    }
  };

  const hideCompanion = (immediate = false) => {
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = undefined; }
    if (window.isDestroyed()) return;
    if (immediate) {
      window.hide();
      return;
    }
    send('companion:visibility', 'hide');
    hideTimer = setTimeout(() => {
      if (!window.isDestroyed()) window.hide();
      hideTimer = undefined;
    }, 520);
  };

  const updateFollow = (enabled: boolean) => {
    if (followTimer) { clearInterval(followTimer); followTimer = undefined; }
    if (!enabled) return;
    followTimer = setInterval(() => {
      if (window.isDestroyed() || !window.isVisible() || isInteractive) return;
      const pointer = screen.getCursorScreenPoint();
      const bounds = window.getBounds();
      const target = clampToWorkArea(pointer.x + 28, pointer.y + 28, bounds.width, bounds.height);
      const nextX = bounds.x + (target.x - bounds.x) * 0.22;
      const nextY = bounds.y + (target.y - bounds.y) * 0.22;
      if (Math.abs(nextX - bounds.x) >= 1 || Math.abs(nextY - bounds.y) >= 1) {
        window.setPosition(Math.round(nextX), Math.round(nextY));
      }
    }, 40);
  };

  updateFollow(appearance.cursorFollowing);

  const inputHandler = (event: Electron.IpcMainEvent, value: unknown) => {
    if (event.sender !== window.webContents) return;
    if (typeof value === 'string' && value.trim().length > 0 && value.length <= 10000) {
      handlers.onSubmit(value.trim());
    }
  };
  const interactionHandler = (event: Electron.IpcMainEvent, interactive: unknown) => {
    if (event.sender !== window.webContents) return;
    isInteractive = interactive === true;
    if (appearance.clickThrough) {
      window.setIgnoreMouseEvents(!isInteractive, { forward: true });
    } else {
      window.setIgnoreMouseEvents(false);
    }
  };
  const dragStartHandler = (event: Electron.IpcMainEvent) => {
    if (event.sender !== window.webContents || window.isDestroyed()) return;
    if (dragTimer) clearInterval(dragTimer);
    const startCursor = screen.getCursorScreenPoint();
    const startBounds = window.getBounds();
    const offsetX = startCursor.x - startBounds.x;
    const offsetY = startCursor.y - startBounds.y;
    dragTimer = setInterval(() => {
      if (window.isDestroyed()) { clearInterval(dragTimer); dragTimer = undefined; return; }
      const cursor = screen.getCursorScreenPoint();
      const bounds = window.getBounds();
      const clamped = clampToWorkArea(cursor.x - offsetX, cursor.y - offsetY, bounds.width, bounds.height);
      window.setPosition(clamped.x, clamped.y);
    }, 16);
  };
  const dragHandler = (event: Electron.IpcMainEvent, payload: unknown) => {
    if (event.sender !== window.webContents || window.isDestroyed() || dragTimer) return;
    if (!payload || typeof payload !== 'object') return;
    const { dx, dy } = payload as { dx?: number; dy?: number };
    if (typeof dx !== 'number' || typeof dy !== 'number' || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const bounds = window.getBounds();
    const clamped = clampToWorkArea(bounds.x + dx, bounds.y + dy, bounds.width, bounds.height);
    window.setPosition(clamped.x, clamped.y);
  };
  const dragEndHandler = (event: Electron.IpcMainEvent) => {
    if (event.sender !== window.webContents || window.isDestroyed()) return;
    if (dragTimer) { clearInterval(dragTimer); dragTimer = undefined; }
    const bounds = window.getBounds();
    appearance = { ...appearance, position: { x: bounds.x, y: bounds.y } };
    handlers.onPositionSaved({ x: bounds.x, y: bounds.y });
  };
  const clickOrbHandler = (event: Electron.IpcMainEvent) => {
    if (event.sender !== window.webContents) return;
    handlers.onTalkToggle();
  };
  const contextMenuHandler = (event: Electron.IpcMainEvent) => {
    if (event.sender !== window.webContents) return;
    handlers.onContextMenu(window);
  };
  const disappearDoneHandler = (event: Electron.IpcMainEvent) => {
    if (event.sender !== window.webContents) return;
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = undefined; }
    if (!window.isDestroyed()) window.hide();
  };

  ipcMain.on('companion:submit', inputHandler);
  ipcMain.on('companion:interaction', interactionHandler);
  ipcMain.on('companion:drag-start', dragStartHandler);
  ipcMain.on('companion:drag', dragHandler);
  ipcMain.on('companion:drag-end', dragEndHandler);
  ipcMain.on('companion:click-orb', clickOrbHandler);
  ipcMain.on('companion:context-menu', contextMenuHandler);
  ipcMain.on('companion:disappear-done', disappearDoneHandler);

  const smoothMoveTo = (targetX: number, targetY: number) => {
    if (moveAnimTimer) clearInterval(moveAnimTimer);
    if (window.isDestroyed()) return;
    const bounds = window.getBounds();
    const clamped = clampToWorkArea(targetX, targetY, bounds.width, bounds.height);
    let step = 0;
    const total = 14;
    const startX = bounds.x;
    const startY = bounds.y;
    moveAnimTimer = setInterval(() => {
      step++;
      if (window.isDestroyed() || step >= total) {
        if (moveAnimTimer) { clearInterval(moveAnimTimer); moveAnimTimer = undefined; }
        if (!window.isDestroyed()) window.setPosition(clamped.x, clamped.y);
        return;
      }
      const ease = 1 - Math.pow(1 - step / total, 3);
      window.setPosition(Math.round(startX + (clamped.x - startX) * ease), Math.round(startY + (clamped.y - startY) * ease));
    }, 16);
  };

  return {
    show: showCompanion,
    hide: hideCompanion,
    toggle: () => (window.isVisible() ? hideCompanion() : showCompanion(true)),
    isVisible: () => !window.isDestroyed() && window.isVisible(),
    setState: state => send('companion:state', normalizeState(state)),
    setPreviewState: state => send('companion:preview-state', state),
    setResponse: (text, streaming = false) => send('companion:response', { text: text.slice(0, 16000), streaming }),
    setTranscript: payload => send('companion:transcript', { ...payload, text: payload.text.slice(0, 16000) }),
    setProgress: text => send('companion:progress', text.slice(0, 240)),
    setTranscriptSettings: settings => send('companion:transcript-settings', settings),
    setAudioLevel: (kind, level) => send('companion:audio-level', { kind, level: Math.max(0, Math.min(1, level)) }),
    setAudioBands: bands => send('companion:audio-bands', bands),
    setAppearance: patch => {
      const prevSize = appearance.size;
      appearance = { ...appearance, ...patch, cursorFollowing: false };
      if (!window.isDestroyed()) {
        if (patch.opacity !== undefined) {
          currentOpacity = Math.max(0.2, Math.min(1, appearance.opacity));
          window.setOpacity(currentOpacity);
        }
        if (patch.size && patch.size !== prevSize) {
          const nextDims = dimensions[appearance.size];
          const bounds = window.getBounds();
          const clamped = clampToWorkArea(bounds.x, bounds.y, nextDims.width, nextDims.height);
          window.setBounds({ x: clamped.x, y: clamped.y, width: nextDims.width, height: nextDims.height });
        }
        if (patch.clickThrough !== undefined) {
          window.setIgnoreMouseEvents(appearance.clickThrough && !isInteractive, { forward: appearance.clickThrough });
        }
        if (patch.cursorFollowing !== undefined) {
          updateFollow(appearance.cursorFollowing);
        }
      }
      send('companion:appearance', appearance);
      return appearance;
    },
    getAppearance: () => appearance,
    resetPosition: () => {
      if (window.isDestroyed()) return;
      const area = screen.getPrimaryDisplay().workArea;
      const bounds = window.getBounds();
      const target = { x: area.x + area.width - bounds.width - 24, y: area.y + area.height - bounds.height - 24 };
      smoothMoveTo(target.x, target.y);
      appearance = { ...appearance, position: target };
      handlers.onPositionSaved(target);
    },
    centerOnMonitor: () => {
      if (window.isDestroyed()) return;
      const cursor = screen.getCursorScreenPoint();
      const area = screen.getDisplayNearestPoint(cursor).workArea;
      const bounds = window.getBounds();
      const target = {
        x: Math.round(area.x + (area.width - bounds.width) / 2),
        y: Math.round(area.y + (area.height - bounds.height) / 2)
      };
      smoothMoveTo(target.x, target.y);
    },
    moveTo: smoothMoveTo,
    moveNearPoint: (targetX, targetY) => {
      if (window.isDestroyed()) return;
      const bounds = window.getBounds();
      smoothMoveTo(targetX - bounds.width - 20, targetY - bounds.height / 2);
    },
    moveNearCursor: () => {
      if (window.isDestroyed()) return;
      const cursor = screen.getCursorScreenPoint();
      const bounds = window.getBounds();
      const area = screen.getDisplayNearestPoint(cursor).workArea;
      const rightX = cursor.x + 26;
      const leftX = cursor.x - bounds.width - 26;
      const targetX = rightX + bounds.width <= area.x + area.width - 8 ? rightX : leftX;
      const targetY = cursor.y - Math.round(bounds.height * 0.35);
      smoothMoveTo(targetX, targetY);
    },
    setSoundSettings: settings => send('companion:sound-settings', settings),
    playSound: name => send('companion:sound-play', name),
    openInput: () => {
      showCompanion();
      if (!window.isDestroyed()) {
        window.setIgnoreMouseEvents(false);
        window.focus();
      }
      send('companion:focus');
    },
    dispose: () => {
      if (hideTimer) clearTimeout(hideTimer);
      if (followTimer) clearInterval(followTimer);
      if (dragTimer) clearInterval(dragTimer);
      if (moveAnimTimer) clearInterval(moveAnimTimer);
      ipcMain.off('companion:submit', inputHandler);
      ipcMain.off('companion:interaction', interactionHandler);
      ipcMain.off('companion:drag-start', dragStartHandler);
      ipcMain.off('companion:drag', dragHandler);
      ipcMain.off('companion:drag-end', dragEndHandler);
      ipcMain.off('companion:click-orb', clickOrbHandler);
      ipcMain.off('companion:context-menu', contextMenuHandler);
      ipcMain.off('companion:disappear-done', disappearDoneHandler);
      if (!window.isDestroyed()) window.destroy();
    }
  };
}
