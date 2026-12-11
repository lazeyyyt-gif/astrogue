local XpOrb = {}
XpOrb.__index = XpOrb

function XpOrb.new(id, x, y, value)
  local self = setmetatable({}, XpOrb)
  self.id = id
  self.x = x
  self.y = y
  self.vx = (math.random() - 0.5) * 160
  self.vy = (math.random() - 0.5) * 160
  self.value = value
  self.dead = false
  self.pullAll = false
  return self
end

return XpOrb
