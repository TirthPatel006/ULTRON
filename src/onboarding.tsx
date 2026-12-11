import React, { useEffect, useRef, useState } from 'react';
import ultronLogo from './assets/ultron-logo.png';

export type OnboardingSettings = {
  provider: 'Gemini' | 'OpenAI' | 'Anthropic' | 'OpenRouter' | 'Groq' | 'DeepSeek' | 'xAI' | 'Custom';
  model: string;
  appearance?: 'terminal' | 'compact';
  voiceEnabled?: boolean;
  memoryEnabled?: boolean;
  onboardingComplete?: boolean;
  shortcuts?: { voice: string; input: string; screen: string; companion: string; cancel: string };
};

const providers: OnboardingSettings['provider'][] = ['Gemini', 'OpenAI', 'Anthropic', 'OpenRouter', 'Groq', 'DeepSeek', 'xAI', 'Custom'];
const steps = ['WELCOME', 'CONNECT AI', 'MODEL', 'REPLIES', 'PERMISSIONS', 'SHORTCUTS', 'MEMORY'] as const;
const quips = ['I’m ULTRON.', 'Connect a cloud brain.', 'Choose a model.', 'Your voice, your choice.', 'You stay in control.', 'Call me from anywhere.', 'I’ll remember what you save.'];
const defaults = { voice: 'Control+Shift+V', input: 'Control+Shift+I', screen: 'Control+Shift+G', companion: 'Control+Shift+S', cancel: 'Control+Shift+Escape' };

function StageCore({ step }: { step: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [spoken, setSpoken] = useState('');
  useEffect(() => {
    const text = quips[step];
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { setSpoken(text); return; }
    setSpoken('');
    let index = 0;
    const timer = window.setInterval(() => {
      index = Math.min(text.length, index + 1);
      setSpoken(text.slice(0, index));
      if (index === text.length) clearInterval(timer);
    }, 1000 / 42);
    return () => clearInterval(timer);
  }, [step]);
  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext('2d');
    if (!surface || !context) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const density = Math.min(devicePixelRatio || 1, 2);
    surface.width = Math.round(220 * density);
    surface.height = Math.round(220 * density);
    context.setTransform(density, 0, 0, density, 0, 0);
    let frame = 0;
    let raf = 0;
    let pointerX = 0;
    let pointerY = 0;
    const point = (event: PointerEvent) => {
      const rect = surface.getBoundingClientRect();
      pointerX = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / (rect.width / 2)));
      pointerY = Math.max(-1, Math.min(1, (event.clientY - rect.top - rect.height / 2) / (rect.height / 2)));
    };
    window.addEventListener('pointermove', point, { passive: true });
    const render = () => {
      context.clearRect(0, 0, 220, 220);
      const angle = reduced ? 0 : frame * 0.006;
      for (let i = 0; i < 260; i++) {
        const u = (i + 0.5) / 260;
        const latitude = Math.acos(1 - 2 * u);
        const longitude = i * 2.39996323 + angle;
        const x3 = Math.sin(latitude) * Math.cos(longitude);
        const y3 = Math.cos(latitude);
        const z3 = Math.sin(latitude) * Math.sin(longitude);
        const depth = (z3 + 1) / 2;
        const x = Math.round(110 + x3 * 69 + pointerX * 4 * depth);
        const y = Math.round(106 + y3 * 69 + pointerY * 4 * depth + (reduced ? 0 : Math.sin(frame * 0.025 + i * 0.09) * 1.5));
        context.fillStyle = i % 13 === 0 ? `rgba(141,235,255,${0.35 + depth * 0.55})` : `rgba(255,${Math.round(40 + depth * 84)},${Math.round(70 + depth * 80)},${0.22 + depth * 0.68})`;
        const pixel = depth > 0.42 ? 3 : 2;
        context.fillRect(x, y, pixel, pixel);
      }
      frame++;
      if (!reduced) raf = requestAnimationFrame(render);
    };
    render();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', point); };
  }, []);
  return <aside className="ultron-setup-stage" aria-label="ULTRON companion preview">
    <div className="ultron-setup-bubble" aria-live="polite">{spoken}<span className="ultron-setup-bubble-tail"/></div>
    <canvas ref={canvas} width={220} height={220} className="ultron-setup-core" aria-hidden="true"/>
    <div className="ultron-setup-pad" aria-hidden="true"/>
    <span className="ultron-setup-stage-label"><i className="ultron-setup-led"/> COMPANION ONLINE</span>
  </aside>;
}

