# A lost WebGL context, and the world coming back in a headset

- **Asked:** 2026-12-11, by the orchestrator, after the desktop runner's hands-over-menu red turned out to be the
  world's WebGL context lost under SwiftShader: "does the kit recover when a visitor's context is lost … or does the
  world stay black? … phones and Quests do lose contexts."
- **Who:** NSWP builder (kit).
- **State:** built, 2026-12-16 (branch `lost-context-says-so`); the headset half waits on the owner's Quest check 109. Godot worlds aren't covered (they draw for themselves).

## What happens today (tried 2026-12-11, ThinkPad, the Gallery at main 251e76bf)

The kit has no handler of its own. three.js's `WebGLRenderer` handles the context: on `webglcontextlost` it calls
`preventDefault` (so the browser may restore it), and on `webglcontextrestored` it builds its state again. A sealed
probe lost the world's context with `WEBGL_lose_context`, restored it, and read the screen each time:

| | before | lost | restored, 4 s | 10 s |
|---|---|---|---|---|
| desk: mean brightness, share lit | 33, 0.49 | 236, 1.0 (the page's white shows) | 32, 0.49 | 32, 0.49 |
| made-up headset (iwer): mean, share lit | 28, 0.42 | 0, 0 (black) | 28, 0.42 | 28, 0.42 |

- **At a desk and on a phone,** the world comes back by itself once the browser restores the context. While it's lost,
  the page behind the canvas shows: a white screen, with nothing said.
- **In the made-up headset,** it came back too, and the session stayed "presenting". iwer's frame threw "Cannot read
  properties of null (reading '0')" on every frame while the context was lost (122 times here). That is the error the
  desktop runner saw (`trials/hands-over-menu.mjs` now says which context was lost).
- **What the made-up headset can't show:** in WebXR, a lost context is no longer XR-compatible. The session's layer
  was made from the old one, and three.js calls `makeXRCompatible` only as a session starts. So on a real Quest the
  likely outcome is a black view, or a session that ends, until the visitor leaves VR and enters again. This is
  unseen, and needs a Quest check.

## Entering VR while the context is lost

The desktop runner's machine (NVIDIA's OpenGL path, with a driver and library that don't match) loses the world's
only context about 0.2 s after the page starts, for about a second, in 2 runs of 3, with no page code asking.
The kit let the made-up headset's session begin inside that gap: Enter VR was shown and worked, and the session
drew nothing until the context came back. A slow phone or a Quest restoring its context could meet the same thing.
The kit should not start a session (or should hold Enter VR) while its context is lost, and should start it once the
context is restored.

## Done looks like

- **Flat:** while the context is lost, the world says so and doesn't show a white page. It might show "The world
  stopped drawing for a moment. It will come back." over the world's own background colour. When the context is
  restored, the world draws again with nothing pressed (as today).
- **In a headset:** on `webglcontextrestored` during a session, the kit calls `makeXRCompatible` again and gives the
  session a new base layer (`updateRenderState`). Or, if the browser won't restore the context, it ends the session
  cleanly back to the flat world with a line saying why, so the visitor isn't left in black.
- **A trial for each:** lose and restore the context at a desk and in iwer, and judge the screen. iwer won't model the
  XR-compatible loss, so the headset path is judged by the calls made (`makeXRCompatible`, a new layer), and a Quest
  check confirms it on the headset.

## What was built (2026-12-16)

The orchestrator's aim: say so in words, flat and in VR; recover without a reload where the browser allows it; never
start Enter VR while the context is lost. Its notes: "Back into VR" is one press, where the eyes return on the flat
page, words first and then the button; and the Quest check says what BitBrowser shows when VR ends.

- `ui/lost-context.ts` (`watchLostContext`): while lost, the world's background colour over the page, with
  "The world stopped drawing for a moment. It will come back."; given back, three.js draws again by itself and the
  words go. Still lost after 10 s: "The world couldn't start drawing again by itself." and **Reload**.
- `three.ts` (`addViewControls`): lost in VR, the session is ended, and the offer shows the world's name, then
  "Back into VR as soon as the world draws again.", then **Back into VR**, pressable anywhere once the picture is back.
  The lost picture's own words are kept quiet under it so the two never cross; still lost after 10 s, the reload
  comes over it. A context given back is made XR-compatible before the next session (three only does that for a
  context made without it).
- Enter VR pressed, or a session granted, carried or offered by the browser, while lost: nothing is started; the offer
  waits on the picture (**Launch**, "VR can start once the world draws again."). The world's menu is put away under it.
- `?lose-picture` loses the picture on purpose 8 s into a session, for 4 s: the owner's Quest check 109.
- `trials/lost-context.mjs`: at a desk and in a made-up Quest 3, 21 checks.

