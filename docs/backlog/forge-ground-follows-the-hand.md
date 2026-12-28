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

## Large, detailed worlds (2026-12-24)

The owner: "I'm noticing that on larger maps with more detail, the sculpting the ground terrain is taking way longer than the
sculpting test level."

- **The map's size alone is not it.** Working out 5,000 ground heights with 250 strokes spread over the map took 690 ms at
  64 m, 8 ms at 320 m and 3 ms at 640 m (laptop, a made-up world, one thread). What counts is **how many strokes lie over
  each other in one place**: at 64 m, 14 strokes took 70 ms and 740 took 1,790 ms. Every old stroke under the brush is
  worked out again, for the preview and for each plant.
- **The plants.** After a stroke that changes where a plant may stand, all plants of the world are worked out again. The
  sculpting test's world has about 2,300.
- **The mend planned so far would skip these worlds.** It works out only the plants the stroke can reach, but goes back to
  all of them where woods are saved as a rule, where water or roads are cut anew, or where a region is full. A large, detailed
  world is likely to have one of these, so that way needs its own answer.
- **Not known:** how the time divides in such a world, on the laptop or on a Quest. That is measured first.
- **To see it on a Quest:** the sculpting test goes on with a made-up crowded map (`sites/forge/src/crowded.ts`). The owner's own
  world is neither opened nor copied for it. Live since 25 December (Forge 3da55e8d), and BitPulse takes its result.

Done also means: a stroke in a world with hundreds of strokes, an ocean and painted forests feels like one in the sculpting
test, with the same ground and the same plants as today.

### What was found and mended first (24 December 2026)

Laptop, power-saver, a made-up headset, milliseconds from letting go to finished ground, the middle of three strokes; strokes
during which the laptop stopped for heat don't count. The crowded map has 450 strokes, 350 of them over each other.

| | Before | After |
|---|---:|---:|
| Large brush (25 m), few strokes on the map | 407 | 395 |
| Large brush, crowded | 2,794 | 1,874 |
| Large brush, crowded map, in a wood with a river | 1,401 | 869 |
| Large brush, Lantern Tarn | 596 | 591 |

- **The finest pieces** keep what the older strokes made of them, so a new stroke only adds itself (`BrushCache`).
  **That works only on a map without broad strokes.** A broad stroke is what the 25 m brush makes from the map view; it gives the whole map
  high ground, and there nothing is kept. In Node, one thread, all pieces under one stroke of the 4.5 m brush on the crowded map: 7 ms without a broad stroke
  anywhere, 746 ms with a single one 140 m away (found by Performance, 24 December).
- **Hillsides seen from the map** went through every older stroke for every point, some of them twice. That is arranged
  better and takes about half the time, with nothing kept (`profile-height.ts`, `path-contact.ts`). The large brush's gain in the table comes
  from this alone.
