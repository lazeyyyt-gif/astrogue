const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const WebSocket = require('ws');
const http = require('node:http');

const port = 18000 + Math.floor(Math.random() * 20000);
const baseUrl = 'http://127.0.0.1:' + port;
let businessServer;
let businessOutput = '';

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function waitForBusinessServer() {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return response;
    } catch (error) {
      await wait(100);
    }
  }
  throw new Error('Business server did not become ready. Output: ' + businessOutput);
}

function waitForMessage(socket, predicate, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('message', onMessage);
      reject(new Error('Timed out waiting for worker message. Output: ' + businessOutput));
    }, timeout);
    function onMessage(data) {
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (!predicate(message)) return;
      clearTimeout(timer);
      socket.off('message', onMessage);
      resolve(message);
    }
    socket.on('message', onMessage);
  });
}

before(async () => {
  businessServer = spawn(process.execPath, ['business/server.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ASTROGUE_SAVE_PATH: '/tmp/astrogue-integration-' + process.pid + '.json', ASTROGUE_SAVE_SLOTS_PATH: '/tmp/astrogue-integration-slots-' + process.pid + '.json', ASTROGUE_DB_SERVICE_URL: 'http://127.0.0.1:1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  businessServer.stdout.setEncoding('utf8');
  businessServer.stderr.setEncoding('utf8');
  businessServer.stdout.on('data', chunk => { businessOutput += chunk; });
  businessServer.stderr.on('data', chunk => { businessOutput += chunk; });
  await waitForBusinessServer();
});

after(async () => {
  if (!businessServer || businessServer.exitCode !== null) return;
  businessServer.kill('SIGTERM');
  await Promise.race([
    new Promise(resolve => businessServer.once('exit', resolve)),
    wait(2500)
  ]);
  if (businessServer.exitCode === null) businessServer.kill('SIGKILL');
});

test('serves the client and rejects paths outside the client directory', async () => {
  const page = await fetch(baseUrl + '/');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /ASTROGUE/);
  const styles = await fetch(baseUrl + '/styles.css');
  assert.equal(styles.status, 200);
  assert.match(await styles.text(), /--bg:/);
  assert.match(html, /ng-app="astrogue"/);
  const angularApp = await fetch(baseUrl + '/angular-app.js');
  assert.equal(angularApp.status, 200);
  const angular = await fetch(baseUrl + '/vendor/angular.min.js');
  assert.equal(angular.status, 200);
  const font = await fetch(baseUrl + '/fonts/JetBrainsMonoNerdFont-Regular.ttf');
  assert.equal(font.status, 200);
  assert.ok(Number(font.headers.get('content-length')) > 1000000);

  const privateFile = await fetch(baseUrl + '/%2e%2e/business/server.js');
  assert.equal(privateFile.status, 404);
});

test('starts the Lua worker and completes a game-start handshake', { timeout: 15000 }, async () => {
  const socket = new WebSocket('ws://127.0.0.1:' + port);
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });

  try {
    const ready = await waitForMessage(socket, message => message.t === 'status' && message.worker === 'ready');
    assert.equal(ready.worker, 'ready');
    assert.equal(ready.database, 'local', 'The integration test must report local fallback when MariaDB is unreachable');

    const snapshotPromise = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'playing');
    socket.send(JSON.stringify({ t: 'start', classId: 1, slot: 1 }));
    const snapshot = await snapshotPromise;

    assert.equal(snapshot.player.className, 'Casual');
    assert.equal(snapshot.player.maxHp, 100);
    assert.ok(Array.isArray(snapshot.enemies));
    assert.ok(Array.isArray(snapshot.projectiles));
    assert.ok(Array.isArray(snapshot.cards));
    const savedSlotsPromise = waitForMessage(socket, message => message.t === 'saveSlots' && message.slots.some(slot => slot.slot === 1 && slot.data));
    socket.send(JSON.stringify({ t: 'saveRequest', slot: 1 }));
    const savedSlots = await savedSlotsPromise;
    assert.equal(savedSlots.slots.find(slot => slot.slot === 1).data.className, 'Casual');
    assert.equal(savedSlots.slots.find(slot => slot.slot === 1).data.wave, 1);
    const loadedSnapshotPromise = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'playing' && message.wave === 1);
    socket.send(JSON.stringify({ t: 'loadSave', data: savedSlots.slots.find(slot => slot.slot === 1).data }));
    const loadedSnapshot = await loadedSnapshotPromise;
    assert.equal(loadedSnapshot.player.className, 'Casual');
    const pausedSnapshotPromise = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'paused');
    socket.send(JSON.stringify({ t: 'pause' }));
    const pausedSnapshot = await pausedSnapshotPromise;
    assert.equal(pausedSnapshot.player.className, 'Casual');
    const resumedSnapshotPromise = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'playing');
    socket.send(JSON.stringify({ t: 'resume' }));
    await resumedSnapshotPromise;
    const initialY = snapshot.player.y;
    const movementSnapshot = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'playing' && message.player.y < initialY - 1);
    socket.send(JSON.stringify({ t: 'input', mx: 3000, my: initialY, keys: { up: true, down: false, left: false, right: false } }));
    const moved = await movementSnapshot;
    assert.ok(moved.player.y < initialY - 1);

    const firingSnapshot = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'playing' && message.player.shootOn && message.projectiles.some(projectile => projectile.side === 'player'));
    socket.send(JSON.stringify({ t: 'key', k: 'f' }));
    const firing = await firingSnapshot;
    assert.equal(firing.player.shootOn, true);

    const lockedFrame = waitForMessage(socket, message => message.t === 'startResult' && message.accepted === false);
    socket.send(JSON.stringify({ t: 'start', classId: 2 }));
    const rejected = await lockedFrame;
    assert.match(rejected.reason, /Unlock this frame/);

    const restartSnapshot = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'playing' && message.player.className === 'Casual' && !message.player.shootOn);
    socket.send(JSON.stringify({ t: 'start', classId: 1 }));
    const restarted = await restartSnapshot;
    assert.equal(restarted.player.maxHp, 100);
    assert.equal(restarted.player.shootOn, false);
    assert.equal(restarted.projectiles.length, 0);

    const menuPhase = waitForMessage(socket, message => message.t === 'phase' && message.phase === 'menu');
    const menuSnapshot = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'menu');
    socket.send(JSON.stringify({ t: 'menu' }));
    await Promise.all([menuPhase, menuSnapshot]);

    const resumedAfterMenu = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'playing');
    socket.send(JSON.stringify({ t: 'start', classId: 1 }));
    await resumedAfterMenu;
  } finally {
    socket.close();
    await new Promise(resolve => socket.once('close', resolve));
  }
});


