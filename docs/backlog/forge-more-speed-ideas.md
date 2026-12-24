# The Forge: more speed that changes little or nothing to look at

- **Asked:** 2026-12-23, by the owner, in the Forge session: "Another performance wins like that you can think of?"
- **Who:** the Forge session.
- **State (2026-12-23):** the owner: "Yes build all of these". They are built one by one, in the order below. Nothing is built yet.
- **Related:** [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md),
  [forge-plants-pass](forge-plants-pass.md), [headset-calls-per-eye](headset-calls-per-eye.md).

Figures are graphics time for both eyes on the owner's laptop, in its power-saver profile. None is from a Quest.

| | Idea | What is known |
|---|---|---|
| 1 | **The ground under a painted region is worked out once.** Where a region covers fully, the ground below it was worked out and thrown away | Painted regions cost 1.2 ms at the fires of Bellwater and 0.6 ms at the falls, with buildings drawn first. Nothing measurable in Palm Bay's clearing. Built, being compared |
| 2 | **Near plants first, far ones after,** within each kind, so that covered leaves aren't worked out | Tried in four views of Bellwater: no gain that can be measured. Palm Bay's jungle is being measured. It is built only if it helps there |
| 3 | **Skip plants behind hills and walls.** The Forge leaves out what is outside the view, and never asks what is hidden | In the same four views hills hide 21 to 35 % of the plants in view, and 13 to 33 % of their triangles. Leaving them out saved at most 0.8 ms, and mostly nothing measurable. Palm Bay is being measured |
| 4 | **Bumps on the ground only near the viewer** | All bumps together are 0.5 to 0.6 ms at Bellwater, and a line could show. Last, and only if a figure from a Quest says it is worth it |
| – | **Both eyes in one pass:** on hold | Our renderer can't do it, BitBrowser's engine doesn't offer it, and it saves processor time where graphics is the limit. See [the performance list](../todo/performance.md) |

After 2 and 3: flat pictures nearer to the viewer for tree ferns, bananas and bamboo, judged by pictures.

## Must hold

- Items 1 to 3 leave the picture as it is. A plant that comes into sight is there in the same frame, for both eyes.
- Finding out what is hidden costs less than it saves, also on the Quest's processor.
- Before and after are measured inside one page, in the same power profile.
