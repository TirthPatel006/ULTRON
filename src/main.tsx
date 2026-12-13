import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/doto';
import '@fontsource-variable/martian-mono';
import '@fontsource-variable/readex-pro';
import './style.css';
import './onboarding-led.css';
import { MemoryPanel } from './panels';
import { ScreenPanel, type ScreenBridge } from './screen';
import { type McpBridge } from './integrations';
import { type AgentBridge } from './agent';
import { AbilitiesPanel, type SkillsBridge } from './abilities';
import { VoicePanel, type VoiceBridge } from './voice';
import { AnnotationPanel, type AnnotationBridge } from './annotation-panel';
import { GeminiDiagnostics, type DiagnosticBridge } from './diagnostics';
import { OnboardingWizard } from './onboarding';
import { BackgroundAiPanel, type BackgroundAiBridge } from './background-ai';
import { PermissionsPanel, type PermissionsBridge } from './permissions-panel';
import { AppearanceStudioPanel, type StudioAppearance } from './appearance-studio';
import { CommandCenterPanel, type CommandCenterBridge } from './command-center';
import { applyThemeToDocument } from './theme';
import { createSoundEngine } from '../sfx.js';
import ultronLogo from './assets/ultron-logo.png';

type Provider = 'Gemini' | 'OpenAI' | 'Anthropic' | 'OpenRouter' | 'Groq' | 'DeepSeek' | 'xAI' | 'Custom';
type Message = { role: 'user' | 'assistant'; text: string };
type Shortcuts = { voice: string; input: string; summon?: string; screen: string; region?: string; companion: string; cancel: string };
type CompanionAppearance = StudioAppearance & {
  materializeSpeed: number;
  disintegrateSpeed: number;
  idleMovement: boolean;
  clickThrough: boolean;
  fullscreenHide: boolean;
  bubbleDurationMs: number;
  showStatusLabel: boolean;
};

const ANIMATION_PRESETS: Record<CompanionAppearance['preset'], Partial<CompanionAppearance>> = {
  classic: { particleDensity: 0.9, pixelSize: 2, coreBrightness: 1, rotationSpeed: 0.85, animationIntensity: 0.9, audioReactivity: 0.9, shapeMorphing: false, maxFps: 45 },
  cinematic: { particleDensity: 1, pixelSize: 2, coreBrightness: 1.1, rotationSpeed: 1, animationIntensity: 1, audioReactivity: 1.1, shapeMorphing: true, maxFps: 60 },
  energy: { particleDensity: 1.25, pixelSize: 2, coreBrightness: 1.35, rotationSpeed: 1.4, animationIntensity: 1.4, audioReactivity: 1.5, shapeMorphing: true, maxFps: 60 },
  minimal: { particleDensity: 0.55, pixelSize: 2, coreBrightness: 0.8, rotationSpeed: 0.6, animationIntensity: 0.55, audioReactivity: 0.7, shapeMorphing: false, maxFps: 30 },
  performance: { particleDensity: 0.5, pixelSize: 2, coreBrightness: 0.9, rotationSpeed: 0.8, animationIntensity: 0.75, audioReactivity: 0.8, shapeMorphing: false, maxFps: 30 },
  ultra_performance: { particleDensity: 0.45, pixelSize: 2, coreBrightness: 0.85, rotationSpeed: 0.7, animationIntensity: 0.65, audioReactivity: 0.7, shapeMorphing: false, maxFps: 24 }
};
type Settings = {
  provider: Provider;
  model: string;
  liveModel?: string;
  liveVoice?: string;
  voiceMode?: 'live' | 'classic';
  fallback?: Provider;
  temperature: number;
  maxTokens: number;
  endpoint: string;
  messages: Message[];
  onboardingComplete?: boolean;
  appearance?: 'terminal' | 'compact';
  voiceEnabled?: boolean;
  memoryEnabled?: boolean;
  startupGreeting?: boolean;
  personality?: string;
  excludedApps?: string[];
  enableAnimations?: boolean;
  animPreset?: 'minimal' | 'balanced' | 'enhanced';
  shortcuts?: Shortcuts;
};
type Bridge = ScreenBridge & McpBridge & AgentBridge & SkillsBridge & VoiceBridge & AnnotationBridge & DiagnosticBridge & BackgroundAiBridge & PermissionsBridge & CommandCenterBridge & {
  listMemories(): Promise<{id:number;content:string}[]>;
  addMemory(content:string): Promise<unknown>;
  searchMemories(query:string): Promise<{id:number;content:string}[]>;
  editMemory(id:number,content:string):Promise<unknown>;
  deleteMemory(id:number): Promise<boolean>;
  searchConversations(query:string):Promise<{id:number;role:string;text:string;createdAt:string}[]>;
  listNotes():Promise<{id:number;title:string;content:string}[]>;
  searchNotes(query:string):Promise<{id:number;title:string;content:string}[]>;
  addNote(note:{title:string;content:string}):Promise<unknown>;
  editNote(id:number,note:{title:string;content:string}):Promise<unknown>;
  deleteNote(id:number):Promise<boolean>;
  exportData():Promise<boolean>;
  importNote():Promise<unknown>;
  exportSecondBrainMarkdown():Promise<{ root: string; memories: number; notes: number }>;
  listReminders(): Promise<{id:string;title:string;dueAt:string;cancelledAt?:string;completedAt?:string;paused?:boolean}[]>;
  addReminder(value:unknown): Promise<unknown>;
  cancelReminder(id:string): Promise<boolean>;
  pauseReminder(id:string, paused:boolean): Promise<boolean>;
  getAutostart(): Promise<boolean>;
  setAutostart(enabled: boolean): Promise<boolean>;
  getTranscriptSettings(): Promise<{ showAssistant: boolean; showUser: boolean; showProgress: boolean; liveTranscription: boolean; fontSize: number; maxWidth: number; maxLines: number; opacity: number; typewriter: boolean; autoDismissMs: number; keepWhileSpeaking: boolean; keepCompleted: boolean }>;
  setTranscriptSettings(next: unknown): Promise<{ showAssistant: boolean; showUser: boolean; showProgress: boolean; liveTranscription: boolean; fontSize: number; maxWidth: number; maxLines: number; opacity: number; typewriter: boolean; autoDismissMs: number; keepWhileSpeaking: boolean; keepCompleted: boolean }>;
  getResponseConfig(): Promise<{ lengthMode: 'auto' | 'concise' | 'balanced' | 'detailed' | 'extended'; textModel: string; maxOutputTokens: number; longFormEnabled: boolean; autoContinue: boolean; taskTimeoutMs: number; readLongAloud: boolean; displayCompleteTranscript: boolean }>;
  setResponseConfig(patch: unknown): Promise<{ lengthMode: 'auto' | 'concise' | 'balanced' | 'detailed' | 'extended'; textModel: string; maxOutputTokens: number; longFormEnabled: boolean; autoContinue: boolean; taskTimeoutMs: number; readLongAloud: boolean; displayCompleteTranscript: boolean }>;
  recommendedHardwarePreset(): Promise<{ preset: CompanionAppearance['preset']; cores: number; ramGb: number }>;
  getHardwareConfig(): Promise<{ mode: 'auto' | 'battery_saver' | 'balanced' | 'high_performance' | 'cpu_only'; hardwareAcceleration: boolean; autoAdjust: boolean; restartRequiredForAccel?: boolean }>;
  setHardwareConfig(patch: unknown): Promise<{ mode: 'auto' | 'battery_saver' | 'balanced' | 'high_performance' | 'cpu_only'; hardwareAcceleration: boolean; autoAdjust: boolean; restartRequiredForAccel?: boolean }>;
  getHardwareDiagnostics(): Promise<{ cpuModel: string; cpuCores: number; ramTotalGb: number; ramFreeGb: number; processRssMb: number; onBattery: boolean; gpuDevices: string[]; hasDedicatedGpu: boolean; hardwareAccelerationEnabled: boolean; graphicsBackend: string; activeRenderer: string; currentFps: number; performanceMode: string; restartRequiredForAccel: boolean }>;
  checkUpdates(repoSlug?: string): Promise<{ currentVersion: string; latestVersion?: string; updateAvailable: boolean; url?: string; notes?: string; detail?: string }>;
  getUpdateStatus(): Promise<UpdateStatusPayload>;
  setUpdateConfig(patch: unknown): Promise<UpdateStatusPayload['config']>;
  downloadUpdate(): Promise<UpdateStatusPayload['progress']>;
  cancelUpdateDownload(): Promise<UpdateStatusPayload['progress']>;
  createUpdateBackup(): Promise<{ backupDir: string; createdAt: string; filesCopied: string[]; verified: boolean }>;
  installUpdate(when: 'now' | 'on_close'): Promise<unknown>;
  onUpdateState(callback: (state: UpdateStatusPayload) => void): () => void;
  getCompanionAppearance(): Promise<CompanionAppearance>;
  setCompanionAppearance(patch: Partial<CompanionAppearance>): Promise<CompanionAppearance>;
  resetCompanionPosition(): Promise<void>;
  previewCompanionState(state: string | null): Promise<void>;
  showCompanion(): Promise<void>;
  hideCompanion(): Promise<void>;
  onSoundSettings(callback:(settings: Record<string, unknown>)=>void):()=>void;
  load(): Promise<Partial<Settings>>;
  save(value: Settings): Promise<void>;
  setCredential(provider: Provider, key: string): Promise<void>;
  credentialStatus(provider: Provider): Promise<boolean>;
  models(provider: Provider, endpoint?: string): Promise<string[]>;
  chat(input: unknown): Promise<string>;
  onNavigate(callback:(page:string)=>void):()=>void;
  onWindowClosing(callback:()=>void):()=>void;
  shortcutStatus():Promise<Record<string,string>>;
  toggleCompanion():Promise<void>;
  windowAction(action: 'minimize' | 'maximize' | 'close' | 'quit'): void;
};
declare global { interface Window { ultron: Bridge } }

