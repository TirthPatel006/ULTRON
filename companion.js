import { createSoundEngine } from './sfx.js';

const orbWrap = document.getElementById('orbWrap');
const orb = document.getElementById('orb');
const canvas = document.getElementById('sphere');
const ctx = canvas.getContext('2d', { alpha: true });
const statusEl = document.getElementById('status');
const bubbleBox = document.getElementById('bubbleBox');
const bubbleInner = document.getElementById('bubbleInner');
const progressLine = document.getElementById('progressLine');
const userLine = document.getElementById('userLine');
const responseEl = document.getElementById('response');
const form = document.getElementById('form');
const input = document.getElementById('input');
const reducedMotionQuery = matchMedia('(prefers-reduced-motion: reduce)');

const sfx = createSoundEngine();
const LOGICAL = 64;
const CELL = 2;
const TAU = Math.PI * 2;
const MAX_DOTS = 640;

const BAYER4 = new Float32Array([
  0.03125, 0.53125, 0.15625, 0.65625,
  0.78125, 0.28125, 0.90625, 0.40625,
  0.21875, 0.71875, 0.09375, 0.59375,
  0.96875, 0.46875, 0.84375, 0.34375
]);

// V5 Color System: #7A1028 dark, #E62B45 mid, #FF334F primary, #FF8997 highlight, #FFF0F2 core, #8DEBFF ice blue
const CRIMSON = [
  [122, 16, 40],
  [230, 43, 69],
  [255, 51, 79],
  [255, 137, 151],
  [255, 240, 242]
];
const ICE_BLUE = [141, 235, 255];

