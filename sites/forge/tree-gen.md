# The plant library

[Integration brief](../../docs/backlog/forge-tree-gen-studio.md) · [Forge work list](../../docs/todo/forge.md#plants-scatter-and-models)

## Compare Fern Falls on Quest

Open the Forge with `?tests=all`, then My Worlds and Fern Falls under Performance tests. The map opens in Play. In My Worlds run Mid-range LOD on, then off. Stand at the same spawn and look toward the falls for both runs. Wait for the result before starting the next one. Each test waits for the eight designs, settles, then records 30 seconds. The test temporarily uses detailed trees and baked ground and restores the previous settings even when stopped. The Share test results switch applies to both runs. Editing invalidates the comparison until the original map is reopened.

## Try the preview

Build the kit dependencies as usual. From the repository root, run these under the shared build lock.

```sh
node --import tsx sites/forge/build.mjs --tree-gen
npm run trial -- trials/forge.mjs --tree-gen
npm run trial -- trials/forge.mjs --plant-wrist
npm run trial -- trials/forge.mjs --fern-falls
npm run trial -- trials/forge.mjs --fern-falls --fern-bench --vulkan
```

Use local copies for the authoring preview. It writes experimental formats that older builds may be unable to open.

1. Open **Plant**. Pick **Silver Birch** on the first page to paint it. Search by name or browse by family. **In this world** shows plants already used on the map. Adjust the brush or use **Place one** to give the next plant its own shape. **Change plant** brings the library back.
2. Choose **Forests** and press a picture for a ready mix. **Edit mix** changes proportions. To start from scratch, choose **Make your own**, pick a plant, then use **Add plants**. Set the weights for trees and ground cover separately. Name the forest or accept an automatic name, then choose **Save on this device**. **Paint forest** returns to the world. Use **Use painted mix** to reuse a stroke and **Update painted mix** to revise it.
3. Choose **Edit a plant in the world** and touch its base. Use **Shape this one** for an individual or **Shape all of these** for its group. Check the scope above the controls. Other individually shaped plants keep their own settings. Use **Duplicate** and touch the new location to place a copy. **Remove** and Undo work on a moved plant too.
4. In Shape, turn the preview and adjust height, width, fullness, age and leaf colour. Open the named groups for finer changes, including describing a plant in words, drawing branches and painting bark and leaves. Available controls depend on the plant. **Exact rotation and size** disables placement jitter. File import and export use the desktop browser.
5. **Season & wind** changes the whole world. Choose spring, summer, autumn, winter or **Original**. Set strength, direction and gusts. Plants with calendars use the selected day. Compatible plants without calendars get an autumn tint. Explicit colours and dates take precedence.

## Landscape preview

- **Move** changes a selected plant’s position, vertical rotation and scale. **Settle on ground** clears its lift. Moving a tree out of a forest keeps the old spot empty until **Return to forest**. Up to eight plants can have independent designs.
- **Water → River → River stone** cycles through mixed stone, granite, slate, basalt, sandstone and rounded rocks. Apply to the last channel or layer, or draw a new one. Alpine, Karst, Peat, Silt and Spring change the water and shore palette.
- **Paint → Paint outcrops** draws formations on land. Set relative height, density and seed and use **Update last outcrop** to reshape the last stroke. Formations follow the ground and share a bounded mesh with river stones. They do not change terrain elevation.

## Move, turn and scale

Select the object in its own tool. Use **Select** for a building or path, **Edit a plant in the world** for a plant and **Rigging** for a placed Studio copy. The Studio bench follows the selected model, group or part. A single set of handles stays the same apparent size as you zoom.

- Drag red for X, green for height, blue for Z, the violet ring for yaw or the gold cube for uniform size. A pointer press or either trigger owns the drag until release. Hold Shift or squeeze the same grip after starting for fine adjustments.
- Check the outline and the measurement before releasing. A Studio part or group also previews its shape. Release once to commit. **Undo** reverses that drag. Escape, loss of tracking, leaving the selection or crossing onto the wrist panel cancels a pending transform.
- Each tool shows only the supported grips. Lights scale their range. Spawns stay on a floor, roads and river stones stay on terrain, and sound sources and emitters move as points. A cable pinned to a fixture follows its anchor. Use the face and clipping tools for local shape edits. Water appearance, decals and terrain paint are surface tools.
- The inspector and wrist also have step controls. The tree pose writer requires the tree preview build. A tree keeps its chosen height offset when the soil under it changes.

Run `npm run trial -- trials/forge.mjs --handles --vulkan` after building the preview. This uses mouse and simulated Quest controllers. On Quest 3S, check both hands, the wrist and loss of tracking, then compare the same map view with an object selected, while dragging and after deselection. Check both Fern Falls LOD options separately.


## Fern Falls

Open [the editable world](examples/fern-falls.json) with `?recipe=/examples/fern-falls.json` on a local preview. Choose **Explore** at the waterfall. Back in **Edit**, pick a planted tree to change one plant or reuse the [eight-design mix](examples/fern-falls.wood.json) on another map. It combines Douglas fir, western hemlock, vine maple and western redcedar with two ferns, salal and lupines. An imported mix reuses matching designs and needs space for the remaining designs.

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

The plant reader uses format 25 first. The packed-size reader needs a later number. A missing rule means rule 1. Future model IDs, variants, controls and rules require a newer feature level so older readers offer a reload. If a generator update changes existing shapes, retain the old generator and select the new one only for the new rule. Do not regenerate old worlds on load. A small layer and variant count table is enough for terrain validation.

One lazy module worker grows each active design once per planting, coalesces pending slider edits and transfers geometry and image buffers. Pending plant designs show their own distant pictures. The preview build makes a compressed pack for the eight Fern Falls designs, fetched only for matching recipes. Returning designs can reuse up to eight recent pictures (4 MiB total, CPU only). A new design without a picture waits for its worker. If the worker stops, the queue retries once. A missing design never falls back to a generic oak or fern. Existing authored low-poly varieties remain available. The height used by the ground and collisions is decided before drawing. A finished mesh changes neither ground contacts nor saved plant decisions. The performance monitor waits for pending generation.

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

## The oldest kinds, drawn from the library

`src/old-plants.ts` holds the table: for oak, pine, fern and sword fern two to four designs each. `Planting` puts them on an instance as it is placed (`dress`), so a recipe, its garden and its slots are never touched. Long grass is the meadow of `src/grass.ts`, taller. `lookOf` gives nothing for palms and other tropical plants, and for an oak in Classic, Low-poly or Painterly.

A stand-in may have a recipe of its own (`Stand.recipe`). The usual thrift is 20 limbs a tree. A conifer has twice as many with fewer forks on each, or it is a pole with tufts; the triangles stay the same.

- **Choice:** by the number a place gives its leaves' shade (`pickOf`), which comes of the place where the plant first stood. A neighbor changes nothing, and every device chooses the same.
- **Lighter than a design a maker picks** (`Stand`): 4,700 triangles for a tree and 900 for a fern at most, pictures from 23 m on.
- **Ready-made:** the build grows each design once (`stands` in `tree-start.mjs`) and writes `plant-<name>-<hash>.bin`, plus `plants-start-<hash>.bin` with all far pictures. The worker only stretches, leans and tints them. Roots, thin foliage and a season need the plant grown on the device, and until then its plain picture stands there.
- **If a design can't come,** the old plant is drawn. A build without the packs, such as a unit test, draws the old ones, too.

To change a design, edit the table and build. Compare two builds with `node trials/forge-plants.mjs <dist> <out> [desk|headset] [place …]`. `TIME=1` measures graphics time, old and new in one page, and `MOVE=1` counts long frames and missing plants on a walk.

`node --import tsx sites/forge/levels.mjs` lists every level of ours against what the Forge can do. Run it at each release: a level that still has the oldest kinds has a species nobody chose.

## A leaf's true size

`leaf-lengths.json` has the length of a middling leaf in centimetres for every tree offered by name; a needle tree has its needle there, and what is painted as one leaf is a small shoot with needles. A new tree
needs its row: `test/leaf-size.test.ts` names those without one.

A tree's leaves are flat pieces that show a twig. `leaf-size.ts` writes into each piece's texture coordinates which twig it shows and how often that repeats at scale 1, and the vertex shader multiplies by the size
the plant was placed in. So one shape serves every size and no leaf grows with its tree. Anything else that reads these coordinates has to unpack them (`unpackLeaf`), as the far picture does. An exported file gets one twig
per piece (`plainLeaves`), because other programs don't know the packing, so its leaves are not true to size on a tall tree.

A piece wide enough isn't covered in rows like wallpaper: all but the middle row would hover beside the branch, and the piece's straight edge would show. The shader lays the twigs out as a shoot, with a dark stem from the foot, a twig at its tip and twigs off to both sides, still one picture lookup for each point. A narrow piece is one shoot, twig after twig; a very long one (a willow's) hangs in strands. `leafAt` in the same file does the same for the far pictures and the tests: "every twig on a quad grows from its foot".

Thinning straightens a limb, so what grew on its curve would hover beside it. `tree-wood.ts` puts every branch and every twig back on what carries it, near and at middle distance. The middle shape (`middleTree`) saves on
the trunk and keeps the limbs and a banyan's hanging roots, with fewer sides; a twig nothing reaches is left out there. `crown-light.ts` gives a crown its lit side and its dark side.

## Winter trees (world format 53)

Low plants may be 5 to 400 % of a metre high there, 30 to 180 before: 848 of the low designs already come in within a quarter of their natural height, small spring flowers and tall shrubs need the wider range. A design may say `gnarled`, `bare`, `splitStem`, `brokenTop`, `hangingVines` and `winterForm` (`src/bare-controls.ts`). This Forge reads, keeps and draws them. A Norway Spruce, European Silver Fir or Scots Pine may also say `whorled`: read and kept, and drawn as the kind always was until the next release has the drawing. No tool, file or recipe makes one yet: the one that does has to come
at least a release later, so that nobody meets a world their page can't open. From 65 % bare on, or with a split trunk or a broken top, the tree is drawn from the axes of its wood down to its twigs (`bare-branches.ts`). Otherwise it
keeps its leaves, in their true size; its vines use the quarter of the leaf picture that no twig shows.
