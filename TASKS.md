1 - Core gameplay 

The game will implement about 8 classes for the player which are essentially triangular shapes representing spaceships, the first one is the casual a blue spacehip simple in design which has a movement speed of 1, a shooting speed of 1.25, 100 health and a 1.4 seconds dash cooldown.

TODO : 

- a scene for the player spaceship to move freely in
- a system for the spaceship to aim towards the mouse cursor
- a constant shooting system toggled with f
- a starry shimmering space background with multiple layers of constellations which move independently according to the camera's position
- systems for damaging entities
- projectiles which damage the player (implementable for enemies)
- projectiles which damage enemies (implementable for later)
- a basic red spaceship enemy (triangle basic model which goes towards the player as a melee damaging enemy)
- a swarm of mini enemies which does 1 damage to the player individually (a swarm of 5 does 5 damage with some delay so the player does not die instantly)
- A yellow triangle enemy which gets resonably close to the player then aims to lunge towards him dealing 8 damage (the player has time to dodge when the attack is initiated or before when a beam displays a preview of the trajectory).
- A green polygonal shaped shooter (sends one small energy ball at a time dealing 12 damage, preffers staying out of the player's way to shoot him, often spawns in batches of two to relay shots)
- A purple tank mini boss dealing 8 melee damage and spawning a loot chest and 3 red enemies (first enemy) when destroyed.

- A wave system (5 waves to be implemented for now)
- An xp and levelling system, each enemies drop their damage stat value in xp orbs (blue orbs), those xp orbs require collecting them or the end of the level to be collected (end of any levels brings all xp orbs to the player), each levels the player can choose among 3 randomized skills, taking two of the same type of skills will upper the chances of getting the same type of skill in those 3 rolls, chests also provide those 3 skills rolls regardless of if a level is done or not, those 3 skills are represented with cards which display the name of the skill and what it does in short along with a more detailed description of the skill below the first shorter description, the skills rolling pauses the game and  lets the player choose calmly.

- Multishot skill : adds one projectile per player shooting
- Quick dash : adds 0.25x more speed to the player's dashes
- Swifty : 2x the speed of the player's movement speed
- Rocket launcher : every 2.5 seconds homing missiles pop out of the player's ship and go to explode on the closest enemy, decrements the cooldown by 0.5 and adds 2 more missiles per launch
- Blades : adds two blades per upgrade which rotate around the player at  a slow speed at first which gets faster with more upgrades, damages the enemies colliding with the blades.
- Fast shooting : adds 0.2x the current shooting speed.
- Dash shredder : adds 25 damage per upgrade, damages enemies and negates damage on the player when dashing and colliding with enemies.
- Ricochet : adds 1 bounce to all player projectiles, projectiles destroys after all bounces are done without touching an enemy, also works with dash shredder where the dash can traverse enemies while still doing a damage and negating player health loss.
