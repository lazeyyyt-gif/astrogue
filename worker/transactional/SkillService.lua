local GameBalance = require("GameBalance")

local SkillService = {
  name = "SkillService",
  initialized = false,
  skills = {},
  currentCards = {},
  rollQueue = 0,
  source = "level",
}

function SkillService:initialize()
  if self.initialized then return end
  self.skills = {
    multishot = {name = "Multishot", short = "Adds one projectile per shot.", long = "Adds another projectile to every cannon volley.", max = 6},
    quickDash = {name = "Quick Dash", short = "Increases dash speed by 25%.", long = "Each stack increases dash speed by 25%.", max = 4},
    swifty = {name = "Swifty", short = "Doubles movement speed per stack.", long = "Doubles the ship's movement speed for each stack.", max = 2},
    rocket = {name = "Rocket Launcher", short = "Launches homing missiles.", long = "Missile cooldown falls and each launch gains two missiles per stack.", max = 5},
    blades = {name = "Blades", short = "Adds two orbiting energy blades.", long = "Orbiting blades damage enemies and become faster with each stack.", max = 5},
    fastShooting = {name = "Fast Shooting", short = "Increases cannon rate by 20%.", long = "Multiplies the current firing rate by 1.2 per stack.", max = 5},
    dashShredder = {name = "Dash Shredder", short = "Dashes damage enemies and prevent collision damage.", long = "Deals 25 damage per stack when dashing through enemies.", max = 5},
    ricochet = {name = "Ricochet", short = "Adds one projectile bounce.", long = "Player projectiles gain another arena-wall bounce.", max = 4},
    repair = {name = "Repair", short = "Restores 40 hull health.", long = "Nanites restore up to 40 points of hull integrity.", max = 99},
    vampire = {name = "Vampire", short = "Restore 0.25 HP for every kill per stack.", long = "Each stack restores another 0.25 hull health whenever an enemy is destroyed.", max = 10},
    regeneration = {name = "Regeneration", short = "Regenerate 0.4 HP per second per stack.", long = "Nanites continuously restore 0.4 hull health per second for every stack.", max = 10},
    shield = {name = "Shield Matrix", short = "Adds 20 points of rechargeable shielding.", long = "Absorbs incoming damage before hull integrity is affected. Tank starts with one matrix.", max = 5},
    wideSweep = {name = "Wide Sweep", short = "Widens the Rapier arc by 60 degrees.", long = "Expands the melee sweep up to a full 360-degree circle.", max = 4, class = "Rapier"},
    longReach = {name = "Long Reach", short = "Increases Rapier blade range by 25%.", long = "Extends the Rapier's melee reach by 25% per stack.", max = 4, class = "Rapier"},
    prismCore = {name = "Spectrum Ultimate", short = "Unlocks the E-key spectrum beam.", long = "Unlocks the Prism ultimate: a rainbow focus sequence that fuses into a high-damage thermal beam aimed at the cursor.", max = 1, class = "Prism"},
    prismFocus = {name = "Spectrum Focus", short = "Increases Prism beam damage and width.", long = "Focuses the spectrum beam into a wider, more destructive channel.", max = 5, class = "Prism"},
    prismHeat = {name = "Thermal Overload", short = "Extends Prism beam duration.", long = "Stores more thermal energy, extending the ultimate and its damage window.", max = 4, class = "Prism"},
  }
  local MessageService = self.factory.get("MessageService")
  MessageService:on("pick", function(msg)
    self:pickCard(msg.index)
  end)
end

function SkillService:reset()
  self.currentCards = {}
  self.rollQueue = 0
  self.source = "level"
end

function SkillService:weightOf(skillId, player)
  return 1 + (player.skills[skillId] or 0) * 0.5
end

function SkillService:roll3(player)
  if player.classDef.name == "Prism" and player.skills.prismCore == 0 then
    local def = self.skills.prismCore
    return {{id = "prismCore", name = def.name, short = def.short, long = def.long, stacks = 0, isRepair = false}}
  end
  local pool = {}
  for id, def in pairs(self.skills) do
    local taken = player.skills[id] or 0
    local classAllowed = not def.class or def.class == player.classDef.name
    if classAllowed and taken < def.max then
      pool[#pool + 1] = id
    end
  end
  local picks = {}
  while #picks < 3 and #pool > 0 do
    local totalWeight = 0
    for i = 1, #pool do totalWeight = totalWeight + self:weightOf(pool[i], player) end
    local roll = math.random() * totalWeight
    local chosen = pool[#pool]
    local accumulated = 0
    for i = 1, #pool do
      accumulated = accumulated + self:weightOf(pool[i], player)
      if roll <= accumulated then chosen = pool[i] break end
    end
    picks[#picks + 1] = chosen
    for i = #pool, 1, -1 do
      if pool[i] == chosen then table.remove(pool, i) break end
    end
  end
  local cards = {}
  for i = 1, #picks do
    local def = self.skills[picks[i]]
    cards[#cards + 1] = {
      id = picks[i],
      name = def.name,
      short = def.short,
      long = def.long,
      stacks = player.skills[picks[i]] or 0,
      isRepair = picks[i] == "repair",
    }
  end
  return cards
end

function SkillService:queueRoll()
  self.rollQueue = self.rollQueue + 1
end

function SkillService:presentIfReady(player)
  if self.rollQueue <= 0 then return false end
  self.rollQueue = self.rollQueue - 1
  self.currentCards = self:roll3(player)
  if #self.currentCards == 0 then
    self.rollQueue = 0
    return false
  end
  return true
end

function SkillService:pickCard(index)
  local SimulationService = self.factory.get("SimulationService")
  local MessageService = self.factory.get("MessageService")
  if SimulationService.phase ~= "cards" then
    MessageService:send({t = "pickResult", accepted = false, reason = "No skill selection is active."})
    return
  end
  local selectedIndex = tonumber(index)
  if not selectedIndex or selectedIndex % 1 ~= 0 or selectedIndex < 1 or selectedIndex > #self.currentCards then
    MessageService:send({t = "pickResult", accepted = false, reason = "Choose one of the visible upgrades."})
    return
  end
  local card = self.currentCards[selectedIndex]
  local player = SimulationService.player
  if not card or not player then
    MessageService:send({t = "pickResult", accepted = false, reason = "That skill is no longer available."})
    return
  end
  if card.id == "repair" then
    player.hp = math.min(player.maxHp, player.hp + 40)
  elseif card.id == "shield" then
    player.skills.shield = player.skills.shield + 1
    player.shieldValue = player.shieldValue + 20
  else
    player.skills[card.id] = (player.skills[card.id] or 0) + 1
  end
  self.currentCards = {}
  MessageService:send({t = "pickResult", accepted = true, skill = card.id})
  if self.rollQueue > 0 then
    self.rollQueue = self.rollQueue - 1
    self.currentCards = self:roll3(player)
    if #self.currentCards > 0 then return end
    self.rollQueue = 0
  end
  SimulationService:setPhase("playing")
end

return SkillService