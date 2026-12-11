local Enemy = require("Enemy")

local EnemyService = {
  name = "EnemyService",
  initialized = false,
  defs = {},
}

function EnemyService:initialize()
  if self.initialized then return end
  self.defs = {
    red = {type = "red", health = 25, speed = 95, radius = 16, contactDamage = 5, damageStat = 5, color = "#ff5252"},
    mini = {type = "mini", health = 6, speed = 155, radius = 8, contactDamage = 1, damageStat = 1, color = "#ff9a9a"},
    yellow = {type = "yellow", health = 40, speed = 78, radius = 16, contactDamage = 8, damageStat = 8, color = "#ffe14d"},
    green = {type = "green", health = 30, speed = 110, radius = 18, contactDamage = 5, damageStat = 12, color = "#54d968", fireDelay = 0.6},
    tank = {type = "tank", health = 450, speed = 42, radius = 48, contactDamage = 8, damageStat = 25, color = "#a76cff"},
    hivemind = {type = "hivemind", health = 1500, speed = 52, radius = 76, contactDamage = 18, damageStat = 18, color = "#a84f82"},
    eyeBoss = {type = "eyeBoss", health = 2400, speed = 34, radius = 92, contactDamage = 24, damageStat = 30, color = "#d7e5ff"},
    hiveExploder = {type = "hiveExploder", health = 32, speed = 145, radius = 17, contactDamage = 5, damageStat = 20, color = "#ff754d", explodeRadius = 105},
    hiveRanged = {type = "hiveRanged", health = 48, speed = 76, radius = 19, contactDamage = 4, damageStat = 5, color = "#d88bff", fireDelay = 1.5},
    hiveFighter = {type = "hiveFighter", health = 28, speed = 128, radius = 15, contactDamage = 9, damageStat = 9, color = "#db526f"},
  }
end

function EnemyService:spawn(enemyType, x, y)
  local SimulationService = self.factory.get("SimulationService")
  local def = self.defs[enemyType]
  if not def then return nil end
  local enemy = Enemy.new(SimulationService:nextId(), enemyType, x, y, def)
  if enemyType == "green" or enemyType == "hiveRanged" then
    enemy.fireTimer = (def.fireDelay or 1.5) + math.random() * 0.8
  end
  SimulationService:addEnemy(enemy)
  return enemy
end

function EnemyService:spawnSwarm(x, y)
  for i = 1, 5 do
    local angle = (i / 5) * math.pi * 2
    self:spawn("mini", x + math.cos(angle) * 60, y + math.sin(angle) * 60)
  end
end

function EnemyService:move(enemy, targetVx, targetVy, dt, response)
  local blend = 1 - math.exp(-(response or 9) * dt)
  enemy.vx = enemy.vx + (targetVx - enemy.vx) * blend
  enemy.vy = enemy.vy + (targetVy - enemy.vy) * blend
  enemy.x = enemy.x + enemy.vx * dt
  enemy.y = enemy.y + enemy.vy * dt
end

