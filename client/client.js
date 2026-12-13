const canvas = document.getElementById('gameCanvas');
const renderer = new Renderer(canvas);

const elements = {
  menu: document.getElementById('menu'),
  titleScreen: document.getElementById('titleScreen'),
  mainMenu: document.getElementById('mainMenu'),
  gameOver: document.getElementById('gameOver'),
  victory: document.getElementById('victory'),
  cards: document.getElementById('cards'),
  classGrid: document.getElementById('classGrid'),
  cardRow: document.getElementById('cardRow'),
  sidePanel: document.getElementById('sidePanel'),
  wavePanel: document.getElementById('wavePanel'),
  connection: document.getElementById('connection'),
  connectionText: document.getElementById('connectionText'),
  hpValue: document.getElementById('hpValue'),
  hpFill: document.getElementById('hpFill'),
  xpValue: document.getElementById('xpValue'),
  xpFill: document.getElementById('xpFill'),
  pilotName: document.getElementById('pilotName'),
  fireState: document.getElementById('fireState'),
  dashState: document.getElementById('dashState'),
  ultimateRow: document.getElementById('ultimateRow'),
  ultimateState: document.getElementById('ultimateState'),
  waveNumber: document.getElementById('waveNumber'),
  waveState: document.getElementById('waveState'),
  scoreValue: document.getElementById('scoreValue'),
  deathResult: document.getElementById('deathResult'),
  victoryResult: document.getElementById('victoryResult'),
  fpsValue: document.getElementById('fpsValue'),
  toast: document.getElementById('toast'),
  settings: document.getElementById('settings'),
  bindingGrid: document.getElementById('bindingGrid'),
  ultimateHint: document.getElementById('ultimateHint'),
  moveHint: document.getElementById('moveHint'),
  fireHint: document.getElementById('fireHint'),
  dashHint: document.getElementById('dashHint'),
  ultimateKeyHint: document.getElementById('ultimateKeyHint')
};

const classes = [
  { id: 1, name: 'Casual', color: '#4d9fff', desc: 'A dependable frame with balanced systems.', stats: '100 HP · BALANCED' },
  { id: 2, name: 'Assassin', color: '#d46bff', desc: 'Fast movement, high damage and an evasive dash.', stats: '70 HP · HIGH DAMAGE' },
  { id: 3, name: 'Tank', color: '#64d99b', desc: 'Heavy hull, slow systems and a starting shield.', stats: '150 HP · SHIELDED' },
  { id: 4, name: 'Rapier', color: '#ffca70', desc: 'Melee-only duelist with a sweeping energy blade.', stats: '80 HP · MELEE' },
  { id: 5, name: 'Prism', color: '#c18aff', desc: 'Fragile spectrum craft with a devastating beam.', stats: '40 HP · PRISM BEAM [E]' }
];

let ws = null;
let reconnectTimer = null;
let reconnectDelay = 700;
let workerReady = false;
let toastTimer = null;
let lastFrameTime = performance.now();
let frameCounter = 0;
let fpsElapsed = 0;
let previousSnapshot = null;
let currentSnapshot = { phase: 'menu', player: null, enemies: [], projectiles: [], orbs: [], chests: [], fx: [], acidPuddles: [], cards: [], score: 0 };
let input = { up: false, down: false, left: false, right: false };
let pointer = { x: 640, y: 360 };
let lastInputSend = 0;
let lastUiPhase = null;
let lastCardsKey = '';
let pickPending = false;
let bindingCapture = null;
const qwertyBindings = { up: 'w', down: 's', left: 'a', right: 'd', fire: 'f', dash: ' ', ultimate: 'e', prismChain: 'q', prismSurge: 'r', prismGodMode: 'g' };
const azertyBindings = { up: 'z', down: 's', left: 'q', right: 'd', fire: 'f', dash: ' ', ultimate: 'e', prismChain: 'a', prismSurge: 'r', prismGodMode: 'g' };
const bindingLabels = { up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right', fire: 'Auto fire', dash: 'Dash', ultimate: 'Prism spectrum', prismChain: 'Prism chain beam', prismSurge: 'Prism surge laser', prismGodMode: 'Prism god mode' };
let keybinds = (() => { try { return { ...qwertyBindings, ...JSON.parse(localStorage.getItem('astrogue-keybinds') || '{}') }; } catch { return { ...qwertyBindings }; } })();

function setConnection(online, label) {
  elements.connection.classList.toggle('online', online);
  elements.connection.classList.toggle('offline', !online);
  window.astrogueConnection = label || (online ? 'LINK ESTABLISHED' : 'RECONNECTING');
  window.dispatchEvent(new CustomEvent('astrogue:connection', { detail: window.astrogueConnection }));
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.add('hidden'), 2600);
}

