# BitPortal Agents: T3 Code sessions too, and simpler to set up and use

- **Asked:** 2026-12-17, by the owner: "can we add support for t3 code in BitPortal agents? Also, it should be
  simpler to setup and use in bitportal".
- **Who:** NSWP-Agents (the host on each computer), BitPortal (the Agents panel), BitLogin ("Add this computer").
  The orchestrator orders the work.
- **State (2026-12-17):** planned by NSWP-Agents (T3 Code read through our host, recommended; BitLogin pairing; one fix per state; about two weeks). The owner: "lets finish checkout. We can work on everything else next week" — starts the week of 2026-12-21.
- **Related:** [agents-installer](agents-installer.md) (BitAgents, the easy installer, "as nice as T3 Code"),
  [all-my-agents-in-bitportal](all-my-agents-in-bitportal.md), docs/plans/bitportal-agents.md ("From T3 Code";
  on 2026-12-15 T3 Code's server as the host was set aside as a large outside dependency, to revisit if needed).

## Wanted

- **T3 Code support:** threads run in T3 Code (Codex or Claude Code under it) show in BitPortal Agents beside
  Claude Code and Codex sessions, and can be read and talked to the same way. NSWP-Agents says how first: read T3
  Code's own threads or server, or run T3 Code's server as a host, with what each costs.
- **Simpler to set up:** from "nothing installed" to "my threads in the Agents tab" in as few steps as possible:
  one download, sign in with BitLogin once, computers found without copying keys or editing config files.
- **Simpler to use:** the Agents tab opens straight to the threads, with the state of each computer said plainly
  and one obvious fix for each problem (not signed in, host off, wrong key).

## Messages expire on relays

- **Asked:** 2026-12-17, by the owner: "can we set how long the agent message notes last on relays? Will they get
  deleted eventually? I dont want to clutter relays so i think they should have an expiration."
- **Wanted:** every agent message and status event carries a NIP-40 expiration, a sensible default (proposed: 7 days
  for messages, shorter for status), a setting to change it, and the thread history kept on the computer so the
  Agents tab still shows it after relays drop the copies. NSWP-Agents says what lasts where today, and whether old
  copies can be cleaned up with deletion requests.

## Asked again (2026-12-17, 11:28 PM): "Should the desktop adapter program not just recognize my login?"

- **Seen:** BitPortal's Agents tab (portal.bitblocks.network/shell/) shows an empty field captioned "What you type here
  goes to Cyberspace" and a button "Add a computer: paste its npub, then its relays". The owner: "im not sure what to
  do with this. Why is this not easier to setup?"
- **Decided (orchestrator, owner's direction):** no npub or relay is ever typed or pasted. Slice 1 (A1 pairing, B1
  page, A2 package) is the answer: the program on the computer opens BitPortal in the person's own browser, where
  BitLogin already knows them, and one press, "Add this computer", links it. One press stays, because a program
  can't read the browser's sign-in, and a computer must not be able to claim someone's account by itself.
- **The first screen** (B1) replaces the paste field: with no computer, "Get BitAgents for this computer" (the
  download, then the one press); offline, wrong owner, outdated: one fix each. The world chat field does not appear
  in the Agents tab.

## Agent threads are a category in BitRelay, and they expire (asked again 2026-12-17)

- **Asked:** "and will agent threads and coversations be a catagory in bitrelay? And they should have a life span so
  they dont eat up all the space". The category was first asked earlier the same day and had been left for next week;
  now started.
- **Corrected (2026-12-21):** this entry first said BitRelay did not act on NIP-40 `expiration` tags. That was
  wrong: BitRelay already enforced NIP-40 expiry. It refuses a record already expired, stops serving one once it
  expires, and its sweep deletes it. [bitrelay #94](https://github.com/PR0M3TH3AN/bitrelay/pull/94) (2026-12-18)
  added the last part: an expired record stops counting toward the allowance at its expiry. Codex's BitRelay release (migration 0014, live from branch
  `codex/agents-release-1218`) also added the Agent threads inbox and its expiry.
- **Decided (orchestrator):**
  - BitRelay honours NIP-40 for every record: refuses one already expired, stops serving one once expired, deletes it
    in the cron sweep, and it stops counting toward the allowance at its expiry.
  - An **Agents** category on /account ("Agent threads"): count, size, the oldest and when the last expires, and
    "Delete all agent threads" (asks first, sends deletion requests). Matched by the kinds and tags NSWP-Agents names
    (it publishes them once in its docs; sealed wraps are matched by their outer tags, never opened).
  - NSWP-Agents puts the expiration on every outer wrap: 7 days for messages, 1 day for status, changeable in the
    Agents panel; the thread history stays on the computer, so the panel still shows it after the relay copy goes.
