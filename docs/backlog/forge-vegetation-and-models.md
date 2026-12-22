# The Forge: far more plants, scatter, decor and models

- **Asked:** 2026-12-22, by the owner, about [the island game](forge-island-game.md): "Im not sure we should start yet. We
  need to get all the systems in place and we need a ton more vegetation features for users or agents to craft high
  quality levels with great bitbrowser and quest performance, mesh designs for various scatter and decor and all the
  models for dinos, military, and all that. there is a ton left to do. This is what i want you to keep in mind. Lets
  start churning through our engines systems backlogs and get as much done as we can. Using a target framerate on this
  laptop as a stand in for the quest."
- **Who:** the Forge session.
- **State (2026-12-22):** asked. The steps below are the Forge session's plan. Nothing is built.
- **Related:** [the painter and recipes](forge-engine-areas.md#the-plant-painter-cryengine-like),
  [mesh modelling](forge-mesh-modelling.md), [the laptop target](forge-quest-target-and-adaptive-lod.md),
  [the water](forge-water.md).

## Wanted

- Many more plants, and better tools to place them, for people and for agents.
- Meshes for scatter (rocks, logs, debris) and decor.
- Models: dinosaurs, military buildings and equipment, vehicles.
- All of it smooth in BitBrowser and on a Quest.

## What exists

- Four plants: oak (four styles), pine, fern and grass. Shared shape controls, up to eight unique plants in a world.
- A forest stroke holds a share for each of the four. Up to 3,072 trees and 16,384 low plants in one region.
- Three levels of detail, a simple crown for far trees, and wind.
- The four plants are named one by one through the code, so a fifth touches many files.
- Studio makes models of up to 64 parts. A world holds up to 64 placed ones, more on the 640 m map.

## Steps

1. **One table of plants.** Each kind says what it is (tree or low plant), its spacing, height, trunk and shape.
   Everything else reads the table. Worlds saved before look exactly the same.
2. **Jungle and shore plants:** palm, broadleaf jungle tree, tree fern, banana, bush, reeds and bamboo. Each has three
   levels of detail, wind and the shared shape controls.
3. **The painter:** plants appear under the brush as it moves, with flow, a soft edge, limits for slope and height, and
   a palette of any kinds. See [the design](forge-engine-areas.md#the-plant-painter-cryengine-like).
4. **Recipes:** named mixes to keep, edit and share. Starters: jungle, beach, field, overgrown ruin.
5. **Scatter that isn't a plant:** rocks, boulders, fallen logs, driftwood and debris, painted with the same brush.
6. **Growing on things:** vines and moss on walls, fences and roofs, for overgrown places.
7. **Decor kits:** fences, barrels, crates, pipes, cable trays, generators, lamps, desks and lab equipment.
8. **Creatures and vehicles:** a rigged body with animations first, then the dinosaurs and vehicles themselves.

An agent can do everything here that a person can, by the same named actions.

## Smooth by rule

- Every new plant, prop and creature states its triangles at each level of detail, and what a full view of it costs on
  the laptop, before and after.
- It ships only if the laptop stays inside [its target](forge-quest-target-and-adaptive-lod.md).

## It must not

- Change how a saved world looks.
- Copy designs from the games and films that inspired the island.
