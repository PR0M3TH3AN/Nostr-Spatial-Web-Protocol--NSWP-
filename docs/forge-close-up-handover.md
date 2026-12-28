# Handover: close-up walls on `claude/forge-close-up-materials-xrwded`

For whoever compares this with other work and decides what goes into main. 28 December 2026. How it works: [the close-up test](forge-close-up-test.md).

**Holds:** `claude/project-thread-cfyxal` at `f33bb3a62` (the finished light) and `claude/forge-atmosphere-demo-4kf7bd` at `45444af5b` (the evening), both merged in, on
`codex/forge-quest-join` at `9eaec9d5e`. The close-up work before the finished light went in ends at `7ee02518`. No pull request; nothing merged or released.

| Piece | Files | State |
| --- | --- | --- |
| **Fine grain, holes with depth, relief shading** | `close-tiles.ts`, `surface-close.ts`, `close-lamps.ts`; hooks in `surface-detail.ts`, `blockout.ts`, `material-worker.ts` | Whole, tested, drawn in software under the finished light |
| **Wall damage as shapes, flat from afar, left out of sight** | `damage-shapes.ts`, `damage.ts`, `room-sight.ts`, `close-room.ts` | The same |
| **Switches, and timing for a headset** | `close-room-stop.ts`; a few lines in `quest-stops.ts` | Whole. The menu itself has not been seen in a browser |
| **Wet floor and glazed tiles** | `wet-floor.ts` | A draft, off until somebody switches it on. Drawn in software under both lights |
| **Laptop run** | `trials/forge-close-up.sh`, `.mjs`, `-page.mjs`, `-walk.mjs` | Its parts ran here against a stand-in for the browser, but for its walking test and the old live lamps. Not run in a real browser |

All of it shows in one tour stop, `?tour=guard`, and is off when one arrives. Other worlds make no close-up picture and keep the wall shader they had.

**Only a real browser, laptop or Quest can say:** whether the programs build there, what any of it costs, how the change from shape to flat looks in motion, the menu rows, and
real shapes against painted flat in a headset. The run: `sh trials/forge-close-up.sh`.

**Merging, tried without keeping it, 28 December:** `main` at `9ae3faad` clashes in one file, `sites/forge/src/room-light.ts`, and so do the finished light's and the evening's branches by themselves: this branch's own work doesn't touch that file. The editor cleanup (`aee97d1d`),
terrain materials (`dcdcf588`), particle editor (`144a9b58`) and Studio (`a20ad3cb`) branches each merge by themselves without a clash. That is about text only: no merged result was built or tested.
If the finished light is not taken, the relief falls back to live lamps by itself.

**Wanted from the light's branch, not changed here:** a way to name the room for a reflection picture (`close-room-stop.ts` replaces `rooms.reflectionJob` from outside), a centimetre of depth for the
evening's patches (`overDamage` in `damage.ts` rewrites their shader), and in `trials/forge-place-page.mjs` `tellPlaces` should look for `\n\s*void main`: the particles' program is indented, so the steadiness part
builds a broken shader for it whenever particles are in view.

**Mended since:** stripes on steep edges and a thin line of brick color along the plaster. A wall looked at exactly straight on lost its damage in the software drawing; that is mended (`nearer` in `damage.ts`).

**Not started:** ground, mud, snow and sand; a way for a builder to place damage; switching to the cheaper versions by itself.

**Left for the owner:** whether the look is right, and after the timings which parts stay on for a headset.

## Joined with today's main, 28 December, 9:00 in New York

Branch `orchestrator/forge-bunker`, from this branch at `9f4d57c52` and `orchestrator/forge-light-switch` at `b57b9a3d7` (main `9ae3faad` plus one mend). Seen on a
laptop's graphics chip for the first time: holes, brick joints, relief and damage are as this page describes them, and no draw is refused.

**It was never the graphics chip.** The same two wall shaders failed in software too, once the light in rooms was switched off and on. Three causes, all in how this work
and main meet:

- Since the last release a wall carries the light in rooms only if it is registered for it (`light-programs.ts`). The damage wasn't. Mended in `damage.ts`.
- `fgSharePlane` isn't there in a shader without that light. The damage asks for it only with the light now.
- A material that goes back to an earlier shader keeps the inputs of the last one three.js built, so the light's textures were missing. Mended for every wall, ceiling and
  model in `shade.ts` and `lighting-probes.ts`, with a test. This one is on main as well and goes there by itself, as pull request 2658.

