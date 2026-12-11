local PlayerClasses = {}

PlayerClasses.list = {
  {
    id = 1,
    name = "Casual",
    color = "#4d9fff",
    shape = "triangle",
    speed = 1.0,
    shootRate = 1.25,
    health = 100,
    dashCooldown = 0.9,
    dashDuration = 0.48,
    dashSpeed = 700,
    damage = 10,
    description = "A dependable blue frame with balanced systems.",
  },
  {
    id = 2,
    name = "Assassin",
    color = "#d46bff",
    shape = "triangle",
    speed = 1.45,
    shootRate = 1.35,
    health = 70,
    dashCooldown = 0.55,
    dashDuration = 0.42,
    dashSpeed = 1050,
    damage = 16,
    description = "A fast striker with high damage and an evasive dash.",
  },
  {
    id = 3,
    name = "Tank",
    color = "#64d99b",
    shape = "heavy",
    speed = 0.72,
    shootRate = 0.78,
    health = 150,
    dashCooldown = 3.0,
    dashDuration = 0.32,
    dashSpeed = 480,
    damage = 10,
    description = "A slow fortress with a shield system installed.",
  },
  {
    id = 4,
    name = "Rapier",
    color = "#ffca70",
    shape = "rapier",
    speed = 1.0,
    shootRate = 0,
    health = 80,
    dashCooldown = 0.85,
    dashDuration = 0.3,
    dashSpeed = 820,
    damage = 18,
    description = "A close-range duelist with a sweeping energy blade.",
  },
  {
    id = 5,
    name = "Prism",
    color = "#c18aff",
    shape = "prism",
    speed = 1.8,
    shootRate = 1.55,
    health = 40,
    dashCooldown = 0.4,
    dashDuration = 0.42,
    dashSpeed = 1450,
    damage = 13,
    description = "A fragile prism vessel with a devastating spectrum beam.",
  },
}

function PlayerClasses.getById(id)
  for i = 1, #PlayerClasses.list do
    if PlayerClasses.list[i].id == id then
      return PlayerClasses.list[i]
    end
  end
  return PlayerClasses.list[1]
end

return PlayerClasses