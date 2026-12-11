const w = window.voiceWorker;

let config = {
  model: 'gemini-3.1-flash-live-preview',
  voice: 'Charon',
  microphone: '',
  speaker: '',
  echoCancellation: true,
  noiseSuppression: true,
  micPaused: false,
  speechMuted: false,
  dsp: { preset: 'native', bassDb: 0, metallic: 0, saturation: 0, wetMix: 0, speechVolume: 0.9 }
};

let capture = null;
let held = false;
let playback = null;
let bandTimer = null;
let greetingActive = false;
const freqBins = new Uint8Array(128);
const timeBins = new Uint8Array(256);

function resampleToPcm16(input, inputRate) {
  const count = Math.floor((input.length * 16000) / inputRate);
  const output = new Int16Array(count);
  for (let i = 0; i < count; i++) {
    const src = (i * inputRate) / 16000;
    const left = Math.floor(src);
    const blend = src - left;
    const val = input[left] * (1 - blend) + input[Math.min(left + 1, input.length - 1)] * blend;
    output[i] = Math.round(Math.max(-1, Math.min(1, val)) * 32767);
  }
  return output;
}

function encodePcm(pcm) {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function makeDriveCurve(amount) {
  const n = 256;
  const curve = new Float32Array(n);
  const k = amount * 24;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = k === 0 ? x : ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

function ensurePlayback(sampleRate) {
  if (playback) return playback;
  const context = new AudioContext({ sampleRate });
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.68;
  const masterGain = context.createGain();
  masterGain.gain.value = config.speechMuted ? 0 : (config.dsp?.speechVolume ?? 0.9);
  analyser.connect(masterGain);
  masterGain.connect(context.destination);
  playback = { context, analyser, masterGain, nextAt: 0 };
  return playback;
}

function stopBandMeter() {
  if (bandTimer) { clearInterval(bandTimer); bandTimer = null; }
  greetingActive = false;
  w.sendAudioBands({ rms: 0, peak: 0, low: 0, mid: 0, high: 0 });
}

function startBandMeter() {
  if (bandTimer) return;
  bandTimer = setInterval(() => {
    if (!playback || playback.context.currentTime > playback.nextAt + 0.06) {
      stopBandMeter();
      return;
    }
    playback.analyser.getByteFrequencyData(freqBins);
    playback.analyser.getByteTimeDomainData(timeBins);
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < timeBins.length; i++) {
      const v = (timeBins[i] - 128) / 128;
      sumSq += v * v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    const rms = Math.min(1, Math.sqrt(sumSq / timeBins.length) * 3.5);
    const avg = (from, to) => {
      let s = 0;
      for (let i = from; i <= to; i++) s += freqBins[i];
      return Math.min(1, s / ((to - from + 1) * 200));
    };
    w.sendAudioBands({
      rms,
      peak: Math.min(1, peak * 1.4),
      low: avg(0, 6),
      mid: avg(7, 28),
      high: avg(29, 64)
    });
  }, 28);
}

function playPcm(base64, sampleRate) {
  const binary = atob(base64);
  const count = Math.floor(binary.length / 2);
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let sample = binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8);
    if (sample > 32767) sample -= 65536;
    samples[i] = sample / 32768;
  }

  const queue = ensurePlayback(sampleRate);
  if (config.speaker && queue.context.setSinkId) {
    void queue.context.setSinkId(config.speaker).catch(() => {});
  }
  const dsp = config.dsp || { preset: 'native', bassDb: 0, metallic: 0, saturation: 0, wetMix: 0, speechVolume: 0.9 };
  queue.masterGain.gain.value = config.speechMuted ? 0 : (dsp.speechVolume ?? 0.9);

  const buffer = queue.context.createBuffer(1, count, sampleRate);
  buffer.copyToChannel(samples, 0);
  const source = queue.context.createBufferSource();
  source.buffer = buffer;

  const limiter = queue.context.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.ratio.value = 12;

  if (dsp.wetMix > 0.01 && dsp.preset !== 'native') {
    const dryGain = queue.context.createGain();
    dryGain.gain.value = 1 - dsp.wetMix;
    const wetGain = queue.context.createGain();
    wetGain.gain.value = dsp.wetMix;

    const bass = queue.context.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 160;
    bass.gain.value = dsp.bassDb || 0;

    const metallic = queue.context.createBiquadFilter();
    metallic.type = 'bandpass';
    metallic.frequency.value = 1850;
    metallic.Q.value = 1.5 + (dsp.metallic || 0) * 6;

    const shaper = queue.context.createWaveShaper();
    shaper.curve = makeDriveCurve(dsp.saturation || 0);

    source.connect(dryGain);
    dryGain.connect(limiter);
    source.connect(bass);
    bass.connect(shaper);
    shaper.connect(metallic);
    metallic.connect(wetGain);
    wetGain.connect(limiter);
  } else {
    source.connect(limiter);
  }

  limiter.connect(queue.analyser);

  const startAt = Math.max(queue.context.currentTime, queue.nextAt);
  source.start(startAt);
  queue.nextAt = startAt + buffer.duration;
  startBandMeter();
}

