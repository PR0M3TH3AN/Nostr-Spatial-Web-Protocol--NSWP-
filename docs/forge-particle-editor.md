# Forge particle editor: handover

Branch `claude/forge-particle-editor-qth14y`, from `codex/forge-quest-join` at 9eaec9d5e. Not merged, no pull request, nothing deployed.

## What the owner asked for (27 December 2026)

"Particles needs its own tool in the left menu. And it should open its own full size panel with a preview on the left and the particle settings on the right. Fire should be one of our default particles but a user should be able to recreate it exactly or create any other partical effect they can think of in this editor."

## What each piece does

| Piece | Files in `sites/forge/src` | Tests |
| --- | --- | --- |
| Everything the fire was made of is a setting, effects have layers | `effect-fields.ts` (ranges), `effect-style.ts`, `effect-births.ts`, `effect-looks.ts`, `particles.ts`, `fx.ts`, `fx-data.ts` | `effects-saved`, `effects`, `fire`, `particle-budget` |
| The editor without a screen: one list of settings, Undo, own effects, cost | `effect-editor.ts`, `effect-cost.ts` | `effect-editor` |
| Ten ready-made effects, settings only | `effect-starters.ts` | `effect-editor` |
| Preview, drawn by the world's renderer with the world's particle code | `particle-stage.ts`, `effect-haze.ts` | `particle-panel` |
| Panel for a desk and a phone | `particle-panel.ts` | `particle-panel` |
| Rows and pages for the wrist, from the same list | `particle-tool.ts` | `particle-panel`, `arm-workspace` |
| Placing and painting an own effect, **Edit** on a placed one | `fx-tools.ts` | `effects` |

Small hooks elsewhere: `forge.ts` (two fields, one line in `updateEffects`), `tools.ts`, `toolbar.ts`, `wrist.ts`, `arm-workspace.ts`, `workspace.ts`, `tool-icons.ts`, `kits.ts` (a kit no longer drops a maker's own effects).

## What was checked

- Rebuilding the fire from an empty effect with only the panel's settings gives the same particles, colours, sizes and light as the fire of before, frame for frame, placed and painted (`effect-editor.test.ts`).
- 18 effects of older worlds put the same bytes on the graphics card as 9eaec9d5e did (`effects-saved.test.ts`).
- Eight of them were drawn with the old and the new code by Mesa's software OpenGL ES driver, without a browser. Five are the same to the pixel. The three fires differ by at most 2 steps of 255.
- The kit's tests, the Forge's tests, types, vectors, the site builds and the engine, template and plugin checks pass.

Not checked: a real browser, a real graphics card, a Quest, a phone. The gate's browser trial was not run, so the gate as a whole has not passed. Frame time on a Quest is not measured. The fill budget and the particle limit are as they were.

## The world format is 38

An effect with new settings needs a number, so that an older Forge refuses the world by name and doesn't lose them. 36 is written by `claude/forge-terrain-materials-ybmuoq`, 37 is kept for characters (`docs/backlog/forge-characters-move.md`) and 39 is named for Studio meshes in `API.md`. So this takes 38. `recipe.ts` lists 36 and 37 in `elsewhere`, and refuses them. When one of them joins, take its number out of that list and out of `face-cuts.test.ts`.

## Decided by the owner, 28 December 2026

Effects a maker builds are saved inside the world they were made in: "Keep them in the world". That is how this branch works, in `paint.effects.own`, so visitors always get an effect with its world. There is no library shared across worlds. A kit code carries effects to another world.

## Joining with the other branches

- `claude/forge-editor-cleanup-ug5p8o` has the same Particles entry, icon and `openParticles` hook. Six files conflict: `workspace.ts`, `tool-icons.ts`, `forge.ts`, `toolbar.ts`, `wrist.ts`, `arm-workspace.ts`. Take theirs for the menu, icon and wrist layout, and keep from here the `particles` field, `particlePanel(...)`, its `update` in the toolbar's frame and `particlePages`. Drop the narrower wrist row pitch from here (their left menu is one shorter).
- Their `full-panel.ts` came after this panel. The two look alike, but this one leaves its left side see-through for the world's renderer. Moving it into theirs needs a see-through `.preview`.
- Until their slider change is joined, the wrist still draws step arrows beside these sliders, as beside all others.

## Open

- Pictures of a maker's own as a particle.
- Impacts and Studio props play only the built-in effects. An own effect there plays the one nearest to it.
- A drag in a headset saves as other wrist sliders do.

Try it: `sh sites/forge/try-particles.sh`.

The scripts behind the pictures and the pixel comparison are in [plans/forge-particle-study](plans/forge-particle-study/README.md).
