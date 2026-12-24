# BitBrowser: no build reaches the everyday browser before it has been started

- **Asked:** 2026-12-23, by the owner: "Can we add more testing and precautions to try and prevent this kinda crash before each release?"
- **Why:** "The latest Bitbrowser build crashes on startup" (the owner, the same day, about 2026-12-23-reports). 310 tests had passed, but
  none of them starts the whole app. It was the second such build in two days.
- **Who:** the BitBrowser session. It comes before new features there.
- **State (2026-12-23):** a working build is offered again. The plain start is written and being checked. The rest is ordered.

## The rules (the orchestrator's proposal under the owner's ask)

1. **A second app, BitBrowser Preview,** beside the everyday one, with its own data and its own updates. New builds go there first. The
   everyday app gets the same code only after Preview has opened twice on a Quest. A bad build then costs a try, never the browser.
2. **A start check on the desktop** before that: an old build with some data, the new one over it, two starts. It needs Google's Android
   emulator and its licence, which is the owner's to accept. It can't show the VR part, the graphics or the speed.
3. **Few new things in each build.** Engine and app never change in the same one.
4. **A plain start:** after two early crashes of the same build, BitBrowser opens without the last tabs and without what is new. The tabs
   are kept. Why it stopped is sent first, once the note about reports has been seen.
5. **The way back is ready before a release:** the last build the owner confirmed, with a higher number, checked and waiting.
6. **A table of builds** that says who started each one, where and how often. "Tests pass" and "has been started" are two columns, and
   every message that offers a build says it first.
7. **Tests of the start-up code with data left by older builds,** broken and half-written files included.

## Done when

A build with a fault at the start, made on purpose, is stopped by these steps before it reaches the everyday app.
