local SimulationService = {
  name = "SimulationService",
  initialized = false,
  nextEntityId = 1,
  player = nil,
  enemies = {},
  projectiles = {},
  orbs = {},
  chests = {},
  fx = {},
  acidPuddles = {},
  phase = "menu",
  score = 0,
  time = 0,
  deathTimer = 0,
}

function SimulationService:initialize()
  if self.initialized then return end
  local MessageService = self.factory.get("MessageService")
  MessageService:on("pause", function()
    if self.phase == "playing" then self:setPhase("paused") end
  end)
  MessageService:on("resume", function()
    if self.phase == "paused" then self:setPhase("playing") end
  end)
  MessageService:on("menu", function()
    self.player = nil
    self.enemies = {}
    self.projectiles = {}
    self.orbs = {}
    self.chests = {}
    self.fx = {}
    self.acidPuddles = {}
    self.factory.get("InputService"):reset()
    self:setPhase("menu")
  end)
  self.nextEntityId = 1
  self.enemies = {}
  self.projectiles = {}
  self.orbs = {}
  self.chests = {}
  self.fx = {}
  self.acidPuddles = {}
  self.score = 0
  self.phase = "menu"
  self.time = 0
end

function SimulationService:nextId()
  local id = self.nextEntityId
  self.nextEntityId = id + 1
  return id
end

function SimulationService:beginRun(classId)
  local PlayerService = self.factory.get("PlayerService")
  local SceneService = self.factory.get("SceneService")
  local WaveService = self.factory.get("WaveService")
  local SkillService = self.factory.get("SkillService")
  local InputService = self.factory.get("InputService")

  SkillService:reset()
  InputService:reset()
  self.nextEntityId = 1
  self.enemies = {}
  self.projectiles = {}
  self.orbs = {}
  self.chests = {}
  self.fx = {}
  self.acidPuddles = {}
  self.score = 0
  self.time = 0
  self.deathTimer = 0
  
  self.player = PlayerService:createPlayer(classId)
  self.factory.get("ProgressionService"):startRun()
  SceneService:beginRun()
  WaveService:beginRun()
  self:setPhase("playing")
end

function SimulationService:setPhase(newPhase)
  self.phase = newPhase
  if newPhase == "gameover" or newPhase == "victory" then
    local saveService = self.factory.services.SaveService
    if saveService and saveService.initialized then saveService:deactivate() end
  end
  if newPhase == "gameover" or newPhase == "victory" then
    local progressionService = self.factory.services.ProgressionService
    if progressionService and progressionService.initialized then
      progressionService:finishRun(newPhase == "victory")
    end
  end
  local MessageService = self.factory.get("MessageService")
  MessageService:send({t = "phase", phase = newPhase})
end

