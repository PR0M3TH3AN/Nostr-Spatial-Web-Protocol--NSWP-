# An agents playground world: each demo as an area to walk around in

- **Asked:** 2026-11-30, in the agents session. The owner: "ok so what is
  needed to port this all over to bitportal and start to get it
  integrated? Like can we create a new BitPortal world and have each of
  our demo tests as different areas like a playground the user can walk
  around in and see how the tests play and work out?" And, to the plan
  that came back: "yes lets build the local playground world".
- **Who:** the agents session (`nswp-agents`), for the local world. The
  kit, BitPortal and BitLogin for the public one, not briefed.
- **State (2026-12-08):** live at playground.bitblocks.network since 2026-12-03 (nswp-agents PRs 4 and 5; signed with
  the official key), and in the starter set with a door in the hub (BitPortal 333). Step 3, into the kit, is not
  started.
  Earlier state: the local world is **built** (D143, 2026-11-30; the agents
  session's `agents/playground` at 1e66786): four areas off a plaza, on
  this machine only (127.0.0.1:4370), outside every repository, nothing
  published, the kit untouched. The public one is not started.

## The local world (step 1)

One world built on the kit's template, with a hub and areas: the café
(the Docent bartender: greeting, orders, faces, beeps), the shooting
range and rack, a stand over the arena with a skill test to pick and
switch on or off, the room of lamps, boxes and seats to order around, and
hide and seek. A sign at each says what the test checks and its measured
numbers. A typed line goes to the nearest agent that can hear. Only
nearby areas run.

## Really in BitPortal, where others can visit (step 2)

- **The owner's word** for deploying the world and publishing it.
- **The kit:** a way to show an agent other visitors see too
  (`agents-1-several-in-one-world`, `agents-2-a-world-places-them`), and
  names given for the declared-world format once more than one world
  uses it (rule 11).
- **BitPortal:** menu rows to mute, dismiss or pause an agent.
- **BitLogin:** keys a world can't read, for the paid tiers only
  (`agents-6-keys-in-bitlogin`, wanted soon as of 2026-11-30).
- **The agents session:** several agents in one world at once; memory
  private to each visitor for the paid tiers.

An NPC-only playground needs no keys and costs nothing to run, so a
public one could open before the vault exists, with the paid tiers the
owner's alone until it does.

## 2026-12-02: what it takes to be a real level with a door (the owner)

- **The owner, in the agents session:** "what do we need to do to fully
  integrate what we have so far into the bitportal system and kit? And make
  the playground a real level in the bitportal hub with a door? Then as we
  keep adding more skills, director functions and other game demos we can
  update the live system."
- The agents session answered its side (its `docs/READINESS.md`) and put
  four questions to the orchestrator. Answered the same day, from the
  repositories as they stand (kit 0.109.1):
  1. **A door in the hub** takes three things. The world vouches for itself
     (a signed world note and the file on its site; `nswp sign-world`). It
     is put in the starter set (bitportal `src/starter/listings.json`,
     `npm run starter-set`, the curator key), since this copy shows only
     what its operator's list or the starter set has (`allowListOnly`). And
     the shell is told it may frame it (bitportal
     `src/shared/shell-worlds.json`, a BitPortal change and deploy).
     Announcing to relays alone gives no door here.
  2. **WebAssembly** is allowed for one world by that world's own page
     rules, as the Foundry's are for Godot (`'wasm-unsafe-eval'`); the
     kit's default for every world stays without it. The orchestrator's
     view for the playground: bake the known lines to sound files at build.
  3. **The world's code lives in nswp-agents,** as a real folder in the
     repository in the world template's shape, with the kit vendored from a
     release, buildable from a clean clone; not in the kit's `sites/`.
  4. **Hosting:** `<name>.bitblocks.network`, its own Vercel project,
     deployed from the repository that owns it, as the Starter Home is.
     Every name under the domain resolves to Vercel now (a wildcard record,
     seen 2026-12-02), so the address needs only a project and the name
     attached.
- **The owner's alone, each on his word:** the host and the name, the
  world's key, signing, uploading, announcing, the starter set, each
  deploy.
- **What a first public version would be:** each visitor's page runs its
  own agents, so visitors see each other's Docents and not each other's
  agents or fights; the paid voice and minds off.
- **State:** asked and answered; nothing started. Starting is his to say in
  the agents session.


## 2026-12-03: one system, not an island (the owner)

- **The owner, in the orchestrator's session:** "how far away are we from fully ingratiating what the NSWP Agent has
  been working on? The test worlds and agents that can function across worlds? Id like to get it intigrated so when we
  continue development its not off on its own island that needs to be re-intigrated."
- **Where it stood that day** (read from the repositories, not run):
  - `nswp-agents` (private) has 1 commit on `main`. Its work is on branches: pull request 1 (`agents/m0-contracts`, the
    contracts) has been open since 2026-11-23, and `agents/playground` is 246 commits ahead of `main` (last D197,
    2026-12-01).
  - The playground world itself is in `~/agent-trials/playground-world`, outside every repository, built against
    `nswp-agents/src` by a path on that machine, on kit **0.89.0** (the sites were on 0.118.0), 144 MB.
  - Nothing of it is in the kit, the template or BitPortal. A world builder can't place an agent today
    (`agents-for-world-builders`).
- **The orchestrator's plan, three steps:**
  1. **Land it at home** (the agents session; needs no host, key or deploy): merge PR 1 and `agents/playground` into
     `nswp-agents` main; move the playground world into that repository in the template's shape, with the kit vendored
     from the current release, buildable from a clean clone; take out what is this machine's only.
  2. **A door in the hub:** its own address and Vercel project, the world's own page rules (WebAssembly for its voice,
     on that world alone), signed and announced by the official key. Since kit 0.115.0 the portal shows every announced
     world that vouches for itself, so the starter set is only for signed-out visitors.
  3. **Into the kit, so it can't drift:** the agent module, the adapter and the declared-world format move into the
     kit and the template (`agents-for-world-builders`, then `agents-1` and `agents-2` for agents others see), released
     with the kit like everything else. The playground then becomes a world built on the kit, not beside it.
