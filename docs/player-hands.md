# Local first-person hands

The optional `nswp-sdk/own-hands` entry draws the local player's hands. See [Hand Lab](../sites/hands/README.md) for a working page and a sealed stereo test. The three looks are local assets. No protocol, identity, public avatar, signed item or saved Forge recipe changes.

## Add to a Three.js world

Copy `packages/sdk/assets/own-hands/` alongside the world as `gloves/`, including its notices. Keep the existing blue controller art. Use the same rig and camera as the world's input and Presence.

```ts
import { createPlayerHands } from "nswp-sdk/own-hands";

const hands = createPlayerHands({
  rig, camera, at: new URL("./gloves/", location.href).href,
  inXR: () => renderer.xr.isPresenting,
  motion: () => controls.theme.motion,
});

function frame(seconds: number, id: number) {
  input.update(seconds);
  presence.update(seconds);
  // Place world props and advance item clips here.
  hands.present(undefined, seconds, id);
  renderer.render(scene, camera);
}
```

One presenter owns the rig. Call `dispose()` when retiring it. With the shared world wrapper, provide the `playerHands` factory instead, as Forge does in `sites/forge/src/player-hands.ts`. The wrapper already calls `present`. Art loads on demand. The normal controller stays available if the glove cannot load. Switch back with `hands.enabled = false`.

* Passing `undefined` follows Presence and the current Bag item, or the world's active `hands.bind(() => held)` callback. Release that binding on drop. Explicit `null` means free hands. Free desktop hands are hidden.
* The item owns its placement and game clock. Grips use item-local metres. A named moving contact follows its node after animation. Pass its normalized progress on the presented item for exact timing. Use `playContact` for a short local gesture with duration in seconds. Cancel on interruption. Only game code decides when a use takes effect.
* Give `holdOwn` explicit `contacts` under the item for moving parts, support and optional hand transfer. If a grabbable already controls the primary transform, register `actions.contactsFor(side, model, {support})` and release on drop. A squeeze within 45 mm engages, with a 75 mm release boundary and 60 ms grace. Inspect `actions.role` to request support. The physical controller stays authoritative.
* Choose `near`, `distance`, `always` or `never` for controller help. Use `hands.labels(side)` for label visibility. Optical input keeps its existing tracking presentation. The gloves here are for controllers and desktop items.
* In Forge use **First-person hands**, **Gloves**, **Controller help** and **Sleeves on desktop**. The preferences belong to this device. X10 starts in leather gloves with sleeves off.

## Measure on the headset

Keep the same device, scene, pose and graphics settings. Warm each view first, then compare hands off and on in both orders. Check far hands, one guide, both guides, two grips, a moving part, release, tracking loss, menu and return. Record frame intervals, frames missed, draw calls and triangles. At 72 Hz the whole world has 13.89 ms per frame. A laptop trial can check draw counts and behavior. Headset timing and comfort require the device.

## Author and check a moving contact

In Forge Studio choose a part such as the starter lantern's reflector. Expand **Hold in the hand**, enable handheld placement and choose **Preview open cover**. Scrub the phase, adjust the lip contact, swap leading hands or mute cover motion and contact separately. Measure the fit, then end the preview. The preview uses a copy. It does not write animation or calibration data into the model.

In the Characters panel choose **Glove fit & calibration** in a build with `--characters`. Adjust a wrist or latch in millimetres, scrub the scanner and choose **Check 48 fits**. The report compares three looks, two sides, desk or floating mode and four fixtures. Click a row to revisit it. Offsets are temporary. A floating primary simulates the hand pose. Use the XR trial to check actual off-hand capture.

The reusable action is `openCover(node, progress, localPoint)`. Sample it after moving the hinge, set `held.contact` to the result and pass the held item to the presenter. Measure on demand with `handFit(hands.object, held)`. The pinch error measures the midpoint of the two fingertip markers. Individual fingertip distances and optional housing boxes help check for clipping. A zero midpoint error alone says nothing about mesh penetration.