async function startCapture() {
  if (config.micPaused) {
    w.reportState({ error: 'Microphone is paused in system tray.' });
    return;
  }
  if (!config.model) {
    w.reportState({ error: 'Select a Gemini Live model in Settings > Model or General first.' });
    return;
  }
  held = true;
  w.reportState({ error: '', active: true });
  let pendingStream;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(config.microphone ? { deviceId: { exact: config.microphone } } : {}),
        echoCancellation: config.echoCancellation !== false,
        noiseSuppression: config.noiseSuppression !== false
      }
    });
    pendingStream = stream;
    if (!held) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    await w.startVoice({
      model: config.model,
      voice: config.voice || undefined
    });
    if (!held) {
      stream.getTracks().forEach(t => t.stop());
      await w.endVoiceSpeech();
      return;
    }
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const processor = context.createScriptProcessor(2048, 1, 1);
    const silence = context.createGain();
    silence.gain.value = 0;
    source.connect(processor);
    processor.connect(silence);
    silence.connect(context.destination);
    processor.onaudioprocess = event => {
      if (greetingActive) return; // Prevent transcribing ULTRON's own wake-up greeting
      const samples = event.inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
      const rms = Math.sqrt(sum / samples.length);
      const level = Math.min(1, rms * 7);
      w.sendAudioLevel('mic', level);
      w.reportState({ level });
      const pcm = resampleToPcm16(samples, context.sampleRate);
      void w.sendVoiceAudio({ pcm: encodePcm(pcm), sampleRate: 16000 }).catch(err => w.reportState({ error: String(err) }));
    };
    capture = { stream, context, processor };
    pendingStream = undefined;
  } catch (err) {
    pendingStream?.getTracks().forEach(t => t.stop());
    w.reportState({ error: String(err), active: false });
    stopCapture();
  }
}

function stopCapture() {
  held = false;
  if (!capture) return;
  capture.processor.disconnect();
  capture.stream.getTracks().forEach(t => t.stop());
  void capture.context.close();
  capture = null;
  w.sendAudioLevel('mic', 0);
  w.reportState({ level: 0, active: false });
  void w.endVoiceSpeech();
}

void w.getVoiceConfig().then(cfg => {
  if (cfg && typeof cfg === 'object') config = { ...config, ...cfg };
}).catch(() => {});

w.onConfigUpdate(next => {
  config = { ...config, ...next };
});

w.onVoiceEvent(event => {
  if (event.type === 'interrupted') {
    stopBandMeter();
    void playback?.context.close();
    playback = null;
  }
  if (event.type === 'greeting-audio') {
    greetingActive = true;
    playPcm(event.pcm, event.sampleRate);
  }
  if (event.type === 'audio') {
    playPcm(event.pcm, event.sampleRate);
  }
});

w.onVoiceToggle(() => {
  if (capture) stopCapture();
  else void startCapture();
});

w.onMicPaused(paused => {
  config.micPaused = paused;
  if (paused && capture) stopCapture();
});

w.onSpeechMuted(muted => {
  config.speechMuted = muted;
});
