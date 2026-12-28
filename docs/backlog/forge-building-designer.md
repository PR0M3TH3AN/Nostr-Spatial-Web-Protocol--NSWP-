# The Forge: the building designer, from one hallway to a city

- **Asked:** 2026-12-23, by the owner, in the Forge session:
  - "So tell me about the brush and kit based building system that we're going to be working on soon. How is that going to work? And
    is it going to be as good as Google SketchUp and something like the Hammer editor, along with like detailed models that we can
    create as kit elements that we can place on structures?"
  - "Will a user be able to fine-tune textures and add little details that are important to gameplay and level design?"
  - "Could this scale all the way up to large areas of city streets and entire city areas? And then all the way down to like
    individual hallways with unique elements that are atmospheric."
- **Asked again:** 2026-12-25, by the owner, in the Forge session: "What makes hammer such a popular brush based level editor? I know we just
  started developing more robust brush based building tools. Kinda sketchup style. Can you make it as fun and flexible to develop detailed
  brush levels in forge as hammer? Where do we stand on that? And how will architectureal detail be applied?" See "As much fun as Hammer".
- **Asked again:** 2026-12-26, by the owner: "Can you start a new codex session that's targeted specifically at the building kit and the
  brush design stuff so that we can get interior level editing and kit detail things in the works for creating more detailed levels within
  our beautiful natural worlds?"
- **Who:** since 2026-12-26 a Codex session of its own, on `codex/forge-level-building`. It begins with a material on one single wall, then
  drawing on any face, then detail pieces that fasten on. Two example places grow along: a cabin by a lake and the bunker in a hill. For
  the person building it is one system, **Build**, with a large menu of pictures. Before that: the Forge session.
- **Begun, 2026-12-23, late evening,** ahead of the light kit, on the owner's word to the Forge: "Can you use a swarm to start building out
  the building and level design stuff?" Five parts are built side by side: a rough bunker with the table of limits, leaving out rooms one
  can't see, a material on one wall, pieces that attach, and a lower level with stairs. Each new saved field is only read first; its tool
  stays switched off for one release.
- **Planned before that:** after the light kit in [the order](../plans/forge-status.md).
- **Related:** the design in [districts and buildings](../plans/forge-districts-and-buildings.md) and
  [authoring](../plans/forge-authoring.md), [forge-mesh-modelling](forge-mesh-modelling.md), [forge-lights](forge-lights.md),
  [forge-more-speed-ideas](forge-more-speed-ideas.md), [forge-smaller-worlds](forge-smaller-worlds.md).

## What it is for

Making buildings for a game in VR as quickly as in SketchUp, and as usefully as in Hammer. It doesn't try to be all of SketchUp.
What neither has: building at life size with your hands, then shrinking the building to a tabletop.

| | Works today | Missing |
|---|---|---|
| **Shape** | Rooms, traced outlines, pulling walls, cut corners, bays, wings, snapping, exact sizes | Drawing on any face and pulling it; free cuts |
| **Openings** | An adjustable entrance and up to 12 windows and passages in a room, which keep their place when the style changes | Drawing one straight onto the wall; niches |
| **Floors** | One upper floor with stairs | More floors, a lower level, stairs between any two landings |
| **Style** | Four building styles, roofs, trim | Another style inside each room, repeating bays |
| **Materials** | Up to four layers with patterns, wear, bumps and shine. A wall side, floor or ceiling can have its own finish and placement | Review the cabin and bunker pictures on all three screens |
| **Details** | Marks, signs, lights, sounds, effects, and copies of Studio models set down freely | Pieces that attach to a building; more marks (rust, leaks, arrows, warning stripes) |
| **Play** | Buttons, areas, moving doors and lifts, crates, goals, conversations, simple rules | Room for a whole level of them (see the limits) |

## Three gates

They decide whether a real level can be made at all, so they come before other new tools.

### 1. The limits

First a table of what the bunker needs, what that costs in the file and on a Quest, and what makes the larger number bearable. Today's
numbers are from the code. The sizes are measured with 200 made-up pieces, compressed. **Needs** and **Quest** are filled in from a
rough bunker of plain rooms, not guessed here.

| | Today, a map up to 320 m | Today, a 640 m map | File, each | Bunker needs | Quest cost |
|---|---|---|---|---|---|
| Building pieces | 256 | 1,024, at most 256 in 128 m, and 256 if rooms are connected | 10 bytes plain, 22 with openings and roof | to find | to measure |
| Different Studio models | 8 | 8 | its own recipe, at most 12,000 characters | to find | to measure |
| Placed copies | 64 | 256, at most 64 in 128 m and 64 of one model | 10 bytes | to find | to measure |
| Triangles of all copies | 160,000 | 160,000 | none | to find | to measure |
| Lights | 24 | 64, at most 24 in 128 m; four shine at once | 10 bytes | to find | to measure |
| Marks | 48 | 48 | 14 bytes | to find | to measure |
| Signs and buttons | 16 | 16 | 16 bytes | to find | to measure |
| Signals | 16 | 16 | none | to find | processor time |
| Rules | 8 | 8 | small | to find | processor time |

