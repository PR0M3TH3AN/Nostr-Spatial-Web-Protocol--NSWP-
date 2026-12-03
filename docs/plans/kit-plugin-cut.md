# The kit's plugin, cut again at each release: a plan

- **Asked:** docs/backlog/kit-plugin-cut-with-each-release.md (the owner, 2026-12-01). The orchestrator's brief,
  2026-12-03: the gate fails when a skill names something the kit no longer has; `release:prepare` builds the
  plugin's archive, says what changed and stamps the kit it was cut for; publishing it to Tessera stays a later step,
  at the owner's word, after the sites are live. Never in a script.
- **Who:** the NSWP builder.
- **State:** a plan, 2026-12-03.

## Where it stands

- `plugins/bitportal-kit/`: `plugin.json` (version 0.2.0, "Written for kit 0.110.0" in its description), a README, and
  ten skills of 94 to 153 lines each, 1,345 lines in all.
- Nothing checks them. The kit is at 0.115 and the plugin was written for 0.110, so some of what it names has
  likely moved.
- A Tessera release (kind 33601) is a `tar.gz` of the plugin's folder, with `plugin.json` at its root, `skills/`,
  and its sha256 as `x`. Its versions can't be replaced: the same version must always be the same bytes.

## 1. What the check reads in a skill

Every span in backticks, and every fenced code block, in each `SKILL.md` and the plugin's README. Each span is sorted
by its shape. A shape not listed here is not checked: plain words in backticks (`use`, `things`, `d`) are prose, not
claims about the kit.

| Shape | Examples in the skills today | Must be |
|---|---|---|
| `nswp <word>` | `nswp make-item`, `nswp sign-item --host` | a command of the kit's `nswp` tool (`packages/cli/src/index.ts`, its `case`s) |
| `npm run <script>` | `npm run check`, `npm run sign`, `npm run announce -- --yes` | a script in the template's `package.json` (the world a skill builds), or in NSWP's where the skill says so |
| `ctx.<name>` | `ctx.controls`, `ctx.grabbable(mesh, options)`, `ctx.usePortals()` | a member of the template's scene context (its `src/plumbing/types.ts`) |
| `NSWP.<name>`, `Nswp.<name>`, `Nswp…` classes | `NSWP.KIT`, `Nswp.place` | an export of the engine script (`packages/sdk/src/engine.ts`), or a function or `class_name` of the Godot add-on |
| a name that is called, or written as the kit's | `worldSaves()`, `startWorld()`, `createDoorHall`, `addLookEditor` | an export of `@nswp/core` or of an `nswp-sdk` entry (the `exports` of `packages/sdk/package.json`) |
| an import path | `nswp-sdk/three`, `@nswp/core` | one of those entries |
| a path into the kit or the template | `src/plumbing/`, `vendor/nswp/`, `docs/making-an-item.md`, `engines/nswp-engine.js` | a file or folder in the template (at its `origin/main`) or in NSWP, whichever the skill is about |
| a fenced `json` block that is a `world.json`, a `home.json` or an item's words | the start-a-world and make-an-item examples | valid by the core's own validators, so every field ("tag") in it is one the kit still reads |

**What counts as the kit's names** is read from the kit itself each run, never written down twice:
- the exports, through the TypeScript compiler the repository already has (its symbols for each entry);
- the CLI's commands from its source;
- the template's scripts, scene context and files from the template checkout at `origin/main`, as
  `template:parity` reads it;
- the Godot add-on's functions and classes from its `.gd` files.

## 2. False positives, and what is done about each

- **A name the skill says is gone or not yet released** ("`controls.offer` is on main and not released"). These are
  written down, each with its reason and date, in `plugins/bitportal-kit/names-not-kit.json`, as `template:parity`
  keeps its differences. The check also says when an entry is no longer needed: the name came back, or the skill
  dropped it.
- **The builder's own names in an example** (`src/scenes/my-game.ts`, `myDoor`): a path under `src/scenes/` is checked
  only for its folder. A name that is neither called nor dotted onto a kit object isn't checked (the shapes above).
- **Placeholders** (`<name>`, `naddr1...`, `[x, y, z]`): a span with `<`, `...` or brackets is skipped.
- **A different repository's names:** a skill's own front matter may say what it is about (`kit: template` or
  `kit: nswp`), so `npm run` and paths are checked against the right one. Left out, both are tried, and either
  passes.
- **Shell and browser words** (`location.href`, `window.open()`, `Access-Control-Allow-Origin: *`): `window.`,
  `location.` and headers are skipped by shape.

## 3. Where it runs

- `npm run plugin:check` (`scripts/plugin-check.mjs`), a step of the gate after `template:parity`. Each name it can't
  find is said with its skill and line: `make-an-item/SKILL.md:47: nswp sign-items: no such command of nswp`. It
  exits 1 for any.
