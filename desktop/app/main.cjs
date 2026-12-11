const { app, BrowserWindow, dialog } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');

const projectRoot = app.isPackaged ? path.join(process.resourcesPath, 'game') : path.resolve(__dirname, '../..');
const port = Number(process.env.PORT) || 8080;
const host = '127.0.0.1';
let bridgeProcess = null;
let mainWindow = null;
let stopping = false;

function waitForBridge(attempt = 0) {
  return new Promise((resolve, reject) => {
    const request = http.get({ host, port, path: '/' }, response => {
      response.resume();
      if (response.statusCode === 200) resolve();
      else retry();
    });
    request.setTimeout(800, () => request.destroy());
    request.on('error', retry);
    function retry() {
      if (attempt >= 150) reject(new Error('Astrogue bridge did not start.'));
      else setTimeout(() => waitForBridge(attempt + 1).then(resolve, reject), 200);
    }
  });
}

function readEnvironment(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const values = {};
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^(["'])(.*)\1$/, '$2');
    values[key] = value;
  }
  return values;
}

function startBridge() {
  const homeBun = path.join(app.getPath('home'), '.bun', 'bin', 'bun');
  const bunBinary = process.env.BUN_BIN || (fs.existsSync(homeBun) ? homeBun : 'bun');
  const saveDirectory = app.getPath('userData');
  fs.mkdirSync(saveDirectory, { recursive: true });
  const environmentFile = path.join(saveDirectory, '.env');
  const exampleFile = path.join(projectRoot, '.env.example');
  if (!fs.existsSync(environmentFile) && fs.existsSync(exampleFile)) fs.copyFileSync(exampleFile, environmentFile);
  const runtimeEnvironment = { ...readEnvironment(environmentFile), ...process.env };
  bridgeProcess = spawn(bunBinary, ['run', 'start'], {
    cwd: projectRoot,
    env: { ...runtimeEnvironment, HOST: host, PORT: String(port), ASTROGUE_SAVE_PATH: path.join(saveDirectory, 'progression.json'), ASTROGUE_SAVE_SLOTS_PATH: path.join(saveDirectory, 'save-slots.json') },
    stdio: 'inherit'
  });
  bridgeProcess.on('error', error => {
    if (!stopping) dialog.showErrorBox('Astrogue could not start', error.message);
  });
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#070a12',
    title: 'Astrogue',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  await mainWindow.loadURL('http://' + host + ':' + port);
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(async () => {
  startBridge();
  try {
    await waitForBridge();
    await createWindow();
  } catch (error) {
    console.error('[Astrogue] Startup failed:', error);
    dialog.showErrorBox('Astrogue startup failed', error.message);
    app.quit();
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

function stopBridge() {
  stopping = true;
  if (bridgeProcess && !bridgeProcess.killed) bridgeProcess.kill('SIGTERM');
}

app.on('before-quit', stopBridge);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
