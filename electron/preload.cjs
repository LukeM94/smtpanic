const { contextBridge, ipcRenderer } = require('electron');

// Expose a secure API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  onEmailUpdate: (callback) => {
    ipcRenderer.on('email-update', (_event, item) => callback(item));
  },
  onServerReady: (callback) => {
    ipcRenderer.on('server-ready', (_event, info) => callback(info));
  },
  fetchInitialEmails: () => ipcRenderer.invoke('get-emails'),
  getServerInfo: () => ipcRenderer.invoke('get-server-info'),
  setChaosMode: (mode) => {
    ipcRenderer.send('set-chaos', mode);
  },
  removeAllListeners: () => {
    ipcRenderer.removeAllListeners('email-update');
    ipcRenderer.removeAllListeners('server-ready');
  },
  openExternal: (url) => ipcRenderer.send('open-external', url)
});
