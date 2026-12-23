# BitBrowser as smooth as the Quest's own browser

- **Asked:** 2026-12-22 (UTC), by the owner: "bitbrowser needs to be as smooth as quest browser for this kinda stuff". And
  the same night: "bitbrowser and Forge performance are very important".
- **Who:** the BitBrowser session, with Performance on the analysis.
- **State (2026-12-22):** first comparison made; changes being built. **Nothing has been measured on a Quest after these
  changes.**
- **Related:** [bitbrowser-combatrig-quest-performance](bitbrowser-combatrig-quest-performance.md),
  [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md),
  [tests-say-where-they-ran](tests-say-where-they-ran.md).

## The first direct comparison (22 December, UTC)

The owner's Quest 3S, the same evening, the same map (Bellwater 640 m) and the same Forge build, nine views of three seconds.

| Browser | Frames a second, on average |
|---|---:|
| BitBrowser, one run | 43.7 |
| The Quest's own browser, two runs | 65.4 and 66.6 |

- **The world is the same work in both.** BitBrowser drew about as many triangles in every view but one, where one of the
  other two runs drew more.
- **In the three heaviest views** nearly every BitBrowser frame took two of the screen's refreshes, about 28 ms, where the
  Quest's browser took 16 to 18 ms.
- **Not certain:** the reports didn't name the browser then. The two fast runs are taken as the Quest's own browser because
  the owner said that is where they ran. Which BitBrowser build it was, its edge smoothing and the size of each eye's picture
  aren't known.
- Four older runs, 18 to 20 December, gave 34 to 37. They were on older Forge builds and probably in BitBrowser.

## What is being done

1. **BitBrowser's own shell was compiled without optimisation until now.** The next build turns it on (`-O2`). It was
   suspected once of making windows go missing, so windows are looked at again with it.
2. **Overlapped frames.** Today a page can't start its next frame until the headset has taken the last one, so a frame that is
   a little late costs a whole refresh. "Overlap frames in VR worlds" lets the next one start earlier. Being built, **off by
   default**.
3. **Less detail at the edges of the view** (foveation): only looked into so far, nothing built.
4. **Graphics time.** BitBrowser can give our own speed tests the headset's graphics time, which says whether the time goes to
   drawing or to waiting. Not tried on a Quest yet.

## Done looks like

Bellwater 640 m in BitBrowser within 5% of the Quest's own browser: the same Forge build, the same evening, on the owner's
Quest 3S. Then the same for COMBATRIG and our other heavy worlds.

## The smaller-picture test (decided 2026-12-23)

The best explanation so far, not proven: BitBrowser draws the whole picture at full sharpness, and the graphics chip has too
many pixels to fill. At Bellwater's fires it needed 25.9 ms where the Quest's own browser needed at most 17.0 ms.

Forge builds a test that shows one scene three times: full, with 44% fewer pixels, and full again. If the smaller picture saves a
quarter of the graphics work or more, a BitBrowser is built that stays sharp in the middle and draws the edges coarser. Below a
tenth, the explanation is wrong. The owner on where to test: "Only BitBrowser".

**State:** Forge builds it for its next release; BitPulse takes its results.
