import { spawn, execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(root, 'showcase', 'output');
const temporaryDirectory = path.join(os.tmpdir(), 'astrogue-showcase-capture-' + process.pid);
const electron = path.join(root, 'node_modules', 'electron', 'dist', 'electron');
const debugPort = 9237;
const frameRate = 12;
const duration = 8;
const scenarios = [
  { file: 'movement', title: 'MOVEMENT SYSTEM', action: 'start', keys: ['KeyW', 'KeyD'] },
  { file: 'combat', title: 'COMBAT SYSTEMS', action: 'start', keys: ['KeyF', 'KeyD'] },
  { file: 'waves', title: 'TEN WAVE CAMPAIGN', action: 'wave', wave: 8, keys: ['KeyF', 'KeyA'] },
  { file: 'hivemind', title: 'THE HIVEMIND', action: 'hivemind', keys: ['KeyF'] },
  { file: 'eye-boss', title: 'THE WATCHER', action: 'eye', keys: ['KeyF'] },
  { file: 'skills', title: 'RUN SKILL SYSTEM', action: 'cards', keys: [] },
  { file: 'ships', title: 'SHIPYARD', screen: 'hangar' },
  { file: 'saves', title: 'PERSISTENT RUNS', action: 'start', screen: 'saves', keys: [] },
  { file: 'shop', title: 'PRISM EXCHANGE', action: 'prisms', screen: 'shop', keys: [] },
  { file: 'audio', title: 'PROCEDURAL AUDIO', action: 'start', keys: ['KeyF', 'KeyD'], sound: true }
];

let application;
let socket;
let nextId = 0;
const pending = new Map();

function request(method, params = {}) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error('DevTools request timed out: ' + method));
    }, 30000);
    pending.set(id, { resolve, reject, timeout });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await request('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Browser evaluation failed');
  return result.result?.value;
}

async function connectDevTools() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const pages = await fetch('http://127.0.0.1:' + debugPort + '/json/list').then(response => response.json());
      const page = pages.find(item => item.type === 'page' && item.webSocketDebuggerUrl);
      if (page) {
        socket = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          socket.once('open', resolve);
          socket.once('error', reject);
        });
        socket.on('message', raw => {
          const message = JSON.parse(raw.toString());
          if (!message.id || !pending.has(message.id)) return;
          const item = pending.get(message.id);
          pending.delete(message.id);
          clearTimeout(item.timeout);
          if (message.error) item.reject(new Error(message.error.message));
          else item.resolve(message.result || {});
        });
        await request('Page.enable');
        await request('Runtime.enable');
        await request('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
        return;
      }
    } catch {}
    await delay(250);
  }
  throw new Error('Electron DevTools endpoint did not become available');
}

async function waitForReady() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const ready = await evaluate("Boolean(window.astrogueStartRun && window.astrogueConnection === 'LINK ESTABLISHED')");
    if (ready) return;
    await delay(250);
  }
  throw new Error('Astrogue did not finish loading');
}

async function captureFrames(name, seconds, setup) {
  const directory = path.join(temporaryDirectory, name);
  await mkdir(directory, { recursive: true });
  if (setup) await setup();
  await delay(1200);
  const audioPath = path.join(temporaryDirectory, name + '.wav');
  let audioRecorder = null;
  if (name === 'audio') {
    let audioSource = process.env.ASTROGUE_AUDIO_SOURCE;
    if (!audioSource) {
      try { audioSource = execFileSync('pactl', ['get-default-sink'], { encoding: 'utf8' }).trim() + '.monitor'; } catch {}
    }
    if (audioSource) {
      audioRecorder = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'pulse', '-i', audioSource, '-ac', '2', '-ar', '48000', audioPath], { stdio: 'ignore' });
      await delay(300);
    }
  }
  const totalFrames = seconds * frameRate;
  for (let frame = 0; frame < totalFrames; frame += 1) {
    const shot = await request('Page.captureScreenshot', { format: 'jpeg', quality: 85, fromSurface: true, captureBeyondViewport: false });
    await writeFile(path.join(directory, String(frame).padStart(5, '0') + '.jpg'), Buffer.from(shot.data, 'base64'));
    await delay(1000 / frameRate);
  }
  if (audioRecorder && audioRecorder.exitCode === null) {
    await new Promise(resolve => {
      audioRecorder.once('exit', resolve);
      audioRecorder.kill('SIGINT');
    });
  }
  const output = path.join(outputDirectory, name + '.mp4');
  const ffmpegArgs = ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(frameRate), '-i', path.join(directory, '%05d.jpg')];
  if (audioRecorder && existsSync(audioPath)) ffmpegArgs.push('-i', audioPath, '-c:a', 'aac', '-b:a', '128k', '-shortest');
  else ffmpegArgs.push('-an');
  ffmpegArgs.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output);
  const ffmpeg = spawn('ffmpeg', ffmpegArgs, { stdio: 'inherit' });
  await new Promise((resolve, reject) => {
    ffmpeg.once('error', reject);
    ffmpeg.once('exit', code => code === 0 ? resolve() : reject(new Error('ffmpeg exited with ' + code)));
  });
  console.log('Recorded actual app gameplay: ' + output);
}

