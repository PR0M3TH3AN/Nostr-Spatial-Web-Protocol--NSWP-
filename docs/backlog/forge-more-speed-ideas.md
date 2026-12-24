# The Forge: more speed that changes little or nothing to look at

- **Asked:** 2026-12-23, by the owner, in the Forge session: "Another performance wins like that you can think of?"
- **Who:** the Forge session.
- **State (2026-12-23):** the owner: "Yes build all of these". Each is tried in the order below, and only built where it helps.
- **Related:** [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md),
  [forge-plants-pass](forge-plants-pass.md), [headset-calls-per-eye](headset-calls-per-eye.md).

Figures are graphics time for both eyes on the owner's laptop, in its power-saver profile. None is from a Quest.

| | Idea | What is known |
|---|---|---|
| 1 | **The ground under a painted region is worked out once.** Where a region covers fully, the ground below it was worked out and thrown away | Tried, and not taken: the same picture, but no faster. Against the old way: 0.4 ms slower at the fires of Bellwater, 0.3 faster at the falls, 0.1 slower in the village, 0.5 slower on the hill |
| 2 | **Near plants first, far ones after,** within each kind, so that covered leaves aren't worked out | No gain that can be measured in seven of eight views. On Palm Bay's ridge, the slowest view, 1.6 to 2 ms of about 21, nearly all of it from a few whole oaks standing one behind the other. So only the whole trees near the viewer are put in order: 22.4 ms before, 20.7 after. Built, for the release after 23 December |
| 3 | **Skip plants behind hills.** The Forge leaves out what is outside the view, and never asks what is hidden | Measured, and not built: no gain in any of eight views. Hills hide 14 of 1,381 plants in Palm Bay's jungle, and at most 356 of 1,488 on Bellwater's hill, nearly all of them already flat pictures. **Correction:** the shares and the 0.8 ms written here earlier on 23 December were wrong. The test had the plants too low and took out some in plain sight. Walls are not measured: this comes back with the [building designer](forge-building-designer.md), for rooms one can't see |
| 4 | **Bumps on the ground only near the viewer** | All bumps together are 0.5 to 0.6 ms at Bellwater, and a line could show. Last, and only if a figure from a Quest says it is worth it |
| – | **Both eyes in one pass:** on hold | Our renderer can't do it, BitBrowser's engine doesn't offer it, and it saves processor time where graphics is the limit. See [the performance list](../todo/performance.md) |

After 2 and 3: flat pictures nearer to the viewer for tree ferns, bananas and bamboo, judged by pictures.

## Must hold

- Items 1 to 3 leave the picture as it is. A plant that comes into sight is there in the same frame, for both eyes.
- Finding out what is hidden costs less than it saves, also on the Quest's processor.
- Before and after are measured inside one page, in the same power profile.
