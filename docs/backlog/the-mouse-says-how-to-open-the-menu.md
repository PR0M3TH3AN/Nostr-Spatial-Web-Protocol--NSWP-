# The first time a world takes the mouse, it says how to get the menu

- **Asked:** 2026-12-21, by the orchestrator. Since kit 0.170.1 a new visitor at a desk starts the intense way: their
  first key or click gives the world the mouse, and from then on the bar and the menu's button are in plain sight and
  can't be clicked. Nothing said that M or Escape opens the menu. BitPortal's own menu trial failed on main for this.
- **Who:** the kit's builder. BitPortal has it by taking up the release: its page then keeps `mouseNoted` with the
  visitor's other settings.
- **State:** built in the kit, in review (`packages/sdk/src/fps.ts`), for 0.173.0. Trial: `trials/mouse-note.mjs`.

## What it does

"The mouse looks round now. Press M or Esc for the menu.", once for each person and device, when the browser really
gives the mouse and not when it is asked for. In the kit's own voice for such lines, so a screen reader says it too.
Not where a game has its own pause screen, not on a phone, not in a headset. Where the menu has no key of its own, only
Esc is named.

## Known

A client's page on an older kit doesn't keep `mouseNoted`, so there it is said once in each world, until that page has
taken up the release.
