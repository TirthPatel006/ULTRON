import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('ultron', {
  load: () => ipcRenderer.invoke('settings:load'),
  save: (settings: unknown) => ipcRenderer.invoke('settings:save', settings),
  setCredential: (provider: string, key: string) => ipcRenderer.invoke('credential:set', provider, key),
  credentialStatus: (provider: string) => ipcRenderer.invoke('credential:status', provider),
  models: (provider: string, endpoint?: string) => ipcRenderer.invoke('provider:models', provider, endpoint),
  geminiDiagnostic: (kind: string, model: string) => ipcRenderer.invoke('gemini:diagnostic', { kind, model }),
  chat: (input: unknown) => ipcRenderer.invoke('provider:chat', input),
  screenSources: () => ipcRenderer.invoke('screen:sources'),
  analyzeScreen: (input: unknown) => ipcRenderer.invoke('screen:analyze', input),
  locateOnScreen: (input: unknown) => ipcRenderer.invoke('screen:locate', input),
  listMemories: () => ipcRenderer.invoke('memory:list'),
  addMemory: (content: string) => ipcRenderer.invoke('memory:add', content),
  searchMemories: (query: string) => ipcRenderer.invoke('memory:search', query),
  editMemory: (id: number, content: string) => ipcRenderer.invoke('memory:edit', id, content),
  deleteMemory: (id: number) => ipcRenderer.invoke('memory:delete', id),
  searchConversations: (query: string) => ipcRenderer.invoke('conversation:search', query),
  listNotes: () => ipcRenderer.invoke('notes:list'),
  searchNotes: (query: string) => ipcRenderer.invoke('notes:search', query),
  addNote: (note: { title: string; content: string }) => ipcRenderer.invoke('notes:add', note),
  editNote: (id: number, note: { title: string; content: string }) => ipcRenderer.invoke('notes:edit', id, note),
  deleteNote: (id: number) => ipcRenderer.invoke('notes:delete', id),
  importNote: () => ipcRenderer.invoke('notes:import'),
  exportData: () => ipcRenderer.invoke('data:export'),
  listReminders: () => ipcRenderer.invoke('reminder:list'),
  addReminder: (value: unknown) => ipcRenderer.invoke('reminder:add', value),
  cancelReminder: (id: string) => ipcRenderer.invoke('reminder:cancel', id),
  pauseReminder: (id: string, paused: boolean) => ipcRenderer.invoke('reminder:pause', id, paused),
  getAutostart: () => ipcRenderer.invoke('general:get-autostart'),
  setAutostart: (enabled: boolean) => ipcRenderer.invoke('general:set-autostart', enabled),
  exportSecondBrainMarkdown: () => ipcRenderer.invoke('second-brain:export-markdown'),
  diagnosticsRecent: () => ipcRenderer.invoke('diagnostics:recent'),
  connectMcp: (config: unknown) => ipcRenderer.invoke('mcp:connect', config),
  mcpTools: (id: string) => ipcRenderer.invoke('mcp:tools', id),
  callMcp: (id: string, name: string, args: Record<string, unknown>) => ipcRenderer.invoke('mcp:call', id, name, args),
  disconnectMcp: (id: string) => ipcRenderer.invoke('mcp:disconnect', id),
  savedMcp: () => ipcRenderer.invoke('mcp:saved'),
  forgetMcp: (id: string) => ipcRenderer.invoke('mcp:forget', id),
  listAiJobs: () => ipcRenderer.invoke('ai-job:list'),
  addAiJob: (value: unknown) => ipcRenderer.invoke('ai-job:add', value),
  cancelAiJob: (id: string) => ipcRenderer.invoke('ai-job:cancel', id),
  aiJobHistory: () => ipcRenderer.invoke('ai-job:history'),
  runAgent: (calls: unknown) => ipcRenderer.invoke('agent:run', calls),
  askAgent: (prompt: string, model: string) => ipcRenderer.invoke('agent:ask', { prompt, model }),
  cancelAgent: () => ipcRenderer.invoke('agent:cancel'),
  agentHistory: () => ipcRenderer.invoke('agent:history'),
  showAnnotations: (shapes: unknown) => ipcRenderer.invoke('annotation:show', shapes),
  clearAnnotations: () => ipcRenderer.invoke('annotation:clear'),
  startVoice: (input: unknown) => ipcRenderer.invoke('voice:start', input),
  sendVoiceAudio: (input: unknown) => ipcRenderer.invoke('voice:audio', input),
  endVoiceSpeech: () => ipcRenderer.invoke('voice:end-speech'),
  interruptVoice: () => ipcRenderer.invoke('voice:interrupt'),
  stopVoice: () => ipcRenderer.invoke('voice:stop'),
  toggleVoice: () => ipcRenderer.invoke('voice:toggle'),
  getVoiceConfig: () => ipcRenderer.invoke('voice:config:get'),
  setVoiceConfig: (patch: unknown) => ipcRenderer.invoke('voice:config:set', patch),
  onVoiceWorkerState: (callback: (payload: { level?: number; error?: string; active?: boolean }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: { level?: number; error?: string; active?: boolean }) => callback(value);
    ipcRenderer.on('voice-worker:state', listener);
    return () => ipcRenderer.off('voice-worker:state', listener);
  },
  listVoices: () => ipcRenderer.invoke('voices:list'),
  previewVoice: (model: string, voice: string) => ipcRenderer.invoke('voice:preview', { model, voice }),
  rvcSettings: () => ipcRenderer.invoke('rvc:settings'),
  rvcModels: () => ipcRenderer.invoke('rvc:models'),
  configureRvc: (value: unknown) => ipcRenderer.invoke('rvc:configure', value),
  importRvcModel: () => ipcRenderer.invoke('rvc:import'),
  sendAudioLevel: (kind: 'mic' | 'voice', level: number) => ipcRenderer.send('companion:audio-level', { kind, level }),
  getCompanionAppearance: () => ipcRenderer.invoke('companion:appearance:get'),
  setCompanionAppearance: (patch: unknown) => ipcRenderer.invoke('companion:appearance:set', patch),
  resetCompanionPosition: () => ipcRenderer.invoke('companion:reset-position'),
  previewCompanionState: (state: string | null) => ipcRenderer.invoke('companion:preview-state', state),
  showCompanion: () => ipcRenderer.invoke('companion:show'),
  hideCompanion: () => ipcRenderer.invoke('companion:hide'),
  getSoundSettings: () => ipcRenderer.invoke('sound:settings:get'),
  setSoundSettings: (next: unknown) => ipcRenderer.invoke('sound:settings:set', next),
  playSound: (name: string) => ipcRenderer.invoke('sound:play', name),
  permissionsList: () => ipcRenderer.invoke('permissions:list'),
  permissionSet: (capability: string, mode: string, scope?: string) => ipcRenderer.invoke('permissions:set', capability, mode, scope),
  permissionsEnableRoutine: () => ipcRenderer.invoke('permissions:enable-routine'),
  permissionsReset: () => ipcRenderer.invoke('permissions:reset'),
  screenDiagnostics: () => ipcRenderer.invoke('screen:diagnostics'),
  startScreenSharing: () => ipcRenderer.invoke('screen:sharing:start'),
  stopScreenSharing: () => ipcRenderer.invoke('screen:sharing:stop'),
  getTranscriptSettings: () => ipcRenderer.invoke('transcript:settings:get'),
  setTranscriptSettings: (next: unknown) => ipcRenderer.invoke('transcript:settings:set', next),
  getResponseConfig: () => ipcRenderer.invoke('response:config:get'),
  setResponseConfig: (patch: unknown) => ipcRenderer.invoke('response:config:set', patch),
  recommendedHardwarePreset: () => ipcRenderer.invoke('hardware:recommended-preset'),
  checkUpdates: (repoSlug?: string) => ipcRenderer.invoke('updates:check', repoSlug),
  onSoundSettings: (callback: (settings: Record<string, unknown>) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: Record<string, unknown>) => callback(value);
    ipcRenderer.on('sound:settings', listener);
    return () => ipcRenderer.off('sound:settings', listener);
  },
  onVoiceToggle: (callback: () => void) => {
    ipcRenderer.on('voice:toggle', callback);
    return () => ipcRenderer.off('voice:toggle', callback);
  },
  onMicPaused: (callback: (paused: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, paused: boolean) => callback(paused);
    ipcRenderer.on('voice:set-mic-paused', listener);
    return () => ipcRenderer.off('voice:set-mic-paused', listener);
  },
  onSpeechMuted: (callback: (muted: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, muted: boolean) => callback(muted);
    ipcRenderer.on('voice:set-speech-muted', listener);
    return () => ipcRenderer.off('voice:set-speech-muted', listener);
  },
  onVoiceEvent: (callback: (event: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: unknown) => callback(value);
    ipcRenderer.on('voice:event', listener);
    return () => ipcRenderer.off('voice:event', listener);
  },
  onNavigate: (callback: (page: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, page: string) => callback(page);
    ipcRenderer.on('app:navigate', listener);
    return () => ipcRenderer.off('app:navigate', listener);
  },
  onWindowClosing: (callback: () => void) => {
    ipcRenderer.on('app:closing', callback);
    return () => ipcRenderer.off('app:closing', callback);
  },
  shortcutStatus: () => ipcRenderer.invoke('shortcuts:status'),
  windowAction: (action: 'minimize' | 'maximize' | 'close' | 'quit') => ipcRenderer.invoke('window:action', action),
  toggleCompanion: () => ipcRenderer.invoke('companion:toggle')
});
