# A world's own HUD, drawn like the kit's

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`:
  "skinning users, HUD, and agents", and: "ok lets document each gap in
  the back log". And before, in the playground (D184, 2026-12-01): "the
  users health and lives should be more like the other HUD elements".
- **Who:** the NSWP builder (the kit). Names to be given.
- **State:** asked. The need was first written in `game-worlds-kit-gaps`
  ("a world's own panes drawn like the kit's"); this is its own entry so
  it can be finished by itself.

## The gap

A world can draw whatever it likes over its own page, and
`controls.cover()` tells it where the kit's bars are. It cannot make a
pane that looks like the kit's without reading the kit's insides, which
the playground does today. And nothing of a world's HUD is drawn in a
headset.

## Wanted

- **The kit's look, given out:** fill, edge, accent, ink, warn and type,
  as CSS variables or a value a world reads.
- **A pane a world fills:** an element of the kit's that sits with the
  bars, keeps clear of them at every size, and holds what the world puts
  in it.
- **The common panes ready-made:** health and lives, a count (rounds), a
  timer, a score. Most games want the same four.
- **In a headset too.** Every flat function in VR: the same panes, on the
  wrist or in view, by the kit's choice and not each world's.
- **Reskinning within limits:** a world sets colours and type for its own
  panes. The kit's menu and its way out keep the kit's look.

## It must not

Cover the kit's menu or the way out, draw over a client's bar, or show
anything about another visitor that the room does not already say.