function EnemyService:updateEnemy(enemy, dt, player)
  local dx = player.x - enemy.x
  local dy = player.y - enemy.y
  local dist = math.sqrt(dx * dx + dy * dy) + 1e-6
  local nx, ny = dx / dist, dy / dist
  local targetVx, targetVy = 0, 0
  enemy.stateTimer = enemy.stateTimer + dt
  enemy.contactCd = math.max(0, enemy.contactCd - dt)
  enemy.bladeCd = math.max(0, enemy.bladeCd - dt)
  enemy.wobble = enemy.wobble + dt * 3

  if enemy.meltTimer > 0 then
    enemy.meltTimer = math.max(0, enemy.meltTimer - dt)
    local heat = math.min(1, enemy.meltTimer / math.max(0.01, enemy.meltDuration or 2.2))
    enemy.meltIntensity = heat
    local r = math.floor(tonumber(enemy.baseColor:sub(2, 3), 16) * (1 - heat) + 255 * heat)
    local g = math.floor(tonumber(enemy.baseColor:sub(4, 5), 16) * (1 - heat) + 255 * heat)
    local b = math.floor(tonumber(enemy.baseColor:sub(6, 7), 16) * (1 - heat) + 255 * heat)
    enemy.color = string.format("#%02x%02x%02x", r, g, b)
  else
    enemy.meltIntensity = 0
    enemy.color = enemy.baseColor
  end

  if enemy.type == "red" or enemy.type == "tank" or enemy.type == "hiveFighter" then
    targetVx, targetVy = nx * enemy.speed, ny * enemy.speed
    enemy.angle = math.atan(dy, dx)
  elseif enemy.type == "mini" then
    local sway = math.sin(enemy.wobble) * 0.55
    local dirX, dirY = nx - ny * sway, ny + nx * sway
    local length = math.sqrt(dirX * dirX + dirY * dirY)
    targetVx, targetVy = dirX / length * enemy.speed, dirY / length * enemy.speed
    enemy.angle = math.atan(dirY, dirX)
  elseif enemy.type == "yellow" then
    if enemy.state == "approach" then
      targetVx, targetVy = nx * enemy.speed, ny * enemy.speed
      if dist < 400 then
        enemy.state = "aim"
        enemy.stateTimer = 0
        enemy.aimDirX, enemy.aimDirY = nx, ny
      end
    elseif enemy.state == "aim" then
      if dist < 480 then
        local blend = math.min(1, enemy.stateTimer / 0.7)
        enemy.aimDirX = enemy.aimDirX * (1 - blend * dt * 2) + nx * blend * dt * 2
        enemy.aimDirY = enemy.aimDirY * (1 - blend * dt * 2) + ny * blend * dt * 2
        local length = math.sqrt(enemy.aimDirX ^ 2 + enemy.aimDirY ^ 2) + 1e-9
        enemy.aimDirX, enemy.aimDirY = enemy.aimDirX / length, enemy.aimDirY / length
      end
      enemy.angle = math.atan(enemy.aimDirY, enemy.aimDirX)
      if enemy.stateTimer >= 1 then enemy.state = "lunge" enemy.stateTimer = 0 end
    elseif enemy.state == "lunge" then
      targetVx, targetVy = enemy.aimDirX * 760, enemy.aimDirY * 760
      enemy.angle = math.atan(enemy.aimDirY, enemy.aimDirX)
      if enemy.stateTimer >= 0.45 then enemy.state = "recover" enemy.stateTimer = 0 end
    elseif enemy.state == "recover" and enemy.stateTimer >= 1.1 then
      enemy.state = "approach"
      enemy.stateTimer = 0
    end
    if enemy.state == "approach" then enemy.angle = math.atan(dy, dx) end
  elseif enemy.type == "green" or enemy.type == "hiveRanged" then
    local ideal = enemy.type == "green" and 390 or 360
    local radial = dist < ideal - 65 and -1 or (dist > ideal + 65 and 1 or 0)
    local strafeSpeed = enemy.speed * (enemy.type == "green" and 0.8 or 0.45)
    targetVx = nx * radial * enemy.speed - ny * enemy.strafeDir * strafeSpeed
    targetVy = ny * radial * enemy.speed + nx * enemy.strafeDir * strafeSpeed
    enemy.angle = math.atan(dy, dx)
    enemy.fireTimer = enemy.fireTimer - dt
    if enemy.fireTimer <= 0 and dist < 900 then
      enemy.fireTimer = enemy.type == "green" and 2.4 or 1.8
      local CombatService = self.factory.get("CombatService")
      if enemy.type == "hiveRanged" then CombatService:spawnHivemindEgg(enemy, player, true)
      else CombatService:spawnEnemyBall(enemy, player) end
    end
  elseif enemy.type == "hiveExploder" then
    targetVx, targetVy = nx * enemy.speed, ny * enemy.speed
    enemy.angle = math.atan(dy, dx)
    if dist <= enemy.explodeRadius then
      local SimulationService = self.factory.get("SimulationService")
      self.factory.get("PlayerService"):damagePlayer(player, 22)
      SimulationService:addFx({kind = "explosion", x = enemy.x, y = enemy.y, radius = enemy.explodeRadius, color = "#ff754d", life = 0.55})
      enemy.dead = true
      self:onEnemyDeath(enemy)
    end
  elseif enemy.type == "eyeBoss" then
    local CombatService = self.factory.get("CombatService")
    local orbit = math.sin(enemy.wobble * 0.7) * 0.75
    targetVx = -ny * enemy.speed * orbit
    targetVy = nx * enemy.speed * orbit
    enemy.angle = math.atan(dy, dx)
    enemy.burstTimer = enemy.burstTimer - dt
    enemy.eggTimer = enemy.eggTimer - dt
    if enemy.burstTimer <= 0 then
      enemy.burstTimer = enemy.hp <= enemy.maxHp * 0.5 and 0.8 or 1.25
      CombatService:spawnEyeBarrage(enemy, player, enemy.hp <= enemy.maxHp * 0.5)
    end
    if enemy.eggTimer <= 0 then
      enemy.eggTimer = 3.8
      CombatService:spawnEyeAimedFan(enemy, player)
    end
  elseif enemy.type == "hivemind" then
    local SimulationService = self.factory.get("SimulationService")
    local orbit = math.sin(enemy.wobble * 0.45) * 0.65
    targetVx = nx * enemy.speed * 0.55 - ny * enemy.speed * orbit
    targetVy = ny * enemy.speed * 0.55 + nx * enemy.speed * orbit
    enemy.angle = math.atan(dy, dx)
    enemy.eggTimer = enemy.eggTimer - dt
    enemy.minionTimer = enemy.minionTimer - dt
    if enemy.hp <= enemy.maxHp * 0.5 and enemy.phase == 1 then
      enemy.phase = 2
      enemy.minionTimer = 0
      enemy.burstTimer = 0.4
    end
    local CombatService = self.factory.get("CombatService")
    if enemy.eggTimer <= 0 then
      enemy.eggTimer = enemy.phase == 1 and 2.3 or 1.35
      CombatService:spawnHivemindEgg(enemy, player, false)
    end
    if enemy.minionTimer <= 0 then
      enemy.minionTimer = enemy.phase == 1 and 6.5 or 3.8
      local aliveMinions = 0
      for i = 1, #SimulationService.enemies do
        local minion = SimulationService.enemies[i]
        if not minion.dead and minion.type:find("hive") then aliveMinions = aliveMinions + 1 end
      end
      local types = {"hiveExploder", "hiveRanged", "hiveFighter"}
      for i = 1, math.min(enemy.phase == 1 and 2 or 3, math.max(0, 8 - aliveMinions)) do
        local angle = math.random() * math.pi * 2
        self:spawn(types[math.random(1, #types)], enemy.x + math.cos(angle) * 110, enemy.y + math.sin(angle) * 110)
      end
    end
    if enemy.phase == 2 then
      enemy.burstTimer = enemy.burstTimer - dt
      if enemy.burstTimer <= 0 then
        enemy.burstTimer = 3
        CombatService:spawnEggBarrage(enemy, player)
      end
    end
  end

  self:move(enemy, targetVx, targetVy, dt, enemy.type == "hivemind" and 5 or 10)
  local SceneService = self.factory.get("SceneService")
  enemy.x = math.max(30, math.min(SceneService.worldWidth - 30, enemy.x))
  enemy.y = math.max(30, math.min(SceneService.worldHeight - 30, enemy.y))
end

function EnemyService:onEnemyDeath(enemy)
  local SimulationService = self.factory.get("SimulationService")
  local LevelingService = self.factory.get("LevelingService")
  local ProgressionService = self.factory.services.ProgressionService
  LevelingService:dropOrbs(enemy)
  local isBoss = enemy.type == "hivemind" or enemy.type == "eyeBoss"
  local points = isBoss and 5000 or (enemy.type:find("hive") and 180 or (enemy.type == "tank" and 600 or 100))
  if isBoss then self.factory.get("ProgressionService"):addPrisms(100) end
  if ProgressionService and ProgressionService.initialized then
    ProgressionService:addScore(points, true)
    SimulationService.score = ProgressionService.runScore
  end
  SimulationService:addFx({kind = "explosion", x = enemy.x, y = enemy.y, radius = enemy.radius * 2.2, color = enemy.color, life = 0.4})
  if enemy.type == "tank" then
    local Chest = require("Chest")
    SimulationService:addChest(Chest.new(SimulationService:nextId(), enemy.x, enemy.y))
    local offsets = {{-120, -80}, {120, -80}, {0, 120}}
    for i = 1, 3 do self:spawn("red", enemy.x + offsets[i][1], enemy.y + offsets[i][2]) end
  end
end

return EnemyService
