# A world's scene can see where the room's live players are (ctx.presence.heads)

- **Asked:** 2026-12-09, by the orchestrator, for the agents session: the agents' room bodies should keep room from
  live players, and any world's NPCs can do the same. A world's scene can't see where the room's other players are
  today.
- **Who:** the NSWP builder: the kit, and the template's plumbing (`src/plumbing/`, which must match the template).
- **State (2026-12-09):** `asked`. Queued by the orchestrator after the Reload tag (NSWP 1362, merged); taken after
  the hand swap. The kit's presence already has `heads()`, where everyone else's head is over the floor as (x, z),
  used for a seat already taken (`packages/sdk/src/presence.ts`). The template's `SceneContext` has no way to it.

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
