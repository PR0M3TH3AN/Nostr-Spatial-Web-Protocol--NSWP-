# Forge editor cleanup: handover

Branch `claude/forge-editor-cleanup-ug5p8o`, from `codex/forge-quest-join` at 9eaec9d5e. Nothing is merged or deployed, and there is no
pull request. The owner decided on 28 December 2026 that the BitPortal Orchestrator chooses what goes into main. Each commit is a piece
that can be taken alone unless it says otherwise. World formats are untouched: no new format number, no saved world changes.

His notes came as marked-up screenshots of the live editor on 27 December 2026. The rule that goes for every menu, in his words: "Please never
show these kinds of tedious and pointless buttons in any menu that can be easily replaced by a movement or some other type of widget tool."

| Piece | What it does | Files in `sites/forge` | Tests |
| --- | --- | --- | --- |
| Move, Scale, Rotate | Three buttons left of the axes while something is chosen. One kind of widget at a time. M, S, R and the arrow keys. Every step button for moving, turning and sizing is gone from the desk and the wrist. Undo as before: each drag, key press or typed value is one step. | `src/transform-toolbar.ts` (new), `transform-handles.ts`, `handles.ts`, `blockout.ts`, `forge.ts`, `tools.ts`, `zone-tools.ts`, `fx-tools.ts`, `garden-tools.ts`, `overview.ts`, `wrist.ts`, `arm-workspace.ts`. `transform-pad.ts` is deleted. | `test/transform-toolbar.test.ts`, `wrist.test.ts`, `press-beside.test.ts` |
| World and Studio switch, quiet name, left column | The switch is in the top bar. The world's name and where it is kept stand beside it in small print. The card opens only when pressed, and a bright button appears only when something went wrong. The tools are one left-aligned column with folding groups. Particles is one of them. | `src/tool-rail.ts` (new), `toolbar.ts`, `kept-bar.ts`, `workspace.ts`, `tool-icons.ts`, `panel-layout.ts` | `test/build-panels.test.ts`, `kept-bar.test.ts` |
| Build panels | Wall, Room, Floor and Path each show one or two values to drag or type. "Size and angle", "Material" and "Drawing aids" are closed dropdowns. A chosen room opens in the same place, with its doors, finishes and roof in dropdowns, instead of the wide panel along the bottom. | `src/piece-panel.ts` (new), `build-panel.ts`, `inspector.ts`, `tools.ts` | `test/build-panels.test.ts` |
| Full-size panel | A frame that any editor can use: preview left, settings right, one at a time, Escape closes. `section()` makes a closed dropdown. The Build panels use `section()`. | `src/full-panel.ts` (new), `toolbar.ts` | `test/build-panels.test.ts` |
| Numbers in place of slider arrows | Every slider in the Forge's menus has its number beside its name, to type in, and no arrows. In a headset one box after the track opens the number keys. The arrow keys still step a slider at a desk, with Shift by the smallest step. The river brush's Widen and Narrow buttons are gone too: the Radius slider does the same. `stepped()` and `withStepRows()` became `sliderRow()` and `withTypedRows()`. | `src/slider-steps.ts`, `inspector.ts`, `material-panel.ts`, `elevation-controls.ts`, `elevation-tools.ts`, `new-world.ts`, `new-world-panel.ts`, `world-panel.ts`, `build-panel.ts`, `plant-panel.ts`, `arm-workspace.ts`, `worlds-sheet.ts`, `press-beside.ts`, `tools.ts`, `appearance-tools.ts`, `wrist.ts` | `test/slider-steps.test.ts`, `press-beside.test.ts`, `studio-repeat.test.ts` |
| Try it | `sh sites/forge/try-editor.sh` builds this folder and opens it at http://localhost:4390. | `try-editor.sh` (new) | run once here, page served |

Pictures, today beside new: `forge-ui/1-editor-today-and-new.png`, `2-build-panels.png` and `3-left-panel-and-save-notice.png` in the project's
files. They were drawn from this code by a program that is not a browser, in a simplified scene.

## What is tested, and what isn't

- Run on this branch: every Forge test, the type check of the sites, and a build of the Forge.
- **Not run: any real browser, any phone, any headset, and none of the browser trials.** This machine has no browser it may start.
- The browser trials that expected the old layout are rewritten for the new one, and **have not been run since**: expect to correct a few places on
  the screen where they press. `trials/forge-tools.mjs` (new) opens a folded group of tools, a dropdown or a page of a room, and uses the move, scale
  and rotate toolbar. Changed: `forge.mjs`, `forge-build.mjs`, `forge-hud.mjs`, `forge-kept-line.mjs`, `forge-new-world.mjs`, `forge-one-water.mjs`,
  `forge-release.mjs`, `forge-draw-pond.mjs`, `forge-sky.mjs`, `forge-taken-down.mjs`, `forge-newer-worlds.mjs`, `forge-play.mjs` and
  `sites/forge/landscape-trial.mjs`. What they check is the same, except where the owner asked for something else: the save card opens only at a press.

## What it needs from the other branches

- **Studio modeler** (`claude/forge-studio-modeler-654ol6`): set `f.studioShell = true` once its own shelf stands there. Until then the switch opens
  today's Studio panel. The mode is still `f.panel === "studio"`. The three widgets work on Studio's parts through `f.handles.source`. The step
  buttons in Studio's own menus are that branch's to remove.
- **Particle editor** (`claude/forge-particle-editor-qth14y`): set `f.openParticles`. Until then Particles opens today's Effects panel. That branch adds
  its own entry to the left column as well. Keep one of the two.
- **Terrain material editor**: opens from its own row in Surfaces, which isn't changed here.
- `toolbar.ts`, `inspector.ts` and `workspace.ts` are where these branches will most likely meet.

## Left as it is

- Studio's own number fields and its "Model −10%" and "+10%" buttons are the Studio branch's to change. Sliders that a branch draws through
  `inspector.ts` get the number by themselves.
- Light, Plant, Water and the other tools keep their panels. Only their "Transform" and "Materials" parts became dropdowns.
- On a phone a chosen room keeps its tabs.
