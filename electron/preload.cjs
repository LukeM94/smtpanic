const { contextBridge, ipcRenderer } = require('electron');

// Expose a secure API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  onEmailUpdate: (callback) => {
    ipcRenderer.on('email-update', (_event, item) => callback(item));
  },
  fetchInitialEmails: () => ipcRenderer.invoke('get-emails'),
  setChaosMode: (mode) => {
    ipcRenderer.send('set-chaos', mode);
  },
  removeAllListeners: () => {
    ipcRenderer.removeAllListeners('email-update');
  },
  openExternal: (url) => ipcRenderer.send('open-external', url)
});
