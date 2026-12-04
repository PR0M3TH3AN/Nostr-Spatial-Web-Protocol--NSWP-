---
name: keep-up-with-the-kit
description: Use when a world's copy of the kit may be old. Covers reading which kit a world has, seeing whether a newer one is out, and bringing it in with the template's update command. Also says what the template's vendor script is and why a world never runs it.
---

# Keep up with the kit

A world carries its own copy of the kit: the console and its controls, how a visitor moves, the sounds, the crossing's room. Nothing loads it from anywhere else while the world runs. So a world's copy grows old.

An old world is behind. It is not broken. What it misses is whatever was added since. Signing in, a visitor's look and the Airlock are never in a world, so those are always current.

Where this skill and the world's `RULES.md` or `AGENTS.md` differ, those files win, `RULES.md` first.

## Which kit a world has

In the world's folder:

```sh
grep -m1 -o 'KIT_VERSION = "[0-9.]*"' vendor/nswp/nswp-core.js
```

`npm run check` says it too, on the line that reads `vendor/nswp/ matches its integrity record (kit ...`.

The build writes the same number into the site's manifest as `"kit"`. For a site that is online, this reads the manifest and says which kit the site says it has, beside the tool's own. It only reads:

```sh
npm run check:live -- https://your-world.example/
```

## Is a newer one out?

```sh
npm run update -- --check
```

It says whether a newer kit is out, and changes none of the world's files. It fetches the newest template with git, so it needs the network, git, and the folder to be a git repository. It prints either `Up to date:` or `A newer kit is out.` with both versions. It always exits 0. To tell the two apart by exit code, run `node scripts/update.mjs --check --exit-code`: 10 where there is something to take in, 0 where not.

## Bringing it in

Before you run it:

- Tell the owner what it will replace (below). If `npm run check` says `src/plumbing/ differs from the template`, this world changed its plumbing, and the update replaces those changes. Ask the owner first.
- It stops if the paths it replaces have changes that are not committed, unless they are exactly its own last output, still staged: then it goes on over them (it remembers the template commit it took, in the repository's git settings). If it stops, tell the owner what it listed. Committing them, or putting them back with `git checkout HEAD -- <path>`, is their call.
- A world whose own copy of `scripts/update.mjs` is older than the template's update of 2026-12-04 still stops on its own uncommitted output. Tell the owner to commit the last update first.

```sh
npm run update
```

What it replaces, from the template's own repository:

- `vendor/`
- `src/plumbing/`
- `scripts/`
- `.github/workflows/update-kit.yml`

In `package.json` it brings only the versions of the tools the template needs up to the template's, and adds commands the template has that this world lacks. It never changes a command the world already has.

What it never touches: `world.json`, `home.json`, `src/main.ts`, `src/scenes/`, `pictures/`, `sounds/`, the README.

It replaces `RULES.md`, the kit's rules, with the newest, so they never fall behind the kit in `vendor/`. It never touches `AGENTS.md`, the owner's. A world from before `RULES.md` gets it added, and the update says once that `RULES.md` now wins over the rules its `AGENTS.md` still holds. Its `CLAUDE.md` is replaced only while it is still the template's own; where the owner changed it, the update says to add `Read RULES.md first.`

It changes files in the folder and stages them. It commits nothing, builds nothing, uploads nothing and announces nothing.

Where `RULES.md` has new or changed rules, its notes name them by their headings: read those parts of `RULES.md` before anything else, as they win over this skill and `AGENTS.md`.

Its last lines say one order, ending with the commit. Follow it:

```sh
npm install
```

(only where it says the tools changed)

```sh
npm run check
```

```sh
npm run look
```

Fix every line marked `✘`. Look at the world: see `check-in-every-mode`.

Then the commit, with the command its last line gives (for example `git commit -m "Kit 0.128.0"`, with `git add package-lock.json &&` before it where `npm install` changed that). Committing in the owner's folder is the owner's call where they haven't asked for the world to be made ready: say the command and what it commits.

**HUMAN: put the new build online.** Uploading `dist/` is the owner's step, as always. Say so, and stop there.

Taking the kit from somewhere other than the template's own repository is the owner's decision. The update script reads `NSWP_TEMPLATE` for that. Do not set it yourself.

## Letting it come by itself

The template has a job, `.github/workflows/update-kit.yml`. Once a week it runs the update, `npm install` and `npm run check`, and opens a pull request when there is something newer and both passed, with what changed written in it. The owner looks at the world, and merges it, or does not. Nothing is merged, built, uploaded or announced for them.

For the job to open pull requests, the repository must allow it: "Allow GitHub Actions to create and approve pull requests", in the repository's Actions settings. **That setting is the owner's to change.**

A world made from the template before it had the update command: the kit's docs say to copy `scripts/update.mjs` in from the template once, and run it.

## The vendor script is not for a world

`package.json` has two more commands:

- `npm run vendor` is for maintainers of the template. It rebuilds `vendor/nswp/` from a checkout of the NSWP repository beside the folder, and records what was taken in `vendor/integrity.json`. People using the template never need to run it. **Do not run it in a world.**
- `npm run vendor:check` verifies that `vendor/nswp/` still matches `vendor/integrity.json`. It only reads. `npm run check` already runs it.

Never edit `vendor/` by hand. `npm run check` fails if it changes. A fix to the kit belongs in the NSWP repository, not in a world's copy.

## A world that was not made from the template

- **The kit installed from the NSWP repository:** build the kit from a newer checkout and copy it in as the first time. `KIT_VERSION`, from `@nswp/core`, is what goes in the manifest as `"kit"`.
- **Another engine:** copy the newer `engines/nswp-engine.js` over the old one. For Godot, copy the whole `addons/nswp/` folder, and its `web/` beside the export again (it carries the kit's script, sounds and, from slice 2 of the Godot Docent, the Docent's files). Put `NSWP.KIT` in the manifest as `"kit"`.

See `add-the-kit-to-an-existing-site`.

## Why a copy, and not one script every world loads

If the owner asks why this is a step at all:

- Whoever controls a shared script controls every world. One change, by its owner or by whoever broke into its host, would run in all of them at once.
- A world's owner would have no say in what runs on their own site. A copy is something they can read, test and keep.
- One outage would take every world's controls with it.
- A world must never need anyone else's server to be a world.

So never replace the vendored kit with a script loaded from an address. It also breaks the rule against code from other sites.
