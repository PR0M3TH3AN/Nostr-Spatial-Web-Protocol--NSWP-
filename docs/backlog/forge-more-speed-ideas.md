# The Forge: more speed that changes little or nothing to look at

- **Asked:** 2026-12-23, by the owner, in the Forge session: "Another performance wins like that you can think of?"
- **Who:** the Forge session.
- **State (2026-12-23):** a list, in the order proposed. Nothing is built. Item 3 is being timed.
- **Related:** [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md),
  [forge-plants-pass](forge-plants-pass.md), [headset-calls-per-eye](headset-calls-per-eye.md).

Figures are graphics time for both eyes on the owner's laptop, in its power-saver profile. None is from a Quest.

| | Idea | What is known |
|---|---|---|
| 1 | **Skip plants behind hills and walls.** The Forge leaves out what is outside the view, and never asks what is hidden | Plants are 4 to 10 ms of the slowest views. How much of that is hidden is not measured: first count it |
| 2 | **Near plants first, far ones after,** within each kind, so that covered leaves aren't worked out | The same idea as buildings before the ground, and no change to the picture. Not measured |
| 3 | **Paint and painted regions only where there is paint** | About 2 to 3 ms by subtraction at the fires and falls of Bellwater |
| 4 | **Bumps on the ground only near the viewer** | All bumps together are 1.2 to 1.6 ms, so this is the most it can give. Judged by pictures |
| 5 | **Both eyes in one pass** | The largest job, and the kit's, for every world. three's WebGL renderer doesn't offer it |

## Must hold

- Items 1 and 2 leave the picture as it is. A plant that comes into sight is there in the same frame, for both eyes.
- Finding out what is hidden costs less than it saves, also on the Quest's processor.
- Before and after are measured inside one page, in the same power profile.
