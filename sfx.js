// Independent procedural Web Audio API sound effects engine for ULTRON.
// Uses soft triangle/pulse/sine synthesis and filtered noise with a low-pass master bus.

export const DEFAULT_SOUND_SETTINGS = {
  enabled: true,
  muted: false,
  quietMode: false,
  volume: 0.45,
  categories: {
    startup: true,
    shutdown: true,
    materialization: true,
    listening: true,
    tools: true,
    notifications: true,
    interface: true,
    errors: true
  }
};

export const SOUND_CATEGORIES = {
  startup: 'startup',
  shutdown: 'shutdown',
  materialize: 'materialization',
  dematerialize: 'materialization',
  wake: 'listening',
  mic_on: 'listening',
  mic_off: 'listening',
  listen_start: 'listening',
  listen_stop: 'listening',
  think_start: 'tools',
  tool_start: 'tools',
  tool_done: 'tools',
  success: 'notifications',
  notification: 'notifications',
  error: 'errors',
  crt_open: 'interface',
  crt_close: 'interface',
  ui_click: 'interface',
  connected: 'notifications',
  disconnected: 'errors',
  emergency_stop: 'errors'
};

const COOLDOWNS_MS = {
  ui_click: 45,
  think_start: 400,
  tool_start: 160,
  tool_done: 160,
  listen_start: 220,
  listen_stop: 220,
  materialize: 300,
  dematerialize: 300,
  crt_open: 200,
  crt_close: 200,
  error: 350,
  emergency_stop: 250
};

function createPulseWave(ac, duty) {
  const harmonics = 24;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let k = 1; k <= harmonics; k++) {
    real[k] = (2 * Math.sin(Math.PI * k * duty)) / (Math.PI * k);
  }
  return ac.createPeriodicWave(real, imag);
}

function createRig(ac, dest, gainValue) {
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 4600;
  lp.Q.value = 0.45;
  const out = ac.createGain();
  out.gain.value = gainValue;
  out.connect(lp);
  lp.connect(dest);

  const noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.6), ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  return {
    ac,
    out,
    p25: createPulseWave(ac, 0.25),
    p12: createPulseWave(ac, 0.125),
    noise
  };
}

function tone(rig, t, { wave = 'triangle', f0, f1, dur, vol = 0.35, attack = 0.005, steps = 0 }) {
  const { ac, out } = rig;
  const osc = ac.createOscillator();
  if (wave === 'p25') osc.setPeriodicWave(rig.p25);
  else if (wave === 'p12') osc.setPeriodicWave(rig.p12);
  else osc.type = wave;

  osc.frequency.setValueAtTime(Math.max(20, f0), t);
  if (f1 && f1 > 0) {
    if (steps > 0) {
      for (let i = 1; i <= steps; i++) {
        const nextF = f0 + ((f1 - f0) * i) / steps;
        osc.frequency.setValueAtTime(Math.max(20, nextF), t + (dur * 0.85 * i) / steps);
      }
    } else {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    }
  }

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(Math.max(0.001, vol), t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.04);
}

