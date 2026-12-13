const { spawn } = require('node:child_process');
const { WebSocketServer, WebSocket } = require('ws');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const DatabaseClient = require('../database/bridge');

function loadLocalEnvironment() {
  const filePath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const value = line.trim();
    if (!value || value.startsWith('#')) continue;
    const separator = value.indexOf('=');
    if (separator < 1) continue;
    const key = value.slice(0, separator).trim();
    const content = value.slice(separator + 1).trim().replace(/^([\"'])(.*)\\1$/, '$2');
    if (process.env[key] === undefined) process.env[key] = content;
  }
}

loadLocalEnvironment();

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';
const TICK_RATE = 60;
const STEP = 1 / TICK_RATE;
const MAX_FRAME = 16 * 1024;
const ROOT = path.resolve(__dirname, '..');
const CLIENT_ROOT = path.resolve(ROOT, 'client');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2'
};
const CLIENT_MESSAGE_TYPES = new Set(['start', 'input', 'key', 'pick', 'purchase', 'buySkill', 'cheat', 'menu', 'pause', 'resume', 'saveRequest', 'loadSave', 'deleteSave', 'saveList', 'showcase']);
const SAVE_PATH = process.env.ASTROGUE_SAVE_SLOTS_PATH || path.resolve(ROOT, 'save-slots.json');
const PROGRESSION_PATH = process.env.ASTROGUE_SAVE_PATH || path.resolve(ROOT, 'progression.json');
const PROFILE_ID = String(process.env.ASTROGUE_PROFILE_ID || 'default').slice(0, 191);
const databaseBridge = new DatabaseClient(
  process.env.ASTROGUE_DB_SERVICE_URL ||
  ('http://' + (process.env.ASTROGUE_DB_SERVICE_HOST || '127.0.0.1') + ':' + (Number(process.env.ASTROGUE_DB_SERVICE_PORT) || 8081))
);
let databaseReady = false;

let luaWorker = null;
let workerReady = false;
let workerBuffer = '';
let tickTimer = null;
let restartTimer = null;
let lastTick = 0;
let accumulator = 0;
let shuttingDown = false;
let restartDelay = 800;
const pendingPersistence = new Set();

function trackPersistence(operation) {
  const task = Promise.resolve(operation).catch(error => {
    console.error('[Business] Persistence operation failed:', error.message);
  }).finally(() => pendingPersistence.delete(task));
  pendingPersistence.add(task);
  return task;
}

function readLocalSlots() {
  try {
    const saved = JSON.parse(fs.readFileSync(SAVE_PATH, 'utf8'));
    return Array.isArray(saved) ? saved.slice(0, 3) : [];
  } catch {
    return [];
  }
}

function writeLocalSlots(slots) {
  fs.mkdirSync(path.dirname(SAVE_PATH), { recursive: true });
  const temporary = SAVE_PATH + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(slots));
  fs.renameSync(temporary, SAVE_PATH);
}

async function listSaveSlots() {
  if (databaseReady) {
    try {
      const slots = await databaseBridge.listSaveSlots(PROFILE_ID);
      writeLocalSlots(slots);
      return slots;
    } catch (error) {
      databaseReady = false;
      console.error('[Business] Database bridge read failed; using local save store:', error.message);
    }
  }
  return readLocalSlots().map(item => { if (item.data) item.data.slot = Number(item.slot); return item; });
}

async function storeSaveSlot(slot, data) {
  data.slot = slot;
  const value = { slot, data, updatedAt: new Date().toISOString() };
  if (databaseReady) {
    try {
      await databaseBridge.storeSaveSlot(PROFILE_ID, slot, data);
      return;
    } catch (error) {
      databaseReady = false;
      console.error('[Business] Database bridge write failed; using local save store:', error.message);
    }
  }
  const slots = readLocalSlots().filter(item => Number(item.slot) !== slot);
  slots.push(value);
  slots.sort((a, b) => a.slot - b.slot);
  writeLocalSlots(slots.slice(0, 3));
}

async function removeSaveSlot(slot) {
  if (databaseReady) {
    try {
      await databaseBridge.removeSaveSlot(PROFILE_ID, slot);
      return;
    } catch (error) {
      databaseReady = false;
      console.error('[Business] Database bridge delete failed; using local save store:', error.message);
    }
  }
  writeLocalSlots(readLocalSlots().filter(item => Number(item.slot) !== slot));
}

async function persistProgression(data) {
  if (!databaseReady) return;
  try {
    await databaseBridge.persistProgression(PROFILE_ID, JSON.stringify(data));
  } catch (error) {
    databaseReady = false;
    console.error('[Business] Database bridge progression write failed:', error.message);
  }
}