- A unit test of its parsing (`packages/core/test/plugin-check.test.ts`) against small made-up skills, the way
  `release-prepare.test.ts` stands in for git: each shape found, each false positive skipped.
- **The first run** will find what moved since 0.110. Those are fixed in the skills in the same PR, or written down
  as exceptions with why. That PR is the first to say how far the plugin had drifted.

## 4. The archive, at each release

- `npm run plugin:pack` (`scripts/plugin-pack.mjs`) writes `release/plugin/bitportal-kit-<version>.tar.gz`, not
  committed, and beside it its `.sha256`.
- **The same bytes every time from the same files:** entries in sorted order, every time and owner zeroed, modes
  0644 and 0755, gzip with no name and no time. Anyone can build it again and get the same `x`. A test packs twice
  and compares.
- **In it:** `plugin.json`, `README.md`, `skills/**/SKILL.md`. Not `names-not-kit.json`: that is the check's, not
  the agent's.
- **`release:prepare`** does three things:
  1. In its step 1, the version PR, it stamps `plugin.json`: `version` becomes the kit's version (the plugin is cut
     for exactly one kit), and its description says "Cut for kit <version>". The same line goes into
     `skills/bitportal-kit/SKILL.md`, which tells an agent to compare it with the world's own `vendor/nswp/`.
  2. In that same step it writes, under the release's CHANGELOG heading, what changed in the plugin since the last
     cut: `git diff --stat` of `plugins/bitportal-kit/` from the previous release's merge, each skill named.
  3. In its step 2, NSWP's main folder built, it packs the archive and says where it is and its sha256.

  It stops on a failing `plugin:check` as on any step: the gate already runs it.
- **Never in a script:** saving or publishing to Tessera. `release:all --go` prints, after a finished deploy, the one
  command the owner runs to publish that exact archive, with its sha256 to compare, and runs nothing. The archive's
  version can't be replaced, so it is published only once the sites are live on that kit.

## PRs, in order

1. `plugin:check` and its test, in the gate, with the skills brought up to the kit, or their exceptions written down.
2. `plugin:pack`, deterministic, with its test.
3. `release:prepare` stamping, the "what changed" line and packing; `release:all` printing the publish command.
   `release-prepare.test.ts` extended with the stand-ins.
4. Docs:
   - `docs/fleet.md` (the release steps);
   - the plugin's README ("Not yet done" goes);
   - `keep-up-with-the-kit` (an agent compares "Cut for kit" with the world's kit);
   - this backlog entry's state.

## Names proposed

- `npm run plugin:check`, `scripts/plugin-check.mjs`; `npm run plugin:pack`, `scripts/plugin-pack.mjs`.
- `plugins/bitportal-kit/names-not-kit.json`.
- `release/plugin/` for the archive.
- A skill's front matter `kit: template | nswp`.
- The words "Cut for kit <version>".
- `plugin.json`'s `version` is the kit's version from the next release on: 0.2.0 becomes the kit's number.

## Questions, for the orchestrator

1. **The plugin's version.** The kit's number, so plugin 0.116.0 is cut for kit 0.116.0 (recommended: one look says
   which kit). Or its own number, with the kit only in the description? With the kit's number, a release that
   changed no skill still makes a new version, but nothing is published unless the owner says, so an unchanged one
   can simply not be published.
2. **A field of our own in `plugin.json`** (`"kit": "0.116.0"`), if the agent plugins schema allows it. Or only the
   version and the description (recommended, as it stays valid by any reader)?

## PR 1, as built (2026-12-03): `plugin:check`

- `scripts/plugin-check.mjs`, `npm run plugin:check`, a step of the gate after `template:parity`. It skips, as
  `template:parity` does, where no template sits beside NSWP's main folder.
- **The kit's names are read as text, not through a compiler:** the repository's TypeScript is 7, which has no
  JavaScript interface to read sources with. It reads:
  - each module's `export …` and `export … from` lines, following `export * from`;
  - an interface's members, one level deep, with comments and strings blanked first.
- **On the first run, 317 names were held to the kit and all were found:** the skills, as the orchestrator keeps
  them, were up to the kit. `names-not-kit.json` starts empty.
- **Narrowed from the plan, after the first run's false positives:**
  - a bare call is read only where it is written as the kit's own (`create…()`, `add…()`, `start…()`, `world…()`,
    `make…()`, `build…()`): `moving()` and `teleport()` were methods named in prose;
  - a path is read only under a root of the template's (`src/`, `scripts/`, `vendor/`, `doors/`, `pictures/`,
    `sounds/`, `.github/`), of NSWP's (`docs/`, `packages/`, `engines/`, `sites/`, `plugins/`, `protocol/`,
    `trials/`), the plugin's own `skills/`, or a root file. `addons/nswp/` (in the builder's Godot project) and
    `sdk/index.js` (inside `vendor/nswp/`) are the builder's own;
  - a constant may be a setting the kit's or the template's scripts read (`NSWP_TEMPLATE`).
