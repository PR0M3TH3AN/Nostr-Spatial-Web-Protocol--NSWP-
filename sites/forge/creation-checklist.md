# Forge terrain and environment acceptance checklist

Track the editor, world generator and player together. A passing desktop test is separate from hands-on testing in BitBrowser on Quest 3S.

| Request | Acceptance check |
| --- | --- |
| Woodland Dive | Descend the spring while looking back at Mira and the return gate. Check the talk target, voice and crossing from both heights. Walk into trunks and through leaves, then back up slowly. Watch for shimmer in either eye during the 320 ms tree fade. Up to four trees overlap at once. Teleports and overview changes can switch immediately. |
| Waterfall | Watch the banks and mouth up close, including after a long wait. Look for stretched foam, dry gaps or a floating lip. Compare a level lake and a steep river. |
| Game HUD | Tap every page in both phone orientations. Use the desktop page keys and select an allowed item twice to equip and stow it. Repeat on the headset through Game. Check refused items, typing, and the arch. |
| Editor hands | Arrive with a held item, change tools, open the arch, Explore, then edit again. No item or item input in Edit. Explore obeys both door and level. |
| Studio grips | Enable handheld placement, try both controllers, roll a wrist, switch hands and return to the stand. Confirm the handle stays in the palm, the lamp remains upright and no preview or item actions follow you into the editor. Reopen a private draft on desktop and check the grip before publication. |
| Shape and paint | Fresh erosion changes height alone. Optional paint exposes rock. Old strokes retain their appearance. Material painting, slope, soil, edge breakup and layering have separate controls. |
| Brush size | Try a fine stroke, a hill, a forest and a stamp larger than the whole world. Check undo, save, reopen, kit and co-op. Reject excessive work before a bad import can stall the headset. |
| Material authoring | Pick a noise thumbnail, set two colors, change contrast and distortion, reverse the preview light, save, copy, import to a different slot and reopen. Check corrupted codes, stamp conflicts and a full library. |
| Layered materials | Build masked marble with independent response maps on the wrist and desktop. Move, hide, duplicate, undo and reload. Compare the sphere with the surface. Share as one material and as a kit, mix onto construction, then test near snow and the shoreline. Try repeated changes while a four-layer bake is pending. |
| Natural terrain | Compare exposed cliffs, sediment, tree clusters and understory. Check the preview sphere after color, texture, relief and finish edits. |
| Water | Keep lake surfaces level and channels downhill. Draw fast loops, climb uphill, drag over a hole, edit below a bank and cross a chunk seam. Mesh, walking and planting must agree. |
| Shore | Check shallow transparency, deep color, reflected sky and cloud, moving foam, river highlights, irregular falls, optional stones, shells and driftwood. Test low motion and submerged views. |
| Weather | Rain, snow, dust, ash and fog should use local effects and audio with the existing wind field. Verify signal on/off, clear, shelter, dive and overview. |
| Decals | Place a crack, stain or stylized splatter on a wall and on terrain. Resize, turn, erase, undo and reopen. No collisions or logic. |
| Reflections | Prefer sky reflections outdoors. In the Pump House check that one local probe updates one face at a time, finishes after six faces and stays cached. Never render six live views on each frame. |
| Budget | Check recipe bytes, bounded draws, cold load, stroke time and stereo rendering. Measure real frame time on Quest 3S separately. |

## Stereo scene comparison

After building Forge, run `npm run trial -- trials/forge.mjs --budget` from the repository root. Add `--vulkan` for the local GPU path. This uses sealed browser contexts with two simulated eyes. The test samples the table and Explore with the monitor off and on. It checks that the monitor remains inexpensive, the world hash stays fixed, and plants gain detail at ground level while distant instances stay cheap.

At `e62a231d` the local Vulkan run measured the following scene submissions with the monitor off. Values include both eyes. Terrain savings compare selected terrain geometry to the full terrain before frustum culling.

| Scene | Table calls / triangles | Ground calls / triangles | Terrain saved at ground |
| --- | ---: | ---: | ---: |
| Blank | 144 / 83,902 | 68 / 73,866 | 45% |
| Oak Grove | 162 / 103,090 | 94 / 123,574 | 45% |
| Woodland Dive | 216 / 168,210 | 162 / 251,806 | 48% |

The visibility pass on the same sealed stereo route reduced Woodland Dive on foot from 164 calls / 256,382 triangles at 7ff87a44 to 154 / 202,874, with 205 of 424 eligible instance slots selected. The table used 202 / 165,922. Oak Grove on foot used 90 / 114,994. The trial reports visibility separately from the monitor's pre-culling LOD counts. Check both edges of the visor while turning, wind, shadows behind the player and live sculpt previews. A different pose or different particles can change these figures.

The monitor added two calls and four triangles at each pose. This measures submission counts only. The table in Woodland Dive is the first place to inspect draw calls. On foot, check foliage overdraw and nearby plant meshes. Never use the emulated refresh rate as a hardware result.

On Quest 3S use one BitBrowser build at 72 Hz. Record headset and browser versions, resolution and detail mode. Let the headset warm up. Visit the same three scenes, fit the table, shrink and enlarge it, walk the same route, sculpt, undo and reopen. Repeat with the monitor on. Compare native missed frames and GPU time against the 13.9 ms frame interval. Check both cold and warm runs and record stalls separately.

## Current evidence

- Run `npm run test:forge`. The cases in `test/coast.test.ts` cover the crossing order, missing ground, seams, large-radius wear, shoreline resampling, presets, co-op patches and visibility of weather.
- Local browser checks included nine overlapping zigzag landscape strokes, a 24 m brush, erosion with paint toggled, a decal erase and undo, an exported and reimported amber material, a PNG stamp and a kit. Returning to the world restored its hash. An item fixture was blocked in Edit, ran in Explore and stopped on returning to Edit.
- View the four terrain samples in Explore. Inspect the waterfall lip and the first metre of each bank. Waterfalls follow the voxel grid and can show a straight edge on a short drop.
- Still to check on hardware are sustained GPU time, comfort, sounds under cover, live multiplayer and wrist interaction. Test paired worlds with a second account before treating cross-device exchange as verified. Public material discovery and multiple indoor probes are future work.

## Dense forest check

In the built Split Falls recipe, replace forest marks with a single forest mark centred at [0, 0, 0], radius 48,000 mm and fringe 15. In simulated stereo Explore, teleport to (12, 14) m with eye height 1.6 m. Look level, wait 18 frames per heading, then read the scene draw and visibility counters.

| Heading | Both eyes, calls | Both eyes, triangles | Selected / eligible instances |
| --- | ---: | ---: | ---: |
| 0° | 156 | 221,196 | 506 / 1,705 |
| 180° | 68 | 120,006 | 279 / 1,709 |

These local Vulkan measurements include the scene, not just trees. They compare headings with different scenery. For a controlled test, see [forest coverage](test/forest-coverage.test.ts) for a 1,024-tree grove with 4,096 ground-cover patches. On Quest 3S, repeat the turns, walk through the canopy and paint while monitoring frame time, dropped frames and memory after warm-up. Check the 13.9 ms frame budget at 72 Hz and watch for stalls during detail changes.