async function press(code, type) {
  await request('Input.dispatchKeyEvent', {
    type,
    key: code === 'Space' ? ' ' : code.replace(/^Key/, '').toLowerCase(),
    code,
    windowsVirtualKeyCode: code === 'Space' ? 32 : code.charCodeAt(code.length - 1),
    nativeVirtualKeyCode: code === 'Space' ? 32 : code.charCodeAt(code.length - 1)
  });
}

async function releaseKeys(keys) {
  for (const key of keys) await press(key, 'keyUp');
}

async function runGameplayScenario(scenario) {
  if (scenario.sound) await evaluate("localStorage.setItem('astrogue-sound', 'on'); window.astrogueSound.enabled = true;");
  await evaluate("window.astrogueShowcase(" + JSON.stringify(scenario.action) + ", " + JSON.stringify(scenario.wave || 1) + ")");
  await delay(400);
  await request('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 920, y: 330 });
  for (const key of scenario.keys || []) await press(key, 'keyDown');
  await captureFrames(scenario.file, duration, async () => {});
  await releaseKeys(scenario.keys || []);
}

async function setScreen(screen) {
  await evaluate("(() => { const element = document.querySelector('main.app'); const scope = angular.element(element).scope(); scope.$apply(() => { scope.app.screen = " + JSON.stringify(screen) + "; }); })()");
}

async function runMenuScenario(scenario) {
  if (scenario.action === 'start') {
    await evaluate("window.astrogueShowcase('start')");
    await delay(500);
    await evaluate("window.astrogueSaveRun(1)");
    await delay(400);
    await evaluate("window.astrogueReturnToCommand()");
    await delay(500);
  } else if (scenario.action) {
    await evaluate("window.astrogueShowcase(" + JSON.stringify(scenario.action) + ")");
    await delay(500);
  }
  await setScreen(scenario.screen);
  await captureFrames(scenario.file, 5);
}

async function main() {
  if (process.argv.includes('--list')) {
    for (const scenario of scenarios) console.log(scenario.file + '  ' + scenario.title);
    return;
  }
  if (!existsSync(electron)) throw new Error('Electron executable not found: ' + electron);
  const selectedFiles = process.argv.find(argument => argument.startsWith('--only='))?.slice(7).split(',');
  const selectedScenarios = selectedFiles ? scenarios.filter(scenario => selectedFiles.includes(scenario.file)) : scenarios;
  if (selectedFiles && selectedScenarios.length !== selectedFiles.length) throw new Error('Unknown showcase in: ' + selectedFiles.join(', '));
  await rm(temporaryDirectory, { recursive: true, force: true });
  await mkdir(outputDirectory, { recursive: true });
  application = spawn(electron, [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + path.join(temporaryDirectory, 'profile'),
    '--window-size=1280,720',
    root
  ], {
    cwd: root,
    env: {
      ...process.env,
      ASTROGUE_SHOWCASE: '1',
      ASTROGUE_SAVE_PATH: path.join(temporaryDirectory, 'progression.json'),
      ASTROGUE_SAVE_SLOTS_PATH: path.join(temporaryDirectory, 'save-slots.json'),
      PORT: '8187',
      HOST: '127.0.0.1'
    },
    stdio: 'inherit'
  });
  try {
    await connectDevTools();
    await waitForReady();
    await evaluate("localStorage.setItem('astrogue-sound', 'off')");
    await evaluate("document.getElementById('enterMainMenu')?.click()");
    await delay(300);
    for (const scenario of selectedScenarios) {
      console.log('Capturing ' + scenario.title);
      if (scenario.screen) await runMenuScenario(scenario);
      else await runGameplayScenario(scenario);
    }
    console.log('All showcase captures are genuine Electron-rendered Astrogue sessions.');
  } finally {
    if (socket) socket.close();
    if (application && !application.killed) application.kill('SIGTERM');
  }
}

main().catch(error => {
  console.error(error);
  if (application && !application.killed) application.kill('SIGTERM');
  process.exitCode = 1;
});
