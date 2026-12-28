# The Forge: PBR materials beside the ones it has, made with layers

- **Asked:** 2026-12-22, by the owner, in the Forge session: "do we need to convert our material editor over to PBR
  materials? Or can we keep both? The old materials and a new node-based PBR system? Would quest performance allow such a
  thing with our new lighting engine?"
- **Decided:** 2026-12-22, by the owner: "yes If we can fully support both that would be nice. I personally dont like
  nobe-based PBR material editors. The old ways make more sense to me." So both kinds of material are fully supported,
  and the layer editor stays the main way to make either.
- **Who:** the Forge session.
- **State (2026-12-26):** building. The wall preview is saved on `codex/forge-features` at `0b0bd60ae`. Round three runs in a session of its own on `codex/forge-materials`. The general layer editor request remains open.
- **Beside it (2026-12-28):** the close-up layer, moved up by the owner on 2026-12-27, works on today's materials and needs no PBR
  ([the close-up test](../forge-close-up-test.md)).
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

## Wall preview follow-up · 26 December 2026

The owner asked that the fleet carries this on. Forge materials owns the surface code. The store session owns its Studio integration. The trial controls belong to Forge. No client changes are expected.

**Resume from the saved second round.** The Orchestrator ran the detail and coat comparisons at a desk and in simulated XR. All four finished, using at most 13 texture units. Close wood and concrete are readable and the 4 m comparison held still. See the Orchestrator's `materials-third.md` and `pictures-2/` under `forge-engine-features-2026-12-26`. The figures below describe that run.

1. [ ] Plaster and weave are white even with detail disabled. Preserve the bright view, repeat with a dimmer lamp and compare clipped pixels in both. Check actual room lighting before changing the material. Keep the old appearance with the preview disabled.
2. [ ] Separate knots from the repeating grain. Give most boards none, vary five or six round shapes by board, size, orientation and mirror. Check adjacent boards from an angle.
3. [ ] Replace uniform dark stone pits with sparse, shallow chips, stains, broken edges and trowel marks. Default to soft for stone and concrete, regular detail for wood.
4. [ ] Isolate coat highlights from coarse height normals. Check brush and lacquer with the detail sheet off, on and faded at distance.
5. [ ] Measure the first activation by stage. The locations step took 14.4 ms in one desk run and up to 18.7 ms across runs. Spread the work and check the longest frame as well as elapsed time. Keep page work below 4 ms per frame.
6. [ ] Inside the review build, replace the button with automatic approach and pressure relief, including full fallback on slow headsets.
7. [ ] Reuse the sheet on Studio oak, walnut, steel and cloth. Give the store session the exact calls and cleanup.
8. [ ] Compare light through a candle, hand and leaf with one texture lookup. Capture matching pairs on both paths.
9. [ ] Account for saved bytes. Expect zero new bytes for items 1–6. Keep changes temporary pending a format assignment.

Run `trials/forge-materials.mjs` for desk and headset with the separate coat comparisons. Check the 4 m control, frame times, 16 texture unit ceiling, and Quest 3S at 72 fps before promotion. The simulated runs do not establish headset performance.
