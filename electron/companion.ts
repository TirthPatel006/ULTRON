import { BrowserWindow, screen, ipcMain } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type DragOutcome = 'none' | 'drag-start' | 'drag-end' | 'click';

export function createDragStateMachine(thresholdPx = 6) {
  let pointerDown = false;
  let dragging = false;
  let pointerId: number | null = null;
  let startX = 0;
  let startY = 0;

  return {
    isDragging: () => dragging,
    isPointerDown: () => pointerDown,
    pointerDown: (id: number, x: number, y: number, button = 0) => {
      if (button !== 0) return;
      pointerDown = true;
      dragging = false;
      pointerId = id;
      startX = x;
      startY = y;
    },
    pointerMove: (id: number, x: number, y: number): DragOutcome => {
      if (!pointerDown || dragging || id !== pointerId) return 'none';
      if (Math.hypot(x - startX, y - startY) >= thresholdPx) {
        dragging = true;
        return 'drag-start';
      }
      return 'none';
    },
    pointerUp: (id: number, detail = 1): DragOutcome => {
      if (!pointerDown || id !== pointerId) return 'none';
      const wasDragging = dragging;
      pointerDown = false;
      dragging = false;
      pointerId = null;
      if (wasDragging) return 'drag-end';
      return detail === 1 ? 'click' : 'none';
    },
    cancel: (): DragOutcome => {
      const wasDragging = dragging;
      pointerDown = false;
      dragging = false;
      pointerId = null;
      return wasDragging ? 'drag-end' : 'none';
    }
  };
}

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
  | 'confused'
  | 'sleeping'
  | 'disconnected'
  | 'materializing'
  | 'disappearing';

export type CompanionSize = 'small' | 'default' | 'large';

export type AnimationPreset = 'classic' | 'cinematic' | 'energy' | 'minimal' | 'performance' | 'ultra_performance';

export type OrbRendererMode = '2d' | '3d';

export type CompanionAppearanceId = 'classic';

export type ThemePresetId =
  | 'crimson'
  | 'ice_blue'
  | 'electric_blue'
  | 'purple'
  | 'emerald'
  | 'gold'
  | 'white'
  | 'custom';

export const THEME_PRESETS: Record<Exclude<ThemePresetId, 'custom'>, {
  label: string;
  primaryColor: string;
  secondaryColor: string;
  highlightColor: string;
  shadowColor: string;
  glowColor: string;
  eyeColor: string;
}> = {
  crimson: {
    label: 'Crimson',
    primaryColor: '#FF334F',
    secondaryColor: '#8DEBFF',
    highlightColor: '#FF8997',
    shadowColor: '#7A1028',
    glowColor: '#FF334F',
    eyeColor: '#FF334F'
  },
  ice_blue: {
    label: 'Ice Blue',
    primaryColor: '#8DEBFF',
    secondaryColor: '#FFF0F2',
    highlightColor: '#D8F8FF',
    shadowColor: '#1B5E73',
    glowColor: '#8DEBFF',
    eyeColor: '#D8F8FF'
  },
  electric_blue: {
    label: 'Electric Blue',
    primaryColor: '#367BFF',
    secondaryColor: '#8DEBFF',
    highlightColor: '#9BC0FF',
    shadowColor: '#122E7A',
    glowColor: '#367BFF',
    eyeColor: '#8DEBFF'
  },
  purple: {
    label: 'Purple',
    primaryColor: '#A855F7',
    secondaryColor: '#8DEBFF',
    highlightColor: '#D8B4FE',
    shadowColor: '#4C1D95',
    glowColor: '#A855F7',
    eyeColor: '#E9D5FF'
  },
  emerald: {
    label: 'Emerald',
    primaryColor: '#22C55E',
    secondaryColor: '#8DEBFF',
    highlightColor: '#86EFAC',
    shadowColor: '#14532D',
    glowColor: '#22C55E',
    eyeColor: '#86EFAC'
  },
  gold: {
    label: 'Gold',
    primaryColor: '#F59E0B',
    secondaryColor: '#FFF0F2',
    highlightColor: '#FDE68A',
    shadowColor: '#78350F',
    glowColor: '#F59E0B',
    eyeColor: '#FEF3C7'
  },
  white: {
    label: 'White',
    primaryColor: '#FFFFFF',
    secondaryColor: '#8DEBFF',
    highlightColor: '#FFFFFF',
    shadowColor: '#525252',
    glowColor: '#E5E5E5',
    eyeColor: '#FFFFFF'
  }
};

