# Worlds found only through doors

- **Asked:** 2026-12-08, by the owner: "Some worlds might not want to show up in a search or feed and only be seen
  from a door in another world. Games that have a long campaign for instance and are spread out over multiple
  domains. So we need a clear way to respect that."
- **Who:** the NSWP builder (spec, core, CLI, kit, template, skills); BitFeed; BitPortal; BitRoad.
- **Design:** [`docs/plans/worlds-found-only-through-doors.md`](../plans/worlds-found-only-through-doors.md), settled
  by the orchestrator the same day: `["discovery", "doors"]` on the announcement keeps a world out of search, feeds,
  ranked halls, other people's lists and shop browsing; doors that name it, its own key's lists, the visitor's Saved
  Doors and its exact address still reach it.
- **State (2026-12-08):** written down; with the builder now, ahead of the door work. The builder's part, on branch
  `worlds-found-through-doors`: NSWP-01's tag and NSWP-08's rule; core's `discoveryOf`, `findable` and `gathered` (the
  one filter), and `listedWorlds` for lists; five vectors; `nswp sign-world` says it back, `nswp check` says which,
  `nswp worlds` leaves them out and counts them; the hall of doors' `through`; docs/start.md, docs/controls-kit.md and
  the doors-and-announcing skill. The template's README and RULES.md follow once a kit release that carries it reaches
  the template (its `world.json` takes `"discovery"` only through that kit).
