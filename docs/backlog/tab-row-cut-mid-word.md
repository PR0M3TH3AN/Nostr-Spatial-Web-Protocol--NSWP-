# The menu's tab row never ends on half a tab

- **Asked:** 2026-12-16, through the orchestrator, from BitPortal's stranger walk (the owner's ask that day: "look for
  bugs or User Experience improvements"). At 375 × 812 the menu's tab row showed "Travel, You, Room, Pe…" with the ›
  arrow. "People" was cut mid-word at the scroll edge, so the row looked broken, not scrollable.
- **Who:** the NSWP builder (the flat menu's tab strip, `packages/sdk/src/ui/hud.ts`; the headset's, `menu-drawing.ts`).
- **State:** waiting, next after the room key's words (room-key-says-room.md).

## What to do

One of these, the same flat and in a headset:

- end the visible row on a whole tab, with the arrow standing clear of it; or
- fade the edge under the arrow, so a cut tab reads as "more this way".

The headset's strip already offers a tab to a ray only when its middle stands clear of an arrow (`TAB_CLEAR_OF_ARROW`),
but it still draws the cut tab. Check at 375 and 320 wide on a phone, at a desk, and in a made-up Quest 3 on the arm,
where the sheet is 480 px wide, with BitPortal's full set of tabs.
