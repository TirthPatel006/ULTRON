// Restored ULTRON v1.0.0-beta.1 Classic LED Orb + Central Eye Renderer + Chamfered White Beam HUD
export const LOGICAL = 64;
export const CELL = 2;
export const TAU = Math.PI * 2;
export const MAX_DOTS = 640;

export const BAYER4 = new Float32Array([
  0.03125, 0.53125, 0.15625, 0.65625,
  0.78125, 0.28125, 0.90625, 0.40625,
  0.21875, 0.71875, 0.09375, 0.59375,
  0.96875, 0.46875, 0.84375, 0.34375
]);

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function hexToRgb(hex, fallback) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16)
  ];
}

export function buildOrbPalette(appearance) {
  const primary = hexToRgb(appearance.primaryColor, [255, 51, 79]);
  const highlight = hexToRgb(appearance.highlightColor, [
    Math.min(255, Math.round(primary[0] * 0.6 + 102)),
    Math.min(255, Math.round(primary[1] * 0.6 + 102)),
    Math.min(255, Math.round(primary[2] * 0.6 + 102))
  ]);
  const shadow = hexToRgb(appearance.shadowColor, [
    Math.round(primary[0] * 0.45),
    Math.round(primary[1] * 0.45),
    Math.round(primary[2] * 0.45)
  ]);
  const secondary = hexToRgb(appearance.secondaryColor, [141, 235, 255]);
  const eye = hexToRgb(appearance.eyeColor || appearance.primaryColor, primary);
  const mid = [
    Math.round(shadow[0] * 0.25 + primary[0] * 0.75),
    Math.round(shadow[1] * 0.25 + primary[1] * 0.75),
    Math.round(shadow[2] * 0.25 + primary[2] * 0.75)
  ];
  const core = [
    Math.min(255, Math.round(highlight[0] * 0.4 + 150)),
    Math.min(255, Math.round(highlight[1] * 0.4 + 148)),
    Math.min(255, Math.round(highlight[2] * 0.4 + 150))
  ];
  return {
    ramp: [shadow, mid, primary, highlight, core],
    secondary,
    eye
  };
}

