# Arriving in a headset facing the room, not the door

- **Asked:** 2026-12-09, from the BitBrowser session, passed on by the orchestrator, toward the owner's "worlds feel
  like one place": "BitBrowser keeps the visitor's real-world facing through a door, and each world faces its spawn
  along its own -Z, so a visitor can arrive looking at the wrong side of the room. Fix in the kit: on an arrival with
  sessiongranted, read the viewer pose on the first XR frame and turn the rig by the head's yaw, so the arrival door
  is behind and the room ahead."
- **Who:** NSWP builder (kit). Queued after the UI-skin kit PR, before gyro aim: small, and every headset visitor
  meets it.
- **State:** building (the NSWP builder's PR: `faceAsMeant` in `turn.ts`, called by `addViewControls` on a carried session; `trials/arrive-facing.mjs`)

## Where it stands (checked 2026-12-09)

The kit doesn't do it yet. A carried session is entered as soon as the browser grants it (`whenSessionGranted` in
`ui/headset.ts`, used by `three.ts`), and the rig is turned to the spawn's yaw (`sites/shared/world.ts`), which
assumes the head looks along the rig's -Z. The only place the head's yaw is taken out is `putHead` in our worlds'
page, for seats and stepping to a place; it is not called on arrival.

## The kit's half, and the client's half

The kit's: the first frame of a granted session turns the rig by the head's yaw, in the kit (`three.ts` beside
`whenSessionGranted`, or a `faceOnArrival(rig, renderer)` the template's page and ours both call), so every world has
it with no code of its own. BitBrowser's half is already done: it keeps the visitor's facing through the door.

## Done looks like

- On a granted arrival, the first XR frame with a viewer pose turns the rig about the head (not about the rig's
  origin, so the visitor doesn't slide) by the head's yaw, so they face the spawn's direction: the room ahead, the
  door they came through behind.
- Once only, on that first frame, never again in the visit. Whether a session started by the "Launch" press after a
  door needs the same depends on whether the headset keeps the real-world facing there too: checked on the owner's
  Quest 3S before it is decided, and done the same way if it does.
- A world's spawn yaw and a kept place (`stay.keep`) still win over the default.
- A made-up headset trial: a carried session with the head turned 90° and 180°, arriving facing the room each time.

It must not turn anyone mid-visit, or move them.
