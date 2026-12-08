# A visitor can choose to carry what they bring to every site, not only spatial web sites

- **Asked:** 2026-12-04, by the owner, in the BitBrowser session: "yes start m2 and have a fallback where users
  can choose to share everything to make their experience more seamless. the user should be able to choose."
- **Who:** BitBrowser (built); the NSWP builder (a note in NSWP-03).
- **State (2026-12-08):** BitBrowser's half is built (milestone 2, `docs/arrival.md` there): a setting picks where
  the Airlock's tick box starts. The choices are spatial web sites only (the default), every site, or never, and
  the box can be changed at any door. Not yet run on the headset. The spec's half is asked: NSWP-03 says "Only a
  site with a manifest gets one" and doesn't say a browser may offer more by the visitor's own choice. Written in
  from BitBrowser's to-do PR (BitBrowser 23).

## Wanted

- **NSWP-03 says a client may offer it:** where a visitor has chosen "every site" in their own browser, the
  arrival may go to a site without a manifest too. It is never the default, and it is always the visitor's own
  setting. The rule for the world that reads it is unchanged.
- **BitBrowser keeps the three choices,** with the tick box at every door able to change one trip.

## It must not

Become a default, or be set by a site, a world or a link. Only the visitor sets it, in their browser.
