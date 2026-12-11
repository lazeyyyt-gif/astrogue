local Json = require("Json")

local MessageService = {
  name = "MessageService",
  initialized = false,
  subscribers = {},
}

function MessageService:initialize()
  if self.initialized then return end
  self.subscribers = {}
  io.stdout:setvbuf("no")
end

function MessageService:on(msgType, fn)
  self.subscribers[msgType] = self.subscribers[msgType] or {}
  table.insert(self.subscribers[msgType], fn)
end

function MessageService:dispatch(msg)
  if type(msg) ~= "table" or not msg.t then return end
  local list = self.subscribers[msg.t]
  if not list then return end
  for i = 1, #list do
    list[i](msg)
  end
end

function MessageService:send(payload)
  io.write(Json.encode(payload) .. "\n")
  io.flush()
end

return MessageService
