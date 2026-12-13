local Player = require("Player")
local PlayerClasses = require("PlayerClasses")
local GameBalance = require("GameBalance")

local PlayerService = {
  name = "PlayerService",
  initialized = false,
}

function PlayerService:initialize()
  if self.initialized then return end
  local MessageService = self.factory.get("MessageService")
  MessageService:on("start", function(msg)
    local SimulationService = self.factory.get("SimulationService")
    local ProgressionService = self.factory.get("ProgressionService")
    local classDef = PlayerClasses.getById(tonumber(msg.classId) or 1)
    if not ProgressionService:isUnlocked(classDef.name) then
      self.factory.get("MessageService"):send({t = "startResult", accepted = false, reason = "Unlock this frame with credits first."})
      return
    end
    if tonumber(msg.slot) and (tonumber(msg.slot) < 1 or tonumber(msg.slot) > 3) then
      self.factory.get("MessageService"):send({t = "startResult", accepted = false, reason = "Choose one of the three run slots."})
      return
    end
    SimulationService:beginRun(classDef.id)
  end)
end

function PlayerService:createPlayer(classId)
  local SimulationService = self.factory.get("SimulationService")
  local classDef = PlayerClasses.getById(classId)
  local player = Player.new(SimulationService:nextId(), classDef)
  local permanent = self.factory.get("ProgressionService").data.permanentSkills[classDef.name] or {}
  for skillId, count in pairs(permanent) do
    if player.skills[skillId] ~= nil then player.skills[skillId] = math.max(0, math.floor(tonumber(count) or 0)) end
  end
  player.shieldValue = player.skills.shield * 20
  player.x = self.factory.get("SceneService").worldWidth / 2
  player.y = self.factory.get("SceneService").worldHeight / 2
  return player
end

function PlayerService:startDash(player, InputService, SceneService)
  if player.dashCd > 0 or player.dashing then return end
  player.dashing = true
  player.dashTime = player.classDef.dashDuration
  player.dashCd = player.classDef.dashCooldown
  player.dashId = player.dashId + 1
  local dirX, dirY = 0, 0
  if InputService.keys.up then dirY = dirY - 1 end
  if InputService.keys.down then dirY = dirY + 1 end
  if InputService.keys.left then dirX = dirX - 1 end
  if InputService.keys.right then dirX = dirX + 1 end
  if dirX == 0 and dirY == 0 then
    dirX = math.cos(player.angle)
    dirY = math.sin(player.angle)
  end
  local length = math.sqrt(dirX * dirX + dirY * dirY)
  player.dashDirX = dirX / length
  player.dashDirY = dirY / length
  player.vx = player.dashDirX * player:dashSpeed()
  player.vy = player.dashDirY * player:dashSpeed()
  SceneService:followPlayer(player)
end

function PlayerService:startPrismUltimate(player, InputService, SimulationService)
  if player.classDef.name ~= "Prism" or player.skills.prismCore < 1 or player.prismCooldown > 0 or player.prismBeam then return end
  local dx = InputService.mouseX - player.x
  local dy = InputService.mouseY - player.y
  local angle = math.atan(dy, dx)
  player.prismBeam = {
    x = InputService.mouseX,
    y = InputService.mouseY,
    angle = angle,
    phase = "focus",
    timer = 0.8,
    elapsed = 0,
    duration = 1.5 + player.skills.prismHeat * 0.3,
    hitIds = {},
    length = math.min(1800, math.sqrt(dx * dx + dy * dy)),
  }
  player.prismCooldown = 12
  player.prismUltimateReady = false
  SimulationService:addFx({kind = "prismFocus", x = player.x, y = player.y, radius = 150, color = "#c18aff", life = 0.8})
end

function PlayerService:startPrismChain(player, InputService)
  if player.classDef.name ~= "Prism" or player.prismChainCooldown > 0 or player.prismChainBeam then return end
  local dx = InputService.mouseX - player.x
  local dy = InputService.mouseY - player.y
  local angle = math.atan(dy, dx)
  player.prismChainBeam = {
    x = InputService.mouseX,
    y = InputService.mouseY,
    angle = angle,
    elapsed = 0,
    duration = 0.45,
    segments = nil,
    bounceCount = 0,
  }
  player.prismChainCooldown = 10
end

function PlayerService:startPrismSurge(player)
  if player.classDef.name ~= "Prism" or player.prismSurgeCooldown > 0 or player.prismSurgeBeam then return end
  player.prismSurgeBeam = {
    angle = player.angle,
    elapsed = 0,
    duration = 5,
    length = 2500,
    radius = 12,
  }
  player.prismSurgeCooldown = 1.5
end

function PlayerService:togglePrismGodMode(player)
  if player.classDef.name ~= "Prism" then return end
  player.prismGodMode = not player.prismGodMode
end

