# Stopped on the way out: the visitor stays behind the closed cover

Found 2026-12-22 by `trials/door-stays-shut.mjs`, in the Grove and in a template world alike. Not fixed.

**What happens.** In an ordinary browser (one that doesn't take doors itself), a door closes the cover and sends the
page to the visitor's Airlock. If that page never arrives, the world is still there, and nothing lets the visitor go:
the cover stays closed, the door stays taken, walking does nothing. The trial answers with an empty page (a 204). A press
on the browser's Stop, or Escape, while a slow Airlock loads should leave the same state; that press hasn't been tried.

**Why.** `portal.go` (`packages/sdk/src/index.ts`) listens for "still here" only where the browser takes doors itself
(`listenForStaying`, `GO_UNANSWERED_S`, 10 s). After its own `location.assign` it waits for nothing.

**What a fix has to do.**

- After `location.assign`, if this page is still the one in front of them some seconds later, say `unanswered`: the page
  then steps them back out and says "That door didn't open. Walk in or press it to try again."
- Not cut a slow but working load short in a way they notice: a page that lets go and is then replaced is fine; one that
  says "didn't open" and then goes is a little wrong. Longer than 10 s, or only once the browser says loading ended.
- The same for `portal.home`, `portal.main` and `portal.doors`.

The trial prints what an ordinary browser does under `seen.ordinary`. Make it a check with the fix.
