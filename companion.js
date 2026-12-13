import { createSoundEngine } from './sfx.js';
import { createClassicOrbRenderer, createPixel2DRenderer, drawChamferedBeamBorderCanvas } from './classic-orb.js';

const orbWrap = document.getElementById('orbWrap');
const orb = document.getElementById('orb');
const canvas = document.getElementById('sphere');
const ctx = canvas.getContext('2d', { alpha: true });
const statusEl = document.getElementById('status');
const bubbleBox = document.getElementById('bubbleBox');
const borderCanvas = document.getElementById('borderCanvas');
const bubbleInner = document.getElementById('bubbleInner');
const progressLine = document.getElementById('progressLine');
const userLine = document.getElementById('userLine');
const responseEl = document.getElementById('response');
const form = document.getElementById('form');
const input = document.getElementById('input');
const reducedMotionQuery = matchMedia('(prefers-reduced-motion: reduce)');

const sfx = createSoundEngine();
let activeRendererMode = '3d';
let engine = createClassicOrbRenderer();
function syncRendererMode(mode) {
  const target = mode === '2d' ? '2d' : '3d';
  if (target === activeRendererMode && engine) return;
  activeRendererMode = target;
  engine = target === '2d' ? createPixel2DRenderer() : createClassicOrbRenderer();
}
const TAU = Math.PI * 2;

let runtimeState = 'idle';
let previewState = null;
let appearance = {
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
  reducedMotion: false,
  bubbleDurationMs: 8500,
  showStatusLabel: false
};

let spin = 0;
let pointerX = 0;
let pointerY = 0;
let micLevel = 0;
let smoothMic = 0;
const bands = { rms: 0, peak: 0, low: 0, mid: 0, high: 0 };
const smoothBands = { rms: 0, peak: 0, low: 0, mid: 0, high: 0 };
let lastFrame = 0;
let blinkTimer = 3.2;
let blinkOpen = 1;
let phase = 'shown'; // 'in' | 'shown' | 'out' | 'hidden'
let phaseProgress = 1;
let successPulse = 0;
let interruptPulse = 0;
let typingTimer = null;
let bubbleHideTimer = null;
let fullResponseText = '';
let expandedBubble = false;
let activeTurnId = 0;

let transcriptSettings = {
  showAssistant: true,
  showUser: true,
  showProgress: true,
  liveTranscription: true,
  fontSize: 12,
  maxWidth: 316,
  maxLines: 5,
  opacity: 0.96,
  typewriter: true,
  autoDismissMs: 8500,
  keepWhileSpeaking: true,
  keepCompleted: false
};

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function isReducedMotion() {
  return Boolean(appearance.reducedMotion || reducedMotionQuery.matches);
}

function activeState() {
  return previewState || runtimeState;
}

function startMaterialize() {
  phase = 'in';
  phaseProgress = isReducedMotion() ? 1 : 0;
  orb.dataset.state = 'materializing';
  sfx.play('materialize');
}

function startDisappear() {
  if (phase === 'out' || phase === 'hidden') return;
  phase = 'out';
  phaseProgress = isReducedMotion() ? 1 : 0;
  orb.dataset.state = 'disappearing';
  hideInput();
  dismissBubble();
  sfx.play('dematerialize');
  if (isReducedMotion()) {
    phase = 'hidden';
    window.companion.disappearDone();
  }
}

let lastDiagSent = 0;
let frameCounter = 0;
let fpsWindowStart = performance.now();
let measuredFps = 0;

function reportDiag(selectedAppearance, lastError) {
  frameCounter++;
  const now = performance.now();
  if (now - fpsWindowStart >= 1000) {
    measuredFps = Math.round((frameCounter * 1000) / Math.max(1, now - fpsWindowStart));
    frameCounter = 0;
    fpsWindowStart = now;
  }
  if (!lastError && now - lastDiagSent < 1800) return;
  lastDiagSent = now;
  window.companion.reportRenderDiag?.({
    initialized: true,
    selectedAppearance: 'classic',
    canvasWidth: canvas.width,
    canvasHeight: canvas.height,
    fps: measuredFps,
    faceLoaded: false,
    lastError: lastError ? String(lastError).slice(0, 220) : null
  });
}

