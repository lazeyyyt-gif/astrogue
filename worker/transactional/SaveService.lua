local SaveService = {
  name = "SaveService",
  initialized = false,
  activeSlot = 0,
  autosaveTimer = 0,
  autosaveInterval = 15,
}

function SaveService:initialize()
  if self.initialized then return end
  local MessageService = self.factory.get("MessageService")
  MessageService:on("saveRequest", function(message)
    self:saveCurrent(tonumber(message.slot) or self.activeSlot)
  end)
  MessageService:on("loadSave", function(message)
    self:loadSave(message.data)
  end)
  MessageService:on("start", function(message)
    local SimulationService = self.factory.get("SimulationService")
    local slot = math.floor(tonumber(message.slot) or 0)
    if slot >= 1 and slot <= 3 and SimulationService.player and SimulationService.player.classDef.id == tonumber(message.classId) then
      self.activeSlot = slot
      self.autosaveTimer = 0
      self:saveCurrent(slot)
    end
  end)
end

function SaveService:buildData()
  local SimulationService = self.factory.get("SimulationService")
  local ProgressionService = self.factory.get("ProgressionService")
  local WaveService = self.factory.get("WaveService")
  local player = SimulationService.player
  if not player or SimulationService.phase == "menu" or SimulationService.phase == "gameover" then return nil end
  local skills = {}
  for name, count in pairs(player.skills) do skills[name] = count end
  return {
    classId = player.classDef.id,
    className = player.classDef.name,
    hp = player.hp,
    maxHp = player.maxHp,
    level = player.level,
    xp = player.xp,
    xpNext = player.xpNext,
    skills = skills,
    wave = math.max(1, WaveService.wave),
    score = ProgressionService.runScore,
    kills = ProgressionService.runKills,
    savedAt = os.time(),
  }
end

function SaveService:saveCurrent(slot)
  slot = self.activeSlot > 0 and self.activeSlot or math.floor(tonumber(slot) or 0)
  if slot < 1 or slot > 3 then return false end
  local data = self:buildData()
  if not data then return false end
  self.activeSlot = slot
  self.factory.get("MessageService"):send({t = "saveSlot", slot = slot, data = data})
  return true
end

function SaveService:loadSave(data)
  if type(data) ~= "table" or type(data.skills) ~= "table" then return false end
  local SimulationService = self.factory.get("SimulationService")
  local WaveService = self.factory.get("WaveService")
  local ProgressionService = self.factory.get("ProgressionService")
  local PlayerClasses = require("PlayerClasses")
  local classId = math.max(1, math.min(5, math.floor(tonumber(data.classId) or 1)))
  SimulationService:beginRun(classId)
  local player = SimulationService.player
  player.hp = math.max(1, math.min(player.maxHp, tonumber(data.hp) or player.maxHp))
  player.level = math.max(1, math.floor(tonumber(data.level) or 1))
  player.xp = math.max(0, math.floor(tonumber(data.xp) or 0))
  player.xpNext = math.max(35, math.floor(tonumber(data.xpNext) or 35))
  for skillId, count in pairs(data.skills) do
    if player.skills[skillId] ~= nil then player.skills[skillId] = math.max(0, math.min(99, math.floor(tonumber(count) or 0))) end
  end
  player.shieldValue = player.skills.shield * 20
  ProgressionService.runScore = math.max(0, math.floor(tonumber(data.score) or 0))
  ProgressionService.runKills = math.max(0, math.floor(tonumber(data.kills) or 0))
  ProgressionService.runActive = true
  ProgressionService.runFinished = false
  WaveService:reset()
  WaveService.wave = math.max(0, math.floor(tonumber(data.wave) or 1) - 1)
  WaveService:startNextWave()
  self.activeSlot = math.max(1, math.min(3, math.floor(tonumber(data.slot) or self.activeSlot or 1)))
  self.autosaveTimer = 0
  self.factory.get("MessageService"):send({t = "loadResult", accepted = true, slot = self.activeSlot})
  return true
end

function SaveService:deactivate()
  -- A finished run must stop autosaving, but its last checkpoint remains in
  -- the selected slot. Deleting it here made every death look like save loss.
  self.activeSlot = 0
  self.autosaveTimer = 0
end

function SaveService:update(dt)
  local SimulationService = self.factory.get("SimulationService")
  if SimulationService.phase ~= "playing" or self.activeSlot < 1 then return end
  self.autosaveTimer = self.autosaveTimer + dt
  if self.autosaveTimer >= self.autosaveInterval then
    self.autosaveTimer = 0
    self:saveCurrent(self.activeSlot)
  end
end

return SaveService
