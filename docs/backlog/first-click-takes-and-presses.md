# In intense at a desk, the first click also presses

- **Asked:** 2026-12-21, by the orchestrator from BitPortal's finding (pull request 622), under the owner's rule that
  the visitor's experience comes first.
- **Who:** the NSWP builder (the kit). BitPortal and the worlds get it with a kit release.
- **State (2026-12-21):** built, on NSWP branch `intense-first-click-presses`. BitPortal and the worlds get it with
  the next kit release, with nothing to change in their pages.

## What happens now

Since kit 0.170.1 a desk starts in intense. A visitor's first click on something that can be pressed, such as the
Cyberspace lectern, only takes the mouse. The press is lost, and it looks as if the thing is broken.

## What to change

- A first click on something that can be pressed takes the mouse and presses it.
- A first click on empty space only takes the mouse, as now.
- Doors, and anything that spends money or signs, need checking first: a click made only to take the mouse must not
  send someone through a door or start a payment.

## What was checked, and what was built

- **Doors:** never pressed in intense, by the first click or any other. `pressOf("use")` gives a panel or a person;
  a doorway is walked into.
- **The thing in hand:** its first press comes from the mouse button only once the mouse is taken
  (`item-controls.ts`), so the first click never fires it.
- **Money and signing:** buying is in the menu and the headset's console, which this click can't reach, and BitLogin
  asks before anything is signed or paid. One panel reaches it: a world's details, with Enter and Buy. Both now wait
  for the next click.
- **A world's own things:** `takingMouse()` (`nswp-sdk/three`) is true only while the click that takes the mouse is
  being acted on. In Godot it is the visitor's `taking_mouse`. If the browser doesn't give the mouse, the next click
  is a meant one, so nothing can be left unpressable.
- **A press that opens a box to type in,** as the lectern's search does: the box keeps the keys, and the mouse stays
  free for it.
- **A game with its own pause screen** (`worldTile.toggle`) keeps its first click for that, as before.

## Done looks like

- At a desk, one click on the lectern starts typing, in BitPortal and in a world.
- A trial covers the lectern, empty space, a door and a paid item.
