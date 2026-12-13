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

for _, service in ipairs({MessageService, InputService, SceneService, SkillService, PlayerService, EnemyService, CombatService, LevelingService, WaveService, SimulationService, ProgressionService, DeveloperService, SaveService}) do
  WorkerFactory.register(service)
end

local sent = {}
local messages = WorkerFactory.get("MessageService")
messages.send = function(_, payload) sent[#sent + 1] = payload end
local simulation = WorkerFactory.get("SimulationService")
local progression = WorkerFactory.get("ProgressionService")
local enemies = WorkerFactory.get("EnemyService")
local waves = WorkerFactory.get("WaveService")
local saves = WorkerFactory.get("SaveService")

assert(waves.totalWaves == 15, "Campaign must contain fifteen waves")
local waveFive = waves:waveDefinition(5)
assert(waveFive[#waveFive].type == "hivemind", "Hivemind must remain the wave-five boss")
local waveTen = waves:waveDefinition(10)
assert(#waveTen > 0, "Wave ten must contain a normal enemy phase")
local waveFifteen = waves:waveDefinition(15)
assert(#waveFifteen > 0, "Wave fifteen must contain the final enemy phase")

local finalWaveHasBoss = false
for _, entry in ipairs(waveFifteen) do
  if entry.type == "hivemind" then finalWaveHasBoss = true end
end
assert(finalWaveHasBoss, "Wave fifteen must include the final Hivemind boss")

local enemyShapes = {}
for enemyType, definition in pairs(WorkerFactory.get("EnemyService").defs) do
  assert(not enemyShapes[definition.shape], "Every enemy archetype must have a distinct geometric silhouette")
  enemyShapes[definition.shape] = enemyType
end
local skillService = WorkerFactory.get("SkillService")
skillService.rollQueue = 0
simulation.phase = "playing"
simulation.enemies = {}
waves:reset()
waves.wave = 1
waves.waveActive = true
waves.spawnQueue = {}
waves:update(0.016)
assert(skillService.rollQueue == 1, "Every cleared wave must queue one guaranteed upgrade")
waves:update(0.016)
assert(skillService.rollQueue == 1, "A cleared wave must not award duplicate guaranteed upgrades")

for _, entry in ipairs(waveTen) do assert(entry.type ~= "eyeBoss", "Eye boss must wait until wave-ten enemies are cleared") end

progression.data = {
  credits = 0,
  prisms = 0,
  unlocked = {Casual = true, Assassin = true, Tank = true, Rapier = true, Prism = true},
  permanentSkills = {Casual = {}, Assassin = {}, Tank = {}, Rapier = {}, Prism = {}},
  totalRuns = 0,
  totalKills = 0,
  bestScore = 0,
}
progression.save = function() return true end
progression.sendProgression = function() end
progression.runActive = true
progression.runFinished = false

simulation.player = WorkerFactory.get("PlayerService"):createPlayer(1)
simulation.phase = "playing"
simulation.enemies = {}
waves:reset()
waves.wave = 5
waves.waveActive = true
waves.spawnQueue = {{type = "hivemind", delay = 0, x = 500, y = 300}}
waves:update(0.016)
assert(sent[#sent].t == "bossSpawn" and sent[#sent].boss == "hivemind", "Hivemind spawn must trigger its boss announcement and nova")
waves:reset()
simulation.enemies = {}
waves.wave = 10
waves.waveActive = true
waves.spawnQueue = {}
waves:update(0.016)
local eyeBoss = nil
for _, enemy in ipairs(simulation.enemies) do if enemy.type == "eyeBoss" then eyeBoss = enemy end end
assert(eyeBoss and eyeBoss.maxHp == 2400, "Eye boss must spawn after wave-ten enemies and have 2400 HP")
assert(eyeBoss.shape == "eyeBoss", "Eye boss must use its dedicated geometric design")
assert(eyeBoss.x == simulation.player.x and eyeBoss.y == math.max(140, simulation.player.y - 220), "Eye boss must spawn inside the player camera view")
simulation.projectiles = {}
WorkerFactory.get("CombatService"):spawnEyeBarrage(eyeBoss, simulation.player, false)
assert(#simulation.projectiles == 18, "Eye boss first phase must fire radial bullet-hell patterns")
simulation.projectiles = {}
WorkerFactory.get("CombatService"):spawnEyeBarrage(eyeBoss, simulation.player, true)
assert(#simulation.projectiles == 33, "Eye boss second phase must add aimed shots to its larger radial barrage")
enemies:onEnemyDeath(eyeBoss)
assert(progression.data.prisms == 100, "Boss defeat must award 100 Prisms")

assert(progression:buyPermanentSkill(1, "multishot"), "Unlocked ship should purchase a permanent skill")
assert(progression.data.permanentSkills.Casual.multishot == 1, "Permanent skill level should persist per ship")
local upgradedPlayer = WorkerFactory.get("PlayerService"):createPlayer(1)
assert(upgradedPlayer.skills.multishot == 1, "Permanent skill must be applied at the start of a run")

simulation.player = upgradedPlayer
simulation.phase = "playing"
waves.wave = 4
progression.runScore = 1234
progression.runKills = 7
assert(saves:saveCurrent(2), "Active run should save into one of three slots")
local savedMessage = sent[#sent]
assert(savedMessage.t == "saveSlot" and savedMessage.slot == 2, "Save request should target the chosen slot")
assert(savedMessage.data.wave == 4 and savedMessage.data.score == 1234, "Save data should preserve wave and score")
saves.activeSlot = 2
assert(saves:saveCurrent(1), "Autosave must accept an active run slot")
assert(sent[#sent].slot == 2, "Autosave must not overwrite a different slot")
assert(saves.activeSlot == 2, "Autosave must keep the active slot")
local messageCountBeforeDeath = #sent
saves:deactivate()
assert(saves.activeSlot == 0, "A finished run must stop autosaving")
assert(#sent == messageCountBeforeDeath, "Death must not issue a save-slot deletion")
assert(sent[#sent].t == "saveSlot" and sent[#sent].slot == 2, "The last checkpoint must remain stored after death")

-- Exercise repeated death-screen transitions. A game over must award and
-- persist progression without deleting the player's last save checkpoint.
local playerService = WorkerFactory.get("PlayerService")
local deleteMessagesBeforeDeaths = 0
for _, message in ipairs(sent) do
  if message.t == "deleteSave" then deleteMessagesBeforeDeaths = deleteMessagesBeforeDeaths + 1 end
end
local runsBeforeDeaths = progression.data.totalRuns
for deathNumber = 1, 3 do
  simulation:beginRun(1)
  saves.activeSlot = deathNumber
  progression.runScore = 100 + deathNumber * 10
  progression.runKills = deathNumber
  assert(saves:saveCurrent(deathNumber), "Each test run must have a stored checkpoint")
  local doomedPlayer = simulation.player
  doomedPlayer.hp = 1
  doomedPlayer.invuln = 0
  assert(playerService:damagePlayer(doomedPlayer, 2), "Lethal damage must be accepted")
  assert(simulation.phase == "dying", "Lethal damage must enter the dying phase")
  simulation:tick(1.6)
  assert(simulation.phase == "gameover", "Death animation must reach the game-over screen")
  assert(saves.activeSlot == 0, "Game over must deactivate autosaving")
  assert(progression.data.totalRuns == runsBeforeDeaths + deathNumber, "Every death must finish exactly one run")
end
local deleteMessagesAfterDeaths = 0
for _, message in ipairs(sent) do
  if message.t == "deleteSave" then deleteMessagesAfterDeaths = deleteMessagesAfterDeaths + 1 end
end
assert(deleteMessagesAfterDeaths == deleteMessagesBeforeDeaths, "Repeated deaths must never delete saved slots")
assert(progression.data.credits >= 33, "Repeated deaths must preserve run rewards in progression")

local developer = WorkerFactory.get("DeveloperService")
developer.enabled = false
messages:dispatch({t = "cheat", credits = 5000, unlockAll = true})
assert(sent[#sent].t == "cheatResult" and sent[#sent].accepted == false, "Cheats must be rejected outside developer sessions")
developer.showcaseEnabled = true
messages:dispatch({t = "showcase", action = "hivemind"})
local showcaseBoss = nil
for _, enemy in ipairs(simulation.enemies) do if enemy.type == "hivemind" then showcaseBoss = enemy end end
assert(showcaseBoss and showcaseBoss.x == simulation.player.x, "Showcase Hivemind must use the real boss near the player camera")
assert(simulation.player.invuln >= 12, "Showcase boss recordings must keep the player alive while capturing boss behaviour")

print("Save, shop, boss and developer tests passed.")
