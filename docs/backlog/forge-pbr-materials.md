# The Forge: PBR materials beside the ones it has, made with layers

- **Asked:** 2026-12-22, by the owner, in the Forge session: "do we need to convert our material editor over to PBR
  materials? Or can we keep both? The old materials and a new node-based PBR system? Would quest performance allow such a
  thing with our new lighting engine?"
- **Decided:** 2026-12-22, by the owner: "yes If we can fully support both that would be nice. I personally dont like
  nobe-based PBR material editors. The old ways make more sense to me." So both kinds of material are fully supported,
  and the layer editor stays the main way to make either.
- **Who:** the Forge session.
- **State (2026-12-22):** asked. Nothing is built.
- **Related:** [forge-lights](forge-lights.md), [ground layer regions](../plans/forge-material-regions.md),
  [forge-engine-areas](forge-engine-areas.md), [forge-parallax-depth](forge-parallax-depth.md).

## What the Forge has today

- Layered materials: up to four layers for each solid surface, with colour, bump, roughness, specular and reflection.
  A worker turns them into two small textures, so more layers don't cost more to draw.
- The terrain and buildings are lit by a simpler light model than PBR. Studio models already use a PBR material.

## Wanted

1. **Both kinds, chosen for each surface.** Materials of today keep working and keep their look. Nothing is converted
   unless the builder asks for it.
2. **PBR in the layer editor.** The same layers, masks and presets, plus metal, and import of PBR textures (colour,
   normal, roughness, metal, ambient occlusion). A builder never needs a node to make a PBR material.
3. **A node view, as an extra.** Later, and only for people who like it. It makes the same materials, turned into the
   same textures. Nothing in the Forge may need it.

## In the order

- **During the light kit:** one PBR wall under several lights, measured on a Quest 3S against today's material, because
  lights and PBR raise each other's cost. That decides where PBR can be used on a Quest.
- **Then** PBR in the layer editor, for the surfaces the test allows.
- **After the building designer:** the node view, if it is still wanted.

## On a Quest

Over its budget, a world takes the cheaper version of a material by itself, and the builder can preview that version, as
with [the lights](forge-lights.md#the-light-budget). A first guess to test: PBR on chosen surfaces near the visitor, and
today's materials for terrain, plants and the distance.

## Done looks like

- A world with both kinds opens, saves, publishes and travels as today.
- Every PBR setting works on a flat screen and in VR.
- A world saved before this looks the same.
