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
Backing up restores the picture. At the main door the existing material supplies the
preview and its clock carries over. The complete field extends in both directions.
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

In reference worlds `?crossing=legacy` selects the old chamber and proximity check.
A headset holds the two particle layers still during transit by default. Head motion continues to change their perspective. Test moving streaks with `?crossing=animated`
only when motion is allowed. Verify warm and cold routes on Quest 3S, including twenty
consecutive trips. Compare missed intervals, application and display cadence, time
covered, heat and memory at equal settings. Browser simulation cannot certify display.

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
