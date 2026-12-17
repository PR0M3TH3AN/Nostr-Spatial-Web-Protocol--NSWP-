# The headset's menu puts a tab's note where the flat menu does

- **Asked:** 2026-12-16, by the orchestrator, after PR 1870: headset-menu-same's `note.y` failed on main, the drawn
  note 15 to 33 px above the flat one on the bag and sound tabs. "15 px between flat and drawn is a real layout
  difference visitors see. Find which side is wrong; don't loosen the bound."
- **Who:** the NSWP builder (`packages/sdk/src/menu-drawing.ts`, `trials/headset-menu-same.mjs`).
- **State:** built, 2026-12-16 (branch `note-where-flat-has-it`).

## What was wrong

The room's notice is said with the rest behind More (room-notice-one-line.md). The flat strip shows its first words
and a More button, on one line. The trial gave the headset's drawing the line's title, the whole text with the rest,
so the drawing wrapped it a line taller, took that line from the rows, and the note under them stood higher. The
headset's own drawing is given the words shown and `saysMore` (`saidNow`), not the whole, so the trial was the side
that was wrong. It now gives the drawing the same.

Looking there turned up one difference visitors could see: where More doesn't fit after the words, the flat button
wraps onto a line of its own and the strip grows by it. `laySheet` now leaves that line too.
