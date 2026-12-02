# Many levels in one world

- **Asked:** 2026-12-01, by the owner, to the orchestrator: "can a single
  world have multiple levels? Like Im thinking of CombatRig for
  instance." And: "ok lets document each gap in the back log".
- **Who:** a short design first (the orchestrator and the NSWP builder);
  then the kit and the template; BitPortal for what a door shows.
- **State:** asked.

## What is true today

A world is one address and one short name. The template picks one scene
when it is built (`src/scene.ts`). Nothing stops a world's own code
unloading one level and building the next while the visitor stays, and
its saves can remember which level they were on. So a world can have
levels now, all by hand.

The other way, one world per level with doors between, gives each level
its own room and door for nothing, but every change is a page load, and
ammunition and health do not carry through a door yet
(`state-carried-through-doors`).

("Levels" in `docs/plans/twelve-games.md` means floors of one map, which
is a different thing.)

## The three gaps

1. **No level call.** Nothing in the kit names a level, loads and unloads
   one, says where a visitor arrives on it, or tells the menu and a save
   which one this is. Spawn points exist; they are per world.
2. **One room per world.** Visitors on different levels are in the same
   room and would see each other's bodies. Rooms have names, so a room
   per level can be built; it is not.
3. **A door leads to a world, not a level.** A door, a saved place and an
   invitation cannot say "arrive on level 3", and a door's details cannot
   list a world's levels.

## Done looks like

- A world declares its levels as data and moves a visitor between them
  with one call; the kit fades, loads, places them and joins the level's
  room.
- A door, a saved place and an invitation can name a level, and a world
  may refuse (a level not reached yet).
- The same in a headset, on a phone and at a desk, and in a Godot world.

## To settle in the design

- Whether a level's room is its own room or a part of the world's, and
  what People shows.
- What is kept between levels (what is held, rounds, health) and who
  keeps it.
- Whether CombatRig's missions fit: not looked at. The recommendation
  from the kit's side is levels inside one world.

## It must not

Take a tag, a room word or a link's part without the orchestrator giving
it, or put which level a visitor is on anywhere they did not choose to
say it.
