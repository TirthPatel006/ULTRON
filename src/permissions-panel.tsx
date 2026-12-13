import React, { useEffect, useState } from 'react';

export type PermissionEntry = {
  capability: string;
  label: string;
  description: string;
  routine: boolean;
  mode: 'not_configured' | 'allow_once' | 'always_allow' | 'ask_every_time' | 'denied';
  scope: string;
  updatedAt?: string;
  lastUsedAt?: string;
};

export type PermissionsBridge = {
  permissionsList(): Promise<{ configured: boolean; entries: PermissionEntry[] }>;
  permissionSet(capability: string, mode: string, scope?: string): Promise<PermissionEntry>;
  permissionsEnableRoutine(): Promise<PermissionEntry[]>;
  permissionsReset(): Promise<PermissionEntry[]>;
};

export function PermissionsPanel({ bridge }: { bridge: PermissionsBridge }) {
  const [entries, setEntries] = useState<PermissionEntry[]>([]);
  const [configured, setConfigured] = useState(false);
  const [status, setStatus] = useState('');

  const refresh = () => {
    void bridge.permissionsList().then(res => {
      setConfigured(res.configured);
      setEntries(res.entries);
    }).catch(err => setStatus(String(err)));
  };

  useEffect(() => { refresh(); }, [bridge]);

  async function enableRoutine() {
    try {
      const updated = await bridge.permissionsEnableRoutine();
      setEntries(updated);
      setConfigured(true);
      setStatus('All routine non-destructive permissions enabled.');
    } catch (err) {
      setStatus(String(err));
    }
  }

  async function resetAll() {
    try {
      const updated = await bridge.permissionsReset();
      setEntries(updated);
      setConfigured(false);
      setStatus('All permissions reset to Ask / Not Configured.');
    } catch (err) {
      setStatus(String(err));
    }
  }

  async function changeMode(capability: string, mode: string) {
    try {
      const updated = await bridge.permissionSet(capability, mode);
      setEntries(prev => prev.map(e => e.capability === capability ? updated : e));
      setConfigured(true);
    } catch (err) {
      setStatus(String(err));
    }
  }

  return (
    <div className="panel">
      <div className="sectionLabel">PERSISTENT PERMISSIONS ({configured ? 'CONFIGURED' : 'NOT CONFIGURED'})</div>
      <p className="muted">
        Grant routine permissions once so ULTRON does not prompt repeatedly during normal desktop, voice, and screen interactions. Destructive actions always require confirmation.
      </p>
      <div className="actions">
        <button className="primary px" onClick={() => void enableRoutine()}>ENABLE ALL ROUTINE PERMISSIONS</button>
        <button className="smallButton px" onClick={() => void resetAll()}>RESET PERMISSIONS</button>
      </div>
      {status && <p className="muted" style={{ color: 'var(--secondary-accent)' }}>{status}</p>}
      <div className="log">
        {entries.map(entry => (
          <div className="settingRow" key={entry.capability}>
            <span>
              {entry.label.toUpperCase()} {entry.routine ? '' : '· SENSITIVE'}
              <small>{entry.description} · Scope: {entry.scope}{entry.lastUsedAt ? ` · Last used: ${new Date(entry.lastUsedAt).toLocaleTimeString()}` : ''}</small>
            </span>
            <select
              aria-label={entry.label}
              value={entry.mode}
              onChange={event => void changeMode(entry.capability, event.target.value)}
            >
              <option value="not_configured">NOT CONFIGURED (ASK)</option>
              <option value="always_allow">ALWAYS ALLOW IN SCOPE</option>
              <option value="ask_every_time">ASK EVERY TIME</option>
              <option value="allow_once">ALLOW ONCE</option>
              <option value="denied">DENIED</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}
