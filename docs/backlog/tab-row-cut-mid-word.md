# The menu's tab row never ends on half a tab

- **Asked:** 2026-12-16, through the orchestrator, from BitPortal's stranger walk (the owner's ask that day: "look for
  bugs or User Experience improvements"). At 375 × 812 the menu's tab row showed "Travel, You, Room, Pe…" with the ›
  arrow. "People" was cut mid-word at the scroll edge, so the row looked broken, not scrollable.
- **Who:** the NSWP builder (the flat menu's tab strip, `packages/sdk/src/ui/hud.ts`; the headset's, `menu-drawing.ts`).
- **State:** built, 2026-12-16 (branch `tab-row-whole-tabs`): the first of the two, in both menus.

## What to do

One of these, the same flat and in a headset:

- end the visible row on a whole tab, with the arrow standing clear of it; or
- fade the edge under the arrow, so a cut tab reads as "more this way".

The headset's strip offered a tab to a ray only when its middle stood clear of an arrow (`TAB_CLEAR_OF_ARROW`), but it
still drew the cut tab. Check at 375 and 320 wide on a phone, at a desk, and in a made-up Quest 3 on the arm,
where the sheet is 480 px wide, with BitPortal's full set of tabs.

## What was built

The strip shows only whole tabs. Where it has more to one side, a tab not wholly clear of that side's arrow is faded
out entirely, so the row ends on a whole tab and the arrow stands clear of it; slid along, the same at the left arrow.
`packages/sdk/src/ui/tabs-whole.ts` works out the band of whole tabs from the tabs' own places:

- flat (`ui/hud.ts`, `tendTabs`): a mask on the strip, set again on every scroll and resize;
- headset (`menu-drawing.ts`, `tabsBand`): a clip on the strip's drawing, and a ray is offered only the tabs drawn
  (`boxAt`, `sheetAt`). A whole tab's middle is half a tab clear of the arrow, so this replaces `TAB_CLEAR_OF_ARROW`.

A tab cut by an arrow is still in the strip, where the arrow slides it into sight.
