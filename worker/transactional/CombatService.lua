local Projectile = require("Projectile")

local CombatService = {
  name = "CombatService",
  initialized = false,
}

function CombatService:initialize()
  if self.initialized then return end
end

function CombatService:firePlayerShot(player)
  local SimulationService = self.factory.get("SimulationService")
  local count = player:projectileCount()
  local spread = 0.13
  for i = 1, count do
    local offset = (i - (count + 1) / 2) * spread
    local angle = player.angle + offset
    local proj = Projectile.new(
      SimulationService:nextId(),
      "player",
      "bullet",
      player.x + math.cos(angle) * 18,
      player.y + math.sin(angle) * 18,
      angle,
      560,
      player.classDef.damage,
      5
    )
    proj.bounces = player:bounces()
    SimulationService:addProjectile(proj)
  end
end

function CombatService:launchRockets(player)
  local SimulationService = self.factory.get("SimulationService")
  local count = player:rocketCount()
  for i = 1, count do
    local angle = player.angle + math.pi + ((i - (count + 1) / 2) * 0.5)
    local proj = Projectile.new(
      SimulationService:nextId(),
      "player",
      "rocket",
      player.x + math.cos(angle) * 14,
      player.y + math.sin(angle) * 14,
      angle,
      240,
      30,
      7
    )
    proj.homing = true
    proj.explodeRadius = 65
    proj.life = 4
    SimulationService:addProjectile(proj)
  end
end

function CombatService:performMelee(player, previousAngle, currentAngle)
  previousAngle = previousAngle or player.meleeAngle
  currentAngle = currentAngle or player.meleeAngle
  player.meleeHitIds = player.meleeHitIds or {}
  local SimulationService = self.factory.get("SimulationService")
  local range = player:meleeRange()
  for i = 1, #SimulationService.enemies do
    local enemy = SimulationService.enemies[i]
    if not enemy.dead and not player.meleeHitIds[enemy.id] then
      local dx, dy = enemy.x - player.x, enemy.y - player.y
      local distance = math.sqrt(dx * dx + dy * dy)
      local angle = math.atan(dy, dx)
      local difference = (angle - currentAngle + math.pi * 3) % (math.pi * 2) - math.pi
      local segment = math.abs((currentAngle - previousAngle + math.pi * 3) % (math.pi * 2) - math.pi)
      local tolerance = 0.16 + math.atan(enemy.radius, math.max(1, distance))
      if distance <= range + enemy.radius and math.abs(difference) <= segment + tolerance then
        player.meleeHitIds[enemy.id] = true
        self:damageEnemy(enemy, player.classDef.damage, "#ffca70")
      end
    end
  end
end

function CombatService:spawnHivemindEgg(enemy, player, mini)
  local SimulationService = self.factory.get("SimulationService")
  local angle = math.atan(player.y - enemy.y, player.x - enemy.x)
  local projectile = Projectile.new(SimulationService:nextId(), "enemy", mini and "miniEgg" or "egg", enemy.x, enemy.y, angle, mini and 310 or 235, mini and 5 or 9, mini and 7 or 12)
  projectile.life = mini and 3.5 or 4.5
  projectile.egg = true
  projectile.miniEgg = mini == true
  SimulationService:addProjectile(projectile)
end

function CombatService:spawnEggBarrage(enemy, player)
  local SimulationService = self.factory.get("SimulationService")
  local baseAngle = math.atan(player.y - enemy.y, player.x - enemy.x)
  for i = 1, 12 do
    local angle = baseAngle + ((i - 1) / 12) * math.pi * 2
    local projectile = Projectile.new(SimulationService:nextId(), "enemy", "egg", enemy.x, enemy.y, angle, 270, 8, 11)
    projectile.life = 4.2
    projectile.egg = true
    SimulationService:addProjectile(projectile)
  end
end

