# Forge particle editor: handover

Made on `claude/forge-particle-editor-qth14y` (9b1d800a9), joined with main on 28 December 2026.

It is open in every build since release 72. Release 71 only read what it makes. A build with `--no-particles` leaves out the panel and the agents' commands, for comparisons (`particle-switch.ts`). Every build reads those worlds. The world format is **48**.

Agents have the same editor as two commands, `effects` (read) and `effect` (all steps or none, one Undo): `effect-list.ts`, `effect-commands.ts`. An effect of the world's own can be turned, by the handles, in the wrist's and desk's rows and by an agent.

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

- Rebuilding the fire from an empty effect with only the panel's settings gives the same particles, colors, sizes and light as the fire of before, frame for frame, placed and painted (`effect-editor.test.ts`).
- 18 effects of older worlds put the same bytes on the graphics card as 9eaec9d5e did (`effects-saved.test.ts`).
- Eight of them were drawn with the old and the new code by Mesa's software OpenGL ES driver, without a browser. Five are the same to the pixel. The three fires differ by at most 2 steps of 255.
- The kit's tests, the Forge's tests, types, vectors, the site builds and the engine, template and plugin checks pass.

Since then `trials/forge-particles.mjs` makes effects in a real browser at a desk, on an emulated phone (upright and lying down) and in an emulated headset. Not checked: a real phone and a real Quest. Frame time on a Quest is not measured.

## Joined with the Forge of 29 December 2026

That Forge writes format 49 for water high up and reads no 48. A world that needs both says 48, so an older page refuses it by name. In co-op, a page that can't read 48 gets a change of a built-in effect in the words it knows, and an effect of one's own waits until everybody has reloaded. Tests: `particles-joined`, `particle-live`.

What somebody on release 70 or before meets (`trials/forge-coop-reload.mjs`, with that release as the older page):

- In a room with one who makes an effect: nothing of it, and no error. Their own edits go to everybody. The one who made it reads "Everyone here needs to reload first. What you drew is kept, and goes in after that.", and it goes in once the older page has left or reloaded.
- Coming back to a world that has such an effect now: they stay at "Waiting for approval", and the host reads that they need to reload first.
- Opening such a world by its address: "1 world was made with a newer Forge. Reload this page to open it."
- After the reload their own world is offered with all they built, and the one with the effect opens.

## The world format is 48

An effect with new settings needs a number, so that an older Forge refuses the world by name and doesn't lose them. 37 to 45 are never used and stay refused. A world whose effects have only what they had before keeps its older number and its bytes.

## Decided by the owner, 28 December 2026

Effects a maker builds are saved inside the world they were made in: "Keep them in the world". That is how this branch works, in `paint.effects.own`, so visitors always get an effect with its world. There is no library shared across worlds. A kit code carries effects to another world.

## Open

- Pictures of a maker's own as a particle.
- Impacts and Studio props play only the built-in effects. An own effect there plays the one nearest to it.
- A drag in a headset saves as other wrist sliders do.

Try it: `sh sites/forge/try-particles.sh`.

The scripts behind the pictures and the pixel comparison are in [plans/forge-particle-study](plans/forge-particle-study/README.md).
