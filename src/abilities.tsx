import React, { useEffect, useState } from 'react';
import { AgentPanel, type AgentBridge } from './agent';
import { IntegrationsPanel, type McpBridge } from './integrations';
import { RemindersPanel } from './panels';

export type ProviderOrigin = 'gemini' | 'claude' | 'openai' | 'community' | 'custom';
export type CompatibilityStatus = 'fully_compatible' | 'partially_compatible' | 'dependencies_required' | 'unsupported';

export type SkillSummary = {
  id: string;
  name: string;
  description: string;
  source: 'built-in' | 'workspace' | 'custom' | 'github' | 'local';
  providerOrigin: ProviderOrigin;
  category: string;
  license: string;
  publisher: string;
  compatibility: CompatibilityStatus;
  compatibilityNote: string;
  dependencies: string[];
  enabled: boolean;
  triggers: string[];
  permissions: string[];
  hasScripts: boolean;
  trustedScripts: boolean;
  filePath: string;
  origin?: string;
  updatedAt: string;
};

export type SkillDetail = SkillSummary & {
  instructions: string;
  rawMarkdown: string;
};

export type CatalogSkillEntry = {
  name: string;
  description: string;
  providerOrigin: ProviderOrigin;
  category: string;
  publisher: string;
  license: string;
  repo: string;
  sourceUrl: string;
  compatibility: CompatibilityStatus;
  compatibilityNote: string;
  dependencies: string[];
  permissions: string[];
};

export type SkillsBridge = AgentBridge & McpBridge & {
  listSkills(): Promise<SkillSummary[]>;
  refreshSkills(): Promise<SkillSummary[]>;
  getSkill(id: string): Promise<SkillDetail | null>;
  setSkillEnabled(id: string, enabled: boolean): Promise<SkillSummary[]>;
  setSkillTrusted(id: string, trusted: boolean): Promise<SkillSummary[]>;
  createSkill(payload: { name: string; description: string; instructions: string; triggers?: string[]; permissions?: string[]; category?: string; overwrite?: boolean }): Promise<SkillDetail>;
  importLocalSkill(sourcePath?: string): Promise<SkillDetail | null>;
  importGitHubSkill(repoOrUrl: string): Promise<SkillDetail>;
  updateSkill(id: string): Promise<SkillDetail>;
  discoverSkillsCatalog(opts?: { filter?: ProviderOrigin | 'all'; query?: string; refreshRemote?: boolean }): Promise<{ entries: CatalogSkillEntry[]; remoteStatus: 'cached' | 'live' | 'fallback' }>;
  deleteSkill(id: string): Promise<SkillSummary[]>;
};

const BUILTIN_CAPABILITIES = [
  { name: 'Computer Use', desc: 'UI Automation + DPI-aware mouse clicks, drags, scrolls, hotkeys & multi-step control.' },
  { name: 'Desktop Automation', desc: 'Dynamic Windows app discovery, launching, switching, closing & Save protection.' },
  { name: 'Document Generation & Writing', desc: 'Native PDF, DOCX, XLSX, PPTX creation plus direct streaming into Notepad/Word/VS Code.' },
  { name: 'Live Vision', desc: 'Real-time Gemini Live desktop understanding & HUD error annotations.' },
  { name: 'Coding', desc: 'Multi-function generation, debugging & workspace file editing.' },
  { name: 'File Management', desc: 'Authorized profile folder creation, writing, copying & verification.' },
  { name: 'Windows System Controls', desc: 'Native volume, brightness, power, window management & diagnostics.' },
  { name: 'MCP Integrations', desc: 'Connect Model Context Protocol servers for external tools.' }
];

const SOURCE_FILTERS: Array<{ id: ProviderOrigin | 'all'; label: string }> = [
  { id: 'all', label: 'All Skills' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'claude', label: 'Claude' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'community', label: 'Community' },
  { id: 'custom', label: 'Custom' }
];

function compatLabel(c: CompatibilityStatus): string {
  if (c === 'fully_compatible') return 'COMPATIBLE';
  if (c === 'partially_compatible') return 'PARTIAL';
  if (c === 'dependencies_required') return 'DEPS REQUIRED';
  return 'UNSUPPORTED';
}