async function initializePersistence() {
  try {
    const localProgression = fs.existsSync(PROGRESSION_PATH)
      ? fs.readFileSync(PROGRESSION_PATH, 'utf8')
      : null;
    const savedProgression = await databaseBridge.initialize(
      PROFILE_ID,
      readLocalSlots(),
      localProgression
    );

    if (savedProgression !== null) {
      JSON.parse(savedProgression);
      fs.mkdirSync(path.dirname(PROGRESSION_PATH), { recursive: true });
      fs.writeFileSync(PROGRESSION_PATH + '.tmp', savedProgression);
      fs.renameSync(PROGRESSION_PATH + '.tmp', PROGRESSION_PATH);
    }

    databaseReady = true;
    console.log('[Business] Database bridge connected');
  } catch (error) {
    databaseReady = false;
    console.error('[Business] Database bridge unavailable; using local save store:', error.message);
  }
}

function broadcast(payload) {
  const message = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN && client.bufferedAmount < 256 * 1024) {
      client.send(message);
    }
  }
}

function stopTicking() {
  if (tickTimer) clearInterval(tickTimer);
  tickTimer = null;
}

function startTicking() {
  if (tickTimer || !workerReady) return;
  lastTick = process.hrtime.bigint();
  tickTimer = setInterval(() => {
    const now = process.hrtime.bigint();
    const elapsed = Math.min(0.1, Number(now - lastTick) / 1e9);
    lastTick = now;
    accumulator = Math.min(accumulator + elapsed, STEP * 6);
    let steps = 0;
    while (accumulator >= STEP && steps < 6) {
      sendToWorker({ t: 'tick', dt: STEP });
      accumulator -= STEP;
      steps += 1;
    }
  }, 4);
}

function handleWorkerLine(line) {
  if (!line.trim()) return;
  try {
    const message = JSON.parse(line);
    if (message.t === 'progression') trackPersistence(persistProgression(message));
    if (message.t === 'saveSlot') {
      trackPersistence(storeSaveSlot(Number(message.slot), message.data)
        .then(() => listSaveSlots())
        .then(slots => broadcast({ t: 'saveSlots', slots })));
      return;
    }
    if (message.t === 'deleteSave') {
      trackPersistence(removeSaveSlot(Number(message.slot))
        .then(() => listSaveSlots())
        .then(slots => broadcast({ t: 'saveSlots', slots })));
      return;
    }
    if (message.t === 'ready') {
      workerReady = true;
      restartDelay = 800;
      console.log('[Business] Lua worker ready');
      broadcast({ t: 'status', worker: 'ready', devMode: process.env.ASTROGUE_DEV === '1', database: databaseReady ? 'mariadb' : 'local' });
      startTicking();
      return;
    }
    broadcast(message);
  } catch (error) {
    console.error('[Business] Invalid worker output:', error.message);
  }
}

function startWorker() {
  if (shuttingDown) return;
  workerBuffer = '';
  workerReady = false;
  stopTicking();
  console.log('[Business] Starting Lua worker');
  luaWorker = spawn(process.env.LUA_BIN || 'lua', ['worker/main.lua'], {
    cwd: ROOT,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true
  });

  luaWorker.stdout.setEncoding('utf8');
  luaWorker.stdout.on('data', chunk => {
    workerBuffer += chunk;
    let newline = workerBuffer.indexOf('\n');
    while (newline !== -1) {
      handleWorkerLine(workerBuffer.slice(0, newline));
      workerBuffer = workerBuffer.slice(newline + 1);
      newline = workerBuffer.indexOf('\n');
    }
    if (workerBuffer.length > 1024 * 1024) {
      console.error('[Business] Worker output line exceeded limit; resetting buffer');
      workerBuffer = '';
    }
  });

  luaWorker.stderr.setEncoding('utf8');
  luaWorker.stderr.on('data', chunk => process.stderr.write('[Worker] ' + chunk));

  luaWorker.on('error', error => {
    console.error('[Business] Worker spawn failed:', error.message);
  });

  luaWorker.on('close', (code, signal) => {
    console.warn('[Business] Worker exited:', code, signal ? '(signal: ' + signal + ')' : '(no signal)');
    workerReady = false;
    luaWorker = null;
    stopTicking();
    broadcast({ t: 'status', worker: 'offline' });
    if (!shuttingDown && !restartTimer) {
      restartTimer = setTimeout(() => {
        restartTimer = null;
        restartDelay = Math.min(10000, restartDelay * 1.7);
        startWorker();
      }, restartDelay);
    }
  });
}

