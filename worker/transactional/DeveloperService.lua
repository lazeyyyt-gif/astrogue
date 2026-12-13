local DeveloperService = {
  name = "DeveloperService",
  initialized = false,
  enabled = os.getenv("ASTROGUE_DEV") == "1",
  showcaseEnabled = os.getenv("ASTROGUE_SHOWCASE") == "1",
}

function DeveloperService:initialize()
  if self.initialized then return end
  local MessageService = self.factory.get("MessageService")
  MessageService:on("cheat", function(message)
    if not self.enabled then
      MessageService:send({t = "cheatResult", accepted = false, reason = "Developer cheats are disabled."})
      return
    end
    local ProgressionService = self.factory.get("ProgressionService")
    local amount = math.max(0, math.min(100000, math.floor(tonumber(message.credits) or 0)))
    ProgressionService.data.credits = ProgressionService.data.credits + amount
    if message.unlockAll == true then
      for name in pairs(ProgressionService.costs) do ProgressionService.data.unlocked[name] = true end
    end
    ProgressionService:save()
    ProgressionService:sendProgression()
    MessageService:send({t = "cheatResult", accepted = true})
  end)
  MessageService:on("showcase", function(message)
    if not self.showcaseEnabled then return end
    local SimulationService = self.factory.get("SimulationService")
    local WaveService = self.factory.get("WaveService")
    local ProgressionService = self.factory.get("ProgressionService")
    local EnemyService = self.factory.get("EnemyService")
    local SceneService = self.factory.get("SceneService")
    local action = tostring(message.action or "")
    if action == "start" then
      SimulationService:beginRun(math.max(1, math.min(5, math.floor(tonumber(message.classId) or 1))))
    elseif action == "wave" then
      SimulationService:beginRun(tonumber(message.classId) or 1)
      WaveService:reset()
      WaveService.wave = math.max(0, math.min(9, math.floor(tonumber(message.wave) or 1) - 1))
      WaveService:startNextWave()
    elseif action == "hivemind" then
      SimulationService:beginRun(1)
      WaveService:reset()
      WaveService.wave = 5
      WaveService.waveActive = true
      WaveService.spawnQueue = {}
      local player = SimulationService.player
      local bossX = player and player.x or 1700
      local bossY = player and math.max(140, player.y - 240) or 220
      if player then player.invuln = 12 end
      EnemyService:spawn("hivemind", bossX, bossY)
      SimulationService:addFx({kind = "nova", x = bossX, y = bossY, radius = 480, color = "#d77ba7", life = 2.4})
      MessageService:send({t = "bossSpawn", boss = "hivemind"})
    elseif action == "eye" then
      SimulationService:beginRun(1)
      WaveService:reset()
      WaveService.wave = 10
      WaveService.waveActive = true
      WaveService.spawnQueue = {}
      if SimulationService.player then SimulationService.player.invuln = 12 end
    elseif action == "prisms" then
      ProgressionService.data.prisms = math.max(tonumber(ProgressionService.data.prisms) or 0, 500)
      ProgressionService:save()
      ProgressionService:sendProgression()
    elseif action == "cards" then
      SimulationService:beginRun(1)
      self.factory.get("SkillService"):queueRoll()
    elseif action == "killPlayer" then
      local player = SimulationService.player
      if player then
        player.hp = 1
        player.invuln = 0
        self.factory.get("PlayerService"):damagePlayer(player, 2)
      end
    end
  end)
end

return DeveloperService