const providers: Provider[] = ['Gemini', 'OpenAI', 'Anthropic', 'OpenRouter', 'Groq', 'DeepSeek', 'xAI', 'Custom'];
const navigation = [
  ['HOME', 'Home'],
  ['MEMORY', 'Memory'],
  ['AGENTS', 'Abilities'],
  ['AI MODELS', 'Model'],
  ['APPEARANCE', 'Appearance'],
  ['VOICE', 'Speaking'],
  ['LISTENING', 'Listening'],
  ['SHORTCUTS', 'Shortcuts'],
  ['SETTINGS', 'General'],
  ['SECOND BRAIN', 'Second brain'],
  ["WHAT'S NEW", "What's new"]
] as const;
const pages: string[] = navigation.map(([page]) => page);
const defaults: Settings = { provider: 'Gemini', model: '', liveModel: 'gemini-3.1-flash-live-preview', liveVoice: 'Charon', voiceMode: 'live', temperature: 0.7, maxTokens: 1024, endpoint: '', messages: [], excludedApps: [] };
const defaultShortcuts: Required<Shortcuts> = { voice: 'CommandOrControl+Alt+Space', input: 'CommandOrControl+Shift+Space', summon: 'CommandOrControl+Alt+U', screen: 'CommandOrControl+Shift+S', region: 'CommandOrControl+Shift+A', companion: 'CommandOrControl+Shift+U', cancel: 'CommandOrControl+Alt+Escape' };
const panelSfx = createSoundEngine();