export function createClassicOrbRenderer() {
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

  const gridLevel = new Int8Array(LOGICAL * LOGICAL);
  const gridKind = new Uint8Array(LOGICAL * LOGICAL); // 0=primary, 1=secondary, 2=eye
  const gridDepth = new Float32Array(LOGICAL * LOGICAL);

  let dotCount = 480;
  let lastDensity = -1;
  let lastSize = '';

  function rebuildParticles(appearance) {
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

      const ra = (i / dotCount) * TAU * 3;
      const rr = 0.65 + (i % 7) * 0.06;
      ringX[i] = Math.cos(ra) * rr;
      ringY[i] = Math.sin(i * 0.9) * 0.22;
      ringZ[i] = Math.sin(ra) * rr;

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
    lastDensity = appearance.particleDensity;
    lastSize = appearance.size;
  }

  function putGrid(gx, gy, zDepth, level, kind) {
    const ix = Math.round(gx);
    const iy = Math.round(gy);
    if (ix < 0 || iy < 0 || ix >= LOGICAL || iy >= LOGICAL) return;
    const idx = iy * LOGICAL + ix;
    if (gridLevel[idx] < 0 || zDepth > gridDepth[idx] || (Math.abs(zDepth - gridDepth[idx]) < 0.15 && level > gridLevel[idx])) {
      gridLevel[idx] = level;
      gridKind[idx] = kind;
      gridDepth[idx] = zDepth;
    }
  }

  function renderFrame(ctx, canvas, params) {
    const {
      appearance, st, t, dt, spin,
      pointerX = 0, pointerY = 0,
      smoothMic, bands, blinkOpen, phase, phaseProgress,
      successPulse, interruptPulse, reduced
    } = params;

    if (appearance.particleDensity !== lastDensity || appearance.size !== lastSize) {
      rebuildParticles(appearance);
    }

    const reactivity = appearance.audioReactivity ?? 1;
    const cx = LOGICAL / 2;
    const cy = LOGICAL / 2 + (reduced || st === 'sleeping' ? 0 : Math.sin(t * 1.6) * 0.9);
    const baseRad = st === 'sleeping' ? 18.5 : 20.5;
    const yaw = spin + pointerX * 0.42;
    const pitch = -0.32 + pointerY * 0.24;
    const cyw = Math.cos(yaw), syw = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);

    const breath = reduced ? 1 : 1 + (st === 'sleeping' ? 0.02 : 0.016) * Math.sin(t * 1.7);
    const audioExpand =
      st === 'speaking' ? (bands.low * 0.14 + bands.rms * 0.1) * reactivity :
      st === 'listening' ? smoothMic * 0.1 * reactivity :
      successPulse * 0.16;

    const glitchX = st === 'error' && !reduced ? (Math.sin(t * 47) > 0.6 ? Math.sin(t * 89) * 2.2 : 0) : 0;

    gridLevel.fill(-1);
    gridKind.fill(0);
    gridDepth.fill(-999);

    if (phase === 'in' && phaseProgress < 0.18) {
      const p = phaseProgress / 0.18;
      const halfW = Math.max(1, Math.round(baseRad * p));
      for (let x = -halfW; x <= halfW; x++) putGrid(cx + x, cy, 10, Math.abs(x) < 4 ? 4 : 2, 0);
    } else if (phase === 'out' && phaseProgress > 0.8) {
      const p = 1 - (phaseProgress - 0.8) / 0.2;
      const halfW = Math.max(1, Math.round(baseRad * p));
      for (let x = -halfW; x <= halfW; x++) putGrid(cx + x, cy, 10, Math.abs(x) < 3 ? 3 : 1, 0);
    } else {
      const morph = phase === 'in' ? clamp((phaseProgress - 0.14) / 0.86, 0, 1)
        : phase === 'out' ? clamp(1 - phaseProgress / 0.84, 0, 1) : 1;
      const easeMorph = 1 - Math.pow(1 - morph, 3);
      const scatter = (1 - easeMorph) * 22;
      const morphRate = Math.min(1, dt * 6.5);
      const useMorph = appearance.shapeMorphing !== false;

      const scanLineY = ((t * 1.35) % 2) - 1;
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
          st === 'speaking' ? bands.mid * 0.22 * reactivity :
          st === 'listening' ? smoothMic * 0.14 * reactivity :
          st === 'scanning' || st === 'searching' ? 0.06 : 0.025;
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
            putGrid(px, py, wz, 0, 0);
          }
          continue;
        }

        const lam = clamp(-rx * 0.45 - ry * 0.6 + rz * 0.66, 0, 1);
        let lv = 0.8 + lam * 1.9 + (st === 'speaking' ? bands.high * 1.6 : 0) + (rz > 0.68 ? 0.5 : 0);
        if (st === 'disconnected' || st === 'sleeping') lv *= 0.45;
        if (successPulse > 0) lv += successPulse * 1.5;
        lv *= appearance.coreBrightness || 1;

        const nearScan = (st === 'scanning' || st === 'searching') && Math.abs(ry - scanLineY) < 0.22;
        if (nearScan) lv += 1.4;

        const blue = Boolean(
          appearance.iceBlueAccent &&
          (nearScan || (isBlueDot[i] && (st === 'listening' || st === 'scanning' || st === 'searching' || successPulse > 0.25)))
        );
        putGrid(px, py, wz, clamp(Math.round(lv * easeMorph), 0, 3), blue ? 1 : 0);
      }

      // Dynamic Central Eye / Core ("Heart") matching Beta 1
      if (easeMorph > 0.35) {
        const coreScale =
          st === 'sleeping' ? 0.1 :
          st === 'disconnected' ? 0.08 :
          0.15 + (st === 'speaking' ? bands.low * 0.11 * reactivity : st === 'listening' ? smoothMic * 0.08 * reactivity : 0) + successPulse * 0.08;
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
            const eyeKind = st === 'listening' && dist > 0.95 && appearance.iceBlueAccent ? 1 : 2;
            putGrid(hx + x, hy + y, 30, level, eyeKind);
          }
        }
      }

      // State HUD overlays
      if (phase === 'shown') {
        if (st === 'thinking' || st === 'scanning' || st === 'searching') {
          for (let i = 0; i < 12; i++) {
            const a = t * 3.4 - i * 0.09;
            putGrid(cx + Math.cos(a) * (baseRad + 3.5), cy + Math.sin(a) * (baseRad + 3.5) * 0.95, 25, i < 3 ? 4 : i < 7 ? 3 : 1, (st === 'scanning' || st === 'searching') && appearance.iceBlueAccent ? 1 : 0);
          }
        } else if (st === 'listening') {
          for (let i = 0; i < 24; i++) {
            if (i % 3 === 0) continue;
            const a = (i / 24) * TAU + t * 0.8;
            const rr = baseRad + 2.5 + smoothMic * 2.5 * reactivity;
            putGrid(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 25, 2, appearance.iceBlueAccent ? 1 : 0);
          }
        } else if (st === 'acting' || st === 'pointing') {
          for (let q = 0; q < 4; q++) {
            const a = q * (TAU / 4) + TAU / 8 + t * 0.5;
            for (let d = baseRad + 2; d <= baseRad + 4; d++) {
              putGrid(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 25, 3, 0);
            }
          }
        } else if (st === 'error') {
          for (let i = -3; i <= 3; i++) {
            putGrid(cx + i, cy + i, 35, 4, 0);
            putGrid(cx + i, cy - i, 35, 4, 0);
          }
        } else if (interruptPulse > 0.1) {
          for (let i = 0; i < 18; i++) {
            const a = (i / 18) * TAU;
            const rr = baseRad + (1 - interruptPulse) * 8;
            putGrid(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 35, 4, appearance.iceBlueAccent ? 1 : 0);
          }
        }
      }
    }

    const palette = buildOrbPalette(appearance);
    const scale = canvas.width / LOGICAL;
    const cellPx = Math.max(1, Math.min(3, appearance.pixelSize || 2)) * (scale / CELL);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let gy = 0; gy < LOGICAL; gy++) {
      for (let gx = 0; gx < LOGICAL; gx++) {
        const idx = gy * LOGICAL + gx;
        const lv = gridLevel[idx];
        if (lv < 0) continue;
        const kind = gridKind[idx];
        let rgb = palette.ramp[clamp(lv, 0, 4)];
        if (kind === 1) {
          rgb = palette.secondary;
        } else if (kind === 2) {
          rgb = lv >= 4 ? palette.ramp[4] : lv >= 2 ? palette.eye : palette.ramp[lv];
        }
        ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
        ctx.fillRect(Math.round(gx * scale), Math.round(gy * scale), Math.ceil(cellPx), Math.ceil(cellPx));
      }
    }
  }

  return { renderFrame };
}

