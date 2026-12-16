# Forge terrain and environment acceptance checklist

Track the editor, world generator and player together. A passing desktop test is separate from hands-on testing in BitBrowser on Quest 3S.

| Request | Acceptance check |
| --- | --- |
| Editor hands | Arrive with a held item, change tools, open the arch, Explore, then edit again. No item or item input in Edit. Explore obeys both door and level. |
| Shape and paint | Fresh erosion changes height alone. Optional paint exposes rock. Old strokes retain their appearance. Material painting, slope, soil, edge breakup and layering have separate controls. |
| Brush size | Try a fine stroke, a hill, a forest and a stamp larger than the whole world. Check undo, save, reopen, kit and co-op. Reject excessive work before a bad import can stall the headset. |
| Material authoring | Pick a noise thumbnail, set two colors, change contrast and distortion, reverse the preview light, save, copy, import to a different slot and reopen. Check corrupted codes, stamp conflicts and a full library. |
| Layered materials | Build masked marble with independent response maps on the wrist and desktop. Move, hide, duplicate, undo and reload. Compare the sphere with the surface. Share as one material and as a kit, mix onto construction, then test near snow and the shoreline. Try repeated changes while a four-layer bake is pending. |
| Natural terrain | Compare exposed cliffs, sediment, tree clusters and understory. Check the preview sphere after color, texture, relief and finish edits. |
| Water | Keep lake surfaces level and channels downhill. Draw fast loops, climb uphill, drag over a hole, edit below a bank and cross a chunk seam. Mesh, walking and planting must agree. |
| Shore | Check shallow transparency, deep color, reflected sky and cloud, moving foam, river highlights, irregular falls, optional stones, shells and driftwood. Test low motion and submerged views. |
| Weather | Rain, snow, dust, ash and fog should use local effects and audio with the existing wind field. Verify signal on/off, clear, shelter, dive and overview. |
| Decals | Place a crack, stain or stylized splatter on a wall and on terrain. Resize, turn, erase, undo and reopen. No collisions or logic. |
| Reflections | Prefer sky reflections outdoors. Consider author-baked local probes only after a representative indoor GPU comparison. Never render six live views on each frame. |
| Budget | Check recipe bytes, bounded draws, cold load, stroke time and stereo rendering. Measure real frame time on Quest 3S separately. |

## Current evidence

- Run `npm run test:forge`. The cases in `test/coast.test.ts` cover the crossing order, missing ground, seams, large-radius wear, shoreline resampling, presets, co-op patches and visibility of weather.
- Local browser checks included nine overlapping zigzag landscape strokes, a 24 m brush, erosion with paint toggled, a decal erase and undo, an exported and reimported amber material, a PNG stamp and a kit. Returning to the world restored its hash. An item fixture was blocked in Edit, ran in Explore and stopped on returning to Edit.
- View the four terrain samples in Explore. Inspect the waterfall lip and the first metre of each bank. Waterfalls follow the voxel grid and can show a straight edge on a short drop.
- Still to check on hardware are sustained GPU time, comfort, sounds under cover, live multiplayer and wrist interaction. Test paired worlds with a second account before treating cross-device exchange as verified. Public material discovery and indoor reflection probes are future work.
