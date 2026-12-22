# The Forge: a laptop target from the Quest, and detail that adjusts itself to 72 fps

- **Asked:** 2026-12-21, by the owner: "so we will need to use our bitpulse/Forge performance test intigration to run a
  test on a map on the quest. Then compaire how that same test performs on this laptop. This should give us a target
  frame rate on this laptop to get the quest in the ballpark. The goal with Forge is to make our LOD system to do all
  the performance adjustment so we can make arbatraraly large and detailed worlds that adjust to the quests/bitbrowsers
  ability to render them near a 72 fps target." Then: "the bitpulse performance test integration is important".
- **Who:** the Forge session, with its Performance specialist (forge-performance) and Performance across the stack.
- **State (2026-12-21):** planned. It answers the checklist's decision on the Forge's Quest target.
- **First answers from the Quest (2026-12-22, UTC):** Bellwater 640 m at 65.4 and 66.6 frames a second in the Quest's own
  browser, 43.7 in BitBrowser ([bitbrowser-as-smooth-as-the-quest-browser](bitbrowser-as-smooth-as-the-quest-browser.md)).
  The laptop's half isn't set beside them yet.
- **The laptop stands in for the Quest (2026-12-22):** the owner: "Using a target framerate on this laptop as a stand in
  for the quest." The laptop is measured on the build the Quest ran, view by view, and the target follows from it.
- **A second test map (2026-12-22):** the owner: "can you setup a new test world with a button and bitpulse integration
  so i can load it in and do a quest test on the new trees, terrain and water then we can run that test on the laptop and
  get a new baseline performance target on this laptop so we can move faster without needed to test everything on quest?
  make sure we have the latest Forge and BitBrowser live so i can check both at the same time." It is Palm Bay 640 m:
  **Quest tests → Trees, land and sea**. Built; the Quest run and the laptop's own come next.
- **Related:** [forge-engine-areas](forge-engine-areas.md), [forge-roadmap-survey-and-far-lod](forge-roadmap-survey-and-far-lod.md),
  docs/owner-quest-checks.md (check 113).

## Part 1: the laptop target, measured from the Quest

The BitPulse performance test is the backbone of this, and the owner calls it important. It must give the same
readout from the same test on every device: the Quest in BitBrowser, the laptop, the desktop. It must also be
repeatable from a recipe link and the wrist, so anyone can run it and compare. Gaps in it come first.

1. **On the Quest (the owner, Quest check 113):** the BitPulse "Test this map locally" runs at Lantern Tarn, the
   Bellwater 640 "Compare locally" nine views, and the zoomed-out strokes, on one named Forge build.
2. **On the laptop (the Forge session):** the same build, the same maps, the same viewpoints and the same 30 s runs,
   with the same BitPulse readout. Both sides record FPS, p95, peak, draws and triangles.
3. **The ratio:** per test, the laptop's frame time against the Quest's. From it, a laptop target: "the laptop at X ms
   means the Quest near 72 fps". It goes into AREAS.md's budgets and every Forge PR reports against it.
4. **Kept honest:** the ratio is measured again whenever BitBrowser, the Quest's software or the renderer changes a
   lot. Draws and triangles are compared directly, since they don't depend on the machine.

### The first figures side by side (2026-12-22, Bellwater 640 m, Forge 0801d858)

The laptop draws the same nine views at the Quest's eye size, 1680 × 1760 for each eye, and times its graphics chip. Two
passes on a quiet laptop. The Quest's figures are the owner's two runs in the Quest's own browser.

| View | Laptop graphics, two passes (ms) | Quest 3S, frames a second |
| --- | --- | --- |
| fires | 21.5, 24.3 | 58.7 |
| falls | 24.5, 26.3 | 61.7 |
| forest | 16.2, 13.9 | 71.8 |
| village | 20.2, 13.5 | 71.0 |
| crossing | 15.9, 20.4 | 70.7 |
| pass | 15.8, 19.9 | 68.5 |
| east | 16.2, 16.1 | 67.7 |
| tower | 17.0, 11.6 | 66.5 |
| return | 22.5, 22.4 | 57.7 |

**The working rule:** a view that takes the laptop about 16 ms or less is near 72 frames on the Quest. One that takes 21 ms or
more is well short of it. Between the two the laptop can't say: its passes differ by up to 7 ms on the same view, so nothing
there is a gain or a loss until it repeats. The rule holds for the Quest's own browser on this one build and map. Palm Bay
tests it on plants and sea. BitBrowser runs slower and needs a rule of its own.

## Part 2: detail that adjusts itself (the real goal)

Worlds of any size and detail, drawn near 72 fps on whatever is showing them (a Quest in BitBrowser, a laptop, a
desktop), with no per-world tuning:
- **One governor** watches frame time every frame and sets a detail level: terrain levels, plant density and
  distance, shadows, far structures and effects. It lowers detail quickly when frames run long and raises it slowly
  when there's room, so it never flickers.
- **Each system takes its share:** a world says what matters most (the ground near you, then the plants, then the far
  view), and the governor trims the least important first.
- **Streaming follows it:** Blossom pages load by pose and by the detail level the device can hold.
- **Shown, not hidden:** the performance monitor shows the level the governor chose and why.
- **Tested in the trials:** a slowed-down machine settles to a lower level and stays near the target; a fast one
  climbs back up.
