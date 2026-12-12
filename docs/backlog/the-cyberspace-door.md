# The Cyberspace door: hyperspace inside, warm neon art deco round it

- **Asked:** 2026-12-08, by the owner, with a picture
  ([`../plans/pictures/cyberspace-door-owner.webp`](../plans/pictures/cyberspace-door-owner.webp)): "Id like for the
  door to Cyberspace to look unique and different that the other doors. This one should look like going into
  hyperspace inside it and it should adjust based on the angle its being seen from. And i want it a bit taller by
  default than the other doors. And this door should look consistent from the home or any other world that links to
  it. Like a cyber art-deco hyperspace door." Then: "with the warm neon".
- **Who:** the NSWP builder (the kit's door to the main place, in every engine); BitPortal takes it in the Room.
- **Design:** [`docs/plans/the-cyberspace-door.md`](../plans/the-cyberspace-door.md), settled by the orchestrator the
  same day: the door to a client's main place, 1.25 times as tall, a tunnel drawn as depth along the eye's line,
  warm neon edges, outside `DOOR_LOOK`.
- **State:** merged (2026-12-11, NSWP 1581, after the owner's "It looks right"); goes out with the next kit release, then
  BitPortal takes it in the Room and the template gets its line. Earlier: State (2026-12-08):** written down. With the builder after the kit release, beside `DOOR_LOOK`.
- **State (2026-12-11):** building, by the builder. The kit draws it for any door to the main place
  (`createPortalGate`, packages/sdk/src/main-door.ts), the engine script says which door it is (`NSWP.mainDoor`,
  version 31), and Godot's `NswpGate` draws the same door, its hyperspace a live shader rather than a still picture.
  `DOOR_LOOK` is not in the kit yet, so nothing has to keep this door out of it. Trials: `trials/main-door.mjs` (desk,
  phone, made-up headset, frame budget) and `trials/godot-main-door.mjs`.
- **The owner on the look (2026-12-11):** shown the trial's pictures (desk straight on, at an angle and close; the
  made-up headset and a phone straight on), and asked through the orchestrator whether the inside should be darker,
  as in his picture: "It looks right". The look stays as it is.
