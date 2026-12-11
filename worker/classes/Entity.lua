local Entity = {}
Entity.__index = Entity

function Entity.new(id, x, y, radius)
  local self = setmetatable({}, Entity)
  self.id = id
  self.x = x or 0
  self.y = y or 0
  self.vx = 0
  self.vy = 0
  self.radius = radius or 14
  self.hp = 1
  self.maxHp = 1
  self.dead = false
  return self
end

function Entity:distanceTo(other)
  local dx = self.x - other.x
  local dy = self.y - other.y
  return math.sqrt(dx * dx + dy * dy)
end

function Entity:overlaps(other)
  local dx = self.x - other.x
  local dy = self.y - other.y
  local r = self.radius + other.radius
  return dx * dx + dy * dy <= r * r
end

function Entity:takeDamage(amount)
  self.hp = self.hp - amount
  if self.hp <= 0 then
    self.hp = 0
    self.dead = true
  end
end

return Entity