let runtimeState = 'idle';
let previewState = null;
let appearance = {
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

// Pre-allocated particle buffers (zero per-frame allocations)
const sphereX = new Float32Array(MAX_DOTS);
const sphereY = new Float32Array(MAX_DOTS);
const sphereZ = new Float32Array(MAX_DOTS);
const ringX = new Float32Array(MAX_DOTS);
const ringY = new Float32Array(MAX_DOTS);
const ringZ = new Float32Array(MAX_DOTS);
const geomX = new Float32Array(MAX_DOTS);
const geomY = new Float32Array(MAX_DOTS);
const geomZ = new Float32Array(MAX_DOTS);
const scatterX = new Float32Array(MAX_DOTS);
const scatterY = new Float32Array(MAX_DOTS);
const curX = new Float32Array(MAX_DOTS);
const curY = new Float32Array(MAX_DOTS);
const curZ = new Float32Array(MAX_DOTS);
const isBlueDot = new Uint8Array(MAX_DOTS);
let dotCount = 480;

// Grid z-buffer for depth-sorted LED pixels (64x64)
const gridLevel = new Int8Array(LOGICAL * LOGICAL);
const gridBlue = new Uint8Array(LOGICAL * LOGICAL);
const gridDepth = new Float32Array(LOGICAL * LOGICAL);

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

function rebuildParticles() {
  const base = appearance.size === 'small' ? 280 : appearance.size === 'large' ? 580 : 480;
  dotCount = Math.max(120, Math.min(MAX_DOTS, Math.round(base * (appearance.particleDensity || 1))));
  const side = Math.ceil(Math.cbrt(dotCount));
  for (let i = 0; i < dotCount; i++) {
    const y = 1 - (2 * (i + 0.5)) / dotCount;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.399963229728653;
    sphereX[i] = Math.cos(a) * r;
    sphereY[i] = y;
    sphereZ[i] = Math.sin(a) * r;
    curX[i] = sphereX[i];
    curY[i] = sphereY[i];
    curZ[i] = sphereZ[i];

    // Orbital ring / flattened oval formation
    const ra = (i / dotCount) * TAU * 3;
    const rr = 0.65 + (i % 7) * 0.06;
    ringX[i] = Math.cos(ra) * rr;
    ringY[i] = Math.sin(i * 0.9) * 0.22;
    ringZ[i] = Math.sin(ra) * rr;

    // Geometric lattice formation (thinking)
    const gx = ((i % side) / Math.max(1, side - 1)) * 2 - 1;
    const gy = ((Math.floor(i / side) % side) / Math.max(1, side - 1)) * 2 - 1;
    const gz = ((Math.floor(i / (side * side)) % side) / Math.max(1, side - 1)) * 2 - 1;
    const norm = Math.hypot(gx, gy, gz) || 1;
    const scale = 0.85 / Math.max(1, norm * 0.72);
    geomX[i] = gx * scale;
    geomY[i] = gy * scale;
    geomZ[i] = gz * scale;

    scatterX[i] = Math.sin(i * 12.9898) * 1.1;
    scatterY[i] = Math.cos(i * 78.233) * 1.1;
    isBlueDot[i] = i % 23 === 0 ? 1 : 0;
  }
}

rebuildParticles();

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function isReducedMotion() {
  return Boolean(appearance.reducedMotion || reducedMotionQuery.matches);
}

function activeState() {
  return previewState || runtimeState;
}

function putGrid(gx, gy, zDepth, level, blue) {
  const ix = Math.round(gx);
  const iy = Math.round(gy);
  if (ix < 0 || iy < 0 || ix >= LOGICAL || iy >= LOGICAL) return;
  const idx = iy * LOGICAL + ix;
  if (gridLevel[idx] < 0 || zDepth > gridDepth[idx] || (Math.abs(zDepth - gridDepth[idx]) < 0.15 && level > gridLevel[idx])) {
    gridLevel[idx] = level;
    gridBlue[idx] = blue ? 1 : 0;
    gridDepth[idx] = zDepth;
  }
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

  const cx = LOGICAL / 2;
  const cy = LOGICAL / 2 + (reduced || st === 'sleeping' ? 0 : Math.sin(t * 1.6) * 0.9);
  const baseRad = st === 'sleeping' ? 18.5 : 20.5;
  const spinBase =
    st === 'thinking' ? 1.55 :
    st === 'acting' ? 1.25 :
    st === 'scanning' ? 0.95 :
    st === 'speaking' ? 0.65 + smoothBands.mid * 0.55 :
    st === 'listening' ? 0.5 + smoothMic * 0.45 :
    st === 'sleeping' || st === 'disconnected' ? 0.12 : 0.32;

  if (!reduced) spin += dt * spinBase * (appearance.rotationSpeed || 1) * intensity;

  const yaw = spin + pointerX * 0.42;
  const pitch = -0.32 + pointerY * 0.24;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);

  const breath = reduced ? 1 : 1 + (st === 'sleeping' ? 0.02 : 0.016) * Math.sin(t * 1.7);
  const audioExpand =
    st === 'speaking' ? (smoothBands.low * 0.14 + smoothBands.rms * 0.1) * reactivity :
    st === 'listening' ? smoothMic * 0.1 * reactivity :
    successPulse * 0.16;

  const glitchX = st === 'error' && !reduced ? (Math.sin(t * 47) > 0.6 ? Math.sin(t * 89) * 2.2 : 0) : 0;

  gridLevel.fill(-1);
  gridBlue.fill(0);
  gridDepth.fill(-999);

  if (phase === 'in' && phaseProgress < 0.18) {
    const p = phaseProgress / 0.18;
    const halfW = Math.max(1, Math.round(baseRad * p));
    for (let x = -halfW; x <= halfW; x++) putGrid(cx + x, cy, 10, Math.abs(x) < 4 ? 4 : 2, false);
  } else if (phase === 'out' && phaseProgress > 0.8) {
    const p = 1 - (phaseProgress - 0.8) / 0.2;
    const halfW = Math.max(1, Math.round(baseRad * p));
    for (let x = -halfW; x <= halfW; x++) putGrid(cx + x, cy, 10, Math.abs(x) < 3 ? 3 : 1, false);
  } else {
    const morph = phase === 'in' ? clamp((phaseProgress - 0.14) / 0.86, 0, 1)
      : phase === 'out' ? clamp(1 - phaseProgress / 0.84, 0, 1) : 1;
    const easeMorph = 1 - Math.pow(1 - morph, 3);
    const scatter = (1 - easeMorph) * 22;
    const morphRate = Math.min(1, dt * 6.5);
    const useMorph = appearance.shapeMorphing !== false;

    const scanLineY = ((t * 1.35) % 2) - 1; // -1..1 sweep for scanning
    const fov = 76;
    const camZ = 68;

    for (let i = 0; i < dotCount; i++) {
      let tx = sphereX[i];
      let ty = sphereY[i];
      let tz = sphereZ[i];
      if (useMorph) {
        if (st === 'thinking') {
          tx = geomX[i]; ty = geomY[i]; tz = geomZ[i];
        } else if (st === 'acting' || st === 'pointing') {
          tx = ringX[i]; ty = ringY[i]; tz = ringZ[i];
        }
      }

      curX[i] += (tx - curX[i]) * morphRate;
      curY[i] += (ty - curY[i]) * morphRate;
      curZ[i] += (tz - curZ[i]) * morphRate;

      const rx = curX[i] * cyw + curZ[i] * syw;
      const rz0 = -curX[i] * syw + curZ[i] * cyw;
      const ry = curY[i] * cp - rz0 * sp;
      const rz = curY[i] * sp + rz0 * cp;

      const waveDriver =
        st === 'speaking' ? smoothBands.mid * 0.22 * reactivity :
        st === 'listening' ? smoothMic * 0.14 * reactivity :
        st === 'scanning' ? 0.06 : 0.025;
      const wave = reduced ? 0 : Math.sin(curY[i] * 7 - t * (st === 'speaking' ? 9 : 3.2)) * waveDriver;

      const r = baseRad * breath * (1 + audioExpand + wave);
      const wx = rx * r * easeMorph + scatterX[i] * scatter + glitchX;
      const wy = ry * r * easeMorph + scatterY[i] * scatter;
      const wz = rz * r * easeMorph;

      const persp = fov / (camZ - wz);
      const px = cx + wx * persp;
      const py = cy + wy * persp;

      if (rz < -0.18) {
        if (BAYER4[((Math.round(py) & 3) << 2) | (Math.round(px) & 3)] < 0.45 * easeMorph) {
          putGrid(px, py, wz, st === 'disconnected' ? 0 : 0, false);
        }
        continue;
      }

      const lam = clamp(-rx * 0.45 - ry * 0.6 + rz * 0.66, 0, 1);
      let lv = 0.8 + lam * 1.9 + (st === 'speaking' ? smoothBands.high * 1.6 : 0) + (rz > 0.68 ? 0.5 : 0);
      if (st === 'disconnected' || st === 'sleeping') lv *= 0.45;
      if (successPulse > 0) lv += successPulse * 1.5;

      const nearScan = st === 'scanning' && Math.abs(ry - scanLineY) < 0.22;
      if (nearScan) lv += 1.4;

      const blue = Boolean(
        appearance.iceBlueAccent &&
        (nearScan || (isBlueDot[i] && (st === 'listening' || st === 'scanning' || (successPulse > 0.25))))
      );
      putGrid(px, py, wz, clamp(Math.round(lv * easeMorph), 0, 3), blue);
    }

    // Dynamic Crimson Core ("Heart")
    if (easeMorph > 0.35) {
      const coreScale =
        st === 'sleeping' ? 0.1 :
        st === 'disconnected' ? 0.08 :
        0.15 + (st === 'speaking' ? smoothBands.low * 0.11 * reactivity : st === 'listening' ? smoothMic * 0.08 * reactivity : 0) + successPulse * 0.08;
      const hr = Math.max(1, Math.round(baseRad * coreScale * easeMorph));
      const hx = Math.round(cx + pointerX * 3.2);
      const hy = Math.round(cy + pointerY * 2.5);
      const hh = Math.max(0, Math.round(hr * blinkOpen));
      const coreBoost = (appearance.coreBrightness || 1) >= 1.15 ? 4 : 3;

      for (let y = -hr - 1; y <= hr + 1; y++) {
        for (let x = -hr - 1; x <= hr + 1; x++) {
          const dist = Math.hypot(x / (hr + 0.5), y / (hh + 0.5 || 0.5));
          if (dist > 1.35) continue;
          const level = st === 'disconnected' ? 0 : dist < 0.52 ? 4 : dist < 0.98 ? coreBoost : 1;
          putGrid(hx + x, hy + y, 30, level, st === 'listening' && dist > 0.95 && appearance.iceBlueAccent);
        }
      }
    }

    // State HUD overlays
    if (phase === 'shown') {
      if (st === 'thinking' || st === 'scanning') {
        for (let i = 0; i < 12; i++) {
          const a = t * 3.4 - i * 0.09;
          putGrid(cx + Math.cos(a) * (baseRad + 3.5), cy + Math.sin(a) * (baseRad + 3.5) * 0.95, 25, i < 3 ? 4 : i < 7 ? 3 : 1, st === 'scanning' && appearance.iceBlueAccent);
        }
      } else if (st === 'listening') {
        for (let i = 0; i < 24; i++) {
          if (i % 3 === 0) continue;
          const a = (i / 24) * TAU + t * 0.8;
          const rr = baseRad + 2.5 + smoothMic * 2.5 * reactivity;
          putGrid(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 25, 2, appearance.iceBlueAccent);
        }
      } else if (st === 'acting' || st === 'pointing') {
        for (let q = 0; q < 4; q++) {
          const a = q * (TAU / 4) + TAU / 8 + t * 0.5;
          for (let d = baseRad + 2; d <= baseRad + 4; d++) {
            putGrid(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 25, 3, false);
          }
        }
      } else if (st === 'error') {
        for (let i = -3; i <= 3; i++) {
          putGrid(cx + i, cy + i, 35, 4, false);
          putGrid(cx + i, cy - i, 35, 4, false);
        }
      } else if (interruptPulse > 0.1) {
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU;
          const rr = baseRad + (1 - interruptPulse) * 8;
          putGrid(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 35, 4, appearance.iceBlueAccent);
        }
      }
    }
  }

  // Render crisp square LED pixels
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const pxSize = Math.max(1, Math.min(3, appearance.pixelSize || 2));
  for (let gy = 0; gy < LOGICAL; gy++) {
    for (let gx = 0; gx < LOGICAL; gx++) {
      const idx = gy * LOGICAL + gx;
      const lv = gridLevel[idx];
      if (lv < 0) continue;
      const rgb = gridBlue[idx] ? ICE_BLUE : CRIMSON[clamp(lv, 0, CRIMSON.length - 1)];
      ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      ctx.fillRect(gx * CELL, gy * CELL, pxSize, pxSize);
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

function openInput() {
  form.hidden = false;
  window.companion.interaction(true);
  input.focus();
  sfx.play('ui_click');
}

function hideInput() {
  form.hidden = true;
  input.value = '';
  input.style.height = 'auto';
  window.companion.interaction(false);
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
  const prevDensity = appearance.particleDensity;
  const prevSize = appearance.size;
  appearance = { ...appearance, ...next };
  orb.classList.remove('small', 'large');
  if (appearance.size === 'small') orb.classList.add('small');
  if (appearance.size === 'large') orb.classList.add('large');
  const glow = clamp(appearance.glowIntensity ?? 1, 0, 2);
  orb.style.filter = glow === 0 ? 'none' : '';
  statusEl.hidden = !appearance.showStatusLabel;
  if (prevDensity !== appearance.particleDensity || prevSize !== appearance.size) rebuildParticles();
});
window.companion.onSoundSettings(next => sfx.configure(next));
window.companion.onSoundPlay(name => sfx.play(name));

// Pointer hitbox + manual drag vs click-to-talk
let dragging = false;
let moved = false;
let lastScreenX = 0;
let lastScreenY = 0;

orbWrap.addEventListener('pointerenter', () => window.companion.interaction(true));
orbWrap.addEventListener('pointerleave', () => {
  pointerX = 0;
  pointerY = 0;
  if (!dragging && form.hidden) window.companion.interaction(false);
});
orbWrap.addEventListener('pointermove', event => {
  const bounds = orb.getBoundingClientRect();
  pointerX = clamp((event.clientX - bounds.left - bounds.width / 2) / (bounds.width / 2), -1, 1);
  pointerY = clamp((event.clientY - bounds.top - bounds.height / 2) / (bounds.height / 2), -1, 1);
  if (dragging) {
    const dx = event.screenX - lastScreenX;
    const dy = event.screenY - lastScreenY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
  }
});
orbWrap.addEventListener('pointerdown', event => {
  sfx.unlock();
  if (event.button === 2) {
    event.preventDefault();
    window.companion.contextMenu();
    return;
  }
  if (event.button !== 0) return;
  dragging = true;
  moved = false;
  lastScreenX = event.screenX;
  lastScreenY = event.screenY;
  window.companion.dragStart();
  orbWrap.setPointerCapture(event.pointerId);
});
orbWrap.addEventListener('pointerup', event => {
  if (!dragging) return;
  dragging = false;
  orbWrap.releasePointerCapture(event.pointerId);
  if (moved) {
    window.companion.dragEnd();
  } else if (event.detail === 1) {
    window.companion.clickOrb();
  }
});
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
  input.style.height = `${Math.min(72, input.scrollHeight)}px`;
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
