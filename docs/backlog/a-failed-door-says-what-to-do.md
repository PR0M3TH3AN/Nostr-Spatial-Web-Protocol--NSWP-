# A failed door says what to do, and a chosen stay says nothing

- **Asked:** 2026-12-21, by the orchestrator, from BitPulse's reading of the code: "A visitor who chose to stay needs no
  message at all. One whose door failed needs to know what to do: try again, or that the world couldn't be reached."
- **Who:** NSWP builder (kit: `portal.go`, `sites/shared/world.ts`; then the template). BitPortal for `src/go/through.ts`.
  BitBrowser for `navigate`'s answer.
- **State:** the answer's shape agreed (2026-12-21), the kit's half next.

## What is wrong

"That door didn't open. Walk in or press it to try again." is said whatever happened. An error and a plain no become the
same answer in the kit and in BitPortal, and BitBrowser's `navigate` settles `false` both for "I chose to stay" and for a
world that couldn't be reached.

## The shape, agreed with BitBrowser and BitPortal (2026-12-21)

- `false`: the browser has already dealt with it on its own screen, and the visitor is still here. They chose to stay, or
  it told them why not. It never says which: a page must not learn that the visitor's browser blocks a world.
- It rejects: no screen was shown, so the visitor knows nothing yet. An error named `NetworkError` means the world
  couldn't be reached. BitBrowser won't send that one: by then the page is gone, and it shows its own panel.
- It never settles: they left.
- `nswp.can("navigateReason")` says the browser does this. Without it `false` may be either, so today's line stays.
- A rejection, not a word: a kit already out reads one as `false`, and would wait for good on a word it doesn't know.

## Done looks like

Stay here says nothing. A world that couldn't be reached says so. Any other fault says try again. The door works again
each time, and an older browser with a newer kit, or the other way round, is no worse than today.
