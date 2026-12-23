# What the kit says lies over the wrist that wears the menu

- **Asked:** 2026-12-23, by the orchestrator, from the NSWP builder's pictures of long lines on the arm: "Yes: draw the kit's lines over
  the wrist that wears the menu, and under the other hand." Decided for the owner, who wrote the same day: "Try to make as many
  decisions for me to keep things moving. Try to answer in the way I would. Keep user experience and the overall vision in mind."
- **It is one exception** to the owner's rule of 2026-11-24 ("make sure that the menu is not drawn above the hands in VR", then "ok lets
  draw the hands last", [hands-in-a-headset](hands-in-a-headset.md)). They judge it on their Quest, check 130, and can take it back.
- **Who:** the NSWP builder (`packages/sdk/src/said-over-wrist.ts`; `said-line.ts`, `console.ts`, `held-pair.ts`).
- **State:** built 2026-12-23 for kit 0.178.0. Not seen in a real headset.
- **Related:** [arch-covered-by-the-menu](arch-covered-by-the-menu.md).

## What was wrong

With the menu open on an arm, what the kit says lies along that arm, nearer to the eyes than the arm. The hands are drawn last, over
everything, so the wrist dimmed the words nearest to it. In pictures from each eye's place, of a line's letters: up to 14% of "You are
in the room More" (on the right arm it is the "More"), and 22% of the question before a refresh. Where the other hand was over it too, a
third.

## What it does now

- While such a line is up, the hand of that arm is drawn just before it: over the menu, its bar and both buttons as ever, and under this
  one line. The other hand stays over everything. Nothing moves, short lines or long.
- Only there. A line low in front of the eyes, with the menu put away, or above a board is under both hands as before.
- **To take it back:** `SAID_LINE.overWrist` in `said-line.ts`, `true` to `false`. The tests that hold it then fail and go with it.
- **Cost:** two draws more for each eye while a line is up on the arm. Both controllers are drawn in one go, which can't be both before
  and after the line, so each side draws itself meanwhile. Nothing more with no line up.
- **Godot:** its menu on the arm has no such line, so there is nothing to do there.

## The other way, if the owner says no

Every line's hand-side end about 2 cm nearer the elbow, short lines too. By sums over 100 arm places, more than a quarter of the
letters is then dim for one eye in 8 or 9 of them, where it was 27 (a short line) to 42 (a long one).

## Done looks like

- A unit test holds that the menu, its bar and its buttons are under both hands with a line up, that the line is over the wearing
  wrist and under the other hand, and that the hand is last again once the line is gone (`arm-aside.test.ts`, `held-pair.test.ts`).
- `trials/said-over-wrist.mjs`: no letter dimmed by the wrist, on both arms, palm up and back up, for both eyes; its pictures looked at.
- The owner's word on the Quest.
