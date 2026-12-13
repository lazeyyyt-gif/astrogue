local Entity = require("Entity")
local GameBalance = require("GameBalance")
local Player = setmetatable({}, {__index = Entity})
Player.__index = Player

function Player.new(id, classDef)
  local self = Entity.new(id, 1600, 1200, 15)
  setmetatable(self, Player)
  self.kind = "player"
  self.classDef = classDef
  self.maxHp = classDef.health
  self.hp = classDef.health
  self.angle = 0
  self.vx = 0
  self.vy = 0
  self.defenseDebuffTimer = 0
  self.defenseMultiplier = 1
  self.skills = {
    multishot = 0,
    quickDash = 0,
    swifty = 0,
    rocket = 0,
    blades = 0,
    fastShooting = 0,
    dashShredder = 0,
    ricochet = 0,
    repair = 0,
    vampire = 0,
    regeneration = 0,
    shield = classDef.name == "Tank" and 1 or 0,
    wideSweep = 0,
    longReach = 0,
    prismCore = 0,
    prismFocus = 0,
    prismHeat = 0,
  }
  self.level = 1
  self.xp = 0
  self.xpNext = 35
  self.shootTimer = 0
  self.rocketTimer = 0
  self.bladeAngle = 0
  self.dashing = false
  self.dashTime = 0
  self.dashCd = 0
  self.dashDirX = 1
  self.dashDirY = 0
  self.dashId = 0
  self.invuln = 0
  self.shootOn = false
  self.hurtFlash = 0
  self.shieldValue = classDef.name == "Tank" and 20 or 0
  self.shieldCooldown = 0
  self.meleeTimer = 0
  self.meleeAngle = 0
  self.meleeActive = 0
  self.meleeProgress = 0
  self.meleeStartAngle = 0
  self.meleeHitIds = {}
  self.prismBeam = nil
  self.prismUltimateReady = true
  self.prismCooldown = 0
  self.prismChainBeam = nil
  self.prismChainCooldown = 0
  self.prismSurgeBeam = nil
  self.prismSurgeCooldown = 0
  self.prismGodMode = false
  return self
end

function Player:movementSpeed()
  return GameBalance.player.baseMovementSpeed * self.classDef.speed * (2 ^ self.skills.swifty)
end

function Player:fireRate()
  return self.classDef.shootRate * (1 + 0.2 * self.skills.fastShooting)
end

function Player:dashSpeed()
  return self.classDef.dashSpeed * (1 + 0.25 * self.skills.quickDash)
end

function Player:rocketCooldown()
  return math.max(GameBalance.skills.rocketMinimumCooldown, GameBalance.skills.rocketBaseCooldown - GameBalance.skills.rocketCooldownReduction * self.skills.rocket)
end

function Player:rocketCount()
  return GameBalance.skills.rocketBaseCount + GameBalance.skills.rocketCountPerStack * self.skills.rocket
end

function Player:bladeCount()
  return 2 * self.skills.blades
end

function Player:bladeSpeed()
  return 1.6 + 0.7 * self.skills.blades
end

function Player:bladeDamage()
  return 12 + 4 * self.skills.blades
end

function Player:dashDamage()
  return 25 * self.skills.dashShredder
end

function Player:projectileCount()
  return 1 + self.skills.multishot
end

function Player:bounces()
  return self.skills.ricochet
end

function Player:meleeRange()
  return 64 * (1 + 0.25 * self.skills.longReach)
end

function Player:meleeArc()
  return math.min(math.pi * 2, math.rad(120 + 60 * self.skills.wideSweep))
end

return Player