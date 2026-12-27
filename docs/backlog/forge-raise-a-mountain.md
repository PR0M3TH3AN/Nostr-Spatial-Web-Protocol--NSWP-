# Forge · Raise a mountain and weather it by hand

- **Asked** by Adam on 26 December 2026. "oh and that rock creattion system and the mountain raising sculpting process. I think we need those systems. Or improve the ones we have with some of that stuff."
- **State** · building since 26 December 2026, first in a session of its own (branch `codex/forge-landforms`). The gestures below are the order. Existing [sculpting speed work](forge-sculpting-at-a-real-pace.md) keeps its place.
- **Who** · Forge terrain and performance. Keep the brush and saved result in Forge. Use the kit’s existing input and undo paths. No separate BitPortal control.

## What a builder does

1. I want to go from a flat valley to a ridge with a worn, rocky face while I can still see the whole valley.
2. In the overhead view choose **Mountain**. Point and lift the controller to pull a peak up. Drag sideways to extend a ridge. On a screen, drag to lay the ridge and use the height handle to lift it. Choose **Wear away** and brush one face. Undo the wear in one press.
3. Use the last width and height for the next peak. Offer a linked height by default at landscape scale, with independent height for a deliberate low hill. Keep fine detail available on foot.
4. The footprint, crest and exposed stone should follow the brush. Lowering the hand before release should reduce the peak. Cancel should restore the ground exactly.
5. Reopen the same world on another device and see the same crest, gullies and stones. An agent can specify the path, width, height and wear directly.

## Evidence

At 0:14–0:17 in the supplied tour, a large round brush raises a peak. The panel shows a 55 m radius, 150 m/s and 0.90 falloff during the lift. Around 0:18–0:21 the builder switches to erosion with a 170 m radius, rain and slope settings. The visible rates are control values. The video provides no Quest timing. The proposed hand lift is a VR adaptation.

Forge already has Mountain, Crag, Cliff, Terrace and Talus, plus ridge falloff, exposed rock and erosion. In `sites/forge/src/forge.ts`, `useForm` resets Mountain to 4 m radius and 1.6 m height from `voxel/forms.ts`. On a 320 m or 640 m map, a 55 m radius is eligible for Landscape resolution. Auto normally switches at 64 m unless zoomed far out. A fine stroke caps height at 2 m. Ordinary hydraulic sediment transport runs on release. See `voxel/flow.ts` and the transport job in `forge.ts`.

**Run at 0b0bd60ae** · One additive Mountain dab at the centre of a flat 640 m recipe, seed 1, base 4 m, core 25, noise 60, scale 3000. Apply `landscapeTexture` with the eligible pitch. Sample 21 points across the diameter with `fieldReader`. Results are metres above the base.

| Radius | Requested rise | Sampling | Highest sample |
|---|---|---|---|
| 4 m | 1.6 m | Detail | 1.600 m |
| 55 m | 1.6 m | Landscape, 1 m | 1.600 m |
| 55 m | 22 m | Landscape, 1 m | 18.232 m |
| 64 m | 25.6 m | Landscape, 2 m | 22.765 m |

Every case passed the recipe budget check. The samples matched after a JSON round trip and after repeating the same point six times within the stroke. Repeated pointer events alone cannot make this peak grow. The 40% height suggestion follows the existing preset ratio. It is a starting point to try.

## Done looks like

- [ ] Start on a 640 m map, make a peak with a 55 m footprint radius in one gesture, extend it across a region boundary, and see a crest before release. Preserve the existing fine brush and old worlds.
- [ ] Preview a bounded patch while lifting, always relative to the ground at press time. Commit one stroke on release. The same hand path at different refresh rates should give the same shape.
- [ ] Preview downhill channels and loose stone on just one face. Reuse existing erosion and stored displacements where possible. Check the transition to finished ground, streams, cave roofs and terrain seams. Allow one undo per gesture. Keep any new data temporary until the save owner assigns a format.
- [ ] Compare with the current brush on desk and Quest 3S, including a populated mountain. Check 72 fps, page work under 4 ms per frame, first response under 100 ms and completion within 300 ms of release. Reduce preview resolution under load. Record worst frames and verify the next stroke begins immediately.
