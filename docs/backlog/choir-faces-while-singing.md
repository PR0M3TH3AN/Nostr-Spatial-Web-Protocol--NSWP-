# The Cathedral's choir: its faces while singing

- **Asked:** 2026-12-09, by the owner, word for word: "Also i think the cathedrals Choir is not using its face emoji
  correctly when they sing. Seems like there is an new bug or issue there"
- **Who:** Worlds (the Cathedral); Performance if a recent speed change touched the figures.
- **State:** in review (2026-12-09). Found: three carols (O Come, the hall's first work; Of the Father's Love; What
  Child) were added on 2026-12-07 by an `nswp music add` that left out a part's shared notes, so their
  performance.json gave every singer no notes and no syllables. Their sound is served made, so the choir sang, but the
  kit read every singer as waiting and showed its own face all through. It's live, and no kit change caused it (not
  NSWP 1433). Mended by reading the three again from their pinned files with today's `nswp music add --from`; only the
  singers' notes and syllables change. `trials/cathedral-choir-faces.mjs` fails on the broken build.

## To find out first

- Reproduce it on the live Cathedral (cathedral.bitblocks.network), where the owner saw it, at a desk and in a made-up
  headset: which face each singer shows while singing, while resting, and between pieces.
- Find which change brought it in (live kit 0.147.0; the choir changes since: NSWP 1419, 1433, the Docent's figures),
  and say whether it is live or only on main.

## Done looks like

- Each singer's face follows its own singing (the singing face while its part sounds, the resting face in its rests),
  on the live site, with a trial that fails on the broken build.
