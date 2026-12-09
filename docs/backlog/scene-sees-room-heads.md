# A world's scene can see where the room's live players are (ctx.presence.heads)

- **Asked:** 2026-12-09, by the orchestrator, for the agents session: the agents' room bodies should keep room from
  live players, and any world's NPCs can do the same. A world's scene can't see where the room's other players are
  today.
- **Who:** the NSWP builder: the kit, and the template's plumbing (`src/plumbing/`, which must match the template).
- **State (2026-12-09):** `done`: kit 0.141.0, the template's `ctx.presence.heads()` in template PR 240
  (e0387cb), and the write-a-scene skill names it. Before, the kit's half: `presence.roomHeads()`, each other member drawn here
  as `{ id, at }`, `id` the page's own (`m1`, ...) and never a key or a name (`trials/room-heads.mjs`, two visitors).
  The template's `ctx.presence.heads()` is a template PR once a kit release carries it, with the plumbing re-recorded.
  Before this, presence had only `heads()`, where everyone else's head is over the floor as (x, z), for a seat already
  taken.

## The kit's half

1. `ctx.presence.heads()` (or `ctx.heads()`) in the template's `SceneContext`, read only: the positions and ids of
   the room's members, and nothing beyond what presence already shares (no names or keys it doesn't).
2. Our own worlds' page gives the same, so `npm run template:parity` stays clean.
3. The plumbing re-recorded in the same template PR (`node scripts/check.mjs --lock-plumbing`); `npm run check`
   shows no "differs".
4. The template's README and the kit plugin's skill say what it gives and what it never gives.

## Done looks like

Unit tests of what it returns (ids and positions only, the visitor's own head left out, hidden members left out),
and a scene in a trial that reads it with two members present. The agents session then uses it for its room bodies.
