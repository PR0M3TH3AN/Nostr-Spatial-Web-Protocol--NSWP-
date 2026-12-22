# The Forge: far more plants, scatter, decor and models

- **Asked:** 2026-12-22, by the owner, about [the island game](forge-island-game.md): "Im not sure we should start yet. We
  need to get all the systems in place and we need a ton more vegetation features for users or agents to craft high
  quality levels with great bitbrowser and quest performance, mesh designs for various scatter and decor and all the
  models for dinos, military, and all that. there is a ton left to do. This is what i want you to keep in mind. Lets
  start churning through our engines systems backlogs and get as much done as we can. Using a target framerate on this
  laptop as a stand in for the quest."
- **And the same day, on the plants:** "for plants, i want a system that can make random looking, natural plants in an
  ecosystem we can set and paint but also select one or add a plant that we can kinda sculpt it and its roots to give
  special attention and detail too in places. like speed tree style"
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
2. **A plant generator.** A species is a small recipe: trunk, up to three levels of branches, roots and leaves, each
   with how much it varies. One recipe gives endless natural plants, no two alike. Palm, jungle tree, tree fern, banana,
   bush, reeds and bamboo are its first recipes. Each has three levels of detail and wind.
3. **Ecosystems to set and paint.** An ecosystem says which species grow, how much of each, and where: slope, height,
   wetness, shade, the forest's edge, and which plants gather under which. Plants appear under the brush as it moves,
   with flow and a soft edge. See [the painter](forge-engine-areas.md#the-plant-painter-cryengine-like). Starters:
   jungle, beach, field, overgrown ruin. Named mixes can be kept, edited and shared.
4. **Shape one plant by hand.** Pick a plant in the forest, or add one. Grab its trunk, a branch or a root and pull it,
   thicken it, cut it, or grow a new one, with hands in VR or a mouse. Roots can climb over rocks and walls. The rest
   of the plant follows, and the forest around it stays as it was.
5. **Scatter that isn't a plant:** rocks, boulders, fallen logs, driftwood and debris, painted with the same brush.
6. **Growing on things:** vines and moss on walls, fences and roofs, for overgrown places.
7. **Decor kits:** fences, barrels, crates, pipes, cable trays, generators, lamps, desks and lab equipment.
8. **Creatures and vehicles:** a rigged body with animations first, then the dinosaurs and vehicles themselves.

### How the generator fits today's plants

- The styled oak already grows a skeleton first (limbs with paths and widths) and puts bark and leaves on it. The
  generator is that idea for every species.
- A forest shares a few grown shapes per species, turned, sized and tinted one by one. That is what keeps a full jungle
  cheap to draw.
- A plant shaped by hand is its species, its seed and a short list of pulls, so it stays small in a save.
- Oak, pine, fern and grass stay as they are, so saved worlds don't change.

An agent can do everything here that a person can, by the same named actions.

## Smooth by rule

- Every new plant, prop and creature states its triangles at each level of detail, and what a full view of it costs on
  the laptop, before and after.
- It ships only if the laptop stays inside [its target](forge-quest-target-and-adaptive-lod.md).

## It must not

- Change how a saved world looks.
- Copy designs from the games and films that inspired the island.
