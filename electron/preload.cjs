const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.off(channel, handler);
  };
}

// Expose a secure API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  onEmailUpdate: (callback) => subscribe('email-update', callback),
  onServerReady: (callback) => subscribe('server-ready', callback),
  onServerError: (callback) => subscribe('server-error', callback),
  fetchInitialEmails: () => ipcRenderer.invoke('get-emails'),
  clearEmails: () => ipcRenderer.invoke('clear-emails'),
  getServerInfo: () => ipcRenderer.invoke('get-server-info'),
  getDiagnostics: () => ipcRenderer.invoke('get-diagnostics'),
  stopChaos: () => ipcRenderer.invoke('stop-chaos'),
  setChaosMode: (mode) => ipcRenderer.invoke('set-chaos', mode),
  setChaosSettings: (settings) => ipcRenderer.invoke('set-chaos-settings', settings),
  removeAllListeners: () => {
    ipcRenderer.removeAllListeners('email-update');
    ipcRenderer.removeAllListeners('server-ready');
    ipcRenderer.removeAllListeners('server-error');
  },
  openExternal: (url) => ipcRenderer.send('open-external', url)
});