- **What is left of the 1,874** against the 395 of a map with few strokes, measured on the third stroke (Performance's reading of the timing logs):
  the helpers' ground 631 more, very likely most of it the hillsides' pieces of 8 m, and about 150 of it unequal shares; the page's step for the plants 299; the shore's reading of the
  ground 264; preparing the stroke 173.
- **The plants:** working them out again takes only 47 to 73 ms. About 330 ms are some 5,300 single questions for the ground's height, each
  through all older strokes.
- **The plants' questions: done**, and with them those of the signs and of the 1.8 m figure, which asked next. The helpers answer them, and the page
  only stands everything on the answers. Longest single picture after a large stroke, middle values on this laptop (power-saver), before → after: crowded map
  438 → 135 ms (six strokes each), Lantern Tarn 237 → 122 (24 each). On the crowded map's twin with few strokes nothing changes. How soon the ground is
  finished is not certainly better, and behind the hand it is the same. Sharing the shore's and the plants' questions among all three helpers gave no
  shorter time, so that was left out.
- **River beds on a 640 m map: done.** After each stroke every bed was worked out again. Now only those are that the stroke reaches, or that lie below it on
  the same stream. The first aim after a large stroke on Lantern Tarn, in the middle on this laptop: 92 → 18 ms, at most 26.
- **River beds on a 320 m map: open, a step of its own.** All its water is one bed there. It can't simply be cut into pages: the shore's rim is worked out
  point by point from neighbours that have already changed, so pages could come out slightly different.
- **Open ground under a small brush** went through every older stroke for every column, on the finest pieces too, because `BrushCache` only holds
  pieces with caves, water or buildings. Now each column keeps what the older strokes left at the heights the search asks for (`kept-heights.ts`,
  about 130 KB a piece, 6 MB a helper at most). A stroke on top is worked out alone. A broad stroke moves all of it, so nothing is kept across one.
- **Next, in this order:** the hillsides on high
  ground: keep something for the pieces a new broad stroke doesn't reach (that mends the small brush there), and make the hillsides themselves
  quicker (the large brush needs that); then a quicker answer where many strokes lie over each other (`top` in `field.ts`, which the shore uses too). Pieces worked out ahead: not now, the first stroke isn't slower than the ones after it.
- **Only where somebody can sculpt** is anything kept: a visitor's helpers keep nothing.

**Maps shaped with the large brush (24 December).** One stroke made from the map view gives the whole map high ground, and there nothing is kept: every
older stroke is worked out again for each piece. Such a stroke also lifts what was sculpted before it, and how far was asked anew for each older stroke at
each point. Now it is worked out once for each point (`laterLift`). Twelve strokes for each build on a made-up map of 457 strokes, 350 of them over each
other and seven large ones, in a sealed desktop page on the laptop with "power-saver", both orders, not on a Quest. Milliseconds, the middle one:

| | Before | After |
|---|---:|---:|
| Large brush: ground behind the hand | 862 (651 to 1,098) | 620 (266 to 792) |
| Large brush: finished after letting go | 3,422 (1,668 to 3,953) | 2,778 (1,801 to 3,239) |
| Large brush: longest picture after letting go | 640 | 636 |
| Small brush: ground behind the hand | 160 (56 to 257) | 136 (56 to 256) |
| Small brush: finished after letting go | 870 (233 to 1,094) | 836 (288 to 1,050) |

The small brush's difference is no larger than between two runs of one build. All of it is still far from what the sculpting test asks for: **keeping
something on high ground too is next.**

### A press just beside the map (asked by the orchestrator, 25 December 2026; to be built)

A line begins only where the trigger is pressed with the hand pointing at the ground. Pressed a moment too early, beside the map, nothing is
drawn until the trigger is let go, though the hand has long been over the ground. Wanted: the line begins where the ray first lands on the map,
as long as the trigger is still held and the press is less than about a second old. The hint comes only if it never lands. A press that began on
a menu, a panel or the headset's keyboard never becomes a line. If it causes lines nobody meant, it goes again. How a line is drawn and how
fast it follows stay as they are.

## Ten times faster on complex maps (2026-12-25)

The owner, from the headset, sent as a comment out of the live Forge: "I need
smoothing and other terrain tools to work like 10x faster on complex maps like this. Its bassicicly so slow its unusable."

**Decided:** this comes before the Forge's other work, right after the release that was already nearly ready.

1. **First, what is finished:** NSWP 2479, 2481 and 2488, with that release if the tests are green. On the made-up crowded map they
   take the large brush from 3.4 to 2.8 s until the ground is finished, and shorten the pause after letting go. That isn't ten times.
2. **Then the cause:** a new stroke is worked out through every older one below it. The older ground is to be kept as finished
   ground, with only the new stroke worked out on top. The list of strokes stays what counts for Undo, saving and other people.
   Out in the open the ground is kept that way since the release of 25 December. Beside caves, water and graded buildings it wasn't:
   there every stroke was slow, and not only the first. The attempt of 24 December helps exactly there. It had been set aside
   because the crowded map had no such place. `crowdedCave()` in `sites/forge/src/crowded.ts` now has all three.
3. **The first touch at a place** still worked through every older stroke. Helpers now get the ground ready where the brush points,
   before anybody draws, and the hand's own ground goes before the finishing of the last stroke. A large stroke only clears what
   it reaches. Built, not measured yet.
4. **Next:** showing the finished ground as soon as its pieces are there, and Smooth's own look at the heights.

**Live since 2026-12-25 (Forge e66c95d5, NSWP 2565):** the kept ground beside caves, water and buildings. On the desktop, on `crowdedCave()`, with the
small brush and Smooth, from the hand to the ground behind it: beside a room 445 and 437 → 31 and 31 ms, over a tunnel 113 and 110 → 27 and 28,
at the river 39 and 40 → 33 and 33. Finished after letting go: 565 and 576 → 209 and 202, 423 and 401 → 144 and 139, 255 and 256 → 188 and 185.
Not measured on a Quest.

**What got worse with it, cause not known yet:** the large brush at the wood with the river on the crowded map. The finished ground comes after
2645 and 2716 ms instead of 1914 and 1947. On the crowded hills the middle stayed (2798 and 2760 → 2696 and 2645), but the slowest single line
took longer (3056 and 2913 → 4590 and 3574). **First goal of the next step:** back to 1.9 and 2.8 s at least, then towards 300 ms.

**Goals, on the crowded map and on one with ten times as many strokes:** the ground behind the hand in under 50 ms, finished in under
300 ms after letting go.

**Found on 2026-12-26:** each large stroke lifts what was sculpted before it, and how far was worked out anew for all older strokes, on every
copy of the world a helper gets, also after a small stroke. Both builds in the comparison above do that. Now each large stroke's share is
remembered by its text and place (1.2 MB a helper with 450 strokes and 19 large ones, at most 65,536 places, given back after five minutes of rest),
and what lies below is only looked at where it could matter. In a script on the laptop, on the crowded map, one helper's lifts and its nine columns of
pieces: a large stroke at the river 790 to 990 → 45 to 70 ms, a small one on the hills after large ones 800 to 1080 → 30 to 90 ms. The same ground
in that and in 24 made-up worlds. Not yet timed in a browser.

**The end of the line (26 December).** On letting go, the preview still at the helpers was thrown away although it was worked out all the same, so the last
moment of a line, right under the hand, came only with the finished ground. It lands now. The points not yet sent at that moment still wait for the finished
ground: one more preview for them would cost its own time in front of it. Not yet tried in a browser; the sculpting trial prints it as `unseen`.

## Done looks like

- On the owner's Quest 3S, a short stroke and a long one both feel "instant" in the Quest tests' sculpting run, and the lag
  doesn't grow with the length of the stroke.
- The finished ground is exactly the same as today's for the same stroke, on every device.

## Not known

How far this goes on a Quest. Its processor is slower than the laptop's, and nothing has been measured there from hand to
ground. The Quest tests' sculpting run is live in Forge, and [Quest check 113](../owner-quest-checks.md), part B, asks for it.
