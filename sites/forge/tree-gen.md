# Tree Gen in the Forge

[Integration brief](../../docs/backlog/forge-tree-gen-studio.md) · [Forge work list](../../docs/todo/forge.md#plants-scatter-and-models)

## Compare Fern Falls on Quest

Open My Worlds, then Fern Falls under Performance tests. The map opens in Play. In My Worlds run Mid-range LOD on, then off. Stand at the same spawn and look toward the falls for both runs. Wait for the result before starting the next one. Each test waits for the eight designs, settles, then records 30 seconds. The test temporarily uses detailed trees and baked ground and restores the previous settings even when stopped. The Share test results switch applies to both runs. Editing invalidates the comparison until the original map is reopened.

## Try the preview

Build the kit dependencies as usual. From the repository root, run these under the shared build lock.

```sh
node --import tsx sites/forge/build.mjs --tree-gen
npm run trial -- trials/forge.mjs --tree-gen
npm run trial -- trials/forge.mjs --fern-falls
npm run trial -- trials/forge.mjs --fern-falls --fern-bench --vulkan
```

Use local copies only. This review branch supports experimental formats 27 through 30. It cannot read packed-size format 26 yet. Live Forge supports up to 25.

1. Open **Plant → Browse trees**, **Browse plants** or **Grasses**. Search by common name or browse six portraits at a time on desktop. Filter ground cover by type. **My designs** recalls a saved species for painting. Open **Tree Gen Studio** to adjust it. There are 958 trees and 1,100 other plants.
2. Choose a species, click to plant, or drag to paint. Use **New design** for another population. **Next design** cycles through the designs already made. **Change all** replaces the selected shared design throughout the world.
3. **Place one and edit** places an independent specimen at the next clear point even with a large brush. For a plant already in a wood, choose **Edit one plant** and touch its base. **Rejoin species** or **Return to forest** removes the override. **Copy to design** intentionally updates the shared design.
4. Cycle **Adjust** for shape, trunk, bark, branches, leaves, leaf shape and flower or fruit settings. For a tree, choose **Custom limb**, select A, B or C and raise Length above zero. Set the attachment height, direction, rise, arch, thickness and shoots. Length zero hides the limb. Species use different growth rules. For instance, a ground-cover card has no editable trunk. **Exact rotation and size** turns off the placement jitter. The paint scale and any explicit scale on a root still apply.
5. In **Forest**, choose **Choose forest recipe** for oak and bluebells, mountain pines, stream bank, Fern Falls or the three grass mixes High meadow, Reed bank and Woodland floor. Starters use existing matching designs and fill free slots. Or choose **Custom mix** for a custom mix. Canopy and cover are weighted separately. Set spacing, seed, variation, fringe and brush size, then drag. **Painted mix** cycles backward through saved strokes. **Load painted mix** copies a recipe for reuse. **Update painted mix** changes the chosen stroke, keeping its excluded roots.

## Landscape preview

- **Edit one plant → Transform** moves a specimen on X, Y and Z, turns it around the vertical axis and changes its size. Tap Step for finer adjustments. **Settle on ground** clears the vertical offset. Moving a tree out of a forest keeps its old spot empty until **Return to forest**. Up to eight specimens can have independent designs. Shared designs can cover many more plants.
- **Season & wind · World** controls the season, strength, heading and gusts. Native restores the catalog defaults. A plant with a calendar uses the selected day. Compatible trees without a calendar get an autumn tint. Explicit design colors and dates take precedence. This control does not advance time or make every species shed leaves.
- **Water → River → River stone** cycles through mixed stone, granite, slate, basalt, sandstone and rounded rocks. Apply to the last channel or layer, or draw a new one. Alpine, Karst, Peat, Silt and Spring change the water and shore palette.
- **Paint → Paint outcrops** draws formations on land. Set relative height, density and seed and use **Update last outcrop** to reshape the last stroke. Formations follow the ground and share a bounded mesh with river stones. They do not change terrain elevation.

## Move, turn and scale

Select the object in its own tool. Use **Select** for a building or path, **Edit one plant** for a specimen and **Rigging** for a placed Studio copy. The Studio bench follows the selected model, group or part. A single set of handles stays the same apparent size as you zoom.

- Drag red for X, green for height, blue for Z, the violet ring for yaw or the gold cube for uniform size. A pointer press or either trigger owns the drag until release. Hold Shift or squeeze the same grip after starting for fine adjustments.
- Check the outline and the measurement before releasing. A Studio part or group also previews its shape. Release once to commit. **Undo** reverses that drag. Escape, loss of tracking, leaving the selection or crossing onto the wrist panel cancels a pending transform.
- Each tool shows only the supported grips. Lights scale their range. Spawns stay on a floor, roads and river stones stay on terrain, and sound sources and emitters move as points. A cable pinned to a fixture follows its anchor. Use the face and clipping tools for local shape edits. Water appearance, decals and terrain paint are surface tools.
- The inspector and wrist also have step controls. The tree pose writer requires the tree preview build. A tree keeps its chosen height offset when the soil under it changes.

Run `npm run trial -- trials/forge.mjs --handles --vulkan` after building the preview. This uses mouse and simulated Quest controllers. On Quest 3S, check both hands, the wrist and loss of tracking, then compare the same map view with an object selected, while dragging and after deselection. Check both Fern Falls LOD options separately.


## Fern Falls

Open [the editable world](examples/fern-falls.json) with `?recipe=/examples/fern-falls.json` on a local preview. Choose **Explore** at the waterfall. Back in **Edit**, pick a planted tree to change one specimen or reuse the [eight-design mix](examples/fern-falls.wood.json) on another map. It combines Douglas fir, western hemlock, vine maple and western redcedar with two ferns, salal and lupines. An imported mix reuses matching designs and needs enough free slots for the rest.

In **Adjust**, use **Describe** to suggest a design from an English phrase. A separate worker loads the local model on demand. Only the chosen parameters go into the save. Adjust the season, site, growth, roots or texture finish, draw a trunk and branches, or paint the bark and leaf maps. Texture edits are bounded recipes that can be changed again. Desktop file tools support individual plant and woodland JSON, a GLB of the plant and a PNG sheet of the distant views. Keep the JSON to keep editing the design.

## Compare the middle tier

In a world with generated vegetation, open **Settings → Mid-range plant detail · This device**. This defaults on. If **Low-poly trees** is on, switch it off first. The wrist uses the same controls. Changing this preference updates the current view without editing any recipes.

- A ten-metre tree at default scale enters the middle tier at about 65 m on approach and the full tier at 30 m, if the local budget permits. On retreat the exits are about 35 m and 74 m. Size, view direction and nearby competition affect the choice.
- The worker builds one intermediate mesh per eligible design from complete branch and foliage patches. It shares the close material, atlas and wind, with up to 1,750 triangles per tree or 480 per low plant. Small plants can retain their full mesh. Meshes with no safe reduction can fall back directly to the distant card.
- The two mesh levels share the existing budgets. Crowded views can still go directly to cards. An additional visible batch per design costs a draw, and the intermediate mesh takes some extra memory. Compare the same stationary view and slow turn on a headset before enabling authoring beyond preview.

The regular Fern Falls trial pauses generation to check all eight first views and then releases it. The benchmark instead waits for all eight finished designs. It runs the same waterfall view, forest view and 360-frame pan from the same spawn. Each view gets four blocks, alternating off/on/on/off and on/off/off/on. The test checks hardware Vulkan, toggles the real preference and records the number of middle instances drawn after culling.

This is an uncapped, single-view desktop comparison. The test reads one pixel after every four frames to limit the driver queue. Report elapsed time per frame including that overhead. Percentiles describe four-frame averages and cannot measure individual hitches. The app never does this readback during ordinary play. Use a separate headset capture to assess the 72 Hz target.

## Saves and cost

The original 11 packed indices are unchanged. A world may use 26 tree designs and 26 low plant designs, plus the existing eight unique specimens. An empty slot allocates no worker or draw resources. The shared design is a small integer record in `paint.garden`. A specimen has a local `form`. A painted wood uses one existing `sow` v1 mark with weighted species. Geometry, generated pictures and code stay out of saves. The existing terrain, water, building clearance, size and regional limits apply. This adapter uses Forge's height range, so very tall specimens and short plants can differ from botanical size. Aquatic entries use the regular planting checks.

The Tree Gen reader uses format 25 first. The packed-size reader needs a later number. A missing rule means rule 1. Future model IDs, variants, controls and rules require a newer feature level so older readers offer a reload. If a generator update changes existing shapes, retain the old generator and select the new one only for the new rule. Do not regenerate old worlds on load. A small layer and variant count table is enough for terrain validation.

One lazy module worker grows each active design once per planting, coalesces pending slider edits and transfers geometry and image buffers. Pending Tree Gen designs show their own distant pictures. The preview build makes a compressed pack for the eight Fern Falls designs, fetched only for matching recipes. Returning designs can reuse up to eight recent pictures (4 MiB total, CPU only). A new design without a picture waits for its worker. If the worker stops, the queue retries once. A missing design never falls back to a generic oak or fern. Existing authored low-poly varieties remain available. The height used by the ground and collisions is decided before drawing. A finished mesh changes neither ground contacts nor saved plant decisions. The performance monitor waits for pending generation.

Trees share the existing near limit of 40 models and 50,000 triangles. More central designs get priority and outgoing generated tree fades count toward the triangle total. Generated ground cover has an 18,000 triangle near budget. The first eight active designs have a 256 px map per surface and allow up to 9,000 triangles per tree or 2,800 per ground plant. Additional designs use 128 px maps and the original 4,200 / 1,100 triangle compact profile. The worker bakes surface relief and filters each atlas half separately. The shader interpolates bark coordinates before wrapping. At distance a two-triangle card samples 25 rendered views of the design. The shadow pass uses a solid proxy. Active recipes each cost textures and draws, even when many trees share one recipe. Large mixed scenes still need headset measurements. Compare a repeated route, a stationary turn and broad strokes through woods against the same map and lighting on main. Record frame times, draws, triangles, memory and the transition back to close detail in Quest 3S and BitBrowser.

## Updating the upstream code

The [MIT generator](https://github.com/SamG-Coder/ProcThreeTree/tree/478bc102ddba6151a5f59dba212fcb350ad288f1) is pinned in `vendor/tree-gen/revision.txt`. Forge supplies its own UI, placement, materials, lighting, wind and LOD. Forge imports the generator and optional local English model. The standalone app, example scenes, general shader graph editor and non-plant assets stay upstream. Forge uses bounded sketch and paint controls and its own file formats.

Fetch and review a specific upstream commit in a separate checkout. Run the importer in a clean branch. It imports the reviewed catalog to build the lookup tables.

```sh
git -C /path/to/ProcThreeTree fetch origin
node sites/forge/update-tree-gen.mjs /path/to/ProcThreeTree FULL_REVIEWED_COMMIT_SHA
npm run typecheck
npm run test:forge -- --maxWorkers=1 sites/forge/test/tree-*.test.ts
```

Omit the commit to reproduce the current pin. Check the vendor manifest, third-party license, frozen catalog prefix, growth stages, adapter option ordering and geometry fingerprints from every category. Review newly added models before extending the format bound in `tree-slots.ts`. Repeat the browser trial above and compare close, middle, far and overhead views. A fingerprint change needs investigation before a new rule can ship.
