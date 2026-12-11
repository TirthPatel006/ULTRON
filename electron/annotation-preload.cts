import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('annotation', {
  subscribe: (listener: (items: unknown) => void) => {
    ipcRenderer.on('annotation:draw', (_event, items) => listener(items));
  }
});