function hiss(rig, t, { dur, vol = 0.15, type = 'bandpass', f0 = 1400, f1, q = 1.1 }) {
  const { ac, out } = rig;
  const src = ac.createBufferSource();
  src.buffer = rig.noise;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(Math.max(40, f0), t);
  if (f1 && f1 > 0) filter.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(Math.max(0.001, vol), t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  src.start(t);
  src.stop(t + dur + 0.04);
}

export const SOUND_RECIPES = {
  startup: (rig, t) => {
    tone(rig, t, { wave: 'sine', f0: 110, f1: 220, dur: 0.24, vol: 0.26 });
    [440, 554.37, 659.25, 880].forEach((freq, i) =>
      tone(rig, t + 0.08 + i * 0.065, { wave: 'triangle', f0: freq, dur: 0.12, vol: 0.2 })
    );
  },
  shutdown: (rig, t) => {
    [880, 659.25, 440, 220].forEach((freq, i) =>
      tone(rig, t + i * 0.06, { wave: 'sine', f0: freq, dur: 0.11, vol: 0.2 })
    );
    tone(rig, t + 0.18, { wave: 'sine', f0: 220, f1: 75, dur: 0.22, vol: 0.18 });
  },
  materialize: (rig, t) => {
    hiss(rig, t, { dur: 0.36, vol: 0.09, f0: 1500, f1: 5800, q: 1.5 });
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) =>
      tone(rig, t + 0.04 + i * 0.06, { wave: 'sine', f0: freq, dur: 0.09, vol: 0.16 })
    );
  },
  dematerialize: (rig, t) => {
    [1046.5, 783.99, 659.25, 523.25].forEach((freq, i) =>
      tone(rig, t + i * 0.055, { wave: 'sine', f0: freq, dur: 0.08, vol: 0.15 })
    );
    hiss(rig, t + 0.04, { dur: 0.38, vol: 0.07, f0: 5200, f1: 1200, q: 1.4 });
  },
  wake: (rig, t) => {
    tone(rig, t, { wave: 'p25', f0: 520, f1: 1040, dur: 0.11, vol: 0.24 });
    tone(rig, t + 0.09, { wave: 'sine', f0: 1318.5, dur: 0.11, vol: 0.2 });
  },
  mic_on: (rig, t) => {
    tone(rig, t, { wave: 'sine', f0: 660, dur: 0.055, vol: 0.18 });
    tone(rig, t + 0.055, { wave: 'sine', f0: 990, dur: 0.08, vol: 0.18 });
  },
  mic_off: (rig, t) => {
    tone(rig, t, { wave: 'sine', f0: 880, dur: 0.05, vol: 0.16 });
    tone(rig, t + 0.05, { wave: 'sine', f0: 520, dur: 0.08, vol: 0.16 });
  },
  listen_start: (rig, t) => {
    tone(rig, t, { wave: 'sine', f0: 587.33, dur: 0.06, vol: 0.18 });
    tone(rig, t + 0.06, { wave: 'sine', f0: 880, dur: 0.09, vol: 0.18 });
  },
  listen_stop: (rig, t) => {
    tone(rig, t, { wave: 'p12', f0: 990, dur: 0.04, vol: 0.14 });
    tone(rig, t + 0.045, { wave: 'p12', f0: 660, dur: 0.06, vol: 0.14 });
  },
  think_start: (rig, t) => {
    tone(rig, t, { wave: 'sine', f0: 360, f1: 420, dur: 0.16, vol: 0.11, attack: 0.03 });
    tone(rig, t + 0.17, { wave: 'sine', f0: 440, f1: 480, dur: 0.18, vol: 0.11, attack: 0.03 });
  },
  tool_start: (rig, t) => {
    tone(rig, t, { wave: 'p12', f0: 880, dur: 0.035, vol: 0.15 });
    tone(rig, t + 0.04, { wave: 'p12', f0: 1174.66, dur: 0.045, vol: 0.14 });
  },
  tool_done: (rig, t) => {
    tone(rig, t, { wave: 'p25', f0: 1174.66, dur: 0.05, vol: 0.16 });
    tone(rig, t + 0.055, { wave: 'p25', f0: 1567.98, dur: 0.09, vol: 0.16 });
  },
  success: (rig, t) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) =>
      tone(rig, t + i * 0.05, { wave: 'p25', f0: freq, dur: 0.08, vol: 0.18 })
    );
  },
  error: (rig, t) => {
    tone(rig, t, { wave: 'p25', f0: 349.23, dur: 0.09, vol: 0.22 });
    tone(rig, t + 0.1, { wave: 'p25', f0: 261.63, dur: 0.16, vol: 0.22 });
  },
  notification: (rig, t) => {
    tone(rig, t, { wave: 'sine', f0: 1318.5, dur: 0.14, vol: 0.22 });
    tone(rig, t + 0.16, { wave: 'sine', f0: 1567.98, dur: 0.18, vol: 0.2 });
  },
  crt_open: (rig, t) => {
    hiss(rig, t, { dur: 0.018, vol: 0.14, type: 'lowpass', f0: 2400 });
    tone(rig, t + 0.01, { wave: 'sine', f0: 140, f1: 860, dur: 0.18, vol: 0.16 });
    tone(rig, t + 0.03, { wave: 'p12', f0: 2000, dur: 0.05, vol: 0.07 });
  },
  crt_close: (rig, t) => {
    tone(rig, t, { wave: 'sine', f0: 860, f1: 95, dur: 0.18, vol: 0.16 });
    tone(rig, t + 0.16, { wave: 'sine', f0: 1400, dur: 0.035, vol: 0.08 });
  },
  ui_click: (rig, t) => {
    tone(rig, t, { wave: 'triangle', f0: 1350, dur: 0.028, vol: 0.14 });
  },
  connected: (rig, t) => {
    tone(rig, t, { wave: 'sine', f0: 523.25, dur: 0.06, vol: 0.16 });
    tone(rig, t + 0.065, { wave: 'sine', f0: 783.99, dur: 0.11, vol: 0.18 });
  },
  disconnected: (rig, t) => {
    tone(rig, t, { wave: 'sine', f0: 659.25, dur: 0.07, vol: 0.16 });
    tone(rig, t + 0.08, { wave: 'sine', f0: 329.63, dur: 0.13, vol: 0.16 });
  },
  emergency_stop: (rig, t) => {
    tone(rig, t, { wave: 'p25', f0: 440, f1: 110, dur: 0.16, vol: 0.28, steps: 4 });
    hiss(rig, t, { dur: 0.1, vol: 0.12, type: 'lowpass', f0: 1200 });
  }
};

