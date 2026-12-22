# Forge: the ground follows the hand

- **Reported:** 2026-12-22 (UTC), by the owner, after sculpting in Forge on the Quest 3S in the Quest's own browser: "ok i
  ran both tests in the quest browser. They were ok. Seemed pretty smooth. The terrain edit was maybe half a second lag and
  longer strokes took longer than that". And: "i saw that we were hitting about 80FPS in quest browser at some point in the
  terrain edit test."
- **Who:** the Forge session.
- **State (2026-12-22):** the first change is **live in Forge** since 02:15 EST, build 94c78a67 from NSWP 1c3f471d (NSWP 2093).
  The shorter stop on letting go (NSWP 2097) is live since 03:39 EST, build 27dad218 from NSWP 1e792023. Neither is tried on a
  Quest.
- **Related:** [forge-engine-areas](forge-engine-areas.md),
  [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md).

## What is known

- The frame rate held while sculpting. What lags is the ground: it changes shape about half a second after the hand moved,
  and later on a long stroke.
- **Why (from timing one background worker on the laptop, not hand to ground):** for each preview, every worker first cuts
  all of the map's streams again, about a quarter of a second in those runs, before it gets to the ground under the brush. More workers
  don't help with that part.
- Only one preview runs at a time. A point drawn just after one has started waits for that one and then for its own.

## What was done

1. **Cut only the streams near the stroke: live** (NSWP 2093). Measured on the desktop in a made-up headset at Lantern Tarn:

   | | Before | After |
   |---|---:|---:|
   | How far the ground runs behind the hand, middle | 259 to 271 ms | 20 to 21 ms |
   | The same, longest | 303 to 336 ms | 23 to 29 ms |
   | First ground after the stroke begins | 137 to 173 ms | 21 to 23 ms |
   | Finished ground after letting go | 758 to 947 ms | 552 to 616 ms |

2. **Workers that share out what is left** (NSWP 1986): no faster in repeated runs, so it stays out.

## What is next

**The stop on letting go.** Most of what is left after a stroke is Forge planting the whole map again. It must remember the
ground heights the plants looked at, and that memory stopped at 63,488. Lantern Tarn needs 71,498. With a limit that fits the
largest map, that step took 2 to 26 ms in a test on the laptop, against 334 to 550 ms before. From letting go to the
finished picture, twelve strokes in a made-up headset on the laptop took 661 ms in the middle before and 158 ms with it. Not
tried on a Quest. Live since 2026-12-22 (NSWP 2097).

**A published world that loads in pieces** didn't use that quick path at all. Built on `claude/forge-pieces-plant`. Timed in turns
with main on a sealed desktop page on the laptop, Bellwater with 30 strokes each and Lantern Tarn with ten, not on a Quest:

| In pieces, from letting go | Before, middle | Before, worst | After, middle | After, worst |
|---|---:|---:|---:|---:|
| Lantern Tarn: finished ground | 1,234 ms | 3,373 ms | 244 ms | 1,056 ms |
| Lantern Tarn: longest frame | 785 ms | 1,309 ms | 64 ms | 293 ms |
| Bellwater: finished ground | 238 ms | 416 ms | 166 ms | 276 ms |
| Bellwater: longest frame | 108 ms | 188 ms | 41 ms | 90 ms |

The first stroke after new land arrives still plants everything.

## Done looks like

- On the owner's Quest 3S, a short stroke and a long one both feel "instant" in the Quest tests' sculpting run, and the lag
  doesn't grow with the length of the stroke.
- The finished ground is exactly the same as today's for the same stroke, on every device.

## Not known

How far this goes on a Quest. Its processor is slower than the laptop's, and nothing has been measured there from hand to
ground. The Quest tests' sculpting run is live in Forge, and [Quest check 113](../owner-quest-checks.md), part B, asks for it.
