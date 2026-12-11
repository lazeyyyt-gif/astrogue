package.path = package.path .. ";./worker/?.lua;./worker/classes/?.lua;./worker/transactional/?.lua"

local PlayerClasses = require("PlayerClasses")
assert(#PlayerClasses.list == 5)
assert(PlayerClasses.getById(2).health == 70)
assert(PlayerClasses.getById(1).dashCooldown == 0.9)
assert(PlayerClasses.getById(1).dashDuration > 0.18)
assert(PlayerClasses.getById(5).damage == 13)
assert(PlayerClasses.getById(3).health == 150)
assert(PlayerClasses.getById(4).name == "Rapier")
assert(PlayerClasses.getById(5).health == 40)
assert(PlayerClasses.getById(1).dashCooldown == 0.9)
assert(PlayerClasses.getById(1).dashDuration > 0.26)
assert(PlayerClasses.getById(2).damage > PlayerClasses.getById(1).damage)
assert(PlayerClasses.getById(3).dashCooldown == 3.0)
assert(PlayerClasses.getById(4).shootRate == 0)
assert(PlayerClasses.getById(5).dashCooldown == 0.4)

local WorkerFactory = require("WorkerFactory")
local services = {
  (require("MessageService")),
  (require("InputService")),
  (require("SceneService")),
  (require("SkillService")),
  (require("PlayerService")),
  (require("EnemyService")),
  (require("CombatService")),
  (require("LevelingService")),
  (require("WaveService")),
  (require("SimulationService")),
  (require("ProgressionService")),
}
for i = 1, #services do WorkerFactory.register(services[i]) end

local MessageService = WorkerFactory.get("MessageService")
local InputService = WorkerFactory.get("InputService")
local SkillService = WorkerFactory.get("SkillService")
local PlayerService = WorkerFactory.get("PlayerService")
local EnemyService = WorkerFactory.get("EnemyService")
local CombatService = WorkerFactory.get("CombatService")
local LevelingService = WorkerFactory.get("LevelingService")
local SimulationService = WorkerFactory.get("SimulationService")

local tank = PlayerService:createPlayer(3)
assert(tank.skills.shield == 1)
local tankHp = tank.hp
assert(PlayerService:damagePlayer(tank, 10))
assert(tank.hp == tankHp)
assert(tank.shieldValue == 10)

local rapier = PlayerService:createPlayer(4)
assert(math.abs(rapier:meleeArc() - math.rad(120)) < 0.001)
rapier.skills.wideSweep = 4
assert(math.abs(rapier:meleeArc() - math.pi * 2) < 0.001)
rapier.x = 1000
rapier.y = 1000
rapier.angle = 0
SimulationService.player = rapier
SimulationService.enemies = {}
local target = EnemyService:spawn("red", 1040, 1000)
local targetHp = target.hp
rapier.meleeAngle = 0
CombatService:performMelee(rapier)
assert(target.hp < targetHp)

local prism = PlayerService:createPlayer(5)
SimulationService.player = prism
SimulationService.phase = "playing"
InputService.mouseX = 1400
InputService.mouseY = 1000
PlayerService:startPrismUltimate(prism, InputService, SimulationService)
assert(prism.prismBeam == nil, "Prism ultimate must remain locked before its first upgrade")
SimulationService.phase = "cards"
SkillService.currentCards = SkillService:roll3(prism)
assert(#SkillService.currentCards == 1)
assert(SkillService.currentCards[1].id == "prismCore")
SkillService:pickCard(1)
assert(prism.skills.prismCore == 1)
InputService.mouseX = 1400
InputService.mouseY = 1000
PlayerService:startPrismUltimate(prism, InputService, SimulationService)
assert(prism.prismBeam and prism.prismBeam.phase == "focus")
SimulationService.projectiles = {}
CombatService:firePlayerShot(prism)
assert(SimulationService.projectiles[1].damage == 13)
local twoHitTarget = EnemyService:spawn("red", 1100, 1000)
CombatService:damageEnemy(twoHitTarget, SimulationService.projectiles[1].damage)
assert(twoHitTarget.hp == 12)
CombatService:damageEnemy(twoHitTarget, SimulationService.projectiles[1].damage)
assert(twoHitTarget.dead, "Prism must defeat a default red enemy in two hits")
prism.x = 1000
prism.y = 1000
SimulationService.player = prism
SimulationService.enemies = {}
local prismTarget = EnemyService:spawn("red", 1150, 1000)
prism.prismBeam = {
  x = 1500,
  y = 1000,
  angle = 0,
  phase = "fire",
  timer = 1,
  elapsed = 0,
  duration = 1,
  hitIds = {},
}
local prismTargetHp = prismTarget.hp
CombatService:updatePrismBeam(prism, 0.2)
assert(prismTarget.hp < prismTargetHp)
assert(prismTarget.meltTimer > 0)
EnemyService:updateEnemy(prismTarget, 0.1, prism)
local heatedIntensity = prismTarget.meltIntensity
local heatedColor = prismTarget.color
assert(heatedIntensity > 0 and heatedColor ~= prismTarget.baseColor)
prismTarget.meltTimer = 0.1
EnemyService:updateEnemy(prismTarget, 0.05, prism)
assert(prismTarget.meltIntensity < heatedIntensity)
assert(prismTarget.color ~= heatedColor)

local orbEnemy = {x = 10, y = 10}
SimulationService.orbs = {}
LevelingService:dropOrbs(orbEnemy)
local xpTotal = 0
for i = 1, #SimulationService.orbs do xpTotal = xpTotal + SimulationService.orbs[i].value end
assert(xpTotal == 3)
local levelingPlayer = PlayerService:createPlayer(1)
LevelingService:collectOrb(levelingPlayer, 35)
assert(levelingPlayer.level == 2)
assert(levelingPlayer.xpNext == 55)
SkillService.rollQueue = 0

local casual = PlayerService:createPlayer(1)
SimulationService.player = casual
SimulationService.phase = "cards"
SkillService.currentCards = SkillService:roll3(casual)
assert(#SkillService.currentCards > 0)
local chosen = SkillService.currentCards[1]
local previous = casual.skills[chosen.id] or 0
SkillService:pickCard(1)
assert(SimulationService.phase == "playing")
if chosen.id == "repair" then
  assert(casual.hp >= 100)
else
  assert(casual.skills[chosen.id] == previous + 1)
end

local queuedPlayer = PlayerService:createPlayer(1)
SimulationService.player = queuedPlayer
SimulationService.phase = "playing"
SkillService:reset()
SkillService:queueRoll()
SkillService:queueRoll()
assert(SkillService:presentIfReady(queuedPlayer))
SimulationService.phase = "cards"
SkillService:pickCard(1)
assert(SimulationService.phase == "cards", "A queued second selection must keep the chooser open")
assert(#SkillService.currentCards > 0, "A queued selection must present fresh cards")
SkillService:pickCard(1)
assert(SimulationService.phase == "playing", "The final queued selection must resume the run")

print("Worker gameplay tests passed.")
