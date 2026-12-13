local Entity = require("Entity")
local Enemy = setmetatable({}, {__index = Entity})
Enemy.__index = Enemy

function Enemy.new(id, enemyType, x, y, def)
  local self = Entity.new(id, x, y, def.radius)
  setmetatable(self, Enemy)
  self.kind = "enemy"
  self.type = enemyType
  self.shape = def.shape or "triangle"
  self.maxHp = def.health
  self.hp = def.health
  self.speed = def.speed
  self.contactDamage = def.contactDamage
  self.damageStat = def.damageStat
  self.color = def.color
  self.baseColor = def.color
  self.meltTimer = 0
  self.state = "approach"
  self.stateTimer = 0
  self.contactCd = 0
  self.bladeCd = 0
  self.dashHitId = 0
  self.strafeDir = math.random() < 0.5 and 1 or -1
  self.aimDirX = 0
  self.aimDirY = 0
  self.wobble = math.random() * 6.28
  self.fireTimer = def.fireDelay or 0
  self.angle = 0
  self.phase = 1
  self.eggTimer = 1.8
  self.minionTimer = 4
  self.burstTimer = 2.8
  self.explodeRadius = def.explodeRadius or 0
  return self
end

return Enemy
