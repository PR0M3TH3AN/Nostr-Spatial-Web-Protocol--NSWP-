# The template keeps up with our own worlds

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`
  ("ok lets document each gap in the back log"). Found while the plugin's
  item, game and controls skills were written. And his standing word,
  2026-11-21: "The most important part is the kit we ship to all users and
  builders. And our framework. So that its consistent for everyone."
- **Who:** the NSWP builder: the template's plumbing, and a check that
  keeps the two in step.
- **State:** building in pieces as they are found: the frame guard and
  how the visitor plays are mended (template PRs 164, 165, 2026-12-02).
  The rest, and the check that keeps the two pages in step, to be briefed
  after `play-from-a-worlds-code`'s kit half.

## The gap

Our own worlds (`sites/shared/world.ts`) and a builder's world (the
template's `src/plumbing/boot.ts`) are two pages built on the same kit.
New work lands in ours and is tried there. Several pieces never reached
the template's page, so no builder has them, though the kit they vendor
contains every part:

- **How the visitor plays was never told to the controls.** Ours calls
  `controls.setMoving` each frame; the template's did not, so
  `controls.moving()` said `casual` for everyone there. **Mended**
  2026-12-02 (template PR 165), with our worlds' own rule; tried on its own
  build in each way of playing, a made-up headset for the fourth.
- **A click or a tap on a thing a world named** is given by the page
  (`controls.meanOn`, with the walk to it). Ours does it (kit PR 836); the
  template's does not, so `things` will do nothing there even after the
  release that vendors it.
- **The frame guard.** Ours guards each step of a frame (kit PR 826); the
  template's frame loop did not, so a fault in a builder's `update` could
  freeze a headset. **Mended** 2026-12-02 (template PR 164).
- **A held thing's second press in a headset.** Ours gives the headset's
  input `holding`, `menuOpen` and `onSecond`; the template's gives none.
  So in a world made from the template B and Y are always the menu, and
  Reload is not on the holding hand's B or Y (kit 0.109.0's change never
  reached it). The template's README says it is; that is true only of our
  own worlds until this is done. Found by the builder, 2026-12-02.
- **Items in play, scores and achievements** reach no scene's code
  (`play-from-a-worlds-code`).
- Not yet compared: the held view, the said line in a headset, the bars'
  cover, the offer's rows under a client. The first job is the whole list.

One more thing the guides overstate, to be put right with this: a world's
`means` listener hears keys, `mean` from code and a click on a named
thing. A mouse button and a headset's trigger go to the held item, never
to a world's listener, so a world cannot yet hear "fire" from either.

## Done looks like

- A written list of everything our page does for a visitor that the
  template's does not, each either brought across or said to be ours
  alone, with the reason.
- The template's page does what ours does for each piece of the controls
  plan and the frame guard.
- A check in the gate that fails when our page starts using a part of the
  kit's controls that the template's page does not use, so the two cannot
  drift again without someone deciding it.
- The guides and the plugin's skills say what is true after.

## It must not

Copy our worlds' own content or their site list into the template, or
change what a builder's scene is handed without a name given for it.
