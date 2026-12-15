# The room's notice in one line, so a tab's rows never need a scroll

- **Asked:** 2026-12-15, by the orchestrator (a UX decision): "keep the owner's one sheet size, and shrink the room
  notice instead. It becomes one line, "You are in the room", with a "More" that opens the rest in place. Sign in
  must never need a scroll on a phone or at a desk."
- **Who:** the NSWP builder (the kit: `packages/sdk/src/room-controls.ts`, `carriedWords`; the sheet's strip of said
  lines in `packages/sdk/src/ui/hud.ts`; the headset console's own copy of the strip; the kit docs, the template's
  README/RULES.md where they quote the notice, the `plugins/bitportal-kit` skills). Its own kit PR, after the
  template's game example (template 271), the kit-drawn menu docs and game-standard's kit-menu rows.
- **State:** merged (NSWP 1653, 2026-12-15): the one line and More at a desk and on a phone, carried up to a client;
  game-standard fails a Sign in row that needs a scroll. Then More pressable in a headset (the orchestrator: "VR is
  the point: the headset should be able to read the rest too"), on the said line by the ray and trigger and in the
  sheet's layout (`says-more`): its own PR. Next: the next kit release, then the owner's look on a phone and in the
  Quest.

## What is wrong today

A visitor who joins a room is told where they stand in the sheet's strip of said lines (`carriedWords`, from
"arrived"): "You are in the room: others here can see you. Your microphone is off: Mic, beside Leave, turns it on.
Leave is where Join was. Arrive unseen, in Room, keeps you out until you join." That is three lines on a phone and on
a desk's sheet.

The sheet is one size on every tab (the owner, 2026-11-24: "The menus size should be the same across all tabs. So the
tabs always stay at eye level"; `sizeSheet` in hud.ts). Its size counts one line of the strip; longer words take
their extra lines from the room left over, then from the foot of the rows' own scrolling list. So on a short tab the
notice pushes the last rows below the fold.

**Evidence:** game-standard's kit-menu rows (branch `game-standard-kit-menu`, 2026-12-15) on the template's example
game (template 271: a "Lantern Run" tab with Pause, Start over and Sign in). On a phone (390 × 844) and at a desk
(1100 × 700) the trial printed:

```
note: desk: Sign in was below the fold of the tab's list; scrolled to by the wheel
note: phone: Sign in was below the fold of the tab's list; scrolled to by the wheel
```

On the phone the sheet was held at 359 px (its cap 591 px): the rows' list had 122 px for 174 px of rows, the strip
88 px for the notice. The game's Sign in row, its third, was under the list's fade, and a tap where it was drawn
landed on the tab's note.

## What to build

- The notice is one line in the strip: "You are in the room", with a **More** press beside it that opens the rest in
  place (the strip grows; nothing else opens, the tab stays). The other words of `carriedWords` ("still in the
  room…", the microphone's state) are kept the same way: one line, the rest behind More.
- The one sheet size stays as the owner asked; the strip's one line is already part of it.
- The headset console's strip the same: one line, More beside it.
- game-standard: a row below the fold of a game's tab is a failure, not a note.

## Checks

- A unit test of the words: the one line, and the rest only behind More.
- game-standard on the template's example game, at a desk and on a phone, with the notice up: Sign in pressed without
  a scroll, and the row fails if it ever needs one.
- The sheet's size tests (`sizeSheet`): unchanged sizes on every tab.
