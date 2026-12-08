# The browser's close shortcuts don't end a game

- **Asked:** 2026-12-02, by the owner, in the agents session, playing the
  wave yard on a desk: "using shift while pressing W seems to close the
  browser window", then "maybe i hit ctrl. either way that needs to be
  disabled".
- **Who:** the agents session first, in its playground (D194,
  `embed/keep-open.ts`); then the kit and BitPortal's shell. Not briefed for
  the kit; no names given.
- **State (2026-12-08):** live: crouch on Ctrl (NSWP 863) and a game a slip
  of the fingers can't close (NSWP 866) in kit 0.112.0; the view going down
  with crouch and the browser's Ctrl shortcuts refused under a client in kit
  0.113.0 (NSWP 871, 875). The owner's own check in his Brave (his check 28)
  is open.
  Earlier state: built in the playground, not yet tried by the owner in his own
  browser. In the kit, planned in `docs/plans/keys-held-while-playing.md`:
  crouch on Ctrl (step 1, PR 863, merged 2026-12-02); asking before
  leaving, the keys held in full screen and the refusals, with the kit's
  keys counting as themselves while crouched on Ctrl (step 2, in the pull
  request after it). Not live until a release has them.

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

## 2026-12-02, later: crouch on Ctrl (D195)

- **The owner,** after the first guard: "It still closes. Can we make
  crouch ctrl?" The playground now has crouch on the left Ctrl with C as an
  alternative, asks before leaving from the first step anywhere, goes full
  screen at a press whenever the mouse is aiming, and refuses Ctrl with the
  game keys what a page may refuse (save, bookmark, reload). Not yet tried
  in his Brave.
- **For the kit's table** (`MEANING_TABLE`, core): crouch at an intense desk
  is C, held, by the orchestrator's choice on 2026-12-01. His ask was for
  the playground; it is put to him for the kit with this entry's piece,
  since a Ctrl binding without the keys held is the trap itself. If Brave
  doesn't hold the keys in full screen as Chrome does, Ctrl is the wrong
  key anywhere.
- **Found the same day in the kit:** in a headset nothing the kit says is
  seen (the HUD isn't drawn and the console shows no said line). Briefed to
  the builder as a small piece of its own, ahead of the controls plan's
  step 5.

## 2026-12-02, later still: it holds in his Brave, and Ctrl is crouch (D196)

- **Tried by the owner in his own Brave:** in full screen with the keys
  held, the window "Stays open". So Brave holds the keys as Chrome does,
  and the guard works where it can.
- **His word on crouch:** "ctrl for crouch should be the default all the
  time in full screen or not." Said of the playground; taken for the kit's
  table too when this piece is built: crouch at a desk, intense and casual,
  is the left Ctrl, held, with C as well (it was C, held, by the
  orchestrator's choice of 2026-12-01). The view's height going down with
  it at a casual desk is the kit's to do.
- **So this entry's piece is wanted with it,** not after: with crouch on
  Ctrl, Ctrl+W in an ordinary tab is one slip from a closed tab. The kit
  can ask before leaving anywhere, and hold the keys in full screen.
  Whether to plan it next is put to the owner.

## 2026-12-02: the owner's answer

Asked with the orchestrator's recommendation and its reasons beside it, the
owner, 2026-12-02: "I agree to all. Yes".

**Planned next, after kit 0.111.0:** crouch on Ctrl, as his words had it
("ctrl for crouch should be the default all the time in full screen or
not"), with C as well; asking before the page is left while a world says
it is being played; the game's keys held in full screen; under a client,
the shell's page holds them. A written plan to the orchestrator first
(the NSWP builder), then the kit and BitPortal's shell.
