# Where an agent's skills live: modular, anyone's to use, mixed and matched, and never lost

- **Asked:** 2026-12-03, by the owner. First: "How are NPC agents skills
  stored? Are they stored in a creators repo? Or are they nostr notes? I
  forgot." Then: "where do you think they should be? I want skills to be
  modular components that anyone can use. But i also want to make sure
  they are never lost. Relays could loose them. But keeping them in
  anyones repo is also not ideal. I want anyone to be able to mix and
  match the skills that make sents for the AI agent/NPC they are trying
  to make." ("sents" read as "sense".)
- **Who:** a design first: the agents session (its skill format and
  runner) with the orchestrator; then the NSWP builder (the kit's reader
  and keeper), Tessera (the listing), and BitGate and BitFeed (operators'
  lists for skills).
- **Built so far, nothing published (2026-12-04, nswp-agents 13 to 28):** two skills brought to the standard
  (shooting, taking cover) and the set `fighter-basics`; the reader, true to the archives Tessera really packs;
  and the build side: a world's build fetches its pinned set from any sources (a relay, another world's carried
  copy, a folder), every note checked on its own copy, a listing required for each member, the build failing
  by name on any member it can't have as pinned; it keeps the notes with `skills.lock.json`, and at load reads
  its carried copy again, refusing a member missing, changed, or whose listing isn't the one locked. Tried
  from fixtures and a local relay only. Not wired into the playground's build until a set is published.
  **The owner, 2026-12-04: "Yes publishing the first skills."** So the first three (shooting, taking cover,
  `fighter-basics`) go out with the official key, signed by the orchestrator through `sign-as`; the agents
  session writes the exact steps and the hashes first (`docs/plans/skills-first-proof.md` in nswp-agents), since a
  Tessera version can't be replaced. The packages named no licence, so the agents session stopped, and the owner
  was asked. **His answer, 2026-12-04: "MIT for skills. People can sell games using our skills."** So each
  skill we publish is MIT and carries its own LICENSE. Not answered in words: where the library lives beyond
  Tessera. The packages are MIT since nswp-agents 31, and the orchestrator's own preflight gives the same two
  archive hashes as the agents session's (ad18b9e9… and a67c129c…). **Publishing is held on one thing:** Tessera
  hands a signing key to its helper (`nak`) on the command line, which other accounts on a machine can read
  while it runs; so nothing is published through Tessera with the official key until Tessera hands the key over
  out of sight. Asked who changes Tessera, the owner answered on 2026-12-04: "Yes, builder fixes it". The NSWP
  builder sends that change to Tessera's repository (the owner's to merge), and `scripts/sign-as.mjs` gains
  `--topics` and a command for a set, both refusing a Tessera that hasn't the fix.
- **Published, 2026-12-04, by the orchestrator with the official key** (the owner: "Yes publishing the first
  skills", "MIT for skills. People can sell games using our skills"; "Yes, builder fixes it" of Tessera's key
  handling, merged as Tessera PR 2). Through `scripts/sign-as.mjs` (NSWP 1119), which ran a scratch clone of Tessera
  main e5d7aba named by path, proven first with a throwaway key; the owner's own Tessera checkout and its identity
  were never used, and the draft was kept in a scratch config folder.
  - `shooting` 0.2.0: archive sha256 `ad18b9e9…8a23` (as the preflight gave), release `20dfa084…`, listing
    `91742617…`, topic `nswp-skill`, `cap skills` only.
  - `taking-cover` 0.2.0: archive sha256 `a67c129c…dd2`, release `466e19b8…`, listing `3339b637…`, the same topic
    and cap.
  - The set `fighter-basics`: note `360679c2…`, address
    `33603:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:fighter-basics`, both members pinned at
    0.2.0 with those hashes; its tags are the plan's, word for word.
  - On relay.damus.io, nos.lol and relay.primal.net, read back from each. relay.damus.io answered 503 while Tessera
    published, so four of the five notes were sent there again afterwards, already signed, each verified first.
  - Still to do: the agents session's own check (`fetchSet` from the three relays, then `readCarried`), then the
    playground's `world.json` naming the set, as its own PR.
- **State (2026-12-08):** live: the standard is designed (nswp-agents PR 13), its reader and a world's carried copy
  are built (nswp-agents 13 to 28), and the first two skills and the set `fighter-basics` were published 2026-12-04
  with the official key, read back from three relays (below). The playground carries the set (nswp-agents PR 32,
  merged 2026-12-04). Not built: the library of ours (`library-of-skills`).
  Earlier state: designed 2026-12-03: `docs/plans/skills-standard.md` in
  nswp-agents (its PR 13), read by the orchestrator, names settled. Nothing
  built or published. Briefed that day to the agents session. The
  owner, on the recommendation below: "Yes, have the agents session draft
  the design. Lets make this the standered as we continue to build out
  our skill library." So it is the standard: every skill written from now
  on is written to it, and the ones there are brought to it.
