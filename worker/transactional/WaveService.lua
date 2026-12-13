local GameBalance = require("GameBalance")

local WaveService = {
  name = "WaveService",
  initialized = false,
  wave = 0,
  totalWaves = GameBalance.waves.total,
  spawnQueue = {},
  intermission = 0,
  waveActive = false,
}

function WaveService:initialize()
  if self.initialized then return end
  self.spawnQueue = {}
end

function WaveService:reset()
  self.wave = 0
  self.spawnQueue = {}
  self.intermission = 0
  self.waveActive = false
  self.eyeBossSpawned = false
  self.waveUpgradeQueued = false
  self.pendingVictory = false
end

function WaveService:waveDefinition(wave)
  local defs = {}
  if wave == 1 then
    for i = 1, 6 do
      defs[#defs + 1] = {type = "red", delay = 0.3 + i * 0.25}
    end
  elseif wave == 2 then
    for i = 1, 6 do
      defs[#defs + 1] = {type = "red", delay = 0.3 + i * 0.2}
    end
    defs[#defs + 1] = {type = "swarm", delay = 1.5}
    defs[#defs + 1] = {type = "swarm", delay = 6}
  elseif wave == 3 then
    for i = 1, 4 do
      defs[#defs + 1] = {type = "red", delay = 0.3 + i * 0.25}
    end
    defs[#defs + 1] = {type = "swarm", delay = 2}
    for i = 1, 3 do
      defs[#defs + 1] = {type = "yellow", delay = 3 + i * 1.2}
    end
    defs[#defs + 1] = {type = "green", delay = 5}
    defs[#defs + 1] = {type = "green", delay = 5.1}
  elseif wave == 4 then
    for i = 1, 6 do
      defs[#defs + 1] = {type = "red", delay = 0.3 + i * 0.2}
    end
    defs[#defs + 1] = {type = "swarm", delay = 2}
    defs[#defs + 1] = {type = "swarm", delay = 12}
    for i = 1, 4 do
      defs[#defs + 1] = {type = "yellow", delay = 4 + i * 1.4}
    end
    for i = 1, 4 do
      defs[#defs + 1] = {type = "green", delay = 6 + i * 0.6}
    end
  elseif wave == 5 then
    defs[#defs + 1] = {type = "hivemind", delay = 1.5}
  elseif wave == 6 then
    for i = 1, 10 do defs[#defs + 1] = {type = "red", delay = 0.25 + i * 0.18} end
    for i = 1, 4 do defs[#defs + 1] = {type = "yellow", delay = 2 + i * 1.1} end
    for i = 1, 4 do defs[#defs + 1] = {type = "green", delay = 3 + i * 0.8} end
  elseif wave == 7 then
    for i = 1, 8 do defs[#defs + 1] = {type = "swarm", delay = 0.5 + i * 1.3} end
    for i = 1, 5 do defs[#defs + 1] = {type = "hiveFighter", delay = 2 + i * 1.2} end
    for i = 1, 3 do defs[#defs + 1] = {type = "hiveRanged", delay = 4 + i * 1.5} end
  elseif wave == 8 then
    for i = 1, 8 do defs[#defs + 1] = {type = "yellow", delay = 0.4 + i * 0.9} end
    for i = 1, 7 do defs[#defs + 1] = {type = "green", delay = 1 + i * 0.7} end
    for i = 1, 5 do defs[#defs + 1] = {type = "hiveExploder", delay = 2 + i * 1.1} end
  elseif wave == 9 then
    for i = 1, 12 do defs[#defs + 1] = {type = "swarm", delay = 0.3 + i * 0.8} end
    for i = 1, 6 do defs[#defs + 1] = {type = "hiveRanged", delay = 2 + i * 1.0} end
    for i = 1, 6 do defs[#defs + 1] = {type = "hiveFighter", delay = 3 + i * 0.9} end
  elseif wave == 10 then
    for i = 1, 10 do defs[#defs + 1] = {type = "red", delay = 0.3 + i * 0.35} end
    for i = 1, 6 do defs[#defs + 1] = {type = "green", delay = 1.5 + i * 0.9} end
    for i = 1, 4 do defs[#defs + 1] = {type = "hiveExploder", delay = 2 + i * 1.3} end
  elseif wave == 11 then
    for i = 1, 10 do defs[#defs + 1] = {type = "hiveFighter", delay = 0.3 + i * 0.55} end
    for i = 1, 6 do defs[#defs + 1] = {type = "hiveRanged", delay = 1.2 + i * 0.85} end
  elseif wave == 12 then
    for i = 1, 8 do defs[#defs + 1] = {type = "yellow", delay = 0.25 + i * 0.65} end
    for i = 1, 8 do defs[#defs + 1] = {type = "hiveExploder", delay = 0.8 + i * 0.8} end
    for i = 1, 5 do defs[#defs + 1] = {type = "green", delay = 1.5 + i * 0.9} end
  elseif wave == 13 then
    for i = 1, 10 do defs[#defs + 1] = {type = "swarm", delay = 0.3 + i * 0.7} end
    for i = 1, 8 do defs[#defs + 1] = {type = "hiveFighter", delay = 1 + i * 0.65} end
    for i = 1, 6 do defs[#defs + 1] = {type = "hiveRanged", delay = 2 + i * 0.8} end
  elseif wave == 14 then
    for i = 1, 10 do defs[#defs + 1] = {type = "green", delay = 0.3 + i * 0.55} end
    for i = 1, 8 do defs[#defs + 1] = {type = "hiveExploder", delay = 0.8 + i * 0.7} end
    for i = 1, 8 do defs[#defs + 1] = {type = "yellow", delay = 1.5 + i * 0.7} end
  elseif wave == 15 then
    defs[#defs + 1] = {type = "hivemind", delay = 1}
    for i = 1, 8 do defs[#defs + 1] = {type = "hiveExploder", delay = 3 + i * 0.9} end
    for i = 1, 8 do defs[#defs + 1] = {type = "hiveRanged", delay = 4 + i * 0.85} end
    for i = 1, 8 do defs[#defs + 1] = {type = "hiveFighter", delay = 5 + i * 0.75} end
  end
  return defs
end

function WaveService:queueWave(wave)
  local SimulationService = self.factory.get("SimulationService")
  local SceneService = self.factory.get("SceneService")
  local EnemyService = self.factory.get("EnemyService")
  local defs = self:waveDefinition(wave)
  local queue = {}
  for i = 1, #defs do
    local entry = defs[i]
    local margin = GameBalance.waves.spawnMargin
    local side = math.random(1, 4)
    local x, y
    if side == 1 then
      x = math.random(margin, SceneService.worldWidth - margin)
      y = margin
    elseif side == 2 then
      x = SceneService.worldWidth - margin
      y = math.random(margin, SceneService.worldHeight - margin)
    elseif side == 3 then
      x = math.random(margin, SceneService.worldWidth - margin)
      y = SceneService.worldHeight - margin
    else
      x = margin
      y = math.random(margin, SceneService.worldHeight - margin)
    end
    local player = SimulationService.player
    if player then
      local tries = 0
      while (x - player.x) ^ 2 + (y - player.y) ^ 2 < GameBalance.waves.minimumPlayerDistance ^ 2 and tries < 8 do
        side = math.random(1, 4)
        if side == 1 then
          x = math.random(margin, SceneService.worldWidth - margin)
          y = margin
        elseif side == 2 then
          x = SceneService.worldWidth - margin
          y = math.random(margin, SceneService.worldHeight - margin)
        elseif side == 3 then
          x = math.random(margin, SceneService.worldWidth - margin)
          y = SceneService.worldHeight - margin
        else
          x = margin
          y = math.random(margin, SceneService.worldHeight - margin)
        end
        tries = tries + 1
      end
    end
    queue[#queue + 1] = {type = entry.type, delay = entry.delay, x = x, y = y, swarmX = x, swarmY = y}
  end
  self.spawnQueue = queue
  self.waveActive = true
  self.waveUpgradeQueued = false
end

function WaveService:startNextWave()
  self.wave = self.wave + 1
  if self.wave > self.totalWaves then
    local SimulationService = self.factory.get("SimulationService")
    SimulationService:setPhase("victory")
    return
  end
  self:queueWave(self.wave)
end

function WaveService:update(dt)
  local SimulationService = self.factory.get("SimulationService")
  if self.pendingVictory and SimulationService.phase == "playing" then
    self.pendingVictory = false
    SimulationService:setPhase("victory")
    return
  end
  local EnemyService = self.factory.get("EnemyService")
  local LevelingService = self.factory.get("LevelingService")

  if not self.waveActive then
    self.intermission = self.intermission - dt
    if self.intermission <= 0 then
      self:startNextWave()
    end
    return
  end

  local queue = self.spawnQueue
  local spawnedSomething = false
  for i = #queue, 1, -1 do
    local entry = queue[i]
    entry.delay = entry.delay - dt
    if entry.delay <= 0 then
      if entry.type == "swarm" then
        EnemyService:spawnSwarm(entry.swarmX + math.random(-80, 80), entry.swarmY + math.random(-80, 80))
      else
        EnemyService:spawn(entry.type, entry.x, entry.y)
        if entry.type == "hivemind" then
          SimulationService:addFx({kind = "nova", x = entry.x, y = entry.y, radius = 480, color = "#d77ba7", life = 2.4})
          self.factory.get("MessageService"):send({t = "bossSpawn", boss = "hivemind"})
        end
      end
      table.remove(queue, i)
      spawnedSomething = true
    end
  end

  if #queue == 0 then
    local enemiesAlive = 0
    for i = 1, #SimulationService.enemies do
      if not SimulationService.enemies[i].dead then
        enemiesAlive = enemiesAlive + 1
      end
    end
    if enemiesAlive == 0 and self.wave == 10 and not self.eyeBossSpawned then
      self.eyeBossSpawned = true
      local SceneService = self.factory.get("SceneService")
      local player = SimulationService.player
      local bossX = player and player.x or SceneService.worldWidth / 2
      local bossY = player and math.max(140, player.y - 220) or 220
      EnemyService:spawn("eyeBoss", bossX, bossY)
      SimulationService:addFx({kind = "nova", x = bossX, y = bossY, radius = 520, color = "#d8e6ff", life = 2.4})
      self.factory.get("MessageService"):send({t = "bossSpawn", boss = "eye"})
      return
    end
    if enemiesAlive == 0 then
      self.waveActive = false
      self.factory.get("ProgressionService"):addScore(500 * self.wave, false)
      LevelingService:pullAllOrbs()
      if not self.waveUpgradeQueued then
        self.waveUpgradeQueued = true
        for _ = 1, GameBalance.waves.upgradeRollsPerWave do
          self.factory.get("SkillService"):queueRoll()
        end
      end
      if self.wave >= self.totalWaves then
        self.pendingVictory = true
      else
        self.intermission = GameBalance.waves.intermission
      end
    end
  end
end

function WaveService:beginRun()
  self:reset()
  self.intermission = GameBalance.waves.initialIntermission
end

return WaveService
