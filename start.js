const { spawn } = require('node:child_process');
const path = require('node:path');

const root = __dirname;
const environment = { ...process.env, ELECTRON_RUN_AS_NODE: process.env.ELECTRON_RUN_AS_NODE || '1' };
const databaseProcess = spawn(process.execPath, [path.join(root, 'database/server.js')], {
  cwd: root,
  env: environment,
  stdio: 'inherit'
});

let businessProcess = null;
let stopping = false;

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function waitForDatabaseService() {
  const host = process.env.ASTROGUE_DB_SERVICE_HOST || '127.0.0.1';
  const port = Number(process.env.ASTROGUE_DB_SERVICE_PORT) || 8081;
  const url = process.env.ASTROGUE_DB_SERVICE_URL || 'http://' + host + ':' + port;

  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (stopping || databaseProcess.exitCode !== null) return false;
    try {
      const response = await fetch(url.replace(/\/$/, '') + '/health', {
        signal: AbortSignal.timeout(500)
      });
      if (response.ok) return true;
    } catch {}
    await wait(200);
  }
  console.warn('[Astrogue] Database service did not become ready; the game will use local saves.');
  return false;
}

async function stopChildren() {
  if (stopping) return;
  stopping = true;

  // Keep the database alive while the business process drains pending writes.
  if (businessProcess && businessProcess.exitCode === null) {
    const businessClosed = new Promise(resolve => businessProcess.once('exit', resolve));
    businessProcess.kill('SIGTERM');
    await Promise.race([businessClosed, wait(9000)]);
    if (businessProcess.exitCode === null) businessProcess.kill('SIGKILL');
  }

  if (databaseProcess && databaseProcess.exitCode === null) {
    const databaseClosed = new Promise(resolve => databaseProcess.once('exit', resolve));
    databaseProcess.kill('SIGTERM');
    await Promise.race([databaseClosed, wait(2500)]);
    if (databaseProcess.exitCode === null) databaseProcess.kill('SIGKILL');
  }
}

async function start() {
  await waitForDatabaseService();
  if (stopping) return;

  const businessPath = path.join(root, 'business/server.js');
  const businessArgs = process.env.ASTROGUE_DEV_WATCH === '1'
    ? ['--watch', businessPath]
    : [businessPath];

  businessProcess = spawn(process.execPath, businessArgs, {
    cwd: root,
    env: environment,
    stdio: 'inherit'
  });

  businessProcess.on('exit', (code, signal) => {
    if (!stopping) {
      console.log('[Astrogue] Business backend stopped:', code ?? signal);
      stopChildren();
      process.exitCode = code || 0;
    }
  });

  databaseProcess.on('exit', (code, signal) => {
    if (!stopping && code !== 0) {
      console.warn('[Astrogue] Database service stopped:', code ?? signal);
    }
  });
}

process.on('SIGINT', () => { void stopChildren(); });
process.on('SIGTERM', () => { void stopChildren(); });

start().catch(error => {
  console.error('[Astrogue] Startup failed:', error.message);
  void stopChildren();
  process.exitCode = 1;
});
