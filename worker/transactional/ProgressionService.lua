local Json = require("Json")

local ProgressionService = {
  name = "ProgressionService",
  initialized = false,
  costs = {Casual = 0, Assassin = 200, Tank = 500, Rapier = 800, Prism = 1200},
  data = nil,
  runScore = 0,
  runKills = 0,
  runActive = false,
  runFinished = false,
  savePath = os.getenv("ASTROGUE_SAVE_PATH") or "progression.json",
}

function ProgressionService:initialize()
  if self.initialized then return end
  self.data = {
    credits = 0,
    unlocked = {Casual = true, Assassin = false, Tank = false, Rapier = false, Prism = false},
    totalRuns = 0,
    totalKills = 0,
    bestScore = 0,
    prisms = 0,
    permanentSkills = {Casual = {}, Assassin = {}, Tank = {}, Rapier = {}, Prism = {}},
  }
  local file = io.open(self.savePath, "r")
  if file then
    local contents = file:read("*a")
    file:close()
    local ok, saved = pcall(Json.decode, contents)
    if ok and type(saved) == "table" then
      self.data.credits = math.max(0, math.floor(tonumber(saved.credits) or 0))
      self.data.totalRuns = math.max(0, math.floor(tonumber(saved.totalRuns) or 0))
      self.data.totalKills = math.max(0, math.floor(tonumber(saved.totalKills) or 0))
      self.data.bestScore = math.max(0, math.floor(tonumber(saved.bestScore) or 0))
      self.data.prisms = math.max(0, math.floor(tonumber(saved.prisms) or 0))
      if type(saved.permanentSkills) == "table" then
        for name in pairs(self.costs) do
          if type(saved.permanentSkills[name]) == "table" then self.data.permanentSkills[name] = saved.permanentSkills[name] end
        end
      end
      if type(saved.unlocked) == "table" then
        for name in pairs(self.costs) do
          self.data.unlocked[name] = name == "Casual" or saved.unlocked[name] == true
        end
      end
    end
  end
  local MessageService = self.factory.get("MessageService")
  MessageService:on("purchase", function(msg)
    self:purchase(tonumber(msg.classId))
  end)
  MessageService:on("buySkill", function(msg)
    self:buyPermanentSkill(tonumber(msg.classId), tostring(msg.skillId or ""))
  end)
  self:sendProgression()
end

function ProgressionService:save()
  local temporaryPath = self.savePath .. ".tmp"
  local file = io.open(temporaryPath, "w")
  if not file then return false end
  file:write(Json.encode(self.data))
  file:close()
  return os.rename(temporaryPath, self.savePath) == true
end

function ProgressionService:sendProgression()
  local MessageService = self.factory.get("MessageService")
  MessageService:send({t = "progression", credits = self.data.credits, prisms = self.data.prisms, permanentSkills = self.data.permanentSkills, unlocked = self.data.unlocked, totalRuns = self.data.totalRuns, totalKills = self.data.totalKills, bestScore = self.data.bestScore, costs = self.costs})
end

function ProgressionService:addPrisms(amount)
  self.data.prisms = self.data.prisms + math.max(0, math.floor(amount or 0))
  self:save()
  self:sendProgression()
end

function ProgressionService:buyPermanentSkill(classId, skillId)
  local PlayerClasses = require("PlayerClasses")
  local classDef = PlayerClasses.getById(classId)
  local catalog = {
    multishot = {cost = 100, max = 3},
    shield = {cost = 100, max = 3},
    blades = {cost = 150, max = 3},
    rocket = {cost = 150, max = 3},
    fastShooting = {cost = 100, max = 3},
    quickDash = {cost = 100, max = 3},
    ricochet = {cost = 200, max = 2},
  }
  local item = catalog[skillId]
  local MessageService = self.factory.get("MessageService")
  if not self.data.unlocked[classDef.name] then
    MessageService:send({t = "shopResult", accepted = false, reason = "Unlock this ship before installing permanent skills."})
    return false
  end
  if not item then
    MessageService:send({t = "shopResult", accepted = false, reason = "Unknown permanent skill."})
    return false
  end
  local owned = self.data.permanentSkills[classDef.name][skillId] or 0
  if owned >= item.max then
    MessageService:send({t = "shopResult", accepted = false, reason = "This ship has reached the skill limit."})
    return false
  end
  if self.data.prisms < item.cost then
    MessageService:send({t = "shopResult", accepted = false, reason = "Not enough Prisms."})
    return false
  end
  self.data.prisms = self.data.prisms - item.cost
  self.data.permanentSkills[classDef.name][skillId] = owned + 1
  self:save()
  MessageService:send({t = "shopResult", accepted = true, className = classDef.name, skill = skillId})
  self:sendProgression()
  return true
end

function ProgressionService:isUnlocked(className)
  return self.data.unlocked[className] == true
end

function ProgressionService:startRun()
  self.runScore = 0
  self.runKills = 0
  self.runActive = true
  self.runFinished = false
end

function ProgressionService:addScore(points, isKill)
  if not self.runActive or self.runFinished then return end
  self.runScore = self.runScore + math.max(0, math.floor(points or 0))
  if isKill then
    self.runKills = self.runKills + 1
    self.data.totalKills = self.data.totalKills + 1
  end
end

function ProgressionService:finishRun(won)
  if not self.runActive or self.runFinished then return end
  self.runFinished = true
  if won then self.runScore = self.runScore + 2000 end
  local earned = math.floor(self.runScore / 10)
  self.data.credits = self.data.credits + earned
  self.data.totalRuns = self.data.totalRuns + 1
  self.data.bestScore = math.max(self.data.bestScore, self.runScore)
  self:save()
  local MessageService = self.factory.get("MessageService")
  MessageService:send({t = "runResult", won = won == true, score = self.runScore, kills = self.runKills, creditsEarned = earned})
  self:sendProgression()
end

function ProgressionService:purchase(classId)
  local PlayerClasses = require("PlayerClasses")
  local classDef = PlayerClasses.getById(classId)
  local name = classDef.name
  local cost = self.costs[name]
  local MessageService = self.factory.get("MessageService")
  if not cost or self.data.unlocked[name] then
    MessageService:send({t = "purchaseResult", accepted = false, reason = "This frame is already unlocked."})
    return false
  end
  if self.data.credits < cost then
    MessageService:send({t = "purchaseResult", accepted = false, reason = "Not enough credits."})
    return false
  end
  self.data.credits = self.data.credits - cost
  self.data.unlocked[name] = true
  self:save()
  MessageService:send({t = "purchaseResult", accepted = true, className = name})
  self:sendProgression()
  return true
end

return ProgressionService