function PlayerService:updatePlayer(player, dt)
  local InputService = self.factory.get("InputService")
  local SceneService = self.factory.get("SceneService")
  local CombatService = self.factory.get("CombatService")
  local SimulationService = self.factory.get("SimulationService")

  local events = InputService:drainEvents()
  for i = 1, #events do
    if events[i] == "toggleShoot" then
      player.shootOn = not player.shootOn
    elseif events[i] == "dash" then
      self:startDash(player, InputService, SceneService)
    elseif events[i] == "prismUltimate" then
      self:startPrismUltimate(player, InputService, SimulationService)
    elseif events[i] == "prismChain" then
      self:startPrismChain(player, InputService)
    elseif events[i] == "prismSurge" then
      self:startPrismSurge(player)
    elseif events[i] == "prismGodMode" then
      self:togglePrismGodMode(player)
    end
  end

  local dx = InputService.mouseX - player.x
  local dy = InputService.mouseY - player.y
  if dx * dx + dy * dy > 900 then player.angle = math.atan(dy, dx) end

  if player.skills.regeneration > 0 and player.hp > 0 then
    player.hp = math.min(player.maxHp, player.hp + GameBalance.skills.regenerationPerSecond * player.skills.regeneration * dt)
  end
  player.invuln = math.max(0, player.invuln - dt)
  player.hurtFlash = math.max(0, player.hurtFlash - dt)
  player.dashCd = math.max(0, player.dashCd - dt)
  player.prismCooldown = math.max(0, player.prismCooldown - dt)
  player.prismChainCooldown = math.max(0, player.prismChainCooldown - dt)
  player.prismSurgeCooldown = math.max(0, player.prismSurgeCooldown - dt)
  player.meleeTimer = math.max(0, player.meleeTimer - dt)
  player.meleeActive = math.max(0, player.meleeActive - dt)
  player.shieldCooldown = math.max(0, player.shieldCooldown - dt)
  if player.skills.shield > 0 and player.shieldValue <= 0 and player.shieldCooldown <= 0 then
    player.shieldValue = player.skills.shield * 20
  end

  local targetVx, targetVy = 0, 0
  if player.dashing then
    player.dashTime = player.dashTime - dt
    targetVx = player.dashDirX * player:dashSpeed()
    targetVy = player.dashDirY * player:dashSpeed()
    if player.dashTime <= 0 then player.dashing = false end
  else
    local moveX, moveY = 0, 0
    if InputService.keys.left then moveX = moveX - 1 end
    if InputService.keys.right then moveX = moveX + 1 end
    if InputService.keys.up then moveY = moveY - 1 end
    if InputService.keys.down then moveY = moveY + 1 end
    if moveX ~= 0 or moveY ~= 0 then
      local length = math.sqrt(moveX * moveX + moveY * moveY)
      targetVx = (moveX / length) * player:movementSpeed()
      targetVy = (moveY / length) * player:movementSpeed()
    end
  end
  local response = player.dashing and GameBalance.player.dashResponse or GameBalance.player.movementResponse
  local blend = 1 - math.exp(-response * dt)
  player.vx = player.vx + (targetVx - player.vx) * blend
  player.vy = player.vy + (targetVy - player.vy) * blend
  player.x = player.x + player.vx * dt
  player.y = player.y + player.vy * dt
  player.defenseDebuffTimer = math.max(0, player.defenseDebuffTimer - dt)
  if player.defenseDebuffTimer <= 0 then player.defenseMultiplier = 1 end

  player.x = math.max(20, math.min(SceneService.worldWidth - 20, player.x))
  player.y = math.max(20, math.min(SceneService.worldHeight - 20, player.y))

  if player.classDef.name == "Rapier" then
    if player.shootOn and player.meleeTimer <= 0 then
      player.meleeTimer = GameBalance.player.meleeCooldownSeconds
      player.meleeActive = GameBalance.player.meleeActiveSeconds
      player.meleeProgress = 0
      player.meleeStartAngle = player.angle - player:meleeArc() * 0.5
      player.meleeAngle = player.meleeStartAngle
      player.meleeHitIds = {}
    end
    if player.meleeActive > 0 then
      local previousAngle = player.meleeAngle
      player.meleeProgress = math.min(1, player.meleeProgress + dt / GameBalance.player.meleeActiveSeconds)
      local targetAngle = player.meleeStartAngle + player:meleeArc() * player.meleeProgress
      local blend = 1 - math.exp(-GameBalance.player.meleeSweepResponse * dt)
      player.meleeAngle = player.meleeAngle + (targetAngle - player.meleeAngle) * blend
      if player.meleeProgress >= 1 then player.meleeAngle = targetAngle end
      CombatService:performMelee(player, previousAngle, player.meleeAngle)
    end
  elseif player.shootOn and not player.dashing and player:fireRate() > 0 then
    player.shootTimer = player.shootTimer - dt
    if player.shootTimer <= 0 then
      player.shootTimer = 1 / player:fireRate()
      CombatService:firePlayerShot(player)
    end
  else
    player.shootTimer = math.min(player.shootTimer, 0.1)
  end

  if player.skills.rocket > 0 then
    player.rocketTimer = player.rocketTimer - dt
    if player.rocketTimer <= 0 then
      player.rocketTimer = player:rocketCooldown()
      CombatService:launchRockets(player)
    end
  end

  if player.prismBeam then
    CombatService:updatePrismBeam(player, dt)
  end
  if player.prismChainBeam then
    CombatService:updatePrismChainBeam(player, dt)
  end
  if player.prismSurgeBeam then
    CombatService:updatePrismSurgeBeam(player, dt)
  end

  player.bladeAngle = (player.bladeAngle + player:bladeSpeed() * dt) % 6.28318
