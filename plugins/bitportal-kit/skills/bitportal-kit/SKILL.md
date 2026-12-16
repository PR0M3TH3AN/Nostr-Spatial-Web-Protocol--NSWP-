---
name: bitportal-kit
description: Start here when asked to build, change, check, announce or update a 3D world on the BitPortal / NSWP kit, to make an item or a game for one, or to port an existing game into BitPortal. It says what a world is, which skill covers which job, which steps belong to the human, and what this plugin leaves out.
---

# The BitPortal kit: start here

**Games** follow the game interface standard in NSWP `docs/world-owned-interface.md`. Direct and door visits share one UI and sign-in service. The desk summons and two-finger hold open game pause first. Only the Arch opens visitor UI. Restore the game on dismissal. Generic console examples below describe the default renderer. Report adapter gaps explicitly.

## What you are working with

- A **world** is a website: a 3D place in a page, on an https address its owner controls. It works in an ordinary browser and in a VR headset.
- A **door** is a link from one world to another. Nobody runs the network. A world says who it is with signed Nostr notes, and any client can show a door to it. BitPortal is one such client.
- Three things make a 3D site a world:
  1. It says whose it is, in a file at `/.well-known/nswp.json` on its own site, naming the key allowed to announce it.
  2. It is announced: a signed note, kind 37300, published to Nostr relays.
  3. It welcomes travellers: it reads how a visitor arrived, sends them on through their own Airlock, and offers the way home.
- The **Airlock** is the page that shows a visitor where a door really leads and waits for them to agree.
- **NSWP** is the Nostr Spatial Web Protocol. The **kit** is its library, SDK and `nswp` command-line tool. A world carries its own copy of the kit in `vendor/nswp/`.
- The **world template** (`nswp-world-template`) is a world with the protocol's plumbing already done. You change a scene.

This plugin teaches. It carries no kit code. The kit comes with the template.

## Which file wins

A world made from the template has two files of instructions at its root. `RULES.md` is the kit's: its rules, how its folder is laid out, how to write a scene, `world.json`'s reference. Every `npm run update` replaces it with the kit's newest. `AGENTS.md` is the owner's: what is this world's own, which no update touches. Read `RULES.md` whole, then `AGENTS.md`, before you change anything. Where the two differ, `RULES.md` wins. Where a skill in this plugin and either of them differ, they win and the plugin is wrong.

A world made or last updated before the template had `RULES.md` holds the kit's rules, as they were then, in its `AGENTS.md`. `npm run update` brings `RULES.md` in and leaves its `AGENTS.md` as it is: from then on `RULES.md` wins.

## The kit version

This plugin was cut for kit **0.161.0**. Before you start, read the world's own kit version and compare. In the world's folder:

```sh
grep -m1 -o 'KIT_VERSION = "[0-9.]*"' vendor/nswp/nswp-core.js
```

`npm run check` says the same number, on the line that reads `vendor/nswp/ matches its integrity record (kit ...`.

Do not read the version from these. None is the kit version:

- `"version"` in `vendor/integrity.json`
- `"version"` in `package.json`
- `node vendor/nswp/nswp-cli.js version`

If the world's kit is older than this plugin's, something a skill names may be missing: see `keep-up-with-the-kit`. If it is newer, the world's `RULES.md` is ahead of this plugin: follow it.

`a-game-with-items` and `controls-in-every-mode` say which kit each thing arrived in, and give a command to check the world's own copy.

## The skills

Asked to port a game that already exists, or to add BitPortal support to one? Start with `port-a-game`: it gives the order, names the other skills as it needs them, and sets the bar the port must pass.

| Job | Skill |
|---|---|
| Port an existing game into BitPortal, from start to the bar it must pass | `port-a-game` |
| From nothing to a world running on this machine | `start-a-world` |
| Change the scene or the home, and keep the rules | `write-a-scene` |
| Add doors, sign, publish, get listed | `doors-and-announcing` |
| Check it at a desk, on a phone and in a headset | `check-in-every-mode` |
| Bring a newer kit into a world | `keep-up-with-the-kit` |
| Make a site that already exists a world | `add-the-kit-to-an-existing-site` |
| Make an item a visitor carries, ready for the human to sign | `make-an-item` |
| A game in a world where visitors hold items | `a-game-with-items` |
| Input for play that works in a headset, at a desk and on a phone | `controls-in-every-mode` |

## Making ready, and the human's steps

**Making ready is yours when the owner asked for it.** Making a key and signing a world or an item send nothing, so you run them when the owner asked for the world or the item to be made ready, and ask first otherwise:

| Step | In a world from the template | With the `nswp` tool directly |
|---|---|---|
| Make a key | `npm run keygen` | `node vendor/nswp/nswp-cli.js keygen <key-file>` |
| Sign a world | `npm run sign` | `node vendor/nswp/nswp-cli.js sign-world <input.json> --key-file <f> --out <file>` |
| Sign an item | `npm run sign-item -- <input.json>` | `node vendor/nswp/nswp-cli.js sign-item <input.json> --key-file <f> --out <file>` |

The key is named after `d` (`~/.config/nswp/<d>.key`) unless `NSWP_KEY_FILE` names another path, which is then set for every command that signs.

**The human's steps are never yours.** When you reach one, stop, say plainly what will be sent and where, and give the owner the exact command to run themselves:

| Step | In a world from the template | With the `nswp` tool directly |
|---|---|---|
| Sign a list of worlds | | `node vendor/nswp/nswp-cli.js sign-list <input.json> --key-file <f> --out <file>` |
| Publish to relays | `npm run announce -- --yes` | `node vendor/nswp/nswp-cli.js publish <event.json>` |
| Put the site online | Upload `dist/` to their host. No command is given: how to upload is each host's own | The same |
| Accept terms | A host's, a relay's or any service's terms are the owner's to accept | The same |

Rules that go with these:

- Never read, print or move a key file, and make one only with `keygen`, at the path the owner named, outside the world's folder.
- Never ask for a secret key in chat. If the owner pastes something that starts with `nsec`, stop and tell them it is their secret key and must not be put in any file.
- Publishing is public and cannot be taken back. A published note can be replaced by a newer one, never removed.
- Never change `url` or `d` in `world.json` once the world is signed, unless the owner asks for exactly that.
- `npm run announce` without `--yes` sends nothing. It only shows what would be sent. You may run it.

## Not covered yet

This plugin has no skill for these. Do not work them out from it:

- Agents: gameplay with agents, an agent's skills, a look for agents.
- A world's own HUD.
- Looks for visitors.
- A world with its own server.
- Many levels in one world.

They wait for things that are not built. If the owner asks for one, say this plugin does not cover it, and follow the world's `RULES.md` for whatever it does say.

Items, games and controls have skills now, and each of those says plainly where the kit stops. Much of a game with items is not reachable from a world's code yet: read `a-game-with-items` before you promise one.
