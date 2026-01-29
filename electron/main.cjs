const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const ChaosEngine = require('./chaos-engine.cjs');
const LicenseManager = require('./license.cjs');

let mainWindow;
let engine;
let licenseManager;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs')
    },
  });

  // In dev, load Vite URL. In prod, load built files.
  const isDev = !app.isPackaged;
  
  if (isDev) {
    const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
    mainWindow.loadURL(devUrl).catch(() => {
      console.log('Waiting for Vite dev server...');
      // Retry after a short delay
      setTimeout(() => mainWindow.loadURL(devUrl), 1000);
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Start the Engine
  engine = new ChaosEngine(mainWindow);
  engine.start();
}

// Initialize license manager
app.whenReady().then(() => {
  licenseManager = new LicenseManager(app);
  createWindow();
});

// Handle IPC communication
ipcMain.on('set-chaos', (event, mode) => {
  if (engine) {
    engine.setChaosMode(mode);
  }
});

// License management IPC handlers
ipcMain.handle('validate-license', async (event, key) => {
  if (licenseManager.validateKey(key)) {
    licenseManager.saveLicense(key);
    return true;
  }
  return false;
});

ipcMain.handle('check-license', async () => {
  return licenseManager.loadLicense();
});

ipcMain.handle('remove-license', async () => {
  return licenseManager.removeLicense();
});

ipcMain.on('open-external', (event, url) => {
  shell.openExternal(url);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});