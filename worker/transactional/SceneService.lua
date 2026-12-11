local SceneService = {
  name = "SceneService",
  initialized = false,
  worldWidth = 3400,
  worldHeight = 2500,
  starSeed = 0,
  cameraX = 0,
  cameraY = 0,
  viewWidth = 1280,
  viewHeight = 720,
}

function SceneService:initialize()
  if self.initialized then return end
  self.starSeed = math.random(1, 999999)
end

function SceneService:beginRun()
  self.starSeed = math.random(1, 999999)
  local MessageService = self.factory.get("MessageService")
  MessageService:send({
    t = "stars",
    seed = self.starSeed,
    worldWidth = self.worldWidth,
    worldHeight = self.worldHeight,
  })
end

function SceneService:followPlayer(player)
  local halfW = self.viewWidth / 2
  local halfH = self.viewHeight / 2
  local cx = math.max(halfW, math.min(self.worldWidth - halfW, player.x))
  local cy = math.max(halfH, math.min(self.worldHeight - halfH, player.y))
  self.cameraX = cx - halfW
  self.cameraY = cy - halfH
end

function SceneService:clampToView(x, y)
  return math.max(0, math.min(self.worldWidth, x)), math.max(0, math.min(self.worldHeight, y))
end

return SceneService
