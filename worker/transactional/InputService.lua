local InputService = {
  name = "InputService",
  initialized = false,
  mouseX = 0,
  mouseY = 0,
  keys = {},
  pendingEvents = {},
}

function InputService:initialize()
  if self.initialized then return end
  self:reset()
  local MessageService = self.factory.get("MessageService")
  MessageService:on("input", function(msg)
    if type(msg.mx) == "number" then self.mouseX = msg.mx end
    if type(msg.my) == "number" then self.mouseY = msg.my end
    if type(msg.keys) == "table" then
      self.keys.up = msg.keys.up == true
      self.keys.down = msg.keys.down == true
      self.keys.left = msg.keys.left == true
      self.keys.right = msg.keys.right == true
    end
  end)
  MessageService:on("key", function(msg)
    if msg.k == "f" then
      self.pendingEvents[#self.pendingEvents + 1] = "toggleShoot"
    elseif msg.k == "space" then
      self.pendingEvents[#self.pendingEvents + 1] = "dash"
    elseif msg.k == "e" then
      self.pendingEvents[#self.pendingEvents + 1] = "prismUltimate"
    elseif msg.k == "q" then
      self.pendingEvents[#self.pendingEvents + 1] = "prismChain"
    elseif msg.k == "r" then
      self.pendingEvents[#self.pendingEvents + 1] = "prismSurge"
    elseif msg.k == "g" then
      self.pendingEvents[#self.pendingEvents + 1] = "prismGodMode"
    end
  end)
end

function InputService:reset()
  self.mouseX = 0
  self.mouseY = 0
  self.keys = {up = false, down = false, left = false, right = false}
  self.pendingEvents = {}
end

function InputService:drainEvents()
  local events = self.pendingEvents
  self.pendingEvents = {}
  return events
end

return InputService