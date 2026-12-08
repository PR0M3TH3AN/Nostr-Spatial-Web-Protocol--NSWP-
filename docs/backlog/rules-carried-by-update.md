# The kit's rules reach a world that updates

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`
  ("ok lets document each gap in the back log"). Found while the plugin's
  first cut was written.
- **Who:** the NSWP builder; the template first, then the plugin's entry
  skill (the orchestrator).
- **State (2026-12-08):** live: the kit's rules are in the template's `RULES.md`, replaced by every `npm run update`
  (template 185, merged 2026-12-03), and the plugin's skills read it first (NSWP 965, kit 0.117.0).
  Earlier state: planned, 2026-12-03 ("A plan", below), briefed by the orchestrator to the NSWP builder.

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

## A plan (the NSWP builder, 2026-12-03)

**What is the kit's in the template's `AGENTS.md` today:** nearly all of its 498 lines. That's:
- where the protocol is written;
- where things are, and whose they are;
- the rules that must survive any change;
- what to do when the owner asks for something they forbid;
- `url` and `d`;
- how to work, and what never to do unasked;
- laying out `home.json`;
- the scene's context and its API (277 lines that change with the kit);
- keeping it fast;
- the `world.json` reference.

None of it is about one builder's world. So:

- **`RULES.md`** (new, at the root): all of that, moved as it is, under a head that says it is the kit's, replaced by
  every `npm run update`, and that where it and `AGENTS.md` differ, `RULES.md` wins. The template's `OWNED` list
  (`scripts/update.mjs`) gains `RULES.md`.
- **The template's `AGENTS.md`** becomes the builder's, and short:
  - read `RULES.md` first, whole: it is the kit's, it is replaced by every update, and it wins where the two differ;
  - then a heading for this world's own notes, empty to begin with (what this world is, its own conventions), which no
    update ever touches.
- **`CLAUDE.md`:** "Read `RULES.md`, then `AGENTS.md`." An update replaces a world's `CLAUDE.md` only where it is still
  the template's own text, byte for byte the old one-paragraph file. A `CLAUDE.md` the builder changed is left alone,
  and the update says what to add to it. So an old world's agent isn't sent only to its old `AGENTS.md`.
- **A world updated from before this:** `npm run update` adds `RULES.md`. Once, when it added it (it wasn't there
  before), it says that this world's `AGENTS.md` holds the kit's rules as they were, and that `RULES.md` now holds them
  and wins wherever the two differ. Its `AGENTS.md` is never edited.
- **`npm run check`** says, as information and never a failure, when `AGENTS.md` doesn't name `RULES.md`, and how to
  add the line.
- **In NSWP:**
  - the kit plugin's skills read "`RULES.md`, then `AGENTS.md`" (the entry skill's "Which file wins", and every skill
    that says to read `AGENTS.md` whole or names its sections);
  - `docs/keeping-up.md`, and the docs and memory rule that say to keep "the template's README and AGENTS.md" current,
    say `RULES.md`;
  - `plugin:check` already holds the file names to the template.

**Tests:** in the template, `update.mjs`'s `OWNED` and the once-only words (a world with and without `RULES.md`, and a
`CLAUDE.md` of the template's and one of the builder's), and `check.mjs`'s information line. In NSWP, `plugin:check`.

**PRs:** the template first (the move, `update.mjs`, `check.mjs`, `CLAUDE.md`), with the plumbing re-recorded if
`scripts/` count as plumbing. Then NSWP (the skills and docs), once the template's `RULES.md` is on its main, so
`plugin:check` finds it.

**Names proposed:**
- `RULES.md`;
- the head words "The kit's rules. Every `npm run update` replaces this file. Where it and `AGENTS.md` differ, this file
  wins.";
- the update's line "This world's AGENTS.md has the kit's rules as they were. They are in RULES.md now, and RULES.md wins
  wherever the two differ.";
- the check's information line "AGENTS.md doesn't name RULES.md: add `Read RULES.md first.` at its top."

**A question for the orchestrator:** should `CLAUDE.md` be replaced only where it is still the template's own text,
as above (recommended)? Or always, as an owned file, or never?

