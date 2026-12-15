# No kit floor for a world that brings its own ground: `environment: { floor: false }`

- **Asked:** 2026-12-14, by the orchestrator, as the Forge went public (NSWP 1637): write up the kit hook that would
  let the Forge drop its workaround. It is the fourth point of `a-worlds-own-ground`, split out here because it needs
  nothing else from that item and is small enough to ship on its own, ahead of `groundAt`.
- **Who:** the NSWP builder (the kit: `packages/sdk/src/environment.ts`, `sites/shared/world.ts` passes it on as it
  is, the kit docs, the template's README/RULES.md, the `plugins/bitportal-kit` skills). Then the Forge's owner, Astra
  (`sites/forge/src/main.ts`), drops its workaround.
- **State:** asked.

## What is wrong today

The kit's environment (`createEnvironment`, `packages/sdk/src/environment.ts`) always draws its floor: a 900 m plane
at y = 0, ruled with light, under every world (`createGround`). A world can turn off the skyline, the dust and the
constellations (`EnvironmentOptions.skyline`, `dust`, `constellations`), but not the floor.

The Forge brings its own ground, sculpted hills, and the kit's floor shows through and between them. So in its
`build` it searches the kit's `environment` group for a plane at least 900 m wide and hides it
(`sites/forge/src/main.ts`, "Hidden here, as a world can't ask for none"). That has these faults:

- It depends on the floor's size and kind, which are the kit's to change. A kit that drew the floor differently would
  bring it back under the hills with no error.
- The hidden floor is still made, and its shader is still updated every frame (`ticking`), for nothing.
- Every world that brings its own ground would copy the same search.

## The hook

- `EnvironmentOptions.floor?: boolean`, beside `skyline`, `dust` and `constellations`, default true. With `false`,
  `createEnvironment` makes no floor: no mesh, no material, nothing in `ticking`.
- A world asks for it as it asks for the others: `environment: { floor: false }` in its `startWorld` config
  (`sites/shared/world.ts` already passes `cfg.environment` on as it is), or `createEnvironment(accent, { floor: false })`
  in a world built on the template (`src/scenes/game.ts`).
- Nothing else changes. The kit's steps, ring and floor marks don't use the floor mesh: they meet the plane y = 0 by
  arithmetic (`floorUnder()`), and a world's own ground under them is `a-worlds-own-ground`'s `groundAt`.

## Done looks like

- In the Forge, its search removed and `environment: { floor: false }` given: no kit floor anywhere, at a desk and in a
  headset. `trials/forge.mjs` passes as before; its arrival picture and the door picture look the same.
- One draw call fewer in the Forge, measured on today's main before and after, by the frame counter `trials/forge.mjs`
  prints.
- Every other world is unchanged: same pictures, same draws (the Cathedral look trial still judges 50).
- A test in the kit: `createEnvironment` with `floor: false` has no plane in its group and ticks one material fewer;
  without it, the same as today.
- The kit docs (`docs/grid-look.md`, where the environment's parts are described), the template's README/RULES.md and
  the kit plugin's skills say it, with when to use it: only where the world's own ground covers everything a visitor
  can see below the horizon. Without that, the sky shows under their feet.

## Must not

- Change a world that says nothing. The floor stays the default.
- Leave the Forge's search in place once the hook is live: when the release that carries it goes out, the Forge's
  owner is told to take it up.