function renderClassicFallback(fctx, fcanvas, fspin, ft) {
  const cw = fcanvas.width;
  const ch = fcanvas.height;
  fctx.clearRect(0, 0, cw, ch);
  const cx = cw / 2;
  const cy = ch / 2;
  const rad = Math.min(cw, ch) * 0.34;
  for (let i = 0; i < 320; i++) {
    const y = 1 - (2 * (i + 0.5)) / 320;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.399963229728653 + fspin;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (z < -0.2) continue;
    const px = Math.round(cx + x * rad);
    const py = Math.round(cy + (y + Math.sin(ft * 2) * 0.03) * rad);
    const bright = z > 0.65 ? '#FFF0F2' : z > 0.25 ? '#FF334F' : '#7A1028';
    fctx.fillStyle = bright;
    fctx.fillRect(px, py, 3, 3);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || phase === 'hidden') return;

  const st = activeState();
  const fpsCap = st === 'sleeping' ? 15 : (appearance.maxFps || 60);
  const minInterval = 1000 / Math.max(12, fpsCap);
  if (now - lastFrame < minInterval - 1) return;

  const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
  lastFrame = now;
  const t = now / 1000;
  const reduced = isReducedMotion();
  const intensity = reduced ? 0.2 : (appearance.animationIntensity ?? 1);
  const reactivity = appearance.audioReactivity ?? 1;

  // Smooth audio bands & mic level
  const decay = 0.28;
  smoothBands.rms += (bands.rms - smoothBands.rms) * decay;
  smoothBands.peak += (bands.peak - smoothBands.peak) * decay;
  smoothBands.low += (bands.low - smoothBands.low) * decay;
  smoothBands.mid += (bands.mid - smoothBands.mid) * decay;
  smoothBands.high += (bands.high - smoothBands.high) * decay;
  smoothMic += (micLevel - smoothMic) * 0.35;
  micLevel *= 0.86;

  if (successPulse > 0) successPulse = Math.max(0, successPulse - dt * 1.8);
  if (interruptPulse > 0) interruptPulse = Math.max(0, interruptPulse - dt * 3.2);

  // Materialization (650ms) / Disintegration (500ms)
  if (phase === 'in') {
    const dur = 0.68 / (appearance.materializeSpeed || 1);
    phaseProgress = Math.min(1, phaseProgress + dt / dur);
    if (phaseProgress >= 1) {
      phase = 'shown';
      orb.dataset.state = st;
    }
  } else if (phase === 'out') {
    const dur = 0.52 / (appearance.disintegrateSpeed || 1);
    phaseProgress = Math.min(1, phaseProgress + dt / dur);
    if (phaseProgress >= 1) {
      phase = 'hidden';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      window.companion.disappearDone();
      return;
    }
  }

  // Natural blink
  if (!reduced && st !== 'sleeping' && st !== 'disconnected') {
    blinkTimer -= dt;
    if (blinkTimer <= 0) blinkTimer = 2.6 + Math.random() * 3.4;
    blinkOpen = blinkTimer < 0.12 ? 0.15 : 1;
  } else {
    blinkOpen = st === 'sleeping' ? 0.12 : 1;
  }

  if (blinkOpen < 0) blinkOpen = 1;

  const spinBase =
    st === 'thinking' ? 1.55 :
    st === 'acting' ? 1.25 :
    st === 'scanning' ? 0.95 :
    st === 'speaking' ? 0.65 + smoothBands.mid * 0.55 :
    st === 'listening' ? 0.5 + smoothMic * 0.45 :
    st === 'sleeping' || st === 'disconnected' ? 0.12 : 0.32;

  if (!reduced) spin += dt * spinBase * (appearance.rotationSpeed || 1) * intensity;

  try {
    engine.renderFrame(ctx, canvas, {
      appearance,
      st,
      t,
      dt,
      spin,
      pointerX,
      pointerY,
      smoothMic,
      bands: smoothBands,
      blinkOpen,
      phase,
      phaseProgress,
      successPulse,
      interruptPulse,
      reduced
    });
    reportDiag('classic', null);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    reportDiag('classic', msg);
    renderClassicFallback(ctx, canvas, spin, t);
  }

  if (borderCanvas && !bubbleBox.hidden) {
    try {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const bw = Math.round(bubbleBox.clientWidth * dpr);
      const bh = Math.round(bubbleBox.clientHeight * dpr);
      if (bw > 0 && bh > 0) {
        if (borderCanvas.width !== bw) borderCanvas.width = bw;
        if (borderCanvas.height !== bh) borderCanvas.height = bh;
        drawChamferedBeamBorderCanvas(borderCanvas, {
          enabled: transcriptSettings.borderAnimated !== false,
          beamColor: '#FFFFFF',
          accentColor: appearance.primaryColor || '#FF334F',
          rotationSeconds: Number(transcriptSettings.beamRotationSec ?? (8 / Math.max(0.25, transcriptSettings.borderSpeed ?? 1))),
          beamLengthRatio: transcriptSettings.beamLength ?? 0.10,
          thickness: (transcriptSettings.borderThickness ?? 1.6) * dpr,
          glowIntensity: transcriptSettings.beamGlow ?? 0.9,
          borderOpacity: transcriptSettings.borderOpacity ?? 0.85,
          showDots: transcriptSettings.showDots !== false,
          phase: t,
          reducedMotion: reduced
        });
      }
    } catch {
      // Transcript border failure must never halt companion orb rendering.
    }
  }
}

