import React, { useCallback, useEffect, useState } from 'react';

type ScreenSource = { id: string; name: string; kind: string; thumbnailDataUrl?: string };
type LiveVisionStatus = {
  active: boolean; paused: boolean; mode: string; quality: 'performance' | 'balanced' | 'high_detail';
  sourceId: string; sourceLabel: string; framesSent: number; framesSuppressed: number; framesDropped: number;
  actualFps: number; avgLatencyMs: number; lastFrameAt: string | null; freshnessMs: number | null;
  observationObjective: string | null;
};
type WritingStatus = {
  active: boolean; paused: boolean; state: string; mode: string; targetApp: string;
  targetWindow: string; wordsInserted: number; charsInserted: number; targetWords: number | null; lastError: string | null;
};

export type CommandCenterBridge = {
  screenSourcesList(): Promise<ScreenSource[]>;
  screenLivePreview(): Promise<{ status: LiveVisionStatus; preview: string | null; observations: Array<{ id: string; objective: string; status: string; startedAt: string }> }>;
  startScreenSharing(opts?: unknown): Promise<LiveVisionStatus>;
  configureScreenSharing(opts: unknown): Promise<LiveVisionStatus>;
  pauseScreenSharing(): Promise<LiveVisionStatus>;
  resumeScreenSharing(): Promise<LiveVisionStatus>;
  stopScreenSharing(): Promise<LiveVisionStatus>;
  startObservation(objective: string, timeoutMs?: number): Promise<LiveVisionStatus>;
  stopObservation(): Promise<LiveVisionStatus>;
  writingStatus(): Promise<WritingStatus>;
  writingPause(): Promise<WritingStatus>;
  writingResume(): Promise<WritingStatus>;
  writingStop(): Promise<WritingStatus>;
  writingSetMode(mode: string): Promise<WritingStatus>;
  writingStart(payload: unknown): Promise<unknown>;
  osExecute(tool: string, args?: unknown): Promise<unknown>;
  runtimeDiagnostics(): Promise<{
    companionRender: { initialized: boolean; selectedAppearance: string; canvasWidth: number; canvasHeight: number; fps: number; faceLoaded: boolean; lastError: string | null };
    liveVision: LiveVisionStatus & { liveState?: string; startupLatencyMs?: number | null };
    directWriting: WritingStatus;
    foregroundApp: string;
    lastToolResult: { name: string; status: string; at: string; detail: string } | null;
  }>;
};

