const { app, BrowserWindow, dialog } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');
const net = require('node:net');

if (process.env.ASTROGUE_DATA_ROOT) app.setPath('userData', path.resolve(process.env.ASTROGUE_DATA_ROOT));

const projectRoot = app.isPackaged ? path.join(process.resourcesPath, 'game') : path.resolve(__dirname, '../..');
let port = Number(process.env.PORT) || 0;
let databasePort = Number(process.env.ASTROGUE_DB_SERVICE_PORT) || 0;
const host = '127.0.0.1';
let runtimeProcess = null;
let mainWindow = null;
let stopping = false;

function waitForBackend(attempt = 0) {
  return new Promise((resolve, reject) => {
    const request = http.get({ host, port, path: '/' }, response => {
      response.resume();
      if (response.statusCode === 200) resolve();
      else retry();
    });
    request.setTimeout(800, () => request.destroy());
    request.on('error', retry);
    function retry() {
      if (attempt >= 150) reject(new Error('Astrogue business backend did not start.'));
      else setTimeout(() => waitForBackend(attempt + 1).then(resolve, reject), 200);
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

function allocatePort(excludedPort = 0) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, host, () => {
      const selectedPort = probe.address().port;
      probe.close(error => {
        if (error) reject(error);
        else if (selectedPort === excludedPort) allocatePort(excludedPort).then(resolve, reject);
        else resolve(selectedPort);
      });
    });
  });
}

function startRuntime() {
  const saveDirectory = app.getPath('userData');
  fs.mkdirSync(saveDirectory, { recursive: true });
  const environmentFile = path.join(saveDirectory, '.env');
  const projectEnvironmentFile = path.join(projectRoot, '.env');
  const exampleFile = path.join(projectRoot, '.env.example');
  if (!fs.existsSync(environmentFile)) {
    if (fs.existsSync(projectEnvironmentFile)) fs.copyFileSync(projectEnvironmentFile, environmentFile);
    else if (fs.existsSync(exampleFile)) fs.copyFileSync(exampleFile, environmentFile);
  }
  const runtimeEnvironment = { ...readEnvironment(environmentFile), ...process.env };
  const bundledLua = path.join(process.resourcesPath, 'runtime', 'lua');
  const luaBinary = app.isPackaged && fs.existsSync(bundledLua) ? bundledLua : (process.env.LUA_BIN || 'lua');
  const runtimePath = path.join(projectRoot, 'start.js');
  runtimeProcess = spawn(process.execPath, [runtimePath], {
    cwd: projectRoot,
    env: { ...runtimeEnvironment, ASTROGUE_DB_USE_ENV: '1', ASTROGUE_DB_SERVICE_PORT: String(databasePort), ELECTRON_RUN_AS_NODE: '1', LUA_BIN: luaBinary, HOST: host, PORT: String(port), ASTROGUE_SAVE_PATH: path.join(saveDirectory, 'progression.json'), ASTROGUE_SAVE_SLOTS_PATH: path.join(saveDirectory, 'save-slots.json') },
    stdio: 'inherit'
  });
  runtimeProcess.on('error', error => {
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
  try {
    if (!port) port = await allocatePort();
    if (!databasePort) databasePort = await allocatePort(port);
    startRuntime();
    await waitForBackend();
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

function stopRuntime() {
  stopping = true;
  if (runtimeProcess && !runtimeProcess.killed) runtimeProcess.kill('SIGTERM');
}

app.on('before-quit', stopRuntime);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
