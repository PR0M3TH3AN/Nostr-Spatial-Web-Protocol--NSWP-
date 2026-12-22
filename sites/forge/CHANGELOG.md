# Forge Alpha changes

## Next

- **Forge: natural plants for the jungle floor, and bamboo.** Sword ferns, tufts of long grass and elephant ears, in their real sizes, are under Plant, **Plants**, and clumps of bamboo stand with the trees. They are drawn in the same style as the palms, no two alike, with a few triangles each, so that thousands can cover the ground. The low-poly grass and fern are still there and look as they did. A world with one of the new plants needs a newer Forge, as one with a palm does.
- **Forge: the first jungle plants.** Coconut palms, tree ferns and bananas, in their real sizes, on the Plant tool. Each grows from a few numbers and a seed, so no two stand alike, and height, spread, lean and colour can be changed as on an oak. Near, middle and far they are the same plant. A world with one says it needs a newer Forge when an older one opens it.
- **Forge: far tree pictures have a limit.** However many designs a world holds, the eight most planted have a full picture, the next twelve a small one, and the rest borrow one of their kind: about 22 MiB of graphics memory at most.
- **Forge: far trees look like the trees they are.** A natural oak or pine used to turn into a green low-poly lump in the distance. Now it is a picture of itself, taken from eight sides and three heights, and it stands where the tree stands, with the same wind, light, fog and shadow. In between, the oak keeps its own leaves in place of plain balls. A low-poly tree stays low-poly, with its separate branches, all the way out. Trees close by are exactly as before.
- **Forge: trees you plant now are as tall as real ones.** An oak grows to about 20 metres and a pine to about 28, where both used to be about 5. Taller trees stand farther apart, and in a small world they may rise above the 24 metre building limit. Plant size is now in percent of a real plant. Saved worlds keep every tree as it was; **Real-sized trees in last forest** changes one forest when you want it.
- **Forge: far trees look like the trees they are.** A natural oak or pine used to turn into a green low-poly lump in the distance. Now it is a picture of itself, taken from eight sides and three heights, and it stands where the tree stands, with the same wind, light, fog and shadow. In between, the oak keeps its own leaves in place of plain balls. A low-poly tree stays low-poly all the way out, with separate lumps of leaves in place of one ball. Trees close by are exactly as before.
- **Forests of real-sized trees hold no giants.** Trees in one forest vary less than in the old small ones: oaks up to about 28 m and pines up to about 45 m, instead of 40 and 64. Nothing plants such forests yet, and old forests stay exactly as they are.
- **Forge can open worlds with real-sized trees.** Nothing plants them yet; that comes in the next update. A Forge page opened before this one says it needs a newer Forge instead of showing such a world wrong, and the message now says to reload.
- **Forge: a world that loads in pieces no longer plants everything again after each stroke.** Letting go of the brush there held the picture, on a wooded map for most of a second. Only plants on ground that moved are checked now, as in a world opened whole. The first stroke after new land arrives still plants everything. Every plant ends up exactly where it did before.
- **Forge's test of what slows a frame now also tries drawing the ground last.** After its three places it stands at two more, the fires and a ridge, and draws each four times: as today, twice with the ground after the solid things that hide it, and as today again. The panel says how much graphics time that saves or costs, and every step by itself. Nothing changes in how Forge draws. The test takes about four minutes and is still not offered on a headset.
- **Forge: while you edit in a headset, a panel shows what your hand can press.** The short line and the dot from kit 0.173.2 now show on a panel there too, such as Quest tests. Over the map there is still nothing, before a stroke or during it, nor on a panel that a stroke crosses, and the editor's open menu keeps its own guide line.
- **Forge's test of what slows a frame shows two more times where the browser gives both:** waking up, and the headset's own wait. They are parts of "handing over", not to be added up.
- **Forge's test of what slows a frame can use the last run's load again.** Two runs, say with a setting on and off, are only comparable when both add the same. Before Start, choose **Same load as the last run, to compare two runs**. If Forge, the map or the headset has changed since, it says which, and finds a new load.
- **The Empty room test says why it can't tell, where running it again won't help.** Either the layers were too light, or the browser had too little time left. It used to say "Run it again" for both.
- **Forge: a third Quest test, Empty room, to compare two browsers.** One press opens a page with a single cube and none of Forge in it. A load grows in steps: the page's own work, then see-through layers, then the work again on top of half those layers. After about two minutes a panel says in large words what this browser needs for itself in a frame and how much page work it carried before pictures came late, and whether page work and graphics overlap or take turns. It works in every headset browser, sends nothing, and its rules let it ask no address for anything. The result stays on the page after VR. Not yet tried on a Quest.
- **Forge: the Quest tests panel is easier to read.** Under **What is sent**, the headset's figures stand one under the other. A result with those figures says what "marked as a test" means: a real run, kept out of BitPulse's averages. While you sculpt, the panel hangs on the right, and the frame-rate box steps aside while you read it or the result. No line begins with a dot, and a version nobody gave is left out.
- **Forge: typing on the headset's keyboard no longer sculpts.** While the headset's own keyboard or menu is in front of Forge, no trigger, grip or button reaches the map, and the key still held as it closes does nothing until it is let go. A stroke under way ends where it was. Forge now follows the kit's own rule in every place it reads a controller.
- **Forge: the Quest tests panel comes up by itself only where it's wanted.** It stands in front of you in VR on a device where these tests have been used, or that had a saved Forge world before this change. Everyone else finds **Quest tests** under Travel and Worlds.
- **Forge has a new test for finding out what slows a frame, not yet offered on a headset.** It measures three places on the 640 m Bellwater four times each: as it is, with 3 ms more page work, with about 3 ms more graphics, and as it is again. Whatever makes a frame longer is where its time goes. For now it shows only in a made-up headset, and its result can be saved but not sent.
- **Forge: letting go of the brush no longer plants a big wooded map again.** After each stroke, Forge checks which plants stand on ground that moved. It could only remember 63,488 heights for that, and Lantern Tarn needs 71,498, so there every stroke, however small, planted the whole map again and held up the picture for about half a second. In a made-up headset on a laptop, the finished ground now shows about 160 ms after letting go, where it took about 660. Now a stroke only looks at the plants near it, the first one after opening a saved map included. Not yet tried on a Quest.
- **Forge: the speed test says how hard the headset worked.** In BitBrowser on a Quest, both speed tests now ask the browser for graphics and processor use, the graphics chip's clock and time, free memory, heat, battery and frames shown again, over the whole test. The figures stand with the result before Send, and go only with that press. No real headset has sent them before, so for now a report that has them goes marked as a test, and the panel says so. The Quest's own browser doesn't tell pages this, and nothing is estimated.
- **Forge: a floor laid level with the ground is whole.** The ground showed through it in stripes that moved as you moved your head. The ground is now drawn a hair further off than what lies on it: little enough that a floor 10 mm under the ground stays hidden from 56 m.

