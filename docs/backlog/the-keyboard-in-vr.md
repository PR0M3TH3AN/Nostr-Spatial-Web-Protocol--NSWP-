# One keyboard in VR, and speaking that can be relied on

- **Asked:** 2026-12-23, by the owner: "also the keyboard in th forge and bitportal menues needs lots of work." And that
  evening, with a picture of the Forge's music search: "bitportal needs an integrated keyboard withreliable voice dictation
  built right into kit. this one in world space sucks." In the picture the keyboard stands large and slanted to their left,
  half behind a map, away from the menu, with no Speak in view.
- **Who:** the NSWP builder, in the kit. Then the template's page, BitPortal's, the Forge and COMBATRIG.
- **Asked, a minute later,** with a picture of the menu on the wrist: "it should look like and intigrate with the bitportal menus."
- **So it is one sheet with the menu** (2026-12-23):
  - The keys are the lower part of the menu's own sheet: one edge round both, the same corners, no gap. The menu comes forward to
    be written in and the keys open out of it; closed, it goes back to the arm.
  - One types into the menu's own field, which stands right above the keys. There is no second box with the same words.
  - The look is the menu's own, from its own values (`SHEET_LOOK`), so a world's theme colours both alike.
- **"Integrated" means:**
  - It belongs to the page being written in: right under it, facing the eyes, moving with the menu and gone with it. Never
    left standing in the world, never behind a map or a wall.
  - The same in the Forge, in place of the small one in its palette and the one off to the side.
  - After walking or turning with a stick it is in front of the person again.
- **"Reliable" means:**
  - Speak is always there, in the same place, and does something at the first press. Where the sound goes is asked at most
    once.
  - The sound is kept until the words have come. If one listener fails, the next gets the same recording.
  - Words show while one speaks, or within about two seconds of a pause, at the cursor, to be changed. Nothing is sent by
    itself.

## In steps, each its own change

1. **Presses that count.** Built 2026-12-23, not yet in a release and not tried on a Quest:
   - The key under the hand as the trigger goes down is the one typed, at once. Until now it was the one under the hand as
     the trigger was let go, and a hand dips while it pulls.
   - Between two keys it is the nearer one. Cancel, Done and the like are only ever pressed on themselves.
   - Each hand has the menus' white light on its own key, brighter as it is pressed, and each hand feels its keys.
   - Delete held down goes on, after a while word by word. So does an arrow in a terminal.
   - A row that is typed into can say what it holds now (`holds`), and the keyboard opens with it. The Forge's rows do.
   - `trials/typing-in-vr.mjs` types one sentence with hands that sway and dip, and counts the letters that go wrong.
2. **The new keys, on the menu's sheet:** the menu's field with a cursor, a row for numbers, arrows, more signs, a wide Speak key.
   Built 2026-12-23 together with step 3, not yet in a release and not tried on a Quest (`packages/sdk/src/key-sheet.ts`):
   - Pointing at a key draws nothing anew. A letter typed sends only the field to the graphics chip, not the sheet.
   - Words show where the cursor is while they are being heard, where the listener can say them early.
   - Done pressed before the words have come waits for them; pressed once more, it goes on without them.
   - Speak is always there. Where nothing can listen it is dim, and says so when it is pressed.
   - Its ground lets nothing through while it is written on, so that a sign or a white wall behind it doesn't show.
   - Keys that fit the question (`fits`, built 2026-12-24): a pad of large keys for a number and one for a color, and an address
     or a search begun without a capital. The kit's own rows say it, and the Forge's numbers, colors, links and codes.
3. **Where it stands** (changed 2026-12-30: on the wrist it stays there, `docs/backlog/one-vr-keyboard.md`; it comes forward only
   where no arm wears it): the menu comes forward with its keys, in every world and the Forge (`packages/sdk/src/in-front.ts`). The
   small one in the Forge's palette is gone. BitPortal's pages, the template and COMBATRIG get it by not putting the menu away
   while `keyboard.inMenu`; until then the keys come up there on a sheet of their own.
   Written, with no arm up to go home to, the menu stays as large as it was read, until an arm comes up or it is put away.
4. **Speak.** The kit holds the microphone and the recording; a listener only turns sound into words. The room doesn't hear
   the person meanwhile, and the sheet says so; it hears them again the moment they stop, however that comes about, with a
   trial for each way. The sound is the voice chat's own where there is one. The order of listeners is one line of code.
   What the kit asks of whatever listens is written down for BitBrowser and BitAgents.
5. **A client's listener for a world in its frame:** the world's kit sends the sound up, and words come back down. Most people meet
   a world that way.
6. **From the review of steps 1 to 4 (2026-12-24), to do before the first listener that sends sound away:**
   - It needs a yes of its own that names who hears the sound. Today's one yes was asked about the browser's maker, and would
     cover such a listener too. None exists yet.
   - Where it is the only listener, Speak asks. Today it says that nothing can listen.
   - `createVoice` listens for the headset's own listener and never stops. A page that makes many voices keeps them all.