function CombatService:spawnEyeBarrage(enemy, player, phaseTwo)
  local SimulationService = self.factory.get("SimulationService")
  local count = phaseTwo and 26 or 18
  local rotation = enemy.wobble * 0.42
  for i = 1, count do
    local angle = rotation + ((i - 1) / count) * math.pi * 2
    local speed = phaseTwo and 250 or 205
    local projectile = Projectile.new(SimulationService:nextId(), "enemy", "eyeOrb", enemy.x, enemy.y, angle, speed, phaseTwo and 12 or 9, 7)
    projectile.life = 5.2
    projectile.radius = phaseTwo and 9 or 7
    SimulationService:addProjectile(projectile)
  end
  if phaseTwo then
    local baseAngle = math.atan(player.y - enemy.y, player.x - enemy.x)
    for i = -3, 3 do
      local projectile = Projectile.new(SimulationService:nextId(), "enemy", "eyeOrb", enemy.x, enemy.y, baseAngle + i * 0.13, 330, 14, 8)
      projectile.life = 4.5
      SimulationService:addProjectile(projectile)
    end
  end
end

function CombatService:spawnEyeAimedFan(enemy, player)
  local SimulationService = self.factory.get("SimulationService")
  local baseAngle = math.atan(player.y - enemy.y, player.x - enemy.x)
  for i = -2, 2 do
    local projectile = Projectile.new(SimulationService:nextId(), "enemy", "eyeOrb", enemy.x, enemy.y, baseAngle + i * 0.16, 300, 10, 7)
    projectile.life = 4.5
    SimulationService:addProjectile(projectile)
  end
end

function CombatService:impactEgg(projectile, player)
  local SimulationService = self.factory.get("SimulationService")
  local mini = projectile.miniEgg == true
  local radius = mini and 48 or 92
  SimulationService.acidPuddles[#SimulationService.acidPuddles + 1] = {
    x = projectile.x,
    y = projectile.y,
    radius = radius,
    life = mini and 5 or 9,
    maxLife = mini and 5 or 9,
    delay = mini and 8 or 20,
    damageTimer = 0,
    damage = mini and 2 or 5,
    mini = mini,
  }
  local dx, dy = player.x - projectile.x, player.y - projectile.y
  if dx * dx + dy * dy <= (radius + player.radius) ^ 2 then
    player.defenseDebuffTimer = math.max(player.defenseDebuffTimer, mini and 8 or 20)
    player.defenseMultiplier = math.max(player.defenseMultiplier, mini and 1.2 or 1.5)
    self.factory.get("PlayerService"):damagePlayer(player, projectile.damage)
  end
  SimulationService:addFx({kind = "explosion", x = projectile.x, y = projectile.y, radius = radius, color = mini and "#b8e86c" or "#8edc52", life = 0.5})
  projectile.dead = true
end

function CombatService:updatePuddles(player, dt)
  local SimulationService = self.factory.get("SimulationService")
  for i = 1, #SimulationService.acidPuddles do
    local puddle = SimulationService.acidPuddles[i]
    if puddle.delay > 0 then
      puddle.delay = math.max(0, puddle.delay - dt)
    else
      puddle.life = puddle.life - dt
      puddle.damageTimer = puddle.damageTimer - dt
    end
    local dx, dy = player.x - puddle.x, player.y - puddle.y
    if puddle.delay <= 0 and dx * dx + dy * dy <= (puddle.radius + player.radius * 0.25) ^ 2 and puddle.damageTimer <= 0 then
      puddle.damageTimer = 0.65
      self.factory.get("PlayerService"):damagePlayer(player, puddle.damage)
    end
  end
end

