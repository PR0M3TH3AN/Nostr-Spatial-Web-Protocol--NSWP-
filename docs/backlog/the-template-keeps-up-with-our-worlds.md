# The template keeps up with our own worlds

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`
  ("ok lets document each gap in the back log"). Found while the plugin's
  item, game and controls skills were written. And his standing word,
  2026-11-21: "The most important part is the kit we ship to all users and
  builders. And our framework. So that its consistent for everyone."
- **Who:** the NSWP builder: the template's plumbing, and a check that
  keeps the two in step.
- **State (2026-12-22):** the template is level with kit 0.173.1 (template 323), but for three things written down as
  differences on 2026-12-02 and never brought across: a phone's fire, reload and crouch buttons, crouching, and a game's
  page kept open while it is played. The check now says them on every run (`"owed": true`). Next: one template PR with
  all three, and a trial of a door that really stays shut.
- **State (2026-12-08):** building, as each gap is found. The mends of
  2026-12-02 are in (template 164 to 167, 171); the parity check `npm run
  template:parity` is in the gate since kit 0.111.0 (NSWP 853); what waited
  for a release came with the template's games half (template 170). The
  template has taken each release since with its catch-ups (template 217,
  231, 233), to kit 0.139.0 (template 237).
  Earlier state: building in pieces as they are found: the frame guard,
  how the visitor plays and the headset's second press are mended
  (template PRs 164, 165, 166, 2026-12-02); the held view kept clear,
  the stick scrolling the menu, typing in a headset and the arrival nudge
  (template PR 167, 2026-12-02). The check that keeps the two pages in step,
  `npm run template:parity` (`scripts/template-parity.mjs`, its written-down
  differences in `scripts/template-parity.json`), in this pull request. What
  waits for the release after 0.110.0 (a click on a thing, `ctx.play`,
  scores, achievements) is written down there, with its reason. The Help
  tab's kit words on moving and a doorway's ripple, found by the check,
  are brought across (template PR 171, 2026-12-02).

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
  Reload was not on the holding hand's B or Y (kit 0.109.0's change never
  reached it). **Mended** 2026-12-02 (template PR 166). So in the
  starter world, live on kit 0.110.0, B and Y are always the menu in a
  headset, which works, and Reload is not on them, until the next
  release. (Corrected the same day: the builder's first run of the trial
  on the template before the fix also failed its nothing-held check, and
  the orchestrator wrote that the menu was faulty there. Run again on
  that build's own files it passed; the first failure was most likely a
  slow press on a busy machine. Not seen on a real headset either way.)
- **Items in play, scores and achievements** reach no scene's code
  (`play-from-a-worlds-code`).
- Compared by the builder, 2026-12-02. **Already there:** the said line
  in a headset and the bars' cover (the vendored kit does both by itself).
  **Missing, and can come across on kit 0.110.0** (briefed as one template
  pull request): a held thing kept clear of the bar and the thumb buttons
  on a phone (`heldClearOf`); a stick scrolling the menu without also
  walking the visitor (`sticksTaken`); typing in a headset, in a row or
  the chat (`ask`, the kit's keyboard); the step aside on arrival faded
  as a jump (`jump`). **Waits for the release that vendors them:** clicks
  by meaning (`meanOn`), the offer, `ctx.play`, `ctx.scores`,
  `ctx.achievements`, the kit's own `WORLD_PART_STOPPED`. **A feature and
  not a fix, for the owner:** a paid or shut world's gate (`worldGate`),
  which the template has never had. Ours alone, by design: our worlds'
  own figures and the trials' hooks.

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
- A check that fails when our page starts using a part of the kit that
  the template's page does not, so the two cannot drift again without
  someone deciding it. Briefed 2026-12-02: `scripts/template-parity.mjs`
  reads both pages as text (the options given to the headset's input, the
  presence, the console and the desk's way of moving; every `controls`
  call; what each hands a world's code), with an exceptions file of
  reasons and dates. It runs first in `release:prepare`, before anything
  is cut or merged, and in the gate where the template's folder is there.
- The guides and the plugin's skills say what is true after.

## It must not

Copy our worlds' own content or their site list into the template, or
change what a builder's scene is handed without a name given for it.

## 2026-12-02: the owner's answer

Asked with the orchestrator's recommendation and its reasons beside it, the
owner, 2026-12-02: "I agree to all. Yes".

**A paid or shut world's gate in the template: not now.** It touches
payments, and no builder outside this project has made a world yet. It
stays written down as ours alone until he says otherwise.
