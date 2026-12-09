# The crossing keeps the visitor in its chamber while its card is up

- **Asked:** 2026-12-09, a live fault from the owner's Quest test, passed on by the orchestrator: "At a door, the
  crossing chamber and its card come up, but while the card is up he can still move with the stick, walk out of the
  chamber and roam. The card stays where it was, a small thing on the wall behind him."
- **Who:** NSWP builder (kit, `createCrossing` in `chamber.ts`). Every world and BitPortal get it with the fix release.
- **State:** built (2026-12-09), on branch crossing-keeps-them-in. Quest check 69.

## Done looks like

1. While a card or Stop is up, `crossing.allows(x, z)` keeps the visitor inside the chamber, and the kit's own
   movement honours it. Snap and smooth turning stay.
2. The card stays in front of them as they turn: re-placed to the head's yaw, gently, never left on a wall behind.
3. Back or Menu leaves the chamber; Go continues, as before.
4. A made-up-headset trial pushes the stick for 3 s with the card up and finds them inside, with the card in view.

## How it is done

- **The chamber holds them itself.** Each frame while it stands round them with a card or Stop up, if the head has
  gone past `CROSSING_HOLD.inside` (0.35 m inside the wall) from its middle, what carries their eyes (the camera's
  parent, the rig) is moved back by exactly as much. So a page whose movement doesn't ask `allows`, or a walk to a
  pointed spot, can't take them out either. Turning is never touched.
- **`allows`** answers "only inside" while the room is up, and also while a card is up as it opens.
- **The card follows the head.** Once they look more than 25° away from it (`CROSSING_HOLD.followPast`), it swings
  round to where they look, easing (`ease` 4 per second), and stays 1.05 m in front of their head. It stays still
  while a ray rests on it or drags it, so a press lands where it was aimed.

## What we found on each page

Every page we could read already asked `crossing.allows` in its headset movement: our worlds (`world.ts`,
`groundAllows`), the template (`boot.ts`), and BitPortal's room (`createXrInput` in `src/walk/main.ts`). BitPortal's
room's `createStroll` (walking to a pointed spot) and `createFps` don't ask it; fps doesn't move in a headset.
BitPortal's `/go/` booth (441) has no movement of its own, and its card was standing where it was first put, so
turning there left it behind. The chamber's own hold and the card's following cover all of these with no change on
their side.

Tests: `packages/sdk/test/crossing-hold.test.ts`; trial `trials/crossing-keeps-them-in.mjs`.
