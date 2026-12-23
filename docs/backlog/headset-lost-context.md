# A lost WebGL context, and the world coming back in a headset

- **Asked:** 2026-12-11, by the orchestrator, after the desktop runner's hands-over-menu red turned out to be the
  world's WebGL context lost under SwiftShader: "does the kit recover when a visitor's context is lost … or does the
  world stay black? … phones and Quests do lose contexts."
- **Who:** NSWP builder (kit).
- **State:** asked, and again on 2026-12-22 by the orchestrator, for every world, after kit 0.174.0. The headset half is
  unseen on real hardware (Quest check wanted).
- **One page has a mend to start from:** the Forge's Empty room (`sites/forge/src/empty-room.ts`,
  `webglcontextrestored`). During a session it calls `makeXRCompatible`, then gives three.js the same session again
  (`renderer.xr.setSession`), which makes what the headset draws from anew. If that fails it ends the session. To look
  at before every world does this: what else of the kit's hears a session begin, since three.js may say so twice.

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

**2026-12-23, seen at the start of a page:** on the owner's desktop (NVIDIA) Chrome lost a page's drawing context about 25 ms after
it was made and gave it back a second later. **It comes from the trials' own switch, not from our pages.** With
`--enable-features=Vulkan` a bare page with one canvas lost it in 20 of 20 starts, without it in 0 of 5, still on the same card through
`--use-angle=vulkan`. Chrome's log says "Failed to initialize vulkan surface": without a window it falls back. People don't start
Chrome that way, so most likely nobody sees it; an ordinary window was not tried. The switch is gone from the trials since: they take their graphics switches from `GRAPHICS` in `trials/lib.mjs`.
