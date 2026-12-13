import React, { useEffect, useRef, useState } from 'react';
import { createClassicOrbRenderer, createPixel2DRenderer, drawChamferedBeamBorderCanvas } from '../classic-orb.js';
import { GLOBAL_THEMES, type ThemePresetId } from './theme';

export type StudioAppearance = {
  appearanceMode?: 'classic';
  rendererMode?: '2d' | '3d';
  themePreset?: ThemePresetId;
  primaryColor?: string;
  secondaryColor?: string;
  highlightColor?: string;
  shadowColor?: string;
  glowColor?: string;
  eyeColor?: string;
  size: 'small' | 'default' | 'large';
  opacity: number;
  preset: 'classic' | 'cinematic' | 'energy' | 'minimal' | 'performance' | 'ultra_performance';
  particleDensity: number;
  pixelSize: number;
  coreBrightness: number;
  rotationSpeed: number;
  animationIntensity: number;
  audioReactivity: number;
  shapeMorphing: boolean;
  maxFps: number;
  glowIntensity: number;
  iceBlueAccent: boolean;
  reducedMotion: boolean;
  [k: string]: unknown;
};

const PREVIEW_STATES = ['idle', 'listening', 'thinking', 'speaking', 'acting', 'searching', 'success', 'error', 'sleeping'] as const;

