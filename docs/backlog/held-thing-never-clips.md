# A held thing never goes into a wall, at a desk or on a phone

- **Asked:** 2026-12-09, from the playground (nswp-agents D273), passed on by the orchestrator: "At a desk or phone,
  standing square against a wall pushes the held blaster into the wall, and the view turns flat grey. A held thing
  (Bag item or holdOwn) should be drawn over the world at a desk or phone, the usual first-person way (its own pass,
  or depth cleared for it), so it never clips. In a headset, keep it true to depth."
- **Who:** NSWP builder (kit), after the UI skin.
- **State:** asked

## The kit's half, and the client's half

All of it is the kit's: the held thing in view at a desk and on a phone is drawn by the kit (`held-view.ts`, and
`presence.holdOwn` in the kit's worlds, `ctx.hold` in the template). Every world, BitPortal's included, has it with
the next kit release and writes nothing.

## Done looks like

- At a desk and on a phone, a held thing (a Bag item, or a world's own through `holdOwn` / `ctx.hold`) is drawn over
  the world, by its own pass after the world or with depth cleared for it, so a wall, a door or a person never cuts
  into it, and the view never turns to the inside of a wall.
- Its light and shadows still look as they did; nothing else in the scene is drawn over the world.
- In a headset it stays true to depth: held in a real hand, it meets a wall as the hand does.
- A trial stands square against a wall with the blaster at a desk and on a phone, with pictures, and in the made-up
  headset with the hand at the wall.

It must not hide what is in front of the visitor more than the held thing itself does, or change how it aims.