requestAnimationFrame(frame);

function dismissBubble() {
  clearInterval(typingTimer);
  clearTimeout(bubbleHideTimer);
  bubbleBox.hidden = true;
  progressLine.hidden = true;
  progressLine.textContent = '';
  userLine.hidden = true;
  userLine.textContent = '';
  responseEl.hidden = true;
  responseEl.textContent = '';
  fullResponseText = '';
  expandedBubble = false;
  window.companion.interaction(false);
}

function syncBubbleVisibility() {
  const hasAny = !progressLine.hidden || !userLine.hidden || !responseEl.hidden;
  bubbleBox.hidden = !hasAny;
}

function scheduleAutoDismiss() {
  clearTimeout(bubbleHideTimer);
  if (expandedBubble || transcriptSettings.keepCompleted) return;
  const duration = Math.max(3000, transcriptSettings.autoDismissMs || appearance.bubbleDurationMs || 8500);
  bubbleHideTimer = setTimeout(() => {
    if (!expandedBubble && !transcriptSettings.keepCompleted) dismissBubble();
  }, duration);
}

function renderBubbleContent(text, streaming = false) {
  const maxCollapsed = 260;
  const needsExpand = !streaming && text.length > maxCollapsed;
  const shown = !needsExpand || expandedBubble ? text : `${text.slice(0, maxCollapsed)}…`;
  responseEl.textContent = `ULTRON\n${shown}`;
  if (streaming) {
    const cursor = document.createElement('span');
    cursor.className = 'streamCursor';
    responseEl.appendChild(cursor);
  }
  responseEl.classList.toggle('expanded', expandedBubble);
  responseEl.scrollTop = responseEl.scrollHeight;
  if (needsExpand) {
    const bar = document.createElement('div');
    bar.className = 'bubbleBar';
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.textContent = expandedBubble ? 'LESS' : 'MORE';
    toggleBtn.addEventListener('click', event => {
      event.stopPropagation();
      expandedBubble = !expandedBubble;
      renderBubbleContent(fullResponseText, false);
    });
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'DISMISS';
    closeBtn.addEventListener('click', event => {
      event.stopPropagation();
      dismissBubble();
    });
    bar.append(toggleBtn, closeBtn);
    responseEl.appendChild(bar);
  }
}

