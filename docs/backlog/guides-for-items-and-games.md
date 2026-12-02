# Guides a builder can follow: items, games, controls

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`:
  "how to use bitportal kit and build worlds, gameplay with agents ...
  creating items", and: "ok lets document each gap in the back log".
- **Who:** the NSWP builder. Docs only.
- **State:** building (this pull request): `docs/making-an-item.md`,
  `docs/a-game-with-items.md`, `docs/controls-in-every-mode.md`. Briefed
  2026-12-01, to follow step 6's pictures of `intent-in-every-mode` (the
  plugin's first cut was started the same day: the owner, "Yes go with your
  recommended").

## The gap

A world and its doors have a guide a stranger can follow (the template's
`AGENTS.md` and `README.md`, `docs/start.md`, `docs/add-your-site.md`).
Items and games do not. What a builder needs is in the kit, but it is
written down only in plans, for the people who built it:
`docs/plans/held-things.md`, `docs/plans/games-with-items.md`,
`docs/plans/intent-in-every-mode.md`.

## Wanted, one guide each, in `docs/`

- **Making an item:** from a model file to a signed item. `make-item`, the
  description's words (grips, carry, muzzle, rounds, sends, sounds and
  their moments, clips and poses), an item's script and what it may do,
  the limits, `sign-item`, and trying it in a world before it is signed.
- **A game with items:** `play` (supply and refill, what landed, bodies,
  who sent what), counting rounds, a round of a game from start to end,
  what is said to the room and what never is.
- **Controls in every way of playing:** meanings and not keys, the table,
  what a world may offer, the bars' cover, and how to check a phone, a
  desk and a headset.

Each guide is written from the kit as it is, with one worked example that
is built and checked by the gate, so it cannot go stale silently.

## It must not

Describe anything not built as if it were. Where the kit stops, the guide
says so and names the backlog entry.
