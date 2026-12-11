local Vector = {}
Vector.__index = Vector

function Vector.new(x, y)
  return setmetatable({x = x or 0, y = y or 0}, Vector)
end

function Vector:length()
  return math.sqrt(self.x * self.x + self.y * self.y)
end

function Vector:normalize()
  local l = self:length()
  if l < 1e-9 then return Vector.new(0, 0) end
  return Vector.new(self.x / l, self.y / l)
end

function Vector:dist(other)
  local dx = self.x - other.x
  local dy = self.y - other.y
  return math.sqrt(dx * dx + dy * dy)
end

function Vector:angle()
  return math.atan(self.y, self.x)
end

function Vector.fromAngle(a, l)
  l = l or 1
  return Vector.new(math.cos(a) * l, math.sin(a) * l)
end

function Vector.__add(a, b)
  return Vector.new(a.x + b.x, a.y + b.y)
end

function Vector.__sub(a, b)
  return Vector.new(a.x - b.x, a.y - b.y)
end

function Vector.__mul(a, b)
  if type(a) == "number" then return Vector.new(a * b.x, a * b.y) end
  if type(b) == "number" then return Vector.new(a.x * b, a.y * b) end
  return Vector.new(a.x * b.x, a.y * b.y)
end

function Vector.dot(a, b)
  return a.x * b.x + a.y * b.y
end

return Vector