**For whoever takes this further, on a branch from `orchestrator/forge-bunker`:**

1. Look for the same three faults in every other material that asks for `fgRoom…`, `fgShare…` or `fgPlace…`: the wet floor, the light patches, beams, dust and glass.
2. Tests for the light going on, off and on again with the damage, the close-up walls and the evening in the scene.
3. In the bunker, Travel's switch for the light that fills rooms leaves one nearly in the dark, because the finished light is all there is. Take that switch away there, or let it
   change to `&light=old`.
4. The striped steep edges and the thin line of brick color along the plaster.
5. The same angles drawn again, with their camera places, in `docs/plans/pictures/`.

Leave `shade.ts`, `lighting-probes.ts` and `light-programs.ts` as they are here.

## The pictures, and where to stand for each

In `docs/plans/pictures/`: `close-up-depth-angles.jpg`, `close-up-hole-and-joint.jpg`, `close-up-walls-on-finished-light.jpg`, `close-up-depth-slide.mp4`. Drawn in software on the build joined
with main. They are how it should look.

**Settings.** `?tour=guard`. Close-up detail on as it comes: fine grain, holes and joints, relief shading, wall damage as real shapes, reflections off, full wall shading, seen from 100%.
**Evening atmosphere** on as it comes, but its flicker steady (`flicker: "steady"`). On `close-up-walls-on-finished-light.jpg` the upper four are without the evening. No tone mapping. Fine grain needs the tour's fine walls on.

**Places** are metres in the tour's world, the eye's height among them. The wall is the plane x = 7.2, seen from the room; left in the picture is smaller z. `turn` and `tilt` are what `__nswpTest.face` takes, after
`__nswpTest.teleport(x, z)`. The camera's height and its angle of view (top to bottom) have to be set by hand to get the same frame.

| Picture | Eye x, y, z | Turn, tilt | Angle of view |
| --- | --- | --- | --- |
| Angles, far left | 6.98, 1.56, 5.94 | 204, 0 | 52 |
| Angles, left | 6.76, 1.56, 6.12 | 234, 0 | 52 |
| Angles, straight on | 6.65, 1.56, 6.44 | 270, 0 | 52 |
| Angles, right | 6.76, 1.56, 6.76 | 306, 0 | 52 |
| Angles, far right | 6.98, 1.56, 6.94 | 336, 0 | 52 |
| Angles, from below | 6.85, 1.14, 6.44 | 270, 50 | 52 |
| Hole: far left, left, straight on, right | 7.13, 1.53, 6.38; 7.06, 1.53, 6.44; 7.03, 1.53, 6.54; 7.06, 1.53, 6.64 | 204; 234; 270; 306, all 0 | 34 |
| Brick joint: the same four | 7.12, 1.75, 5.97; 7.04, 1.75, 6.03; 7.00, 1.75, 6.15; 7.04, 1.75, 6.27 | 204; 234; 270; 306, all 0 | 40 |
| Finished light, whole wall | 3.25, 1.62, 6.55 | looks at 7.2, 1.45, 6.1 | 52 |
| Finished light, arm's length | 6.72, 1.62, 6.38 | looks at 7.2, 1.6, 6.36 | 62 |
| Video | 6.7, 1.6, z from 6.02 to 6.86 and back | looks at 7.2, 1.57, the same z | 60 |

The hole and joint are nearer than a visitor's body gets, so they need the camera moved, not the visitor.

## If it looks wrong on a graphics chip

The join above showed all of it right on one laptop. If another shows something else, the first look is the browser's console: a program that isn't built says so there. In the page, `__forge` holds the Forge in a test
build only; below, `rooms` is `blockout.coatings.shade.rooms` and `fine` is `blockout.coatings.fine`.

