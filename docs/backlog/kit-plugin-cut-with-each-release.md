# The kit's plugin, cut again at each release

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`
  ("ok lets document each gap in the back log").
- **Who:** the NSWP builder (`scripts/`, beside `release-prepare` and
  `release-all`). After the plugin's first cut exists.
- **State (2026-12-08):** live: built (NSWP 951, 952, 953, kit 0.116.0), and each release since has its cut, to
  0.139.0 (the CHANGELOG says each). Publishing each cut to Tessera is the orchestrator's hand on the owner's word of
  2026-12-03 (`kit-plugin-on-tessera`). Open: Tessera repacks a folder itself (below).
  Earlier state: planned, 2026-12-03 ([docs/plans/kit-plugin-cut.md](../plans/kit-plugin-cut.md)). The orchestrator's
  brief: a gate check of every name a skill uses, `release:prepare` packing the plugin and stamping its kit, and
  publishing at the owner's word only, after the sites are live. The check is in the gate (`npm run plugin:check`,
  PR 1), the archive is `npm run plugin:pack` (PR 2), and `release:prepare` stamps and packs it (PR 3). Open: Tessera
  repacks a folder itself, so a published release's `x` is Tessera's own (the plan, "PR 3, as built").

## The gap

The kit changes several times a week. A plugin written once would teach
last month's kit within days, and an agent following it would fail in
ways it cannot explain.

## Wanted

- The plugin's skills live in this repository beside the docs they are
  made from, and the gate fails when a skill names a call, a command or a
  tag the kit no longer has.
- `release:prepare` builds the plugin's archive for the new version and
  says what changed in it.
- Releasing it to Tessera is one more step of the release that waits for
  the owner's word, as the deploy does. Tessera's versions cannot be
  replaced, so nothing is released before the sites are live on that kit.
- The plugin says which kit it was cut for, and a skill tells an agent to
  check that against the world's own kit before it starts.

## It must not

Release to Tessera from a script without the owner's word, or hold the
key it is released with.
