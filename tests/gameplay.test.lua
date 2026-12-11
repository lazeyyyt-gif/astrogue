package.path = package.path .. ";./worker/?.lua;./worker/classes/?.lua;./worker/transactional/?.lua"

local WorkerFactory = require("WorkerFactory")
local MessageService = require("MessageService")
local SkillService = require("SkillService")
local SimulationService = require("SimulationService")
local LevelingService = require("LevelingService")
local Player = require("Player")
local PlayerClasses = require("PlayerClasses")
local EnemyService = require("EnemyService")
local CombatService = require("CombatService")
local PlayerService = require("PlayerService")
local InputService = require("InputService")
local SceneService = require("SceneService")
local ProgressionService = require("ProgressionService")

WorkerFactory.register(MessageService)
WorkerFactory.register(SkillService)
WorkerFactory.register(SimulationService)
WorkerFactory.register(LevelingService)
WorkerFactory.register(EnemyService)
WorkerFactory.register(CombatService)
WorkerFactory.register(PlayerService)
WorkerFactory.register(InputService)
WorkerFactory.register(SceneService)
WorkerFactory.register(ProgressionService)

local sent = {}
local messages = WorkerFactory.get("MessageService")
messages.send = function(_, payload)
  sent[#sent + 1] = payload
end

local skills = WorkerFactory.get("SkillService")
local simulation = WorkerFactory.get("SimulationService")
local leveling = WorkerFactory.get("LevelingService")
local enemies = WorkerFactory.get("EnemyService")
local combat = WorkerFactory.get("CombatService")
local inputService = WorkerFactory.get("InputService")

local casual = Player.new(1, PlayerClasses.getById(1))
assert(casual.maxHp == 100, "Casual should start with 100 HP")
assert(casual.classDef.dashCooldown == 0.9, "Casual dash cooldown should be reduced by 0.5s")

local tank = Player.new(2, PlayerClasses.getById(3))
assert(tank.maxHp == 150, "Tank should start with 150 HP")
assert(tank.skills.shield == 1 and tank.shieldValue == 20, "Tank should start with one shield upgrade")

local assassin = Player.new(3, PlayerClasses.getById(2))
assert(assassin.maxHp == 70 and assassin.classDef.damage > casual.classDef.damage, "Assassin should be fast and hit harder")
assert(assassin.classDef.dashSpeed > casual.classDef.dashSpeed, "Assassin dash should be faster")

local rapier = Player.new(4, PlayerClasses.getById(4))
assert(rapier:meleeRange() == 64, "Rapier should have an increased default melee reach")
rapier.skills.wideSweep = 4
rapier.skills.longReach = 4
assert(math.abs(rapier:meleeArc() - math.pi * 2) < 0.0001, "Rapier sweep should reach 360 degrees")
assert(rapier:meleeRange() == 128, "Long Reach should extend the new default range")

local prism = Player.new(5, PlayerClasses.getById(5))
assert(prism.maxHp == 40, "Prism should start with 40 HP")
assert(prism.classDef.damage == 13, "Prism should defeat a 25 HP red enemy in two hits")
local red = enemies.defs.red
assert(math.ceil(red.health / prism.classDef.damage) == 2, "Prism should need two hits for a default red enemy")
local prismCards = skills:roll3(prism)
assert(#prismCards == 1 and prismCards[1].id == "prismCore", "Prism should be offered its ultimate unlock first")

simulation.player = casual
simulation.phase = "cards"
skills.currentCards = {{id = "multishot", name = "Multishot"}}
skills:pickCard(1)
assert(casual.skills.multishot == 1, "Click selection should apply the selected skill")
assert(simulation.phase == "playing", "Selecting the last card should resume the game")
assert(sent[#sent - 1].t == "pickResult" and sent[#sent - 1].accepted == true, "Selection should acknowledge success")

simulation.phase = "cards"
skills.currentCards = {{id = "fastShooting", name = "Fast Shooting"}}
skills:pickCard(9)
assert(casual.skills.fastShooting == 0, "Invalid card indices must not apply an upgrade")
assert(sent[#sent].t == "pickResult" and sent[#sent].accepted == false, "Invalid selection should be rejected")

local levelingPlayer = Player.new(6, PlayerClasses.getById(1))
leveling:collectOrb(levelingPlayer, 35)
assert(levelingPlayer.level == 2 and levelingPlayer.xpNext == 55, "First level threshold should increase to 55 XP")
leveling:collectOrb(levelingPlayer, 55)
assert(levelingPlayer.level == 3 and levelingPlayer.xpNext == 75, "Second level threshold should increase to 75 XP")

simulation.orbs = {}
leveling:dropOrbs({x = 100, y = 100})
assert(#simulation.orbs == 1 and simulation.orbs[1].value == 3, "Each kill should drop exactly three XP")


local hivemind = enemies:spawn("hivemind", 1800, 1200)
assert(hivemind.maxHp == 1500, "Hivemind should have 1500 health")
hivemind.hp = 700
enemies:updateEnemy(hivemind, 0.1, casual)
assert(hivemind.phase == 2, "Hivemind should enter phase two below half health")
assert(enemies.defs.hiveExploder and enemies.defs.hiveRanged and enemies.defs.hiveFighter, "Hivemind should have three distinct minion definitions")
local minionCount = 0
for i = 1, #simulation.enemies do
  if simulation.enemies[i].type:find("hive") and simulation.enemies[i].type ~= "hivemind" then minionCount = minionCount + 1 end
end
assert(minionCount == 3, "Entering phase two should immediately summon three minions")
simulation.projectiles = {}
enemies:updateEnemy(hivemind, 0.2, casual)
enemies:updateEnemy(hivemind, 0.2, casual)
assert(#simulation.projectiles == 12, "Hivemind phase two should launch a twelve-egg barrage")

local eggPlayer = Player.new(7, PlayerClasses.getById(1))
eggPlayer.x = 100
eggPlayer.y = 100
simulation.player = eggPlayer
simulation.acidPuddles = {}
local Projectile = require("Projectile")
local egg = Projectile.new(8, "enemy", "egg", 100, 100, 0, 0, 9, 12)
egg.egg = true
combat:impactEgg(egg, eggPlayer)
assert(eggPlayer.defenseDebuffTimer == 20 and eggPlayer.defenseMultiplier == 1.5, "A full egg should apply a 20-second defense debuff")
assert(#simulation.acidPuddles == 1 and simulation.acidPuddles[1].radius == 92 and simulation.acidPuddles[1].delay == 20, "A full egg should leave a delayed acid pond")
simulation.acidPuddles[1].delay = 0
eggPlayer.invuln = 0
local hpBeforeAcid = eggPlayer.hp
combat:updatePuddles(eggPlayer, 0.016)
assert(eggPlayer.hp < hpBeforeAcid, "An active acid pond should progressively damage the player")
local miniEgg = Projectile.new(9, "enemy", "miniEgg", 100, 100, 0, 0, 5, 7)
miniEgg.egg = true
miniEgg.miniEgg = true
eggPlayer.defenseDebuffTimer = 0
eggPlayer.defenseMultiplier = 1
combat:impactEgg(miniEgg, eggPlayer)
assert(eggPlayer.defenseDebuffTimer == 8 and eggPlayer.defenseMultiplier == 1.2, "Mini eggs should apply a shorter and weaker defense debuff")

local progression = require("ProgressionService")
assert(progression.costs.Assassin == 200 and progression.costs.Tank == 500, "Ship unlock costs should match the hangar")
assert(progression.costs.Rapier == 800 and progression.costs.Prism == 1200, "Late ship unlock costs should match the hangar")


local progression = WorkerFactory.get("ProgressionService")
progression.data = {
  credits = 200,
  unlocked = {Casual = true, Assassin = false, Tank = false, Rapier = false, Prism = false},
  totalRuns = 0,
  totalKills = 0,
  bestScore = 0,
}
progression.save = function() return true end
assert(progression:purchase(2), "Assassin should unlock for 200 credits")
assert(progression.data.credits == 0 and progression:isUnlocked("Assassin"), "Unlock should debit credits and persist the frame")
progression:startRun()
progression:addScore(1234, true)
progression:finishRun(false)
assert(progression.data.credits == 123 and progression.data.totalRuns == 1, "Run score should convert to credits at 10 score per credit")
assert(progression.data.totalKills == 1, "Progression should track lifetime kills")

local smoothPlayer = Player.new(10, PlayerClasses.getById(1))
smoothPlayer.x = 1000
smoothPlayer.y = 1000
simulation.player = smoothPlayer
inputService.keys.right = true
WorkerFactory.get("PlayerService"):updatePlayer(smoothPlayer, 0.016)
assert(smoothPlayer.vx > 0 and smoothPlayer.vx < smoothPlayer:movementSpeed(), "Player movement should accelerate smoothly")
inputService.keys.right = false

local smoothEnemy = enemies:spawn("red", 1100, 1000)
enemies:updateEnemy(smoothEnemy, 0.016, smoothPlayer)
assert(smoothEnemy.vx < 0 and math.abs(smoothEnemy.vx) < smoothEnemy.speed, "Enemy movement should accelerate smoothly")

print("Gameplay tests passed.")
