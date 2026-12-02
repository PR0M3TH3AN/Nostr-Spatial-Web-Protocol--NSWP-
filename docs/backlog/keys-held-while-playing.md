# The browser's close shortcuts don't end a game

- **Asked:** 2026-12-02, by the owner, in the agents session, playing the
  wave yard on a desk: "using shift while pressing W seems to close the
  browser window", then "maybe i hit ctrl. either way that needs to be
  disabled".
- **Who:** the agents session first, in its playground (D194,
  `embed/keep-open.ts`); then the kit and BitPortal's shell. Not briefed for
  the kit; no names given.
- **State:** built in the playground, not yet tried by the owner in his own
  browser. Nothing in the kit.

## What it is

Nothing in a page closes a window. In Chromium browsers Ctrl+W closes the
tab and Ctrl+Shift+W the whole window, and a page can't turn those off in
an ordinary tab. A game moved with W, run with Shift and crouched with Ctrl
(or C) puts those three keys under one hand.

Two things a page can do, both the browser's own:

- **Ask before the page is left** (`beforeunload`) while a game is being
  played, so a slip is a question and not a lost game.
- **Hold the game's keys in full screen** (the Keyboard Lock API,
  `navigator.keyboard.lock`), so Ctrl+W there is only W. Escape is never
  held: the browser keeps it as the way out of full screen.

## For the kit (the orchestrator's view; not briefed)

- The kit owns full screen and the intense way of moving, and it now knows
  what a place means (`controls.means`) and how the visitor plays
  (`controls.moving()`). It could hold the keys whenever full screen and the
  intense way are both on, and ask before leaving while a world says it is
  being played (`setPlaying`), with nothing for a world to do.
- **Under a client, the keys are the client's page's to hold,** since it is
  the page that is full screen: BitPortal's shell would hold them for the
  world below, on the world's word that it is being played. A world's frame
  is given no new permission for it, and nothing is added to the frame's
  `allow`.
- **Not every browser has it** (Chromium's do; Firefox and Safari don't):
  there the kit can only ask before leaving, and say so.
- **Never Escape, never the menu's key,** and given back the moment the
  round ends or full screen is left.
- A plan first when it is briefed: it touches what the shell does with the
  keyboard for a world, which is a thing to design once.
