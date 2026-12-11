V0.1.3

Completed implementation checklist:

TODO fixes:
- [x] Fix skill chooser clicks so selecting an upgrade is acknowledged, refreshes queued choices and resumes gameplay after the final selection.

TODO balance:
- [x] Reduce the Casual dash cooldown by 0.5 seconds from the original 1.4-second baseline.
- [x] Extend the Casual dash duration so the player travels farther during a dodge.
- [x] Award exactly 3 XP per enemy kill.
- [x] Increase XP requirements progressively by 20 points per level, starting at 35 XP.

TODO visuals and classes:
- [x] Replace the skill chooser's AI-style title with the simpler "Choose skills" heading.
- [x] Remove the previous placeholder ship roster and keep only the five intended ships: Casual, Assassin, Tank, Rapier and Prism.
- [x] Add Assassin: 70 HP, increased damage, movement speed, dash speed and a shorter dash cooldown.
- [x] Add Tank: 150 HP, reduced movement/fire speed, a starting level-1 shield and a 3-second dash cooldown.
- [x] Add Rapier: 80 HP, average movement, melee-only 120-degree sweep, 30-unit base reach and weaker dash performance than Assassin.
- [x] Add Prism: purple diamond/prism ship, 40 HP, very high movement and dash speed, 0.4-second dash cooldown and 13 damage per standard shot.
- [x] Make Prism's first upgrade the Spectrum Ultimate unlock, activated with E.
- [x] Add the Prism's multicolour focus sequence, fused cursor-aimed beam, heat-ramping damage and rainbow thermal effects.
- [x] Make surviving enemies brighten while heated and fade back to their original colours as the melt effect cools.
- [x] Add Rapier reach upgrades and four Wide Sweep stacks, reaching a full 360-degree arc.
- [x] Add editable keybinds with AZERTY and QWERTY presets.

Verification:
- [x] JavaScript syntax checks.
- [x] Lua syntax checks.
- [x] HTTP/WebSocket integration tests.
- [x] Worker tests for ship stats, Tank shield, Rapier melee, Prism unlock/damage/melting, XP drops and queued skill selections.