The file isn't the obstacle: a thousand plain pieces take about 10 KB. The obstacle is what a Quest has to draw and work out. What makes
more bearable:

- Rooms one can't see from here are left out, through doors, windows and stairs, for both eyes.
- Buildings, models and their details get simpler versions at a distance, made by the engine.
- Many copies of one piece are drawn together.
- Signals and rules get names, and belong to a room or a building, so that a level isn't one list of numbers.

### 2. A texture on one single wall

Choose one wall, floor or ceiling. Give it a material, then move, turn and scale it, and line it up with the neighbor in one press. It
stays when the wall is pulled, cut or restyled. Trim strips along edges come with it. This comes early.

### 3. Pieces that attach

A piece made in Studio (a pipe, vent, door frame, railing, switch, cable tray) knows what it fits: a wall, a corner, an edge or an
opening. It snaps there, can repeat along a wall, and moves with the building. If its wall goes, the Forge shows what would lose its
place before anything is deleted.

## From a hallway to a city

The same building at every size, with only the needed part of it loaded:

| Distance | What is there |
|---|---|
| In the hallway | Everything: attached pieces, marks, single-wall textures, its own lights and sounds, fog |
| The next rooms | Only what can be seen through openings |
| The street | Fronts with real depth in windows and doors, no interiors |
| The next streets | Simple blocks with a picture of the front |
| The skyline | Outlines |

- **A street** should fit on one 640 m map once the gates are met.
- **A city** is many maps side by side. Today one can walk from one 640 m map into the next at a straight edge. Corners, buildings across
  an edge, and rivers and signals that go on in the next map are missing. This is the work under "Continuous world" in
  [the checklist](../todo/forge.md).
- **Most buildings are repeats.** A building is saved once and placed many times, with small differences by a rule: height, front, wear.
  That keeps the file, the memory and the work small. A chosen one can be made its own and worked out by hand.
- **Streets as strokes:** roads can be painted today. Later, plots along a road take buildings from a chosen set, and the maker
  changes what they don't like.
- **Few open interiors.** The rest have closed doors and lit windows. Nobody can fill a city by hand, and a Quest can't hold it.

How much of a city a Quest can draw is not known. It is measured first with one street of repeated buildings.

## Order

1. The rough bunker and the table of limits.
2. Rooms that can't be seen are left out. Then the limits are raised as far as the figures allow.
3. A texture on one single wall.
4. Drawing on any face, pulling and cutting it (moved up from sixth on 2026-12-25, the owner's word).
5. Pieces that attach.
6. More floors and stairs between landings.
7. A building saved once and placed many times. Then the test street.
8. Maps side by side without a visible edge, for a city.

## As much fun as Hammer

What people like about it, and what the Forge has to match:

| In Hammer | In the Forge today | Still needed |
|---|---|---|
| One simple block makes everything: draw it, cut it, copy it | Rooms, walls and floors, drawn or traced; pulled edges; cut corners | Drawing on any face and pulling it, niches, free cuts |
| Everything lands on the grid, so pieces always meet | Grid, guides, exact sizes | The same for cuts and drawn shapes |
| Each face has its own texture, lined up in a press | Build → Materials has pictures, positioning and one-press alignment in the level-building worktree | Visual and headset checks, then trim strips along edges |
| Rough shape first, detail later, without starting over | A building's style can change and its windows stay | Fastened pieces that stay too |
| Doors, lights, buttons and triggers belong to the level | Doors, lifts, buttons, areas, rules | Names in place of numbers, larger limits |

Better than Hammer: no waiting for a build before walking in, and building at life size in a headset.

**Detail goes on in four layers, each on top of the last:** the building's style (roof, trim, frames), a material on one wall, pieces from
Studio that fasten to a wall, corner, edge or opening (pipes, vents, railings), and marks (cracks, damp, rust). Pulling a wall afterwards
must move all four with it.

**Decided:** drawing on any face and cutting comes straight after the material on one wall, because that is where the fun is. The owner,
2026-12-25: "yes, move drawing on walls and cutting up".

## The first test

**A bunker with a small lab and a lower level** (the Forge session's and the orchestrator's pick; the owner has not chosen between it and
the Ferry Inn yet). The island game needs it, and it tries stairs, floors, pipes, vents, heavy doors and dark rooms.

**It works when** somebody makes the bunker in a headset, a second person walks through it at a steady 72 frames a second on a Quest 3S,
nothing pops into sight at a door or on the stairs, and it opens the same on another device.
