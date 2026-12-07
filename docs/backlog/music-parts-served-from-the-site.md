# Music parts served from the world's site, not made on each device

- **Asked:** 2026-12-07, by the owner, word for word: "can we have the cathedral agent music be loaded from the site?
  Its taking too long to generate and i dont want to keep users waiting around. How could we improve that?"
- **Who:** the agents session (the kit's music: `nswp music make`, the player preferring served parts, NSWP-18), then
  the worlds session (the Cathedral's Doxology shipped with its parts).
- **What:** each part rendered once on our side and served as compressed audio from the world's own music/<work>/parts/,
  each pinned by its hash; the player fetches nearest-first, one of each section first, so the choir sings in its own
  voices within seconds; a world without parts still makes them on the device.
- **State:** asked; with the agents session the same day.