export type CompanionAppearance = {
  appearanceMode: CompanionAppearanceId;
  rendererMode: OrbRendererMode;
  themePreset: ThemePresetId;
  primaryColor: string;
  secondaryColor: string;
  highlightColor: string;
  shadowColor: string;
  glowColor: string;
  eyeColor: string;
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
  idleMovement: boolean;
  clickThrough: boolean;
  fullscreenHide: boolean;
  reducedMotion: boolean;
  bubbleDurationMs: number;
  showStatusLabel: boolean;
  position?: { x: number; y: number };
};

export const defaultCompanionAppearance: CompanionAppearance = {
  appearanceMode: 'classic',
  rendererMode: '3d',
  themePreset: 'crimson',
  primaryColor: '#FF334F',
  secondaryColor: '#8DEBFF',
  highlightColor: '#FF8997',
  shadowColor: '#7A1028',
  glowColor: '#FF334F',
  eyeColor: '#FF334F',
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
  idleMovement: true,
  clickThrough: true,
  fullscreenHide: false,
  reducedMotion: false,
  bubbleDurationMs: 8500,
  showStatusLabel: false
};

export function migrateAppearance(saved?: Record<string, unknown>): CompanionAppearance {
  const rawTheme = typeof saved?.themePreset === 'string' ? saved.themePreset : 'crimson';
  const mappedTheme: ThemePresetId =
    rawTheme === 'ultron_crimson' ? 'crimson' :
    rawTheme === 'quantum_purple' ? 'purple' :
    rawTheme === 'solar_gold' ? 'gold' :
    rawTheme === 'monochrome' ? 'white' :
    (rawTheme in THEME_PRESETS || rawTheme === 'custom') ? (rawTheme as ThemePresetId) : 'crimson';
  return {
    ...defaultCompanionAppearance,
    ...(saved ?? {}),
    appearanceMode: 'classic',
    rendererMode: saved?.rendererMode === '2d' ? '2d' : '3d',
    themePreset: mappedTheme
  };
}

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
  getRenderDiagnostics(): { initialized: boolean; selectedAppearance: string; canvasWidth: number; canvasHeight: number; fps: number; faceLoaded: boolean; lastError: string | null };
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

