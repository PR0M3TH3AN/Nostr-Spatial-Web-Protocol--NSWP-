# Every trial and probe sealed before its first press

- **Asked:** 2026-12-04, by the orchestrator, after a slip of the NSWP builder's, told to the owner: "the page is
  sealed (every host but the local one refused, every socket closed) before the first press, not after the first
  surprise; `scripts/chrome.mjs` could offer that as a switch for a builder's own probes."
- **Who:** every session that drives a page (the rule); the NSWP builder (the template's `scripts/chrome.mjs`, and
  this repository's `trials/`).
- **State:** the rule holds now. The switch is written down here and not built.

## What happened

- **What it was:** a one-off headless probe of the template under `npm run dev`, trying stop 16 (template PR 209).
- **What went wrong:** it clicked blindly for the game scene's crate. The clicks landed on the room bar and joined
  the template's default room over its default relays, as a throwaway guest key, for a few seconds.
- **Why it looked sealed:** the probe's request listener showed nothing, because Playwright's `request` event never
  lists WebSockets.
- **What it touched:** nothing of the owner's was signed. It may have published short-lived room notes.

## The rule

The page is sealed before its first press:

- **Every host but the local one is refused.** For Chrome: `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`
  (or the trial's own local host).
- **Every socket is closed or stood in for.** In Playwright that is `context.routeWebSocket(/^wss?:\/\//, …)`, as most
  of `trials/` already does, and `page.on("websocket")` to list any that got through.
- **Find the target in a picture before pressing it.** Never click blindly across a view that has a bar on it.

**What is already so in `trials/`:**

- 90 of the trials route WebSockets to stand-ins.
- Those that don't are the sandbox trials (`sandbox-buy`, `sandbox-shares`, `buy-screen-run`), which talk to the
  sandbox service on purpose, under its own terms; the stand-in relay trials, whose relay is local; and a few that
  open nothing remote (`lib.mjs` is shared code).
- When a trial is next touched, read it for this.

## Wanted: a switch in the template's `scripts/chrome.mjs`

`withWorld(use, { sealed: true })`, and `npm run look -- --sealed` from it:

- Chrome launched with the resolver rule above.
- Every WebSocket refused, each one said once on the console: "refused: wss://… (sealed)".
- Done looks like: a builder's own probe, or an agent's, can press anything in its world and reach nothing off the
  machine. With `--sealed`, `npm run look` still takes its picture, with doors and items that need the network
  drawn as they are drawn offline.
- It must not: change what `npm run look` does unsealed, or block the page's own local server.

`npm run look` and `npm run preview` open the world unsealed today. They press nothing, but the page still reads
from its relays (doors, items) as any visitor's does.
