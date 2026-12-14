# The menu on the arm holds still from the frame it opens

- **Asked:** 2026-12-14, through the orchestrator, from BitPortal's measurement on the You tab: in a headset the arm
  menu slid about 3.8 cm along its up over its first 0.5 to 0.8 s after opening, visibly, so a quick press on a tab
  missed.
- **Who:** the NSWP builder (the kit's headset menu, `packages/sdk/src/console.ts`).
- **State:** merged (2026-12-14, NSWP 1602); goes out with the next kit release. The owner's Quest check 83.

## What it was

The menu unfolded as it opened: its sheet grew from 0.2 of its height to the whole over about a fifth of a second
(`unfold`, `sm.root.scale.y`). On the arm, the menu's place is worked out from its lowest edge (`menuFoot()`, read from
the scaled sheet), so the place moved as the sheet grew, eased toward it at `dt * 14`. Together they moved what is
near its top most: in the trial, the You tab first shows 10.2 cm from where it comes to rest, and is more than 5 mm off
until about 470 ms. The lower edge moves about 0.16 × 0.3 × 0.8 = 3.8 cm, BitPortal's figure. A press already on its way
at a tab met another row, or nothing.

## The fix

On the arm the menu opens whole, at once, where it will stay: no unfold, and the sheet's size set before its first
placement, so `menuFoot()` is final on the first frame. Floating in front of the visitor (no arm tracked) it still
unfolds: it is placed once there and doesn't follow anything. The orchestrator, 2026-12-14: keep it, since away from
the arm nothing presses during it.

## Proof

`trials/arm-menu-still.mjs` (the Gallery, a made-up Quest 3, the arch pressed with the other hand's trigger), on the
ThinkPad, 2026-12-14:

- **On main's build:** the You tab 10.2 cm from rest at the first frame drawn open, more than 5 mm off until 469 ms. A
  tab pressed in its first frames, where it comes to rest, missed: the menu stayed on Travel.
- **With the fix:** 0.00 cm from rest from the first frame drawn open, in all 70 samples over 1.5 s, and the quick press
  lands (You is up).
- `trials/arm-place.mjs` 26 of 26: the menu's place on the forearm is unchanged.

Not seen in a headset yet: Quest check 83.

BitPortal's own figures (2026-12-14, the owner's desktop, three runs on the live kit) agree: the sheet first drawn at
0.2274 to 0.2976 of its scale on the arm, growing to 0.3 within 0.4 to 0.6 s; the menu sliding 3.7 to 3.9 cm along one
axis, and the You tab more, since the tab bar is at the growing edge. BitPortal's test, You pressed on the very first
frame that finds the menu open, is part C of the trial (NSWP 1603): it lands at 44 fps and, with the processor
slowed four times, at 26; on the `console.ts` before 1602 it missed at both.