export function AppearanceStudioPanel({
  appearance,
  transcriptCfg,
  onUpdateAppearance,
  onUpdateTranscript,
  onStatus
}: {
  appearance: StudioAppearance;
  transcriptCfg: Record<string, unknown>;
  onUpdateAppearance: (patch: Partial<StudioAppearance>) => void;
  onUpdateTranscript: (patch: Record<string, unknown>) => void;
  onStatus: (msg: string) => void;
}) {
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const borderPreviewRef = useRef<HTMLCanvasElement>(null);
  const [previewState, setPreviewState] = useState<string>('idle');

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;
    const engine = appearance.rendererMode === '2d' ? createPixel2DRenderer() : createClassicOrbRenderer();
    let raf = 0;
    let spin = 0;
    let last = performance.now();

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const t = now / 1000;
      const reduced = Boolean(appearance.reducedMotion);
      if (!reduced) spin += dt * (appearance.rotationSpeed || 1) * (previewState === 'thinking' ? 1.5 : 0.45);
      const simAudio = previewState === 'speaking' ? 0.35 + Math.abs(Math.sin(t * 7)) * 0.45 : 0;
      const simMic = previewState === 'listening' ? 0.25 + Math.abs(Math.sin(t * 5)) * 0.45 : 0;

      engine.renderFrame(ctx, canvas, {
        appearance,
        st: previewState,
        t,
        dt,
        spin,
        pointerX: 0,
        pointerY: 0,
        smoothMic: simMic,
        bands: { rms: simAudio, peak: simAudio * 1.1, low: simAudio * 0.8, mid: simAudio, high: simAudio * 0.6 },
        blinkOpen: 1,
        phase: 'shown',
        phaseProgress: 1,
        successPulse: previewState === 'success' ? (Math.sin(t * 4) * 0.5 + 0.5) : 0,
        interruptPulse: 0,
        reduced
      });

      const bc = borderPreviewRef.current;
      if (bc) {
        drawChamferedBeamBorderCanvas(bc, {
          enabled: transcriptCfg.borderAnimated !== false,
          beamColor: '#FFFFFF',
          accentColor: appearance.primaryColor || '#FF334F',
          rotationSeconds: Number(transcriptCfg.beamRotationSec ?? 8),
          beamLengthRatio: Number(transcriptCfg.beamLength ?? 0.10),
          thickness: Number(transcriptCfg.borderThickness ?? 1.6),
          glowIntensity: Number(transcriptCfg.beamGlow ?? 0.9),
          borderOpacity: Number(transcriptCfg.borderOpacity ?? 0.85),
          showDots: transcriptCfg.showDots !== false,
          phase: t,
          reducedMotion: reduced
        });
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [appearance, previewState, transcriptCfg]);

  const applyTheme = (id: ThemePresetId) => {
    if (id === 'custom') {
      onUpdateAppearance({ themePreset: 'custom' });
      return;
    }
    const found = GLOBAL_THEMES[id];
    onUpdateAppearance({
      appearanceMode: 'classic',
      themePreset: id,
      primaryColor: found.primary,
      secondaryColor: found.secondary,
      highlightColor: found.highlight,
      shadowColor: found.shadow,
      glowColor: found.primary,
      eyeColor: found.eye
    });
    onStatus(`THEME: ${found.label.toUpperCase()}`);
  };

  return (
    <div className="panel">
      <div className="sectionLabel">CLASSIC ULTRON ORB & GLOBAL THEME</div>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
        <div style={{ position: 'relative', width: 152, height: 152, background: 'var(--bg)', border: '1px solid var(--line-hi)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <canvas ref={previewCanvasRef} width={128} height={128} style={{ width: 136, height: 136, imageRendering: 'pixelated' }} />
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ position: 'relative', width: '100%', maxWidth: 340, height: 68, background: 'var(--panel)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
            <canvas ref={borderPreviewRef} width={340} height={68} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
            <span style={{ fontSize: 11, color: 'var(--ink)', zIndex: 1 }}>
              CHAMFERED HUD · {previewState.toUpperCase()}
            </span>
          </div>
          <div className="actions" style={{ marginBottom: 6 }}>
            <button
              className={'smallButton px' + ((appearance.rendererMode ?? '3d') === '2d' ? ' selected' : '')}
              onClick={() => { onUpdateAppearance({ rendererMode: '2d' }); onStatus('RENDERER: 2D PIXEL ORB'); }}
            >
              2D PIXEL ORB
            </button>
            <button
              className={'smallButton px' + ((appearance.rendererMode ?? '3d') === '3d' ? ' selected' : '')}
              onClick={() => { onUpdateAppearance({ rendererMode: '3d' }); onStatus('RENDERER: 3D CLASSIC ORB'); }}
            >
              3D CLASSIC ORB
            </button>
          </div>
          <div className="actions">
            {PREVIEW_STATES.map(st => (
              <button key={st} className={'smallButton px' + (previewState === st ? ' selected' : '')} onClick={() => setPreviewState(st)}>
                {st.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="sectionLabel">GLOBAL THEME PRESETS</div>
      <div className="actions">
        {(Object.keys(GLOBAL_THEMES) as Array<Exclude<ThemePresetId, 'custom'>>).map(id => (
          <button key={id} className={'smallButton px' + (appearance.themePreset === id ? ' selected' : '')} onClick={() => applyTheme(id)}>
            {GLOBAL_THEMES[id].label}
          </button>
        ))}
      </div>

      <div className="formGrid" style={{ marginTop: 8 }}>
        <label>PRIMARY PARTICLE COLOR
          <div className="inline">
            <input type="color" value={appearance.primaryColor || '#FF334F'} onChange={e => onUpdateAppearance({ themePreset: 'custom', primaryColor: e.target.value, glowColor: e.target.value })} />
            <input value={appearance.primaryColor || '#FF334F'} onChange={e => { if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onUpdateAppearance({ themePreset: 'custom', primaryColor: e.target.value, glowColor: e.target.value }); }} maxLength={7} />
          </div>
        </label>
        <label>CENTRAL EYE COLOR
          <div className="inline">
            <input type="color" value={appearance.eyeColor || '#FF334F'} onChange={e => onUpdateAppearance({ themePreset: 'custom', eyeColor: e.target.value })} />
            <input value={appearance.eyeColor || '#FF334F'} onChange={e => { if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onUpdateAppearance({ themePreset: 'custom', eyeColor: e.target.value }); }} maxLength={7} />
          </div>
        </label>
        <label>SECONDARY PARTICLE COLOR
          <div className="inline">
            <input type="color" value={appearance.secondaryColor || '#8DEBFF'} onChange={e => onUpdateAppearance({ themePreset: 'custom', secondaryColor: e.target.value })} />
            <input value={appearance.secondaryColor || '#8DEBFF'} onChange={e => { if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onUpdateAppearance({ themePreset: 'custom', secondaryColor: e.target.value }); }} maxLength={7} />
          </div>
        </label>
        <label>HIGHLIGHT COLOR
          <div className="inline">
            <input type="color" value={appearance.highlightColor || '#FF8997'} onChange={e => onUpdateAppearance({ themePreset: 'custom', highlightColor: e.target.value })} />
            <input value={appearance.highlightColor || '#FF8997'} onChange={e => { if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onUpdateAppearance({ themePreset: 'custom', highlightColor: e.target.value }); }} maxLength={7} />
          </div>
        </label>
      </div>

      <div className="sectionLabel" style={{ marginTop: 10 }}>CLASSIC ORB CONTROLS</div>
      <div className="settingRow"><span>ORB SIZE</span><select value={appearance.size} onChange={e => onUpdateAppearance({ size: e.target.value as StudioAppearance['size'] })}><option value="small">SMALL</option><option value="default">DEFAULT</option><option value="large">LARGE</option></select></div>
      <div className="settingRow"><span>PERFORMANCE PRESET</span><select value={appearance.preset} onChange={e => {
        const p = e.target.value as StudioAppearance['preset'];
        if (p === 'ultra_performance') onUpdateAppearance({ preset: p, particleDensity: 0.45, maxFps: 24, glowIntensity: 0.25 });
        else if (p === 'performance') onUpdateAppearance({ preset: p, particleDensity: 0.65, maxFps: 30, glowIntensity: 0.4 });
        else if (p === 'energy') onUpdateAppearance({ preset: p, particleDensity: 1.25, maxFps: 60, glowIntensity: 1.35 });
        else onUpdateAppearance({ preset: p, particleDensity: 1.0, maxFps: 45, glowIntensity: 1.0 });
      }}><option value="ultra_performance">ULTRA PERFORMANCE (24 FPS)</option><option value="performance">PERFORMANCE (30 FPS)</option><option value="cinematic">BALANCED (45 FPS)</option><option value="energy">HIGH QUALITY (60 FPS)</option></select></div>
      <div className="settingRow"><span>PARTICLE BRIGHTNESS / {Math.round(appearance.coreBrightness * 100)}%</span><input type="range" min="0.4" max="1.5" step="0.1" value={appearance.coreBrightness} onChange={e => onUpdateAppearance({ coreBrightness: Number(e.target.value) })} /></div>
      <div className="settingRow"><span>GLOW INTENSITY / {Math.round(appearance.glowIntensity * 100)}%</span><input type="range" min="0" max="2" step="0.1" value={appearance.glowIntensity} onChange={e => onUpdateAppearance({ glowIntensity: Number(e.target.value) })} /></div>
      <div className="settingRow"><span>ANIMATION SPEED / {appearance.rotationSpeed.toFixed(1)}x</span><input type="range" min="0.2" max="2.5" step="0.1" value={appearance.rotationSpeed} onChange={e => onUpdateAppearance({ rotationSpeed: Number(e.target.value) })} /></div>
      <div className="settingRow"><span>AUDIO REACTIVITY / {Math.round(appearance.audioReactivity * 100)}%</span><input type="range" min="0" max="2" step="0.1" value={appearance.audioReactivity} onChange={e => onUpdateAppearance({ audioReactivity: Number(e.target.value) })} /></div>

      <div className="sectionLabel" style={{ marginTop: 10 }}>TRANSCRIPT HUD & CLOCKWISE WHITE BEAM</div>
      <div className="settingRow"><span>ENABLE WHITE LIGHT BEAM</span><input type="checkbox" checked={transcriptCfg.borderAnimated !== false} onChange={e => onUpdateTranscript({ borderAnimated: e.target.checked })} /></div>
      <div className="settingRow"><span>ROTATION DURATION / {Number(transcriptCfg.beamRotationSec ?? 8)}s</span><input type="range" min="4" max="20" step="1" value={Number(transcriptCfg.beamRotationSec ?? 8)} onChange={e => onUpdateTranscript({ beamRotationSec: Number(e.target.value) })} /></div>
      <div className="settingRow"><span>BEAM LENGTH / {Math.round(Number(transcriptCfg.beamLength ?? 0.10) * 100)}%</span><input type="range" min="0.06" max="0.2" step="0.01" value={Number(transcriptCfg.beamLength ?? 0.10)} onChange={e => onUpdateTranscript({ beamLength: Number(e.target.value) })} /></div>
      <div className="settingRow"><span>BORDER THICKNESS / {Number(transcriptCfg.borderThickness ?? 1.6).toFixed(1)}px</span><input type="range" min="1" max="2.5" step="0.2" value={Number(transcriptCfg.borderThickness ?? 1.6)} onChange={e => onUpdateTranscript({ borderThickness: Number(e.target.value) })} /></div>
      <div className="settingRow"><span>GLOW INTENSITY / {Math.round(Number(transcriptCfg.beamGlow ?? 0.9) * 100)}%</span><input type="range" min="0" max="2" step="0.1" value={Number(transcriptCfg.beamGlow ?? 0.9)} onChange={e => onUpdateTranscript({ beamGlow: Number(e.target.value) })} /></div>
      <div className="settingRow"><span>BORDER OPACITY / {Math.round(Number(transcriptCfg.borderOpacity ?? 0.85) * 100)}%</span><input type="range" min="0.2" max="1" step="0.05" value={Number(transcriptCfg.borderOpacity ?? 0.85)} onChange={e => onUpdateTranscript({ borderOpacity: Number(e.target.value) })} /></div>
      <div className="settingRow"><span>DECORATIVE EXTERIOR DOTS</span><input type="checkbox" checked={transcriptCfg.showDots !== false} onChange={e => onUpdateTranscript({ showDots: e.target.checked })} /></div>

      <div className="actions" style={{ marginTop: 10 }}>
        <button className="smallButton px" onClick={() => {
          applyTheme('crimson');
          onUpdateAppearance({ size: 'default', preset: 'cinematic', particleDensity: 1, coreBrightness: 1, glowIntensity: 1, rotationSpeed: 1, audioReactivity: 1, reducedMotion: false });
          onUpdateTranscript({ borderAnimated: true, beamRotationSec: 8, beamLength: 0.10, borderThickness: 1.6, beamGlow: 0.9, borderOpacity: 0.85, showDots: true });
          onStatus('RESTORED CLASSIC ULTRON DEFAULTS');
        }}>RESTORE DEFAULTS</button>
      </div>
    </div>
  );
}