function revealText(payload) {
  const text = typeof payload === 'string' ? payload : String(payload?.text ?? '');
  const streaming = typeof payload === 'object' && Boolean(payload?.streaming);
  clearInterval(typingTimer);
  clearTimeout(bubbleHideTimer);
  fullResponseText = text.trim().slice(0, 2400);
  if (!fullResponseText || !transcriptSettings.showAssistant) {
    responseEl.hidden = true;
    responseEl.textContent = '';
    syncBubbleVisibility();
    return;
  }
  progressLine.hidden = true;
  responseEl.hidden = false;
  syncBubbleVisibility();
  if (isReducedMotion() || streaming || transcriptSettings.liveTranscription || !transcriptSettings.typewriter) {
    renderBubbleContent(fullResponseText, streaming);
  } else {
    responseEl.textContent = '';
    let idx = 0;
    const previewLimit = Math.min(fullResponseText.length, expandedBubble ? fullResponseText.length : 240);
    typingTimer = setInterval(() => {
      idx = Math.min(previewLimit, idx + 1);
      responseEl.textContent = fullResponseText.slice(0, idx);
      responseEl.scrollTop = responseEl.scrollHeight;
      if (idx >= previewLimit) {
        clearInterval(typingTimer);
        renderBubbleContent(fullResponseText, false);
      }
    }, 24);
  }

  if (!streaming) scheduleAutoDismiss();
}

