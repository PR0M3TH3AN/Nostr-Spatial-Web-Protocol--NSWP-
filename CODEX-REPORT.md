# Particle panel mends · December 28

All 13 findings and switch decision Z are addressed locally on `0e0722b8`. [PARTICLES-MENDS-1.md](PARTICLES-MENDS-1.md) maps each finding to a failing case and a repair. No commits or changes to saved formats.

A maker can reset paint without losing designs, use kit stamps without redirecting them, and drag a setting without restoring an old drawing. Undo refreshes the headset preview. Retired command handles stay retired except when Undo or Redo restores the snapshot. A pending command stops on a world change. Co-op sends a small recipe edit or explains that the effect needs solo editing.

## Wiring

Only `sites/forge/src/forge.ts` changed among the shared entry points. Load closes the panel, history cancels unfinished gestures and supplies the exact original layout to both workshop notification paths, and the final swap guard also covers immediate edits. The ordinary build path carries effect names. No new build switch, saved field, renderer pass or sampler.

## Files

Under `sites/forge/src`, the edits cover effect-editor, effect-style, kits, particle-panel, particle-tool, effect-commands, effect-list, workshop, workshop-names, forge, collaboration, coop, particles, effect-births and fx. The co-op tuple and panel behavior are documented in `sites/forge/storage.md` and `sites/forge/effects.md`. Tests are in `sites/forge/test/particle-mend-*.test.ts`, particle-fixture.ts and workshop-page.ts.

## Results

- All 22 original failures reproduced before fixes. The six regression files passed 43 cases. Ten existing test files passed 129 cases. All nine original reader cases including byte comparisons passed separately. Sites type check and `git diff --check` passed.
- Projected trail geometry fell from 122.31 screens per eye to 0.80. The worst review burst fell from 82,944 births to 3,072. The four-copy Fire edit went from 3,858 bytes to 970. Both co-op peers need the new tuple reader.
- The checks used software fixtures, synthetic stereo cameras, the actual Forge history, and simulated storage. The existing browser trial was read only. Real Quest frame timing and a live pair of editors remain untested. The Orchestrator runs the browser lane.

STATUS: ready for the browser
