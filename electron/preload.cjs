const { contextBridge, ipcRenderer } = require('electron');

// Expose a secure API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  onEmailUpdate: (callback) => {
    ipcRenderer.on('email-update', (_event, item) => callback(item));
  },
  setChaosMode: (mode) => {
    ipcRenderer.send('set-chaos', mode);
  },
  removeAllListeners: () => {
    ipcRenderer.removeAllListeners('email-update');
  },
  // License management
  validateLicense: (key) => ipcRenderer.invoke('validate-license', key),
  checkLicense: () => ipcRenderer.invoke('check-license'),
  removeLicense: () => ipcRenderer.invoke('remove-license'),
  openExternal: (url) => ipcRenderer.send('open-external', url)
});