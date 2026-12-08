# The door water finer, and no items in the Cathedral

Two asks of the owner's on 2026-12-05, word for word, written down the day they were asked.

## A smaller water pattern over the soft pictures

- **Asked:** "can we make the water shader more pronounced to hide the lower quality?", then "lets make that water
  shader have a smaller pattern so we can see the liquid and not notice the blured 360 image so much." Before them, his
  choice of the two door looks: "always soft seems to load in better".
- **Who:** the NSWP builder (the kit's `createPortalWindow` and the door hall), in the doors PR after sitting.
- **What:** a finer, denser ripple that reads as liquid over the soft picture, strong enough that the eye goes to the
  water and not the blur, the place still recognisable through it; `sharpen: "never"` as the kit's default for every
  hall. Pictures before and after (desk, phone, headset height, a close crop of one door) and the frame cost on a phone
  against today.
- **State (2026-12-08):** live in kit 0.136.0 (NSWP 1244): every hall soft by default, with a finer, stronger water
  over a soft picture.
  Earlier state: asked; with the builder. Cyberspace is already on "never" (BitPortal 392, live).

## No items in the Cathedral

- **Asked:** "lets disable items in the cathedral. So we dont get distracting shootings with the dart gun lol"
- **Who:** the worlds session (the Cathedral's world.json, sites.json and page), then the orchestrator re-signs and
  publishes its announcement with the official key after the release that carries it.
- **What:** `"items": "none"` for the Cathedral, `items_offered` dropped. A trial that the dart blaster can't fire there.
- **State (2026-12-08):** live: the Cathedral takes no items since kit 0.136.0 (NSWP 1239), and its announcement is
  re-signed with items none and published (NSWP 1247).
  Earlier state: asked; with the worlds session.

## The door's glow in its own picture's colour

- **Asked:** 2026-12-05, word for word: "can the glow of light from the doors be colored by the average sample of the 360
  image?"
- **Who:** the NSWP builder, with the doors PR it is tuning or the next small one after.
- **What:** each door's glow takes the average colour of its own picture, sampled at runtime from the soft picture the
  hall already fetches (no protocol field); the world's colour until the picture arrives; a too-dark or grey average
  lifted so the glow still reads; instant under reduced motion. Pictures of several doors' glows side by side.
- **State (2026-12-08):** live in kit 0.137.0 (NSWP 1252; `door-glow-from-its-picture`), and in every engine since kit
  0.139.0 (NSWP 1275).
  Earlier state: asked; with the builder.
