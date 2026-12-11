const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const WebSocket = require('ws');

const port = 18000 + Math.floor(Math.random() * 20000);
const baseUrl = 'http://127.0.0.1:' + port;
let bridge;
let bridgeOutput = '';

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function waitForServer() {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return response;
    } catch (error) {
      await wait(100);
    }
  }
  throw new Error('Bridge did not become ready. Output: ' + bridgeOutput);
}

function waitForMessage(socket, predicate, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('message', onMessage);
      reject(new Error('Timed out waiting for worker message. Output: ' + bridgeOutput));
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
  bridge = spawn(process.execPath, ['bridge.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ASTROGUE_SAVE_PATH: '/tmp/astrogue-integration-' + process.pid + '.json', ASTROGUE_SAVE_SLOTS_PATH: '/tmp/astrogue-integration-slots-' + process.pid + '.json' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  bridge.stdout.setEncoding('utf8');
  bridge.stderr.setEncoding('utf8');
  bridge.stdout.on('data', chunk => { bridgeOutput += chunk; });
  bridge.stderr.on('data', chunk => { bridgeOutput += chunk; });
  await waitForServer();
});

after(async () => {
  if (!bridge || bridge.exitCode !== null) return;
  bridge.kill('SIGTERM');
  await Promise.race([
    new Promise(resolve => bridge.once('exit', resolve)),
    wait(2500)
  ]);
  if (bridge.exitCode === null) bridge.kill('SIGKILL');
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

  const privateFile = await fetch(baseUrl + '/%2e%2e/bridge.js');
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

    const menuSnapshot = waitForMessage(socket, message => message.t === 'snapshot' && message.phase === 'menu');
    socket.send(JSON.stringify({ t: 'menu' }));
    await menuSnapshot;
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