test('Lua gameplay services enforce class abilities and accept skill picks', () => {
  const result = spawnSync('lua', ['tests/worker.test.lua'], { cwd: process.cwd(), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Worker gameplay tests passed/);
});


test('survives repeated death screens, retains save slots, and flushes progression on exit', { timeout: 20000 }, async () => {
  let persistedProgression = null;
  let deletedSlots = 0;
  const savedSlots = new Map();
  const database = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    const url = new URL(request.url, 'http://127.0.0.1');
    response.setHeader('Content-Type', 'application/json');

    if (request.method === 'GET' && url.pathname === '/health') {
      response.end(JSON.stringify({ ok: true }));
      return;
    }
    if (request.method === 'GET' && url.pathname.endsWith('/save-slots')) {
      response.end(JSON.stringify([...savedSlots.entries()].map(([slot, data]) => ({ slot, data, updatedAt: new Date().toISOString() }))));
      return;
    }
    if (request.method === 'GET' && url.pathname.endsWith('/progression')) {
      response.end(JSON.stringify({ payload: null }));
      return;
    }
    if (request.method === 'PUT' && /\/save-slots\/[1-3]$/.test(url.pathname)) {
      const slot = Number(url.pathname.split('/').pop());
      savedSlots.set(slot, body.data);
      response.end(JSON.stringify({ saved: true }));
      return;
    }
    if (request.method === 'DELETE' && /\/save-slots\/[1-3]$/.test(url.pathname)) {
      deletedSlots += 1;
      savedSlots.delete(Number(url.pathname.split('/').pop()));
      response.end(JSON.stringify({ deleted: true }));
      return;
    }
    if (request.method === 'PUT' && url.pathname.endsWith('/progression')) {
      // Deliberately slow writes to verify the shutdown drain waits for MariaDB.
      await wait(350);
      persistedProgression = JSON.parse(body.payload);
      response.end(JSON.stringify({ saved: true }));
      return;
    }
    response.writeHead(404);
    response.end(JSON.stringify({ error: 'Unexpected mock database route' }));
  });

  await new Promise(resolve => database.listen(0, '127.0.0.1', resolve));
  const databasePort = database.address().port;
  const serverPort = 20000 + Math.floor(Math.random() * 20000);
  const serverUrl = 'http://127.0.0.1:' + serverPort;
  let output = '';
  const server = spawn(process.execPath, ['business/server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(serverPort),
      HOST: '127.0.0.1',
      ASTROGUE_DEV: '1',
      ASTROGUE_SHOWCASE: '1',
      ASTROGUE_DB_SERVICE_URL: 'http://127.0.0.1:' + databasePort,
      ASTROGUE_SAVE_PATH: '/tmp/astrogue-death-test-' + process.pid + '.json',
      ASTROGUE_SAVE_SLOTS_PATH: '/tmp/astrogue-death-slots-' + process.pid + '.json'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.setEncoding('utf8');
  server.stderr.setEncoding('utf8');
  server.stdout.on('data', chunk => { output += chunk; });
  server.stderr.on('data', chunk => { output += chunk; });

  let socket;
  let stage = 'starting mock database';
  function waitForLocalMessage(predicate, timeout = 5000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off('message', onMessage);
        reject(new Error('Timed out at stage: ' + stage + '. Output: ' + output));
      }, timeout);
      function onMessage(data) {
        let message;
        try { message = JSON.parse(data.toString()); } catch { return; }
        if (!predicate(message)) return;
        clearTimeout(timer);
        socket.off('message', onMessage);
        resolve(message);
      }
      socket.on('message', onMessage);
    });
  }
  try {
    const deadline = Date.now() + 8000;
    let readyHttp = false;
    while (Date.now() < deadline) {
      try {
        const response = await fetch(serverUrl);
        if (response.ok) { readyHttp = true; break; }
      } catch {}
      await wait(80);
    }
    assert.equal(readyHttp, true, 'Backend must start against the mock database. ' + output);

    socket = new WebSocket('ws://127.0.0.1:' + serverPort);
    await new Promise((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });
    stage = 'waiting for worker ready';
    const ready = await waitForLocalMessage(message => message.t === 'status' && message.worker === 'ready');
    assert.equal(ready.database, 'mariadb');

    for (let deathNumber = 1; deathNumber <= 3; deathNumber += 1) {
      stage = 'starting run ' + deathNumber;
      const started = waitForLocalMessage(message => message.t === 'snapshot' && message.phase === 'playing' && message.player?.className === 'Casual');
      socket.send(JSON.stringify({ t: 'start', classId: 1, slot: deathNumber }));
      await started;

      stage = 'saving slot ' + deathNumber;
      const saved = waitForLocalMessage(message => message.t === 'saveSlots' && message.slots.some(item => Number(item.slot) === deathNumber && item.data));
      socket.send(JSON.stringify({ t: 'saveRequest', slot: deathNumber }));
      await saved;

      stage = 'waiting for death screen ' + deathNumber;
      const deathScreen = waitForLocalMessage(message => message.t === 'snapshot' && message.phase === 'gameover');
      const runResult = waitForLocalMessage(message => message.t === 'runResult');
      socket.send(JSON.stringify({ t: 'showcase', action: 'killPlayer' }));
      await deathScreen;
      stage = 'waiting for run result ' + deathNumber;
      await runResult;

      stage = 'returning to menu ' + deathNumber;
      const menu = waitForLocalMessage(message => message.t === 'snapshot' && message.phase === 'menu');
      socket.send(JSON.stringify({ t: 'menu' }));
      await menu;
    }

    assert.equal(savedSlots.size, 3, 'All three save slots must survive repeated deaths');
    assert.equal(deletedSlots, 0, 'Death screens must not issue database save-slot deletes');

    stage = 'persisting final progression';
    const cheatResult = waitForLocalMessage(message => message.t === 'cheatResult' && message.accepted);
    socket.send(JSON.stringify({ t: 'cheat', credits: 1234 }));
    await cheatResult;

    // Exit immediately after the worker acknowledges the update. The mock DB
    // delays writes so this proves the backend drains pending progression writes.
    server.kill('SIGTERM');
    await Promise.race([
      new Promise(resolve => server.once('exit', resolve)),
      wait(10000).then(() => { throw new Error('Backend did not shut down. ' + output); })
    ]);
    assert.equal(server.exitCode, 0, 'Backend must shut down cleanly. ' + output);
    assert.equal(persistedProgression.totalRuns, 3, 'All three completed runs must be persisted');
    assert.ok(persistedProgression.credits >= 1234, 'Progression rewards must reach the database before shutdown');
  } finally {
    if (socket && socket.readyState !== WebSocket.CLOSED) socket.terminate();
    if (server.exitCode === null) {
      server.kill('SIGKILL');
      await new Promise(resolve => server.once('exit', resolve));
    }
    await new Promise(resolve => database.close(resolve));
  }
});
