# Hands off the world while a headset's own keyboard is up

- **Asked:** 2026-12-21, by the orchestrator, to go with a scene asking for words (`a-scene-asks-for-words.md`): while a
  system keyboard is up (`visible-blurred`), in any browser, keep drawing, and keep sound, voice and other people going;
  ignore controllers and hands until the state is `visible` again; a held item stays held; never end the session or
  start a door because of it.
- **Who:** the kit's builder.
- **State:** built in the kit (`packages/sdk/src/hands-off.ts`), Quest check 116. A change of its own, since `ctx.ask` is in the template.

## What the kit did before

It went on drawing, with sound and people. But where a browser left the controllers working, a trigger pointed at a key
also pressed what was behind it, and the sticks walked. Where the browser took the controllers away, a thing held by the
grip was dropped or thrown.

## To try on the Quest

Pick up the Grove's ball by the grip, open the headset's own keyboard, type a few letters with the trigger, close it.
The ball is still in the hand, nobody has moved, and nothing in the world was pressed.
