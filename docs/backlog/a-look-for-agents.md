# A look for agents: a body a world gives a non-player

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`:
  "skinning users, HUD, and agents", and: "ok lets document each gap in
  the back log".
- **Who:** the NSWP builder (the kit); the 3D artist for any new body.
  After, or with, `agents-for-world-builders`.
- **State:** asked.

## The gap

The kit draws a visitor as a Docent, with their look, their hands and
what they hold. It has no call that gives a body to something that is not
a visitor. The playground builds its agents' bodies by hand from the
kit's Docent, and reads the kit's insides to do it.

## Wanted

- One call a world makes to draw a non-player: the Docent's body and
  walk, a look the world chooses (palette, material, a hat, a face), a
  held thing by the same rules as a visitor's, and the same levels of
  detail and limits, so a hundred of them cost what a hundred visitors
  cost.
- A model of the world's own in place of the Docent, within the limits
  `avatars-own-models` sets for visitors. The robot (`a-robot`) would be
  the first.
- A plain way to tell an agent from a person at a glance, the same in
  every world. A visitor must never mistake one for the other.

## It must not

Let a world draw an agent as a particular visitor, or with a visitor's
look, name or mark.