function HeaderAvatar({ busy }: { busy: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    element.width = Math.round(100 * ratio);
    element.height = Math.round(74 * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let request = 0;
    const draw = () => {
      context.clearRect(0, 0, 100, 74);
      const rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '255, 51, 79';
      context.strokeStyle = `rgba(${rgb},.32)`;
      context.setLineDash([2, 3]);
      context.beginPath();
      context.ellipse(50, 63, 33, 5, 0, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      for (let index = 0; index < 155; index++) {
        const angle = index * 2.399963 + frame * (busy ? .027 : .006);
        const radius = Math.sqrt((index + .5) / 155) * 25;
        const depth = Math.sqrt(Math.max(0, 1 - (radius / 25) ** 2));
        const drift = Math.sin(frame * .018 + index * .37) * (busy ? 2.4 : .6);
        const x = 50 + Math.cos(angle) * radius + drift;
        const y = 35 + Math.sin(angle) * radius * .78;
        const rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '255, 51, 79';
        const sec = getComputedStyle(document.documentElement).getPropertyValue('--secondary-accent').trim() || '#8debff';
        context.fillStyle = index % 13 === 0 ? sec : `rgba(${rgb},${.25 + depth * .7})`;
        context.fillRect(Math.round(x), Math.round(y), depth > .55 ? 2 : 1, depth > .55 ? 2 : 1);
      }
      frame++;
      if (!reduced) request = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(request);
  }, [busy]);
  return <canvas className="headerAvatar" ref={canvas} width="100" height="74" aria-hidden="true"/>;
}

function App() {
  const [page, setPage] = useState('HOME');
  const [settings, setSettings] = useState(defaults);
  const [input, setInput] = useState('');
  const [key, setKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [keySaved, setKeySaved] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState('READY');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [closing, setClosing] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showActivity, setShowActivity] = useState(true);
  const [confirmNew, setConfirmNew] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [reminderCount, setReminderCount] = useState(0);
  const [companionApp, setCompanionApp] = useState<CompanionAppearance>({
    size: 'default', opacity: 0.96, preset: 'cinematic', particleDensity: 1, pixelSize: 2,
    coreBrightness: 1, rotationSpeed: 1, animationIntensity: 1, audioReactivity: 1,
    shapeMorphing: true, materializeSpeed: 1, disintegrateSpeed: 1, maxFps: 60,
    glowIntensity: 1, iceBlueAccent: true, idleMovement: true,
    clickThrough: true, fullscreenHide: false, reducedMotion: false, bubbleDurationMs: 8500, showStatusLabel: false
  });
  const [previewState, setPreviewState] = useState<string | null>(null);
  const [autostart, setAutostart] = useState(false);
  const [excludedInput, setExcludedInput] = useState('');
  const [transcriptCfg, setTranscriptCfg] = useState({ showAssistant: true, showUser: true, showProgress: true, liveTranscription: true, fontSize: 12, maxWidth: 316, maxLines: 5, opacity: 0.96, typewriter: true, autoDismissMs: 8500, keepWhileSpeaking: true, keepCompleted: false });
  const [updateStatus, setUpdateStatus] = useState('');
  const [responseCfg, setResponseCfg] = useState({ lengthMode: 'auto' as 'auto' | 'concise' | 'balanced' | 'detailed' | 'extended', textModel: '', maxOutputTokens: 16384, longFormEnabled: true, autoContinue: true, taskTimeoutMs: 120000, readLongAloud: false, displayCompleteTranscript: true });
  const commandRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.ultron.load().then(value => {
      const merged = { ...defaults, ...value };
      setSettings(merged);
      setExcludedInput((merged.excludedApps ?? []).join(', '));
      setShowOnboarding(!value.onboardingComplete && !value.model?.trim());
    }).catch(error => setStatus(String(error))).finally(() => setLoaded(true));
    void window.ultron.getCompanionAppearance().then(setCompanionApp).catch(() => {});
    void window.ultron.getAutostart().then(setAutostart).catch(() => {});
    void window.ultron.getTranscriptSettings?.().then(setTranscriptCfg).catch(() => {});
    void window.ultron.getResponseConfig?.().then(setResponseCfg).catch(() => {});
    void window.ultron.getSoundSettings?.().then(cfg => { if (cfg) panelSfx.configure(cfg); }).catch(() => {});
  }, []);
  useEffect(() => {
    applyThemeToDocument(companionApp.primaryColor || '#FF334F', companionApp.secondaryColor || '#8DEBFF', companionApp.eyeColor);
  }, [companionApp.primaryColor, companionApp.secondaryColor, companionApp.eyeColor]);
  useEffect(() => window.ultron.onSoundSettings(cfg => panelSfx.configure(cfg)), []);
  useEffect(() => { window.ultron.credentialStatus(settings.provider).then(setKeySaved).catch(() => setKeySaved(false)); }, [settings.provider]);
  useEffect(() => window.ultron.onNavigate(nextPage => { if (pages.includes(nextPage)) setPage(nextPage); }), []);
  useEffect(() => window.ultron.onWindowClosing(() => { setClosing(true); panelSfx.play('crt_close'); }), []);
  useEffect(() => { window.ultron.listReminders().then(items => setReminderCount(items.filter(item => !item.cancelledAt && !item.completedAt).length)).catch(() => {}); }, [page]);
  useEffect(() => { if (!confirmNew) return; const timer = setTimeout(() => setConfirmNew(false), 4000); return () => clearTimeout(timer); }, [confirmNew]);
  useEffect(() => { if (!confirmQuit) return; const timer = setTimeout(() => setConfirmQuit(false), 4000); return () => clearTimeout(timer); }, [confirmQuit]);

  function updateCompanion(patch: Partial<CompanionAppearance>) {
    setCompanionApp(prev => ({ ...prev, ...patch }));
    void window.ultron.setCompanionAppearance(patch).then(setCompanionApp).catch(error => setStatus(String(error)));
  }

  function update(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    window.ultron.save(next).catch(error => setStatus(String(error)));
  }
  async function refreshModels() {
    setBusy(true); setStatus('FETCHING MODELS');
    try { const found = await window.ultron.models(settings.provider, settings.endpoint); setModels(found); setStatus(`FOUND ${found.length} MODELS`); }
    catch (error) { setStatus(`CONNECTION ERROR · ${String(error)}`); }
    finally { setBusy(false); }
  }
  async function saveKey() {
    try { await window.ultron.setCredential(settings.provider, key); setKey(''); setKeySaved(true); setStatus('KEY STORED SECURELY'); }
    catch (error) { setStatus(`CREDENTIAL ERROR · ${String(error)}`); }
  }
  async function send() {
    if (!input.trim() || busy) return;
    const messages: Message[] = [...settings.messages, { role: 'user', text: input.trim() }];
    update({ messages }); setInput(''); setBusy(true); setStatus('THINKING');
    try {
      const text = await window.ultron.chat({ provider: settings.provider, model: settings.model, messages, temperature: settings.temperature, maxTokens: settings.maxTokens, endpoint: settings.endpoint || undefined });
      update({ messages: [...messages, { role: 'assistant', text }] }); setStatus('READY');
    } catch (error) { setStatus(`REQUEST ERROR · ${String(error)}`); }
    finally { setBusy(false); }
  }
  function newChat() {
    if (!confirmNew) { setConfirmNew(true); return; }
    update({ messages: [] }); setConfirmNew(false); setStatus('NEW CHAT READY');
  }
  const currentLabel = navigation.find(([value]) => value === page)?.[1] ?? page;

  if (loaded && showOnboarding) return <div className="app onboardingHost"><main><OnboardingWizard settings={settings} keySaved={keySaved} onChange={update} onSaveKey={async secret => { await window.ultron.setCredential(settings.provider, secret); setKeySaved(true); }} onFinish={() => { update({ onboardingComplete: true }); setShowOnboarding(false); }}/></main></div>;

  const appAnimClass = settings.enableAnimations === false
    ? 'no-anim '
    : settings.animPreset === 'minimal'
      ? 'anim-minimal '
      : '';
  return <div className={'app ledFrame ' + appAnimClass + (settings.appearance === 'compact' ? 'compact ' : '') + (closing ? 'closing' : loaded ? 'opening' : '')}>
    <header className="head">
      <HeaderAvatar busy={busy}/>
      <div className="headText">
        <div className="headTitle"><img src={ultronLogo} alt="ULTRON logo" width={24} height={24} style={{ imageRendering: 'pixelated' }}/><span className={'led ' + (busy ? 'busy' : 'on')} aria-hidden="true"/><strong>ULTRON</strong><span className="version">1.1.0-beta.6</span><button className="headQuit" aria-label={confirmQuit ? 'Confirm quit ULTRON' : 'Quit ULTRON'} onClick={() => confirmQuit ? window.ultron.windowAction('quit') : setConfirmQuit(true)}>{confirmQuit ? 'CONFIRM' : 'QUIT'}</button></div>
        <p>UNIFIED LEARNING, TASK REASONING AND OPERATIONAL NETWORK</p>
        <span className="srOnly" role="status">{busy ? 'ULTRON is working' : status}</span>
      </div>
      <div className="windowControls"><button aria-label="minimize" onClick={() => window.ultron.windowAction('minimize')}>─</button><button aria-label="maximize" onClick={() => window.ultron.windowAction('maximize')}>□</button><button aria-label="close" onClick={() => window.ultron.windowAction('close')}>×</button></div>
    </header>
    <div className="split">
      <aside className="side"><nav aria-label="ULTRON panel"><ul>{navigation.map(([value, label]) => <li key={value}><button className={'navItem' + (page === value ? ' selected' : '')} aria-current={page === value ? 'page' : undefined} onClick={() => { panelSfx.unlock(); panelSfx.play('ui_click'); setPage(value); }}>{label}<span className="navDot" aria-hidden="true"/></button></li>)}</ul></nav></aside>
      <main className="body"><section className="content ledEnter" key={page}>
        <div className="paneHeading"><h1>{currentLabel}</h1><span className={'paneStatus ' + (busy ? 'working' : '')}><span className={'led ' + (busy ? 'busy' : 'on')}/>{status}</span></div>
        {page === 'HOME' && <>
          <div className="group homeGroup"><div className="ghead"><h2>COMMAND</h2><p>Ask ULTRON with {settings.provider} · {settings.model || 'select a model'}</p></div>
            <div className="actions"><button className="primary px" onClick={() => commandRef.current?.focus()}>ASK</button><button className="smallButton px" onClick={() => setShowActivity(value => !value)}>{showActivity ? 'HIDE LIST' : 'SHOW LIST'}</button><button className="smallButton px" aria-pressed={confirmNew} onClick={newChat}>{confirmNew ? 'CONFIRM NEW CHAT' : 'NEW CHAT'}</button><button className="smallButton px" onClick={() => window.ultron.toggleCompanion()}>SHOW ULTRON</button></div>
            <div className="command px"><span aria-hidden="true">›</span><input ref={commandRef} aria-label="Command" value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => event.key === 'Enter' && send()} placeholder="ASK ULTRON..."/><button disabled={busy || !input.trim()} onClick={send}>SEND ↗</button></div>
          </div>
          {showActivity && <div className="group"><div className="ghead"><h2>RECENT ACTIVITY <span className="count">{settings.messages.length}</span></h2></div><div className="log activityList">{settings.messages.length ? settings.messages.slice(-12).map((message, index) => <div className={'logLine ' + (message.role === 'user' ? 'asked' : 'answered')} key={`${index}-${message.role}`}><span className="mark" aria-hidden="true"/><div><small>{message.role === 'user' ? 'YOU ASKED' : 'ULTRON REPLIED'}</small><p>{message.text}</p></div></div>) : <p className="muted">NO ACTIVITY YET</p>}</div></div>}
          <details className="panel" style={{ marginTop: 10 }}>
            <summary className="sectionLabel" style={{ cursor: 'pointer' }}>COMMAND CENTER &amp; LIVE RUNTIME</summary>
            <div style={{ marginTop: 8 }}><CommandCenterPanel bridge={window.ultron} onStatus={setStatus}/></div>
          </details>
          <div className="group homeFoot"><div className="settingRow"><span>REMINDERS</span><button className="textButton" onClick={() => setPage('AGENTS')}>{reminderCount} ACTIVE ↗</button></div><div className="settingRow"><span>API USAGE</span><span className="muted">PROVIDER DATA UNAVAILABLE</span></div></div>
        </>}
        {page === 'AI MODELS' && <div className="panel"><div className="sectionLabel">CLOUD PROVIDER</div><p className="muted">API credentials are encrypted by Windows and handled by the desktop process.</p><div className="formGrid"><label>PROVIDER<select value={settings.provider} onChange={event => { update({ provider: event.target.value as Provider, model: '' }); setModels([]); }}>{providers.map(name => <option key={name}>{name}</option>)}</select></label><label>MODEL ID<input value={settings.model} onChange={event => update({ model: event.target.value })} placeholder="Select or enter model ID"/></label><label>API KEY {keySaved && <em>STORED</em>}<div className="inline"><input type={showKey ? 'text' : 'password'} autoComplete="off" value={key} onChange={event => setKey(event.target.value)} placeholder="Enter new API key"/><button onClick={() => setShowKey(!showKey)}>{showKey ? 'HIDE' : 'SHOW'}</button></div></label><label>AVAILABLE MODELS<div className="inline"><select value="" onChange={event => update({ model: event.target.value })}><option value="">SELECT MODEL</option>{models.map(model => <option key={model}>{model}</option>)}</select><button disabled={busy} onClick={refreshModels}>REFRESH</button></div></label>{settings.provider === 'Custom' && <label>HTTPS API BASE URL<input value={settings.endpoint} onChange={event => update({ endpoint: event.target.value })} placeholder="https://example.com/v1"/></label>}<label>TEMPERATURE<input type="number" min="0" max="2" step="0.1" value={settings.temperature} onChange={event => update({ temperature: Number(event.target.value) })}/></label><label>MAX OUTPUT TOKENS<input type="number" min="1" max="32768" value={settings.maxTokens} onChange={event => update({ maxTokens: Number(event.target.value) })}/></label></div><button className="primary px" disabled={!key} onClick={saveKey}>SAVE API KEY</button><button className="smallButton px" disabled={busy} onClick={refreshModels}>TEST CONNECTION</button>
          <div className="sectionLabel" style={{ marginTop: 12 }}>RESPONSE & LONG-FORM CONFIGURATION</div>
          <div className="settingRow"><span>RESPONSE LENGTH</span><select value={responseCfg.lengthMode} onChange={event => void window.ultron.setResponseConfig({ lengthMode: event.target.value }).then(setResponseCfg)}><option value="auto">AUTOMATIC (ADAPTIVE)</option><option value="concise">CONCISE (1024)</option><option value="balanced">BALANCED (4096)</option><option value="detailed">DETAILED (16384)</option><option value="extended">EXTENDED (32768)</option></select></div>
          <div className="settingRow"><span>TEXT-GENERATION MODEL<small>Used for essays, reports & code (auto if blank)</small></span><input value={responseCfg.textModel} onChange={event => setResponseCfg(p => ({ ...p, textModel: event.target.value }))} onBlur={() => void window.ultron.setResponseConfig({ textModel: responseCfg.textModel }).then(setResponseCfg)} placeholder="gemini-3.5-flash-lite"/></div>
          <div className="settingRow"><span>MAX LONG-FORM TOKENS / {responseCfg.maxOutputTokens}</span><input type="range" min="1024" max="32768" step="1024" value={responseCfg.maxOutputTokens} onChange={event => void window.ultron.setResponseConfig({ maxOutputTokens: Number(event.target.value) }).then(setResponseCfg)}/></div>
          <div className="settingRow"><span>LONG-FORM GENERATION</span><input type="checkbox" checked={responseCfg.longFormEnabled} onChange={event => void window.ultron.setResponseConfig({ longFormEnabled: event.target.checked }).then(setResponseCfg)}/></div>
          <div className="settingRow"><span>AUTOMATIC CONTINUATION</span><input type="checkbox" checked={responseCfg.autoContinue} onChange={event => void window.ultron.setResponseConfig({ autoContinue: event.target.checked }).then(setResponseCfg)}/></div>
          <div className="settingRow"><span>DISPLAY COMPLETE TRANSCRIPT</span><input type="checkbox" checked={responseCfg.displayCompleteTranscript} onChange={event => void window.ultron.setResponseConfig({ displayCompleteTranscript: event.target.checked }).then(setResponseCfg)}/></div>
          <div className="settingRow"><span>READ LONG RESPONSES ALOUD</span><input type="checkbox" checked={responseCfg.readLongAloud} onChange={event => void window.ultron.setResponseConfig({ readLongAloud: event.target.checked }).then(setResponseCfg)}/></div>
        </div>}
        {(page === 'VOICE' || page === 'LISTENING') && (settings.voiceEnabled === false ? <div className="panel"><div className="sectionLabel">VOICE DISABLED</div><p className="muted">Enable voice in Appearance or Setup to use Gemini Live.</p></div> : <VoicePanel bridge={window.ultron} model={settings.liveModel || settings.model} speaking={page === 'VOICE'} selectedVoice={settings.liveVoice} onSelectVoice={liveVoice => update({ liveVoice })} voiceMode={settings.voiceMode ?? 'live'} onVoiceModeChange={voiceMode => update({ voiceMode })}/>)}
        {(page === 'MEMORY' || page === 'SECOND BRAIN') && <MemoryPanel/>}
        {page === 'AGENTS' && <AbilitiesPanel bridge={window.ultron} model={settings.model} onStatus={setStatus}/>}
        {page === 'APPEARANCE' && <div style={{ display: 'grid', gap: 10 }}>
          <AppearanceStudioPanel appearance={companionApp as unknown as StudioAppearance} transcriptCfg={transcriptCfg} onUpdateAppearance={patch => updateCompanion(patch as Partial<CompanionAppearance>)} onUpdateTranscript={patch => void window.ultron.setTranscriptSettings(patch).then(setTranscriptCfg)} onStatus={setStatus}/>
          <details className="panel">
            <summary className="sectionLabel" style={{ cursor: 'pointer' }}>ADVANCED ORB, WINDOW &amp; TRANSCRIPT</summary>
            <div style={{ marginTop: 8 }}>
              <div className="sectionLabel">FLOATING COMPANION</div>
              <div className="settingRow"><span>COMPANION SIZE<small>Desktop orb dimensions</small></span><select value={companionApp.size} onChange={event => updateCompanion({ size: event.target.value as CompanionAppearance['size'] })}><option value="small">SMALL</option><option value="default">DEFAULT</option><option value="large">LARGE</option></select></div>
              <div className="settingRow"><span>OPACITY / {Math.round(companionApp.opacity * 100)}%</span><input type="range" min="0.3" max="1" step="0.05" value={companionApp.opacity} onChange={event => updateCompanion({ opacity: Number(event.target.value) })}/></div>
              <div className="settingRow"><span>CLICK-THROUGH TRANSPARENT REGIONS<small>Only orb and bubbles intercept clicks</small></span><input type="checkbox" checked={companionApp.clickThrough} onChange={event => updateCompanion({ clickThrough: event.target.checked })}/></div>
              <div className="settingRow"><span>SHOW STATUS LABEL</span><input type="checkbox" checked={companionApp.showStatusLabel} onChange={event => updateCompanion({ showStatusLabel: event.target.checked })}/></div>

              <div className="sectionLabel" style={{ marginTop: 10 }}>ANIMATION ENGINE</div>
              <div className="settingRow"><span>ANIMATION PRESET</span><select value={companionApp.preset} onChange={event => { const preset = event.target.value as CompanionAppearance['preset']; updateCompanion({ preset, ...ANIMATION_PRESETS[preset] }); }}><option value="ultra_performance">ULTRA PERFORMANCE (24 FPS)</option><option value="performance">PERFORMANCE (30 FPS)</option><option value="classic">CLASSIC LED (45 FPS)</option><option value="cinematic">ULTRON CINEMATIC</option><option value="energy">HIGH ENERGY (60 FPS)</option><option value="minimal">MINIMAL</option></select></div>
              <div className="settingRow"><span>PARTICLE DENSITY / {Math.round(companionApp.particleDensity * 100)}%</span><input type="range" min="0.3" max="1.5" step="0.1" value={companionApp.particleDensity} onChange={event => updateCompanion({ particleDensity: Number(event.target.value) })}/></div>
              <div className="settingRow"><span>PIXEL SIZE / {companionApp.pixelSize}px</span><input type="range" min="1" max="3" step="1" value={companionApp.pixelSize} onChange={event => updateCompanion({ pixelSize: Number(event.target.value) })}/></div>
              <div className="settingRow"><span>MAX FRAME RATE</span><select value={companionApp.maxFps} onChange={event => updateCompanion({ maxFps: Number(event.target.value) })}><option value={24}>24 FPS</option><option value={30}>30 FPS</option><option value={45}>45 FPS</option><option value={60}>60 FPS</option></select></div>
              <div className="settingRow"><span>SHAPE MORPHING</span><input type="checkbox" checked={companionApp.shapeMorphing} onChange={event => updateCompanion({ shapeMorphing: event.target.checked })}/></div>
              <div className="settingRow"><span>ICE-BLUE SECONDARY HIGHLIGHTS</span><input type="checkbox" checked={companionApp.iceBlueAccent} onChange={event => updateCompanion({ iceBlueAccent: event.target.checked })}/></div>
              <div className="settingRow"><span>REDUCED MOTION</span><input type="checkbox" checked={companionApp.reducedMotion} onChange={event => updateCompanion({ reducedMotion: event.target.checked })}/></div>
              <div className="actions">
                <button className="smallButton px" onClick={() => updateCompanion({ preset: 'cinematic', ...ANIMATION_PRESETS.cinematic, iceBlueAccent: true, reducedMotion: false })}>RESET ANIMATION DEFAULTS</button>
                <button className="smallButton px" onClick={() => void window.ultron.resetCompanionPosition()}>RESET POSITION</button>
                <button className="smallButton px" onClick={() => void window.ultron.showCompanion()}>SUMMON COMPANION</button>
                <button className="smallButton px" onClick={() => setShowOnboarding(true)}>OPEN SETUP WIZARD</button>
              </div>

              <div className="sectionLabel" style={{ marginTop: 10 }}>ANIMATION PREVIEW LABORATORY {previewState ? `· PREVIEWING ${previewState.toUpperCase()}` : ''}</div>
              <p className="muted">Preview companion visual states without activating the microphone, Gemini API, or desktop tools.</p>
              <div className="actions">
                {(['materializing', 'idle', 'listening', 'thinking', 'speaking', 'acting', 'scanning', 'success', 'error', 'sleeping', 'disintegrating'] as const).map(st => (
                  <button key={st} className={'smallButton px' + (previewState === st ? ' selected' : '')} onClick={() => { const next = previewState === st ? null : st; setPreviewState(next); void window.ultron.previewCompanionState(next); }}>{st.toUpperCase()}</button>
                ))}
                <button className="smallButton px" onClick={() => { setPreviewState(null); void window.ultron.previewCompanionState(null); }}>STOP PREVIEW</button>
              </div>
              <div className="sectionLabel" style={{ marginTop: 10 }}>FLOATING TRANSCRIPT BUBBLE</div>
              <div className="settingRow"><span>LIVE STREAMING TRANSCRIPTION</span><input type="checkbox" checked={transcriptCfg.liveTranscription} onChange={event => void window.ultron.setTranscriptSettings({ liveTranscription: event.target.checked }).then(setTranscriptCfg)}/></div>
              <div className="settingRow"><span>SHOW LIVE ASSISTANT TRANSCRIPT</span><input type="checkbox" checked={transcriptCfg.showAssistant} onChange={event => void window.ultron.setTranscriptSettings({ showAssistant: event.target.checked }).then(setTranscriptCfg)}/></div>
              <div className="settingRow"><span>SHOW USER TRANSCRIPT</span><input type="checkbox" checked={transcriptCfg.showUser} onChange={event => void window.ultron.setTranscriptSettings({ showUser: event.target.checked }).then(setTranscriptCfg)}/></div>
              <div className="settingRow"><span>SHOW TOOL PROGRESS ABOVE ORB</span><input type="checkbox" checked={transcriptCfg.showProgress} onChange={event => void window.ultron.setTranscriptSettings({ showProgress: event.target.checked }).then(setTranscriptCfg)}/></div>
              <div className="settingRow"><span>MAX VISIBLE LINES / {transcriptCfg.maxLines}</span><input type="range" min="2" max="12" step="1" value={transcriptCfg.maxLines} onChange={event => void window.ultron.setTranscriptSettings({ maxLines: Number(event.target.value) }).then(setTranscriptCfg)}/></div>
              <div className="settingRow"><span>KEEP COMPLETED TRANSCRIPT VISIBLE</span><input type="checkbox" checked={transcriptCfg.keepCompleted} onChange={event => void window.ultron.setTranscriptSettings({ keepCompleted: event.target.checked }).then(setTranscriptCfg)}/></div>
              <div className="settingRow"><span>FONT SIZE / {transcriptCfg.fontSize}px</span><input type="range" min="10" max="18" step="1" value={transcriptCfg.fontSize} onChange={event => void window.ultron.setTranscriptSettings({ fontSize: Number(event.target.value) }).then(setTranscriptCfg)}/></div>
              <div className="actions"><button className="smallButton px" onClick={() => void window.ultron.recommendedHardwarePreset().then(hw => { updateCompanion({ preset: hw.preset, ...ANIMATION_PRESETS[hw.preset] }); setStatus(`AUTO PRESET: ${hw.preset.toUpperCase()} (${hw.cores} CORES, ${hw.ramGb}GB RAM)`); })}>AUTO HARDWARE PRESET</button></div>
              <div className="settingRow"><span>PANEL DISPLAY</span><select aria-label="Interface density" value={settings.appearance ?? 'terminal'} onChange={event => update({ appearance: event.target.value as Settings['appearance'] })}><option value="terminal">STANDARD</option><option value="compact">COMPACT</option></select></div>
              <div className="settingRow"><span>VOICE CONTROLS<small>Show Gemini Live controls</small></span><input type="checkbox" aria-label="Voice controls" checked={settings.voiceEnabled ?? true} onChange={event => update({ voiceEnabled: event.target.checked })}/></div>
            </div>
          </details>
        </div>}
        {page === 'SHORTCUTS' && <div className="panel"><div className="sectionLabel">GLOBAL SHORTCUTS</div><p className="muted">Windows registers these combinations globally. An unavailable binding is reported in Setup.</p>{(Object.keys(defaultShortcuts) as (keyof Shortcuts)[]).map(name => <div className="settingRow" key={name}><label htmlFor={`shortcut-${name}`}>{name.toUpperCase()}</label><input id={`shortcut-${name}`} value={settings.shortcuts?.[name] ?? defaultShortcuts[name]} onChange={event => update({ shortcuts: { ...defaultShortcuts, ...settings.shortcuts, [name]: event.target.value } })}/></div>)}<button className="smallButton px" onClick={() => window.ultron.shortcutStatus().then(value => setStatus(Object.keys(value).length ? Object.entries(value).map(([name, reason]) => `${name}: ${reason}`).join(' · ') : 'SHORTCUTS ACTIVE'))}>CHECK CONFLICTS</button></div>}
        {page === 'SETTINGS' && <div style={{ display: 'grid', gap: 10 }}>
          <div className="panel">
            <div className="sectionLabel">GENERAL &amp; PRIVACY</div>
            <div className="settingRow"><span>LAUNCH AT WINDOWS STARTUP<small>Start ULTRON in background at login</small></span><input type="checkbox" checked={autostart} onChange={event => void window.ultron.setAutostart(event.target.checked).then(setAutostart)}/></div>
            <div className="settingRow"><span>GEMINI LIVE MODEL<small>Used for real-time voice &amp; previews</small></span><input value={settings.liveModel ?? ''} onChange={event => update({ liveModel: event.target.value })} placeholder="gemini-3.1-flash-live-preview"/></div>
            <label>EXCLUDED APPS FOR SCREEN CAPTURE (COMMA-SEPARATED)<input value={excludedInput} onChange={event => setExcludedInput(event.target.value)} onBlur={() => update({ excludedApps: excludedInput.split(',').map(s => s.trim()).filter(Boolean) })} placeholder="1Password, Bitwarden, KeePass"/></label>
            <div className="sectionLabel" style={{ marginTop: 10 }}>APPLICATION ANIMATIONS</div>
            <div className="settingRow"><span>ENABLE APP ANIMATIONS<small>GPU-composited transitions inside settings</small></span><input type="checkbox" checked={settings.enableAnimations !== false} onChange={event => update({ enableAnimations: event.target.checked })}/></div>
            <div className="settingRow"><span>ANIMATION INTENSITY</span><select value={settings.animPreset ?? 'balanced'} onChange={event => update({ animPreset: event.target.value as Settings['animPreset'] })}><option value="minimal">MINIMAL (FAST)</option><option value="balanced">BALANCED</option><option value="enhanced">ENHANCED</option></select></div>
            <div className="actions">
              <button className="smallButton px" onClick={() => void window.ultron.exportSecondBrainMarkdown().then(res => setStatus(`EXPORTED ${res.memories} MEMORIES & ${res.notes} NOTES`))}>EXPORT SECOND BRAIN (.MD)</button>
              <button className="smallButton px" onClick={() => setShowOnboarding(true)}>OPEN SETUP</button>
            </div>
          </div>
          <details className="panel"><summary className="sectionLabel" style={{ cursor: 'pointer' }}>HARDWARE &amp; PERFORMANCE</summary><div style={{ marginTop: 8 }}><HardwarePerformanceSection bridge={window.ultron} onStatus={setStatus}/></div></details>
          <details className="panel"><summary className="sectionLabel" style={{ cursor: 'pointer' }}>UPDATES &amp; DATA PRESERVATION</summary><div style={{ marginTop: 8 }}><UpdatesSection bridge={window.ultron} onStatus={setStatus}/></div></details>
          <details className="panel"><summary className="sectionLabel" style={{ cursor: 'pointer' }}>PERMISSIONS &amp; SAFETY</summary><div style={{ marginTop: 8 }}><PermissionsPanel bridge={window.ultron}/></div></details>
          <details className="panel"><summary className="sectionLabel" style={{ cursor: 'pointer' }}>SCREEN INTELLIGENCE &amp; ANNOTATIONS</summary><div style={{ marginTop: 8 }}><ScreenPanel bridge={window.ultron} model={settings.model}/><AnnotationPanel bridge={window.ultron}/></div></details>
          <details className="panel"><summary className="sectionLabel" style={{ cursor: 'pointer' }}>BACKGROUND AUTOMATION</summary><div style={{ marginTop: 8 }}><BackgroundAiPanel bridge={window.ultron} model={settings.model}/></div></details>
          <details className="panel"><summary className="sectionLabel" style={{ cursor: 'pointer' }}>DIAGNOSTICS</summary><div style={{ marginTop: 8 }}><GeminiDiagnostics bridge={window.ultron} model={settings.model}/></div></details>
        </div>}
        {page === "WHAT'S NEW" && <div className="panel"><div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><img src={ultronLogo} alt="ULTRON robotic emblem" width={56} height={56} style={{ imageRendering: 'pixelated' }}/><div><div className="sectionLabel">ULTRON V1.1.0-BETA.6 / PRE-RELEASE</div><p className="muted">Minimal 11-section UI, 2D Pixel &amp; 3D Classic dual orb engine, open-source Agent Skills (SKILL.md), and WCAG contrast fixes.</p></div></div><div className="actions"><button className="smallButton px" onClick={() => void window.ultron.checkUpdates().then(res => setUpdateStatus(res.updateAvailable ? `UPDATE AVAILABLE: v${res.latestVersion}` : (res.detail || `UP TO DATE (v${res.currentVersion})`))).catch(err => setUpdateStatus(String(err)))}>CHECK FOR UPDATES</button></div>{updateStatus && <p className="muted" style={{ color: 'var(--secondary-accent)' }}>{updateStatus}</p>}<div className="settingRow"><span>DUAL ORB RENDERER (2D &amp; 3D)<small>Switch between pure 2D Pixel Orb and 3D Classic Orb</small></span><span className="versionTag">NEW</span></div><div className="settingRow"><span>AGENT SKILLS (SKILL.MD)<small>Built-in, local, GitHub &amp; custom skills in Abilities</small></span><span className="versionTag">NEW</span></div><div className="settingRow"><span>MINIMAL 11-SECTION UI &amp; WCAG CONTRAST<small>Borderless sidebar &amp; readable selected states across themes</small></span><span className="versionTag">NEW</span></div><div className="settingRow"><span>GEMINI LIVE &amp; LONG-FORM INTELLIGENCE<small>Real-time voice conversation, adaptive tokens &amp; direct writing</small></span><span className="versionTag">AVAILABLE</span></div></div>}
      </section></main>
    </div>
  </div>;
}