function connectWebSocket() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(protocol + '//' + location.host);

  ws.addEventListener('open', () => {
    reconnectDelay = 700;
    setConnection(true);
    showToast('BRIDGE LINK ESTABLISHED');
    sendMessage({ t: 'saveList' });
  });

  ws.addEventListener('message', event => {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch (error) {
      return;
    }
    if (msg.t === 'snapshot') {
      previousSnapshot = currentSnapshot;
      currentSnapshot = msg;
      updateUI();
      if (window.astrogueSound && msg.player && previousSnapshot && previousSnapshot.player) {
        if (msg.player.hp < previousSnapshot.player.hp) window.astrogueSound.play('hit');
        if (msg.player.dashing && !previousSnapshot.player.dashing) window.astrogueSound.play('dash');
        if (msg.player.shootOn && msg.projectiles.length > previousSnapshot.projectiles.length) window.astrogueSound.play('fire');
        if ((msg.enemies || []).length < (previousSnapshot.enemies || []).length) window.astrogueSound.play('kill');
        if (msg.player.level > previousSnapshot.player.level) window.astrogueSound.play('level');
      }
    } else if (msg.t === 'phase') {
      currentSnapshot.phase = msg.phase;
      updateUI();
    } else if (msg.t === 'stars') {
      renderer.generateStars(msg.seed, msg.worldWidth, msg.worldHeight);
    } else if (msg.t === 'status') {
      const ready = msg.worker === 'ready';
      workerReady = ready;
      if (msg.database && msg.database !== databaseMode) {
        databaseMode = msg.database;
        if (ready) showToast(databaseMode === 'mariadb' ? 'DATABASE LINK ESTABLISHED' : 'DATABASE OFFLINE — LOCAL SAVES ACTIVE');
      }
      window.astrogueDevMode = msg.devMode === true;
      window.dispatchEvent(new CustomEvent('astrogue:devMode', { detail: window.astrogueDevMode }));
      setConnection(ready, ready ? 'LINK ESTABLISHED' : 'WORKER ' + String(msg.worker || 'STARTING').toUpperCase());
    } else if (msg.t === 'pickResult') {
      if (msg.accepted) {
        pickPending = false;
        lastCardsKey = '';
        showToast('UPGRADE INSTALLED');
      } else {
        pickPending = false;
        elements.cardRow.querySelectorAll('button').forEach(button => { button.disabled = false; });
        showToast(msg.reason || 'SKILL SELECTION REJECTED');
      }
    } else if (msg.t === 'progression') {
      window.astrogueProgression = msg;
      window.dispatchEvent(new CustomEvent('astrogue:progression', { detail: msg }));
    } else if (msg.t === 'purchaseResult') {
      if (msg.accepted) showToast(msg.className.toUpperCase() + ' FRAME AUTHORIZED');
      else showToast(msg.reason || 'PURCHASE REJECTED');
    } else if (msg.t === 'startResult') {
      if (!msg.accepted) {
        window.astrogueScreen = 'hangar';
        window.dispatchEvent(new CustomEvent('astrogue:screen', { detail: 'hangar' }));
        showToast(msg.reason || 'FRAME LOCKED');
      }
    } else if (msg.t === 'saveSlots') {
      window.astrogueSaveSlots = msg.slots || [];
      window.dispatchEvent(new CustomEvent('astrogue:saveSlots', { detail: window.astrogueSaveSlots }));
    } else if (msg.t === 'loadResult') {
      if (msg.accepted) { window.astrogueScreen = 'game'; window.dispatchEvent(new CustomEvent('astrogue:screen', { detail: 'game' })); showToast('RUN RESTORED'); }
    } else if (msg.t === 'shopResult') {
      showToast(msg.accepted ? 'PERMANENT SKILL INSTALLED' : (msg.reason || 'SHOP PURCHASE REJECTED'));
    } else if (msg.t === 'cheatResult') {
      showToast(msg.accepted ? 'DEVELOPER CHEAT APPLIED' : (msg.reason || 'CHEAT REJECTED'));
    } else if (msg.t === 'bossSpawn') {
      if (window.astrogueSound) window.astrogueSound.play('boss');
      renderer.triggerNova();
      window.dispatchEvent(new CustomEvent('astrogue:bossSpawn', { detail: msg.boss }));
    } else if (msg.t === 'runResult') {
      window.astrogueRunResult = msg;
      window.dispatchEvent(new CustomEvent('astrogue:runResult', { detail: msg }));
    } else if (msg.t === 'error') {
      showToast(msg.message || 'WORKER ERROR');
    }
  });

  ws.addEventListener('error', () => setConnection(false));
  ws.addEventListener('close', () => {
    workerReady = false;
    setConnection(false);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectWebSocket, reconnectDelay);
    reconnectDelay = Math.min(5000, reconnectDelay * 1.6);
  });
}

