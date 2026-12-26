# Tree Gen in the Forge

[Integration brief](../../docs/backlog/forge-tree-gen-studio.md) · [Forge work list](../../docs/todo/forge.md#plants-scatter-and-models)

## Try the preview

Build the kit dependencies as usual. From the repository root, run these under the shared build lock.

```sh
node --import tsx sites/forge/build.mjs --tree-gen
npm run trial -- trials/forge.mjs --tree-gen
```

The normal build includes the reader. Only the preview build enables the new Plant actions. Use a local throwaway map until all readers of format 25 ship together.

1. Open **Plant → Trees → Tree Gen Studio**. Search by common name or browse five names at a time. **Plant → Plants** opens the ground cover library with a type filter. There are 958 trees and 1,100 other plants.
2. Choose a species, click to plant, or drag to paint. Use **New design** for another population. **Next design** cycles through the designs already made. **Change all** replaces the selected shared design throughout the world.
3. **Place one and edit** places an independent specimen at the next clear point even with a large brush. For a plant already in a wood, choose **Make unique · Pick** and touch its base. **Rejoin species** or **Return to forest** removes the override. **Copy to design** intentionally updates the shared design.
4. Cycle **Adjust** for shape, trunk, bark, branches, leaves, leaf shape and flower or fruit settings. For a tree, choose **Custom limb**, select A, B or C and raise Length above zero. Set the attachment height, direction, rise, arch, thickness and shoots. Length zero hides the limb. Species use different growth rules. For instance, a ground-cover card has no editable trunk. **Exact rotation and size** turns off the placement jitter. The paint scale and any explicit scale on a root still apply.
5. In **Forest**, choose **Woodland mixes** for oak and bluebells, mountain pines or a stream bank. Starters use existing matching designs and fill free slots. Or choose **Mix Tree Gen designs** for a custom mix. Canopy and cover are weighted separately. Set spacing, seed, variation, fringe and brush size, then drag. **Painted mix** cycles backward through saved strokes. **Load painted mix** copies a recipe for reuse. **Update painted mix** changes the chosen stroke, keeping its excluded roots.

## Saves and cost

The original 11 packed indices are unchanged. A world may use 26 tree designs and 26 low plant designs, plus the existing eight unique specimens. An empty slot allocates no worker or draw resources. The shared design is a small integer record in `paint.garden`. A specimen has a local `form`. A painted wood uses one existing `sow` v1 mark with weighted species. Geometry, generated pictures and code stay out of saves. The existing terrain, water, building clearance, size and regional limits apply. This adapter uses Forge's height range, so very tall specimens and short plants can differ from botanical size. Aquatic entries use the regular planting checks.

Format 25 is shared with the Forge team's packed-size work. Coordinate the combined reader with that team before merging. A missing rule means rule 1. Future model IDs, variants, controls and rules require a newer feature level so older readers offer a reload. If a generator update changes existing shapes, retain the old generator and select the new one only for the new rule. Do not regenerate old worlds on load. A small layer and variant count table is enough for terrain validation.

One lazy module worker grows each active design once per planting, coalesces pending slider edits and transfers geometry and image buffers. Temporary proxies keep plants visible while it works. The height used by the ground and collisions is decided before drawing. A finished mesh changes neither ground contacts nor saved plant decisions. The performance monitor waits for pending generation.

Trees share the existing near limit of 40 models and 50,000 triangles before fades. Each generated near tree is capped at 4,200 triangles. Generated ground cover uses up to 1,100 triangles per near instance and an 18,000 triangle near budget. At distance a two-triangle card samples 25 rendered views of the design. The shadow pass uses a solid proxy. Active recipes each cost textures and draws, even when many trees share one recipe. Large mixed scenes still need headset measurements. Compare a repeated route, a stationary turn and broad strokes through woods against the same map and lighting on main. Record frame times, draws, triangles, memory and the transition back to close detail in Quest 3S and BitBrowser.

## Updating the upstream code

The [MIT generator](https://github.com/SamG-Coder/ProcThreeTree/tree/478bc102ddba6151a5f59dba212fcb350ad288f1) is pinned in `vendor/tree-gen/revision.txt`. Forge supplies its own UI, placement, materials, lighting, wind and LOD. The upstream app, authored scenes, model weights, export tools, freehand sketch editor, texture painting and shader graph editor are outside this integration.

Fetch and review a specific upstream commit in a separate checkout. Run the importer in a clean branch. It imports the reviewed catalog to build the lookup tables.

```sh
git -C /path/to/ProcThreeTree fetch origin
node sites/forge/update-tree-gen.mjs /path/to/ProcThreeTree FULL_REVIEWED_COMMIT_SHA
npm run typecheck
npm run test:forge -- --maxWorkers=1 sites/forge/test/tree-gen.test.ts
```

Omit the commit to reproduce the current pin. Check the vendor manifest, third-party license, frozen catalog prefix, growth stages, adapter option ordering and geometry fingerprints from every category. Review newly added models before extending the format bound in `tree-slots.ts`. Repeat the browser trial above and compare close, middle, far and overhead views. A fingerprint change needs investigation before a new rule can ship.
