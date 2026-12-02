# An agents playground world: each demo as an area to walk around in

- **Asked:** 2026-11-30, in the agents session. The owner: "ok so what is
  needed to port this all over to bitportal and start to get it
  integrated? Like can we create a new BitPortal world and have each of
  our demo tests as different areas like a playground the user can walk
  around in and see how the tests play and work out?" And, to the plan
  that came back: "yes lets build the local playground world".
- **Who:** the agents session (`nswp-agents`), for the local world. The
  kit, BitPortal and BitLogin for the public one, not briefed.
- **State:** the local world is **built** (D143, 2026-11-30; the agents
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

