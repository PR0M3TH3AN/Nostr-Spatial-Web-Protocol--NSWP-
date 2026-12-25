# A held thing never goes into a wall, at a desk or on a phone

- **Asked:** 2026-12-09, from the playground (nswp-agents D273), passed on by the orchestrator: "At a desk or phone,
  standing square against a wall pushes the held blaster into the wall, and the view turns flat grey. A held thing
  (Bag item or holdOwn) should be drawn over the world at a desk or phone, the usual first-person way (its own pass,
  or depth cleared for it), so it never clips. In a headset, keep it true to depth."
- **Who:** NSWP builder (kit), after the UI skin.
- **State:** built (2026-12-09), on branch held-thing-never-clips: `held-over.ts`, tests `held-over.test.ts`, trial
  `trials/held-over-wall.mjs`. With the next kit release.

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

Before a card or a key it is faint, so that the board is read through it (`held-clear.ts`, 2026-12-25; the owner, through the
orchestrator: "nothing held in the hand ever covers a card or a key").

It must not hide what is in front of the visitor more than the held thing itself does, or change how it aims.

## How it is done

The usual first-person way, in one pass: each held mesh is drawn with a copy of its material whose vertex step
squeezes its depth into the nearest hundredth of the range (`HELD_OVER.share`, `gl_Position.z` mixed toward the near
plane after the vertex is placed). Nothing of the world can be nearer, so nothing cuts into it; its own parts keep
their order, so they still hide each other. It is lit by the same lights and casts its shadow from where it is (the
shadow pass draws it at its true place), and its place and aim are unchanged: only its depth is. It is only as big on
the view as before, so it hides no more than it did. A second pass or a cleared depth buffer was the other way; it
costs a render of its own each frame and splits the world's shadows and post-processing from it, so the squeeze was
chosen.

The copies are its own (`items.model` gives clones that share materials with every other copy of the item), made when
it is taken up at a desk or on a phone and given back when it goes into a headset hand or is put down, a tint changed
while it was held kept. In a headset it is drawn true to depth.