- **Builds on:** `agent-skills-published` (2026-11-24: "I'd like for
  anyone to be able to publish a skill"; "I'd use Nostr but I'm worried
  about reliability"; Tessera "might be perfect for this"),
  `agent-skills-one-system` (2026-11-25: one system, docs and tooling,
  "We could use Tessera to share and discover skills"), and
  `item-allow-and-block-lists` (operators' and worlds' lists for items
  and skills).

## Where they are today (read at nswp-agents a0533e6)

In our own private repo and nowhere else. Most are code
(`src/arena/skills.ts`, `src/skills/`). Two, shooting and taking cover,
are data files laid out as Agent Plugins (`src/skills/published/`), which
the playground reads from its own build, fetching nothing. Nothing has
been published. `docs/declared-skill-format.md` lists as not decided:
where skills are published and trusted, where an agent's learned skills
are recorded, and how a world says which skills it calls for.

## The recommendation: the note says what it is, the hash says which bytes, and copies are everywhere

Neither "a repo" nor "a relay" is where a skill lives. A skill is a
**signed note that names its files by their hash**, as an item is. Where
the bytes sit then stops mattering: any copy from anywhere is either
exactly the skill or refused.

1. **One skill, one signed listing, versions that can't be replaced.**
   Published as an Agent Plugin through Tessera (the layout the two data
   skills already have): a signed listing, a signed release for each
   version, the files checked against the hash in that release. A skill
   is data, never its author's code, as today.
2. **Mix and match is a second signed note: a set.** An agent's maker
   lists the skills that make sense for it, each pinned to a version. A
   world says which sets or skills it calls for the same way. Anyone may
   publish a set made of anyone's skills. A pinned set never changes
   under the agent; taking a newer version is a choice.
3. **Never lost, by keeping many copies that need no trust:**
   - several relays for the notes, and several file hosts for the files;
   - **every world that uses a skill carries its own copy** in its build,
     checked by hash, so a world never depends on a relay to run and is
     itself a place to get the skill back from;
   - **a library kept by us:** a public archive of every published skill
     and set (the signed notes and the files), which is also put back on
     the relays when they have dropped something. It is a copy, not the
     source: anyone can keep one, and nothing has to trust ours;
   - the maker's own copy, wherever they wrote it.
   Since everything is signed and hashed, one surviving copy anywhere
   restores it everywhere.
4. **The same operators' lists as items:** a skill or a maker can be
   blocked, and a world may take only named ones.
5. **Selling, later,** the way a paid item is sold.

## For the design to answer

- Whether the kit needs a note kind of its own for a skill and a set, or
  reads Tessera's listing and release notes as they are (preferred: no
  second format).
- The contract a skill is written against: the names of the values a
  place gives. It is the real interface and today is only what the range
  needed.
- The code skills: which become data files, and what the data format
  must gain for them.
- Where an agent's own learned skills are recorded.
- The library: where it is kept, who runs the putting-back, and what it
  costs.

## It must not

Run a stranger's code, let a skill's words reach a model unchecked, or
make any one server, ours included, the place a skill must be fetched
from.

## The design, in short (nswp-agents `docs/plans/skills-standard.md`, 2026-12-03)

Verified from Tessera's own source, not assumed:

- **A skill is a Tessera plugin, read as it is:** a listing and, for each
  version, a release that can't be replaced. A world skill is at most
  40 KiB, so its bytes ride inside the signed release itself: the note is
  the skill, and no file host is needed.
- **A set is a Tessera stack** with every member pinned to a version and
  its hash. Its order is the order a decider is shown.
- **One thing of ours:** a block in the plugin's own extension place,
  `extensions["network.bitblocks.nswp"]` (`skill`, `contract`,
  `category`, `needs`), and the topics `nswp-skill` and `nswp-skill-set`.
  No new kind and no second format.
- **A contract, 1.0,** that a skill is written against: the values, lists,
  events and actions a place gives. Where to go is worked out by the
  place's senses and a skill only chooses among spots.
- **Of the 69 skills there are:** 2 are data now, about 50 can become
  data, about a dozen stay code (the kit's senses and body at tick rate,
  and the runner's own speech).
- **A world carries its copy:** its build fetches the pinned set, checks
  every signature and hash, and bundles the signed notes; a mismatch is
  refused and never run; the world serves its copy so it is a place to
  get a skill back from.
- **The library:** a public archive of the signed notes, and a daily job,
  holding no key, that puts back what relays dropped.
- **What a skill says of itself to be found:** title, overview, a category
  worked out from its actions, tags, maker, what it needs, its contract.

**The owner's, not assumed:** publishing the first proof (shooting, taking
cover, the set `fighter-basics`) with the official key; where the library
is kept and who runs its daily job; the licence a skill carries.

