# A hall's doors draw themselves in and fade out, and their pictures stop popping

- **Asked:** 2026-12-03, by the owner: "Also in cyberspace. The doors 360
  images seem to popin and out. Can we make that more consistent. And can
  we have doors fade in and have their wireframe get animated drawn in
  like tron or something when they load in? maybe materialize and slide
  in from above as then load in? That would be cool. And they can
  dematerialize when the player walks a certain distance away in
  reverse?"
- **Who:** the NSWP builder (the kit's hall of doors, `createDoorHall` and
  `followHall`, so every world with a hall has it); BitPortal
  (Cyberspace's scene and its neon look).
- **State (2026-12-08):** live: a hall's doors draw in, settle, fade and leave by the kit's hall (NSWP 1228 and 1229,
  kit 0.135.0), with their soft pictures under the water, in Cyberspace (BitPortal 390, 2026-12-05).
  Earlier state: briefed 2026-12-03. A design with a short film or pictures
  for the owner first.
  Planned 2026-12-04, agreed with the orchestrator: [doors-come-to-be-seen](../plans/doors-come-to-be-seen.md) §9, PR 3 (arriving) and PR 4 (leaving, the fades).

## Why the pictures pop today (read at kit 523a1de2)

A hall shows where a door leads only on the nearest few doors
(`HALL_PICTURES_MOST`: 8 at a desk, 4 on a phone and in a headset), to
keep the cost down. A picture is put on and taken off the instant a door
enters or leaves that nearest few, with no fade, and at the same distance
both ways, so a step forward and back flips it.

## Wanted

- **Pictures that don't pop.** A picture fades in and fades out. One that
  is showing stays until its door is clearly further off than where it
  came in, so a step back and forth changes nothing. The same doors show
  their pictures from the same place every time.
- **A door arrives.** As a hall's door loads in, its wireframe is drawn in
  edge by edge, in the neon way ("like tron"), and it settles into place
  from above as it does; then its picture fades in.
- **A door leaves the same way backwards** when the visitor has walked a
  set distance away: the picture fades, the lines undraw, it lifts and is
  gone.
- **One set of distances, in the kit,** for arriving, showing a picture,
  dropping it and leaving, the same in every hall and every world.
- **In step with `door-glow-from-its-picture`:** the glow comes up with
  the picture.

## For the design to answer

- What a visitor sees for a door that is still arriving: it can't be
  pressed until it has landed, and it never lands on someone standing
  there.
- How many may arrive at once, so a new hall doesn't flash: a ripple down
  the hall, nearest first.
- The cost: no new picture uploads, no new canvases and nothing per door
  per frame that grows with the hall (`cyberspace-stutters-over-time`).
  The soak trial's checks hold with it switched on.
- Reduced motion: a visitor who asked for less motion gets a plain fade.
- A headset: nothing sliding fast across the view near the eyes.
- A world not in the neon look: what "drawn in" is for a solid door.

## It must not

Hold a door back from being pressed for longer than the arriving takes,
or make a hall slower to fill than it is today.
