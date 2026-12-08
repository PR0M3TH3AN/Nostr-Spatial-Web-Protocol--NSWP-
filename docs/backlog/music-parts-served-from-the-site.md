# Music parts served from the world's site, not made on each device

- **Asked:** 2026-12-07, by the owner, word for word: "can we have the cathedral agent music be loaded from the site?
  Its taking too long to generate and i dont want to keep users waiting around. How could we improve that?"
- **Who:** the agents session (the kit's music: `nswp music make`, the player preferring served parts, NSWP-18), then
  the worlds session (the Cathedral's Doxology shipped with its parts).
- **What:** each part rendered once on our side and served as compressed audio from the world's own music/<work>/parts/,
  each pinned by its hash; the player fetches nearest-first, one of each section first, so the choir sings in its own
  voices within seconds; a world without parts still makes them on the device.
- **State (2026-12-08):** live in kit 0.139.0 (NSWP 1273: `nswp music make`, `fetchServedParts`), and the Cathedral's
  choir sings the Doxology from the parts its site serves (NSWP 1277, kit 0.139.0). Merged, not live: parts pinned in
  pieces so they start sooner on a phone (NSWP 1300), and the three carols' parts served (NSWP 1298).
  Earlier state: built in the kit (`nswp music make`, `fetchServedParts`, NSWP-18 "Parts a world serves made",
  trials/music-served.mjs: the Doxology's first whole chord 0.7 s on a desk, 3.0 s on a phone, against 113 s made on the
  device). Next: the worlds session runs `nswp music make hymns-doxology-old-hundredth` for the Cathedral and ships it.
