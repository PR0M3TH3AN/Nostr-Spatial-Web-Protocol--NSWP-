# Only the dart blaster offered, for now

- **Asked:** 2026-12-02, by the owner: "ok so the only item id like in the
  game right now for the bad is the dart gun. i dont really think the
  other items have much of a point. Can we remove them and only show the
  dart gun?" ("bad" read as "bag".)
- **Who:** BitPortal (the room's Bag tab); the orchestrator (the owner's
  list).
- **State (2026-12-08):** live (BitPortal 311, merged to its main
  2026-12-03): only the dart blaster is offered in the Bag.
  Earlier state: briefed to BitPortal.

## Where the other five were offered

- **BitPortal's room, Bag tab:** `src/starter/items.json` lists all six
  starter items (dart blaster, brass lantern, lantern seedling, old book,
  tin mug, paper pinwheel). This is the only place the other five were
  offered.
- **Every world** (the seven, the Starter Home, template-demo) already
  offers only the dart blaster (`items_offered`), since kit 0.113.0.

## What changes

- The room's Bag tab offers only the dart blaster.
- The owner publishes only the dart blaster's newer signed copy (his list,
  step 12). The other five stay signed in `sites/items/`, unpublished in
  their newer form, so they can come back.
- **Visitors' bags are not touched.** Someone who already put a lantern or
  a mug in their bag keeps it: a bag is the visitor's own, and nothing
  takes from it.
- The five items, their models and the kit's support for them all stay.
  Nothing is deleted; they are just not offered.
