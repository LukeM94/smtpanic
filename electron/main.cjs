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
    const maxDevLoadAttempts = 30;
    const loadDevUrl = (attempt = 1) => {
      mainWindow.loadURL(devUrl).catch((error) => {
        if (attempt >= maxDevLoadAttempts) {
          console.error(`Failed to connect to Vite dev server after ${maxDevLoadAttempts} attempts`, error);
          const message = encodeURIComponent(
            'SMTPanic could not connect to the Vite dev server. Start it with `npm run dev` and relaunch.'
          );
          mainWindow.loadURL(`data:text/html;charset=utf-8,${message}`).catch(() => {});
          return;
        }
        console.log(`Waiting for Vite dev server... (${attempt}/${maxDevLoadAttempts})`);
        setTimeout(() => {
          if (!mainWindow.isDestroyed()) {
            loadDevUrl(attempt + 1);
          }
        }, 1000);
      });
    };
    loadDevUrl();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  if (engine) {
    // Reuse the existing engine when reopening windows (macOS) to avoid duplicate listeners.
    engine.window = mainWindow;
    return;
  }

  // Start the Engine once for the app lifecycle.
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
ipcMain.handle('set-chaos', async (_event, mode) => {
  if (engine) {
    engine.setChaosMode(mode);
  }
  return engine?.getDiagnostics() || null;
});

ipcMain.handle('set-chaos-settings', async (_event, settings) => {
  if (!engine) {
    return null;
  }
  return engine.setChaosSettings(settings);
});

ipcMain.handle('stop-chaos', async () => {
  if (!engine) {
    return { stoppedCount: 0, activeConnections: 0 };
  }
  return engine.stopActiveExperiments();
});

// Get emails from database
ipcMain.handle('get-emails', async () => {
  return await db.getEmails();
});

ipcMain.handle('clear-emails', async () => {
  return await db.clearEmails();
});

ipcMain.handle('get-server-info', async () => {
  if (!engine) {
    return { host: '127.0.0.1', port: null, error: null };
  }
  return engine.getServerInfo();
});

ipcMain.handle('get-diagnostics', async () => {
  const dbStats = await db.getStats();
  return {
    ...(engine?.getDiagnostics() || {}),
    ...dbStats,
  };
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
