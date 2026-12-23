# Tests that need your hands: clear steps, and the result sends itself

- **Asked:** 2026-12-22, late, by the owner, in the Forge session: "Make sending editing and other tests that you need me to
  interact with the world easier for me to understand what you need and send that data seemlessly to bitpulse as well."
- **Who:** the Forge session (the tests), BitPulse (taking the figures).
- **State:** the speed tests run and send by themselves (NSWP 2194). The sculpting test says its steps and sees when each is done.
  It doesn't send yet: that waits for BitPulse, below.
- **Related:** [forge-quest-tests-row](forge-quest-tests-row.md),
  [speed-reports-by-themselves](speed-reports-by-themselves.md).

## What it does

- **One step at a time.** The test says a single short thing to do, such as "Hold the trigger and draw a line, about a hand long",
  with a count: "2 of 3". Nothing hangs in front of the face.
- **It sees when a step is done** and says the next. There is no **Done** to find in a menu.
- **It helps when nothing happens:** after some seconds it says the same thing in other words, and names the button.
- **At the end** it asks its one question, how the ground followed the hand, and says that the result is sent.
- **The result goes to BitPulse by itself,** under the same switch and the same rules as the speed tests. A result that wasn't
  taken stays in the browser with **Send again**.
- First the sculpting test, then every other test that needs a person: the drawing order and the empty room only need a start,
  and send by themselves too.

## What it waits for

BitPulse has to take the figures of these tests first. That is a change to its live database, which the owner is asked about once.

## Done looks like

The owner starts the sculpting test from **My Worlds**, does what it says without having read anything before, and finds the
result in BitPulse.