function CombatService:updatePrismBeam(player, dt)
  local beam = player.prismBeam
  if not beam then return end
  beam.elapsed = beam.elapsed + dt
  if beam.phase == "focus" then
    beam.timer = beam.timer - dt
    if beam.timer <= 0 then
      beam.phase = "fire"
      beam.timer = beam.duration
    end
    return
  end
  beam.timer = beam.timer - dt
  local SimulationService = self.factory.get("SimulationService")
  local dx = math.cos(beam.angle)
  local dy = math.sin(beam.angle)
  local length = beam.length or 1500
  local radius = 30 + player.skills.prismFocus * 8
  local heat = math.max(0, math.min(1, 1 - beam.timer / math.max(0.01, beam.duration)))
  beam.heat = heat
  local damage = (55 + heat * 100 + player.skills.prismFocus * 20 + player.skills.prismHeat * 12) * dt
  for i = 1, #SimulationService.enemies do
    local enemy = SimulationService.enemies[i]
    if not enemy.dead then
      local ex = enemy.x - player.x
      local ey = enemy.y - player.y
      local projection = ex * dx + ey * dy
      if projection >= 0 and projection <= length then
        local perpendicular = math.abs(ex * dy - ey * dx)
        if perpendicular <= radius + enemy.radius then
          enemy.meltTimer = 2.2
          enemy.meltDuration = 2.2
          self:damageEnemy(enemy, damage, "#e5a5ff")
        end
      end
    end
  end
  if beam.timer <= 0 then player.prismBeam = nil end
end

function CombatService:spawnEnemyBall(enemy, player)
  local SimulationService = self.factory.get("SimulationService")
  local angle = math.atan(player.y - enemy.y, player.x - enemy.x)
  local proj = Projectile.new(
    SimulationService:nextId(),
    "enemy",
    "ball",
    enemy.x + math.cos(angle) * 22,
    enemy.y + math.sin(angle) * 22,
    angle,
    270,
    12,
    8
  )
  SimulationService:addProjectile(proj)
end

function CombatService:damageEnemy(enemy, amount, sourceColor)
  if enemy.dead then return false end
  enemy:takeDamage(amount)
  local SimulationService = self.factory.get("SimulationService")
  SimulationService:addFx({kind = "hit", x = enemy.x, enemyY = nil, y = enemy.y, radius = 16, color = sourceColor or "#ffffff", life = 0.2})
  if enemy.dead then
    local EnemyService = self.factory.get("EnemyService")
    EnemyService:onEnemyDeath(enemy)
  end
  return true
end

function CombatService:explodeRocket(proj)
  local SimulationService = self.factory.get("SimulationService")
  local EnemyService = self.factory.get("EnemyService")
  SimulationService:addFx({kind = "explosion", x = proj.x, y = proj.y, radius = proj.explodeRadius, color = "#ffa33c", life = 0.45})
  local enemies = SimulationService.enemies
  for i = 1, #enemies do
    local enemy = enemies[i]
    if not enemy.dead then
      local dx = enemy.x - proj.x
      local dy = enemy.y - proj.y
      if dx * dx + dy * dy <= (proj.explodeRadius + enemy.radius) ^ 2 then
        self:damageEnemy(enemy, proj.damage, "#ffa33c")
      end
    end
  end
  proj.dead = true
end

