# Ten times faster on the Quest

- **Asked:** 2026-12-23, by the owner: "Can we swarm some agents specifically for looking at 10x performance gains on Quest and
  Bitbrowser for bitportal and forge worlds? This should be without any noticable drop in quality or usability. This swarm should
  report its findings and an implementation plan to each session area. And let you know as well what they find."
- **Who:** five reading agents of the orchestrator; Performance checks their figures; each session builds its own part.
- **State (2026-12-23):** all five parts are read, and each session has its plan. Nothing is built or measured yet.
- **Related:** [performance-whole-stack](performance-whole-stack.md), [forge-more-speed-ideas](forge-more-speed-ideas.md),
  [bitbrowser-as-smooth-as-the-quest-browser](bitbrowser-as-smooth-as-the-quest-browser.md).

## The five parts

1. The Forge on the graphics chip: ground, plants, light, water.
2. BitBrowser's engine: a frame's way from the page to the headset.
3. Drawing fewer pixels and fewer whole frames.
4. The Forge's page work: size of worlds, sculpting, saving, opening.
5. BitPortal and the kit: stepping through a door, the menu, the lobby, two pages at once.

## What they found (read from code and earlier figures; nothing was run)

- **A frame can't be ten times cheaper without losing what one sees, and needn't be.** 72 frames a second need about 2.2 to 2.6
  times less graphics work in the Forge's heaviest views, and 1.1 to 1.7 times in the others.
- **Large factors look possible where people wait:** a door's checks run one after the other; the Forge builds a whole world in one
  go on its first open; a second visit fetches and makes everything again.
- **Size:** ground cost grows slowly with a map, so about ten times the area looks possible once plants follow the view.
- **No part's cost is known on a Quest.** One short test in the Forge answers most of it, and decides what is built.

| Part | First steps |
|---|---|
| BitPortal | a door's checks side by side, later begun when a door is neared; the wait from press to leaving counted |
| Kit | world scripts kept for good; pointing at a menu row or a key doesn't redraw the sheet |
| Forge | marks from door to standing; nothing fetched twice; the test "What costs what"; the first open in steps |
| BitBrowser | the app names itself a Quest 3 and 3S app; a trial with the higher clock; softer edges of view as a trial, off at first |
| Performance | checks the figures and fixes each test's limits before it is run |

## Must hold

- No noticeable loss of quality or use. Where a picture could change, it is judged in a headset.
- Every figure says whether it was measured on a Quest, measured on the laptop, published by somebody, or worked out.
- Each gain has a cheap first test with a figure that decides, before anybody builds it.
