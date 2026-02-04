const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const ChaosEngine = require('./chaos-engine.cjs');
const Database = require('./database.cjs');

let mainWindow;
let engine;
let db;

async function createWindow() {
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
  engine = new ChaosEngine(mainWindow, db);
  engine.start();
}

// Initialize license manager
app.whenReady().then(async () => {
  db = new Database();
  await db.ready;
  createWindow();
});

// Handle IPC communication
ipcMain.on('set-chaos', (event, mode) => {
  if (engine) {
    engine.setChaosMode(mode);
  }
});

// Get emails from database
ipcMain.handle('get-emails', async () => {
  return await db.getEmails();
});

ipcMain.handle('get-server-info', async () => {
  return { host: '127.0.0.1', port: engine?.port ?? null };
});

ipcMain.on('open-external', (event, url) => {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      shell.openExternal(url);
    }
  } catch (error) {
    console.error('Blocked invalid external URL:', url, error);
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
