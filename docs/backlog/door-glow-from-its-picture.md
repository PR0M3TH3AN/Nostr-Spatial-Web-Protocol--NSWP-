# A door's glow takes its colour from the door's own 360° picture

- **Asked:** 2026-12-03, by the owner: "Also in any world, can we have the
  doors glow be a light color sampled by an avrage color of the 360
  image? So it looks like the light from the room is cast around the
  door?"
- **Who:** the NSWP builder (the kit, so every world and every engine has
  it); BitPortal (Cyberspace's hall and the room take it from the kit).
- **State (2026-12-08):** live in kit 0.137.0 (NSWP 1252, and stronger by
  default, NSWP 1256) for a hall's doors and our worlds' own doors; in the
  engine script and Godot since kit 0.139.0 (NSWP 1275, 1278); in the
  template (its PR 231). BitPortal runs kit 0.139.0 (BitPortal 406); whether
  its room's own doors glow is not recorded here.
  Earlier state: briefed 2026-12-03. A design first, with pictures for the
  owner, before it is built everywhere. Asked again 2026-12-05 ("can the glow
  of light from the doors be colored by the average sample of the 360
  image?"). **Built in the kit, 2026-12-05** (the PR that marks this): a
  hall's doors and our worlds' own doors, from each door's soft picture
  (`doorGlowOf`, `pictureAverage`, `PortalGate.setGlow`). Owed: the engine
  script and Godot carrying `glow` (game-worlds-kit-gaps, item 8), the
  template's page, and BitPortal's room and Cyberspace with the kit release.
  **Stronger, 2026-12-07:** the owner, "Make it stronger": the design's
  1.8 × is the kit's default (`DOOR_GLOW_STRENGTH`), for every door's light.

## Wanted

- **In any world,** a door's glow is a light colour taken from the average
  colour of the picture seen through it, so the far room's light seems to
  fall around the door.
- **In the kit, once.** The Three.js page, the engine script (handed to an
  engine as a colour, never as a picture), Godot, the template, and
  BitPortal's room and Cyberspace all draw it from the same number.
- **A light colour:** the average is lifted so a dark picture still glows,
  and a grey one doesn't go muddy. The design says how (the builder
  proposes; the pictures decide).

## For the design to answer

- **Where the colour is worked out.** From the picture when it is decoded,
  or once when the world is signed and carried in its announcement, so a
  door can glow before its picture is fetched. A stranger's picture is
  held until asked for (`a-feed-of-doors`): what such a door glows until
  then.
- **A door with no picture** keeps today's glow.
- **The world's own accent.** Today the glow is the world's theme. Whether
  a world may keep its own colour for its doors, and what an aimed or
  pressed door looks like beside the new colour.
- **Cost.** Cyberspace's halls hold many doors: one small sample for each
  picture, never a pass over the full picture every frame
  (`cyberspace-stutters-over-time`).
- **Reading.** A door's name and price are read against the glow: they
  stay readable on any colour.

## It must not

Fetch a picture the visitor hasn't asked for just to colour a door, or
flash: a colour that arrives late fades in.
