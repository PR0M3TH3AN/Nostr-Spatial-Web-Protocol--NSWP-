# Performance across the whole stack

- **Asked:** 2026-12-08, by the owner: "i want to take a really close look at our systems from a performance
  perspective. Try to squeeze out as much performance out of our protocol, our game engine and our nostr clients as
  possible. For BitPortal, NPC agents systems stack, BitLogin, BitFeed, BitGate, BitUnlock, BitBrowser etc. The whole
  stack. Im sure there are improvements we can make. Lets make a sub agent for performance improvements. The important
  thing is to not loose any noticeable quality or features. I want this system to run as smoothly and as lightweight as
  we can without missing anything we already have. If we need to  refactor something or an entire component then so be
  it. But we know the shape we want and now we need to get the performance we need. Think very carefully about how this
  NSWP and BitPortal client can scale to many types of worlds, apps, games, users etc."
- **Who:**
  - A performance session of its own, started 2026-12-08. It measures everywhere.
  - It builds in the kit, protocol and engine (NSWP) on its own branches.
  - For a repository another session owns (BitPortal, nswp-agents, BitLogin, BitFeed, BitGate, BitUnlock,
    BitBrowser), it works through the orchestrator, so two sessions never write the same files.
- **The kit's half, and the client's half:** the kit's first, as ever (`kit-first-and-the-backlog`). A world, a game
  or an app gets a gain by being on the kit. BitPortal and the other clients take what is theirs alone.
- **Done looks like:**
  - Measured baselines for each part of the stack, on a phone, a desk and a headset (made up here; the owner's Quest
    3S for what only a real headset shows).
  - A ranked plan: each gain, its cost, and its risk to quality.
  - Then pull requests, each with before and after numbers and before and after pictures where anything is seen or
    heard.
  - Designed for scale: many worlds, apps and games, many visitors, NPCs and agents in one place.
- **What it must not do:**
  - Lose any noticeable quality or any feature (the owner's own condition).
  - Narrow anything for performance's sake without asking him first, saying what it costs a visitor
    (`tell-the-owner-when-a-rule-narrows-a-feature`).
  - Deploy anything; going live stays the orchestrator's release, and his word where it always was.
- **Already in the backlog and taken in here:** `playground-slow-on-a-phone` (the agents session's five rounds and
  their findings), `cyberspace-stutters-over-time` (fixed live in 0.122.0; its soak is a baseline to keep).
- **State:** briefed 2026-12-08, to the performance session. First report sent the same day (below); one kit fix in
  review (NSWP 1310); a ranked plan next.

## The harness (2026-12-08)

`trials/perf.mjs` measures any built site the same way: load, frames, the page's own script time per frame, WebGL's
own draw calls and uploads, memory (the JS heap and the processes' resident memory), relay sockets and queries. On a
desk, a phone-sized Chrome slowed four times, and a made-up Quest 3. A change can be tried in the page before it is
written (`--try`), measured with and without it in turn (`--ab`), or a part's cost read by its absence (`--refuse`).
Frame times are this shared laptop's, so they compare one way against another; draw calls, bytes and memory carry
across.

## First findings (2026-12-08)

- **The Cathedral's choir holds about 2.3 GB of memory and fetches 60 MB as a visitor arrives.** Each of its four
  works has its own choir of twelve singers in the hall, and all 48 singers' parts are fetched and made at once, with
  nothing pressed. Without the choir the hall's page holds 631 MB; with it, 2,950 MB. A phone or a headset's browser
  may close a tab that large. Proposed to the sessions that own the Cathedral and its music: make only the work playing
  and the next, and keep one choir, so nothing heard changes.
- **The Cathedral's frame** costs about six times the Grove's in script (a desk: 6.1 ms against 0.9; the slowed
  phone: 18.6 against 3.2). A third of it is working out where every part of every singer is, the hidden choirs too.
- **A signature was checked once for every relay that sent the same note** (about 3.7 ms each on this laptop, more on
  a phone). Fixed in the kit (NSWP 1310): reading a hall of 300 worlds from four relays went from 4 s to under 1.2 s,
  and reading it again from 3 to 5 s to under 0.05 s. BitGate and BitFeed have the same pattern.
- **A new relay connection for every question.** Cyberspace opened 142 to 197 connections in its first quarter
  minute, most for one item each. A kept connection per relay, and items asked together, would cut that about tenfold.
- **Sounds and scripts fetched before they are needed:** about 1.7 MB of sound in the Grove and in Cyberspace before
  any press; Cyberspace's two pages each load the same scripts.
- **Headsets draw each thing twice** (once an eye): 2.4 to 4.2 times a desk's draw calls. Drawing both eyes at once
  needs three.js's newer renderer: a large change, for the plan.
