# Forge's areas

Forge is split into areas, each with one specialist subagent (`.claude/agents/forge-<area>.md`). The Forge session leads:
it plans the work, gives each piece to the right specialist (several at once when they don't share files), reviews what
comes back and opens the pull requests. The owner and the orchestrator talk only to the Forge session. Why and what for:
`docs/backlog/forge-engine-areas.md`.

Both this page and the agent files are written by `node sites/forge/areas.mjs` from the table in
`sites/forge/areas.mjs`. Change the table, never the written files. The Forge test `areas.test.ts` fails while a file in
`sites/forge/src` or `sites/forge/test` has no owner or two, or these files are stale.

| Area | Agent | Source files | Tests | What it covers |
|---|---|---:|---:|---|
| Terrain | `forge-terrain` | 32 | 23 | the voxel field, sculpting, the mesher, heightmaps, erosion, world generation and ground paint |
| Plants | `forge-plants` | 12 | 10 | species, growth, placement and scatter, the plant painter, forest recipes, and how plants are drawn |
| Water | `forge-water` | 10 | 14 | ponds, rivers, falls, the sea and coast, river beds, and the water marks plan |
| Sky | `forge-sky` | 7 | 3 | the day clock, sun and moon, stars, the sky and its backdrop |
| Weather | `forge-weather` | 3 | 1 | wind, rain and snow, fog, clouds and weather over time |
| Lighting | `forge-lighting` | 9 | 2 | lights, shadows, light probes, shade and reflections |
| Materials | `forge-materials` | 17 | 4 | surface recipes, the material atlas and bake, coatings, ground and road materials, and style kits |
| Structures and roads | `forge-structures` | 16 | 7 | rooms, walls, roofs, stairs, foundations, paths, roads and cables as built things |
| Props (the Studio modeller) | `forge-props` | 13 | 3 | the Studio workbench: modelling objects, their parts and surfaces, and placing them as reusable assets |
| Particles and FX | `forge-fx` | 12 | 3 | effect fixtures, particles, fire, decals, keyframed motion (timeline) and the effect tools |
| NPCs, dialogue and characters | `forge-characters` | 11 | 2 | NPCs and their behaviour, dialogue, stations, and character animation in Forge |
| Gameplay director and triggers | `forge-gameplay` | 15 | 6 | signals and circuits, rules, the director, zones, signs and displays, objectives, the journal and game HUD |
| Entities and the scene model | `forge-entities` | 8 | 2 | the scene schema (`voxel/studio.ts`), the save format (`voxel/recipe.ts`), canonical hashing, presets and the spawn point |
| Physics, machinery and vehicles | `forge-physics` | 8 | 4 | rigid bodies, machines, cables and rigs, fractures, motion and gravity, walking on the world, and vehicles |
| Audio | `forge-audio` | 3 | 0 | Forge's sounds: wind, machines, music cues, and sound by place and weather |
| UI and VR | `forge-ui-vr` | 19 | 8 | the editor's panels and their layout, the wrist, toolbar and inspector, desktop and headset input, and the tabletop view |
| Performance, streaming and architecture | `forge-performance` | 42 | 33 | the Quest 3S budgets, LOD and terrain residency, streamed Blossom pages and tiles, workers and jobs, and the stress and benchmark tools |
| Multiplayer and co-op | `forge-multiplayer` | 3 | 2 | co-op editing (invites, approval, the shared edit patches) and play-mode networking |
| Publishing | `forge-publishing` | 33 | 16 | saves and sync, releases and their tiles, doors and discovery, world pictures, review and comments, and the world atlas |

## Shared files

`forge.ts`, `main.ts`, `blockout.ts`, `tools.ts`, `worlds.ts` hold code from many areas. The Forge lead owns them and reviews every
change to them; each agent file names its parts by member name. No two specialists edit the same shared file at once.

## Two things everyone shares

- **The scene schema** (`voxel/studio.ts`, `voxel/strokes.ts`, `voxel/recipe.ts`) is Entities'. A new field from any area
  is reviewed there: old saves load and hash the same.
- **The Quest 3S budgets** are Performance's:
  - 72 Hz on a Quest 3S, both eyes: at least 71 FPS, p95 frame at most 13.9 ms and no frame over 50 ms while walking, and while sculpting a 640 m map at Fit (owner check 113).
  - A stroke shows under the brush within 100 ms and is committed within 250 ms (500 ms for a 24 m brush on a 640 m map).
  - Per 128 m region and per 640 m world, the limits in `regional-budget.ts` (blocks, lights, trees, grass, objects, loops); four real point lights in the shader.
  - No per-frame allocation, scene walk or GPU query on the main thread; heavy work goes to workers and is measured in the worker.

## The areas

### Terrain (`forge-terrain`)

The voxel field, sculpting, the mesher, heightmaps, erosion, world generation and ground paint.

- Source: `elevation-controls.ts`, `elevation-draft.ts`, `elevation-preview.ts`, `elevation-tools.ts`, `geology.ts`, `ground-layers.ts`, `landscape-follow.ts`, `landscape-generation.ts`, `landscape-preview.ts`, `landscape-rivers.ts`, `landscape-world.ts`, `map-size.ts`, `region-paint.ts`, `support.ts`, `weathering.ts`, `voxel/field.ts`, `voxel/mc.ts`, `voxel/forms.ts`, `voxel/heightmap.ts`, `voxel/noise.ts`, `voxel/regions.ts`, `voxel/elevation-curve.ts`, `voxel/erosion-layer.ts`, `voxel/flow.ts`, `voxel/hydraulic.ts`, `voxel/transport.ts`, `voxel/smooth.ts`, `voxel/sculpt-drag.ts`, `voxel/sculpt-budget.ts`, `voxel/stroke-job.ts`, `voxel/surface.ts`, `voxel/worker.ts`
- Tests: `brush-profile`, `district-terrain`, `elevation-controls`, `elevation-curve`, `elevation-draft`, `erosion`, `geology`, `ground-regions`, `heightmap`, `hydraulic`, `landscape-follow`, `landscape-pitch`, `landscape-rivers`, `map-size`, `paint-blending`, `revisions`, `scaling`, `sculpt-blending`, `sculpt-capacity`, `stroke-job`, `terrain`, `terrain-transitions`, `wide-world`
- In shared files:
  - forge.ts: the sculpt brush settings (`useForm` … `intensity`), `captureCoating`, `build`/`makeMesh`/`draw`, `mapSide`/`applyElevation`/`resizeMap`, the sculpt half of `begin`/`extend`/`preview`/`end`, and the terrain half of `replace` (the commit)
  - blockout.ts: `regions`/`setRegions`, `terrainMaterial`
  - tools.ts: the sculpt rows (soften … wear), ground type rows, region sets
  - worlds.ts: `create()` and the new-world terrain rows
  - appearance-tools.ts (Materials' file): `slopes()` and `radius()`
- Seams:
  - `voxel/field.ts` chunk keys and stroke footprints (`keyOf`, `parseKey`, `chunksTouched`, `strokeBox`, `fieldAt`) are read by Plants, Water, Performance and the commit path: you decide, and any change keeps saved strokes meshing to the same field.
  - `voxel/worker.ts` `MeshJob`/`MeshAnswer` and `voxel/stroke-job.ts` `prepareStroke` are the mesher contract Performance's `jobs.ts` drives: change it together with Performance.
  - `weathering.ts` `groundMaterial` is the ground shader Water, Sky and Materials build on: you decide; Materials reviews shader changes.
  - `voxel/residency.ts` (which terrain detail is resident) is Performance's: ask there for a change in what is meshed where.
- Gaps: stamp and alpha brushes, terrace, flatten to a spline, noise-layer or node generation, cave and overhang tools, GPU sculpting.

### Plants (`forge-plants`)

Species, growth, placement and scatter, the plant painter, forest recipes, and how plants are drawn.

- Source: `canopy.ts`, `canopy-shade.ts`, `growth.ts`, `hierarchy.ts`, `landscape-biomes.ts`, `needles.ts`, `oak.ts`, `planting.ts`, `prepared-roots.ts`, `region-cover.ts`, `garden-tools.ts`, `plant-stroke.ts`
- Tests: `canopy`, `forest-coverage`, `garden`, `hierarchy`, `landscape-biomes`, `oak`, `plant-brush`, `prepared-roots`, `region-cover`, `stroke-ground`
- In shared files:
  - blockout.ts: the plant fields (`draftPlants`, `pickPlant`, `specimen`, …), `canLift`, `refreshStroke`, `resettlePlants`, `invalidateGround`, `stagePlants`, `refreshPlants`, `refreshGroundProbes`; the plant dab (`plant`) and `PlantGrid` moved to `plant-stroke.ts`, and the dab's stroke state (`lastDab`, `plantGrid`, `plantChanged`) lives in stroke-input.ts (UI and VR's file)
  - landscape.ts (Water's file): `compile`, `resettle` and `scatter`, the global placement pass
  - forge.ts: `populateGroves`
  - tools.ts: the plant rows and `plantTools()`
- Seams:
  - `region-cover.ts` `plantFilter` decides each plant for both the editor and Publishing's release pages (`release.ts`, `release-worker.ts`): any change keeps the two identical, and Publishing reviews it.
  - `growth.ts` `plantHeight`/`species`/`design` feed the scene schema's `Plant`: a new field goes through Entities.
  - `planting.ts` `Planting` is driven from blockout (`apply`, `stagePlants`, `lift`, `viewer`): the call shape is yours; the Forge lead reviews changes to blockout.
  - `garden-tools.ts` also holds `roadTools`, which is Structures' code until it moves to its own file.
- Gaps: a real painter (plants appear under the brush as it moves, density and flow, falloff, jitter, erase by amount or type, a species palette, pressure, editable density layers), forest recipes, imported species, octahedral impostors, slope and altitude rules, rocks and debris as scatter.

### Water (`forge-water`)

Ponds, rivers, falls, the sea and coast, river beds, and the water marks plan.

- Source: `coast.ts`, `crags.ts`, `landscape.ts`, `ribbons.ts`, `spray.ts`, `water.ts`, `water-geometry.ts`, `voxel/basins.ts`, `voxel/hydrology.ts`, `voxel/pond.ts`
- Tests: `bank-containment`, `bed-reuse`, `coast`, `crags`, `landscape`, `ocean`, `pond`, `ribbons`, `river-contact`, `river-edit`, `spray`, `water-edge`, `water-mouth`, `water-sculpt`
- In shared files:
  - blockout.ts: the river, falls and rock state and methods (`riverMode` … `outlineRock`, `rockMode`), `applyLand`, `bindLandscape`, `waterDirty`, `waterMarks`, `resolvedLand`, and the water half of `refreshPlants`
  - stroke-input.ts (UI and VR's file): the land-mark stroke (`draftMark`, `traceLand`), the rock drag (`rockDrag`) and the river-rock branches of `aim`/`begin`/`move`/`finishDrag`
  - tools.ts: the land layer, sea, ocean and water rows
  - appearance-tools.ts (Materials' file): `water()`
- Seams:
  - `landscape.ts` `Landscape` is the marks plan for water and also carries the road atlas (Structures) and plant placement (Plants): you own the file; `compile`/`resettle`/`scatter` are Plants' to change and `roads` is Structures'.
  - `voxel/basins.ts` (`channels`, `bedAt`, `BasinCache`) is read by Terrain, Entities and Multiplayer: you decide; a change keeps saved beds identical.
  - `water.ts` `Water` is built and driven by blockout (`rebuild`, `usePlan`, `reflectSky`): the Forge lead reviews changes to blockout.
- Gaps: a Gerstner or FFT ocean, refraction and caustics, underwater fog, buoyancy, flow-map authoring, wakes.

### Sky (`forge-sky`)

The day clock, sun and moon, stars, the sky and its backdrop.

- Source: `atmosphere.ts`, `celestial.ts`, `scenery.ts`, `skybox.ts`, `sky-controls.ts`, `sky-worker.ts`, `solar.ts`
- Tests: `celestial`, `sky-controls`, `solar`
- In shared files:
  - appearance-tools.ts (Materials' file): `sky()`
  - tools.ts: the sky rows
  - worlds.ts: the skybox calls
- Seams:
  - `solar.ts` `resolveSky`/`daylight` is also used by Publishing's `world-preview.ts`: a change keeps world pictures matching the editor.
  - `atmosphere.ts` `Atmosphere` is applied from blockout (`apply`): the Forge lead reviews changes to blockout.
  - Weather owns clouds, rain, snow, fog and wind: what the sky shows of them is agreed with Weather.
- Gaps: a physical sky, moon phases, aurora, height fog, exposure.

### Weather (`forge-weather`)

Wind, rain and snow, fog, clouds and weather over time.

- Source: `weather.ts`, `wind.ts`, `wind-settings.ts`
- Tests: `wind`
- In shared files:
  - tools.ts: the wind rows
  - appearance-tools.ts (Materials' file): the weather and fog rows inside `sky()`
- Seams:
  - `wind.ts` `Wind`/`windGLSL` is read by Plants and Water every frame: keep it allocation-free; a new uniform is agreed with them.
  - `wind-settings.ts` is part of the scene schema: new fields go through Entities, and Audio's `wind-audio.ts` reads it.
  - Sky draws what weather does to the sky; Lighting owns what it does to light; Audio owns its sound.
- Gaps: volumetric clouds, weather over time and transitions, lightning, wetness and snow cover, weather driving sound and light.

### Lighting (`forge-lighting`)

Lights, shadows, light probes, shade and reflections.

- Source: `contact.ts`, `light-guides.ts`, `light-lod.ts`, `light-worker.ts`, `lighting-probes.ts`, `local-reflection.ts`, `probe-grid.ts`, `probe-solve.ts`, `shade.ts`
- Tests: `lighting-probes`, `light-lod`
- In shared files:
  - blockout.ts: `assignLights`, `updateLights`, `rescale`, `selectLightGuide`, and the light branches of the stroke input (now in stroke-input.ts)
  - tools.ts: the accent, local light and lamp rows
- Seams:
  - `light-lod.ts` `lightGain`/`forgeLighting` is read by Water, FX and Plants: you decide.
  - `shade.ts` `Shade` is written by Plants' `refreshPlants` (canopy shade) and Structures (roofs): agree the calls with them.
  - The shader light count (four real point lights) is a Quest budget: Performance agrees any change.
- Gaps: cascaded shadows, light over terrain and plants (GI), AO or a light bake, spot and area lights, reflection probes, tonemapping.

### Materials (`forge-materials`)

Surface recipes, the material atlas and bake, coatings, ground and road materials, and style kits.

- Source: `appearance-tools.ts`, `coating-shader.ts`, `environment.ts`, `finish-presets.ts`, `finishes.ts`, `glazing.ts`, `kits.ts`, `layer-tools.ts`, `material-atlas.ts`, `material-bake.ts`, `material-library.ts`, `material-links.ts`, `material-panel.ts`, `material-worker.ts`, `packed-maps.ts`, `sample-ball.ts`, `timber.ts`
- Tests: `environment`, `kits`, `layers`, `material-links`
- In shared files:
  - blockout.ts: `gridMaterial`, `coatings`, `cladding`
  - tools.ts: the finish, coat, surface, repaint, cladding and tint rows, and the material links
- Seams:
  - `environment.ts` (`slots`, `FinishLayer`, `PaintLayer`, `Climate`) is embedded in the scene schema: new fields go through Entities.
  - `appearance-tools.ts` holds Water's `water()`, Sky's and Weather's `sky()` and Terrain's `slopes()`/`radius()` panels until each moves to its own area's file: those areas change their parts and you review.
  - `kits.ts` presets reach effects, weather, day, building and brush settings: the area whose setting a kit changes reviews it.
- Gaps: PBR texture import, KTX2/Basis, triplanar and height-blend authoring, material instances, a node editor.

### Structures and roads (`forge-structures`)

Rooms, walls, roofs, stairs, foundations, paths, roads and cables as built things.

- Source: `alignment.ts`, `handles.ts`, `path-drawing.ts`, `road-data.ts`, `road-pattern.ts`, `roads.ts`, `roofs.ts`, `sketch-layer.ts`, `voxel/architecture.ts`, `voxel/face-edit.ts`, `voxel/foundations.ts`, `voxel/frame.ts`, `voxel/inn.ts`, `voxel/joints.ts`, `voxel/openings.ts`, `voxel/sketch.ts`
- Tests: `architecture`, `face-edit`, `inn`, `landscape-rooms`, `populated-tools`, `road-blending`, `sketch`
- In shared files:
  - blockout.ts: `buildStructures`, `stageStructures`, `indexBlocks`, the building shells and `viewer`, `setRoads`, `pickRoad`/`clearRoad`, `showSketch`, `orientOutline`, `showOpening`, `maskPart`, `maskSelection`, `wallTarget`, `highlightWall`, `hasRoof`, `isolateGround`, `cutaway`, and the sketch, select and footprint parts of the stroke input (now in stroke-input.ts: `sample`, `align`, the select and footprint branches of `move`)
  - forge.ts: `supportDepth`
  - tools.ts: `tool()`, `transform()`, the path, room, wall, window, preset and snap rows, and `roadTools()`
  - garden-tools.ts (Plants' file): `roadTools`
  - landscape.ts (Water's file): `roads`
- Seams:
  - `voxel/architecture.ts` `architecture`/`Part`/`MAX_PARTS` and `voxel/frame.ts` are read by Entities, Plants and the stroke input: you decide.
  - `voxel/foundations.ts` grading pads are read by Terrain's field: a change keeps saved foundations grading the same ground.
  - The collision queries in blockout (`floor`, `effectWall`, `effectDeck`, `obstructed`, `clear`) are shared with Physics and Plants: agree changes with both.
- Gaps: modular kits with sockets, spline tools (fences, walls, bridges), mesh import, merged building LOD, higher caps.

### Props (the Studio modeller) (`forge-props`)

The Studio workbench: modelling objects, their parts and surfaces, and placing them as reusable assets.

- Source: `studio-assets.ts`, `studio-bench.ts`, `studio-cage.ts`, `studio-edit.ts`, `studio-export.ts`, `studio-grip.ts`, `studio-group.ts`, `studio-instances.ts`, `studio-mesh.ts`, `studio-model.ts`, `studio-solid.ts`, `studio-surface.ts`, `studio-transform.ts`
- Tests: `studio-cage`, `studio-model`, `studio-workflow`
- In shared files:
  - forge.ts: `bench`, `closeStudio`, `objects`, `placeModel`, and the model-placing branch of `begin`
- Seams:
  - `studio-assets.ts` `Asset`/`putModel` and `studio-model.ts` `Model` are in the scene schema: new fields go through Entities.
  - `studio-instances.ts` `PlacedModels` is animated by FX and read by Physics: agree changes with both.
- Gaps: import, UVs, export to the scene as reusable assets.

### Particles and FX (`forge-fx`)

Effect fixtures, particles, fire, decals, keyframed motion (timeline) and the effect tools.

- Source: `decal-data.ts`, `decals.ts`, `fire-support.ts`, `fire-surfaces.ts`, `fixture-batch.ts`, `fx-data.ts`, `fx-tools.ts`, `fx.ts`, `particles.ts`, `spread.ts`, `sprite-footprint.ts`, `timeline.ts`
- Tests: `effects`, `fire`, `particle-budget`
- In shared files:
  - forge.ts: `fx`, `stickers`, `impact`, `updateEffects`, `fxSignal`
  - tools.ts: `effectTools()` and the decal rows
- Seams:
  - `fx-data.ts` is the shared vocabulary of surfaces, bursts, cables and behaviours, imported by 20+ files: you decide, and every importing area reviews a change to a type it uses.
  - `timeline.ts` tracks also move Physics' rigid surfaces and Props' instances: agree changes with both.
  - FX reads blockout's `surfaceSlot`, `faceNormal`, `effectWall`, `effectDeck`: ask the Forge lead for a new one rather than reaching further in.
- Gaps: GPU particles, an emitter editor (curves, sub-emitters, collision), flipbooks, soft particles, a VFX timeline.

### NPCs, dialogue and characters (`forge-characters`)

NPCs and their behaviour, dialogue, stations, and character animation in Forge.

- Source: `company.ts`, `dialogue-tools.ts`, `ranger.ts`, `ranger-actor.ts`, `ranger-draft.ts`, `ranger-radio.ts`, `ranger-talk.ts`, `ranger-tools.ts`, `station-graph.ts`, `rules.mjs`, `rules.d.mts`
- Tests: `ranger`, `station-graph`
- In shared files:
  - main.ts: the `company()` guests
- Seams:
  - `ranger.ts` and `station-graph.ts` types are in the scene schema: new fields go through Entities.
  - `ranger-actor.ts` `spawnRanger` is used by Gameplay's `game.ts`: agree the call with Gameplay.
  - Character rigs, animation and the Agents runtime come from the kit (`packages/sdk`, `rules.mjs` is a generated vendor stub, remade by `refresh-rules.mjs`): a kit change goes to the NSWP builder through the Forge lead, never edited here.
- Gaps: a navmesh and pathfinding, behaviour trees, perception, crowds, animation state machines and blend trees, IK, placing many NPCs.

### Gameplay director and triggers (`forge-gameplay`)

Signals and circuits, rules, the director, zones, signs and displays, objectives, the journal and game HUD.

- Source: `circuits.ts`, `displays.ts`, `dive.ts`, `game.ts`, `goal-book.ts`, `hud-tools.ts`, `journal.ts`, `play-rules.ts`, `rule-tools.ts`, `signs.ts`, `use-badge.ts`, `volumes.ts`, `world-director.ts`, `zones.ts`, `zone-tools.ts`
- Tests: `game-hud`, `goal-book`, `journal`, `play-rules`, `room-objectives`, `volumes`
- In shared files:
  - forge.ts: `trackSignal`, the signal routing in `impact`, `updateSign`
  - blockout.ts: the zone settings (`zoneKind` … `zoneSelection`, `onZonePreview`); the zone draft (`draftZone`) and the zone branches of the stroke input now live in stroke-input.ts
  - tools.ts: `zoneTools()`, the sign rows, `hudTools()`
  - main.ts: the expedition start
- Seams:
  - `play-rules.ts`, `world-director.ts`, `zones.ts` and `signs.ts` types are in the scene schema: new fields go through Entities.
  - `circuits.ts` `Circuits` carries signals from FX and Physics: agree new signal kinds with them.
- Gaps: visual scripting and an event debugger, inventory and health, player save states, a cinematic sequencer.

### Entities and the scene model (`forge-entities`)

The scene schema (`voxel/studio.ts`), the save format (`voxel/recipe.ts`), canonical hashing, presets and the spawn point.

- Source: `catalog.ts`, `entities.ts`, `markers.ts`, `voxel/canonical.ts`, `voxel/district.ts`, `voxel/recipe.ts`, `voxel/strokes.ts`, `voxel/studio.ts`
- Tests: `entities`, `recipe`
- In shared files:
  - forge.ts: `root`, `setLayout`, the entrance and spawn methods (`checkEntrance` … `walkHere`)
  - stroke-input.ts (UI and VR's file): the spawn draft (`draftSpawn`) and the commit table in `finishDrag` (each tool's edit ends in `layout()`), moved out of blockout.ts
  - tools.ts: the spawn and arrival rows
- Seams:
  - You own the schema. Every area's new field, limit or type lands in `voxel/studio.ts` or `voxel/strokes.ts`, and you review it: an old save must still load and hash the same (`stateRoot`), a new field is optional or versioned, and `normalize` keeps every device's result identical.
  - `voxel/canonical.ts` (RFC 8785 hashing) and `voxel/recipe.ts` `stateRoot` are what a world is: change them only with the Forge lead, and never for one area's convenience.
  - `catalog.ts` holds presets for every area: an area changes its own presets; you keep the format.
- Gaps: a component model, prefabs, parenting, stable ids, per-object properties (today every feature is a schema change).

### Physics, machinery and vehicles (`forge-physics`)

Rigid bodies, machines, cables and rigs, fractures, motion and gravity, walking on the world, and vehicles.

- Source: `cable-path.ts`, `dynamics.ts`, `fractures.ts`, `mechanics.ts`, `motion.ts`, `physics-bounds.ts`, `rigging.ts`, `rigid-surfaces.ts`
- Tests: `fractures`, `machinery`, `motion`, `physics-regions`
- In shared files:
  - forge.ts: `moveVertically`, `resetMotion`, `customMotion`, and walking (`groundBelow`, `clearAbove`, `settleOnto`, `groundHere`, `follow`, `canStand`, `eyeClear`)
  - blockout.ts: the collision queries `floor`, `effectWall`, `effectDeck`, `fixedShapes`, `obstructed`, `clear` (shared with Structures)
- Seams:
  - `mechanics.ts` `Mechanics`/`PhysicsRoom` is also the co-op physics election: agree changes with Multiplayer.
  - `motion.ts` is in the scene schema: new fields go through Entities.
  - Walking feel and comfort in the headset follow the kit's movement rules (AGENTS.md, casual and intense): never make smooth movement a default.
- Gaps: no vehicles yet (wheels, boats, mounts), ragdolls, joints, a character controller beyond the kit's walk.

### Audio (`forge-audio`)

Forge's sounds: wind, machines, music cues, and sound by place and weather.

- Source: `machine-sound.ts`, `score.ts`, `wind-audio.ts`
- Tests: none yet
- In shared files:
  - main.ts: music and audio resume
- Seams:
  - `score.ts` is used by Gameplay's `volumes.ts`, `wind-audio.ts` by Weather's `wind.ts`, `machine-sound.ts` by FX: agree changes with them.
  - The owner hears every new sound before it ships: describe it and how to hear it, and add no sound file, sample or generated asset of any kind without that. The kit's own sounds are the kit's (packages/sdk/sounds): never change them from Forge.
- Gaps: reverb zones and occlusion, footsteps by surface, ambience by place and weather, sample import, mixer snapshots.

### UI and VR (`forge-ui-vr`)

The editor's panels and their layout, the wrist, toolbar and inspector, desktop and headset input, and the tabletop view.

- Source: `arm-workspace.ts`, `compass.ts`, `comment-voice.ts`, `dictate.ts`, `dictate.html`, `inspector.ts`, `input-map.ts`, `input-tools.ts`, `overview.ts`, `scale-guide.ts`, `slider-steps.ts`, `stroke-input.ts`, `toolbar.ts`, `tool-icons.ts`, `welcome.ts`, `workspace.ts`, `world-panel.ts`, `wrist.ts`, `wrist-art.ts`
- Tests: `airlock`, `arm-workspace`, `comment-voice`, `input-map`, `palette-ray`, `slider-steps`, `welcome`, `wrist`
- In shared files:
  - forge.ts: `listenDesk`, `headsetFrame`, `disconnectHand`, `grip`, `resizable`, `hit`, `setMode`, `resize`, `showBrush`, `paintNormal`, `toggleView`, `holdSign` … `placeSigns`, `warning`/`refuse`, and the constructor's key and pointer listeners
  - blockout.ts: `overlays`, and the thin delegating members (`aim`, `begin`, `move`, `cancel`, `finishDrag`, `drawing`, `dimensions`, `faceNormal`, `aimDir`, `screenUp`, `surfaceSlot`, `onSoil`) for the stroke input dispatcher, which is now `stroke-input.ts` (`StrokeInput`, yours) with the gesture state
  - tools.ts: the helpers and the slider step rows; each area owns its own rows
- Seams:
  - `workspace.ts` (`topGroups`, `railGroups`, `skyGroups`) orders every action on desktop and in VR: you decide the order; each area decides its own rows' contents.
  - Wrist, toolbar and inspector all render the same `UiAction` rows from tools.ts: a feature is one row there, never a second copy per surface.
  - Stay in the 3D world: no flat pages or separate windows mid-edit; every desktop control has a headset way, and the headset is the target.
- Gaps: an outliner, a content browser with thumbnails, multi-select gizmos, an undo history, a VR brush palette (size, strength, falloff).

### Performance, streaming and architecture (`forge-performance`)

The Quest 3S budgets, LOD and terrain residency, streamed Blossom pages and tiles, workers and jobs, and the stress and benchmark tools.

- Source: `bake-plan.ts`, `benchmark.ts`, `benchmark-route.json`, `blossom-tiles.ts`, `detail.ts`, `editor-errors.ts`, `editor-eye.ts`, `editor-preview.ts`, `ferry-trial.ts`, `frame-budget.ts`, `ground-bake.ts`, `highlands.ts`, `horizon.ts`, `horizon-render.ts`, `issue-controls.ts`, `jobs.ts`, `manifest-tree.ts`, `page-order.ts`, `page-reuse.ts`, `page-study.ts`, `performance.ts`, `regional-budget.ts`, `region-stage.ts`, `resident-systems.ts`, `scene-benchmark.ts`, `spatial-pages.ts`, `stream-layers.ts`, `stream-pressure.ts`, `stress.ts`, `stress640.ts`, `stress-controls.ts`, `stress-diagnostics.ts`, `stress-frame.ts`, `stress-pulse.ts`, `stress-run.ts`, `stress-share.ts`, `terrain-batches.ts`, `visibility.ts`, `voxel/residency.ts`, `voxel/distant.ts`, `voxel/profile-height.ts`, `voxel/meshopt.d.ts`
- Tests: `areas`, `bake-plan`, `benchmark`, `blossom-tiles`, `comparison`, `detail`, `editor-errors`, `editor-preview`, `frame-budget`, `gpu-probe`, `ground-bake`, `horizon`, `large-grid`, `layer-budgets`, `manifest-tree`, `miniatures`, `paged-landscape`, `page-reuse`, `page-study`, `regional-budget`, `region-stage`, `residency`, `scene-benchmark`, `sculpt-lod`, `spatial-poses`, `streamed-terrain`, `stream-pressure`, `stress640`, `stress-diagnostics`, `stress-share`, `terrain-batches`, `visibility`, `visibility-cache`
- In shared files:
  - forge.ts: `updateDetail`, `startRegionalEdit`, `load`, `bakedGround`/`bakeStep`, `recycle`, `adaptiveReading`, `detailFocus` … `crossDistrict`, `updateAdaptive`, `swapRegion`, `installRegion`, `editorCamera`, `openSample`, `watch`
  - blockout.ts: the slot and shell LOD (`shells`, `trim`, `swapSlots`, `viewer`)
  - worlds.ts: the performance rows and the sample and fixture worlds
  - main.ts: the trial hooks
- Seams:
  - You own the budgets (`regional-budget.ts` limits, `frame-budget.ts`, the Quest 3S numbers in AREAS.md): every area's change reports its cost against them, and you decide when one may spend more.
  - `voxel/residency.ts` decides which terrain detail is resident: Terrain asks you for changes; edits must never lose detail under the brush.
  - `jobs.ts` and the worker bundle run Terrain's mesher contract: change them together with Terrain.
  - Release pages and tiles (`release-codec.ts`) are Publishing's format: agree streaming changes with Publishing.
- Gaps: GPU culling and occlusion, HLOD, texture streaming, one worker scheduler, an in-VR profiler, an asset cook step.

### Multiplayer and co-op (`forge-multiplayer`)

Co-op editing (invites, approval, the shared edit patches) and play-mode networking.

- Source: `collaboration.ts`, `coop.ts`, `pump.ts`
- Tests: `coop`, `private-editor`
- In shared files:
  - forge.ts: `team` and the co-op hooks in the history (`change` … `strokes`)
- Seams:
  - `collaboration.ts` (`difference`, `applyEdit`, `Edit`) patches the scene list: a schema change from Entities needs a matching patch here, and old peers must refuse, not misread, a newer edit.
  - Who may edit is the owner's approval: never widen it, skip it or let a link grant it.
- Gaps: authoritative play-mode netcode, interest management.

### Publishing (`forge-publishing`)

Saves and sync, releases and their tiles, doors and discovery, world pictures, review and comments, and the world atlas.

- Source: `atlas-device.ts`, `atlas-document.ts`, `atlas-editor.ts`, `atlas-network.ts`, `atlas-publish.ts`, `browse.ts`, `cloud.ts`, `comment-pen.ts`, `comments.ts`, `device.ts`, `discovery.ts`, `district-stage.ts`, `door-details.ts`, `door-draft.ts`, `doors.ts`, `library.ts`, `opening.ts`, `policy.ts`, `release.ts`, `release-codec.ts`, `release-worker.ts`, `review-mail.ts`, `review-panel.ts`, `review-runner.ts`, `review-send.ts`, `review-sync.ts`, `spawn-probe.ts`, `usage.ts`, `usage-client.js`, `world-atlas.ts`, `world-pictures.ts`, `world-preview.ts`, `world-preview-worker.ts`
- Tests: `atlas-document`, `atlas-editor`, `atlas-publish`, `comments`, `discovery`, `district-walk`, `doors`, `editor`, `releases`, `review-mail`, `review-runner`, `review-send`, `review-sync`, `usage`, `world-atlas`, `world-preview`
- In shared files:
  - worlds.ts: everything except `create()`, the new-world terrain rows, the skybox and the performance rows
  - forge.ts: `captureEntrance`
  - main.ts: door routing, opening a world, the review runner
- Seams:
  - `release-codec.ts` and `release.ts` are the published format streamed by Performance's pages: a change keeps every published world readable.
  - Doors, signing, posting and uploads are outward-facing: you prepare them and test with throwaway keys and local relays only; publishing, deploying and the owner's keys stay with the owner through the Forge lead.
  - `library.ts` and `cloud.ts` hold people's saves: never lose, rewrite or silently migrate one.
- Gaps: a versioned asset store, a dependency cook, a per-release validation report.
