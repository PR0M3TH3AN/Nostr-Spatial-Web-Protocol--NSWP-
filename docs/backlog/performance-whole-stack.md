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
- **State:** briefed 2026-12-08, to the performance session.