function hexToRgbTuple(hex) {
  const clean = typeof hex === 'string' ? hex.replace('#', '').trim() : '';
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [255, 51, 79];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

function syncThemeTokens(app) {
  const accent = app.primaryColor || '#FF334F';
  const secondary = app.secondaryColor || '#8DEBFF';
  const [r, g, b] = hexToRgbTuple(accent);
  const toLinear = c => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  const accentInk = lum > 0.42 ? '#100609' : '#FFF8FA';
  const highlight = app.highlightColor || `rgb(${Math.min(255, r + 52)},${Math.min(255, g + 52)},${Math.min(255, b + 52)})`;
  const root = document.documentElement.style;
  root.setProperty('--accent', accent);
  root.setProperty('--accent-rgb', `${r},${g},${b}`);
  root.setProperty('--accent-hi', highlight);
  root.setProperty('--accent-ink', accentInk);
  root.setProperty('--accent-border', `rgba(${r},${g},${b},0.52)`);
  root.setProperty('--accent-glow', `rgba(${r},${g},${b},0.28)`);
  root.setProperty('--tint', `rgba(${r},${g},${b},0.10)`);
  root.setProperty('--secondary', secondary);
  root.setProperty('--cursor-color', accent);
}

let inputCloseTimer = null;
function openInput() {
  if (inputCloseTimer) { clearTimeout(inputCloseTimer); inputCloseTimer = null; }
  form.classList.remove('closing');
  form.hidden = false;
  if (!isReducedMotion()) {
    form.classList.remove('opening');
    void form.offsetWidth;
    form.classList.add('opening');
  }
  window.companion.interaction(true);
  input.focus();
  sfx.play('ui_click');
}

function hideInput() {
  if (form.hidden) return;
  if (isReducedMotion()) {
    form.hidden = true;
    input.value = '';
    input.style.height = 'auto';
    window.companion.interaction(false);
    return;
  }
  form.classList.remove('opening');
  form.classList.add('closing');
  if (inputCloseTimer) clearTimeout(inputCloseTimer);
  inputCloseTimer = setTimeout(() => {
    inputCloseTimer = null;
    form.hidden = true;
    form.classList.remove('closing');
    input.value = '';
    input.style.height = 'auto';
    if (!pointerDown && !dragging) window.companion.interaction(false);
  }, 140);
}

// IPC bindings
window.companion.onState(value => {
  const prev = runtimeState;
  runtimeState = value;
  statusEl.textContent = (previewState || value).toUpperCase();
  if (phase === 'shown' && !previewState) orb.dataset.state = value;
  if (value === 'success') successPulse = 1;
  if (value === 'interrupted') {
    interruptPulse = 1;
    bands.rms = bands.peak = bands.low = bands.mid = bands.high = 0;
  }
  if (prev !== value) {
    if (value === 'listening') sfx.play('listen_start');
    else if (value === 'thinking' || value === 'searching') sfx.play('think_start');
    else if (value === 'acting') sfx.play('tool_start');
    else if (value === 'success') sfx.play('success');
    else if (value === 'error') sfx.play('error');
    else if (value === 'disconnected') sfx.play('disconnected');
  }
});

window.companion.onPreviewState(nextPreview => {
  if (nextPreview === 'materializing') {
    previewState = null;
    startMaterialize();
    return;
  }
  if (nextPreview === 'disintegrating') {
    previewState = null;
    phase = 'out';
    phaseProgress = 0;
    sfx.play('dematerialize');
    setTimeout(() => { if (phase === 'out' || phase === 'hidden') startMaterialize(); }, 700);
    return;
  }
  previewState = nextPreview || null;
  const effective = previewState || runtimeState;
  statusEl.textContent = effective.toUpperCase();
  orb.dataset.state = effective;
  if (effective === 'success') successPulse = 1;
});

window.companion.onResponse(revealText);
window.companion.onTranscript(payload => {
  if (!payload) return;
  if (typeof payload.turnId === 'number') {
    if (payload.interrupted) {
      activeTurnId = payload.turnId + 1;
      clearInterval(typingTimer);
      scheduleAutoDismiss();
      return;
    }
    if (payload.turnId < activeTurnId) return;
    activeTurnId = payload.turnId;
  }
  if (payload.speaker === 'user') {
    if (!transcriptSettings.showUser || !payload.text.trim()) return;
    clearTimeout(bubbleHideTimer);
    userLine.textContent = `YOU\n${payload.text.trim()}`;
    userLine.hidden = false;
    syncBubbleVisibility();
    return;
  }
  if (!transcriptSettings.showAssistant) return;
  revealText({ text: payload.text, streaming: !payload.final });
});
window.companion.onProgress(text => {
  if (!transcriptSettings.showProgress || !text?.trim()) {
    progressLine.hidden = true;
    progressLine.textContent = '';
    syncBubbleVisibility();
    return;
  }
  clearTimeout(bubbleHideTimer);
  progressLine.textContent = text.trim();
  progressLine.hidden = false;
  syncBubbleVisibility();
});
window.companion.onTranscriptSettings(next => {
  transcriptSettings = { ...transcriptSettings, ...next };
  const fs = transcriptSettings.fontSize || 12;
  responseEl.style.fontSize = `${fs}px`;
  responseEl.style.maxHeight = expandedBubble ? '240px' : `${Math.max(48, (transcriptSettings.maxLines || 5) * Math.round(fs * 1.45))}px`;
  bubbleBox.style.maxWidth = `${transcriptSettings.maxWidth || 316}px`;
  bubbleBox.style.opacity = String(transcriptSettings.opacity ?? 0.96);
  if (!transcriptSettings.showUser) userLine.hidden = true;
  if (!transcriptSettings.showProgress) progressLine.hidden = true;
  if (!transcriptSettings.showAssistant) responseEl.hidden = true;
  syncBubbleVisibility();
});
window.companion.onFocus(openInput);
window.companion.onVisibility(value => {
  if (value === 'show') startMaterialize();
  else startDisappear();
});
window.companion.onAudioLevel(({ kind, level }) => {
  if (kind === 'mic') micLevel = Math.max(micLevel, level);
  else bands.rms = Math.max(bands.rms, level);
});
window.companion.onAudioBands(next => {
  bands.rms = next.rms;
  bands.peak = next.peak;
  bands.low = next.low;
  bands.mid = next.mid;
  bands.high = next.high;
});
window.companion.onAppearance(next => {
  appearance = { ...appearance, ...next };
  syncRendererMode(appearance.rendererMode);
  syncThemeTokens(appearance);
  orb.classList.remove('small', 'large');
  if (appearance.size === 'small') orb.classList.add('small');
  if (appearance.size === 'large') orb.classList.add('large');
  const glow = clamp(appearance.glowIntensity ?? 1, 0, 2);
  const accent = appearance.primaryColor || '#FF334F';
  const secondary = appearance.secondaryColor || '#8DEBFF';
  orb.style.filter = glow === 0 ? 'none' : `drop-shadow(0 0 ${Math.round(12 * glow)}px ${accent})`;
  if (responseEl) responseEl.style.borderLeftColor = accent;
  if (userLine) userLine.style.borderLeftColor = secondary;
  if (bubbleBox) bubbleBox.style.background = '';
  statusEl.style.color = appearance.highlightColor || accent;
  statusEl.hidden = !appearance.showStatusLabel;
});
window.companion.onSoundSettings(next => sfx.configure(next));
window.companion.onSoundPlay(name => sfx.play(name));

// Pointer hitbox + threshold-gated manual drag vs click-to-talk (never follows cursor)
const DRAG_THRESHOLD_PX = 6;
let pointerDown = false;
let dragging = false;
let activePointerId = null;
let startScreenX = 0;
let startScreenY = 0;

function cancelDrag() {
  if (!pointerDown && !dragging) return;
  const wasDragging = dragging;
  const pid = activePointerId;
  pointerDown = false;
  dragging = false;
  activePointerId = null;
  if (pid !== null && orbWrap.hasPointerCapture(pid)) {
    try { orbWrap.releasePointerCapture(pid); } catch { /* ignore */ }
  }
  if (wasDragging) window.companion.dragEnd();
}

orbWrap.addEventListener('pointerenter', () => window.companion.interaction(true));
orbWrap.addEventListener('pointerleave', () => {
  pointerX = 0;
  pointerY = 0;
  if (!pointerDown && !dragging && form.hidden) window.companion.interaction(false);
});
orbWrap.addEventListener('pointermove', event => {
  const bounds = orb.getBoundingClientRect();
  pointerX = clamp((event.clientX - bounds.left - bounds.width / 2) / (bounds.width / 2), -1, 1);
  pointerY = clamp((event.clientY - bounds.top - bounds.height / 2) / (bounds.height / 2), -1, 1);
  if (pointerDown && !dragging && event.pointerId === activePointerId) {
    const dist = Math.hypot(event.screenX - startScreenX, event.screenY - startScreenY);
    if (dist >= DRAG_THRESHOLD_PX) {
      dragging = true;
      window.companion.dragStart();
      try { orbWrap.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    }
  }
});
orbWrap.addEventListener('pointerdown', event => {
  sfx.unlock();
  if (event.button === 2) {
    event.preventDefault();
    cancelDrag();
    window.companion.contextMenu();
    return;
  }
  if (event.button !== 0) return;
  pointerDown = true;
  dragging = false;
  activePointerId = event.pointerId;
  startScreenX = event.screenX;
  startScreenY = event.screenY;
});
const handlePointerUp = event => {
  if (!pointerDown || event.pointerId !== activePointerId) return;
  const wasDragging = dragging;
  const pid = activePointerId;
  pointerDown = false;
  dragging = false;
  activePointerId = null;
  if (pid !== null && orbWrap.hasPointerCapture(pid)) {
    try { orbWrap.releasePointerCapture(pid); } catch { /* ignore */ }
  }
  if (wasDragging) {
    window.companion.dragEnd();
  } else if (event.button === 0) {
    window.companion.clickOrb();
  }
};
orbWrap.addEventListener('pointerup', handlePointerUp);
window.addEventListener('pointerup', handlePointerUp);
orbWrap.addEventListener('pointercancel', cancelDrag);
window.addEventListener('blur', () => { if (!dragging) cancelDrag(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelDrag(); });
window.addEventListener('keydown', event => { if (event.key === 'Escape') cancelDrag(); });
orbWrap.addEventListener('dblclick', () => openInput());
orbWrap.addEventListener('contextmenu', event => {
  event.preventDefault();
  window.companion.contextMenu();
});

bubbleBox.addEventListener('pointerenter', () => window.companion.interaction(true));
bubbleBox.addEventListener('pointerleave', () => {
  if (form.hidden) window.companion.interaction(false);
});
bubbleInner.addEventListener('click', () => dismissBubble());

form.addEventListener('pointerenter', () => window.companion.interaction(true));
form.addEventListener('pointerleave', () => {
  if (document.activeElement !== input) window.companion.interaction(false);
});
input.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    hideInput();
  } else if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});
input.addEventListener('input', () => {
  input.style.height = 'auto';
  input.style.height = `${Math.min(84, input.scrollHeight)}px`;
});
form.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (text) {
    sfx.play('ui_click');
    window.companion.submit(text);
  }
  hideInput();
});