function sendMessage(message) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
    return true;
  }
  return false;
}

function hideAllOverlays() {
  window.astrogueScreen = 'game';
  window.dispatchEvent(new CustomEvent('astrogue:screen', { detail: 'game' }));
}

function startClassRun(classId, slot) {
  if (!workerReady) {
    showToast('SIMULATION WORKER IS STARTING');
    return false;
  }
  if (!sendMessage({ t: 'start', classId, slot })) {
    showToast('BRIDGE OFFLINE — RETRYING CONNECTION');
    return false;
  }
  hideAllOverlays();
  return true;
}

function purchaseShip(classId) {
  if (!sendMessage({ t: 'purchase', classId })) {
    showToast('BRIDGE OFFLINE — PURCHASE NOT SENT');
    return false;
  }
  showToast('AUTHORIZING FRAME...');
  return true;
}

window.astrogueStartRun = startClassRun;
window.astrogueSaveRun = slot => sendMessage({ t: 'saveRequest', slot });
window.astrogueResumeRun = () => sendMessage({ t: 'resume' });
window.astrogueLoadSave = data => sendMessage({ t: 'loadSave', data });
window.astrogueDeleteSave = slot => sendMessage({ t: 'deleteSave', slot });
window.astrogueBuySkill = (classId, skillId) => sendMessage({ t: 'buySkill', classId, skillId });
window.astrogueCheat = (credits, unlockAll) => sendMessage({ t: 'cheat', credits, unlockAll });
window.astrogueShowcase = (action, wave) => sendMessage({ t: 'showcase', action, wave });
window.astroguePurchaseShip = purchaseShip;

function submitSkillPick(index) {
  if (pickPending) return;
  if (!Number.isInteger(index) || index < 1 || index > currentSnapshot.cards.length) return;
  if (!sendMessage({ t: 'pick', index })) {
    showToast('BRIDGE OFFLINE — SKILL NOT SELECTED');
    return;
  }
  pickPending = true;
  elements.cardRow.querySelectorAll('button').forEach(item => { item.disabled = true; });
  showToast('INSTALLING UPGRADE');
}

function createSkillCards(cards) {
  elements.cardRow.replaceChildren();
  pickPending = false;
  cards.forEach((card, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'skill-card' + (card.isRepair ? ' repair' : '');
    button.dataset.cardIndex = String(index + 1);
    const number = document.createElement('div');
    number.className = 'index';
    number.textContent = 'SYSTEM UPGRADE // 0' + (index + 1);
    const title = document.createElement('h3');
    title.textContent = card.name;
    const short = document.createElement('div');
    short.className = 'short';
    short.textContent = card.short;
    const long = document.createElement('div');
    long.className = 'long';
    long.textContent = card.long;
    button.append(number, title, short, long);
    button.addEventListener('click', () => {
      if (window.astrogueSound) window.astrogueSound.play('purchase');
      submitSkillPick(index + 1);
    });
    button.addEventListener('pointermove', event => {
      const rect = button.getBoundingClientRect();
      button.style.setProperty('--float-x', ((event.clientX - rect.left) / rect.width - 0.5) * 7 + 'px');
      button.style.setProperty('--float-y', ((event.clientY - rect.top) / rect.height - 0.5) * 6 + 'px');
    });
    button.addEventListener('pointerleave', () => {
      button.style.setProperty('--float-x', '0px');
      button.style.setProperty('--float-y', '0px');
    });
    if (card.stacks > 0) {
      const stack = document.createElement('span');
      stack.className = 'stack';
      stack.textContent = 'STACK ' + card.stacks;
      button.appendChild(stack);
    }
    elements.cardRow.appendChild(button);
  });
}