| What one sees | What has to be true | How to tell |
| --- | --- | --- |
| No grain, holes or relief on any wall, but the damage is there | `fine.on`: the fine layer can be shed when pictures take too long, and all three go with it. `fine.close.on`, and `closeSheets` true: the ten sheets have come from `material-worker.js` | `fine.on` false: the frame budget. `closeSheets` false: the worker. Both true: the program |
| Holes, but no grain in them or round them | `fineSheet.value.image.depth` is 10. With 4 the sheets for close by never came | The same worker |
| All flat from three metres, right from one | Nothing is wrong. The depth goes between 1.5 and 3 m for holes and 1.8 and 3 m for damage | Walk up |
| Damage missing, and its outline there as a thin line | The unseen lid isn't nearer than the wall in the depth picture. It is drawn before the wall (`renderOrder`), without color, and moved a two-thousandth of its distance towards the eye | Hide `forge-damage-lid`: no change means the lid lost |
| Damage missing without a trace | `forge-damage` visible, `mode` "shapes", and `room-sight.ts` finds the room open to the eye | `drawn` is 0: it was left out, not refused |
| Damage much darker or lighter than the wall beside it | Both carry `FG_ROOMS`, or neither | Compare `material.defines` |
| Black or white walls after a switch | Each program gets what it asks for (`light-again.test.ts`) | Console: a draw that is refused |
| Holes and edges there, but no shade in them | `fgPlaceLamp` holds a lamp for that room, and "Relief shading" is on | Look at its fourth number, the lamp's strength, for the room one stands in |
| Shimmer along the damage's edge | Depth of 24 bits. With 16, two thousandths of the way to the wall are less than one step | `gl.getParameter(gl.DEPTH_BITS)` |
| Nothing at all, one program refused | Textures: a wall asks for 12 in its fragment program and 4 in its vertex program, of the 16 each may have | `MAX_TEXTURE_IMAGE_UNITS`, `MAX_VERTEX_TEXTURE_IMAGE_UNITS` |

Positions and the sheets are read as `highp`. A chip that turns that down to 16 bits would show the holes as steps.

## The list above, done on this branch

This branch goes on from `orchestrator/forge-bunker` at `10913f40`, without a change to `shade.ts`, `lighting-probes.ts` or `light-programs.ts`.

1. **The same faults elsewhere: none found.** The wet floor, light patches, beams, bulbs and dust have programs of their own that never ask for the light in rooms, and keep one set of inputs for life. Glass,
   gates, wood, samples and models go through `Shade.bind` and are registered. In a software drawing the room was the same to the last pixel after off and on, twice, and with the close-up walls off meanwhile.
2. **Tests:** `light-again.test.ts` builds each material in the bunker with the light off, on, off and on, and looks for functions that aren't there and inputs nobody hands over. It fails without each of the three mends.
3. **The switch** "Light that fills rooms" isn't shown in the bunker any more (`room-light-row.ts`). Changing to the old light would have meant loading the page again, for a light that was given up. It is where it was everywhere else.
4. **Stripes and the line: gone.** Steep edges and the sides of bricks are folded up flat before a picture is laid on them. The thin line was brick seen through a gap of up to 1.6 mm between the under coat and the edge that stands on it.
5. **Pictures:** the same views again, from this build. The places are in the table above.

## The shade round the round hole

The first pictures showed a soft dark blot round each hole of a formwork tie, with the detail on and off. A laptop's graphics chip didn't. **The laptop was right: the drawing was at fault.**

- **What it was:** the paint tile `tieHole` in `bunker-materials.ts`, 16 by 16 points on each square metre, with one dark point in the middle. It is the bottom of the concrete.
- **What Forge does:** the concrete's own layers (`coatStack`, made by `material-atlas.ts`) lie over it and cover 60 to 82% of it. What is left of the blot is next to nothing.
- **What went wrong:** the software OpenGL used for the drawings reads a part of an array from the array's start. three.js sends those layers as parts, so they arrived empty, and the bare tile showed.
- **Proved:** with that upload mended and nothing else changed the blot is gone from the drawing, with the detail on and off. The concrete was too blotchy in the old pictures for the same reason. So was the
  green paint too clean: its rust is in those layers too. A real chip should show rust on the green wall and the ceiling, which is a quick way to check this there.

The pictures and the video in `docs/plans/pictures/` are drawn again. Nothing in Forge was changed for this.

**Then the shade was added on purpose.** The owner saw both and chose it. It is one line in `surface-close.ts`, in a commit of its own: up to a third darker at the hole's rim and gone 8 cm out. It goes with
"Holes and brick joints", fades from 1.5 to 3 m as the holes do, and is in the concrete's shader only, not in the damage's. The pictures show it.

To see the fault of the drawing the other way round in a test build, in the page's console: `atlas = __forge.theForge().blockout.coatings.atlas; keep = atlas.ready.slice(); atlas.ready.fill(0)`
should bring the tile's own blot out, also with the detail off, and `atlas.ready.set(keep)` should take it away again. That was not run in a browser.
