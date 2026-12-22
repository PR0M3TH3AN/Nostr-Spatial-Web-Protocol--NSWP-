# Quest tests in Forge: one press, no address to type

- **Asked:** 2026-12-21, in the evening, by the owner, at the headset: "we had an easier shortcut to test setups inside of
  forge BTW. can we do that again? Not using URLs i need to type inside of a browser?"
- **Who:** the Forge session.
- **State (2026-12-22):** built, and in kit 0.173.0 (NSWP 2084, merged through 2086). **Not live in Forge yet:** Forge is
  deployed on its own, and its next deploy waits for a full check with the kit's fix to the bar (NSWP 2090, merged). Tried in
  a made-up headset only, not on a Quest.
- **Related:** [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md),
  [forge-ground-follows-the-hand](forge-ground-follows-the-hand.md),
  [tests-say-where-they-ran](tests-say-where-they-ran.md).

## What it does

- **On entering VR** in Forge, a **Quest tests** panel stands straight ahead with both tests as large buttons. **Quest
  tests** is also a row in Travel and in Worlds. Still to do: the panel comes up by itself only where Quest tests were used
  before, so other visitors don't meet it.
- **Speed test, 4 minutes:** keeps the edit you were on, opens Bellwater 640 m, and holds Start, the result, what would be
  sent, and Send on the same panel. Nothing is sent before that press.
- **Sculpting, 4 minutes:** opens Lantern Tarn on the table, with Raise chosen and the frame rate showing. It says how far the
  ground ran behind the hand, and asks how it felt: instant, a beat behind, or laggy. It sends nothing.
- **Both** say which browser and version they ran in, the headset where the browser names it, the day and Forge's build.
  **Back to Forge** returns.

## Until it is live

The tests can already be reached without typing: on Forge's wrist menu or at a desk, **Worlds**, then **Performance tests**,
then **Lantern Tarn · Builders** or **Bellwater 640 m · Streaming**.

## The rule for every test

The owner never types an address on the Quest. A test starts from a menu row, a door or a button inside the app, and
[the Quest checks](../owner-quest-checks.md) give that path.

## Done looks like

The owner starts either test on the Quest with one press after entering VR, finishes it without help, and reads the result
without leaving VR.