function SimulationService:addEnemy(enemy)
  self.enemies[#self.enemies + 1] = enemy
end

function SimulationService:addProjectile(proj)
  self.projectiles[#self.projectiles + 1] = proj
end

function SimulationService:addOrb(orb)
  self.orbs[#self.orbs + 1] = orb
end

function SimulationService:addChest(chest)
  self.chests[#self.chests + 1] = chest
end

function SimulationService:addFx(effect)
  effect.elapsed = 0
  self.fx[#self.fx + 1] = effect
end

function SimulationService:tick(dt)
  if self.phase == "cards" then
    return
  end
  
  if self.phase == "dying" then
    self.deathTimer = self.deathTimer + dt
    if self.deathTimer >= 1.5 then
      self:setPhase("gameover")
    end
    return
  end
  
  if self.phase ~= "playing" then
    return
  end

  local PlayerService = self.factory.get("PlayerService")
  local SaveService = self.factory.get("SaveService")
  local EnemyService = self.factory.get("EnemyService")
  local CombatService = self.factory.get("CombatService")
  local LevelingService = self.factory.get("LevelingService")
  local SceneService = self.factory.get("SceneService")
  local WaveService = self.factory.get("WaveService")
  local SkillService = self.factory.get("SkillService")

  self.time = self.time + dt
  SaveService:update(dt)

  if not self.player then return end
  local player = self.player

  PlayerService:updatePlayer(player, dt)
  SceneService:followPlayer(player)

  for i = 1, #self.enemies do
    local enemy = self.enemies[i]
    if not enemy.dead then
      EnemyService:updateEnemy(enemy, dt, player)
    end
  end

  for i = 1, #self.projectiles do
    local proj = self.projectiles[i]
    if not proj.dead then
      CombatService:updateProjectile(proj, dt, player)
    end
  end

  CombatService:handleCollisions(player, dt)
  CombatService:updatePuddles(player, dt)
  LevelingService:updateOrbs(player, dt)
  WaveService:update(dt)

  for i = #self.enemies, 1, -1 do
    if self.enemies[i].dead then
      table.remove(self.enemies, i)
    end
  end
  for i = #self.projectiles, 1, -1 do
    if self.projectiles[i].dead then
      table.remove(self.projectiles, i)
    end
  end
  for i = #self.orbs, 1, -1 do
    if self.orbs[i].dead then
      table.remove(self.orbs, i)
    end
  end
  for i = #self.chests, 1, -1 do
    if self.chests[i].dead then
      table.remove(self.chests, i)
    end
  end
  for i = #self.acidPuddles, 1, -1 do
    if self.acidPuddles[i].life <= 0 then table.remove(self.acidPuddles, i) end
  end
  for i = #self.fx, 1, -1 do
    self.fx[i].elapsed = self.fx[i].elapsed + dt
    if self.fx[i].elapsed >= self.fx[i].life then
      table.remove(self.fx, i)
    end
  end

  if SkillService:presentIfReady(player) then
    self:setPhase("cards")
  end
end

function SimulationService:buildSnapshot()
  if not self.player or self.phase == "menu" then
    return {
      t = "snapshot",
      phase = self.phase,
      player = nil,
      enemies = {},
      projectiles = {},
      orbs = {},
      chests = {},
      fx = {},
      acidPuddles = {},
      cameraX = 0,
      cameraY = 0,
      wave = 0,
      totalWaves = require("GameBalance").waves.total,
      intermission = false,
      cards = {},
    }
  end

  local PlayerService = self.factory.get("PlayerService")
  local SceneService = self.factory.get("SceneService")
  local WaveService = self.factory.get("WaveService")
  local SkillService = self.factory.get("SkillService")

  local enemyList = {}
  for i = 1, #self.enemies do
    local e = self.enemies[i]
    enemyList[#enemyList + 1] = {
      id = e.id,
      x = math.floor(e.x * 10) / 10,
      y = math.floor(e.y * 10) / 10,
      type = e.type,
      shape = e.shape,
      hp = math.floor(e.hp),
      maxHp = e.maxHp,
      state = e.state,
      aimDirX = e.aimDirX,
      aimDirY = e.aimDirY,
      color = e.color,
      radius = e.radius,
      angle = math.floor(e.angle * 100) / 100,
      meltTimer = e.meltTimer or 0,
      meltIntensity = e.meltIntensity or 0,
      phase = e.phase or 1,
      boss = e.type == "hivemind" or e.type == "eyeBoss",
    }
  end

  local projList = {}
  for i = 1, #self.projectiles do
    local p = self.projectiles[i]
    projList[#projList + 1] = {
      id = p.id,
      x = math.floor(p.x * 10) / 10,
      y = math.floor(p.y * 10) / 10,
      side = p.side,
      kind = p.projKind,
      angle = math.atan(p.vy, p.vx),
      radius = p.radius,
    }
  end

  local orbList = {}
  for i = 1, #self.orbs do
    local o = self.orbs[i]
    orbList[#orbList + 1] = {
      id = o.id,
      x = math.floor(o.x * 10) / 10,
      y = math.floor(o.y * 10) / 10,
      value = o.value,
    }
  end

  local chestList = {}
  for i = 1, #self.chests do
    local c = self.chests[i]
    chestList[#chestList + 1] = {
      id = c.id,
      x = math.floor(c.x * 10) / 10,
      y = math.floor(c.y * 10) / 10,
    }
  end

  local puddleList = {}
  for i = 1, #self.acidPuddles do
    local puddle = self.acidPuddles[i]
    puddleList[#puddleList + 1] = {x = puddle.x, y = puddle.y, radius = puddle.radius, life = puddle.life, maxLife = puddle.maxLife, delay = puddle.delay, mini = puddle.mini}
  end

  local fxList = {}
  for i = 1, #self.fx do
    local f = self.fx[i]
    fxList[#fxList + 1] = {
      kind = f.kind,
      x = math.floor(f.x * 10) / 10,
      y = math.floor(f.y * 10) / 10,
      radius = f.radius,
      color = f.color,
      progress = f.elapsed / f.life,
    }
  end

  local cards = {}
  if self.phase == "cards" then
    for i = 1, #SkillService.currentCards do
      local card = SkillService.currentCards[i]
      cards[#cards + 1] = {
        id = card.id,
        name = card.name,
        short = card.short,
        long = card.long,
        stacks = card.stacks,
        isRepair = card.isRepair,
      }
    end
  end

  return {
    t = "snapshot",
    phase = self.phase,
    player = PlayerService:buildSnapshot(self.player),
    enemies = enemyList,
    projectiles = projList,
    orbs = orbList,
    chests = chestList,
    fx = fxList,
    acidPuddles = puddleList,
    score = self.factory.get("ProgressionService").runScore,
    cameraX = math.floor(SceneService.cameraX * 10) / 10,
    cameraY = math.floor(SceneService.cameraY * 10) / 10,
    wave = WaveService.wave,
    totalWaves = WaveService.totalWaves,
    intermission = WaveService.intermission > 0,
    cards = cards,
  }
end

return SimulationService