export function OnboardingWizard({ settings, keySaved, onChange, onSaveKey, onFinish }: {
  settings: OnboardingSettings;
  keySaved: boolean;
  onChange: (patch: Partial<OnboardingSettings>) => void;
  onSaveKey: (key: string) => Promise<void>;
  onFinish: () => void;
}) {
  const [step, setStep] = useState(0);
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [routineEnabled, setRoutineEnabled] = useState(false);
  const [shortcutErrors, setShortcutErrors] = useState<Record<string, string>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [step]);
  const next = () => step === steps.length - 1 ? onFinish() : setStep(step + 1);
  return <div className="ultron-setup" role="dialog" aria-label="ULTRON setup wizard">
    <StageCore step={step}/>
    <div className="ultron-setup-panel">
      <header className="ultron-setup-top"><ol className="ultron-setup-progress" aria-label="Setup progress">{steps.map((name, index) => <li key={name} aria-label={name} className={index < step ? 'done' : index === step ? 'current' : ''} aria-current={index === step ? 'step' : undefined}/>)}</ol><span>SETUP / {String(step + 1).padStart(2, '0')}</span></header>
      <section key={step} className="ultron-setup-step" aria-labelledby="setup-title">
        <h2 ref={heading} tabIndex={-1} id="setup-title">{[
          'Hi, I’m ULTRON.', 'Give me a brain.', 'Choose your model.', 'How should I reply?', 'You stay in control.', 'Your shortcuts.', 'Your second brain.'
        ][step]}</h2>
        {step === 0 && <><p className="ultron-setup-lead">I live on your desktop, help with your work and keep you on track. Setup takes a minute.</p><div className="ultron-setup-frame ultron-setup-group"><div className="ultron-setup-row"><span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><img src={ultronLogo} alt="ULTRON logo" width={36} height={36} style={{ imageRendering: 'pixelated' }}/><span><strong>My look</strong><small>Crimson LED companion and compact terminal panel.</small></span></span><span className="ultron-setup-ok"><i className="ultron-setup-led"/> ULTRON</span></div><div className="ultron-setup-row"><span><strong>Panel density</strong><small>Change it later in Settings.</small></span><div className="ultron-setup-picks" role="radiogroup" aria-label="Panel density">{(['terminal', 'compact'] as const).map(value => <button key={value} className="ultron-setup-frame ultron-setup-pick" role="radio" aria-checked={(settings.appearance ?? 'terminal') === value} onClick={() => onChange({ appearance: value })}>{value.toUpperCase()}</button>)}</div></div></div></>}
        {step === 1 && <><p className="ultron-setup-lead">Choose a cloud AI provider. Keys are encrypted by Windows and kept on this computer.</p><div className="ultron-setup-providers" role="radiogroup" aria-label="Cloud provider">{providers.map(provider => <button key={provider} className="ultron-setup-frame ultron-setup-provider" role="radio" aria-checked={settings.provider === provider} onClick={() => onChange({ provider, model: '' })}><span>{provider}</span><i className="ultron-setup-led"/></button>)}</div><div className="ultron-setup-key"><label htmlFor="ultron-key">API KEY {keySaved && <em>STORED</em>}</label><div className="ultron-setup-inline"><span className="ultron-setup-frame ultron-setup-field"><input id="ultron-key" type="password" autoComplete="off" maxLength={1000} value={key} onChange={event => setKey(event.target.value)} placeholder={keySaved ? 'Existing key remains saved' : 'Paste API key'}/></span><button className="ultron-setup-frame ultron-setup-button" disabled={!key.trim() || saving} onClick={async () => { setSaving(true); try { await onSaveKey(key); setKey(''); setError(''); } catch (cause) { setError(String(cause)); } finally { setSaving(false); } }}>SAVE</button></div></div><p className="ultron-setup-note">Messages and approved screenshots go to the provider you select.</p></>}
        {step === 2 && <><p className="ultron-setup-lead">Enter a model identifier offered by {settings.provider}. You can change it later in Model settings.</p><label className="ultron-setup-label" htmlFor="ultron-model">MODEL ID</label><span className="ultron-setup-frame ultron-setup-field"><input id="ultron-model" value={settings.model} onChange={event => onChange({ model: event.target.value })} placeholder="Select or enter model ID"/></span><p className="ultron-setup-note">Use the Model page to discover currently available models.</p></>}
        {step === 3 && <><p className="ultron-setup-lead">Text appears in the panel. Gemini Live can also speak when you hold the talk button.</p><div className="ultron-setup-frame ultron-setup-row"><span><strong>Voice controls</strong><small>Push to talk. Microphone permission is requested when used.</small></span><button className="ultron-setup-frame ultron-setup-switch" role="switch" aria-checked={settings.voiceEnabled ?? true} aria-label="Enable voice controls" onClick={() => onChange({ voiceEnabled: !(settings.voiceEnabled ?? true) })}><i/></button></div><p className="ultron-setup-note">Always-on listening is off.</p></>}
        {step === 4 && <><p className="ultron-setup-lead">Grant routine permissions once so ULTRON works smoothly without repeated prompts, or keep Ask First. Destructive actions always confirm.</p><div className="ultron-setup-permissions">{[['MICROPHONE & AUDIO','Voice capture, playback, and local sound effects.'],['SCREEN INTELLIGENCE','On-demand screen capture and Gemini visual analysis.'],['APP & DESKTOP CONTROL','Discover/launch apps, focus windows, type, and click controls.'],['MEMORY & REMINDERS','Save facts/notes locally and deliver reminders.']].map(([title, description]) => <div className="ultron-setup-frame ultron-setup-row" key={title}><span><strong>{title}</strong><small>{description}</small></span><span className="ultron-setup-pending">{routineEnabled ? 'ALLOWED' : 'ASK FIRST'}</span></div>)}</div><button className="ultron-setup-frame ultron-setup-button" style={{ marginTop: 8 }} onClick={() => void window.ultron.permissionsEnableRoutine().then(() => setRoutineEnabled(true)).catch(cause => setError(String(cause)))}>{routineEnabled ? 'ROUTINE PERMISSIONS ENABLED' : 'ENABLE ALL ROUTINE PERMISSIONS'}</button></>}
        {step === 5 && <><p className="ultron-setup-lead">These shortcuts work from anywhere. A conflicting key combination will be reported.</p><div className="ultron-setup-shortcuts">{(['voice','input','screen','companion','cancel'] as const).map(name => <label className="ultron-setup-row" key={name}><span><strong>{name.toUpperCase()}</strong><small>{shortcutErrors[name] ?? (name === 'cancel' ? 'Emergency stop' : 'Global shortcut')}</small></span><span className="ultron-setup-frame ultron-setup-field"><input aria-label={`${name} shortcut`} value={settings.shortcuts?.[name] ?? defaults[name]} onChange={event => onChange({ shortcuts: { ...defaults, ...settings.shortcuts, [name]: event.target.value } })}/></span></label>)}</div><button className="ultron-setup-link" onClick={async () => { try { setShortcutErrors(await window.ultron.shortcutStatus()); setError(''); } catch (cause) { setError(String(cause)); } }}>CHECK SHORTCUTS</button></>}
        {step === 6 && <><p className="ultron-setup-lead">Facts and notes stay in local SQLite. Relevant saved material can help answer your questions.</p><div className="ultron-setup-frame ultron-setup-row"><span><strong>Use saved memory</strong><small>Relevant facts and notes may be included in text answers.</small></span><button className="ultron-setup-frame ultron-setup-switch" role="switch" aria-checked={settings.memoryEnabled ?? true} aria-label="Use saved memory" onClick={() => onChange({ memoryEnabled: !(settings.memoryEnabled ?? true) })}><i/></button></div><p className="ultron-setup-note">You can edit, search, import and export saved material later.</p></>}
        {error && <p className="ultron-setup-error" role="alert">{error}</p>}
      </section>
      <footer className="ultron-setup-footer"><button className="ultron-setup-link" disabled={step === 0} onClick={() => setStep(step - 1)}>BACK</button><span/><button className="ultron-setup-frame ultron-setup-button ultron-setup-primary" disabled={step === 2 && !settings.model.trim()} onClick={next}>{step === steps.length - 1 ? 'FINISH SETUP' : step === 0 ? 'LET’S GO' : 'CONTINUE'}</button></footer>
    </div>
  </div>;
}
