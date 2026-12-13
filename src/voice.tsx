import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SOUND_SETTINGS } from '../sfx.js';

type VoiceEvent =
  | { type: 'state'; value: string }
  | { type: 'audio'; pcm: string; sampleRate: number }
  | { type: 'transcript'; text: string; speaker: string }
  | { type: 'interrupted' }
  | { type: 'error'; message: string };

type GeminiVoiceInfo = { id: string; characteristic: string; tone: string };
type RvcConfig = { enabled: boolean; modelId: string; pitch: number; device: 'auto' | 'cuda:0' | 'cpu'; strength: number; python: string };
type RvcModel = { id: string; name: string; hasIndex: boolean };

export type AudioPresetId = 'native' | 'cinematic' | 'dark' | 'synthetic' | 'clean' | 'custom';
export type AudioProcessingConfig = {
  preset: AudioPresetId;
  bassDb: number;
  metallic: number;
  saturation: number;
  wetMix: number;
  speechVolume: number;
};

export const AUDIO_PRESETS: Record<AudioPresetId, Omit<AudioProcessingConfig, 'preset' | 'speechVolume'>> = {
  native: { bassDb: 0, metallic: 0, saturation: 0, wetMix: 0 },
  cinematic: { bassDb: 4, metallic: 0.32, saturation: 0.22, wetMix: 0.45 },
  dark: { bassDb: 7, metallic: 0.25, saturation: 0.35, wetMix: 0.55 },
  synthetic: { bassDb: 2, metallic: 0.65, saturation: 0.4, wetMix: 0.65 },
  clean: { bassDb: 2, metallic: 0.12, saturation: 0.08, wetMix: 0.25 },
  custom: { bassDb: 3, metallic: 0.3, saturation: 0.2, wetMix: 0.4 }
};

export type VoiceBridge = {
  startVoice(input: { model: string; voice?: string; systemInstruction?: string }): Promise<void>;
  sendVoiceAudio(input: { pcm: string; sampleRate: 16000 }): Promise<void>;
  endVoiceSpeech(): Promise<void>;
  interruptVoice(): Promise<void>;
  stopVoice(): Promise<void>;
  toggleVoice?(): Promise<void>;
  getVoiceConfig?(): Promise<Record<string, unknown>>;
  setVoiceConfig?(patch: unknown): Promise<Record<string, unknown>>;
  onVoiceWorkerState?(callback: (payload: { level?: number; error?: string; active?: boolean }) => void): () => void;
  listVoices(): Promise<{ defaultVoice: string; voices: GeminiVoiceInfo[] }>;
  previewVoice(model: string, voice: string): Promise<{ pcm: string; sampleRate: number }>;
  onVoiceEvent(callback: (event: VoiceEvent) => void): () => void;
  onVoiceToggle?(callback: () => void): () => void;
  onMicPaused?(callback: (paused: boolean) => void): () => void;
  onSpeechMuted?(callback: (muted: boolean) => void): () => void;
  sendAudioLevel?(kind: 'mic' | 'voice', level: number): void;
  getSoundSettings?(): Promise<Record<string, unknown>>;
  setSoundSettings?(next: unknown): Promise<Record<string, unknown>>;
  playSound?(name: string): Promise<void>;
  rvcSettings(): Promise<RvcConfig>;
  rvcModels(): Promise<RvcModel[]>;
  configureRvc(value: RvcConfig): Promise<RvcConfig>;
  importRvcModel(): Promise<RvcModel | null>;
};

const defaultRvc: RvcConfig = { enabled: false, modelId: '', pitch: 0, device: 'auto', strength: 0.5, python: '' };

export function resampleToPcm16(input: Float32Array, inputRate: number): Int16Array {
  const count = Math.floor(input.length * 16000 / inputRate);
  const output = new Int16Array(count);
  for (let index = 0; index < count; index++) {
    const source = index * inputRate / 16000;
    const left = Math.floor(source);
    const blend = source - left;
    const value = input[left] * (1 - blend) + input[Math.min(left + 1, input.length - 1)] * blend;
    output[index] = Math.round(Math.max(-1, Math.min(1, value)) * 32767);
  }
  return output;
}

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = amount * 24;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = k === 0 ? x : ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

