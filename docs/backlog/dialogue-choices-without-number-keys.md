# Choosing a line of dialogue without the number keys

- **Asked:** 2026-12-03, by the owner: "And we need to not use numbers to
  select dialogue options. Because those collide with the menu bars
  items. So we need something else there. Arrow keys and F or scroll and
  F or both maybe?"
- **Who:** the agents session (the playground's dialogue, `src/interact.ts`:
  "1–9", `Digit1` to `Digit9` and the number pad). The kit later, when
  the dialogue comes across; the keys are settled once, for both.
- **State (2026-12-08):** merged in nswp-agents (its PR 12, merged
  2026-12-04): a line is chosen with the arrow keys or the wheel and F,
  never a number. The kit's half waits until the dialogue comes across.
  Earlier state: briefed 2026-12-03. Both ways, by the orchestrator's reading
  of "or both maybe": he can say otherwise.

## Wanted

- **No number key chooses a line.** The number keys are the menu bar's.
- **At a desk:** the arrow keys (up and down) or the scroll wheel move a
  mark from line to line, and F chooses the marked line. A click on a
  line still chooses it.
- **The marked line is plain to see,** and the first line is marked when
  the dialogue opens, so F alone takes it.
- **While a dialogue is open** the wheel and the arrows are the
  dialogue's, and go back to what they were when it closes. The design
  says what they give up meanwhile (walking on the arrows, anything on
  the wheel) and that nothing is lost by it.
- **On a phone** a line is tapped, as today. **In a headset** the
  thumbstick moves the mark and the trigger chooses, or the line is
  pointed at: the agents session proposes, in step with the kit's menus.
- **The hint on screen** says the new keys, never "1–9".

## It must not

Take F, the arrows or the wheel from anything else while no dialogue is
open, or clash with the item's own keys while a thing is in hand.
