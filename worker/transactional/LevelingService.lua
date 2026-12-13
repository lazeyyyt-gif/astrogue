local XpOrb = require("XpOrb")
local GameBalance = require("GameBalance")

local LevelingService = {
  name = "LevelingService",
  initialized = false,
}

function LevelingService:initialize()
  if self.initialized then return end
end

function LevelingService:dropOrbs(enemy)
  local SimulationService = self.factory.get("SimulationService")
  local remaining = GameBalance.leveling.enemyXpDrop
  while remaining > 0 do
    local value = math.min(remaining, GameBalance.leveling.enemyXpDrop)
    remaining = remaining - value
    SimulationService:addOrb(XpOrb.new(SimulationService:nextId(), enemy.x + (math.random() - 0.5) * 30, enemy.y + (math.random() - 0.5) * 30, value))
  end
end

function LevelingService:pullAllOrbs()
  local SimulationService = self.factory.get("SimulationService")
  local orbs = SimulationService.orbs
  for i = 1, #orbs do
    orbs[i].pullAll = true
  end
end

function LevelingService:updateOrbs(player, dt)
  local SimulationService = self.factory.get("SimulationService")
  local orbs = SimulationService.orbs
  for i = 1, #orbs do
    local orb = orbs[i]
    local dx = player.x - orb.x
    local dy = player.y - orb.y
    local dist = math.sqrt(dx * dx + dy * dy) + 1e-9
    local magnet = orb.pullAll or dist < GameBalance.leveling.orbMagnetRadius
    if magnet then
      local pullSpeed = orb.pullAll and GameBalance.leveling.orbPullAllSpeed or GameBalance.leveling.orbMagnetSpeed
      orb.x = orb.x + (dx / dist) * pullSpeed * dt
      orb.y = orb.y + (dy / dist) * pullSpeed * dt
      orb.vx = 0
      orb.vy = 0
    else
      orb.x = orb.x + orb.vx * dt
      orb.y = orb.y + orb.vy * dt
      orb.vx = orb.vx * (1 - GameBalance.leveling.orbDrag * dt)
      orb.vy = orb.vy * (1 - GameBalance.leveling.orbDrag * dt)
    end
    local collectDx = player.x - orb.x
    local collectDy = player.y - orb.y
    if collectDx * collectDx + collectDy * collectDy < GameBalance.leveling.orbCollectRadius ^ 2 then
      orb.dead = true
      self:collectOrb(player, orb.value)
    end
  end
  local chests = SimulationService.chests
  for i = 1, #chests do
    local chest = chests[i]
    if not chest.opened then
      local dx = player.x - chest.x
      local dy = player.y - chest.y
      local r = player.radius + chest.radius
      if dx * dx + dy * dy <= r * r then
        chest.opened = true
        chest.dead = true
        SimulationService:addFx({kind = "explosion", x = chest.x, y = chest.y, radius = GameBalance.leveling.chestFxRadius, color = "#ffe14d", life = 0.5})
        local SkillService = self.factory.get("SkillService")
        SkillService:queueRoll()
      end
    end
  end
end

function LevelingService:collectOrb(player, value)
  player.xp = player.xp + value
  while player.xp >= player.xpNext do
    player.xp = player.xp - player.xpNext
    player.level = player.level + 1
    player.xpNext = GameBalance.leveling.baseXpToNextLevel + (player.level - 1) * GameBalance.leveling.xpPerLevel
    local SkillService = self.factory.get("SkillService")
    SkillService:queueRoll()
    local SimulationService = self.factory.get("SimulationService")
    SimulationService:addFx({kind = "levelup", x = player.x, y = player.y, radius = 90, color = "#4d9fff", life = 0.6})
  end
end

return LevelingService