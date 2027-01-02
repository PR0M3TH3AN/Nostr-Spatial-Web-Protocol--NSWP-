# Hand Lab

This local fixture uses the Kit's Three.js input, Presence and glove presenter without joining a room. It stores no skin preference. The tools and scanner bindings are local to this fixture.

Build with `node sites/hands/build.mjs` from a repository with its dependencies installed and `@nswp/core` built. Serve `sites/hands/dist` as a static site on localhost. For example, outside the test lock run `python3 -m http.server 4148 --bind 127.0.0.1 --directory sites/hands/dist` and visit [the local room](http://127.0.0.1:4148/).

| Task | Desktop | Quest controllers |
| --- | --- | --- |
| Change tool | 1 lamp, 2 scanner, 3 rifle | A or X |
| Change glove | G or the glove selector | B or Y |
| Aim | Drag to look, R or right-click to raise | Point the primary controller |
| Use | Click or F | Primary trigger |
| Swap hands | X | Squeeze near the rear grip, or anywhere near the lamp |
| Rifle support | E to toggle | Hold a squeeze at the fore-end |
| Scanner latch | F runs the clip, C interrupts | Squeeze at the latch during the middle of the clip |

Try changing gloves halfway through the scanner animation. Swapping hands releases support. The moving latch can break contact without cancelling the lid's motion. To inspect controller help in VR, raise the **free** controller in front of your eyes, pause, then extend it again. The Controls panel lets you choose near, distance-only, always, or off before entry. Sleeves are desktop-only.

**B** toggles the presenter for a baseline comparison. **D** displays sampled frame intervals and draw counts. **H** hides the controls. The read-only function `window.handBench()` returns the current item, side, matrix, contact, selected and loaded gloves, controller labels and frame data. The gap is controller-to-anchor distance in millimetres, not a fingertip fit measurement. Samples cover the most recent 720 frame intervals since changing baseline or entering or leaving VR. This fixture does not measure GPU time.

For a sealed stereo regression on a machine with Chrome, run `BITBLOCKS_HEAVY_LOCK=$HOME/.cache/bitblocks-quick.lock sh scripts/heavy.sh node sites/hands/xr.mjs` after building. The trial supplies the fixture from disk and uses IWER to drive controller presses. It writes pictures under `.shots/kit-hand-xr` or the directory in `SHOTS`. Inspect both eyes and repeat on hardware before making a judgement about physical fit, tracking or headset comfort.