export function normalizeSoundSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const rawCats = input.categories && typeof input.categories === 'object' ? input.categories : {};
  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_SOUND_SETTINGS.enabled,
    muted: typeof input.muted === 'boolean' ? input.muted : DEFAULT_SOUND_SETTINGS.muted,
    quietMode: typeof input.quietMode === 'boolean' ? input.quietMode : DEFAULT_SOUND_SETTINGS.quietMode,
    volume: typeof input.volume === 'number' && Number.isFinite(input.volume)
      ? Math.max(0, Math.min(1, input.volume))
      : DEFAULT_SOUND_SETTINGS.volume,
    categories: {
      startup: typeof rawCats.startup === 'boolean' ? rawCats.startup : true,
      shutdown: typeof rawCats.shutdown === 'boolean' ? rawCats.shutdown : true,
      materialization: typeof rawCats.materialization === 'boolean' ? rawCats.materialization : true,
      listening: typeof rawCats.listening === 'boolean' ? rawCats.listening : true,
      tools: typeof rawCats.tools === 'boolean' ? rawCats.tools : true,
      notifications: typeof rawCats.notifications === 'boolean' ? rawCats.notifications : true,
      interface: typeof rawCats.interface === 'boolean' ? rawCats.interface : true,
      errors: typeof rawCats.errors === 'boolean' ? rawCats.errors : true
    }
  };
}

export function shouldPlaySound(name, settings, lastPlayedMap, nowMs = Date.now(), force = false) {
  if (!SOUND_RECIPES[name]) return false;
  if (settings.muted || (!force && !settings.enabled)) return false;
  if (settings.volume <= 0) return false;
  const category = SOUND_CATEGORIES[name];
  if (!force && category && settings.categories[category] === false) return false;
  if (!force && settings.quietMode && (name === 'ui_click' || name === 'think_start')) return false;
  const cooldown = COOLDOWNS_MS[name] ?? 90;
  const last = lastPlayedMap.get(name) ?? -Infinity;
  if (nowMs - last < cooldown) return false;
  return true;
}

export function createSoundEngine(initialSettings) {
  let settings = normalizeSoundSettings(initialSettings);
  let rig = null;
  const lastPlayed = new Map();

  function effectiveGain() {
    const base = settings.volume * 0.45;
    return settings.quietMode ? base * 0.45 : base;
  }

  function ensureRig() {
    if (typeof AudioContext === 'undefined') return null;
    if (!rig) {
      const ac = new AudioContext();
      rig = createRig(ac, ac.destination, effectiveGain());
    }
    if (rig.ac.state === 'suspended') {
      void rig.ac.resume().catch(() => {});
    }
    rig.out.gain.setTargetAtTime(effectiveGain(), rig.ac.currentTime, 0.015);
    return rig;
  }

  return {
    names: Object.keys(SOUND_RECIPES),
    getSettings: () => settings,
    configure(next) {
      settings = normalizeSoundSettings({ ...settings, ...(next || {}), categories: { ...settings.categories, ...(next?.categories || {}) } });
      if (rig) {
        rig.out.gain.setTargetAtTime(effectiveGain(), rig.ac.currentTime, 0.015);
      }
      return settings;
    },
    unlock() {
      ensureRig();
    },
    play(name, { force = false } = {}) {
      const nowMs = Date.now();
      if (!shouldPlaySound(name, settings, lastPlayed, nowMs, force)) return false;
      const activeRig = ensureRig();
      if (!activeRig) return false;
      lastPlayed.set(name, nowMs);
      SOUND_RECIPES[name](activeRig, activeRig.ac.currentTime + 0.005);
      return true;
    },
    dispose() {
      if (rig?.ac && rig.ac.state !== 'closed') {
        void rig.ac.close().catch(() => {});
      }
      rig = null;
    }
  };
}