- **Forge: the ground keeps up with your hand on maps with water.** Each time the ground was redrawn under a moving brush, every stream and tarn on the map was cut into it again, wherever the brush was: on Lantern Tarn that was most of the wait, and it grew with the length of the stroke. Now only the 32 m squares under the brush are cut again, and a long stroke is worked out from the segments near each spot instead of from all of it. The ground is the same to the millimetre, while you draw and when you let go. Not yet timed on a Quest.

- **Forge: Quest tests, one press each.** In VR, a **Quest tests** panel comes up straight in front of you, with both tests as large buttons. **Quest tests** is also a row in Travel and in Worlds. **Speed test · 4 minutes** keeps your current edit and opens Bellwater 640 m, where the same panel holds Start, your result, what would be sent in large words, and Send; nothing goes until you press Send. **Sculpting · 4 minutes** opens Lantern Tarn on the table with Raise chosen and the performance monitor on, and sends nothing. What to do stands on a panel in front of you, and so does the result: for sculpting, the lowest frame rate, how far the ground ran behind the hand and how long it took to finish after letting go, shortest and longest; for both, the browser with its version, the headset if the browser names it, the day and Forge's build, and whether that browser can tell how hard the headset is working and a **Back to Forge** button. No address to type and nothing to find in Settings. Not yet tried on a Quest.

