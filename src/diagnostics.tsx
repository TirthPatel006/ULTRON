import React, { useEffect, useState } from 'react';

export type DiagnosticBridge = {
  geminiDiagnostic(kind: string, model: string): Promise<unknown>;
  diagnosticsRecent?(): Promise<{ path: string; lines: string[] }>;
};

export function GeminiDiagnostics({ bridge, model }: { bridge: DiagnosticBridge; model: string }) {
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Record<string, string>>({});
  const [logPath, setLogPath] = useState('');
  const [logs, setLogs] = useState<string[]>([]);

  const refreshLogs = () => {
    void bridge.diagnosticsRecent?.().then(res => {
      setLogPath(res.path);
      setLogs(res.lines);
    }).catch(() => {});
  };

  useEffect(() => { refreshLogs(); }, [bridge]);

  async function run(kind: string) {
    if (!model || busy) return;
    setBusy(true);
    try {
      const result = await bridge.geminiDiagnostic(kind, model);
      setResults(current => ({ ...current, [kind]: JSON.stringify(result) }));
    } catch (error) {
      setResults(current => ({ ...current, [kind]: String(error) }));
    } finally { setBusy(false); }
  }

  return (
    <div className="panel">
      <div className="sectionLabel">GEMINI LIVE DIAGNOSTICS</div>
      <p className="muted">Each button makes one small API request with the configured model. A compatible text and vision model is required.</p>
      {(['stream', 'structured', 'function', 'image'] as const).map(kind => (
        <div className="logLine" key={kind}>
          <button className="smallButton px" disabled={busy || !model} onClick={() => void run(kind)}>{kind.toUpperCase()}</button>
          <span>{results[kind]}</span>
        </div>
      ))}
      <div className="sectionLabel" style={{ marginTop: 10 }}>STARTUP & RUNTIME LOGS</div>
      <p className="muted">{logPath || 'Local sanitized startup log'}</p>
      <button className="smallButton px" onClick={refreshLogs}>REFRESH LOGS</button>
      <pre style={{ maxHeight: 160, overflow: 'auto', fontSize: 10 }}>{logs.length ? logs.join('\n') : 'No log entries recorded yet.'}</pre>
    </div>
  );
}
