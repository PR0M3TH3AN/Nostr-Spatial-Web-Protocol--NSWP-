# The menu on the arm stays with its arm, not the hand pressing it

- **Asked:** 2026-12-16, through the orchestrator, from BitPortal (seen in a trial on its runner's job 44; real for a
  person): the menu open on the left forearm, the right hand pressing a row; then the left palm turned down, and the
  menu moved to the right wrist and stayed open (`{"showing":true,"open":true,"mount":"wrist","arm":"right"}`),
  instead of going away.
- **Who:** the NSWP builder (`packages/sdk/src/arm-up.ts`, `console.ts`, `engine-hands.ts`).
- **State (2026-12-21):** live since kit 0.167.0 (2026-12-16), in every world. The owner's Quest check 108 is open.
  Earlier state: built, in its PR (2026-12-16).

## What it was

`palmUpNow` lets the other hand take the arch when that hand passes `ARM_UP`, refused only while it is `busy`. In the
kit's console `busy` was a gamepad button held right now, so the moment the trigger was let go, the pressing hand
counted as free. A right hand aiming down at the menu from close in can have the inside of its wrist turned to the
eyes; held for `ARM_UP.showAfter` (0.3 s) once the left palm was turned down, `createArmKeeper` moved the arm to it,
and the open menu with it.

## The fix

A hand that is using the menu can't take it to its own arm. In the kit's console that means its ray is on the menu, the
arch, the world's tile or a said line's More (`pick`, by the grip the ray starts nearest: `rayHand`), or it pressed
something, then or in the last `ARM_UP.heldAfter` (1 s): it counts as `busy` (`createHandsInUse`). One second, not the
half second first asked: the menu on the wrist goes with the forearm as it falls, so the ray leaves it at once, and at
0.5 s the hand came free just as the arm went (`hideAfter`, 0.5 s) and took it in the trial; the arm must be gone first. Keeping is
unchanged: the menu's own arm holds it as before. A world of another engine says the same with `pointing: true` on
the pad whose ray is on its menu (`hands()`, engine-hands.ts). Its presses count for a second as they do here.

Seen in `trials/arm-menu-pressing-hand.mjs` (the Gallery, a made-up Quest 3). It finds a roll of the right wrist that
brings the arch to the right arm on its own, then presses a tab with the hand so rolled, its ray kept there, and lowers
the left hand. The menu must go, never to the right wrist; and the same hand, so turned with the menu gone from where
it points, still brings the arch as before. Unit tests: `arm-up.test.ts` ("a hand using the menu") and `engine-hands.test.ts`.
