# The Forge: what is left of the eight biomes

- **Asked:** 2026-12-22, by the owner: "keep going on the jungle plants. And when you have a good stopping point id like to
  document whats left in the bioms and save it for later or make subagents take on the tasks and move over to the water
  system we talked about."
- **Who:** the Forge session, with a helper for one group of plants at a time.
- **State (2026-12-22):** seven jungle plants are built and stand in the test map Palm Bay. **Next:** one line opens them, and
  the rolling sea, for everybody's own worlds: `newKinds.open` in `sites/forge/src/new-kinds.ts`. It waits one release, so that
  the Forge we could go back to can open such worlds. The rest is written down here for later, while the Forge session works
  on [the water](forge-water.md).
- **Related:** [the whole plan for plants, biomes and sizes](forge-vegetation-and-models.md). This page only says how far it
  is and what comes next.

## Built

- **The plant generator**, as a recipe of numbers: trunk, crown of leaves, how much each varies. No two alike.
- **Coconut palm, tree fern, banana, bamboo, sword fern, long grass and elephant ear**, near, middle and far.
- **Far plants as pictures of themselves**, with a limit on how much memory all those pictures may take (about 22 MB).
- **Real sizes** for oak, pine, fern, grass and the new plants. Saved worlds keep their trees as they are.

## What each biome still needs

| # | Biome | Plants there | Plants missing | Also missing |
|---|---|---|---|---|
| 1 | Tropical coast | coconut palm | sea grape, beach grass, low bushes | reef rocks, a wet beach (with the water) |
| 2 | Deep jungle | tree fern, banana; being made: ground fern, long grass, broad leaves, maybe bamboo | kapok with its wide roots, two or three canopy trees, hanging vines | mud, roots over the ground, fallen logs, leaf litter |
| 3 | Overgrown facility | from the jungle | ivy, moss, weeds in cracks, young trees | growing on walls, fences and roofs; broken concrete, pipes, cables, puddles |
| 4 | Old forest | oak, pine, fern, grass | birch, bramble, mushrooms, flowers | mossy boulders, stumps |
| 5 | The zone | none | bare birch and poplar, dead pine, tall dry grass, reeds | marsh water, rust |
| 6 | Snowy mountains | pine | spruce, juniper, heather | snow on plants and ground, scree, ice |
| 7 | Autumn birch woods | none | aspen, red shrubs, birch in gold | leaf litter, seasons |
| 8 | Desert canyon | none | saguaro, yucca, sagebrush, dry grass | red rock, tumbleweed |

A biome is ready when it can be painted as one ecosystem, looks right from close by to the skyline, and stays inside
[the target](forge-quest-target-and-adaptive-lod.md).

## The order

1. **Merge what is built**, in rounds. A Forge that can open the new plants must be live before anyone can plant them.
2. **Canopy trees:** kapok and two more. A jungle needs a roof. The generator learns branches and wide roots here, and
   birch, poplar, aspen and spruce follow from the same work.
3. **Bushes and beach plants:** sea grape, beach grass, low bushes. This finishes the coast's plants.
4. **Ecosystems to set and paint:** which plants, how much of each, and where (slope, height, wetness, shade, edge). The
   first starters are beach, jungle and old forest.
5. **Things that grow on things:** vines, ivy and moss. This opens the overgrown facility.
6. **Scatter:** rocks, logs, litter and debris with the same brush.
7. **Seasons and "dead":** needed by the zone, the snow and the autumn woods.
8. **Birch, poplar, reeds, spruce, heather, then the desert.**
9. **Shape one plant by hand,** its roots too. It can come earlier if the owner wants it.

## Rules every new plant follows

- A new name goes at the end of the plant table, never in between. A saved forest finds its plants by their place there.
- A world keeps the recipe, the seed and the generator's version, never the finished shape. A changed generator gets a new
  version, and old worlds keep the old one.
- An older Forge says that a world needs a newer Forge. The Forge that reads a new plant is live one round before the one
  that plants it.
- Each plant gives its triangles at each distance, a picture from close by, from 40 m and from 150 m, and its real height
  with a source.
- Natural or low-poly, never both in one plant.
- Plants of one kind share a picture sheet. The page keeps its own copy, because a lost graphics card needs it again.

## Known gaps

- **Oak trunks grow too thick with height.** A full-size oak on Palm Bay's ridge has a trunk of about two metres (the
  orchestrator, 2026-12-22). The trunk need not grow as fast as the height.
- **An unsaved drawing can drop out of every list.** When an older Forge meets a drawing it can't read and somebody then draws in
  the same browser, the drawing stays on the device but no list shows it. The release that opens the new plants for everybody
  brings the mend: My Worlds looks through the drawings kept on the device and shows them as "Not saved yet".

- **On the skyline** the new plants still show as oak-shaped lumps (`sites/forge/src/horizon.ts`).
- **A dense wood has not been measured on a Quest.** Do that with pictures against solid shapes before a real map gets one.
- **Far trees have not been seen in a headset.** Look for edges that shimmer when the head moves, a visible change on the
  way to a tree, and a far tree that jumps between its eight sides while walking past.

## Good pieces for a helper

One piece each, so that no two touch the same files at once: canopy trees; bushes and beach plants; vines, ivy and moss;
scatter; seasons. Every one of them adds to the plant table, so they are merged one after the other.
