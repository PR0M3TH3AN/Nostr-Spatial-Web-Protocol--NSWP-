# A world's own code can't reach items in play, and the template's can't keep score

- **Found:** 2026-12-01, by the NSWP builder, writing `docs/a-game-with-items.md`
  (`guides-for-items-and-games`). Not asked by the owner: found.
- **Who:** the NSWP builder (the kit, its worlds' kit in `sites/shared/world.ts`),
  and the template's plumbing (whoever keeps the template).
- **State (2026-12-08):** live: the kit's half since kit 0.111.0 (NSWP 848), and the template's half (`ctx.play`,
  `ctx.scores`, `ctx.achievements`; template 170, merged 2026-12-02).
  Earlier state: the kit's half merged (NSWP PR 848, bd267a8, 2026-12-02): `kit.play`, `worldPlay`, `WorldPlay`, `WorldLanded` (with `mine`), `WorldBody`, `WORLD_BODIES_MOST`. The template's half (`ctx.play`, `ctx.scores`, `ctx.achievements`) waits for the release that vendors it.

## What a world meets today

- The kit has items in play worked out: an item's supply and refill, where a
  thing sent out landed and what it reached, a world's own bodies holding and
  firing an item (`packages/sdk/src/play.ts`, `Play`, steps 1 to 6 of
  `docs/plans/games-with-items.md`). It runs them for the visitor's own items.
- None of it reaches a world's own code. In this repository's worlds `WorldKit`
  has no `play`, and the presence is made with no `onLanded`; only the trials'
  hooks reach it. The template's `SceneContext` has no `play` or presence. And
  `Landed` and `PlayBody` aren't given by `nswp-sdk/three`.
- So a world can't count a headset's or an intense desk's shot at a target, give
  or take darts, or have its own bodies fire.
- The template's scene has no scores or achievements either; only this
  repository's worlds have them (`kit.scores`, `kit.achievements`).

## Done looks like

- A world's own code is handed what it may have of play, in both places:
  where a thing landed and what it reached, the supply, its own bodies, by
  names the orchestrator gives. Still nothing new is said to the room.
- The template's scene has scores and achievements, as this repository's
  worlds do.
- `docs/a-game-with-items.md` says so, with its worked example counting a shot
  in every way of playing.

## It must not

Say anything new to the room, give a world anything of an item's script, or
let a world fire an item a visitor holds.
