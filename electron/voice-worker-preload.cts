import { contextBridge, ipcRenderer } from 'electron';

function on<T>(channel: string, callback: (value: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, value: T) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.off(channel, listener);
}

contextBridge.exposeInMainWorld('voiceWorker', {
  startVoice: (input: unknown) => ipcRenderer.invoke('voice:start', input),
  sendVoiceAudio: (input: unknown) => ipcRenderer.invoke('voice:audio', input),
  endVoiceSpeech: () => ipcRenderer.invoke('voice:end-speech'),
  interruptVoice: () => ipcRenderer.invoke('voice:interrupt'),
  stopVoice: () => ipcRenderer.invoke('voice:stop'),
  getVoiceConfig: () => ipcRenderer.invoke('voice:config:get'),
  sendAudioLevel: (kind: 'mic' | 'voice', level: number) => ipcRenderer.send('companion:audio-level', { kind, level }),
  sendAudioBands: (bands: { rms: number; peak: number; low: number; mid: number; high: number }) => ipcRenderer.send('companion:audio-bands', bands),
  reportState: (payload: unknown) => ipcRenderer.send('voice-worker:state', payload),
  onVoiceEvent: (callback: (event: unknown) => void) => on('voice:event', callback),
  onVoiceToggle: (callback: () => void) => on('voice:toggle', callback),
  onMicPaused: (callback: (paused: boolean) => void) => on('voice:set-mic-paused', callback),
  onSpeechMuted: (callback: (muted: boolean) => void) => on('voice:set-speech-muted', callback),
  onConfigUpdate: (callback: (cfg: Record<string, unknown>) => void) => on('voice:config:updated', callback)
});
