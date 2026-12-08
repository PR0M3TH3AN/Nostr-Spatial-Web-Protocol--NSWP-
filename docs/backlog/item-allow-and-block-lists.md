# Allow and block lists for items and agent skills: the operator's (BitGate) and each world's

- **Asked:** 2026-12-02, by the owner: "and our bitgate needs a way to
  filter and black list or white list items as well. And worlds should be
  able to allow all items, block all items, or have a black list or
  whitelist as well per world. Dont you think?" Then: "probably same goes
  for agent skills too. What do you think?"
- **Who:** BitGate (the operator's lists); BitFeed (reading them); the NSWP
  builder (NSWP-17 and the kit, which enforces); BitPortal (its Bag, its
  shell); the template.
- **State (2026-12-08):** live for items: a world's own lists in kit 0.115.0 (NSWP 910; engine worlds, NSWP 915) and
  in the template (template 180); the operator's lists in BitGate (its PRs 23 and 24), applied in BitPortal (BitPortal
  324 and 325, 2026-12-03). Skills follow, not built.
  Earlier state: briefed, items first (the owner, 2026-12-02: "Yes, items
  first"). The NSWP builder has each world's rule; BitGate has the
  operator's lists. BitPortal applies them after both. Skills follow.
- **Names given:**
  - a world's rule: `items_only` and `items_refused` (world.json), the
    tags `items-only` and `items-refused`, `itemAllowed` in core,
    `ITEMS_LISTED_MOST`, and the words "Only some items here" and "Not
    allowed here";
  - BitGate: the list words `items-allowed`, `items-blocked`,
    `item-makers-allowed` and `item-makers-blocked`, in namespace
    `bitportal.items` (address-allow, address-deny, user-allow,
    user-deny). `people-blocked` also blocks that person's items.

## What exists today

- **A world's rule for items** is one of three words in its announcement
  (NSWP-17): `none` (block all), `allowed` or nothing said (allow all), and
  `play`. A world also chooses whether items' scripts run there at all.
- **A visitor** may mute one person's items, and has a switch for all items.
- **BitGate's lists** already take any address (`a` entries of the form
  `<kind>:<key>:<d>`), and an item is an address (`37303:<maker>:<d>`).
  BitUnlock's named lists (`listings-allowed`, `listings-blocked`) show the
  pattern: one namespace per kind of thing. Nothing names items yet, and
  nothing reads such a list for items.
- **Nothing** lets a world allow or refuse particular items or makers.

## The orchestrator's recommendation

1. **The operator's lists, in BitGate:** two named lists for items, the
   same shape as BitUnlock's listings:
   - items blocked (by item, `a`, or by maker, `p`);
   - items allowed (read only where the operator says items are curated).

   `bitgate lists show|add|remove` handles them like the other lists.
   BitFeed's `resolveAccess` reads them, as it reads the world lists.
   BitPortal applies them where it is the operator: its Bag's offers, what
   its room and Cyberspace draw, and what its shell lets through a door.
   They don't bind a world BitPortal doesn't run; that world's own rule
   below does.
2. **Each world's rule grows two optional lists**, in its signed
   announcement so a door can say so before anyone crosses:
   - allow all: `allowed`, as now;
   - block all: `none`, as now;
   - **allow all except** a block list (items or makers);
   - **allow only** an allow list (items or makers).

   The kit enforces it, never the item:
   - an item the world refuses is not drawn and its script doesn't run;
   - its holder is told "Not allowed here" on that item;
   - it stays in their bag, which is theirs.

   The door's words come from the core, the same everywhere, like
   `itemsWords` today: for example "Only some items here".
3. **One rule across all three layers:** a block beats an allow.
   - The operator's block applies on top of a world's allow, where the
     operator runs the page.
   - A world's block applies on top of a visitor's own choice.
   - A visitor's mute still hides more for them alone.
4. **Unreadable lists fail the way BitFeed's do:**
   - an allow-only list that can't be read allows nothing;
   - a block list that can't be read blocks nothing;
   - a world's list is in its own announcement, so it is always read with
     it.

## Agent skills, the same way

Agent skills are to be published by anyone, through Tessera
(`agent-skills-published`, `agent-skills-one-system`). The playground
already has three gates for a skill: the agent's (what it has learned),
the world's (what it allows) and what is there. The recommendation is one
shape for both items and skills:

- the operator's two named lists per kind of thing (skills blocked, skills
  allowed), by skill or by publisher;
- each world's four-way rule: allow all, none, all except, allow only.

A skill blocked in a world isn't offered to any agent's decider there; an
agent keeps what it has learned. This half waits until skills have
addresses (a Tessera listing's signed coordinate), so it follows the items
half.

## Open, for the owner

- Whether worlds may also point to a BitGate list signed by their own key,
  so a long list can change without announcing the world again. The
  recommendation is: not at first; lists in the announcement.