function updateUI() {
  const phase = currentSnapshot.phase || 'menu';
  window.astrogueSnapshot = currentSnapshot;
  window.dispatchEvent(new CustomEvent('astrogue:snapshot', { detail: currentSnapshot }));
  if (phase !== lastUiPhase) {
    if (phase === 'playing' || phase === 'cards' || phase === 'paused' || phase === 'dying') hideAllOverlays();
    lastUiPhase = phase;
  }
  if (phase !== 'cards') pickPending = false;
  if (phase === 'cards') {
    const cardsKey = JSON.stringify(currentSnapshot.cards || []);
    if (cardsKey !== lastCardsKey) {
      createSkillCards(currentSnapshot.cards || []);
      lastCardsKey = cardsKey;
    }
  } else {
    lastCardsKey = '';
  }
}

function sendInput(now) {
  if (now - lastInputSend < 50) return;
  lastInputSend = now;
  sendMessage({ t: 'input', mx: pointer.x + renderer.cameraX, my: pointer.y + renderer.cameraY, keys: input });
}

function resizeCanvas() {
  renderer.displayScaleX = canvas.width / canvas.getBoundingClientRect().width;
  renderer.displayScaleY = canvas.height / canvas.getBoundingClientRect().height;
}

function updatePointer(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = (event.clientX - rect.left) * canvas.width / rect.width;
  pointer.y = (event.clientY - rect.top) * canvas.height / rect.height;
}

function displayKey(key) {
  if (key === ' ') return 'SPACE';
  if (key.startsWith('arrow')) return key.slice(5).toUpperCase();
  return key.toUpperCase();
}

function updateControlHints() {
  const moveKeys = [keybinds.up, keybinds.left, keybinds.down, keybinds.right].map(displayKey).join(' ');
  window.astrogueKeyHints = {
    move: moveKeys,
    fire: displayKey(keybinds.fire),
    dash: displayKey(keybinds.dash),
    ultimate: displayKey(keybinds.ultimate),
    prismChain: displayKey(keybinds.prismChain),
    prismSurge: displayKey(keybinds.prismSurge),
    prismGodMode: displayKey(keybinds.prismGodMode)
  };
  window.dispatchEvent(new CustomEvent('astrogue:keybinds', { detail: window.astrogueKeyHints }));
}

function normalizeKey(key) {
  return key === 'spacebar' || key === ' ' ? ' ' : key.toLowerCase();
}

function renderBindings() {
  elements.bindingGrid.replaceChildren();
  Object.keys(bindingLabels).forEach(action => {
    const row = document.createElement('div');
    row.className = 'binding-row';
    const label = document.createElement('span');
    label.textContent = bindingLabels[action];
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = bindingCapture === action ? 'PRESS KEY' : (keybinds[action] === ' ' ? 'SPACE' : keybinds[action].toUpperCase());
    button.classList.toggle('listening', bindingCapture === action);
    button.addEventListener('click', () => { bindingCapture = action; renderBindings(); });
    row.append(label, button);
    elements.bindingGrid.appendChild(row);
  });
}

function applyPreset(preset) {
  keybinds = { ...(preset === 'azerty' ? azertyBindings : qwertyBindings) };
  localStorage.setItem('astrogue-keybinds', JSON.stringify(keybinds));
  bindingCapture = null;
  renderBindings();
  updateControlHints();
}

