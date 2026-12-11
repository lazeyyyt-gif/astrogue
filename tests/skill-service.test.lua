package.path = package.path .. ";./worker/?.lua;./worker/classes/?.lua;./worker/transactional/?.lua"

local WorkerFactory = require("WorkerFactory")
local MessageService = require("MessageService")
local SkillService = require("SkillService")
local SimulationService = require("SimulationService")
local Player = require("Player")
local PlayerClasses = require("PlayerClasses")

WorkerFactory.register(MessageService)
WorkerFactory.register(SkillService)
WorkerFactory.register(SimulationService)

local messages = WorkerFactory.get("MessageService")
local skills = WorkerFactory.get("SkillService")
local simulation = WorkerFactory.get("SimulationService")

local casual = Player.new(1, PlayerClasses.getById(1))
simulation.player = casual
simulation.phase = "cards"
skills.currentCards = {{id = "multishot", name = "Multishot", short = "Adds a shot", long = "Adds a projectile", stacks = 0}}
messages:dispatch({t = "pick", index = 1})
assert(casual.skills.multishot == 1, "A selected skill must be applied to the player")
assert(simulation.phase == "playing", "A valid skill selection must resume the simulation")

local prism = Player.new(2, PlayerClasses.getById(5))
local firstCards = skills:roll3(prism)
assert(#firstCards == 1 and firstCards[1].id == "prismCore", "Prism's first skill must unlock its ultimate")
simulation.player = prism
simulation.phase = "cards"
skills.currentCards = firstCards
messages:dispatch({t = "pick", index = 1})
assert(prism.skills.prismCore == 1, "Prism ultimate unlock must be recorded")
assert(simulation.phase == "playing", "Prism selection must resume the simulation")

local laterCards = skills:roll3(prism)
for i = 1, #laterCards do
  assert(laterCards[i].id ~= "prismCore", "Prism ultimate must not be offered twice")
end

io.write("Skill service tests passed.\n")
