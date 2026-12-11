import React, { useEffect, useState } from 'react';

type ScreenDiagnosticEntry = {
  at: string;
  stage: string;
  ok: boolean;
  sourceId?: string;
  dimensions?: string;
  mimeType?: string;
  bytes?: number;
  model?: string;
  latencyMs?: number;
  activeApp?: string;
  detail?: string;
};

export type ScreenBridge = {
  screenSources(): Promise<{ id: string; name: string }[]>;
  analyzeScreen(input: unknown): Promise<string>;
  locateOnScreen(input: unknown): Promise<{ explanation: string; confidence: number; highlighted: boolean; label: string }>;
  screenDiagnostics?(): Promise<{ sharing: { active: boolean; framesSent: number }; entries: ScreenDiagnosticEntry[] }>;
  startScreenSharing?(): Promise<{ active: boolean; framesSent: number }>;
  stopScreenSharing?(): Promise<{ active: boolean; framesSent: number }>;
};

export function ScreenPanel({ bridge, model }: { bridge: ScreenBridge; model: string }) {
  const [sources, setSources] = useState<{ id: string; name: string }[]>([]);
  const [selected, setSelected] = useState('');
  const [question, setQuestion] = useState('What is visible on this screen?');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState<{ active: boolean; framesSent: number }>({ active: false, framesSent: 0 });
  const [diagEntries, setDiagEntries] = useState<ScreenDiagnosticEntry[]>([]);

  const refreshDiag = () => {
    void bridge.screenDiagnostics?.().then(res => {
      setSharing(res.sharing);
      setDiagEntries(res.entries);
    }).catch(() => {});
  };

  useEffect(() => {
    bridge.screenSources().then(setSources).catch(error => setResult(String(error)));
    refreshDiag();
  }, [bridge]);

  async function analyze() {
    if (!selected || !model) { setResult('Select a source and configure a Gemini model.'); return; }
    setBusy(true);
    try { setResult(await bridge.analyzeScreen({ sourceId: selected, question, model })); }
    catch (error) { setResult(String(error)); }
    finally { setBusy(false); refreshDiag(); }
  }

  async function locate() {
    if (!selected || !model) { setResult('Select a source and configure a Gemini model.'); return; }
    setBusy(true);
    try {
      const found = await bridge.locateOnScreen({ sourceId: selected, question, model });
      setResult(`${found.explanation}\nConfidence: ${Math.round(found.confidence * 100)}%${found.highlighted ? ' · Highlight shown' : ' · No precise highlight'}`);
    } catch (error) { setResult(String(error)); }
    finally { setBusy(false); refreshDiag(); }
  }

  async function readText() {
    if (!selected || !model) { setResult('Select a source and configure a Gemini model.'); return; }
    setBusy(true);
    try { setResult(await bridge.analyzeScreen({ sourceId: selected, question: 'Transcribe all clearly readable text in this image, preserving line breaks. Do not invent unreadable text.', model })); }
    catch (error) { setResult(String(error)); }
    finally { setBusy(false); refreshDiag(); }
  }

  return (
    <div className="panel">
      <div className="sectionLabel">SCREEN INTELLIGENCE</div>
      <p className="muted">Ask ULTRON about your screen directly from the floating companion, or test capture and live sharing here.</p>
      <label>SOURCE<select value={selected} onChange={event => setSelected(event.target.value)}><option value="">SELECT SCREEN OR WINDOW</option>{sources.map(source => <option value={source.id} key={source.id}>{source.name}</option>)}</select></label>
      <label>QUESTION<input value={question} onChange={event => setQuestion(event.target.value)} /></label>
      <div className="actions">
        <button className="primary px" disabled={busy} onClick={() => void analyze()}>CAPTURE AND ANALYZE</button>
        <button className="smallButton px" disabled={busy} onClick={() => void locate()}>FIND AND HIGHLIGHT</button>
        <button className="smallButton px" disabled={busy} onClick={() => void readText()}>READ TEXT (OCR)</button>
        <button className="smallButton px" onClick={() => void (sharing.active ? bridge.stopScreenSharing?.() : bridge.startScreenSharing?.())?.then(setSharing).catch(err => setResult(String(err)))}>
          {sharing.active ? `STOP LIVE SHARING (${sharing.framesSent})` : 'START LIVE SHARING'}
        </button>
      </div>
      {result && <p style={{ whiteSpace: 'pre-wrap' }}>{result}</p>}
      <div className="sectionLabel" style={{ marginTop: 10 }}>SCREEN PIPELINE DIAGNOSTICS ({sharing.active ? 'SHARING ACTIVE' : 'ON-DEMAND'})</div>
      <button className="smallButton px" onClick={refreshDiag}>REFRESH DIAGNOSTICS</button>
      <pre style={{ maxHeight: 140, overflow: 'auto', fontSize: 10 }}>
        {diagEntries.length
          ? diagEntries.map(e => `${e.at} [${e.stage.toUpperCase()}] ${e.ok ? 'OK' : 'FAIL'} ${e.dimensions ?? ''} ${e.bytes ? `${e.bytes}B` : ''} ${e.model ?? ''} ${e.latencyMs ? `${e.latencyMs}ms` : ''} ${e.activeApp ?? ''} ${e.detail ?? ''}`).join('\n')
          : 'No screen captures recorded yet.'}
      </pre>
    </div>
  );
}