- **State:** asked; the plan put to the owner.

## 2026-12-03: step 1 done, step 2 started (the owner)

- **Step 1 done:** nswp-agents PR 1 (the contracts) and PR 2 (the playground, 248 commits, D198) are merged to its
  main. The world is `worlds/playground` in that repository, on kit 0.118.0, built from a clean clone by
  `npm run world:build`. Its voice runs under the world's own page rules (`'wasm-unsafe-eval'` for that world only).
  What step 3 would move into the kit, and the licences, are in its `docs/INTO-THE-KIT.md`.
- **Step 2, the door:** the owner picked the address, "playground.bitblocks", meaning
  `https://playground.bitblocks.network/`. Its Vercel project `bitblocks-playground` was made in his team, with the
  name attached and verified. Next: the agents session prepares the build and a deploy command. The orchestrator
  signs the world with the official key, deploys and announces it. BitPortal adds the origin to
  `src/shared/shell-worlds.json` so its shell may frame it.

## 2026-12-03: live at playground.bitblocks.network

- nswp-agents PR 4 merged: the kit's own Docent (the world's older copy gone), WebAssembly by the template's
  `"webassembly": true`, a deploy command, and 34 of its checks run under the world's own page rules (33 saw what they
  look for; wave-popper's premise is out of date).
- The orchestrator signed the announcement with the official key
  (`37300:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:agent-playground`), built it in a clean
  clone with no `.env`, and deployed it. All 87 live files match the build by hash. The live page rules are
  `script-src 'self' 'wasm-unsafe-eval'`. A read-only headless look drew the plaza and agents, fetched the voice
  engine, and had nothing refused by the page rules. The signed event is in nswp-agents (its PR 5). Announced on 4 of
  4 relays.
- **The orchestrator's slip:** the deploy went out when the deploy script was run with `--help` to look at it, a step
  before intended. It was the checked build. The script is to refuse unknown arguments and need `--go`.
- **Not yet:** BitPortal's shell framing it (briefed); anyone seeing it on a real phone or headset, or hearing its
  voice live; two visitors there at once.
- **Step 3** (into the kit) is not started. What it would move is in nswp-agents `docs/INTO-THE-KIT.md`. The
  dialogue goes first and alone: [dialogue-into-the-kit](dialogue-into-the-kit.md) (planned 2026-12-15).

## 2026-12-03: in the starter set, with a door in the hub

- BitPortal found that an operator's own announced world is not "ours" in the portal without the starter set: it
  shows only among strangers' worlds after "Check their sites", the shell frames only what the set sends people to,
  and its picture isn't mirrored. The orchestrator had told the owner it would show by itself, which was wrong.
- **The owner:** "Playground can join starter set."
- The orchestrator signed the list again with the official key: 14 worlds, the playground after the Starter Home and
  before the four outside sites. BitPortal PR 333: the shell may frame its origin, its picture is mirrored, and its
  probe says phone, desk and headset work (a script's word, not a person's). Deployed, the picture checked by hash,
  the list published to 4 of 4 relays. A read-only look at the live lobby shows it among ours.
- **Not yet:** its door walked through inside the live shell (asked of BitPortal); a real phone or headset.
- **Fixed live the same day:** leaving for Home said "What was in your hand was left behind" with nothing held. The
  playground's own guard against closing the page by mistake held the kit's trip home (nswp-agents PR 7). And its
  relays were none, a leftover of the local trial: now the template's four (PR 6). Its deploy command needs `--go`.
  BitPortal walked Home again in the live shell: about 4 s, no such line.

