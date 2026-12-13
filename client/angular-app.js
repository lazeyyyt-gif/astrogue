(function () {
  'use strict';

  const app = angular.module('astrogue', []);

  app.controller('AstrogueController', function ($scope) {
    const controller = this;
    controller.screen = window.astrogueScreen || 'title';
    controller.phase = 'menu';
    controller.credits = 0;
    controller.prisms = 0;
    controller.permanentSkills = {};
    controller.saveSlots = [1, 2, 3].map(slot => ({ slot, data: null }));
    controller.selectedSlot = 1;
    controller.devEnabled = false;
    controller.devPanelOpen = false;
    controller.soundEnabled = localStorage.getItem('astrogue-sound') !== 'off';
    controller.shopClassId = 1;
    controller.unlocked = { Casual: true };
    controller.costs = { Casual: 0, Assassin: 200, Tank: 500, Rapier: 800, Prism: 1200 };
    controller.hp = 0;
    controller.maxHp = 100;
    controller.hpRatio = 0;
    controller.xpRatio = 0;
    controller.xpText = 'LV 01 · 0 / 35 XP';
    controller.pilotName = 'CASUAL';
    controller.fireState = 'OFF [F]';
    controller.fireColor = 'var(--text)';
    controller.dashState = 'READY [SPACE]';
    controller.dashColor = 'var(--cyan)';
    controller.ultimateState = 'LOCKED [E]';
    controller.isPrism = false;
    controller.waveNumber = '01';
    controller.totalWaves = 15;
    controller.waveState = 'HOSTILES INBOUND';
    controller.scoreText = '000000';
    controller.fpsText = '-- FPS';
    controller.connectionText = 'CONNECTING';
    controller.moveHint = 'W A S D';
    controller.fireHint = 'F';
    controller.dashHint = 'SPACE';
    controller.ultimateKeyHint = 'E';
    controller.prismChainHint = 'Q';
    controller.prismSurgeHint = 'R';
    controller.prismGodModeHint = 'G';
    controller.prismChainState = 'READY [Q]';
    controller.prismSurgeState = 'READY [R]';
    controller.prismGodModeState = 'OFF [G]';
    controller.deathResult = 'Your vessel has been overwhelmed. Refit and try again.';
    controller.victoryResult = 'All hostile waves eliminated. Sector secured.';

    controller.ships = [
      { id: 1, name: 'Casual', color: '#4d9fff', shape: 'triangle', desc: 'A dependable frame with balanced systems.', stats: '100 HP · BALANCED' },
      { id: 2, name: 'Assassin', color: '#d46bff', shape: 'dart', desc: 'Fast movement, high damage and an evasive dash.', stats: '70 HP · HIGH DAMAGE' },
      { id: 3, name: 'Tank', color: '#64d99b', shape: 'heavy', desc: 'Heavy hull, slow systems and a starting shield.', stats: '150 HP · SHIELDED' },
      { id: 4, name: 'Rapier', color: '#ffca70', shape: 'rapier', desc: 'Melee-only duelist with a sweeping energy blade.', stats: '80 HP · MELEE' },
      { id: 5, name: 'Prism', color: '#c18aff', shape: 'prism', desc: 'Fragile spectrum craft with a devastating beam.', stats: '40 HP · PRISM BEAM' }
    ];

    controller.shopItems = [
      { id: 'multishot', name: 'Multishot Array', description: 'Add a permanent cannon projectile.', cost: 100, max: 3 },
      { id: 'shield', name: 'Shield Matrix', description: 'Start each run with 20 shield points.', cost: 100, max: 3 },
      { id: 'fastShooting', name: 'Accelerated Feed', description: 'Permanently increase firing rate.', cost: 100, max: 3 },
      { id: 'quickDash', name: 'Overdrive Thrusters', description: 'Permanently increase dash speed.', cost: 100, max: 3 },
      { id: 'blades', name: 'Orbiting Blades', description: 'Start each run with two extra blades.', cost: 150, max: 3 },
      { id: 'rocket', name: 'Missile Rack', description: 'Start each run with homing rockets.', cost: 150, max: 3 },
      { id: 'ricochet', name: 'Ricochet Core', description: 'Add permanent projectile bounces.', cost: 200, max: 2 }
    ];
    controller.shopSkillCount = function (skillId) {
      const ship = controller.ships.find(item => item.id === Number(controller.shopClassId));
      return controller.permanentSkills[ship ? ship.name : 'Casual']?.[skillId] || 0;
    };
    controller.isUnlocked = function (ship) {
      return controller.unlocked[ship.name] === true || ship.name === 'Casual';
    };
    controller.enterMainMenu = function () { controller.screen = 'main'; };
    controller.openHangar = function () { controller.screen = 'hangar'; };
    controller.backToMain = function () { controller.screen = 'main'; };
    controller.openSettings = function () {
      controller.screen = 'settings';
      if (window.astrogueOpenSettings) window.astrogueOpenSettings();
    };
    controller.closeSettings = function () {
      controller.screen = 'main';
      if (window.astrogueCloseSettings) window.astrogueCloseSettings();
    };
    controller.start = function (ship) {
      const slot = controller.saveSlots.find(item => item.slot === controller.selectedSlot);
      if (!controller.isUnlocked(ship) || !slot || slot.data) return;
      if (window.astrogueStartRun && window.astrogueStartRun(ship.id, controller.selectedSlot)) controller.screen = 'game';
    };
    controller.selectSlot = function (slot) {
      const entry = controller.saveSlots.find(item => item.slot === slot);
      if (entry && !entry.data) controller.selectedSlot = slot;
    };
    controller.loadSlot = function (slot) {
      if (!slot.data || !window.astrogueLoadSave) return;
      controller.selectedSlot = slot.slot;
      window.astrogueLoadSave(slot.data);
      controller.screen = 'game';
    };
    controller.deleteSlot = function (slot) {
      if (!slot.data) return;
      if (!window.confirm('Delete run slot ' + slot.slot + '? This cannot be undone.')) return;
      if (!window.confirm('Confirm permanent deletion of slot ' + slot.slot + '.')) return;
      if (window.astrogueDeleteSave) window.astrogueDeleteSave(slot.slot);
    };
    controller.openSaves = function () { controller.screen = 'saves'; };
    controller.openShop = function () { controller.screen = 'shop'; };
    controller.buySkill = function (skillId) {
      if (window.astrogueBuySkill) window.astrogueBuySkill(Number(controller.shopClassId), skillId);
    };
    controller.saveRun = function () {
      if (window.astrogueSaveRun) window.astrogueSaveRun(controller.selectedSlot);
    };
    controller.resumeRun = function () { if (window.astrogueResumeRun) window.astrogueResumeRun(); };
    controller.pauseSave = function () { if (window.astrogueSaveRun) window.astrogueSaveRun(controller.selectedSlot); };
    controller.quitRun = function () { if (window.astrogueReturnToCommand) window.astrogueReturnToCommand(); };
    controller.toggleSound = function () {
      controller.soundEnabled = !controller.soundEnabled;
      localStorage.setItem('astrogue-sound', controller.soundEnabled ? 'on' : 'off');
      window.dispatchEvent(new CustomEvent('astrogue:soundToggle', { detail: controller.soundEnabled }));
    };
    controller.applyCheat = function () {
      if (window.astrogueCheat) window.astrogueCheat(Number(controller.cheatCredits) || 0, controller.cheatUnlockAll === true);
    };
    controller.purchase = function (ship) {
      if (controller.isUnlocked(ship) || controller.credits < controller.costs[ship.name]) return;
      if (window.astroguePurchaseShip) window.astroguePurchaseShip(ship.id);
    };
    controller.returnToCommand = function () {
      controller.screen = 'main';
      if (window.astrogueReturnToCommand) window.astrogueReturnToCommand();
    };

    window.addEventListener('astrogue:screen', function (event) {
      const nextScreen = event.detail || 'game';
      $scope.$applyAsync(function () {
        if (nextScreen === 'game' && (controller.phase === 'gameover' || controller.phase === 'victory')) return;
        controller.screen = nextScreen;
      });
    });

    window.addEventListener('astrogue:progression', function (event) {
      const data = event.detail || {};
      $scope.$applyAsync(function () {
        controller.credits = Number(data.credits) || 0;
        controller.prisms = Number(data.prisms) || 0;
        controller.permanentSkills = data.permanentSkills || {}; 
        controller.unlocked = data.unlocked || { Casual: true };
        controller.costs = data.costs || controller.costs;
      });
    });

    window.addEventListener('astrogue:saveSlots', function (event) {
      const incoming = event.detail || [];
      $scope.$applyAsync(function () {
        controller.saveSlots = [1, 2, 3].map(slot => {
          const saved = incoming.find(item => Number(item.slot) === slot);
          return { slot, data: saved ? saved.data : null, updatedAt: saved ? saved.updatedAt : null };
        });
      });
    });
    window.addEventListener('astrogue:devMode', function (event) {
      $scope.$applyAsync(function () { controller.devEnabled = event.detail === true; });
    });
    window.addEventListener('astrogue:toggleDevPanel', function () {
      $scope.$applyAsync(function () { controller.devPanelOpen = !controller.devPanelOpen; });
    });
    window.addEventListener('astrogue:snapshot', function (event) {
      const snapshot = event.detail || {};
      $scope.$applyAsync(function () {
        controller.phase = snapshot.phase || 'menu';
        if (controller.phase === 'paused') controller.screen = 'pause';
        if (controller.phase === 'gameover' || controller.phase === 'victory') controller.screen = controller.phase;
        if (controller.phase === 'playing' || controller.phase === 'cards' || controller.phase === 'dying') controller.screen = 'game';
        if (controller.phase === 'menu' && ['game', 'pause', 'gameover', 'victory'].includes(controller.screen)) controller.screen = 'main';
        const player = snapshot.player;
        controller.isPrism = !!player && player.className === 'Prism';
        if (player) {
          controller.hp = player.hp;
          controller.maxHp = player.maxHp;
          controller.hpRatio = Math.max(0, Math.min(1, player.hp / Math.max(1, player.maxHp))) * 100;
          controller.xpRatio = Math.max(0, Math.min(1, player.xp / Math.max(1, player.xpNext))) * 100;
          controller.xpText = 'LV ' + String(player.level).padStart(2, '0') + ' · ' + player.xp + ' / ' + player.xpNext + ' XP';
          controller.pilotName = String(player.className || 'UNKNOWN').toUpperCase();
          controller.fireState = player.className === 'Rapier' ? (player.shootOn ? 'SWEEPING' : 'MELEE [' + controller.fireHint + ']') : (player.shootOn ? 'ACTIVE' : 'OFF [' + controller.fireHint + ']');
          controller.fireColor = player.shootOn ? 'var(--green)' : 'var(--text)';
          controller.dashState = player.dashReady ? 'READY [' + controller.dashHint + ']' : Number(player.dashCd).toFixed(1) + 's';
          controller.dashColor = player.dashReady ? 'var(--cyan)' : 'var(--text)';
          controller.ultimateState = !player.prismUnlocked ? 'LOCKED [' + controller.ultimateKeyHint + ']' : player.prismBeam ? 'FIRING' : player.prismCooldown > 0 ? Number(player.prismCooldown).toFixed(1) + 's' : 'READY [' + controller.ultimateKeyHint + ']';
          controller.prismChainState = player.prismChainBeam ? 'ACTIVE' : player.prismChainCooldown > 0 ? Number(player.prismChainCooldown).toFixed(1) + 's' : 'READY [' + controller.prismChainHint + ']';
          controller.prismSurgeState = player.prismSurgeBeam ? 'ACTIVE' : player.prismSurgeCooldown > 0 ? Number(player.prismSurgeCooldown).toFixed(1) + 's' : 'READY [' + controller.prismSurgeHint + ']';
          controller.prismGodModeState = player.prismGodMode ? 'ACTIVE [' + controller.prismGodModeHint + ']' : 'OFF [' + controller.prismGodModeHint + ']';
        } else {
          controller.hp = 0;
          controller.hpRatio = 0;
          controller.xpRatio = 0;
        }
        controller.waveNumber = String(snapshot.wave || 1).padStart(2, '0');
        controller.totalWaves = snapshot.totalWaves || 15;
        const boss = (snapshot.enemies || []).find(enemy => enemy.boss);
        controller.waveState = snapshot.intermission ? 'NEXT WAVE INBOUND' : boss ? (boss.type === 'eyeBoss' ? 'THE EYE IS WATCHING' : 'HIVEMIND DETECTED') : 'HOSTILES ACTIVE';
        controller.scoreText = String(snapshot.score || 0).padStart(6, '0');
      });
    });

    window.addEventListener('astrogue:connection', function (event) {
      $scope.$applyAsync(function () { controller.connectionText = event.detail || 'CONNECTING'; });
    });
    window.addEventListener('astrogue:fps', function (event) {
      $scope.$applyAsync(function () { controller.fpsText = event.detail || '-- FPS'; });
    });
    window.addEventListener('astrogue:keybinds', function (event) {
      const keys = event.detail || {};
      $scope.$applyAsync(function () {
        controller.moveHint = keys.move || controller.moveHint;
        controller.fireHint = keys.fire || controller.fireHint;
        controller.dashHint = keys.dash || controller.dashHint;
        controller.ultimateKeyHint = keys.ultimate || controller.ultimateKeyHint;
        controller.prismChainHint = keys.prismChain || controller.prismChainHint;
        controller.prismSurgeHint = keys.prismSurge || controller.prismSurgeHint;
        controller.prismGodModeHint = keys.prismGodMode || controller.prismGodModeHint;
      });
    });
    window.addEventListener('astrogue:runResult', function (event) {
      const result = event.detail || {};
      const summary = 'SCORE ' + Number(result.score || 0).toLocaleString() + ' · ' + (result.kills || 0) + ' KILLS · +' + (result.creditsEarned || 0) + ' CREDITS';
      $scope.$applyAsync(function () {
        controller.deathResult = summary + '. The outer rim remains hostile. Refit and try again.';
        controller.victoryResult = summary + '. Sector secured. Your credits have been transferred.';
      });
    });

    if (window.astrogueScreen) window.dispatchEvent(new CustomEvent('astrogue:screen', { detail: window.astrogueScreen }));
    if (window.astrogueSaveSlots) window.dispatchEvent(new CustomEvent('astrogue:saveSlots', { detail: window.astrogueSaveSlots }));
    if (window.astrogueDevMode !== undefined) window.dispatchEvent(new CustomEvent('astrogue:devMode', { detail: window.astrogueDevMode }));
    if (window.astrogueProgression) window.dispatchEvent(new CustomEvent('astrogue:progression', { detail: window.astrogueProgression }));
    if (window.astrogueSnapshot) window.dispatchEvent(new CustomEvent('astrogue:snapshot', { detail: window.astrogueSnapshot }));
    if (window.astrogueConnection) window.dispatchEvent(new CustomEvent('astrogue:connection', { detail: window.astrogueConnection }));
    if (window.astrogueFps) window.dispatchEvent(new CustomEvent('astrogue:fps', { detail: window.astrogueFps }));
    if (window.astrogueKeyHints) window.dispatchEvent(new CustomEvent('astrogue:keybinds', { detail: window.astrogueKeyHints }));
    if (window.astrogueRunResult) window.dispatchEvent(new CustomEvent('astrogue:runResult', { detail: window.astrogueRunResult }));
  });
})();
