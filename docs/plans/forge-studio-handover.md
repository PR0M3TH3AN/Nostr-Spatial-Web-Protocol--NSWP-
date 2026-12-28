# Handover: Forge Studio as a modeller

For whoever chooses what goes into main. Branch `claude/forge-studio-modeler-654ol6`, from `codex/forge-quest-join`
`9eaec9d5e`. Nothing is merged or deployed and there is no pull request. The plan and the tool table are in
[forge-studio-modeler.md](forge-studio-modeler.md).

## Try it

`sh trials/forge-studio.sh` builds, checks the panels in a hidden Chrome with pictures, and
serves it at http://localhost:4391 to model in.

## Pieces, each a commit or two

| Piece | Files | Can be taken alone |
| --- | --- | --- |
| Object list, nesting, picking several | `studio-tree.ts`, `studio-group.ts`, `studio-model.ts` | Yes |
| Model file, saving over a world's copies | `studio-file.ts`, `studio-place.ts` | Yes |
| Those as actions, side views | `studio-bench.ts`, `painted-model-bench.ts` | With the two above |
| Panels at a desk | `studio-layout.ts` (what), `studio-shell.ts` (drawing), `studio-icons.ts` | With the actions |
| Keys | `studio-keys.ts`, `tools.ts` | With the panels |
| Widgets on faces, edges, points; adjustable tools | `studio-edit.ts`, `transform-selection.ts`, `studio-model.ts` `amend` | Yes |
| Trial | `trials/forge-studio.sh`, `trials/forge-studio.mjs` | |

## Needs

The World and Studio switch, the small widget toolbar and `f.studioShell` come from `claude/forge-editor-cleanup-ug5p8o`,
joined here at `269f8afb8`. Take that branch first.

## Tests

`studio-modeller`, `studio-layout` and `studio-element-widgets` are new. All of `npm run test:forge` passed in parts on
28 December 2026 (three slow tests only when run with fewer at a time). The typecheck and the build pass. After the
second join of the panels branch only the Studio, widget, wrist, slider and panel tests were run again (155).

## Not done, and not known

- **Not seen in a browser.** The pictures shown so far were drawn from `layout()` and the real geometry, not taken from the
  screen. `trials/forge-studio.sh` has not run anywhere yet.
- **Not tried in a headset.** The face, edge and point widgets now show there too, and take the ray like the part widgets.
- `trials/forge-studio-name.mjs`, desk half: still looks for Studio's rows in the old sheet. It needs the new places.
- Narrow screens and phones keep the old sheet.
- Models already in worlds are read by the same code as before. No saved form changed. The limits of the shipping build stay
  at 96 faces and 128 points for a part.
