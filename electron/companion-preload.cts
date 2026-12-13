import { contextBridge, ipcRenderer } from 'electron';

function on<T>(channel: string, callback: (value: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, value: T) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.off(channel, listener);
}

contextBridge.exposeInMainWorld('companion', {
  submit: (text: string) => ipcRenderer.send('companion:submit', text),
  interaction: (interactive: boolean) => ipcRenderer.send('companion:interaction', interactive),
  dragStart: () => ipcRenderer.send('companion:drag-start'),
  dragDelta: (dx: number, dy: number) => ipcRenderer.send('companion:drag', { dx, dy }),
  dragEnd: () => ipcRenderer.send('companion:drag-end'),
  clickOrb: () => ipcRenderer.send('companion:click-orb'),
  contextMenu: () => ipcRenderer.send('companion:context-menu'),
  disappearDone: () => ipcRenderer.send('companion:disappear-done'),
  reportRenderDiag: (diag: Record<string, unknown>) => ipcRenderer.send('companion:render-diag', diag),
  onState: (callback: (state: string) => void) => on('companion:state', callback),
  onResponse: (callback: (payload: { text: string; streaming?: boolean }) => void) => on('companion:response', callback),
  onTranscript: (callback: (payload: { speaker: 'user' | 'assistant'; text: string; streaming?: boolean; final?: boolean; turnId?: number; interrupted?: boolean }) => void) => on('companion:transcript', callback),
  onProgress: (callback: (text: string) => void) => on('companion:progress', callback),
  onTranscriptSettings: (callback: (settings: Record<string, unknown>) => void) => on('companion:transcript-settings', callback),
  onFocus: (callback: () => void) => on('companion:focus', callback),
  onVisibility: (callback: (value: 'show' | 'hide') => void) => on('companion:visibility', callback),
  onAudioLevel: (callback: (payload: { kind: 'mic' | 'voice'; level: number }) => void) => on('companion:audio-level', callback),
  onAudioBands: (callback: (bands: { rms: number; peak: number; low: number; mid: number; high: number }) => void) => on('companion:audio-bands', callback),
  onPreviewState: (callback: (state: string | null) => void) => on('companion:preview-state', callback),
  onAppearance: (callback: (settings: Record<string, unknown>) => void) => on('companion:appearance', callback),
  onSoundSettings: (callback: (settings: Record<string, unknown>) => void) => on('companion:sound-settings', callback),
  onSoundPlay: (callback: (name: string) => void) => on('companion:sound-play', callback)
});
