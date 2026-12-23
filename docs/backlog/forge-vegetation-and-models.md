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
- **On how plants look from afar, the same day:** "our low poly LOD system looks like crap. Lets figure out a better mid
  and distant LOD version of each plant", and "i think low polly should be an option but not mixing both".
- **On size:** "look up realistic sizes of each type of tree or plant we are building in as a default and make sure they
  are sized correctly. Everything is too small right now".
- **On the look:** "it should look subtle, and beautiful and performant. As much realism as we can afford without over
  playing a style."
- **On biomes:** "can you list some of the first bioms we should include? I love these games, STAKLER, FEAR, HALF-LIFE,
  CRYSIS, OBLIVIAN, SKYRIM etc." **On seasons:** "if we can make seasional verriants of each plant that would be really
  cool".
- **Who:** the Forge session.
- **State (2026-12-22):** step 1 is merged. Better middle and far plants are being built, real sizes come next, then the
  generator. All eight first biomes are approved: "yes lets do each of them".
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
- One table of plants that everything reads, so a fifth plant is one new row and its shape.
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

## One look at every distance

Natural or low-poly is a choice for each plant, and it holds from close by to the skyline. A natural tree far away is a
picture of itself from the right side, never a low-poly lump. A low-poly tree far away is a picture of itself too, facets and all
(since the owner's ask of 23 December). There is no simpler shape between the full tree and its picture. The aim is quiet
realism: natural colors, no plant that shouts.

## Real sizes

Looked up on 22 December 2026. "Ours" is the height today at 100 %. "Default" is the Forge session's pick inside the
real range.

| Plant | Ours | Real | Default |
|---|---|---|---|
| Oak | 4.7 to 6.6 m | 20 to 40 m, crown about 20 m ([Woodland Trust](https://woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/english-oak), [National Arboretum Canberra](https://www.nationalarboretum.act.gov.au/living-collections/forests-and-trees/forest-82)) | 22 m |
| Pine (Scots) | 5.2 m | 30 to 35 m, trunk 0.5 to 1.3 m ([EU forest atlas](https://forest.jrc.ec.europa.eu/en/european-atlas/qr-trees/scots-pine/)) | 28 m |
| Fern (male fern) | 0.35 m | 1 to 1.5 m, 0.5 to 1 m wide ([RHS](https://www.rhs.org.uk/plants/114462/Dryopteris-filix-mas/Details)) | 1 m |
| Grass | 0.4 m | not looked up yet | keep |
| Silver birch | none | up to 30 m ([Woodland Trust](https://woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/silver-birch/)) | 18 m |
| Coconut palm | none | 10 to 20 m, at most 30; leaves 4 to 6 m ([US Forest Service](https://research.fs.usda.gov/download/treesearch/45147.pdf), [Wikipedia](https://www.wikipedia.com/wiki/Coconut)) | 15 m |
| Jungle giant (kapok) | none | 50 to 60 m, roots up to 10 m out ([Guinness](https://www.guinnessworldrecords.com/world-records/404523-tallest-tropical-rainforest-trees)) | 45 m |
| Tree fern | none | 4.5 to 5 m, at most 15; leaves up to 3 m ([Wikipedia](https://www.Wikipedia.org/wiki/Man_fern), [RHS](https://www.rhs.org.uk/plants/details?plantid=654)) | 5 m |
| Banana | none | about 5 m, leaves 2.7 by 0.6 m ([Wikipedia](https://www.wikipedia.com/wiki/Callimusa)) | 5 m |
| Reed | none | 2 to 4 m ([RHS](https://www.rhs.org.uk/plants/details?plantid=1443)) | 3 m |
| Giant bamboo | none | 25 to 35 m, 18 to 25 cm thick ([PROSEA](https://prosea-bamboos.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=95654), [NParks](https://www.nparks.gov.sg/florafaunaweb/flora/6/3/6393)) | 25 m |
| Saguaro | none | 12 to 15 m ([University of Edinburgh](https://archive.bio.ed.ac.uk/jdeacon/desbiome/saguaro.htm), [UC Riverside](https://palmdesert.ucr.edu/calnatblog/2022/08/22/sonoran-desert)) | 10 m |

- **Saved worlds keep their trees as they are.** They stand 2 to 3 metres apart; four times as large they would grow into
  each other and into houses. The real sizes are for what is planted from then on.
- **Bigger trees stand farther apart**, as real ones do, so a real-sized forest needs fewer of them.
- **Trees may rise above a small world's 24 m ceiling.** That limit is for what is built.
- Every plant varies around its default, from young to old.

## First biomes

An ecosystem (step 3) says what grows and where. A biome adds ground, water, light, weather, sound and scatter.
The owner approved all eight on 22 December 2026.
In this order, because the island needs the first three and each reuses plants from the one before.

| # | Biome | The feeling | Plants | Ground and scatter |
|---|---|---|---|---|
| 1 | Tropical coast | Crysis: bright, open, exposed | coconut palm, sea grape, beach grass, low bushes | sand, reef rocks, driftwood |
| 2 | Deep jungle | Crysis: green dark, short sight | kapok and tall canopy trees, tree fern, banana, bamboo, vines | mud, roots, fallen logs, leaf litter |
| 3 | Overgrown facility | Half-Life, F.E.A.R.: people left in a hurry | ivy, moss, weeds in cracks, young trees through floors | broken concrete, pipes, cables, puddles |
| 4 | Old forest | Oblivion: calm and golden | oak, birch, fern, bramble, mushrooms, flowers | mossy boulders, stumps, ruins |
| 5 | The zone | S.T.A.L.K.E.R.: grey, still, wrong | bare birch and poplar, dead pine, tall dry grass, reeds | marsh water, rust, abandoned fences |
| 6 | Snowy mountains | Skyrim: cold and huge | snowy pine and spruce, juniper, heather | scree, ice, snow drifts |
| 7 | Autumn birch woods | Skyrim: warm, quiet | golden birch and aspen, red shrubs | leaf litter, hot springs |
| 8 | Desert canyon | Half-Life: sun, dust and a hidden base | saguaro, yucca, sagebrush, dry grass | red rock, sand, tumbleweed |

Later: glowing caves, burnt land, alien border world. The games set the mood only; no design is copied from them.

## Seasons

- Every plant has spring, summer, autumn and winter, and "dead". A season is a setting on the same plant: leaf color,
  how many leaves are left, blossom or fruit, snow on top. The trunk and branches stay the same plant.
- A world has one season. A brush can change it for a place, and one plant can differ.
- Evergreens keep their needles and carry snow. Tropical plants have a wet and a dry season instead.
- It costs little: other colors, and in winter fewer leaves to draw. The far pictures are taken again for the season.
- Later, a season can change while you play.

## Smooth by rule

- Every new plant, prop and creature states its triangles at each level of detail, and what a full view of it costs on
  the laptop, before and after.
- It ships only if the laptop stays inside [its target](forge-quest-target-and-adaptive-lod.md).

## It must not

- Move, resize or restyle a plant in a saved world. (Far and middle plants may get closer to how they look near.)
- Copy designs from the games and films that inspired the island.
