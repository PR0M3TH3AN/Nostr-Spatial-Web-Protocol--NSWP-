# Crossing a door in the Three.js kit

Use the same kit revision for the early arrival, scene, room adapter and declarations. The
reference host is `sites/shared/world.ts`. These changes do not add a browser capability,
arrival field or room message. Existing chamber callers retain the old rendering path.

## Walking and choosing

- Call `createPortalThreshold()` once. A `DoorSurface` is an actual aperture in the room,
  keyed by local instance and revision. Supply its floor-centered frame (+Z front), profile,
  sides, eligibility and optional pane. Rebind by increasing the revision. Exclude closed,
  removed, masked and unreachable doors. Neither destination nor search text identifies a pane.
- After locomotion and gate placement, before either eye draws, call
  `createPortalProbe()`'s `read(camera, renderer, anchor, intent, dt)` and pass the sample
  to `threshold.sample(gates, sample)`. Use a torso anchor. The helper reads the current eye
  poses and near corners. Its auto mode treats small tracked offsets as a lean. Use explicit
  movement intent when available. Set `blockedAt` to the fraction of an earlier blocker if
  the segment has not already been collision checked. Reset history on jumps, recentering
  and session changes. Coverage does not authorize travel.
- `createPortalWalk()` adapts the kit's standing gates and tall main arch. Its update returns
  a frame-local index, active index, surfaces and decision. `canStandThrough` extends a
  hall's floor across settled, visible sills only. Keep world collision and paid gates.
- A world can supply solid panels as the last argument to `createPortalWalk().update`.
  Set `useOnly.faceOffset` to the distance from the center to the visible face, in local
  units. The active index refers to the returned surfaces, including panels. A panel can
  show the approach but cannot commit a walk or hold the view closed. In Forge, only
  play mode supplies these panels. Use and circuit actions still take the normal Airlock route.
- Call `crossing.preview(decision, surfaces[active])` each frame. Start the host's normal travel attempt on
  `decision.commit` or deliberate selection. A commit owns its hit point, side and revision.
  All other sample and decision buffers are reused. Resolve the destination and ask policy
  at dispatch. Ignore stale callbacks. A browser returning no value is never approval.

## A single particle field

The main place's hyperspace and the travel scene share the same streak distribution,
colour, stars and metric depth calculations. Ordinary doors retain their pictures at
a distance. Near one, one depth-tested window blends in the field behind that aperture.
Backing up restores the picture. The main door's own streaks run faster, on a clock of
their own: the window blends in over them too, so nothing jumps at the threshold.
The complete field extends in both directions.
There is no enclosing geometry, panorama, second framebuffer or extra network room.
Both eyes trace from their own positions. The origin follows a change of rig coordinates
under cover, while head motion stays relative to the same particles. Test the six views,
a lateral lean, retreat and concealed stereo draw with `npm run trial -- trials/wormhole.mjs`.

## Cover and reveal

Use `style: "wormhole"` for both `arriveImmersive` and `createCrossing`. Keep the
first session request early. Call `warm(renderer)` before rendering. Call `coverNow()`
for walked travel, or `leave` for a deliberate choice. Keep head tracking, trusted controls
and permission checks running. Use `renderFrame(renderer, drawWorld)` for every frame,
including the first concealed draw. Resolve arrival readiness only after safe placement
and input readiness. A rejected promise or failed draw keeps coverage and offers recovery.
Use `probeWhileHeld` for scenes that need a frame to complete preparation.

A place that can't be opened says so and how to leave. Pass `homeRow` to `createCrossing`: what the button that leads home is called
on the visitor's menu now, or nothing where there is none. Give your row the words of `HOME_ROW` (`{ id: "home", ...HOME_ROW }`): the menu in a headset shows `label`
("Go home"), the bar on a screen `short` ("Home"), and the sign says "Press Go home on your menu" or "Press Home on your menu". Without it the sign says "Use Back to return".