export function VoicePanel({
  bridge,
  model,
  speaking = false,
  selectedVoice,
  onSelectVoice,
  voiceMode = 'live',
  onVoiceModeChange
}: {
  bridge: VoiceBridge;
  model: string;
  speaking?: boolean;
  selectedVoice?: string;
  onSelectVoice?: (voice: string) => void;
  voiceMode?: 'live' | 'classic';
  onVoiceModeChange?: (mode: 'live' | 'classic') => void;
}) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [microphone, setMicrophone] = useState('');
  const [speaker, setSpeaker] = useState('');
  const [voices, setVoices] = useState<GeminiVoiceInfo[]>([]);
  const [voice, setVoice] = useState(selectedVoice || 'Charon');
  const [voiceSearch, setVoiceSearch] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [status, setStatus] = useState('idle');
  const [transcript, setTranscript] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const [micPaused, setMicPaused] = useState(false);
  const [speechMuted, setSpeechMuted] = useState(false);
  const [echoCancellation, setEchoCancellation] = useState(true);
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [dsp, setDsp] = useState<AudioProcessingConfig>({ preset: 'native', ...AUDIO_PRESETS.native, speechVolume: 0.9 });
  const [soundCfg, setSoundCfg] = useState<typeof DEFAULT_SOUND_SETTINGS>(DEFAULT_SOUND_SETTINGS);

  const [rvc, setRvc] = useState<RvcConfig>(defaultRvc);
  const [models, setModels] = useState<RvcModel[]>([]);
  const [rvcStatus, setRvcStatus] = useState('');

  const [workerActive, setWorkerActive] = useState(false);
  const playback = useRef<{ context: AudioContext; nextAt: number } | null>(null);
  const speechMutedRef = useRef(false);
  const dspRef = useRef(dsp);
  dspRef.current = dsp;
  speechMutedRef.current = speechMuted;

  useEffect(() => {
    if (selectedVoice) setVoice(selectedVoice);
  }, [selectedVoice]);

  useEffect(() => {
    void bridge.setVoiceConfig?.({
      model,
      voice,
      microphone,
      speaker,
      echoCancellation,
      noiseSuppression,
      micPaused,
      speechMuted,
      dsp
    });
  }, [bridge, model, voice, microphone, speaker, echoCancellation, noiseSuppression, micPaused, speechMuted, dsp]);

  const play = useCallback((base64: string, sampleRate: number) => {
    const binary = atob(base64);
    const count = Math.floor(binary.length / 2);
    const samples = new Float32Array(count);
    let energy = 0;
    for (let index = 0; index < count; index++) {
      let sample = binary.charCodeAt(index * 2) | (binary.charCodeAt(index * 2 + 1) << 8);
      if (sample > 32767) sample -= 65536;
      const f = sample / 32768;
      samples[index] = f;
      energy += f * f;
    }
    const rms = Math.sqrt(energy / Math.max(1, count));
    bridge.sendAudioLevel?.('voice', Math.min(1, rms * 4.5));

    const queue = playback.current ?? { context: new AudioContext({ sampleRate }), nextAt: 0 };
    playback.current = queue;
    const outputContext = queue.context as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    if (speaker && outputContext.setSinkId) {
      void outputContext.setSinkId(speaker).catch(err => setError(String(err)));
    }
    const buffer = queue.context.createBuffer(1, count, sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = queue.context.createBufferSource();
    source.buffer = buffer;

    const cfg = dspRef.current;
    const masterGain = queue.context.createGain();
    masterGain.gain.value = speechMutedRef.current ? 0 : cfg.speechVolume;

    const limiter = queue.context.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.ratio.value = 12;

    if (cfg.wetMix > 0.01 && cfg.preset !== 'native') {
      const dryGain = queue.context.createGain();
      dryGain.gain.value = 1 - cfg.wetMix;
      const wetGain = queue.context.createGain();
      wetGain.gain.value = cfg.wetMix;

      const bass = queue.context.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 160;
      bass.gain.value = cfg.bassDb;

      const metallic = queue.context.createBiquadFilter();
      metallic.type = 'bandpass';
      metallic.frequency.value = 1850;
      metallic.Q.value = 1.5 + cfg.metallic * 6;

      const shaper = queue.context.createWaveShaper();
      shaper.curve = makeDriveCurve(cfg.saturation);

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

    limiter.connect(masterGain);
    masterGain.connect(queue.context.destination);

    const startAt = Math.max(queue.context.currentTime, queue.nextAt);
    source.start(startAt);
    queue.nextAt = startAt + buffer.duration;
  }, [bridge, speaker]);

  useEffect(() => {
    void bridge.listVoices().then(res => {
      setVoices(res.voices);
      if (!selectedVoice && res.defaultVoice) setVoice(res.defaultVoice);
    }).catch(() => {});
    void bridge.getVoiceConfig?.().then(cfg => {
      if (!cfg) return;
      if (typeof cfg.microphone === 'string') setMicrophone(cfg.microphone);
      if (typeof cfg.speaker === 'string') setSpeaker(cfg.speaker);
      if (typeof cfg.micPaused === 'boolean') setMicPaused(cfg.micPaused);
      if (typeof cfg.speechMuted === 'boolean') setSpeechMuted(cfg.speechMuted);
      if (cfg.dsp && typeof cfg.dsp === 'object') setDsp(prev => ({ ...prev, ...(cfg.dsp as AudioProcessingConfig) }));
    }).catch(() => {});
    void Promise.all([bridge.rvcSettings(), bridge.rvcModels()]).then(([config, available]) => { setRvc(config); setModels(available); }).catch(cause => setRvcStatus(String(cause)));
    void bridge.getSoundSettings?.().then(cfg => {
      if (cfg && typeof cfg === 'object') setSoundCfg(prev => ({ ...prev, ...(cfg as typeof DEFAULT_SOUND_SETTINGS) }));
    }).catch(() => {});

    const update = () => navigator.mediaDevices.enumerateDevices().then(setDevices).catch(() => {});
    update();
    navigator.mediaDevices.addEventListener('devicechange', update);
    const offEvent = bridge.onVoiceEvent(event => {
      if (event.type === 'state') setStatus(event.value);
      if (event.type === 'error') setError(event.message);
      if (event.type === 'transcript') setTranscript(current => `${current}\n${event.speaker}: ${event.text}`.trim());
    });
    const offWorker = bridge.onVoiceWorkerState?.(payload => {
      if (typeof payload.level === 'number') setLevel(payload.level);
      if (typeof payload.error === 'string') setError(payload.error);
      if (typeof payload.active === 'boolean') setWorkerActive(payload.active);
    });
    const offMic = bridge.onMicPaused?.(paused => setMicPaused(paused));
    const offMute = bridge.onSpeechMuted?.(muted => setSpeechMuted(muted));
    return () => {
      offEvent();
      offWorker?.();
      offMic?.();
      offMute?.();
      navigator.mediaDevices.removeEventListener('devicechange', update);
    };
  }, [bridge, selectedVoice]);

  const filteredVoices = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    if (!q) return voices;
    return voices.filter(v => v.id.toLowerCase().includes(q) || v.characteristic.toLowerCase().includes(q) || v.tone.toLowerCase().includes(q));
  }, [voices, voiceSearch]);

  const activeVoiceInfo = useMemo(() => voices.find(v => v.id.toLowerCase() === voice.toLowerCase()), [voices, voice]);

  async function runPreview() {
    if (!model) { setError('Select a Gemini Live model first.'); return; }
    setPreviewing(true);
    setError('');
    try {
      const audio = await bridge.previewVoice(model, voice);
      play(audio.pcm, audio.sampleRate);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPreviewing(false);
    }
  }

  async function saveRvc(next: RvcConfig) {
    try { setRvc(await bridge.configureRvc(next)); setRvcStatus('RVC settings saved locally.'); }
    catch (cause) { setRvcStatus(String(cause)); }
  }

  async function importModel() {
    try {
      const imported = await bridge.importRvcModel();
      if (!imported) return;
      setModels(await bridge.rvcModels());
      await saveRvc({ ...rvc, modelId: imported.id });
      setRvcStatus(`Imported ${imported.name}. Verify you have rights to use this voice.`);
    } catch (cause) { setRvcStatus(String(cause)); }
  }

  async function updateSound(patch: Partial<typeof DEFAULT_SOUND_SETTINGS>) {
    const next = { ...soundCfg, ...patch, categories: { ...soundCfg.categories, ...(patch.categories ?? {}) } };
    setSoundCfg(next);
    await bridge.setSoundSettings?.(next);
  }

  return (
    <div className="panel">
      <div className="sectionLabel">{speaking ? 'SPEAKING & NATIVE VOICES' : 'LISTENING & MICROPHONE'}</div>
      <p className="muted">
        {speaking
          ? 'Gemini Live native voices are the default. Select and preview any documented voice directly via Gemini Live.'
          : 'Microphone audio streams to Google Gemini only while active. Use Push-to-Talk or the companion orb.'}
      </p>

      {onVoiceModeChange && (
        <label>
          INTERACTION MODE
          <select value={voiceMode} onChange={event => onVoiceModeChange(event.target.value as 'live' | 'classic')}>
            <option value="live">LIVE MODE (GEMINI NATIVE BIDIRECTIONAL AUDIO)</option>
            <option value="classic">CLASSIC MODE (CLOUD TEXT + AUDIO)</option>
          </select>
        </label>
      )}

      {!speaking && (
        <>
          <label>MICROPHONE<select value={microphone} onChange={event => setMicrophone(event.target.value)}><option value="">SYSTEM DEFAULT</option>{devices.filter(device => device.kind === 'audioinput').map(device => <option key={device.deviceId} value={device.deviceId}>{device.label || 'Microphone'}</option>)}</select></label>
          <div className="inlineChecks">
            <label><input type="checkbox" checked={echoCancellation} onChange={event => setEchoCancellation(event.target.checked)} /> ECHO CANCELLATION</label>
            <label><input type="checkbox" checked={noiseSuppression} onChange={event => setNoiseSuppression(event.target.checked)} /> NOISE SUPPRESSION</label>
            <label><input type="checkbox" checked={micPaused} onChange={event => setMicPaused(event.target.checked)} /> MUTE MICROPHONE</label>
          </div>
        </>
      )}

      {speaking && (
        <>
          <label>SPEAKER<select value={speaker} onChange={event => setSpeaker(event.target.value)}><option value="">SYSTEM DEFAULT</option>{devices.filter(device => device.kind === 'audiooutput').map(device => <option key={device.deviceId} value={device.deviceId}>{device.label || 'Speaker'}</option>)}</select></label>
          <label>SEARCH NATIVE GEMINI VOICES ({voices.length})<input value={voiceSearch} onChange={event => setVoiceSearch(event.target.value)} placeholder="Search by name or tone (e.g. Charon, Algenib, Firm)" /></label>
          <label>
            ACTIVE VOICE
            <select value={voice} onChange={event => { setVoice(event.target.value); onSelectVoice?.(event.target.value); }}>
              {filteredVoices.map(item => (
                <option key={item.id} value={item.id}>{item.id} — {item.characteristic} ({item.tone})</option>
              ))}
            </select>
          </label>
          {activeVoiceInfo && <p className="muted">{activeVoiceInfo.id}: {activeVoiceInfo.characteristic} · {activeVoiceInfo.tone}</p>}
          <div className="actions">
            <button className="smallButton px" disabled={previewing} onClick={() => void runPreview()}>{previewing ? 'PREVIEWING...' : 'PREVIEW VOICE'}</button>
            <button className="smallButton px" onClick={() => setSpeechMuted(!speechMuted)}>{speechMuted ? 'UNMUTE SPEECH' : 'MUTE SPEECH'}</button>
          </div>

          <section className="rvcSection">
            <div className="sectionLabel">AUDIO PROCESSING PRESETS</div>
            <label>
              PRESET
              <select value={dsp.preset} onChange={event => {
                const preset = event.target.value as AudioPresetId;
                setDsp(prev => ({ ...prev, preset, ...AUDIO_PRESETS[preset] }));
              }}>
                <option value="native">NATIVE GEMINI</option>
                <option value="cinematic">ULTRON CINEMATIC</option>
                <option value="dark">ULTRON DARK</option>
                <option value="synthetic">ULTRON SYNTHETIC</option>
                <option value="clean">ULTRON CLEAN</option>
                <option value="custom">CUSTOM VOICE MODEL</option>
              </select>
            </label>
            <label>SPEECH VOLUME / {Math.round(dsp.speechVolume * 100)}%<input type="range" min="0" max="1" step="0.05" value={dsp.speechVolume} onChange={event => setDsp(prev => ({ ...prev, speechVolume: Number(event.target.value) }))} /></label>
            {dsp.preset !== 'native' && (
              <>
                <label>BASS / +{dsp.bassDb} dB<input type="range" min="0" max="10" step="1" value={dsp.bassDb} onChange={event => setDsp(prev => ({ ...prev, bassDb: Number(event.target.value) }))} /></label>
                <label>METALLIC RESONANCE / {Math.round(dsp.metallic * 100)}%<input type="range" min="0" max="1" step="0.05" value={dsp.metallic} onChange={event => setDsp(prev => ({ ...prev, metallic: Number(event.target.value) }))} /></label>
                <label>WET-DRY MIX / {Math.round(dsp.wetMix * 100)}%<input type="range" min="0" max="1" step="0.05" value={dsp.wetMix} onChange={event => setDsp(prev => ({ ...prev, wetMix: Number(event.target.value) }))} /></label>
              </>
            )}
          </section>
        </>
      )}

      <div className="sectionLabel">STATE / {status.toUpperCase()}</div>
      <div style={{ height: 10, width: `${Math.round(level * 100)}%`, background: 'var(--secondary-accent)', transition: 'width 60ms linear' }} />
      <div className="actions">
        <button className="primary px" onPointerDown={() => { if (!workerActive) void bridge.toggleVoice?.(); }} onPointerUp={() => { if (workerActive) void bridge.toggleVoice?.(); }} onPointerCancel={() => { if (workerActive) void bridge.toggleVoice?.(); }}>HOLD TO SPEAK</button>
        <button className="smallButton px" onClick={() => void bridge.toggleVoice?.()}>{workerActive ? 'STOP MIC' : 'TOGGLE LIVE'}</button>
        <button className="smallButton px" onClick={() => bridge.interruptVoice()}>INTERRUPT</button>
        <button className="smallButton px" onClick={() => { if (workerActive) void bridge.toggleVoice?.(); void bridge.stopVoice(); }}>END SESSION</button>
      </div>
      {error && <p className="muted" style={{ color: '#FFB4A8' }}>{error}</p>}
      {transcript && <pre>{transcript}</pre>}

      {speaking && (
        <>
          <section className="rvcSection">
            <div className="sectionLabel">SOUND EFFECTS ENGINE</div>
            <label><input type="checkbox" checked={soundCfg.enabled} onChange={event => void updateSound({ enabled: event.target.checked })} /> ENABLE SOUND EFFECTS</label>
            <label><input type="checkbox" checked={soundCfg.quietMode} onChange={event => void updateSound({ quietMode: event.target.checked })} /> QUIET MODE</label>
            <label>SFX VOLUME / {Math.round(soundCfg.volume * 100)}%<input type="range" min="0" max="1" step="0.05" value={soundCfg.volume} onChange={event => void updateSound({ volume: Number(event.target.value) })} /></label>
            <div className="inlineChecks">
              {(['startup', 'shutdown', 'materialization', 'listening', 'tools', 'notifications', 'interface', 'errors'] as const).map(cat => (
                <label key={cat}><input type="checkbox" checked={soundCfg.categories[cat]} onChange={event => void updateSound({ categories: { ...soundCfg.categories, [cat]: event.target.checked } })} /> {cat.toUpperCase()}</label>
              ))}
            </div>
            <div className="actions">
              <button className="smallButton px" onClick={() => void bridge.playSound?.('materialize')}>PREVIEW POWER-ON</button>
              <button className="smallButton px" onClick={() => void bridge.setSoundSettings?.(DEFAULT_SOUND_SETTINGS).then(() => setSoundCfg(DEFAULT_SOUND_SETTINGS))}>RESET SFX DEFAULTS</button>
            </div>
          </section>

          <section className="rvcSection">
            <div className="sectionLabel">LOCAL RVC CONVERSION (OPTIONAL)</div>
            <p className="muted">Gemini remains the AI engine. RVC converts its output locally. Conversion failure falls back to Gemini audio.</p>
            <label><input type="checkbox" checked={rvc.enabled} onChange={event => void saveRvc({ ...rvc, enabled: event.target.checked })} /> ENABLE RVC</label>
            <label>VOICE MODEL<select value={rvc.modelId} onChange={event => void saveRvc({ ...rvc, modelId: event.target.value })}><option value="">NATIVE GEMINI</option>{models.map(item => <option key={item.id} value={item.id}>{item.name}{item.hasIndex ? ' + INDEX' : ''}</option>)}</select></label>
            <button className="smallButton px" onClick={() => void importModel()}>IMPORT .PTH / .INDEX</button>
            <label>PITCH / {rvc.pitch > 0 ? '+' : ''}{rvc.pitch} SEMITONES<input type="range" min="-12" max="12" value={rvc.pitch} onChange={event => setRvc({ ...rvc, pitch: Number(event.target.value) })} onPointerUp={() => void saveRvc(rvc)} /></label>
            <label>CONVERSION STRENGTH / {Math.round(rvc.strength * 100)}%<input type="range" min="0" max="1" step="0.05" value={rvc.strength} onChange={event => setRvc({ ...rvc, strength: Number(event.target.value) })} onPointerUp={() => void saveRvc(rvc)} /></label>
            <label>PROCESSOR<select value={rvc.device} onChange={event => void saveRvc({ ...rvc, device: event.target.value as RvcConfig['device'] })}><option value="auto">AUTO / CUDA THEN CPU</option><option value="cuda:0">NVIDIA CUDA / GPU 0</option><option value="cpu">CPU</option></select></label>
            <label>PYTHON RUNTIME<input value={rvc.python} onChange={event => setRvc({ ...rvc, python: event.target.value })} onBlur={() => void saveRvc(rvc)} placeholder="python or path to Python 3.10" /></label>
            {rvcStatus && <p className="muted">{rvcStatus}</p>}
          </section>
        </>
      )}
    </div>
  );
}
