# At a desk, moving the intense way: a click on a door is answered, and a refused mouse is noticed

- **Asked:** 2026-12-21, by BitPortal, at the orchestrator's word, so that every world answers as BitPortal's room does.
- **Who:** the NSWP builder, in the kit. BitPortal has its own of both in its pull request 645, and takes them out when
  the kit has them.
- **State:** asked. After kit 0.173.1 (the saves fix).

## A click on a door is met with silence

Moving the intense way, a doorway is walked into and no other way: that rule stays. But people click doors, and nothing
happens. The page should say "Walk in with W.", at most twice a visit, when the press came to nothing, the dot is on a
door, and nothing usable is in hand.

It has to be a function a page can call: BitPortal's room casts its own ray and calls `pressOf("use")` itself. It takes
the hit and what `pressOf` gave back, keeps the count for the visit, and gives back the words or null. The kit's own
world page uses the same one.

## A browser that won't let the page hold the mouse

`createFps` does nothing about a refusal, so the visitor stays in intense with a hidden pointer, and can turn only until
it reaches the window's edge. On `pointerlockerror` the kit should move them the casual way and say so. Two limits:

- only a refusal within 2 seconds of the visitor's own press on the view;
- only where the page has never held the mouse, as browsers also refuse for a moment after Escape.

The Moving row then says what the page is really doing, and the visitor's saved choice is left alone.

## The door to the main place: nothing to fix here

BitPortal's room had it as an ordinary button, so a click opened it from any distance. In our worlds' page it is in the
same list as every other door (`allGates` in `sites/shared/world.ts`, read 2026-12-21, not tried), so a click, a tap and a
trigger all open it from within `PRESS.doorReach` only. BitPortal's room keeps two differences for that one door: a tap or
a trigger from anywhere, and a click from within reach in intense too. Whether worlds should do the same is the
orchestrator's to settle.
