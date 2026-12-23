# Tests that need your hands: clear steps, and the result sends itself

- **Asked:** 2026-12-22, late, by the owner, in the Forge session: "Make sending editing and other tests that you need me to
  interact with the world easier for me to understand what you need and send that data seemlessly to bitpulse as well."
- **Who:** the Forge session (the tests), BitPulse (taking the figures).
- **State:** the speed tests run and send by themselves (NSWP 2194). The sculpting test says its steps and sees when each is done.
  Its result goes to BitPulse by itself. Left: the answer to its question isn't in the result, and the
  empty room doesn't send yet. The drawing order does since the change after NSWP 2209.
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

- **What they draw can be seen.** The owner, 2026-12-23, after the first version: "i could not tell in the test how large the
  brush size is and i did not see any changes happening to the landacapes terrain at any size." The whole map of Lantern Tarn is
  shown 588 times smaller: a line 40 cm high was under a millimetre there. Now the first three lines are drawn close up, the
  last three on the whole map, and the test sets the view and the brush for both.
- **Only the tests that are needed now stand in the menu.** The owner, the same day: "Please remove the old ones and lets make
  sure we only keep the latests needed tests in there so i dont get confused." Three stand there; `?tests=all` in the address
  brings back the others.

## Beyond the test

On the whole view of a large map, any brush under 16 m wide in radius raises the ground by 2 m at most, which is about 3 mm on
the table. The table could say so, or offer a closer view or a wider brush, when a line would be too small to see.

## What it waits for

Nothing any more: BitPulse takes the figures of all of them since 2026-12-23. The answer to the question needs a field there.

## Done looks like

The owner starts the sculpting test from **My Worlds**, does what it says without having read anything before, and finds the
result in BitPulse.