function sendToWorker(message) {
  if (!luaWorker || !workerReady || !luaWorker.stdin.writable) return false;
  try {
    luaWorker.stdin.write(JSON.stringify(message) + '\n');
    return true;
  } catch (error) {
    console.error('[Business] Worker write failed:', error.message);
    return false;
  }
}

function resolveClientPath(requestUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(requestUrl, 'http://localhost').pathname);
  } catch {
    return null;
  }
  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const target = path.resolve(CLIENT_ROOT, relativePath);
  if (target !== CLIENT_ROOT && !target.startsWith(CLIENT_ROOT + path.sep)) return null;
  return target;
}

const server = http.createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end();
    return;
  }

  const target = resolveClientPath(request.url || '/');
  if (!target) {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Bad request');
    return;
  }

  fs.stat(target, (statError, stats) => {
    if (statError || !stats.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    const headers = {
      'Content-Type': MIME_TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stats.size,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': path.extname(target) === '.html' ? 'no-cache' : 'public, max-age=3600'
    };
    response.writeHead(200, headers);
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    const stream = fs.createReadStream(target);
    stream.on('error', () => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
    stream.pipe(response);
  });
});

const wss = new WebSocketServer({
  server,
  maxPayload: MAX_FRAME,
  perMessageDeflate: false
});

wss.on('connection', socket => {
  console.log('[Business] Client connected');
  const statusPayload = { t: 'status', worker: workerReady ? 'ready' : 'starting', devMode: process.env.ASTROGUE_DEV === '1', database: databaseReady ? 'mariadb' : 'local' };
  socket.send(JSON.stringify(statusPayload));
  setTimeout(() => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ ...statusPayload, worker: workerReady ? 'ready' : 'starting' })); }, 120).unref();
  listSaveSlots().then(slots => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ t: 'saveSlots', slots })); });

  socket.on('message', (data, isBinary) => {
    if (isBinary) {
      socket.close(1003, 'Text messages only');
      return;
    }
    let message;
    try {
      message = JSON.parse(data.toString());
    } catch {
      socket.close(1007, 'Invalid JSON');
      return;
    }
    if (!message || typeof message !== 'object' || Array.isArray(message) || !CLIENT_MESSAGE_TYPES.has(message.t)) return;
    if (message.t !== 'input') console.log('[Business] Client message:', message.t);
    if (message.t === 'input') {
      const validNumber = value => typeof value === 'number' && Number.isFinite(value);
      if (!validNumber(message.mx) || !validNumber(message.my) || !message.keys || typeof message.keys !== 'object') return;
      message.mx = Math.max(-10000, Math.min(10000, message.mx));
      message.my = Math.max(-10000, Math.min(10000, message.my));
    }
    if (message.t === 'start') {
      message.classId = Math.max(1, Math.min(5, Math.floor(Number(message.classId) || 1)));
    }
    if (message.t === 'purchase') {
      message.classId = Math.max(1, Math.min(5, Math.floor(Number(message.classId) || 1)));
    }
    if (message.t === 'pick') {
      message.index = Math.max(1, Math.min(3, Math.floor(Number(message.index) || 1)));
    }
    if (message.t === 'saveList') {
      listSaveSlots().then(slots => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ t: 'saveSlots', slots })); });
      return;
    }
    if (message.t === 'deleteSave') {
      const slot = Math.max(1, Math.min(3, Math.floor(Number(message.slot) || 1)));
      removeSaveSlot(slot).then(() => listSaveSlots()).then(slots => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ t: 'saveSlots', slots }));
      });
      return;
    }
    sendToWorker(message);
  });

  socket.on('error', error => console.warn('[Business] Client socket error:', error.message));
  socket.on('close', () => console.log('[Business] Client disconnected'));
});

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  stopTicking();
  if (restartTimer) clearTimeout(restartTimer);
  for (const client of wss.clients) client.close(1001, 'Server shutting down');

  const worker = luaWorker;
  if (worker && worker.exitCode === null) {
    const workerClosed = new Promise(resolve => worker.once('close', resolve));
    worker.kill('SIGTERM');
    await Promise.race([workerClosed, new Promise(resolve => setTimeout(resolve, 1500))]);
    if (worker.exitCode === null) worker.kill('SIGKILL');
  }

  // The worker can emit its final progression/save messages while closing.
  // Drain those database writes before the parent shuts down the DB service.
  await Promise.race([
    Promise.allSettled([...pendingPersistence]),
    new Promise(resolve => setTimeout(resolve, 6000))
  ]);

  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 1500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

initializePersistence().finally(() => {
  startWorker();
  server.listen(PORT, HOST, () => {
    console.log('[Business] Astrogue listening on http://' + HOST + ':' + PORT);
    console.log('[Business] WebSocket endpoint ready');
  });
});

