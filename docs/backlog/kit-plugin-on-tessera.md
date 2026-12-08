# A plugin on Tessera that teaches an agent to build on the kit

- **Asked:** 2026-12-01, by the owner, to the orchestrator: "can we make a
  plugin for sharing on tessera for how to use bitportal kit and build
  worlds, gameplay with agents, and doing things like skinning users, HUD,
  and agents, creating items, skills and sharing them on tessera? creating
  new world doors and announcing them? etc. What would we still need to
  build to bundel that all up for an agent to easily use and begin full
  stack development?" Then, shown the gaps: "ok lets document each gap in
  the back log".
- **Who:** the orchestrator for the first cut and the bundle (the parts
  that are written down today); the NSWP builder for
  `guides-for-items-and-games`, which the item and game skills wait for;
  the owner for anything signed or made public.
- **State (2026-12-08):** live on Tessera: `bitportal-kit@0.116.0` published 2026-12-03 by the official key (NSWP 966,
  below), and each kit release since is cut with it (`kit-plugin-cut-with-each-release`; the folder is at 0.139.0).
  Not tried by an agent with only the plugin (`kit-plugin-fresh-agent-trial`).
  Earlier state: building, the first cut only. Asked whether to start it now,
  "writing only, kept as a private Tessera draft until you say publish",
  the owner, 2026-12-01: "Yes go with your recommended". Saving the draft
  to Tessera is signed with a key, so it waits for the owner to say which
  identity saves it; until then the plugin is a folder in this repository
  (`plugins/bitportal-kit/`). The first cut is written (2026-12-01): seven
  skills for kit 0.110.0, each command and fact read back against the
  template and the kit by the orchestrator. Not tried by an agent with
  only the plugin (`kit-plugin-fresh-agent-trial`). The second cut
  (2026-12-01, plugin 0.2.0): `make-an-item`, `a-game-with-items` and
  `controls-in-every-mode`, written from the builder's three guides; each
  says where the kit stops and what is on main and not released.

## What it is

One Tessera plugin (a signed, versioned bundle of skills for a coding
agent, each a file of instructions) that an agent installs once and can
then build on the kit from nothing: a world, its doors, its items, a game,
and later its agents. It teaches; it carries no kit code. The kit still
comes from the template and `npm`.

## Two cuts

**The first cut is writing only.** Everything it teaches is in the kit, the
template and the `nswp` tool today:

- Start a world and write a scene: the template's `AGENTS.md` (its rules,
  `home.json`, a scene) and its two scenes, `home.ts` and `game.ts`.
- Doors, and announcing a world: `nswp check`, `validate`, `sign-world`,
  `sign-list`, `worlds`, `publish`.
- Make an item: `nswp make-item`, `sign-item`; grips, carry, rounds,
  sounds and an item's script.
- A game with items, and controls in every way of playing: `play`,
  `controls`, meanings.
- Checking in a headset, a local server, keeping up with the kit: the
  docs that exist (`headset-checklist.md`, `local-server.md`,
  `keeping-up.md`).

Its item, game and controls skills were written from
`guides-for-items-and-games` once those were merged (the second cut).

**The second cut waits for things that are not built.** Each is its own
entry:

| The plugin would teach | Waits for |
|---|---|
| Gameplay with agents | `agents-for-world-builders` |
| An agent's skills, shared on Tessera | `agent-skills-published`, `agent-skills-one-system` |
| A look for agents | `a-look-for-agents` |
| A look for visitors | `avatars-own-models`, `hats` |
| A world's own HUD | `a-worlds-hud` |
| Sharing items | answered (`items-shared-on-tessera`): items stay signed notes, taught by the item skill |
| A world with its own server | `worlds-with-their-own-server` |
| Many levels in one world | `levels-in-one-world` |

And two things of the plugin's own: `kit-plugin-cut-with-each-release` and
`kit-plugin-fresh-agent-trial`.

## Done looks like

- An agent with only the plugin and an empty folder ends with a world that
  passes `nswp check`, with a door, an item and a small game, and says
  plainly which steps are the human's.
- The plugin names the kit version it was written for.
- It is kept as a private draft on Tessera (`tessera draft`) until the
  owner says to publish it.

## It must not

- Sign or publish anything. Signing a world, a list or an item, publishing
  to relays, deploying a site and publishing the plugin itself use the
  owner's or the builder's own keys. Each skill stops there and hands the
  step to the human, with the exact command.
- Ask for, read or print a key file, or tell an agent to make a key for
  somebody else's world.
- Teach anything the template's rules forbid; where they differ, the
  template's `AGENTS.md` wins and the plugin is wrong.
- Carry a copy of the kit, or instructions fetched at run time from an
  address. A skill's words are fixed by the release's hash.

## 2026-12-02: the owner's answer

Asked with the orchestrator's recommendation and its reasons beside it, the
owner, 2026-12-02: "I agree to all. Yes".

**Left in this repository for now.** Nothing goes to Tessera, not even a
private draft, until `kit-plugin-fresh-agent-trial` has had an agent
build a world from the plugin alone. The identity it is saved under is
chosen then.

## 2026-12-03: who publishes it

The owner: "The npub123he... Key please. Use that for anything owned by bitportal". So the kit plugin's Tessera listing is
published by the official key (546f…, npub123he77…), through `sign-as` once it can run `tessera release` with a checked
key. Tessera's configured identity on this machine is the Archive notifier's (npub16svf…), and is never used for
BitBlocks things. The same word covers BitPortal's starter list, which npub1f0uz… signs today: it moves to the official
key in a later BitPortal step.

Built: `node scripts/sign-as.mjs <npub> tessera-release <plugin-folder> --version <v> [--changelog <text>]`. It checks
the key as for signing, refuses any other flag and a version that isn't the folder's plugin.json's, and runs the
`tessera` on PATH with the key in `TESSERA_SEC` alone. Tessera reads that before its identity file, which is never read
or written. `release:all --go` prints it with the official npub.

## 2026-12-03: published

`bitportal-kit@0.116.0`, cut for kit 0.116.0, was published to Tessera by the official key (546f…) through
`sign-as … tessera-release`, at the owner's word ("Yes do that and do it yourself next time without asking"; the key,
"The npub123he... Key please"). It went to nos.lol and relay.primal.net; relay.damus.io answered 503. Tessera's sha256
is 9512723…1fa4 (its own pack of the release's archive 393ff0a4…, file for file). The listing:
https://tessera.bitblocks.network/p/naddr1qqxky6t5wphhyarpdskkk6t5qgs9gmul0ydt5zvywac9rkfkqkmxap7wphyglvq987lgga0wcxd2qrqrqsqqpq6qukgqhk
Each kit release from now on publishes its cut the same way, at the orchestrator's hand.
