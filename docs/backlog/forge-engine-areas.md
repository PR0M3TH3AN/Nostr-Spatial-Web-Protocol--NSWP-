# Forge as a serious engine: specialist subagents per area, a real plant painter, forest recipes

- **Asked:** 2026-12-21, by the owner:
  - "I also dont like the way forrests are painted in Forge. Its like its a spline or something rather than a photoshop
    brush feeling. I really like Cryengines plant plant painter."
  - "Can we add more subagents for Forge. And give them each a job area? Like Lighting, Terrain, Plants, UI/VR, Water,
    Sky, Structures, Particles, Materials, NPC/AI, Gameplay Director/Triggers, Performance/Archetucture (Quest 3S is the
    target with split, streaming blossom blobs), Entities, Vehicles etc. Look at the major code segments of what we
    have and what is missing for this to be a serious game engine and make subagents for those areas. Then you can
    talk to Forge and it can direct to its subagents. This might help keep the project consistent and scale our
    complexity."
  - "i also want forest painters to be configurable recepies we can create presets of. So a Tiga forest, or a tropical
    forest or whatever"
  - "We also need a weather subagent probably" and "And water".
- **Who:** the Forge session leads; its area subagents do the work. The orchestrator orders it.
- **State (2026-12-21):** planned. A code survey was taken on main 7fd32ac2 (summarised below).

## How it works

Forge stays one session, and the owner (or the orchestrator) talks to it. Forge keeps one specialist subagent per area,
defined in the NSWP repository as `.claude/agents/forge-<area>.md`. Each definition says:
- the files it owns, and the files it may only read;
- its seams with other areas, and who decides there;
- the rules every Forge change keeps: Quest 3S budgets first, deterministic saves, tests beside the change, nice 19 and
  load under 4, no deploys, keys or money, PRs from main;
- what it reports back to Forge: the change, its tests, and its measured cost on the Quest budget.

