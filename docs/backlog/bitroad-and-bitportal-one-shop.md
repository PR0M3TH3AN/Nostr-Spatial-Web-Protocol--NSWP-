# BitRoad and BitPortal as one shop, and a BitRoad session

Asked 2026-12-08, the owner's words:

- "we might also need a bitroad agent? What do you think?"
- "how do you see bitportal and bitroad working together?"
- "lets talk before you set any new agents up"
- "yes i like this structure. settle the unknowns with written proposals, unify the details and lets document this
  vision and start the agent."

The vision: [docs/plans/bitroad-and-bitportal-one-shop.md](../plans/bitroad-and-bitportal-one-shop.md). Two doors (BitRoad
on the web, BitPortal in the world), one listing, one receipt, one rate, one "Yours".

Status: a BitRoad session started the same day, by the orchestrator. Its first work: the owner's test purchase path
on bitroad.network, the relay hole check, its BitLogin copy, then the six written proposals. Nothing built from the
proposals before the owner's word.

**2026-12-21:** the six proposals are written (BitRoad's `docs/proposals/`) but had never been put to the owner. They are
now decisions C and D on [his checklist](../owner-checklist.md). Three smaller money questions wait until selling opens:
whose seller account BitRoad's BitUnlock products sell under, whether ordinary-tier purchases count in worlds, and
whether BitRoad's Buy uses BitLogin's panel on the web. BitRoad's recommendation for each is "as today for now".
After C, the kit's half is a picture on each item note (`thumb`) and an address that opens a world with a chosen item
in reach.

**2026-12-21, evening: approved.** The owner's "Yes to all" covered the design (all six parts) and the platform's share, 8%
everywhere. BitRoad starts with a page for every item and paid world; the NSWP builder does `thumb` and the address. A new
web address and opening sales are still asked separately.

**2026-12-21, later:** the owner said yes to the one-shop design ("Yes to all"). The kit's builder and BitRoad's session
agreed both shapes the same day:

- **An item's picture** is the `thumb` its note may already carry: the rules are in `protocol/17-items.md`, "An item's
  picture". One picture an item, no second larger one; those we draw ourselves are 1024 by 768. State: the check is in
  core. Still to do: a command that draws an item's picture from its model, the Grove serving pictures (it copies and
  allows only models, scripts and sounds today), and our own items' pictures, whose notes are then signed again.
- **A link that opens a world with an item in reach:** `<airlock>#to=<world's naddr>&item=<item's naddr>`. It names one
  item and nothing else: it never buys, signs, equips, holds or bags it. What a visitor reads of the item comes from its
  own signed note. A world that refuses the item, or a visitor who has items off, arrives as usual. State (2026-12-21): in core
  and the kit (NSWP 2033, on main), and in our worlds (in review). Still to do: BitPortal's Airlock and the template.
- **Which world:** one that stocks the item or its maker, otherwise one world of ours that the orchestrator chooses.
- BitRoad's button says "See it in BitPortal", and stays hidden until the whole path is live. Its pages for items will
  be at `https://bitroad.network/#/p/<naddr>`.