- **One speed test in Forge, and a Send button.** Bellwater's nine views and "this map" now work the same way: run it, get the answer first, then save it or press **Send to BitPulse**. Nothing is sent without that press. The end of the nine views says the answer instead of pointing at a file, and the 30-second sample no longer sits beside it. Where the browser doesn't report the refresh rate, it is worked out from the frame times and marked so. This replaces **Run & send** and **Compare locally**
- **Forge's speed tests ask the headset for 72 Hz**, the rate the answer is about, and put the old rate back afterwards. If the headset stays at another rate, the answer names it: at 90 Hz, slightly late frames drop a world to 45 FPS that would hold 72
- **Forge's speed tests time every frame from its own start**, not from the end of drawing, and say how many frames were held for one, two, three, and four or more refreshes. The app's own time now includes the kit's hands, panels, doors and people, so it reads a little higher than in earlier results. BitBrowser doesn't tell a page the refresh rate, so where the frames don't show it either, they are counted against the 72 Hz it asks the Quest 3 and 3S for, and the result says that isn't confirmed. The result also names the browser, the headset and the day, how long you had been in VR and which speed test of the visit it was, and what the page asked the browser for in softer edges and edge smoothing. All of it is shown before you press Send. The answer says whose clock gave the graphics time, BitBrowser's or the page's.
- **Forge performance tests answer only for a real headset.** A run in a made-up headset, whose frame rate the computer sets, no longer says "Smooth: no". It says what a frame costs there: "The most a frame costs is 11.7 ms of Forge's own work in tower and 13.9 ms of graphics in falls." And when several views run at the same rate, the answer names the one that costs most, not the one a hair slower.
- **Forge: pressing Save sends it at once.** Saving a checkpoint or your goals reaches your account straight away, however soon after the last one. The kit now sends a world's other saves at most every five minutes, and without this a second press would have said "Saved on this device only."

- **Forge performance tests: one readout you can compare.** **Test this map locally** and **Quest 3S · Compare locally** now run at full detail for their whole length, whatever the frame governor had lowered (and give it back afterwards), so every run of a map, on a headset or a laptop, measures the same thing. Test this map settles for 3 s, then measures 30 s, and shows whether it held 72 and, if not, whether graphics or the app's own work held it back; then FPS, p95, peak, the app's own work per frame and GPU time (or that the browser doesn't report it, as on a Quest; a headset test therefore also marks its start, end and result on the console, for reading against the headset's own log); then draws, triangles, eyes, Hz, the held level, the build, the map and the kind of session. It can now also save a JSON file. Compare locally shows the same answer, the worst view and one row per view (FPS, p95, peak, work, GPU) on the wrist, so a screenshot carries the numbers, and its saved file adds the same readout beside the older fields. Both files use the shape agreed with BitPulse (`forge-readout` v1). Nothing is sent.

- **Forge says which map a headset visit was on.** In a browser that keeps a test log (BitBrowser), the page's title, the kit's meter and one console line name Forge's own example maps and the build, stretch by stretch when several are opened. Any other world, and an example once edited, is only "own world". Other browsers see no change.

- **Forge zoomed out.** With a whole 640 m map on the table, terrain detail stays under the brush instead of in rings out to 160 m, and unedited overview patches use 16 m spacing. With the default brush, Bellwater 640 builds 568 terrain patches instead of 630, and Lantern Tarn 123 instead of 163.

- **Forge headset editing.** Keep the brush and hands readable over water. Short pointer guides appear near visible menu panels and the wrist keyboard, leaving the open workspace clear.

- **Forge construction.** Select a room to fit individual windows and passages, project or recess a bay, add a connected wing and switch architectural kits. Open Lantern Tarn · Builders from My Worlds for a local 640 m comparison.

- **Forge sculpting.** Broad surface brushes and long drags use a projected terrain estimate. Save and reopen larger histories without flattening earlier edits. Full-detail volume cuts keep their safety limits.

