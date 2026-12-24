# Forge worlds that take less room: everything made from settings, and plants from a rule

- **Asked:** 2026-12-23, by the owner, in the Forge session: "If we switched all of our material over to procedural PBR or
  our old school procedureal materials include all the textures for all the trees and foliage and terrain, would we be able
  to create the same quality and detail and various texture and look while also saving on our worlds storage sizes? Trying
  to think of how to optimize our blossom blob split stream system."
- **Who:** the Forge session.
- **State (2026-12-23):** the owner said "Sure let's do it next" to painted woods as a rule. The plan is below; nothing is built yet.
- **Related:** [forge-worlds-grow](forge-worlds-grow.md), [forge-pbr-materials](forge-pbr-materials.md),
  [forge-vegetation-and-models](forge-vegetation-and-models.md).

## Where the bytes are today

The Forge already works this way. A world stores the settings of its materials, plants and paint, and the device makes the
pictures and shapes from them. No picture of a material goes into a world.

| Palm Bay, 640 m | As text | Packed by itself |
|---|---|---|
| Everything | 330,345 bytes | 58,957 bytes |
| The places of its 6,024 plants | 322,999 | 56,333 |
| Rivers and marks | 3,879 | 842 |
| Sculpting | 2,115 | 438 |
| Colors and materials | 384 | 276 |

So about 95 % of that world is the list of where each plant stands. More work on materials saves nothing here.

## What would save room

1. **A painted wood as a rule.** The world stores the area, the mix, the density, a start number and the version of the
   generator, and every device plants the same wood. Only plants somebody moved, removed or shaped are stored one by one.
2. **The list of single plants packed tighter,** for the worlds that have one.
3. **Meshes and pictures brought from outside** are what will be large. Each is one file by its hash, shared between
   worlds, with smaller versions for the distance.

## The plan for woods as a rule

Most of it is there already. The Forest brush stores a stroke and every device plants it: Palm Bay's 16 woods of oak and
fir are saved that way. "Clear" strokes take plants out, and a single plant can be taken out of a wood and shaped. What is
missing: a Forest stroke knows only oak, pine, fern and grass, and the plant brush stores every plant one by one.

1. **Read it (first release).** A Forest stroke can name any plant with its share, the room between plants, a start number
   and the version of the generator. The Forge reads, keeps and draws such a stroke. No tool writes one yet.
2. **Write it (the release after).** The plant brush stores its stroke in place of a list. Moving or removing one plant
   stores only that plant.
3. **Palm Bay's jungle as strokes,** as a map of its own beside the old one, so that older speed results stay comparable.
4. **An offer for older worlds:** "Make this world smaller". It shows before and after, because plants would stand in new
   places. Nothing changes by itself.

The new generator uses whole numbers only. Sines can differ in the last digit from one browser to another, and a plant
could then stand on one device and be missing on the next.

**Packing the lists tighter** is a smaller gain without any new places. Measured on Palm Bay: 53.5 KB of listed plants
become 32.1 KB as columns in the same order, or 25.4 KB sorted by place. It comes after the rule, if a world still needs it.

**First measurement of the rule (2026-12-23):** Palm Bay's whole file is 56,128 bytes packed. With its jungle as two strokes it is 2,157
bytes. That jungle is a like one and not the same one: 5,107 plants stand in place of 6,370, in new places.

## Must hold

- A generator keeps its version for good. A changed generator must never move a plant in a saved world.
- The same wood on every device and in every browser, checked by a hash. Physics and other visitors depend on it.
- An older Forge says that a world needs a newer one, one release before any world is written this way.
- Old worlds open unchanged.

## What generated pictures don't save

- **Memory and work on a Quest.** A generated picture isn't compressed for the graphics chip as a prepared one can be, and
  making it takes time while the world loads. Worked out anew for every point in every frame it costs far more: the
  ground's finish is the dearest thing in the slowest views.
- **Things with a drawing of their own:** signs, faces, posters, one certain leaf. Those stay pictures.

## Done looks like

- Palm Bay's plants take a small part of today's room, and every plant stands where it stood.
- A builder sees what their world takes, and what takes the most.