In reference worlds `?crossing=legacy` selects the old chamber and proximity check.
`?crossing=static` holds the streaks still, for comparing. Verify warm and cold routes on Quest 3S, including twenty
consecutive trips. Compare missed intervals, application and display cadence, time
covered, heat and memory at equal settings. Browser simulation cannot certify display.

## The same stars all the way

The streaks move from the door gone into to the door come out of, on a screen and in a
headset, however long the crossing waits (the owner, 2026-12-24; it replaces the still
field of 2026-12-18). Always at one gentle pace: they never speed up, turn or tilt.

- `packages/sdk/src/hyperspace.ts` holds the pattern, its pace, its clock and its ground
  colour, with no three.js.
- **The clock of the day is the pattern's clock,** so pages agree with nothing passed
  between them. `starsClock` evens it out from frame to frame.
- **`nswp-sdk/stars` draws them by themselves**, for a page that has no three.js: a
  client's page over the frame a world stands in, say. It takes a WebGL 2 context of
  yours, and asks nothing of the page, so it also runs in a worker on an `OffscreenCanvas`,
  where a busy page can't hold it up:

  ```js
  import { createStars, flatView, starsClock } from "nswp-sdk/stars";
  const stars = createStars(canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false }), { layers: 3 });
  const clock = starsClock();
  // each frame, `seconds` since the last one:
  stars?.draw([flatView(canvas.width, canvas.height)], { time: clock(seconds, mayMove), open });
  ```

  `createStars` gives null, and `draw` says `"lost"`, where the context can't be had or is
  gone. `open` from 0 to 1 lets what is behind the canvas through from the middle outwards;
  a crossing does it in 0.9 s. A headset passes one view for each eye. The streaks keep the
  main door's blue in every world, so there is no accent to give. `mayMove` is yours to
  answer, the device's `prefers-reduced-motion` included.
- **The quiet room draws them from its first frame** (`arriveImmersive({ style: "wormhole" })`),
  in WebGL of its own, while the world is built. Until its shader is ready it shows the
  pattern's plain ground colour, never a darker one. The world's own crossing goes on the way
  the room's stars ran.
- **The card has one place on the whole way** (`packages/sdk/src/crossing-sign.ts`): where a door
  leads as they leave, "Arriving at …" in the quiet room, and the world's own card after it.
  In a headset it stands 2.5 m ahead, its upper edge 10 degrees under the far end, 18 degrees wide
  and 0.36 m tall whatever it says, so it covers neither the far end nor the world as it opens. A long
  address goes onto more lines, never into smaller letters: capitals are half a degree or more, and
  the card grows downwards. On a screen it is
  under the far end at the size it had. BitBrowser's card between two pages stands in the same
  place with the same ground and corners: change one, and tell the other. A card that asks or has a
  Stop (`crossing.ask`, `crossing.stop`) stays in reach, where it was.
- **Still for less motion:** the device's `prefers-reduced-motion`, or Motion off in the
  visitor's menu, kept here or brought with them (`settings.motion`). A page that knows
  their setting otherwise says it with `motion: () => boolean`, on `arriveImmersive` as on
  `createCrossing`. They then stand at the same place on every page. `animated: false` on `createCrossing` holds them still too.
- A page that is busy building draws no frames, and the stars stand still with it. Keep
  each piece of work short. `trials/arrive-immersive.mjs` prints the longest standstill
  and what caused it.

A page from an older kit, and a cover drawn in HTML over another engine's game, still show
their own.

## Room behavior

Call `presence.setTransit(true)` before the first arriving pose and while covered.
An existing session repeats its last published head without hands. A new room never
inherits that position. Before each draw call `presence.maskDoors(surfaces)` after
placement. The current fallback hides an intersecting participant as a unit, including
attachments. This is conservative and can hide a whole figure. Bounds are approximate
for custom skinned models and long props. This is not per-pixel clipping. A dropped
connection never confirms passage. The optional glass effect requires a confirmed local
cause. There is no new remote success signal. Long arrival holds with no prior pose may
still encounter the existing eight-second inactivity timeout.