function CombatService:updateProjectile(proj, dt, player)
  local SceneService = self.factory.get("SceneService")
  local SimulationService = self.factory.get("SimulationService")

  if proj.homing then
    local best = nil
    local bestDist = math.huge
    local enemies = SimulationService.enemies
    for i = 1, #enemies do
      local enemy = enemies[i]
      if not enemy.dead then
        local dx = enemy.x - proj.x
        local dy = enemy.y - proj.y
        local d2 = dx * dx + dy * dy
        if d2 < bestDist then
          bestDist = d2
          best = enemy
        end
      end
    end
    if best then
      local current = math.atan(proj.vy, proj.vx)
      local target = math.atan(best.y - proj.y, best.x - proj.x)
      local diff = (target - current + math.pi * 3) % (math.pi * 2) - math.pi
      local turn = math.max(-4.5 * dt, math.min(4.5 * dt, diff))
      local speed = math.min(720, math.sqrt(proj.vx * proj.vx + proj.vy * proj.vy) + 500 * dt)
      local newAngle = current + turn
      proj.vx = math.cos(newAngle) * speed
      proj.vy = math.sin(newAngle) * speed
    end
  end

  proj.x = proj.x + proj.vx * dt
  proj.y = proj.y + proj.vy * dt
  proj.life = proj.life - dt
  if proj.life <= 0 then
    if proj.egg then self:impactEgg(proj, player) return end
    proj.dead = true
    if proj.explodeRadius > 0 then
      self:explodeRocket(proj)
    end
    return
  end

  local outOfBounds = proj.x < 0 or proj.y < 0 or proj.x > SceneService.worldWidth or proj.y > SceneService.worldHeight
  if outOfBounds then
    if proj.side == "player" and proj.bounces > 0 then
      proj.bounces = proj.bounces - 1
      if proj.x < 0 or proj.x > SceneService.worldWidth then proj.vx = -proj.vx end
      if proj.y < 0 or proj.y > SceneService.worldHeight then proj.vy = -proj.vy end
      proj.x = math.max(0, math.min(SceneService.worldWidth, proj.x))
      proj.y = math.max(0, math.min(SceneService.worldHeight, proj.y))
    else
      proj.dead = true
      return
    end
  end

  if proj.side == "player" then
    local enemies = SimulationService.enemies
    for i = 1, #enemies do
      local enemy = enemies[i]
      if not enemy.dead then
        local dx = enemy.x - proj.x
        local dy = enemy.y - proj.y
        local r = enemy.radius + proj.radius
        if dx * dx + dy * dy <= r * r then
          if proj.explodeRadius > 0 then
            self:explodeRocket(proj)
          else
            self:damageEnemy(enemy, proj.damage, "#4d9fff")
            proj.dead = true
          end
          return
        end
      end
    end
  else
    if proj.egg then
      local eggDx, eggDy = player.x - proj.x, player.y - proj.y
      local eggRadius = player.radius + proj.radius
      if eggDx * eggDx + eggDy * eggDy <= eggRadius * eggRadius then self:impactEgg(proj, player) return end
      return
    end
    local dx = player.x - proj.x
    local dy = player.y - proj.y
    local r = player.radius + proj.radius
    if dx * dx + dy * dy <= r * r then
      local PlayerService = self.factory.get("PlayerService")
      local hit = PlayerService:damagePlayer(player, proj.damage)
      proj.dead = true
      SimulationService:addFx({kind = "hit", x = proj.x, y = proj.y, radius = 18, color = "#54d968", life = 0.25})
      return
    end
  end
end

function CombatService:handleCollisions(player, dt)
  local SimulationService = self.factory.get("SimulationService")
  local PlayerService = self.factory.get("PlayerService")

  local enemies = SimulationService.enemies
  for i = 1, #enemies do
    local enemy = enemies[i]
    if not enemy.dead then
      local dx = player.x - enemy.x
      local dy = player.y - enemy.y
      local r = player.radius + enemy.radius
      local touching = dx * dx + dy * dy <= r * r

      if touching and player.dashing and player.skills.dashShredder > 0 and enemy.dashHitId ~= player.dashId then
        enemy.dashHitId = player.dashId
        self:damageEnemy(enemy, player:dashDamage(), "#a76cff")
      end

      if not enemy.dead and touching and enemy.contactCd <= 0 then
        local applied = PlayerService:damagePlayer(player, enemy.contactDamage)
        enemy.contactCd = 0.55
        if player.dashing and player.skills.dashShredder > 0 then
          applied = false
        end
      end

      local blades = PlayerService:bladePositions(player)
      for b = 1, #blades do
        if enemy.dead then break end
        local bdx = enemy.x - blades[b].x
        local bdy = enemy.y - blades[b].y
        local br = enemy.radius + 14
        if bdx * bdx + bdy * bdy <= br * br and enemy.bladeCd <= 0 then
          enemy.bladeCd = 0.4
          self:damageEnemy(enemy, player:bladeDamage(), "#3ce8d5")
        end
      end
    end
  end

  local projectiles = SimulationService.projectiles
  for i = 1, #projectiles do
    local proj = projectiles[i]
    if proj.side == "enemy" and not proj.dead and player.dashing and player.skills.dashShredder > 0 then
      local dx = player.x - proj.x
      local dy = player.y - proj.y
      local r = player.radius + proj.radius + 12
      if dx * dx + dy * dy <= r * r then
        proj.dead = true
        SimulationService:addFx({kind = "hit", x = proj.x, y = proj.y, radius = 14, color = "#3ce8d5", life = 0.2})
      end
    end
  end
end

return CombatService