export function CommandCenterPanel({ bridge, onStatus }: { bridge: CommandCenterBridge; onStatus: (msg: string) => void }) {
  const [vision, setVision] = useState<LiveVisionStatus | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [sources, setSources] = useState<ScreenSource[]>([]);
  const [selectedSource, setSelectedSource] = useState('active_display');
  const [quality, setQuality] = useState<'performance' | 'balanced' | 'high_detail'>('balanced');
  const [objective, setObjective] = useState('');
  const [observations, setObservations] = useState<Array<{ id: string; objective: string; status: string; startedAt: string }>>([]);

  const [writing, setWriting] = useState<WritingStatus | null>(null);
  const [writeApp, setWriteApp] = useState('Notepad');
  const [writePrompt, setWritePrompt] = useState('');
  const [writeMode, setWriteMode] = useState<'live_streaming' | 'natural_typing' | 'fast_writing' | 'complete_paste'>('live_streaming');

  const [volume, setVolume] = useState<number>(50);
  const [muted, setMuted] = useState(false);
  const [brightness, setBrightness] = useState<number | null>(null);
  const [brightnessMsg, setBrightnessMsg] = useState('');
  const [battery, setBattery] = useState<Record<string, unknown> | null>(null);
  const [network, setNetwork] = useState<Record<string, unknown> | null>(null);
  const [sysInfo, setSysInfo] = useState<Record<string, unknown> | null>(null);
  const [diag, setDiag] = useState<Awaited<ReturnType<CommandCenterBridge['runtimeDiagnostics']>> | null>(null);

  const refreshLive = useCallback(async () => {
    try {
      const [v, w, d] = await Promise.all([bridge.screenLivePreview(), bridge.writingStatus(), bridge.runtimeDiagnostics()]);
      setVision(v.status);
      setPreview(v.preview);
      setObservations(v.observations);
      setWriting(w);
      setDiag(d);
    } catch { /* ignore */ }
  }, [bridge]);

  const refreshOs = useCallback(async () => {
    try {
      const vol = await bridge.osExecute('os_get_volume') as { volume?: number; muted?: boolean };
      if (typeof vol.volume === 'number') setVolume(vol.volume);
      if (typeof vol.muted === 'boolean') setMuted(vol.muted);
    } catch { /* ignore */ }
    try {
      const br = await bridge.osExecute('os_get_brightness') as { supported?: boolean; brightness?: number; reason?: string };
      if (br.supported && typeof br.brightness === 'number') {
        setBrightness(br.brightness);
        setBrightnessMsg('');
      } else {
        setBrightness(null);
        setBrightnessMsg(br.reason || 'Hardware brightness unavailable');
      }
    } catch { /* ignore */ }
    try {
      const [bat, net, sys] = await Promise.all([
        bridge.osExecute('os_get_power_battery') as Promise<Record<string, unknown>>,
        bridge.osExecute('os_get_network_status') as Promise<Record<string, unknown>>,
        bridge.osExecute('os_get_system_info') as Promise<Record<string, unknown>>
      ]);
      setBattery(bat);
      setNetwork(net);
      setSysInfo(sys);
    } catch { /* ignore */ }
  }, [bridge]);

  useEffect(() => {
    void refreshLive();
    void refreshOs();
    void bridge.screenSourcesList().then(setSources).catch(() => {});
    const timer = setInterval(() => { void refreshLive(); }, 2500);
    return () => clearInterval(timer);
  }, [bridge, refreshLive, refreshOs]);

  return (
    <div className="panel">
      <div className="sectionLabel">LIVE VISION & ACTIVE OBSERVATION</div>
      <div className="settingRow">
        <span>CAPTURE SOURCE</span>
        <select value={selectedSource} onChange={e => { setSelectedSource(e.target.value); void bridge.configureScreenSharing({ sourceId: e.target.value, sourceLabel: sources.find(s => s.id === e.target.value)?.name || e.target.value }).then(setVision); }}>
          {sources.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div className="settingRow">
        <span>QUALITY PRESET</span>
        <select value={quality} onChange={e => { const q = e.target.value as 'performance' | 'balanced' | 'high_detail'; setQuality(q); void bridge.configureScreenSharing({ quality: q }).then(setVision); }}>
          <option value="performance">PERFORMANCE (960x540)</option>
          <option value="balanced">BALANCED (1280x720)</option>
          <option value="high_detail">HIGH DETAIL (1920x1080)</option>
        </select>
      </div>
      <div className="actions">
        <button className="primary px" onClick={() => void bridge.startScreenSharing({ quality, sourceId: selectedSource }).then(v => { setVision(v); onStatus('LIVE VISION ACTIVE'); }).catch(e => onStatus(String(e)))}>START LIVE VISION</button>
        <button className="smallButton px" onClick={() => void (vision?.paused ? bridge.resumeScreenSharing() : bridge.pauseScreenSharing()).then(setVision)}>{vision?.paused ? 'RESUME' : 'PAUSE'}</button>
        <button className="smallButton px" onClick={() => void bridge.stopScreenSharing().then(setVision)}>STOP</button>
      </div>
      {vision && (
        <p className="muted" style={{ marginTop: 6 }}>
          STATUS: {vision.active ? (vision.paused ? 'PAUSED' : 'LIVE VISION ACTIVE') : 'IDLE'} · MODE: {vision.mode.toUpperCase()} · SENT: {vision.framesSent} · SUPPRESSED: {vision.framesSuppressed} · DROPPED: {vision.framesDropped} · FPS: {vision.actualFps} · LATENCY: {vision.avgLatencyMs}ms
        </p>
      )}
      {preview && <img src={preview} alt="Live Vision local preview" style={{ width: '100%', maxWidth: 320, border: '1px solid var(--line-hi)', marginTop: 6 }} />}
      <div className="command px" style={{ marginTop: 8 }}>
        <input value={objective} onChange={e => setObjective(e.target.value)} placeholder="Active observation objective (e.g. Watch build finish)..." />
        <button onClick={() => void bridge.startObservation(objective).then(v => { setVision(v); setObjective(''); }).catch(e => onStatus(String(e)))}>OBSERVE</button>
      </div>
      {observations.length > 0 && <p className="muted">Recent observations: {observations.slice(-3).map(o => `${o.objective} (${o.status})`).join(' · ')}</p>}

      <div className="sectionLabel" style={{ marginTop: 14 }}>DIRECT STREAMING WRITING</div>
      <div className="formGrid">
        <label>TARGET APP<input value={writeApp} onChange={e => setWriteApp(e.target.value)} /></label>
        <label>WRITING MODE
          <select value={writeMode} onChange={e => { const m = e.target.value as typeof writeMode; setWriteMode(m); void bridge.writingSetMode(m).then(setWriting); }}>
            <option value="live_streaming">LIVE STREAMING (DEFAULT)</option>
            <option value="natural_typing">NATURAL TYPING</option>
            <option value="fast_writing">FAST WRITING</option>
            <option value="complete_paste">COMPLETE PASTE</option>
          </select>
        </label>
      </div>
      <div className="command px">
        <input value={writePrompt} onChange={e => setWritePrompt(e.target.value)} placeholder="Write prompt directly into target app..." />
        <button onClick={() => void bridge.writingStart({ targetApp: writeApp, prompt: writePrompt, mode: writeMode }).catch(e => onStatus(String(e)))}>WRITE ↗</button>
      </div>
      <div className="actions" style={{ marginTop: 6 }}>
        <button className="smallButton px" onClick={() => void (writing?.paused ? bridge.writingResume() : bridge.writingPause()).then(setWriting)}>{writing?.paused ? 'RESUME WRITING' : 'PAUSE WRITING'}</button>
        <button className="smallButton px" onClick={() => void bridge.writingStop().then(setWriting)}>STOP WRITING</button>
      </div>
      {writing && <p className="muted">STATE: {writing.state.toUpperCase()} · TARGET: {writing.targetWindow || writeApp} · WORDS: {writing.wordsInserted}{writing.targetWords ? ` / ${writing.targetWords}` : ''}</p>}

      <div className="sectionLabel" style={{ marginTop: 14 }}>NATIVE WINDOWS OS CONTROLS</div>
      <div className="settingRow">
        <span>MASTER VOLUME / {volume}% {muted ? '(MUTED)' : ''}</span>
        <input type="range" min="0" max="100" value={volume} onChange={e => { const v = Number(e.target.value); setVolume(v); void bridge.osExecute('os_set_volume', { level: v }).then(r => { const res = r as { volume?: number }; if (typeof res.volume === 'number') setVolume(res.volume); }).catch(err => onStatus(String(err))); }} />
      </div>
      <div className="settingRow">
        <span>DISPLAY BRIGHTNESS / {brightness !== null ? `${brightness}%` : brightnessMsg || 'UNAVAILABLE'}</span>
        {brightness !== null && (
          <input type="range" min="0" max="100" value={brightness} onChange={e => { const b = Number(e.target.value); setBrightness(b); void bridge.osExecute('os_set_brightness', { level: b }).catch(err => onStatus(String(err))); }} />
        )}
      </div>
      <div className="actions">
        <button className="smallButton px" onClick={() => void bridge.osExecute('os_set_mute', { muted: !muted }).then(r => setMuted(Boolean((r as { muted?: boolean }).muted)))}>{muted ? 'UNMUTE' : 'MUTE'}</button>
        <button className="smallButton px" onClick={() => void bridge.osExecute('os_media_control', { action: 'previous' })}>PREV TRACK</button>
        <button className="smallButton px" onClick={() => void bridge.osExecute('os_media_control', { action: 'play_pause' })}>PLAY / PAUSE</button>
        <button className="smallButton px" onClick={() => void bridge.osExecute('os_media_control', { action: 'next' })}>NEXT TRACK</button>
        <button className="smallButton px" onClick={() => void bridge.osExecute('os_window_manage', { action: 'minimize_all' })}>MINIMIZE ALL</button>
        <button className="smallButton px" onClick={() => void bridge.osExecute('os_open_settings_page', { page: 'bluetooth' })}>BLUETOOTH</button>
        <button className="smallButton px" onClick={() => void bridge.osExecute('os_open_settings_page', { page: 'task_manager' })}>TASK MGR</button>
        <button className="smallButton px" onClick={() => void bridge.osExecute('os_power_action', { action: 'lock' }).catch(err => onStatus(String(err)))}>LOCK PC</button>
      </div>
      <p className="muted" style={{ marginTop: 6 }}>
        SYSTEM: {sysInfo ? `${String(sysInfo.cpuModel)} (${String(sysInfo.cpuCores)} cores, ${String(sysInfo.freeMemoryGb)}/${String(sysInfo.totalMemoryGb)} GB free)` : 'Loading...'}
        {battery && ` · BATTERY: ${battery.hasBattery ? `${String(battery.percent)}%${battery.charging ? ' (Charging)' : ''}` : String(battery.status)}`}
        {network && Array.isArray(network.adapters) && network.adapters.length > 0 && ` · NET: ${String((network.adapters[0] as { Name?: string; LinkSpeed?: string }).Name)} (${String((network.adapters[0] as { LinkSpeed?: string }).LinkSpeed)})`}
      </p>

      <div className="sectionLabel" style={{ marginTop: 14 }}>RUNTIME DIAGNOSTICS</div>
      {diag ? (
        <div className="muted" style={{ lineHeight: 1.5 }}>
          <div>COMPANION RENDERER: {diag.companionRender.initialized ? 'INITIALIZED' : 'NOT READY'} · APPEARANCE: {diag.companionRender.selectedAppearance.toUpperCase()} · CANVAS: {diag.companionRender.canvasWidth}x{diag.companionRender.canvasHeight} · FPS: {diag.companionRender.fps} · FACE ASSET: {diag.companionRender.faceLoaded ? 'LOADED' : 'PENDING'} {diag.companionRender.lastError ? `· ERROR: ${diag.companionRender.lastError}` : ''}</div>
          <div>LIVE VISION: {(diag.liveVision.liveState || (diag.liveVision.active ? 'active' : 'idle')).toUpperCase()} · STARTUP LATENCY: {diag.liveVision.startupLatencyMs !== null && diag.liveVision.startupLatencyMs !== undefined ? `${diag.liveVision.startupLatencyMs}ms` : 'N/A'} · FRAMES SENT: {diag.liveVision.framesSent}</div>
          <div>FOREGROUND APP: {diag.foregroundApp} · WRITING: {diag.directWriting.state.toUpperCase()} ({diag.directWriting.targetWindow || 'None'})</div>
          <div>LAST TOOL: {diag.lastToolResult ? `${diag.lastToolResult.name} (${diag.lastToolResult.status}) — ${diag.lastToolResult.detail}` : 'None yet'}</div>
        </div>
      ) : (
        <p className="muted">Collecting runtime diagnostics...</p>
      )}
    </div>
  );
}
