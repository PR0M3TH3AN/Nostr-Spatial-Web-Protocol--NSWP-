# A scene asks the visitor for words, in a headset too

- **Asked:** 2026-12-21, by the orchestrator, from NSWP-Agents' reading (its branch `agents/plan-own-words`,
  `docs/plans/own-words-in-a-headset.md`). Every world made from the template already has the kit's keyboard, but a
  scene can't call it, so someone in a headset can't use their own words with an agent.
- **Who:** the kit's builder, in the template.
- **State:** not started. It comes after the Cyberspace door and the item link.

## The shape

`ctx.ask({ title, maxLength })` on the scene's context, handing on to the keyboard `src/plumbing/boot.ts` already makes.
It answers with the text, or nothing if the visitor closes it. Keys, Speak, Paste and "Headset's keyboard" appear by the
rules they do now. On a flat screen it opens the usual text box. The console's own rows use the same call, so there is
one way.

## To hold to

- One at a time.
- Leaving the world, or taking the headset off, closes it with no answer.
- The text is trimmed, and never longer than asked.
- The scene gets no key presses and no microphone: only the words, once the visitor is done.

## Done when

- A trial in the made-up headset passes: ask, point at letters, Done, and the scene has the words.
- The README, `RULES.md` and the kit's skills say it, in the same change.
- NSWP-Agents is told, since its talk panel is the first to use it.