type UpdateStatusPayload = {
  config: { mode: 'manual' | 'auto_download' | 'full_auto'; channel: 'beta' | 'stable'; checkIntervalHours: number; backupRetention: number };
  latestRelease: { currentVersion: string; latestVersion: string; prerelease: boolean; updateAvailable: boolean; url: string; notes: string; assetName?: string; assetSize?: number; expectedSha256?: string; isPortable: boolean; checkedAt: string } | null;
  progress: { status: string; percent: number; bytesDownloaded: number; totalBytes: number; bytesPerSecond: number; downloadedPath?: string; sha256Verified?: boolean; error?: string };
  lastBackup: { backupDir: string; createdAt: string; filesCopied: string[]; verified: boolean } | null;
  installOnClose: boolean;
  postUpdateValidation: { ok: boolean; version: string; message: string } | null;
};

function UpdatesSection({ bridge, onStatus }: { bridge: Bridge; onStatus: (msg: string) => void }) {
  const [st, setSt] = useState<UpdateStatusPayload | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void bridge.getUpdateStatus().then(setSt).catch(() => {});
    return bridge.onUpdateState(next => setSt(next));
  }, [bridge]);

  const check = async () => {
    setBusy(true);
    try {
      await bridge.checkUpdates();
      setSt(await bridge.getUpdateStatus());
      onStatus('UPDATE CHECK COMPLETE');
    } catch (err) {
      onStatus(`UPDATE CHECK ERROR · ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const rel = st?.latestRelease;
  const prog = st?.progress;

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {st?.postUpdateValidation && (
        <div className="settingRow" style={{ border: '1px solid var(--accent)', padding: 8 }}>
          <span>{st.postUpdateValidation.message}</span>
        </div>
      )}
      <div className="settingRow"><span>CURRENT VERSION</span><span className="muted">{rel?.currentVersion || '1.1.0-beta.6'} {rel?.isPortable ? '(PORTABLE)' : '(INSTALLER)'}</span></div>
      <div className="settingRow"><span>LATEST COMPATIBLE</span><span className="muted">{rel ? `${rel.latestVersion}${rel.updateAvailable ? ' (AVAILABLE)' : ' (UP TO DATE)'}` : 'Not checked yet'}</span></div>
      <div className="settingRow">
        <span>UPDATE MODE</span>
        <select
          value={st?.config.mode ?? 'auto_download'}
          onChange={e => void bridge.setUpdateConfig({ mode: e.target.value }).then(() => bridge.getUpdateStatus().then(setSt))}
        >
          <option value="manual">MANUAL (NOTIFY ONLY)</option>
          <option value="auto_download">AUTOMATIC DOWNLOAD (ASK TO INSTALL)</option>
          <option value="full_auto">FULL AUTOMATIC (IDLE / ON CLOSE)</option>
        </select>
      </div>
      <div className="settingRow">
        <span>RELEASE CHANNEL</span>
        <select
          value={st?.config.channel ?? 'beta'}
          onChange={e => void bridge.setUpdateConfig({ channel: e.target.value }).then(() => bridge.getUpdateStatus().then(setSt))}
        >
          <option value="beta">BETA (PRERELEASES)</option>
          <option value="stable">STABLE ONLY</option>
        </select>
      </div>
      {prog && prog.status !== 'idle' && (
        <div className="settingRow">
          <span>STATUS · {prog.status.toUpperCase()}</span>
          <span className="muted">
            {prog.percent}% {prog.bytesPerSecond ? `(${Math.round(prog.bytesPerSecond / 1024)} KB/s)` : ''}
            {prog.sha256Verified ? ' · SHA256 VERIFIED' : ''}
            {prog.error ? ` · ${prog.error}` : ''}
          </span>
        </div>
      )}
      {st?.lastBackup && (
        <div className="settingRow">
          <span>LAST PRE-UPDATE BACKUP</span>
          <span className="muted">{st.lastBackup.verified ? `${st.lastBackup.filesCopied.length} items verified` : 'Pending'}</span>
        </div>
      )}
      {rel?.notes && <pre style={{ maxHeight: 110, overflow: 'auto', whiteSpace: 'pre-wrap' }}>{rel.notes}</pre>}
      <div className="actions">
        <button className="smallButton px" disabled={busy} onClick={() => void check()}>CHECK FOR UPDATES</button>
        {rel?.updateAvailable && prog?.status !== 'ready' && prog?.status !== 'downloading' && (
          <button className="primary px" onClick={() => void bridge.downloadUpdate().catch(e => onStatus(String(e)))}>DOWNLOAD UPDATE</button>
        )}
        {prog?.status === 'downloading' && (
          <button className="smallButton px" onClick={() => void bridge.cancelUpdateDownload()}>CANCEL DOWNLOAD</button>
        )}
        {prog?.status === 'ready' && (
          <>
            <button className="primary px" onClick={() => void bridge.installUpdate('now')}>INSTALL &amp; RESTART</button>
            <button className="smallButton px" onClick={() => void bridge.installUpdate('on_close')}>INSTALL ON CLOSE</button>
          </>
        )}
        <button className="smallButton px" onClick={() => void bridge.createUpdateBackup().then(b => { onStatus(`BACKUP VERIFIED (${b.filesCopied.length} ITEMS)`); return bridge.getUpdateStatus().then(setSt); })}>
          CREATE BACKUP NOW
        </button>
      </div>
    </div>
  );
}

function HardwarePerformanceSection({ bridge, onStatus }: { bridge: Bridge; onStatus: (msg: string) => void }) {
  const [cfg, setCfg] = useState<{ mode: 'auto' | 'battery_saver' | 'balanced' | 'high_performance' | 'cpu_only'; hardwareAcceleration: boolean; autoAdjust: boolean; restartRequiredForAccel?: boolean }>({ mode: 'auto', hardwareAcceleration: true, autoAdjust: true });
  const [diag, setDiag] = useState<Awaited<ReturnType<Bridge['getHardwareDiagnostics']>> | null>(null);

  useEffect(() => {
    void bridge.getHardwareConfig().then(setCfg).catch(() => {});
  }, [bridge]);

  const refreshDiag = () => {
    void bridge.getHardwareDiagnostics().then(setDiag).catch(err => onStatus(`HW DIAG ERROR · ${String(err)}`));
  };

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div className="settingRow">
        <span>PERFORMANCE MODE</span>
        <select value={cfg.mode} onChange={e => void bridge.setHardwareConfig({ mode: e.target.value }).then(next => { setCfg(next); onStatus(`HARDWARE MODE: ${next.mode.toUpperCase()}`); })}>
          <option value="auto">AUTO (ADAPTIVE)</option>
          <option value="battery_saver">BATTERY SAVER (24 FPS)</option>
          <option value="balanced">BALANCED (30 FPS)</option>
          <option value="high_performance">HIGH PERFORMANCE (60 FPS)</option>
          <option value="cpu_only">CPU ONLY (SOFTWARE FALLBACK · RESTART)</option>
        </select>
      </div>
      <div className="settingRow">
        <span>HARDWARE ACCELERATION<small>Chromium GPU compositing (requires restart to toggle)</small></span>
        <input type="checkbox" checked={cfg.hardwareAcceleration} onChange={e => void bridge.setHardwareConfig({ hardwareAcceleration: e.target.checked }).then(setCfg)}/>
      </div>
      <div className="settingRow">
        <span>AUTO-ADJUST ON BATTERY / IDLE<small>Reduce target FPS automatically on battery</small></span>
        <input type="checkbox" checked={cfg.autoAdjust} onChange={e => void bridge.setHardwareConfig({ autoAdjust: e.target.checked }).then(setCfg)}/>
      </div>
      {cfg.restartRequiredForAccel && <p className="muted" style={{ color: 'var(--accent)' }}>Restart ULTRON to apply hardware acceleration / CPU-only backend change.</p>}
      <div className="actions">
        <button className="smallButton px" onClick={refreshDiag}>READ HARDWARE DIAGNOSTICS</button>
      </div>
      {diag && (
        <div style={{ display: 'grid', gap: 4 }}>
          <div className="settingRow"><span>CPU</span><span className="muted">{diag.cpuModel} ({diag.cpuCores} threads)</span></div>
          <div className="settingRow"><span>MEMORY</span><span className="muted">{diag.ramFreeGb} GB free / {diag.ramTotalGb} GB · Process RSS {diag.processRssMb} MB</span></div>
          <div className="settingRow"><span>GPU DEVICES</span><span className="muted">{diag.gpuDevices.length ? diag.gpuDevices.join(' · ') : 'Unavailable'}</span></div>
          <div className="settingRow"><span>GRAPHICS BACKEND</span><span className="muted">{diag.graphicsBackend}</span></div>
          <div className="settingRow"><span>ORB RENDERER &amp; FPS</span><span className="muted">{diag.activeRenderer.toUpperCase()} · {diag.currentFps} FPS · {diag.onBattery ? 'BATTERY' : 'AC POWER'}</span></div>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App/>);
