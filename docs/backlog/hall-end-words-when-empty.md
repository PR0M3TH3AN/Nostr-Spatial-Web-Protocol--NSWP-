# The end arch of a hall with no doors says something else, or nothing

- **Asked:** 2026-12-04, by BitPortal, for Cyberspace's search hall, which now stands empty until something is
  searched for (BitPortal 370, the owner's ask in
  [cyberspace-search-hall-empty-until-searched](cyberspace-search-hall-empty-until-searched.md)). The kit's lit end arch
  stands at the hall's mouth under `HALL_WORDS.end`, "That's all for now", and over an empty hall that reads as
  nothing found before anyone has searched.
- **Who:** the NSWP builder (the kit's `createDoorHall`); BitPortal uses it.
- **State (2026-12-08):** live: the kit's `endWords` in kit 0.135.0 (NSWP 1228), and BitPortal's search hall says
  "Search above" at its end arch until a search (BitPortal 390, 2026-12-05).
  Earlier state: asked.
  Planned 2026-12-04, agreed with the orchestrator: [doors-come-to-be-seen](../plans/doors-come-to-be-seen.md) §9, PR 3 (`endWords`).
  **Built 2026-12-04, the kit's half:** `createDoorHall({ endWords })` (doors-come-to-be-seen PR 3). BitPortal passes its words.

## Wanted

The page can give the end arch's sign other words, or none, while the hall holds no doors. BitPortal's shape:
`endWords?: (doors: number) => string | null`, null meaning no sign; it would say "Search above" over an empty hall,
and the kit's own words once there are doors. Or, as the kit's own rule: no sign over a hall that has never had a
door. It fits beside `arriving` in [doors-come-to-be-seen](../plans/doors-come-to-be-seen.md) §5a.

## The kit's half, and the client's

The option, or the rule, is the kit's (every hall a world builds has the same end arch). BitPortal passes its words.

## Done looks like

An empty hall's arch shows the page's words or none, at a desk, on an upright phone and in a headset; the kit's own
words come back once a door stands. A screen reader hears the same words as the sign.

## It must not

Leave a hall with doors without its end sign unless the page said so. Let the words run past the arch.
