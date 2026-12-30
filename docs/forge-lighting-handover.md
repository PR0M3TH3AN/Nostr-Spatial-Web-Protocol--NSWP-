# Handover: indoor light on `claude/project-thread-cfyxal`

For whoever compares this with other work on Forge's light and decides what goes into main. 28 December 2026. Starts from `codex/forge-quest-join` at `9eaec9d5e`, and has
`claude/forge-atmosphere-demo-4kf7bd` at `45444af5b` joined in. No pull request, nothing merged or released. Everything is open in one tour stop, `?tour=guard`; the rest of the Forge draws as it did.

| Piece | What it does | Files | State |
| --- | --- | --- | --- |
| **Finished light** | All fixed lamps, sun and bounced light of a place worked out when it is built, loaded with it. No lamps in the shaders | `place-*.ts`, `bake-place*.ts`, `places/`; [how](forge-place-light.md) | The one to compare. Steady on a walk; not timed on a graphics chip |
| **Walking test** | Fails if the light on a fixed place depends on where one stands | `trials/forge-place-page.mjs`, `forge-place-light.mjs/.sh`, `forge-place-walk.mjs` | Passes, software-drawn. Works on the old light too, which fails it. Useful whichever light is chosen |
| **Evening** | Flicker, tube, spotlight, window light, dust | `room-atmosphere*.ts`, `beam.ts`, `flicker.ts`, `light-pool.ts`, `light-masks.ts`, `small-lamps.ts`; [how](forge-atmosphere-test.md) | From the other branch. Works on the finished light |
| **Lamp shadows baked on the page** | The tries before this one: shadows by air cell, then by surface, and one sharp live shadow near by | `room-mask*.ts`, `room-share-bake.ts`, `room-lit-bake.ts`, `room-near.ts`, `room-shadow-test.ts` | `?tour=guard&light=old` only. Can go once the finished light is chosen, except the ray tracer and `planes` in `room-share-bake.ts`, which it uses |

**Touches shared code** in few places: `shade.ts` (vertex hooks `fgSharePlane`, `fgSharePiece`), `room-light.ts` (`roomWay` picks the shader strings, by what the room has), `room-radiance.ts`, `blockout.ts` (`placeLit`: no point lights),
`fx.ts` (its spotlight stays off), `quest-stops.ts`, `quest-tour.ts`, `studio-limits.ts`, `studio-instances.ts` (`roomShapes`), `build.mjs`.

**Tests:** `sites/forge/test/place-light.test.ts` (also checks that the committed light is of the bunker as it is today), `room-share.test.ts`, `room-mask.test.ts`, and the evening's own.

**Timings:** laptop, Radeon 840M, 2256 x 1504, guard room: live lamps 42.5 ms, lamps baked on the page 24.9, no lamp shadows 24.3, lamps and bounced light left out 13.3. The finished light: not timed yet. Quest: nothing timed.

**Other branches need to know:**

- In the guard stop there are no point lights and no spotlight. A material that adds to `RE_Direct` for lamps sees none; it can read `fgPlaceLight` (light over pi), `fgPlacePart` (the main lamp's part) and
  `fgPlaceLamp[fgPlaceRoom]` (where that lamp is) after `fgPlaceRead`.
- The normal at `lights_fragment_begin` still bends the light, so a close-up detail normal works by itself. A material that shifts where it reads its texture (parallax) must leave `fgRoomP` alone.
- `rooms.mask`, `rooms.near` and the lamp slots do nothing there. Use `rooms.place` (`ready`, `show(mood)`, `level(place, brightness)`).
- After a change to the bunker, its lamps or furniture: `node --import tsx sites/forge/bake-place.ts --missing`, about a minute. A test says so if it is forgotten.

**Not done:** see the end of [how it works](forge-place-light.md). The largest: working the light out in the editor, doors that let light through, and worlds of more than 16 rooms.
