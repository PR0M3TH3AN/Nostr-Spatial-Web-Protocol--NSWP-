# The Forge: plants appear at once as outlines, then fill in

- **Asked:** 2026-12-24, by the owner, in the Forge session: "We could load in a very fast and low poly wireframe version of
  plants and trees then load in the models at the correct LOD when the system has the available resources. So things don't
  hitch". And: "That could be like an extra dev LOD level".
- **Who:** the Forge session.
- **State (2026-12-24):** written down, not built.
- **Related:** [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md),
  [forge-more-speed-ideas](forge-more-speed-ideas.md), [forge-plants-pass](forge-plants-pass.md)

## What is there today

- A tree is its full shape close by and a flat picture of itself farther off.
- The flat pictures are made one plant at a time in a worker: first a quick small one, then the sharp one. Until the first is
  there, the plant stands as its solid far shape.
- So the far half already comes in steps. The full shapes don't: they are made, sent to the graphics chip and drawn when they are
  asked for, however busy the frame is.

## What to build

1. **An outline for every kind of plant.** A trunk line and a few strokes for the crown, in the plant's real height and
   width and in its own muted colour. One small shape for each kind, all in one draw. It stands the moment the world knows
   where its plants are.
2. **A queue that fills in.** Nearest and in view first. Each step only starts when the frame has time left: outline → quick
   picture → sharp picture or full shape. Making a shape, sending it and its first draw are separate steps, since each of
   them can hitch by itself. The outline alone doesn't cure a hitch. The queue does.
3. **A level the builder can choose.** In **View**: plants as outlines, always. Then a builder sees the ground through a dense wood
   while sculpting, and a heavy world stays quick to edit. Speed tests can use it too, to tell what the plants cost.
4. **Going back.** When the device falls behind while someone builds, new plants stay outlines a little longer.

## Decided so far

- Outlines are for the editor and for the first moments of loading. A visitor in a finished world shouldn't walk among them:
  there the quick flat picture comes first, and it fades in. The owner doesn't want a low-poly look mixed into the real one.

## To find out first

- Where the hitches come from now, step by step, on a Quest: "What costs what" and the opening report give the figures.
- Thin lines flicker in a headset. Try a few thicker strokes, or a see-through solid shape, and look at both there.
- What it costs: triangles and draws at each level, and a full view on the laptop, before and after.

## Must hold

- Saved worlds don't change. Outlines are never saved and never published.
- Nothing jumps: each plant has the same place, height and turn at every level.
- A speed test waits until everything is filled in, or says which level it measured.