function clampToWorkArea(
  x: number,
  y: number,
  width: number,
  height: number,
  referencePoint?: { x: number; y: number }
): { x: number; y: number } {
  const display = screen.getDisplayNearestPoint(
    referencePoint ?? { x: Math.round(x + width / 2), y: Math.round(y + height * 0.68) }
  );
  const area = display.workArea;
  // Clamp the visible orb core (not the outer transparent transcript/input padding)
  // so the visible orb itself can be dragged into all 4 screen corners.
  const orbHalf = Math.round(Math.min(width, height) * 0.22);
  const orbCenterOffsetX = Math.round(width * 0.5);
  const orbCenterOffsetY = Math.round(height * 0.68);
  const minX = area.x + orbHalf - orbCenterOffsetX;
  const maxX = area.x + area.width - orbHalf - orbCenterOffsetX;
  const minY = area.y + orbHalf - orbCenterOffsetY;
  const maxY = area.y + area.height - orbHalf - orbCenterOffsetY;
  return {
    x: Math.round(Math.min(Math.max(x, minX), Math.max(minX, maxX))),
    y: Math.round(Math.min(Math.max(y, minY), Math.max(minY, maxY)))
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
  let appearance: CompanionAppearance = migrateAppearance(handlers.initialAppearance as Record<string, unknown> | undefined);
  let dragTimer: NodeJS.Timeout | undefined;
  let hideTimer: NodeJS.Timeout | undefined;
  let moveAnimTimer: NodeJS.Timeout | undefined;
  let currentOpacity = appearance.opacity;
  let isInteractive = false;
  let isDragging = false;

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

  const stopDragTimer = () => {
    if (dragTimer) {
      clearInterval(dragTimer);
      dragTimer = undefined;
    }
  };
  window.on('hide', () => { isDragging = false; stopDragTimer(); });

  const inputHandler = (event: Electron.IpcMainEvent, value: unknown) => {
    if (event.sender !== window.webContents) return;
    if (typeof value === 'string' && value.trim().length > 0 && value.length <= 10000) {
      handlers.onSubmit(value.trim());
    }
  };
  const interactionHandler = (event: Electron.IpcMainEvent, interactive: unknown) => {
    if (event.sender !== window.webContents || window.isDestroyed()) return;
    isInteractive = interactive === true;
    if (isDragging) {
      window.setIgnoreMouseEvents(false);
      return;
    }
    if (appearance.clickThrough) {
      window.setIgnoreMouseEvents(!isInteractive, { forward: true });
    } else {
      window.setIgnoreMouseEvents(false);
    }
  };
  const dragStartHandler = (event: Electron.IpcMainEvent) => {
    if (event.sender !== window.webContents || window.isDestroyed() || !window.isVisible()) return;
    stopDragTimer();
    isDragging = true;
    window.setIgnoreMouseEvents(false);
    const startCursor = screen.getCursorScreenPoint();
    const startBounds = window.getBounds();
    const lockedWidth = startBounds.width;
    const lockedHeight = startBounds.height;
    const offsetX = startCursor.x - startBounds.x;
    const offsetY = startCursor.y - startBounds.y;
    dragTimer = setInterval(() => {
      if (window.isDestroyed() || !window.isVisible()) { isDragging = false; stopDragTimer(); return; }
      const cursor = screen.getCursorScreenPoint();
      const clamped = clampToWorkArea(cursor.x - offsetX, cursor.y - offsetY, lockedWidth, lockedHeight, cursor);
      window.setBounds({ x: clamped.x, y: clamped.y, width: lockedWidth, height: lockedHeight });
    }, 16);
  };
  const dragHandler = (event: Electron.IpcMainEvent, payload: unknown) => {
    if (event.sender !== window.webContents || window.isDestroyed() || dragTimer) return;
    if (!payload || typeof payload !== 'object') return;
    const { dx, dy } = payload as { dx?: number; dy?: number };
    if (typeof dx !== 'number' || typeof dy !== 'number' || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const bounds = window.getBounds();
    const cursor = screen.getCursorScreenPoint();
    const clamped = clampToWorkArea(bounds.x + dx, bounds.y + dy, bounds.width, bounds.height, cursor);
    window.setBounds({ x: clamped.x, y: clamped.y, width: bounds.width, height: bounds.height });
  };
  const dragEndHandler = (event: Electron.IpcMainEvent) => {
    if (event.sender !== window.webContents || window.isDestroyed()) return;
    isDragging = false;
    stopDragTimer();
    const bounds = window.getBounds();
    appearance = { ...appearance, position: { x: bounds.x, y: bounds.y } };
    handlers.onPositionSaved({ x: bounds.x, y: bounds.y });
    if (appearance.clickThrough && !isInteractive) {
      window.setIgnoreMouseEvents(true, { forward: true });
    }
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

  let renderDiag = {
    initialized: false,
    selectedAppearance: appearance.appearanceMode as string,
    canvasWidth: 128,
    canvasHeight: 128,
    fps: 0,
    faceLoaded: false,
    lastError: null as string | null
  };
  const renderDiagHandler = (event: Electron.IpcMainEvent, payload: unknown) => {
    if (event.sender !== window.webContents || !payload || typeof payload !== 'object') return;
    const p = payload as Record<string, unknown>;
    renderDiag = {
      initialized: Boolean(p.initialized),
      selectedAppearance: typeof p.selectedAppearance === 'string' ? p.selectedAppearance : appearance.appearanceMode,
      canvasWidth: typeof p.canvasWidth === 'number' ? p.canvasWidth : 128,
      canvasHeight: typeof p.canvasHeight === 'number' ? p.canvasHeight : 128,
      fps: typeof p.fps === 'number' ? p.fps : 0,
      faceLoaded: Boolean(p.faceLoaded),
      lastError: typeof p.lastError === 'string' ? p.lastError : null
    };
  };

  ipcMain.on('companion:submit', inputHandler);
  ipcMain.on('companion:interaction', interactionHandler);
  ipcMain.on('companion:drag-start', dragStartHandler);
  ipcMain.on('companion:drag', dragHandler);
  ipcMain.on('companion:drag-end', dragEndHandler);
  ipcMain.on('companion:click-orb', clickOrbHandler);
  ipcMain.on('companion:context-menu', contextMenuHandler);
  ipcMain.on('companion:disappear-done', disappearDoneHandler);
  ipcMain.on('companion:render-diag', renderDiagHandler);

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
      appearance = migrateAppearance({ ...appearance, ...patch });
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
      }
      send('companion:appearance', appearance);
      return appearance;
    },
    getAppearance: () => appearance,
    getRenderDiagnostics: () => renderDiag,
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
      stopDragTimer();
      if (moveAnimTimer) clearInterval(moveAnimTimer);
      ipcMain.off('companion:submit', inputHandler);
      ipcMain.off('companion:interaction', interactionHandler);
      ipcMain.off('companion:drag-start', dragStartHandler);
      ipcMain.off('companion:drag', dragHandler);
      ipcMain.off('companion:drag-end', dragEndHandler);
      ipcMain.off('companion:click-orb', clickOrbHandler);
      ipcMain.off('companion:context-menu', contextMenuHandler);
      ipcMain.off('companion:disappear-done', disappearDoneHandler);
      ipcMain.off('companion:render-diag', renderDiagHandler);
      if (!window.isDestroyed()) window.destroy();
    }
  };
}
