# Twelve speed changes for the Forge, to try one at a time

For whoever works on `codex/x10-live`. This branch stands on bba91dfb3 (1 January 2027, 11:46 AM Eastern). Each change is one commit, and its message says what it does,
what was counted and what to look at. **None of them has run on a headset.** Nothing here is meant to go into `main` by itself.

| # | Commit | What it does | Counted, before and after |
| --- | --- | --- | --- |
| 1 | Mark open cells above land | Bounced light outdoors takes one lookup | Image lookups a pixel: mountain 21.4, 13.5 |
| 2 | Keep what walls hide for several steps | Hidden things stay hidden while walking | Draws a picture: yard 347, 235. Mountain 360, 217 |
| 3 | Read land bounds without a slow array | Matrices stay in the fast form | 1,152 slow matrices, none |
| 4 | Thin far land with plain numbers | Same triangles, less work | About four times as fast |
| 5 | Keep the proof of unseen water | No new start every few steps | Overran by 10 to 18 ms, now checked after each piece |
| 6 | Send the mirror only what it draws | Smaller uploads | 1,218 MB, 25 MB over two laps |
| 7 | Make the mirror's programs one at a time | No six programs in one picture | 6, 1 |
| 8 | Send one panel of the sign sheet | Smaller uploads | 193 MB, 24 MB over two laps |
| 9 | Make the survey van ready in parts | No large upload as one comes near | 22.5 MB, 0.66 MB in one picture |
| 10 | Test hiding along a walk | Tests for 2 | |
| 11 | Leave out of each world's land program what the world has not | The lean land program in every world | Weather world: 8,710 steps, 4,556 |
| 12 | Switch `probeAxes` on | One direction of light where one is enough | With 1: yard 30.2, 22.0 lookups |

2 and 5 belong together, and 10 needs 2. Each of the others can be picked alone.

**In which order to try them:** 2 with 5, then 1, then 11 in an ordinary world with land, then 6 to 9 in one walk through X10. 12 last and by itself.

**How it was counted:** the real page in Node with a made-up headset, and programs compiled for Adreno 740 by Mesa. The draws in 2 are with the
page clock slowed 3.5 times, so that the time limits run out. Uploads are two laps through X10. Milliseconds from there say nothing about a headset.
The table was counted on e5d812705, one change or group at a time.

**All twelve together, on e2b1477b5:** draws a picture while walking, yard 342, 229. Road 339, 225. Mountain 379, 201. Image lookups a pixel, yard
31.8, 21.4. Road 20.4, 14.5. Mountain 21.4, 13.6. Control room 8.6 both times.

## What was checked, and what wasn't

- **Not run:** `npm test` (vitest), `npm run typecheck`, `npm run build`, and any headset. The repo's packages weren't installed on that machine.
- **Run instead:** all 720 files of `sites/forge/test` under bun with a stand-in for vitest, before and after. About 4,965 tests pass on both. About
  1,130 fail on both, because the stand-in lacks packages and parts of vitest. Five files gave no result on either.
  That full run was on e2b1477b5. After moving on to bba91dfb3, which changed only the land program, the 15 files that use it ran again.
- **Fail only with these changes:** two tests, both because of 12 and on purpose. "keeps all unverified pilots opt-in" in `x10-bench.test.ts`, and the
  first one in `probe-axes.test.ts`.
- **Reworded:** one test in `lighting-probes.test.ts` (1) and two in `land-direct.test.ts` (11), which told the old way. One new test was added to each.
- **Different from run to run, with and without the changes:** `ground-arrives.test.ts` under the stand-in. It needs a look under vitest.
- **Types:** `tsc` without the packages' types gives the same errors before and after, except that `come-in.ts` can't find `three` either.
- **Pictures:** compared before and after at the yard, road, mountain and control room, and in two ordinary worlds. Nothing visible differed. The worlds
  `cabin` and `layers` didn't finish loading there, so look at those by hand.
