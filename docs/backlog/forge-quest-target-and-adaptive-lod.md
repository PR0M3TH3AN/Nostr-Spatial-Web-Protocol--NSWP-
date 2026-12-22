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
  **Quest tests → Trees, land and sea**. Live since 2026-12-22 (Forge c59d5a9d); the laptop has run it, the Quest comes next.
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

### The laptop's baseline (2026-12-22)

The laptop draws a test map's nine views at the Quest's eye size, 1680 × 1760 for each eye, and times its graphics chip. Three
passes on a quiet laptop (Forge 8f123506, Radeon 840M); they agree within about 7 %. The Quest's figures are the owner's
two runs of Bellwater in the Quest's own browser, on Forge 0801d858. The far trees changed between the two builds, so this is
a first rule and not a proof.

| View | Laptop graphics, three passes (ms) | Quest 3S, frames a second |
| --- | --- | --- |
| fires | 20.8, 20.5, 21.3 | 58.7 |
| falls | 21.8, 21.6, 21.3 | 61.7 |
| forest | 13.1, 12.9, 12.9 | 71.8 |
| village | 12.1, 11.9, 12.0 | 71.0 |
| crossing | 11.3, 11.8, 11.1 | 70.7 |
| pass | 11.8, 11.5, 11.4 | 68.5 |
| east | 12.8, 13.3, 12.6 | 67.7 |
| tower | 10.8, 10.3, 10.6 | 66.5 |
| return | 20.9, 20.4, 21.5 | 57.7 |

**The working rule is a ratio, not milliseconds.** The laptop's own speed moves from day to day: the same three views took 7.8 ms
on 21 December and 12.1 ms the day after. So every run times Bellwater's forest, village and crossing as well, from a build
that never changes (Forge 8f123506), and a view counts by its share of their average. Today that average is 12.1 ms.

- **Up to about 1.07 times:** such views ran at 66 to 72 frames on the Quest.
- **1.7 times or more:** 58 to 62.
- **Between:** nothing measured yet.

Two light views, tower and east, still ran at only 66 to 68 on the Quest. So the laptop's graphics time may not explain the
Quest by itself, and Bellwater's other six views will test the target that Palm Bay sets.

**The laptop has to be quiet.** With other work beside it (load 11) the same views came out up to 6 ms higher, and two passes
differed by up to 6 ms. Such a run says nothing.

Palm Bay fills the gap, since five of its views stand between the two groups:

| View | Laptop graphics, three passes (ms) | Times the reference | What the rule says |
| --- | --- | --- | --- |
| beach | 10.3, 10.1, 10.5 | 0.85 | near 72 |
| surf | 9.1, 9.3, 9.3 | 0.77 | near 72 |
| reef | 13.7, 13.9, 14.2 | 1.15 | between: the Quest will tell |
| palms | 17.2, 17.6, 17.0 | 1.42 | between: the Quest will tell |
| jungle | 15.5, 15.4, 15.2 | 1.28 | between: the Quest will tell |
| clearing | 17.0, 17.3, 16.7 | 1.41 | between: the Quest will tell |
| ridge | 19.6, 21.0, 19.7 | 1.63 | between: the Quest will tell |
| summit | 11.2, 11.2, 11.0 | 0.92 | near 72 |
| return | 10.0, 10.1, 9.7 | 0.82 | near 72 |

The owner's run of Palm Bay on the Quest settles where 72 is lost. BitBrowser runs slower than the Quest's own browser and
needs a rule of its own. A Quest run is still needed when a change moves the work between the page and the graphics chip,
since the laptop's processor is much quicker than the headset's.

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
