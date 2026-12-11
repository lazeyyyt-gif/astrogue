local Entity = require("Entity")
local Projectile = setmetatable({}, {__index = Entity})
Projectile.__index = Projectile

function Projectile.new(id, side, kind, x, y, angle, speed, damage, radius)
  local self = Entity.new(id, x, y, radius or 5)
  setmetatable(self, Projectile)
  self.kind = "projectile"
  self.side = side
  self.projKind = kind
  self.vx = math.cos(angle) * speed
  self.vy = math.sin(angle) * speed
  self.damage = damage
  self.life = 2.2
  self.bounces = 0
  self.homing = false
  self.explodeRadius = 0
  return self
end

return Projectile
