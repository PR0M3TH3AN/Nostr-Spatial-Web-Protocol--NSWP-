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
  (`pressed(i)` on `selectstart`), or the other once it moves of itself, more than 2° or 2 cm within half a second
  (`LEAD_HAND`). A hand held still, its slow drift or a tracker's shake, never takes it. Before any press or move, the
  last hand shown, as before.
- Each frame `order(poses, seconds)` gives the hands lead first; the page aims with each in turn and lights the first
  target found (the card, a menu row or key, a panel, a door or its tile, the floor), and nothing from the hand after.
  The lead pointing at nothing (the sky) falls back to the other.
- Our worlds' page writes what it lit to `state.aimLit` (`hand`, `lead`, `menu`, `panel`, `door`, `card`).

## Checked

- `packages/sdk/test/lead-hand.test.ts`: the press leads, a move past 2 cm or 2° leads, shake and drift never do, the
  lead moving keeps it, a hand gone gives it up.
- `trials/two-hands-aim.mjs`, the Gallery in a made-up Quest 3: hands apart at two menu tabs, two keyboard keys and two
  doors; before a press the hand moved last is lit; the left presses and the left's is lit, only that; then the right.

## Still to do

- BitPortal: its room (`src/walk/main.ts`, `pointed = thing ?? pointed`), `/go/`'s chamber and `/computers/` have the
  same fault. It takes `nswp-sdk/three` and not `nswp-sdk`, so the kit hands `createLeadHand` and `LEAD_HAND` from
  there too (2026-12-16); BitPortal takes them with the release after.
- The template: take `createLeadHand` in `src/plumbing/boot.ts` with the release after this, re-record its plumbing in
  that PR, and its README/RULES where they speak of pointing.
