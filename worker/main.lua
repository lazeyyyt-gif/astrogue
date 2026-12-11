package.path = package.path .. ";./worker/?.lua;./worker/classes/?.lua;./worker/transactional/?.lua"

local WorkerFactory = require("WorkerFactory")
local MessageService = require("MessageService")
local InputService = require("InputService")
local SceneService = require("SceneService")
local SkillService = require("SkillService")
local PlayerService = require("PlayerService")
local EnemyService = require("EnemyService")
local CombatService = require("CombatService")
local LevelingService = require("LevelingService")
local WaveService = require("WaveService")
local SimulationService = require("SimulationService")
local ProgressionService = require("ProgressionService")
local DeveloperService = require("DeveloperService")
local SaveService = require("SaveService")
local Json = require("Json")

WorkerFactory.register(MessageService)
WorkerFactory.register(InputService)
WorkerFactory.register(SceneService)
WorkerFactory.register(SkillService)
WorkerFactory.register(PlayerService)
WorkerFactory.register(EnemyService)
WorkerFactory.register(CombatService)
WorkerFactory.register(LevelingService)
WorkerFactory.register(WaveService)
WorkerFactory.register(SimulationService)
WorkerFactory.register(ProgressionService)
WorkerFactory.register(DeveloperService)
WorkerFactory.register(SaveService)

local msgService = WorkerFactory.get("MessageService")
local inputService = WorkerFactory.get("InputService")
local sceneService = WorkerFactory.get("SceneService")
local skillService = WorkerFactory.get("SkillService")
local playerService = WorkerFactory.get("PlayerService")
local enemyService = WorkerFactory.get("EnemyService")
local combatService = WorkerFactory.get("CombatService")
local levelingService = WorkerFactory.get("LevelingService")
local waveService = WorkerFactory.get("WaveService")
local simService = WorkerFactory.get("SimulationService")
local progressionService = WorkerFactory.get("ProgressionService")
local developerService = WorkerFactory.get("DeveloperService")
local saveService = WorkerFactory.get("SaveService")

msgService:on("tick", function(msg)
  local dt = tonumber(msg.dt) or 0.016
  simService:tick(dt)
  local snapshot = simService:buildSnapshot()
  msgService:send(snapshot)
end)

msgService:send({t = "ready"})

for line in io.lines() do
  local msg = Json.decode(line)
  if msg then
    msgService:dispatch(msg)
  end
end
