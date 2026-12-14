# The Cathedral over the kit's draw budget near the stage, and the Messiah's band waiting on it

- **Asked:** 2026-12-11, by the orchestrator, from the Worlds session's count for the Messiah's band: "the hall must
  stay inside the kit's 50 draw calls with the band playing … If it can't come in under 50 without new kit work, stop,
  tell me the figure and what kit change would close the gap." Then: "write it up … Who: Performance (the kit
  changes), then Worlds (widen the look trial … when they land, then the band)."
- **Who:** Performance, for the two kit changes below. Then the Worlds session: widen `trials/cathedral-look.mjs` to
  judge the calls from z −10 to −21, then the Messiah's band (branch `messiah-band-2`).
- **State:** item 1 merged (NSWP 1516, kit 0.152.0); item 2 in review (Performance's branch `perf-held-batch`):
  `trials/choir-draws.mjs` measured 50 → 39 calls at its desk-front view and 34 → 23 at desk-back, the same
  triangles. The band is parked on `messiah-band-2` (296a0c4f, from main 0489ac13, no PR) until item 2 lands.

## What was measured

The kit as of main 0489ac13, with far Docents in one call and merged instrument meshes. The whole built Cathedral,
facing the stage from the aisle (x 0), after the choir and its players stood. A sealed scratch probe at a desk
(1100 × 700) and on a phone (390 × 844). "Main" is main's hall (the carols' choir of twelve and the organist). "Band"
is the same hall built with every work's cast (`waiting: EVERY_CAST`, `"musicCast": "every"`), so the Messiah's seven
players sit on the stage. The stage's front edge is at about z −24.35; the singers stand at z −26.0 and −27.1.

Draw calls / triangles:

| stand at | main: desk | band: desk | main: phone | band: phone |
|---|---|---|---|---|
| z 12 (where `cathedral-look` judges) | 27 / 73k | 46 / 92k | 27 / 73k | 46 / 91k |
| z −10 (the look trial's "6-stage" view) | 27 / 73k | **67** / 122k | 22 / 71k | **64** / 121k |
| z −14 | 34 / 86k | **74** / 135k | 28 / 79k | **63** / 127k |
| z −18 | **59** / 124k | **76** / 174k | 44 / 109k | **58** / 157k |
| z −21 | **57** / 123k | 49 / 132k | 33 / 88k | 37 / 114k |

- **Main is over budget already.** Main's hall draws **59 and 57 calls at a desk from z −18 and −21**, and
  **124k triangles** there, against the kit's 50 calls and 100k triangles (NSWP 1403). It's unseen because
  `trials/cathedral-look.mjs` reads `drawn` only once, at z 12, about 36 m from the stage, where every Docent is
  already in one call.
- `cathedral-look` with the band passes (47 at a desk, 46 on a phone), for the same reason.
- The kit's own `trials/choir-draws.mjs` (the stage alone, Messiah No. 4) agrees: 82 calls at its desk-front view,
  64 at phone-front, 34 at desk-back. Of the 82, the figures take 67, the held instruments 7, the bows 5 and the
  stage 3.

## Why

- A Docent within `DOCENT_LIMITS.lod2` (12 m) draws in 3 calls (body, eye and chest, each a material); beyond it, in
  one (`docent-far.ts`). Walking up the nave brings the choir, the organist and the players inside 12 m.
- The band adds 19 calls even from far off (z 12: 27 → 46): seven Docents, then each held instrument and each bow is
  a call of its own.

## The two kit changes (Performance), with what each saves

1. **A near Docent in one call:** levels 0 and 1 drawn as the far one is, body, eye and chest in one material.
   This saves 2 calls for each Docent within 12 m, about 26 at z −14 with the band. It also brings main's own 59 at
   z −18 under 50.
2. **The band's held instruments and bows batched:** one call per material across the players, not one call each.
   This saves about 10 calls wherever the band is seen (z 12: 46 → about 36).

Together they make about 38–40 calls at a desk anywhere a visitor stands facing the stage, with the band (estimated
from the counts above; to be measured once they land).

Neither lowers triangles: near the stage both halls are over 100k (124k–174k). That needs fewer triangles in a near
Docent, or a stage's performers reaching the plainest level sooner (a stage's own `lod1`/`lod2`). It's Performance's
to weigh, and named here so it isn't lost.

3. **A Docent's mesh by its size on the screen** (Performance, 2026-12-14, the orchestrator's word after the
   pictures; branch `perf-docent-mesh-by-size`): the mesh chosen by its height in pixels (`DOCENT_MESH`), what it wears
   and does left to the distances. Measured with the band (perf-band-measure 54f89b37) before: z −10 111k, z −14 97k,
   z −18 135k, z −21 96k at a desk; every Docent on the plainest mesh: 83k, 57k, 52k, 44k. The nearest players keep
   the middle mesh; the plainest was plainly blocky up close.

## Done looks like

- Both kit changes merged. `trials/cathedral-look.mjs` judges calls and triangles at z −10, −14, −18 and −21 as well
  as z 12, at a desk and on a phone, and main's hall passes it.
- Then the Messiah's band (`messiah-band-2`) opened against that wider trial, passing it with the band seated.

## Must not

- Widen the look trial before the kit changes land. It would fail main, which is over budget today.
- Lift the 50-call budget for the band, or waive it.