Forge plans the work, hands each piece to the right specialist (several at once when they don't share files), reviews
what comes back, and opens the PRs. Two areas are shared by everyone and get one owner each: the scene schema
(`voxel/studio.ts`, owned by Entities) and the Quest budgets (owned by Performance).

**First change before the specialists start:** split the brush and stroke input out of `blockout.ts` (2,013 lines,
which today mixes structures, plant dabs, land marks, lights and roads), so specialists don't all edit one file.

## The areas (survey of sites/forge/src, about 60,000 lines and 142 test files)

| Area | Today | Biggest gaps |
|---|---|---|
| Terrain (~5.2k) | Int16 SDF on a 250 mm grid, worker marching cubes, adaptive residency, heightmap generator, erosion at creation | stamp/alpha brushes, terrace, flatten-to-spline, noise-layer or node generation, cave and overhang tools, GPU sculpt |
| Plants (~2.6k) | 4 procedural species, instanced with 3 tiers, impostor canopy, vertex wind | a real painter (below), recipes, imported species, octahedral impostors, slope/altitude rules, rocks and debris as scatter |
| Water (~2.0k) | painted ponds and rivers carve beds, sea, waterfalls, foam, sine-ripple surface | Gerstner or FFT ocean, refraction and caustics, underwater fog, buoyancy, flow-map authoring, wakes |
| Sky (~0.6k) | day clock, sun arc, star atlas, backdrop skybox | physical sky, moon phases, aurora, height fog, exposure |
| Weather (~0.3k) | camera-local snow and rain, one wind field | volumetric clouds, weather over time and transitions, lightning, wetness and snow cover, weather driving sound and light |
| Lighting (~1.1k) | forward shading, worker-solved probe grid against boxes, 4 shader lights, one sun shadow map | cascaded shadows, GI over terrain and plants, AO or light bake, spot and area lights, reflection probes, tonemapping |
| Materials (~4.3k) | procedural recipes on a shared atlas, ground layers, weathering, baked ground pages | PBR texture import, KTX2/Basis, triplanar and height-blend authoring, material instances, node editor |
| Structures and roads (~4.8k) | blockout rooms, walls, roofs, stairs, foundations, roads, cables | modular kits with sockets, spline tools (fences, walls, bridges), mesh import, merged building LOD, higher caps |
| Props (Studio modeller, ~3.2k) | turntable modeller with exact solids | import, UVs, export to the scene as reusable assets |
| Particles and FX (~4.2k) | 13 site types, CPU sprites, fire spread, decals | GPU particles, an emitter editor (curves, sub-emitters, collision), flipbooks, soft particles, a VFX timeline |
| NPC/AI and dialogue (~2.1k) | one ranger with a beat-graph dialogue and voice; SDK docent | navmesh and pathfinding, behaviour trees, perception, crowds, animation state machines, placing many NPCs |
| Gameplay director and triggers (~3.6k) | signals, data rules, a director, zones, timeline, objectives | visual scripting and an event debugger, inventory and health, player save states, a cinematic sequencer |
| Entities and scene model (~1.5k) | fixed typed arrays per feature; the only entity is the spawn point | a component model, prefabs, parenting, stable ids, per-object properties; every feature is a schema change today |
| Vehicles and physics (~2.0k) | Rapier crates, cables, lifts, gates, fractures | no vehicles at all (wheels, boats, mounts), ragdolls, joints, a character controller beyond the kit's walk |
| Animation and characters (in the SDK) | skeletons and the docent in the kit | a Forge-side animation tool, blend trees, IK |
| Audio (~0.3k) | synth wind, machine sounds, music cues | reverb zones and occlusion, footsteps by surface, ambience by place and weather, sample import, mixer snapshots |
| UI/VR (~7.9k) | one action set drives rail, inspector, wrist and toolbar; table editing in XR | outliner, content browser with thumbnails, multi-select gizmos, undo history, a VR brush palette (size, strength, falloff) |
| Performance, streaming and architecture (~4.4k) | Blossom pages by pose, memory pressure, regional budgets, stereo culling | GPU culling and occlusion, HLOD, texture streaming, one worker scheduler, an in-VR profiler, an asset cook step |
| Multiplayer and co-op (~1.2k) | WebRTC co-op editing with approval | authoritative play-mode netcode, interest management |
| Publishing (~5.8k) | signed tiled releases, Blossom pins, doors, previews, review mail | versioned asset store, dependency cook, per-release validation report |

## The plant painter, CryEngine-like

Today "Paint forest" records the stroke as a path (at most 96 points), shows only a guide line while dragging, and
fills the forest along that path after release. "Plant" fills the whole disk at once in a sunflower spiral. That is
why it feels like a spline.

Wanted: paint like an image brush.
- Plants appear under the brush as it moves, every frame, with no wait for release.
- **Density and flow:** passes build up or thin out to a target density.
- **Falloff:** a soft edge you can set, from hard to fully soft.
- **Jitter:** no visible grid or spiral.
- **Erase by amount or by type,** not only everything in the disk.
- **A palette of species,** each with its own share, density, scale and rotation ranges, align-to-slope, and slope,
  height and ground-layer limits.
- **Pressure:** trigger pressure in VR and pen pressure on a desktop set strength.
- **Editable layers:** what was painted stays a density layer that can be repainted, so a later stroke doesn't
  re-shuffle the rest of the forest.
- **The same in VR as on a desktop,** with a brush palette on the wrist.
- **Exact saves:** the same strokes always give the same forest on every device (Forge's determinism rule).

## Forest recipes

A recipe is a named, saved preset for the painter:
- its species and their shares;
- density and clustering;
- size and age ranges;
- the understory and ground cover;
- slope, height and wetness preferences;
- edge behaviour.

Forge ships starters (taiga, temperate broadleaf, tropical, savanna, alpine, swamp), and the owner and builders can make,
edit, name and share their own. Recipes are small data, kept with the world and shareable like the kit's other
presets. A painted area remembers its recipe, so editing the recipe can update it.

## Order

1. Define the specialist subagents, and split the brush input out of `blockout.ts`.
2. The plant painter and recipes (Plants, with UI/VR and Entities for the layer schema).
   - **Then step 3b: re-scatter only the zones a stroke touches.** On Bellwater 640 with the 24 m brush, a stroke that
     can't lift plants in place re-runs the whole forest scatter: 140–160 ms of a ~250 ms plant refresh, of which the
     per-plant filter is only 18–19 ms (11,596 calls; measured 2026-12-21). Step 3 reuses the filter's decisions away
     from the stroke, so it saves at most about 15 ms. The real saving is to repeat the scatter only in the 128 m zones the
     stroke touches, plus a margin for crown spacing, and keep the rest of the forest. It must give exactly the forest
     a full scatter gives, so it needs its own plant-for-plant test like step 3's. Do it after the painter's design,
     because editable density layers change how scatter works.
3. Then by need, with the Quest 3S target first: Water, Weather and Sky; Vehicles; NPC/AI; Lighting.