end

function PlayerService:bladePositions(player)
  local count = player:bladeCount()
  local positions = {}
  for i = 1, count do
    local angle = player.bladeAngle + ((i - 1) / count) * 6.28318
    positions[#positions + 1] = {x = player.x + math.cos(angle) * GameBalance.player.bladeOrbitRadius, y = player.y + math.sin(angle) * GameBalance.player.bladeOrbitRadius}
  end
  return positions
end

function PlayerService:damagePlayer(player, amount)
  if player.invuln > 0 then return false end
  if player.dashing and player.skills.dashShredder > 0 then return false end
  local remaining = amount * (player.defenseMultiplier or 1)
  if player.shieldValue > 0 then
    local absorbed = math.min(player.shieldValue, remaining)
    player.shieldValue = player.shieldValue - absorbed
    remaining = remaining - absorbed
    if player.shieldValue <= 0 then player.shieldCooldown = GameBalance.player.shieldRechargeSeconds end
  end
  if remaining > 0 then
    player.hp = player.hp - remaining
    player.invuln = GameBalance.player.invulnerabilitySeconds
    player.hurtFlash = GameBalance.player.hurtFlashSeconds
  end
  local SimulationService = self.factory.get("SimulationService")
  SimulationService:addFx({kind = "hit", x = player.x, y = player.y, radius = 24, color = "#ff5252", life = 0.3})
  if player.hp <= 0 then
    player.hp = 0
    player.dead = true
    SimulationService:addFx({kind = "explosion", x = player.x, y = player.y, radius = 70, color = "#4d9fff", life = 0.7})
    SimulationService:setPhase("dying")
    SimulationService.deathTimer = 0
  end
  return true
end

function PlayerService:buildSnapshot(player)
  local skillList = {}
  for id, count in pairs(player.skills) do
    if count > 0 then skillList[#skillList + 1] = {id = id, count = count} end
  end
  local beam = nil
  if player.prismBeam then
    beam = {
      x = player.prismBeam.x,
      y = player.prismBeam.y,
      angle = player.prismBeam.angle,
      phase = player.prismBeam.phase,
      progress = player.prismBeam.elapsed / (player.prismBeam.duration + 0.8),
      radius = (30 + player.skills.prismFocus * 8) * (0.6 + (player.prismBeam.heat or 0) * 0.8),
      heat = player.prismBeam.heat or 0,
    }
  end
  local chainBeam = nil
  if player.prismChainBeam then
    chainBeam = {
      segments = player.prismChainBeam.segments or {},
      progress = player.prismChainBeam.elapsed / player.prismChainBeam.duration,
      bounceCount = player.prismChainBeam.bounceCount or 0,
    }
  end
  local surgeBeam = nil
  if player.prismSurgeBeam then
    surgeBeam = {
      angle = player.prismSurgeBeam.angle,
      length = player.prismSurgeBeam.length,
      radius = player.prismSurgeBeam.radius,
      progress = player.prismSurgeBeam.elapsed / player.prismSurgeBeam.duration,
    }
  end
  return {
    x = math.floor(player.x * 10) / 10,
    y = math.floor(player.y * 10) / 10,
    angle = math.floor(player.angle * 100) / 100,
    hp = math.floor(player.hp),
    maxHp = player.maxHp,
    className = player.classDef.name,
    classColor = player.classDef.color,
    classShape = player.classDef.shape,
    level = player.level,
    xp = math.floor(player.xp),
    xpNext = player.xpNext,
    dashing = player.dashing,
    invuln = player.invuln > 0,
    hurt = player.hurtFlash > 0,
    shootOn = player.shootOn,
    dashReady = player.dashCd <= 0,
    dashCd = math.floor(player.dashCd * 10) / 10,
    shield = player.shieldValue,
    shieldMax = player.skills.shield * 20,
    skills = skillList,
    bladeCount = player:bladeCount(),
    bladeAngle = player.bladeAngle,
    rocketCount = player:rocketCount(),
    meleeArc = player:meleeArc(),
    meleeRange = player:meleeRange(),
    meleeActive = player.meleeActive > 0,
    meleeStartAngle = player.meleeStartAngle,
    meleeProgress = player.meleeProgress,
    defenseDebuffTimer = player.defenseDebuffTimer,
    meleeAngle = player.meleeAngle,
    prismBeam = beam,
    prismCooldown = player.prismCooldown,
    prismUnlocked = player.skills.prismCore > 0,
    prismChainBeam = chainBeam,
    prismChainCooldown = player.prismChainCooldown,
    prismSurgeBeam = surgeBeam,
    prismSurgeCooldown = player.prismSurgeCooldown,
    prismGodMode = player.prismGodMode,
  }
end

return PlayerService