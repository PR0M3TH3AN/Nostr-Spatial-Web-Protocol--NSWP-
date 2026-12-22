# The Forge's first full game: an island of dinosaurs and a military cover-up

- **Asked:** 2026-12-22, by the owner, in the Forge session: "So in my mind the thing i want to be able to craft with
  forge is a single player VR experience using all our systems in one great example game. i want one of our first worlds
  that forge is used to create is a farcry/crysis style island world with dinosaur and military cover-ups like HL's
  blackmesa or JP's ingen from movies. I think this could be a great test for using our NPC and director system to make
  everything work together. We also need to think about vehicles, jeeps, helicopters, boats and land/water air boats, gun
  mounts, grungy military bunkers and labs. large fences and electrical equipment with overgrown jungles and deserted
  horror spaces. Open beaches and fields. All spread out over many levels (worlds) with non-bitportal doors as loading
  checkpoints between them. New dinos and animations and NPC skills for each. Weather system that impact the player and
  the world."
- **Who:** the Forge session. Creatures, held items and loading between levels touch the kit: the NSWP builder.
- **State (2026-12-22):** the goal the engine work aims at, not started. The owner, the same day: "Im not sure we should
  start yet. We need to get all the systems in place [...] This is what i want you to keep in mind." The systems come
  first, with [plants, scatter and models](forge-vegetation-and-models.md) among them. Everything under "Proposed"
  waits for the owner's word.
- **Related:** [levels and doors](forge-doors-and-level-transitions.md), [forge-engine-areas](forge-engine-areas.md),
  [forge-lights](forge-lights.md), [forge-water](forge-water.md), [characters](forge-character-studio.md),
  [game-worlds-kit-gaps](game-worlds-kit-gaps.md).

## Wanted

- A single-player VR game, made in the Forge, that uses all of its systems together.
- An island: open beaches and fields, overgrown jungle, military bunkers and labs, large fences and electrical
  equipment, deserted places that frighten.
- A story of a military cover-up.
- Dinosaurs, each kind with its own animations and skills.
- Vehicles: jeeps, helicopters, boats, air boats for land and water, and mounted guns.
- Many levels, joined by plain doors that load the next level and are checkpoints. No hyperspace.
- Weather that affects the player and the world.

## What exists, and what doesn't

| Needed | Today |
|---|---|
| Island, jungle, beaches | Terrain up to 640 m, sea, forests of four plant kinds |
| Bunkers, labs, fences | Rooms, walls, cables, gates, switches. No kit for bunkers or fences |
| Story and events | Signals, rules, a director, goals, one voiced character with branching talk |
| Dinosaurs | None. No path-finding, senses or behaviour for many characters |
| Vehicles | None |
| Guns, health, inventory | Not as something a Forge builder can use. An oxygen tank and filters in one sample |
| Joined levels | Doors to other levels. The plain door that loads without hyperspace is planned |
| Checkpoint saves | One sample saves its own progress |
| Weather | Rain, snow, fog, ash and dust round the visitor, and wind. It doesn't change the player or the world |

## Proposed: one small piece first

Ten minutes that hold the whole idea: a beach, a jungle path, a broken fence, a small bunker with a generator to start,
a storm, and one kind of dinosaur that hunts by sight and sound. It ends at a plain door that saves and loads the next
level. No vehicles and no mounted guns yet.

It holds 72 frames a second on a Quest 3S before a second level is begun.

## Proposed: how it grows

1. The small piece above.
2. A second kind of dinosaur, a first gun, health and what you carry.
3. The jeep, on one road through the fields. Then a mounted gun on it.
4. The lab, with the lights, shadows and fog of [the lights](forge-lights.md).
5. The boat and the air boat, once floating follows the waves ([the water](forge-water.md)).
6. The helicopter, last: it sees the whole island at once and is the hardest on people who get motion sick.

## It must not

- Take names, places, creatures' designs, logos or sounds from the games and films that inspired it.
- Use a tool that only we have. What the game needs, any Forge builder can use.
- Force movement that makes people sick. Each vehicle has a calm way to ride.
