# The kit's rules reach a world that updates

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`
  ("ok lets document each gap in the back log"). Found while the plugin's
  first cut was written.
- **Who:** the NSWP builder; the template first, then the plugin's entry
  skill (the orchestrator).
- **State:** asked. A way is chosen (below); not briefed as work yet.

## The gap

A world made from the template has an `AGENTS.md` that holds the kit's
rules (every way out is a portal, never ask for a key, and so on) and
also whatever its builder has added. `npm run update` brings a newer kit
in and leaves `AGENTS.md` alone, because it is the builder's. So an
updated world has a new kit beside old rules, and the plugin's "where a
skill and `AGENTS.md` differ, `AGENTS.md` wins" then points an agent at
rules that may be out of date.

## The way chosen (the builder's proposal, the orchestrator's answer)

- The kit's rules move into a file the template owns and the update
  replaces: `RULES.md`, at the world's root, where an agent sees it.
- `AGENTS.md` stays the builder's. The template's begins by saying to
  read `RULES.md` first, and that `RULES.md` is replaced by every update.
- A world updated from before this gets `RULES.md` added, and the update
  says once that the rules in its `AGENTS.md` are now behind `RULES.md`
  wherever the two differ. Its `AGENTS.md` is never edited for it.
- `npm run check` says, as information and not a failure, when
  `AGENTS.md` does not point at `RULES.md`.
- The plugin's entry skill then says: `RULES.md`, then `AGENTS.md`.

## It must not

Edit a builder's `AGENTS.md`, or let a world's own notes weaken a rule:
where the two differ, `RULES.md` wins.