export function AbilitiesPanel({
  bridge,
  model,
  onStatus
}: {
  bridge: SkillsBridge;
  model: string;
  onStatus?: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'built-in' | 'installed' | 'library'>('built-in');
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<SkillDetail | null>(null);
  const [sourceFilter, setSourceFilter] = useState<ProviderOrigin | 'all'>('all');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [catalog, setCatalog] = useState<CatalogSkillEntry[]>([]);
  const [remoteStatus, setRemoteStatus] = useState<'cached' | 'live' | 'fallback'>('fallback');
  const [githubInput, setGithubInput] = useState('');
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customTriggers, setCustomTriggers] = useState('');
  const [customInstructions, setCustomInstructions] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadSkills() {
    try {
      setSkills(await bridge.listSkills());
    } catch (err) {
      onStatus?.(`SKILLS ERROR · ${String(err)}`);
    }
  }

  async function loadCatalog(filter = sourceFilter, query = libraryQuery, refreshRemote = false) {
    try {
      const res = await bridge.discoverSkillsCatalog({ filter, query, refreshRemote });
      setCatalog(res.entries);
      setRemoteStatus(res.remoteStatus);
    } catch (err) {
      onStatus?.(`CATALOG ERROR · ${String(err)}`);
    }
  }

  useEffect(() => {
    void loadSkills();
  }, []);

  useEffect(() => {
    if (tab === 'library') {
      void loadCatalog(sourceFilter, libraryQuery, false);
    }
  }, [tab, sourceFilter, libraryQuery]);

  async function inspect(id: string) {
    setSelectedSkill(await bridge.getSkill(id));
  }

  async function importGitHub(urlOverride?: string) {
    const target = (urlOverride ?? githubInput).trim();
    if (!target) return;
    setBusy(true);
    try {
      const imported = await bridge.importGitHubSkill(target);
      setGithubInput('');
      await loadSkills();
      setTab('installed');
      setSelectedSkill(imported);
      onStatus?.(`IMPORTED SKILL: ${imported.name.toUpperCase()}`);
    } catch (err) {
      onStatus?.(`GITHUB IMPORT FAILED · ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function importLocal() {
    setBusy(true);
    try {
      const imported = await bridge.importLocalSkill();
      if (!imported) return;
      await loadSkills();
      setTab('installed');
      setSelectedSkill(imported);
      onStatus?.(`IMPORTED LOCAL SKILL: ${imported.name.toUpperCase()}`);
    } catch (err) {
      onStatus?.(`LOCAL IMPORT FAILED · ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function createCustom() {
    if (!customName.trim() || !customDesc.trim() || !customInstructions.trim()) return;
    setBusy(true);
    try {
      const created = await bridge.createSkill({
        name: customName.trim(),
        description: customDesc.trim(),
        triggers: customTriggers.split(',').map(s => s.trim()).filter(Boolean),
        instructions: customInstructions.trim()
      });
      setCustomName('');
      setCustomDesc('');
      setCustomTriggers('');
      setCustomInstructions('');
      await loadSkills();
      setTab('installed');
      setSelectedSkill(created);
      onStatus?.(`CREATED SKILL: ${created.name.toUpperCase()}`);
    } catch (err) {
      onStatus?.(`CREATE SKILL FAILED · ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  const customInstalled = skills.filter(s => s.providerOrigin === 'custom');

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="panel">
        <div className="tabBar">
          <button className={'smallButton px' + (tab === 'built-in' ? ' selected' : '')} onClick={() => setTab('built-in')}>BUILT-IN</button>
          <button className={'smallButton px' + (tab === 'installed' ? ' selected' : '')} onClick={() => setTab('installed')}>
            INSTALLED SKILLS ({skills.filter(s => s.enabled).length}/{skills.length})
          </button>
          <button className={'smallButton px' + (tab === 'library' ? ' selected' : '')} onClick={() => setTab('library')}>SKILL LIBRARY</button>
        </div>
      </div>

      {tab === 'built-in' && (
        <>
          <div className="panel">
            <div className="sectionLabel">CORE ULTRON ABILITIES</div>
            {BUILTIN_CAPABILITIES.map(cap => (
              <div className="settingRow" key={cap.name}>
                <span>{cap.name.toUpperCase()}<small>{cap.desc}</small></span>
                <span className="versionTag">ACTIVE</span>
              </div>
            ))}
          </div>
          <details className="panel">
            <summary className="sectionLabel" style={{ cursor: 'pointer' }}>MODEL DIRECTED AGENT &amp; TOOLS</summary>
            <div style={{ marginTop: 8 }}><AgentPanel bridge={bridge} model={model}/></div>
          </details>
          <details className="panel">
            <summary className="sectionLabel" style={{ cursor: 'pointer' }}>MCP INTEGRATIONS</summary>
            <div style={{ marginTop: 8 }}><IntegrationsPanel bridge={bridge}/></div>
          </details>
          <details className="panel">
            <summary className="sectionLabel" style={{ cursor: 'pointer' }}>REMINDERS</summary>
            <div style={{ marginTop: 8 }}><RemindersPanel/></div>
          </details>
        </>
      )}

      {tab === 'installed' && (
        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="sectionLabel">INSTALLED AGENT SKILLS (SKILL.MD)</div>
            <button className="smallButton px" onClick={() => void bridge.refreshSkills().then(setSkills)}>REFRESH</button>
          </div>
          {skills.length === 0 && <p className="muted">No skills found.</p>}
          {skills.map(skill => (
            <div className="settingRow" key={skill.id}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong>{skill.name.toUpperCase()}</strong>{' '}
                <span className="versionTag">{skill.providerOrigin.toUpperCase()}</span>{' '}
                <span className="versionTag">{compatLabel(skill.compatibility)}</span>
                {skill.hasScripts && !skill.trustedScripts && <span className="versionTag">SCRIPTS LOCKED</span>}
                <small>{skill.description} · License: {skill.license} · Publisher: {skill.publisher}</small>
              </span>
              <div className="actions" style={{ flexShrink: 0 }}>
                <button className="smallButton px" onClick={() => void inspect(skill.id)}>INSPECT</button>
                {skill.source === 'github' && (
                  <button className="smallButton px" disabled={busy} onClick={() => void bridge.updateSkill(skill.id).then(() => loadSkills())}>UPDATE</button>
                )}
                <button
                  className={'smallButton px' + (skill.enabled ? ' selected' : '')}
                  onClick={() => void bridge.setSkillEnabled(skill.id, !skill.enabled).then(setSkills)}
                >
                  {skill.enabled ? 'ENABLED' : 'DISABLED'}
                </button>
                {skill.source !== 'built-in' && skill.source !== 'workspace' && (
                  <button className="smallButton px" onClick={() => void bridge.deleteSkill(skill.id).then(list => { setSkills(list); if (selectedSkill?.id === skill.id) setSelectedSkill(null); })}>
                    UNINSTALL
                  </button>
                )}
              </div>
            </div>
          ))}
          {selectedSkill && (
            <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="sectionLabel">SKILL INSPECTOR · {selectedSkill.name.toUpperCase()}</div>
                <button className="smallButton px" onClick={() => setSelectedSkill(null)}>CLOSE</button>
              </div>
              <p className="muted">
                Origin: {selectedSkill.providerOrigin.toUpperCase()} · Category: {selectedSkill.category} · {selectedSkill.compatibilityNote}
              </p>
              {selectedSkill.triggers.length > 0 && <p className="muted">Triggers: {selectedSkill.triggers.join(', ')}</p>}
              {selectedSkill.permissions.length > 0 && <p className="muted">Permissions: {selectedSkill.permissions.join(', ')}</p>}
              {selectedSkill.hasScripts && (
                <div className="settingRow">
                  <span>TRUST SKILL SCRIPTS<small>Explicit opt-in required for non-built-in scripts</small></span>
                  <input
                    type="checkbox"
                    checked={selectedSkill.trustedScripts}
                    onChange={e => void bridge.setSkillTrusted(selectedSkill.id, e.target.checked).then(list => { setSkills(list); void inspect(selectedSkill.id); })}
                  />
                </div>
              )}
              <pre style={{ maxHeight: 220, overflow: 'auto', whiteSpace: 'pre-wrap' }}>{selectedSkill.instructions}</pre>
            </div>
          )}
        </div>
      )}

      {tab === 'library' && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="panel">
            <div className="sectionLabel">UNIVERSAL CROSS-PROVIDER SKILL LIBRARY</div>
            <p className="muted">
              Open-standard SKILL.md discovery across Gemini, Claude, OpenAI, and Community repositories (including geminiskill.org directory: {remoteStatus.toUpperCase()}).
            </p>
            <div className="actions" style={{ marginBottom: 8 }}>
              {SOURCE_FILTERS.map(f => (
                <button
                  key={f.id}
                  className={'smallButton px' + (sourceFilter === f.id ? ' selected' : '')}
                  onClick={() => setSourceFilter(f.id)}
                >
                  {f.label.toUpperCase()}
                </button>
              ))}
              <button className="smallButton px" onClick={() => void loadCatalog(sourceFilter, libraryQuery, true)}>SYNC DIRECTORY</button>
            </div>
            <div className="inline" style={{ marginBottom: 10 }}>
              <input
                value={libraryQuery}
                onChange={e => setLibraryQuery(e.target.value)}
                placeholder="Search skills by name, category, or publisher..."
              />
            </div>

            {sourceFilter === 'custom' ? (
              customInstalled.length === 0 ? <p className="muted">No custom skills created yet. Use the creator below.</p> : customInstalled.map(sk => (
                <div className="settingRow" key={sk.id}>
                  <span>{sk.name.toUpperCase()}<small>{sk.description}</small></span>
                  <button className="smallButton px" onClick={() => { setTab('installed'); void inspect(sk.id); }}>OPEN</button>
                </div>
              ))
            ) : (
              catalog.map(entry => (
                <div className="settingRow" key={`${entry.providerOrigin}-${entry.name}`}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <strong>{entry.name.toUpperCase()}</strong>{' '}
                    <span className="versionTag">{entry.providerOrigin.toUpperCase()}</span>{' '}
                    <span className="versionTag">{compatLabel(entry.compatibility)}</span>
                    <small>
                      {entry.description} · {entry.category} · {entry.publisher} · {entry.license}
                      {entry.dependencies.length ? ` · Deps: ${entry.dependencies.join(', ')}` : ''}
                    </small>
                  </span>
                  <button className="smallButton px" disabled={busy} onClick={() => void importGitHub(entry.repo)}>INSTALL</button>
                </div>
              ))
            )}
          </div>

          <div className="panel">
            <div className="sectionLabel">IMPORT FROM GITHUB OR LOCAL SKILL.MD</div>
            <div className="inline">
              <input
                value={githubInput}
                onChange={e => setGithubInput(e.target.value)}
                placeholder="https://github.com/owner/repo or owner/repo/path"
              />
              <button className="primary px" disabled={busy || !githubInput.trim()} onClick={() => void importGitHub()}>
                IMPORT GITHUB
              </button>
              <button className="smallButton px" disabled={busy} onClick={() => void importLocal()}>
                IMPORT LOCAL
              </button>
            </div>
          </div>

          <div className="panel">
            <div className="sectionLabel">CREATE CUSTOM SKILL</div>
            <div className="formGrid">
              <label>SKILL NAME<input value={customName} onChange={e => setCustomName(e.target.value)} placeholder="e.g. ielts-prep"/></label>
              <label>TRIGGERS (COMMA SEPARATED)<input value={customTriggers} onChange={e => setCustomTriggers(e.target.value)} placeholder="ielts, speaking practice"/></label>
              <label style={{ gridColumn: '1 / -1' }}>DESCRIPTION<input value={customDesc} onChange={e => setCustomDesc(e.target.value)} placeholder="What this skill helps ULTRON do"/></label>
              <label style={{ gridColumn: '1 / -1' }}>INSTRUCTIONS (MARKDOWN)<textarea rows={4} value={customInstructions} onChange={e => setCustomInstructions(e.target.value)} placeholder="Step-by-step instructions ULTRON follows when this skill activates..."/></label>
            </div>
            <button
              className="primary px"
              disabled={busy || !customName.trim() || !customDesc.trim() || !customInstructions.trim()}
              onClick={() => void createCustom()}
            >
              SAVE CUSTOM SKILL
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
