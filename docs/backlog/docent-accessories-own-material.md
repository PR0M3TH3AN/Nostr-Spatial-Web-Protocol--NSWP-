# The Docent's head accessories share its painted body's material

- **Asked:** 2026-12-04, from the agents session, through the orchestrator: the kit Docent's head accessories
  (antenna, halo, hat, crest, fins) share the painted body material with the skinned body, so three.js picks the
  program again twice a Docent a frame; a clone would lose the paint's `onBeforeCompile`.
- **Who:** the NSWP builder (the kit's Docent, `packages/sdk/src/docent*.ts`, `docent-paint.ts`).
- **The kit's half:** all of it. Every world draws the kit's Docent.
- **Done looks like:** each accessory draws with a material of its own that keeps the paint (its own
  `onBeforeCompile`, or the paint applied to it as to the body), so no program is picked again per Docent per frame;
  a count of program switches a frame with ten Docents in view, before and after, in the PR. Must not change how a
  Docent looks.
- **When:** the orchestrator, 2026-12-04: "Look at it when you are next in the Docent's paint, not before" the loop's
  work.
- **State:** asked.
