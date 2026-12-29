# Far scenery · third pass · December 28

Based on `279bd8fec` on `codex/far-scenery-1`. The three findings reproduced before product edits, with seven failures in the reviewer's two affected files and seven failures in the local regression tests.

## Mends

1. **Undo and Redo.** A different source must have a ready mesh before the history step can land. Check the same drawing, cursor, stroke position, target edit, builder and prepared source after waiting and again at installation. A failed preparation leaves the current geometry, root and cursor available for a retry. Moving the scenery or removing it needs no worker. Local cases cover ordinary layout swaps, a simultaneous sun change, whole drawings, both directions and a later hand edit.
2. **Take back.** Keep the creating record's ID against the layouts it created in rehearsal memory. Hand creation after absence starts without that ID. Undo and Redo use the original history layout to recover it. A forgotten record cannot authorize removal. A default layout drawn by hand survives even if it looks exactly like a new blank one.
3. **An opening world.** A source can already have its name assigned while its first worker is still loading. Use a matching prepared mesh then and retire the first worker. A late reply cannot clear the replacement. A repeated ordinary apply still shares the pending load.

One more regression around finding 2 failed after the first patch. Returning to an earlier whole drawing with an explicit default layout, then adding and taking back another snapshot, changed the root from `a1a787aee…` to `b2cf6d945…`. A whole drawing now brings its own layout identity as well.

## Wiring

Lines in `sites/forge/src/forge.ts` after these changes.

- 133 and 487 group the two kinds of history entry that can change the scenery source.
- 2525, 2669–2670, 3229 and 3537 give the workshop the original layout when a copy or a whole drawing is restored.
- 2823, 2847 and 2906 do the same for a builder's incremental installation.
- 3036–3065, 3086 and 3106 put the preparation and validity checks on both history directions. The old whole-drawing restore at base lines 2672–2677 moved into that common step.

Other source files under `sites/forge/src/` are `landing.ts` for the last check and restored layout, `skybox.ts` for mesh readiness and worker handoff, `workshop.ts` and `far-history.ts` for rehearsal ownership. Regression tests live in `sites/forge/test/far-landing.test.ts` and `far-review.test.ts`. The page stand-in in `workshop-page.ts` supplies the same history identity as Forge.

## Checks

Local only, one file at a time, one worker, nice 19 under the shared Codex lock. The review copies and logs are in `review/codex-forge-sky-far/`. The private configuration maps both candidate import paths to this checkout and compares with the archived `6c4613d3` parent. The only exclusions in `far-current.test.ts` are the two obsolete Neutral and Wire calls to the former test route. Both replacements run in `r2.test.ts` on the dedicated Speed page.

- Reviewer checks passed 34 of 34 current cases. `r2` passed 11, `r2-landing` 5, `r2-gallery` 7, `far-current` 10 and `off` 1. The latter includes the switch-off byte comparison.
- Local `far-landing` passed all 6, including the earlier whole drawing. The tests run Forge and Builder without a screen, with local worker stand-ins. Delayed and failing replies test geometry identity and visibility directly.
- The other focused files passed as well. `far-review` passed 24, `far-scenery` 15, `far-scenery-off` 1, `landing` 20 and `workshop` 27. That makes 93 local passes and 34 reviewer passes.
- `npx tsc -p sites --noEmit` exited 0 with no diagnostics. `git diff --check` passed. No commit or push.

## Scope and cost

Same `--far-scenery` switch. No save or replay field, version change, new draw, shader, texture or frame loop. History uses the existing single prepared mesh slot. Rehearsal tracks an ID by weak reference to each applicable layout, without keeping old layouts alive. No browser, GPU, physical headset or timing measurement here.

STATUS: ready for the browser