// Chamfered mechanical HUD perimeter + slow clockwise white beam (default 8s rotation)
export function drawChamferedBeamBorderCanvas(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const {
    enabled = true,
    beamColor = '#FFFFFF',
    accentColor = '#FF334F',
    rotationSeconds = 8,
    beamLengthRatio = 0.10,
    thickness = 1.6,
    glowIntensity = 0.9,
    borderOpacity = 0.85,
    showDots = true,
    phase = 0,
    reducedMotion = false
  } = options;

  const pad = Math.max(4, Math.ceil(thickness * 2.5));
  const bw = w - pad * 2;
  const bh = h - pad * 2;
  if (bw <= 20 || bh <= 14) return;

  const ch = Math.min(9, Math.floor(Math.min(bw, bh) * 0.18));

  // Continuous normalized chamfered octagon path for seamless clockwise beam travel
  const traceChamfered = () => {
    ctx.beginPath();
    ctx.moveTo(pad + ch, pad);
    ctx.lineTo(pad + bw - ch, pad);
    ctx.lineTo(pad + bw, pad + ch);
    ctx.lineTo(pad + bw, pad + bh - ch);
    ctx.lineTo(pad + bw - ch, pad + bh);
    ctx.lineTo(pad + ch, pad + bh);
    ctx.lineTo(pad, pad + bh - ch);
    ctx.lineTo(pad, pad + ch);
    ctx.closePath();
  };

  // Static theme-colored decorative segmented HUD border + gaps + exterior dots
  ctx.save();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = Math.max(1, thickness * 0.85);
  ctx.globalAlpha = clamp(borderOpacity * 0.45, 0.1, 0.9);
  ctx.setLineDash([Math.max(24, bw * 0.36), 6, Math.max(16, bw * 0.2), 5]);
  traceChamfered();
  ctx.stroke();
  ctx.setLineDash([]);

  if (showDots) {
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = clamp(borderOpacity * 0.78, 0.15, 1);
    const dotSize = Math.max(1.5, thickness);
    // Exterior HUD dots matching reference geometry
    ctx.fillRect(pad + bw - ch - 22, pad - 3, dotSize * 2, dotSize);
    ctx.fillRect(pad + bw - ch - 14, pad - 3, dotSize, dotSize);
    ctx.fillRect(pad + bw - ch - 8, pad - 3, dotSize * 3, dotSize);
    ctx.fillRect(pad + ch + 8, pad + bh + 2, dotSize * 2, dotSize);
    ctx.fillRect(pad + ch + 16, pad + bh + 2, dotSize, dotSize);
  }

  if (!enabled || reducedMotion) {
    ctx.restore();
    return;
  }

  const diag = Math.hypot(ch, ch);
  const perimeter = 2 * (bw - 2 * ch) + 2 * (bh - 2 * ch) + 4 * diag;
  const beamLen = Math.max(16, perimeter * clamp(beamLengthRatio, 0.05, 0.25));
  const dur = clamp(rotationSeconds, 4, 20);
  const progress = (phase / dur) % 1;
  const headOffset = -progress * perimeter;

  const layers = [
    { ratio: 1.0, color: accentColor, alpha: 0.35 * glowIntensity, widthMul: 1.5, blur: 10 * glowIntensity },
    { ratio: 0.65, color: beamColor, alpha: 0.55, widthMul: 1.05, blur: 6 * glowIntensity },
    { ratio: 0.28, color: beamColor, alpha: 0.98, widthMul: 1.15, blur: 3 * glowIntensity }
  ];

  ctx.lineCap = 'round';
  for (const layer of layers) {
    const segLen = Math.max(6, beamLen * layer.ratio);
    ctx.save();
    ctx.globalAlpha = clamp(layer.alpha * borderOpacity, 0, 1);
    ctx.strokeStyle = layer.color;
    ctx.lineWidth = Math.max(1, thickness * layer.widthMul);
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = layer.blur;
    ctx.setLineDash([segLen, Math.max(1, perimeter - segLen)]);
    ctx.lineDashOffset = headOffset - (beamLen - segLen);
    traceChamfered();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// Pure 2D LED Pixel Orb: lightweight fixed 2D LED matrix inside a circular mask
// with dark core eye, irregular edge illumination, depth shading, and floating pixel shadow.
export function createPixel2DRenderer() {
  const GRID = 23; // 23x23 LED matrix
  const HALF = (GRID - 1) / 2;
  const RADIUS = 10.6;
  const CELLS = [];

  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const dx = gx - HALF;
      const dy = gy - HALF;
      const dist = Math.hypot(dx, dy);
      if (dist > RADIUS) continue;
      const normDist = dist / RADIUS;
      // Deterministic hash for irregular organic LED cluster pattern
      const hash = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
      // Central eye cavity + pupil slit
      const isEyeRing = Math.abs(dx) <= 2.3 && Math.abs(dy) <= 1.7 && dist >= 1.25;
      const isEyeCore = Math.abs(dx) <= 1.25 && Math.abs(dy) <= 0.85;
      CELLS.push({ gx, gy, dx, dy, dist, normDist, hash, isEyeRing, isEyeCore });
    }
  }

  const mixRgb = (a, b, t) => [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
  const rgbaCss = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(a, 0, 1).toFixed(3)})`;

  return {
    renderFrame(ctx, canvas, params) {
      const {
        appearance,
        st,
        t,
        spin,
        smoothMic,
        bands,
        blinkOpen,
        phase,
        phaseProgress,
        successPulse,
        interruptPulse,
        reduced
      } = params;

      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      const pal = buildOrbPalette(appearance);
      const shadow = pal.ramp[0];
      const primary = pal.ramp[2];
      const highlight = pal.ramp[3];
      const secondary = pal.secondary;
      const eyeRgb = pal.eye;
      const white = [255, 242, 245];

      const baseOpacity = clamp(appearance.opacity ?? 0.96, 0.2, 1);
      const brightness = clamp(appearance.coreBrightness ?? 1, 0.4, 1.5);
      const reactivity = clamp(appearance.audioReactivity ?? 1, 0, 2);
      const intensity = reduced ? 0.2 : clamp(appearance.animationIntensity ?? 1, 0, 2);
      const micBoost = st === 'listening' ? smoothMic * 1.15 * reactivity : 0;
      const voiceBoost = st === 'speaking' ? bands.rms * 1.25 * reactivity : 0;
      const energy = clamp(micBoost + voiceBoost + bands.peak * 0.25, 0, 1.5);

      let matScale = 1;
      let matAlpha = 1;
      if (phase === 'in') {
        const p = clamp(phaseProgress, 0, 1);
        matScale = 0.25 + 0.75 * (1 - Math.pow(1 - p, 3));
        matAlpha = p;
      } else if (phase === 'out') {
        const p = clamp(phaseProgress, 0, 1);
        matScale = Math.max(0.1, 1 - p * 0.85);
        matAlpha = 1 - p;
      }

      const cx = Math.round(cw * 0.5);
      const bobY = reduced ? 0 : Math.sin(t * 2.1) * (2.5 + energy * 3) * intensity;
      const cy = Math.round(ch * 0.45 + bobY);

      const orbDim = Math.min(cw, ch) * 0.72 * matScale;
      const cellPitch = orbDim / GRID;
      const ledSize = Math.max(2, Math.floor(cellPitch * 0.72));
      const step = Math.max(3, Math.round(cellPitch));

      // Floating pixel shadow underneath orb
      const shadowY = Math.round(ch * 0.86);
      const shadowWidth = Math.round(orbDim * (0.48 - bobY * 0.008));
      const shadowCells = 7;
      for (let i = -shadowCells; i <= shadowCells; i++) {
        const sx = cx + i * Math.max(4, Math.floor(shadowWidth / shadowCells));
        const falloff = 1 - Math.abs(i) / (shadowCells + 1);
        ctx.fillStyle = rgbaCss(primary, 0.14 * falloff * baseOpacity * matAlpha);
        ctx.fillRect(sx - 2, shadowY, 4, 2);
      }

      const useCyanAccent = Boolean(appearance.iceBlueAccent) && (
        st === 'scanning' || st === 'live_vision' || st === 'searching' || st === 'listening' || successPulse > 0.05
      );
      const scanRow = st === 'scanning' || st === 'live_vision' ? ((t * 6) % GRID) - HALF : 999;

      for (let i = 0; i < CELLS.length; i++) {
        const c = CELLS[i];

        // Materialization / disintegration scatter
        let scatterX = 0;
        let scatterY = 0;
        if (phase === 'in' && phaseProgress < 1) {
          const scatter = (1 - phaseProgress) * 26;
          scatterX = Math.cos(c.hash * 6.283) * scatter;
          scatterY = Math.sin(c.hash * 6.283) * scatter;
        } else if (phase === 'out') {
          const scatter = phaseProgress * 34;
          scatterX = c.dx * scatter * 0.25;
          scatterY = c.dy * scatter * 0.25;
        }

        // Subtle pulse expansion on voice/mic
        const expand = 1 + (energy * 0.08 * (1 - c.normDist * 0.35));
        const px = Math.round(cx + c.dx * step * expand + scatterX - ledSize * 0.5);
        const py = Math.round(cy + c.dy * step * expand + scatterY - ledSize * 0.5);

        // Eye cavity blinking & rendering
        if (c.isEyeCore) {
          if (Math.abs(c.dy) > blinkOpen * 1.1) continue;
          const coreMix = clamp(0.45 + energy * 0.55 + (st === 'thinking' ? 0.3 : 0), 0, 1);
          const col = mixRgb(eyeRgb, white, coreMix);
          ctx.fillStyle = rgbaCss(col, clamp(0.95 * baseOpacity * matAlpha, 0, 1));
          ctx.fillRect(px, py, ledSize, ledSize);
          continue;
        }
        if (c.isEyeRing) {
          if (Math.abs(c.dy) > blinkOpen * 1.8) continue;
          const ringGlow = 0.28 + 0.18 * Math.sin(t * 4 + c.dx);
          ctx.fillStyle = rgbaCss(shadow, clamp(ringGlow * baseOpacity * matAlpha, 0, 1));
          ctx.fillRect(px, py, ledSize, ledSize);
          continue;
        }

        // Irregular organic rim & shimmer wave
        const wave = Math.sin(c.dx * 0.45 + spin * 1.4) * Math.cos(c.dy * 0.45 - t * 1.5);
        const edgeFade = c.normDist > 0.84 ? (c.hash > 0.34 + wave * 0.15 ? 1 : 0.15) : 1;
        if (edgeFade < 0.2) continue;

        let lum = (1 - c.normDist * 0.58) * brightness;
        lum += wave * 0.18 * intensity + energy * 0.32;
        if (st === 'thinking') {
          const orbit = Math.sin(Math.atan2(c.dy, c.dx) * 3 - t * 5.2);
          lum += orbit * 0.25;
        }
        if (st === 'sleeping' || st === 'disconnected') {
          lum *= 0.42;
        }

        let col = lum > 0.92
          ? mixRgb(highlight, white, clamp((lum - 0.92) * 1.4, 0, 0.85))
          : lum > 0.52
            ? mixRgb(primary, highlight, clamp((lum - 0.52) * 2.1, 0, 1))
            : mixRgb(shadow, primary, clamp(lum * 1.9, 0, 1));

        if (useCyanAccent && (Math.abs(c.dy - scanRow) < 1.3 || (c.hash > 0.86 && st === 'listening'))) {
          col = mixRgb(col, secondary, 0.72);
        }
        if (interruptPulse > 0.05) {
          col = mixRgb(col, white, interruptPulse * 0.7);
        }
        if (st === 'error') {
          col = mixRgb(col, [255, 55, 55], 0.45 + 0.3 * Math.sin(t * 14));
        }

        const alpha = clamp((0.35 + lum * 0.65) * edgeFade * baseOpacity * matAlpha, 0.08, 1);
        ctx.fillStyle = rgbaCss(col, alpha);
        ctx.fillRect(px, py, ledSize, ledSize);
      }
    }
  };
}