function setKey(event, pressed) {
  const key = normalizeKey(event.key);
  if (pressed && !event.repeat && event.code === 'Tab' && !bindingCapture && currentSnapshot.phase !== 'cards' && currentSnapshot.phase !== 'menu' && currentSnapshot.phase !== 'gameover' && currentSnapshot.phase !== 'victory') {
    event.preventDefault();
    if (currentSnapshot.phase === 'paused') sendMessage({ t: 'resume' });
    else if (currentSnapshot.phase === 'playing') sendMessage({ t: 'pause' });
    return;
  }
  if (pressed && bindingCapture) {
    event.preventDefault();
    keybinds[bindingCapture] = key;
    localStorage.setItem('astrogue-keybinds', JSON.stringify(keybinds));
    bindingCapture = null;
    renderBindings();
    updateControlHints();
    return;
  }
  if (elements.settings && !elements.settings.classList.contains('ng-hide')) return;
  if (event.target.closest('input, select, textarea')) return;
  if (key === keybinds.up || key === 'arrowup') input.up = pressed;
  if (key === keybinds.down || key === 'arrowdown') input.down = pressed;
  if (key === keybinds.left || key === 'arrowleft') input.left = pressed;
  if (key === keybinds.right || key === 'arrowright') input.right = pressed;
  if (pressed && !event.repeat && key === keybinds.fire) sendMessage({ t: 'key', k: 'f' });
  if (pressed && !event.repeat && key === keybinds.dash) {
    event.preventDefault();
    sendMessage({ t: 'key', k: 'space' });
  }
  if (pressed && !event.repeat && key === keybinds.ultimate) sendMessage({ t: 'key', k: 'e' });
  if (pressed && !event.repeat && key === keybinds.prismChain) sendMessage({ t: 'key', k: 'q' });
  if (pressed && !event.repeat && key === keybinds.prismSurge) sendMessage({ t: 'key', k: 'r' });
  if (pressed && !event.repeat && key === keybinds.prismGodMode) sendMessage({ t: 'key', k: 'g' });
}

window.addEventListener('keydown', event => {
  if (event.ctrlKey && event.shiftKey && event.code === 'KeyD' && window.astrogueDevMode) {
    event.preventDefault();
    window.dispatchEvent(new CustomEvent('astrogue:toggleDevPanel'));
  }
  setKey(event, true);
});
window.addEventListener('keyup', event => setKey(event, false));
window.astrogueOpenSettings = function () { renderBindings(); };
window.astrogueCloseSettings = function () { bindingCapture = null; };
window.astrogueReturnToCommand = function () {
  currentSnapshot = { ...currentSnapshot, phase: 'menu', player: null, enemies: [], projectiles: [], orbs: [], chests: [], fx: [], acidPuddles: [], cards: [] };
  lastUiPhase = 'menu';
  window.astrogueScreen = 'main';
  window.dispatchEvent(new CustomEvent('astrogue:screen', { detail: 'main' }));
  window.astrogueSnapshot = currentSnapshot;
  window.dispatchEvent(new CustomEvent('astrogue:snapshot', { detail: currentSnapshot }));
  sendMessage({ t: 'menu' });
};
document.getElementById('qwertyPreset').addEventListener('click', () => applyPreset('qwerty'));
document.getElementById('azertyPreset').addEventListener('click', () => applyPreset('azerty'));
window.addEventListener('blur', () => {
  input = { up: false, down: false, left: false, right: false };
  sendInput(performance.now());
});
canvas.addEventListener('pointermove', updatePointer);
canvas.addEventListener('contextmenu', event => event.preventDefault());

function gameLoop(now) {
  const delta = Math.min(0.1, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  frameCounter += 1;
  fpsElapsed += delta;
  if (fpsElapsed >= 0.5) {
    window.astrogueFps = Math.round(frameCounter / fpsElapsed) + ' FPS';
    window.dispatchEvent(new CustomEvent('astrogue:fps', { detail: window.astrogueFps }));
    frameCounter = 0;
    fpsElapsed = 0;
  }
  sendInput(now);
  renderer.render(currentSnapshot, now / 1000);
  requestAnimationFrame(gameLoop);
}

renderBindings();
updateControlHints();
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
connectWebSocket();
requestAnimationFrame(gameLoop);

