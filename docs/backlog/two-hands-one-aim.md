# Two hands pointing, one thing lit: the lead hand's

- **Asked:** 2026-12-16, by the orchestrator, found by Worlds in COMBATRIG: with both hands pointing, the lit menu row,
  panel and door followed the last controller in the page's loop (usually the right), even while the left pressed. The
  press itself picked right, by its own ray, so what was lit and what was pressed differed.
- **Who:** the NSWP builder (the kit and our worlds' page); the template's page with the release after (its
  `src/plumbing/boot.ts`, about lines 1969–1997 at 0206a79, re-recorded in that template PR).
- **State (2026-12-16):** merged: the kit and our page (NSWP 1786, f401943f) in kit 0.163.0; the template's page in
  template 294 (ac31a3f). From `nswp-sdk/three` too in NSWP 1801, for BitPortal.

## The fault

Both pages walked `controllers` in order each frame and kept whatever each hand found: `button = onMenu`,
`panelAimed = onPanel`, `aimed = door` (the template: `aimed = gate ?? aimed`), `tile = offerAt() ?? tile`, the floor's
reticle and, in ours, the crossing's card. The later hand won wherever it pointed at anything. Our page had it too, and
more widely than reported (the card, the door's offer tiles and the reticle as well).

## The fix

- `createLeadHand()` (packages/sdk/src/lead-hand.ts, from `nswp-sdk`): the lead is the hand that last pressed
  (`pressed(i)` on `selectstart`), or the other once it moves of itself, then more than 2° or 2 cm within half a second
  (`LEAD_HAND`; since 2026-12-23 it is 10° or 8 cm, see below). A hand held still, its slow drift
  or a tracker's shake, never takes it. Before any press or move, the last hand shown, as before.
- Each frame `order(poses, seconds)` gives the hands lead first; the page aims with each in turn and lights the first
  target found (the card, a menu row or key, a panel, a door or its tile, the floor), and nothing from the hand after.
  The lead pointing at nothing (the sky) falls back to the other.
- Our worlds' page writes what it lit to `state.aimLit` (`hand`, `lead`, `menu`, `panel`, `door`, `card`).

## Checked

- `packages/sdk/test/lead-hand.test.ts`: the press leads, a move past 2 cm or 2° leads, shake and drift never do, the
  lead moving keeps it, a hand gone gives it up.
- `trials/two-hands-aim.mjs`, the Gallery in a made-up Quest 3: hands apart at two menu tabs, two keyboard keys and two
  doors; before a press the hand moved last is lit; the left presses and the left's is lit, only that; then the right.

## The other hand hangs (2026-12-23)

Found by BitPortal, asked of the kit by the orchestrator: with one hand at a board and the other hanging, the pointer went
out. A hanging hand sways about 3 degrees, more than `LEAD_HAND`'s 2, so it leads; it points at the floor, and there the
search ended. In the kit's own test with made-up movements the line was gone all the time on a hung panel, a world's sign
and the crossing's card. Only the kit's menu on the arm or in front was safe: with it up a page doesn't count the floor.

Two mends. `createMenuAim` asks the other hand wherever the lead is on nothing to press, the floor included. And
`createLeadHand` itself changes over only by a press or a clear movement: 10 degrees or 8 cm within half a second, at most
once a second. Both carried alike, as a stick's walking and turning do, is no movement of a hand.
The figures are BitPortal's, measured with two swaying arms; the kit's test plays the same movements.

## Both hands at a menu (2026-12-24)

Found by BitPortal's trial: with both hands at a menu, each swaying three degrees, the line changed hands 32 times in
20 seconds. A hand kept it for 0.4 s on an empty place, and an arm's sway over a button's edge takes up to 0.8 s. Now
1.5 s (`MENU_AIM.keepsS`); a press or a clear movement of the other hand still takes it at once. The price: a hand left
resting on an empty place of a menu keeps the line about a second longer.

That alone left some hops (BitPortal's second trial, the same day): the lead was asked first each frame, so a hand the line
had been lent to lost it at its own first empty place. Now the hand that has the line is asked first. A lead that was clearly
moved has it where it arrives (`MENU_AIM.arrives`), not in passing: swung over the menu's edge and back, it had it, lost it
and had it again. While the other holds its trigger, only a press takes it.
The hand that had the line, swung off the menu and back, has it again: the other leads from when it was given the line
(`given`), so coming back is a clear movement (BitPortal's third trial).

## Still to do

- BitPortal: its room (`src/walk/main.ts`, `pointed = thing ?? pointed`), `/go/`'s chamber and `/computers/` have the
  same fault. It takes `nswp-sdk/three` and not `nswp-sdk`, so the kit hands `createLeadHand` and `LEAD_HAND` from
  there too (2026-12-16); BitPortal takes them with the release after.
- The template: take `createLeadHand` in `src/plumbing/boot.ts` with the release after this, re-record its plumbing in
  that PR, and its README/RULES where they speak of pointing.