- **Frame pacing.** If the hidden sign-in page stays silent for ten seconds, Forge checks it again without reloading it during editing or play. Press the sign-in control to request a fresh load. The [saved-map trial](benchmark.md#test-the-open-map) measures the authored entrance and can also repeat the original Explore camera.

- **Buildings.** Set a roof shape and rise on a room, including a traced outline. Restyle all connected rooms at once. Retain existing window sizes across kit changes. The new overrides require format 10.
- **Roads.** In Paint choose Roads and Pick existing road. Tap a route, change its width, pavement, footways or markings, then apply. New dirt and cobble selections start without lane paint.
- **Terrain.** Soften peaks adjusts the effective noise of new landscape-scale lifts and digs. Switch it off for jagged formations. Generated landscapes use regional haze, clouds, terrain blending, sheltered planting and editable rocks on steep rivers.
- **Lighting.** Author up to 24 lights per 128 m region and 64 in a 640 m world. Smaller worlds support 24 total. Four real point lights remain active at most. Ground baking isolates its render target, covers the extended height range and keeps cave pages live.
- **Performance.** Run a 30-second local BitPulse test on the open map in Settings or through a performance sign. No map data is sent. The official Bellwater comparison stays separate.

- **Reshape generated terrain.** Choose Heightmap curve in My Worlds when starting a landscape, or Heightmap under Terrain in Overview on a local generated map. Drag a point or select it on your wrist and adjust Height. Original selects the input elevation. Use Vertical scale for the whole range, Terraces for stepped slopes, and Sea level for the shoreline.
- **Edit one area.** Choose Paint new region, drag across the ground and finish painting. Amber shows the feathered selection. Edit its curve and choose Apply. Next cycles through saved regions and the whole map. Remove region restores the layer underneath. Reset curve straightens the selected curve. Discard or close to leave the preview without applying it.
- **Preview and undo.** The lightweight preview shows the base, broad lifts and sea. Apply restores detailed geometry, adjusts supported generated waterways and rechecks vegetation. Fine voxel edits and manually positioned objects keep their authored coordinates. Inspect them after a large height change. Each Apply is one undo step. Editing the shared base of an atlas or co-op session is unavailable.

- **Regional landscapes.** My Worlds → Terrain now offers Sandstone canyon, Rocky Mountains, Scottish Highlands and Appalachians. Each starts with 60% hydraulic erosion, automatic rivers and biome plants. Adjust these independently on all twelve heightmaps. Preview the channels and tree cover before creating a world. Erosion shapes the starting ground once. Water marks and plants remain editable. Where the water tool cannot follow a downhill route, try a different seed or lower Relief.

- **Generate a landscape.** In My Worlds choose a size and open Terrain. Try Alpine mountains, River valley, Desert dunes, Badlands, Mesas, Volcanic island, Archipelago or Glacial fjords. Adjust Relief and Roughness, tap the shaded preview to shuffle the seed, then choose Create. New from seed recreates a landscape with the same settings. Sculpt, paint and save it like any other world. The generated base uses no stroke budget.

- **Walk to the next district.** In a saved local atlas or a linked public atlas, approach an open edge in Explore. Forge prepares the adjoining ground and preserves your direction when you cross. Save your changes first. Use Worlds if the way is blocked.
- **Mountain shelter.** Ferry Inn now has a second building high on a ridge. Select a plain room or closed floor, choose Clip corner and drag a coral handle. Drag a blue midpoint to move a wall. The shelter, its foundation and its light remain editable.
- **Lighting preview.** The probe readout shows the lit sample count and worker time. Walls and floors restrict how the preview blends light across rooms.

- **Shape an island.** On a 320 m or 640 m map, choose Raise or Lower and increase the brush radius to at least 16 m. Cycle Auto, Landscape and Detail to see the sample spacing. Auto uses Landscape for wide brushes at overview scale or radii of 64 m and up. The stroke keeps its spacing when you zoom in. Use Detail for local work. The new vertical range for these landscapes is −128 m to +384 m.
- **Ferry Inn.** In My Worlds choose **Ferry Inn · Edit 640 m**. Select a rectangular room to add an upper floor and stairs. In Preview try Light probes, Light resolution or Probe validity. Compare Direct only and Diffuse bounce, change spacing, freeze or step through updates. This lighting experiment stays local to the preview.
- **District travel.** Travel still opens a published neighbour at its spawn. During atlas edits Forge can reuse files whose bytes remain unchanged. Keep an earlier copy for older editors before saving a landscape stroke or an upper floor.

- **Raise or lower, and Dig.** Raise and Lower are one tool: switch direction beside it, as Erode switches pattern. Lower pushes the surface down without cutting under it. Dig cuts a sphere out where the brush is, for tunnels and caves.
- **Sliders with arrows.** Bigger and smaller brush, wall height, thickness, path width, the brush profile, lamp power, range and placement height, snow line, moisture, paint softness, wind, water level, skybox size and turn, and sign turn and tilt are sliders. Every slider on the property sheet, the material colours and the wrist has a step arrow at each end.
- **Sculpting without waiting.** Start the next terrain stroke while the last one is still building. It joins the queue instead of showing "Finishing the ground". Loading neighbouring regions and sediment moves still wait their turn. Wide sphere brushes on 320 m and 640 m maps preview on the detailed tiles while you drag.

- **Baked ground (test).** **World Settings → Baked ground (test)** draws each 32 m area of natural ground once from above and then reads that colour on flat ground instead of working out the layers every frame. Every area bakes at 25 cm and the nine nearest at 6.25 cm. Steep ground, caves and areas you just edited stay live until they bake again. The switch stays on this device and is off by default. Run BitPulse once with it off and once with it on to compare frame times.
- **Ground layer sets.** In **Materials → Ground layers**, choose **+ New set** for up to three extra sets of slope angles, stone, snow line and cover, earth and rock colours. Paint a set with **Paint → Paint ground layers**. **Restore world rules** paints the world's own rules back, and **Edge fade** softens the brush. Rock, soil and turf you paint inside a set take that set's colours. Where two sets meet directly, the change happens at the midpoint, with the ground's own noise breaking up the edge.
- **World format.** A world states the format it needs once it uses ground layer sets, and editors refuse a newer format by name. See [World format](storage.md#world-format).
- **One material editor.** Walls, rooms, floors, paths, roads, sidewalks, ground paint and water show their material with **Edit in material editor**, and a selected brush can remove its own colour and surface. The editor says what else shares the material and returns to the tool or selection. Road materials open on **Road pattern**: a top-down preview with pattern, repeat size, turn, strength and lane paint. Grass, soil and rock open **Ground layers**, a chart of which material the natural ground takes at each slope and height, with the rock, earth, fade and snow-line controls beside it.
- **Editor detail.** Panning and zooming now move the detailed area across a map without requiring a brush. Both eyes share one level of detail. The renderer keeps objects visible to either eye.
- **VR editing.** Walk and turn with the sticks while editing on foot. Change brush size on the wrist. Each hand keeps its guide just outside the palette.
- **World storage.** Spatial releases can load scenery layers and Studio versions independently. Local districts extend a 640 m landscape. An optional public atlas connects individually published districts.
- **Performance.** Distant terrain, buildings and forests need fewer draws. [Compare changes locally](benchmark.md) on the Bellwater 640 m route.

- **Streaming performance.** Forge stages terrain buffers over multiple frames. Local 640 m diagnostics separate installation time from background work.
- **Larger scenes.** Regional limits let 640 m worlds carry more independent buildings, plants, lights, Studio copies and decorative emitters. Bellwater exercises the new limits along the eastern road.
- **Regional publishing.** For more than eight spatial files, the signed release lists verified directories. Forge reads nearby directories as needed and reuses unchanged files and directories when sharing an edit.

- **Spatial worlds.** Try the 640 m Bellwater route, edit across page boundaries, and inspect local BitPulse measurements. New spatial releases group terrain and scenery into verified Blossom files. See [storage and compatibility](storage.md#streaming-public-terrain).
- **Preview.** The top bar and wrist offer game lighting, neutral lighting and a colour-coded LOD wireframe. The former Editor panel is under Preview → Properties.

- **Larger editable worlds.** Choose 320 m for a new map or edit Bellwater Pass. The terrain worker follows the viewer and brush. Terrain swaps preserve the previous surface until replacements are ready. Save cards illustrate local recipes without uploading new images.
- **Atmosphere and effects.** Preview sky and fog on the editing table. Tune fog independently of rain or snow. Fire supports more particles and painted sources within a shared budget.
- **Wrist palette.** The palette opens on entry with a contextual pointing ray, trigger drag for sliders and compact text entry.

- **Dense forests.** Paint across the entire editable area. Adjust Forest edge for gradual transitions. Near trees facing the viewer get priority for detail, distant trees use simpler crowns and the renderer checks both eyes before skipping instances. The placement limits are now 3,072 trees and 16,384 ground-cover patches.
- **Terrain transitions.** Smooth repairs isolated spikes and pits. Water follows bank heights more closely after edits. River rocks vary in silhouette, size and grouping and stay individually editable.
- **Roads, paint and rooms.** Overlapping materials and road shoulders blend with their surroundings. Ground blend grades the soil around a room and follows it when moved.

- **Water junctions.** Overlapping waterfalls share a surface across brush strokes. Steep reaches taper into a wider shoulder and smooth abrupt changes in the riverbed before meshing and collision.
- **Split Falls.** Paint streams over existing water, choose Silk, Braid or Torrent, and edit individual river rocks. Desktop and wrist controls share the same tools. River foam and edge shading now stay near the channel when a waterfall enters the sea.

- **Waterfalls.** Streams accelerate down steep slopes and meet ponds without a seam. Falling ribbons, splash fans and mist appear on steep stretches and at impacts. Raise or dig the banks to shape the channel. A stroke down its middle adjusts the water more gently than the terrain.
- **Brush previews.** Desktop uses spherical cursors like VR, including for land, water and planting. Height and volume sculpting still use their own falloff rules.

- **Welcome.** Forge introduces BitBrowser on first desktop sign-in. Phones show desktop and VR guidance before opening the editor. Headsets and playable world links skip the introduction.

- **Sculpting.** The terrain worker now reuses unchanged edits for every brush and narrows long height strokes to the sections reaching each chunk. Undo, new branches and updated rivers still use the original stroke order. World dimensions and save limits remain unchanged.

- **Visibility.** Terrain uses worker-calculated surface bounds. Plants and opaque Studio instances share one visible draw prefix across both eyes. A turn restores the rest without changing collision, ambient sounds or shadow casters.

- **Valve lighting.** Brass picks up the local lamp, daylight, fire and reflection probe in any world. Fixed mounts shade nearby surfaces. Moving valves leave no baked shadow behind.

- **Woodland Dive.** The return door, Mira and her interaction area stay rooted when you descend the bank. Walk through foliage, around solid trunks and past fading tree detail. Steep channels shape their bed and blend whitewater into the pond.
- **Game controls.** [HUD shortcuts](../../docs/forge-game-hud.md) follow the world's page titles. The item bar fits small screens, leaves the Bag closed on selection and keeps its permission checks. Raise your wrist for Game guidance in VR.

- **Studio selections and grips.** [Move several elements](kits.md#move-and-combine-selections) in a single edit, weld vertices at their center or the last point, and use both hands to move, turn and resize one part. A continuous gesture takes one undo step.

- **Studio mesh editing.** Pick faces, edges or vertices on a box or plane. Drag with a mouse or trigger, step along an axis, extrude, inset, bevel a cap, cut a loop, flip a normal or remove a face. [Mesh controls](kits.md#shape-a-mesh) share the same recipe across drafts, co-op placements and exports.

- **Loose Studio props.** Carry a single placed lantern, float it or choose a burn time in Rigging. Keep other copies fixed. Co-op edits preserve the model's grip and players share the moving prop. Explore keeps notifications clear of the pickup prompt even without a custom game HUD.

- **Studio grips.** Choose a part as a handle for the Woodland lantern, preview either controller and carry that choice through private drafts and reviewed item publication. Existing items stay place-only.

- **Projectile receivers.** Item presses reach crates, impacts can toggle machinery and Rigging controls each crate’s response. The orange Pump House crate starts the lift.

- **Automatic detail.** Distant terrain, vegetation, building trim, placed Studio models and shoreline scatter draw fewer triangles. Road, water and material shaders filter fine detail. Both eyes share the same geometry and walking, picking and saving keep full-resolution data.

- **Oak Grove.** Compare Low-poly, Painterly and Realistic oaks in Worlds. Adjust branching and leaf cover, share a design in Kits and keep individual specimens independent. Automatic detail levels follow the viewer and tabletop scale. Existing oak designs retain Classic.

- **Plants.** Design shared oak, pine, fern and grass forms. Pull individual plants out of a forest and adjust them independently, including tree roots.
- **Roads.** Paint terrain-following streets, footways and centre lines. Customize five road finishes with the existing material tools and share them in kits.
- **Studio.** Review a Woodland lantern before asking BitLogin to publish the model as a public placed item. Local and private saves remain separate.

- **Wrist workspace.** The default VR editor shares the desktop toolbar, grouped icons and right-hand inspector. Select tools directly and adjust sliders without leaving the workspace.

- **Editor controls.** Escape returns to Forge from Explore. Edit with the wrist tool rail and sliders, change brush size with A and X, and set visitor permissions in World Settings. Sky and weather have direct controls.
- **Recovery.** Device saves can spill to IndexedDB. Worlds offers a local file backup and import. Account saves confirm relay readback. Linked worlds wait for the opening action.
- **Woodland lantern.** Save and reopen a private Studio draft through BitLogin and place versioned copies in a world.

- **[Studio workbench](kits.md#studio-workbench).** Build and edit the Woodland lantern in a separate preview on the desktop or wrist, save an editable draft in this browser, and download a checked GLB on desktop. The world recipe stays unchanged.

- **[Layered materials](kits.md#layered-materials).** Compose up to four layers per solid surface. Shape color with gradient stops and mask the result. Give bump, roughness, specular and sky reflection separate noise patterns. Save one material or share the entire kit.

- **Material library.** Preview a procedural finish on a sphere, select a pattern and gradient, save it locally and share its compact code. See [Make and share a material](kits.md#make-and-share-a-material).
- **Sculpt and play.** New erosion starts with painting off. Set larger brush radii and tune natural slope blending. Editor mode stows portable items. Explore respects visitor policy.
- **Land and water.** New ponds and rivers shape supporting beds. Adjust clarity, shore foam and optional debris. Choose signal-controlled weather or add surface decals. See the [creation checklist](creation-checklist.md).

- **Water, materials and daylight.** Tune lake and river waves separately, paint shores and beds by water depth, customize material colors and relief, and share the settings in a kit. Walk to preview moving clouds, dawn, dusk, haze and optional cached sun shadows. [Environment controls](kits.md#environment-controls).

- **Terrain materials and paint.** Highlands, Badlands and Moraine add swappable stone, soil, ground and accent slots, dampness and snow lines. New paint follows the touched surface with a soft edge. Terrain workers bake local shading and update paint without rebuilding the mesh.
- **Landforms and weather.** Raise and Dig offer ten landforms. Erode gains Hydraulic, Thermal, Wind, Rain shadow, Frost and Watershed. These run once on release and save the result for replay. Mix and share can carry one sculpt or erosion brush and one paint brush alongside the palette. See [Geological terrain](kits.md#geological-terrain).

- **Desktop workspace.** A left tool rail, top controls and right properties panel share the canvas. XYZ follows the view in the lower right or above the VR arch. The 1.8 m figure stays at the edge. The editor door now shows the blank gray workspace.

- **VR editor.** The wrist groups large tools by task and shares its outline icons with the desktop toolbar. Drawing tools dismiss the tray when selected. Reopen it for settings or go straight back to all tools.
- **Airlock.** Forge frames the miniature before the editor doors open and keeps it in place as the chamber drops away. Published game spawns are unchanged.

- **Desktop feedback inbox.** The configured full BitLogin account can start in a fresh headset with no pairing link. When Messages is allowed, the editor opens the sealed address and saves it privately. Forget persists across devices. Sending still needs confirmation.

- **Overview.** Blank arrivals show an editable tabletop with a 1.8 m scale figure and XYZ axes. Preset doors and floating shortcut signs have been removed. The wrist groups settings under the relevant tool.
- **Feedback.** B finishes a drawing and Y undoes a stroke. Review the colour, dictate, type or keep a drawing alone. A trusted review inbox now follows the signed-in account. Sending remains a separate confirmation.

- **Forge private reviews.** Sync a selected spatial comment through BitLogin and restore it on the same revision. Send one reviewed drawing to a paired Nostr inbox with a separate confirmation.

- **Forge spatial comments.** Pin a spot or draw on an editable revision. Keep notes on this device and download the selected note with its view and coordinates. Play, world saves and door images omit the review layer.

- **Headset arrival.** Controller input attaches before the recipe loads, including immediate immersive crossings. Turn your wrist to reach Forge tools and My Worlds. The editor door now previews the editable Emberwick village.

- **Public game files.** Keep small worlds inline or sign a compact index after verifying the public terrain and studio files saved through BitLogin. Browsing skips file downloads. Opening checks the exact recipe and HUD. Woodland Dive is the first local release test.

- **Forge play tools.** Draw invisible barriers, trigger sounds and music, connect levels with doors or Director signals, and speak to local guides. The editor has its own inspector and map controls. Forge serves the kit’s isolated item runner and honors the creator’s item policy.

- **Forge discovery and controls.** Start blank, recover local drafts and browse verified #forge posts, official worlds and rated doors. Edit or visit from My Worlds. Place signs and wire buttons to local Director signals.

- **Forge entrances and ground attachment.** Place and turn a group of eight in Entities, then test the arrival. A reviewed world can use its saved entrance. Trees, ground cover and new free-standing lights follow sculpted terrain while buildings keep their elevations.

- **Returning makers and visitors.** Continue your world or start new on arrival. A blocked saved entrance falls back to a checked landing and shows the problem when editing.
