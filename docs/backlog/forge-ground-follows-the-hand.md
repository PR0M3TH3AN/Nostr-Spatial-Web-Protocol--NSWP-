# Forge: the ground follows the hand

- **Reported:** 2026-12-22 (UTC), by the owner, after sculpting in Forge on the Quest 3S in the Quest's own browser: "ok i
  ran both tests in the quest browser. They were ok. Seemed pretty smooth. The terrain edit was maybe half a second lag and
  longer strokes took longer than that". And: "i saw that we were hitting about 80FPS in quest browser at some point in the
  terrain edit test."
- **Who:** the Forge session.
- **State (2026-12-22):** a likely cause is found and two changes are on branches. Neither is merged or timed in a full run.
- **Related:** [forge-engine-areas](forge-engine-areas.md),
  [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md).

## What is known

- The frame rate held while sculpting. What lags is the ground: it changes shape about half a second after the hand moved,
  and later on a long stroke.
- **Why (from timing one background worker on the laptop, not hand to ground):** for each preview, every worker first cuts
  all of the map's streams again, about a quarter of a second in those runs, before it gets to the ground under the brush. More workers
  don't help with that part.
- Only one preview runs at a time. A point drawn just after one has started waits for that one and then for its own.

## What is being tried

1. **Cut only the streams near the stroke.** In the same timings the first piece fell to between 2 and 21 ms.
2. **Workers that share out what is left** (NSWP 1986), which should mostly shorten the wait after letting go.

Each goes in only if it is clearly faster in repeated runs: for the first, the middle time while drawing at least a third
lower. If the longest waits are still over a tenth of a second, the next step is to send the pieces nearest the hand first.

## Done looks like

- On the owner's Quest 3S, a short stroke and a long one both feel "instant" in the Quest tests' sculpting run, and the lag
  doesn't grow with the length of the stroke.
- The finished ground is exactly the same as today's for the same stroke, on every device.

## Not known

How far this goes on a Quest. Its processor is slower than the laptop's, and nothing has been measured there from hand to
ground. The Quest tests in kit 0.173.0 say that figure, once they are live in Forge.
