# The menu's words come with its glass

- **Found:** 2026-12-16, by BitPortal (runner job 52b): opened from BitPortal's front-page Sign in, the menu's glass
  showed with no words for up to about 2 s, then the words faded in.
- **Who:** the NSWP builder (the kit's menu styles, `packages/sdk/src/ui/hud.ts`).
- **State:** built, 2026-12-16 (branch `menu-words-with-glass`).

## Why

The menu's motion (the owner, 2026-11-24: "menu opens and closes as fine lines that fill in") held the sheet's tabs,
rows and buttons at opacity 0 behind a 0.08 s delay with a backwards fill, while its glass (a backdrop blur) painted at
once. A page whose one thread stalls just as the menu opens, such as BitPortal's room starting up in its frame, keeps
showing that first frame for as long as the stall lasts: empty glass. BitPortal measured it in 3 of 3 headless runs,
then 1.2–2 s later every word at 1. Opening the menu later on BitPortal's side didn't help (4 of 6 runs still blank),
because the stall can start just after it opens.

## What the kit does

- The words are seen in the first frame the glass is. They brighten from three quarters seen, with no delay: a row
  coming in within a part that is coming in is still over half seen (.75 × .75). The glass fills in with no delay
  too. The fine lines still draw out, and nothing that can be pressed moves.
- Less motion is unchanged: nothing moves.
- `trials/menu-rows.mjs` reads the first frame (the menu opened and its opacity read in the same task, before any
  frame is drawn): every word at least half seen. On main's styles it failed with 0 (30 words); with the fix it passes.
- BitPortal will vendor the kit release with the fix and add its own repro as a trial.
