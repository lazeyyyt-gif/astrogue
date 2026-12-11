local Chest = {}
Chest.__index = Chest

function Chest.new(id, x, y)
  local self = setmetatable({}, Chest)
  self.id = id
  self.x = x
  self.y = y
  self.radius = 26
  self.opened = false
  self.dead = false
  return self
end

return Chest
