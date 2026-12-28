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

**Seen from the side, not mended:** the broken edge of the plaster and the sides of the bricks show stripes, a picture drawn out over a steep face, and a thin line of brick color shows along
the plaster's edge at a flat angle. A wall looked at exactly straight on lost its damage in the software drawing; that is mended (`nearer` in `damage.ts`).

**Not started:** ground, mud, snow and sand; a way for a builder to place damage; switching to the cheaper versions by itself.

**Left for the owner:** whether the look is right, and after the timings which parts stay on for a headset.
