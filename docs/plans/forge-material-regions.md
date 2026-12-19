# Forge: ground layer regions and materials of their own

Status: Part A is built (world format 1, `region-paint.ts`, `regionPaint` in `catalog.ts`, the region pass in
`weathering.ts`). Part B is replaced by the paint-and-bake design, which is a Claude Doc shared with the owner
("Forge texture painting and bake pipeline").

The owner's answers of 2026-12-19, by question below: 1, yes: the world's rules plus three sets, at most two
blended. 2, my choice: slope angles, fade, edge breakup, rock layers, geology and cover, earth and rock colours;
no texture stacks per set. 3, the canyon's rock, and a new material should be paintable one stroke at a time.
4, arbitrary: "artists want to paint". 5, breaking old worlds is fine; version the editor and the worlds so
compatibility holds from here on (`FORMAT` and `formatNeeded` in `voxel/recipe.ts`, `storage.md` "World format").

The ask: "Anything that can have a material should be able to add or remove a material and can open the material
editor for making changes … we should be able to paint different ones on different areas so a mountain might have
different layers than a Canyon next to it."

## What a world holds today

- **Materials are shared slots.** `Paint.finishes` keeps one `FinishLayer` per slot
  (`environment.ts` `slots`): the ground's grass, soil, rock, sand and mineral paint, shore and
  riverbed, two brush slots (gray, orange), five road surfaces, and two water slots. The shader keeps
  one row of uniforms and one baked layer stack per slot (`coating-shader.ts`, `material-atlas.ts`).
- **A wall, room, floor or path picks one of the two brush slots** (`Block.finish`), with an optional
  cladding pattern and a colour of its own (`tint`). The block shader picks slot 7 or 8 from that.
- **A road stroke picks one of the five road slots** (`Mark.road.surface`). Its joints (cobbles,
  slabs) and lane dashes are drawn by the terrain shader (`weathering.ts`), not by the material.
- **The natural ground has one set of layering rules** for the whole world: cover, earth from
  `earthAngle`, rock from `angle`, the `blend` fade, `variation`, `bedding`, and one geology
  (stone, soil, cover, snow line, moisture). They are uniforms (`weathering.ts` `paint()`).

So "edit this wall's material" today edits every wall, room, floor and path on the same slot. The
editor now says so ("Used by 3 rooms, 2 walls. Changes apply to all of them.").

## Part A: painted ground layer regions

### Proposal

1. **Layer sets in the recipe.** `Paint.regions?: Region[]`, at most 3 besides the world's own
   rules (so 4 in all). A region holds what `groundRules` reads today: `angle`, `earthAngle`,
   `blend`, `variation`, `bedding`, and a `geology` (stone, soil, cover, snow line, moisture), plus
   an optional name. It holds no `FinishLayer` stacks in the first version (see question 3).
2. **Painted with a brush.** A new landscape stroke kind, `region`, with `region: 1..3` (0 erases
   back to the world's rules), drawn like the paint brush and kept in `marks` under the same
   512-stroke budget.
3. **Rasterised beside the paint.** The landscape already rasterises paint into 4-channel pages
   (`landscape.ts` `pigments`, paged at 32 m like the road mask). Regions add one more RGBA page set:
   the weight of regions 1–3, with the world's rules taking the rest. Same page size and paging, so
   streaming and Blossom tiles carry it like the paint pages.
4. **Shaded by blending, two at most.** The shader reads the region weights, takes the two largest,
   evaluates the layering (cover/earth/rock/snow) for each with their own uniforms, and mixes. Two
   evaluations cap the cost on Quest 3S; a 4-way blend would roughly double the ground shader's
   arithmetic where regions meet.
5. **The editor.** The Ground layers chart gets a set picker (World, Region 1–3), each set editable
   with the same sliders, and a Paint → Ground layers brush to paint a set onto the land.

### Cost to check before building

- Fragment cost of a second layering pass, on Quest 3S, with BitPulse in Bellwater 640 m.
- Mask memory: one more 4-byte page per 32 m page that has a region (none for worlds without).
- Older Forge builds refuse a stroke kind they don't know (`marks()` in `voxel/studio.ts`) and copy
  only the paint fields they know (`paint()` in `catalog.ts`). A world with regions would not open
  in a build from before this change.

## Part B: a material of its own on any wall, room, floor, path or road

### Proposal

1. **A world material list.** `Paint.own?: { name: string; layer: FinishLayer }[]`, at most 8,
   validated like the material library's codes (`material-library.ts`).
2. **References.** `Block.material?: number` and `Mark.road.material?: number` (index into the
   list). Without one, a thing uses its slot as today, so old worlds keep their hashes.
3. **Shader.** The coating arrays grow from 16 slots to 24 (8 own), the baked stack array gets 8
   more pairs of layers when used, and the block shader takes the slot per vertex instead of
   choosing 7 or 8. Roads need a fourth texel bit for the material in the road mask.
4. **Add and remove.** "Add material" makes an own material from the thing's current slot and
   points the thing at it; "Remove material" points it back at its slot and drops the own
   material when nothing else uses it. "Edit in material editor" then edits only that material.

### Cost to check before building

- Uniform count: 24 slots × 5 vec4 is within WebGL 2 limits on Quest, but needs checking with the
  terrain shader's own uniforms on the same program.
- Baked stack memory: 16 more 128×128 RGBA slices (8 pairs), only when own materials have layer stacks.
- Older builds copy only the paint and block fields they know, so they would open such a world
  with every own material gone, and saving it there would drop them for good.

## Questions for the owner

1. **Regions: how many sets per world?** The proposal is the world's own rules plus 3 painted sets,
   with at most two blended at any point. More sets cost mask memory; more blended at once costs
   frame time on Quest 3S.
2. **Regions: what may a set change?** The proposal is slope angles, fade, edge breakup, rock layers
   and geology (stone, soil, cover, snow line, moisture). Should a set also carry its own grass, soil
   and rock materials (texture stacks)? That multiplies baked texture memory by the number of sets.
3. **Hand paint inside a region:** should painting "rock" in a canyon region use the canyon's rock,
   or the world's rock?
4. **Own materials: is "up to 8 per world" enough?**
5. **Both:** is it acceptable that worlds using either feature don't open in Forge builds from
   before it, or should they be saved so older builds open them without the feature (which costs a
   second copy of the data)?