- `packages/core/test/plugin-check.test.ts`: each shape found and said, prose left alone, a skill's blocks, and the
  exports and members read from sources.

## PR 2, as built (2026-12-03): `plugin:pack`

- `scripts/plugin-pack.mjs`, `npm run plugin:pack`: `release/plugin/bitportal-kit-<version>.tar.gz` and its
  `.sha256` (`release/` is ignored by git). The version is read from `plugin.json`, which PR 3 stamps at each
  release.
- **The same bytes from the same files, on any machine:**
  - a plain ustar written by the script itself, in sorted order, folders before their files;
  - every time and owner 0 and no owner names; modes 0644 and 0755;
  - padded to tar's usual 10,240-byte record;
  - gzip at level 9, with no file name, no time, and its maker byte set to "unknown" (255), which would otherwise
    name the system that made it.
  
  A path longer than 100 bytes is split into ustar's prefix.
- **In it:** `plugin.json`, `README.md` and every skill's files. Not `names-not-kit.json`.
- **Today's plugin (0.2.0):** 12 files, 29,070 bytes. GNU tar lists and extracts it, and the files extracted are
  the plugin's.
- `packages/core/test/plugin-pack.test.ts`, 3 tests:
  - the same bytes again and from another folder, whatever the files' times, and a changed word changes them;
  - gzip's header names no file, time or system;
  - read back whole by `tar`: `plugin.json` at the root, sorted, owner 0/0, the gate's list left out, a long path
    whole, whole records;
  - not a plugin, or a version that isn't a number, refused.

## PR 3, as built (2026-12-03): the release's steps

- **`release:prepare`, step 1** (the version), after `cutVersion`:
  - `notePlugin` writes first under the new heading what changed in `plugins/bitportal-kit/` since the commit that
    made the last kit (`git log -S 'KIT_VERSION = "<last>"'`, then `git diff --name-only` from it), by skill. Or it
    says nothing changed, "so there is nothing new to publish";
  - `stampPlugin` sets `plugin.json`'s `version` to the kit's number, and "Cut for kit <number>." in its description,
    in the README ("version <n>, cut for kit <n>") and in `skills/bitportal-kit/SKILL.md` ("cut for kit
    **<n>**"). It stops where that skill has no such line, rather than guess.
  
  The full gate then runs, `plugin:check` with it.
- **Step 2:** in NSWP's main folder, built at the merge, `npm run plugin:pack`, and it says the archive and its sha256.
  "Not published."
- **`release:all --go`**, after every site came up on the kit: it says where the archive is and its sha256, and prints
  the owner's command. It runs nothing.
- **Found: Tessera repacks.** `tessera release <dir>` doesn't take a ready archive: it packs the folder again itself
  with the system's `tar`, leaving out `.tesseraignore`'s patterns. So the published release's `x` is Tessera's own
  archive's, not `plugin:pack`'s. The printed command therefore unpacks our archive into a fresh folder and releases
  that folder, so what is published is the reviewed archive's files, file for file:

  ```sh
  rm -rf /tmp/bitportal-kit-<v> && mkdir /tmp/bitportal-kit-<v> && tar -xzf release/plugin/bitportal-kit-<v>.tar.gz -C /tmp/bitportal-kit-<v> && node scripts/sign-as.mjs npub123he77g6hgycgams28vnvpdkd6ruurwg37cq20a7s367asv65qxqlm2xat tessera-release /tmp/bitportal-kit-<v> --version <v>
  ```

  Published by the official key (docs/backlog/kit-plugin-on-tessera.md, 2026-12-03): `sign-as … tessera-release` runs
  `tessera release` with that checked key in Tessera's own `TESSERA_SEC`, so Tessera's configured identity on this
  machine is never used.

  `plugins/bitportal-kit/.tesseraignore` leaves `names-not-kit.json` out of anything Tessera packs from the folder
  itself. For the same bytes end to end, Tessera would need to take a ready archive (`tessera release --archive
  <file>`, say): a question for Tessera's own session, not built here.
- **Tests** (`packages/core/test/release-prepare.test.ts`, 13):
  - with the stand-ins, the plugin's line said, its stamp, `git diff` before the gate, `plugin:pack` after the
    merge's build, and never `tessera`; nothing changed is said;
  - `stampPlugin` and `notePlugin` on files: the stamps, a second kit, a skill with no line stopped, the line first
    under the heading.

