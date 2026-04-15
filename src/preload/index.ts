import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  /** Open a file via the native dialog; returns path + content or null if cancelled */
  openFile: (): Promise<{ path: string; content: string } | null> =>
    ipcRenderer.invoke('file:open'),

  /** Save content to the given path */
  saveFile: (path: string, content: string): Promise<void> =>
    ipcRenderer.invoke('file:save', path, content)
})
