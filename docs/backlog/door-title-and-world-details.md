# Every door alike, a door title with a logo, and a world's details

- **Asked:** 2026-12-08, by the owner, with a picture of Cyberspace's Feed: "Also on all our doors, we still have some
  that use the old door style without our blur and water effect? I dont think this effect will be permanent but i do
  want to make sure all doors are consistent. And can we have above the door a place for a logo (2D or 3D supported)
  and if there is none then we fall back to the kinda labels we have there now? And when a user points at the
  logo/lable (we can call it the door title) it should highlight and allow them to click to open a details page about
  that world. I think of this kinda like the steam page for that world. Or the BitRoad Store page for that world. It
  could have videos, images and text describing it. This should work in VR, desktop and mobile." Then: "so maybe this
  would be info from the nostr announcement note that we load in like a steam store page?"
- **Who:** BitPortal (Cyberspace and the room); the NSWP builder (the kit's `DOOR_LOOK`, the `logo` and `media` tags,
  the door title and the details panel); BitRoad (a world's store page from the same note).
- **Design:** [`docs/plans/door-title-and-world-details.md`](../plans/door-title-and-world-details.md), settled by the
  orchestrator the same day.
- **State (2026-12-08):** every door alike is live in BitPortal (PR 419, f924f3f), under its own `DOOR_LOOK`
  setting until the kit has one. The rest comes after the kit release.
- **State (2026-12-16):** step 2, the tags, built (branch `world-logo-media-price`): `logo` and `media` in NSWP-01
  ("Its logo, pictures and clips") and NSWP-04, core's reader (world-media.ts) with the plan's ceilings, vectors,
  `nswp world-file` and `nswp sign-world`'s refusal, and the maker's docs. A world's price is its access listings'
  (NSWP-01, "A paid world"), never a tag of its own. Next: one shared "world details" model (step 3's data), then the
  panel.
- **State (2026-12-16, later):** the shared model built (core `worldDetails`, docs/world-details.md): one source for
  BitPortal's store page and the in-game panel. Next: the panel, in all three modes.
- **State (2026-12-16, night):** the panel built in the kit (`createDetailsPanel`, docs/world-details.md, "In a world:
  the details panel"; branch `world-details-panel`), pressed at a desk, on a phone and in a made-up headset
  (`trials/world-details-panel.mjs`). Next: wiring it into worlds (sites/shared/world.ts and the template's boot.ts):
  the door card's "More about this world" row and the pressable door title (Astra asked about world.ts, 2026-12-16);
  then Buy, Save and Rate inside it.
- **State (2026-12-24):** the panel is in the kit, and no door opens it yet: the wiring was left lying since 2026-12-16. The owner asked for the paid
  world's page again. Next for the builder: the door's title and "More about this world" on the door card open it, at a desk, on a phone and in VR;
  how a paid world's page looks comes from [the mockup](buying-and-tipping-mockup.md).
- **State (2026-12-24, night):** wired in our worlds' page (branch `more-about-this-world`; docs/world-details.md, "From a door"): the title lights and is
  pressed, and "More about this world" stands under "Travel here", moving either way at a desk, on a phone and in a made-up headset
  (`trials/door-title.mjs`). Next: the same in the template once a kit with it is out; how it looks, from the mockup; Buy with selling; Save and Rate; the title
  over the way to the main place, which has no announcement to show; engines' own doors (Godot).
