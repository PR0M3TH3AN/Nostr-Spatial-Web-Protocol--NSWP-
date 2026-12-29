# The dart blaster's sounds

These are the owner's picks, made by ear on 2026-11-20 from the audition page the sound session published
(59 candidates across eight cues). None is added, swapped or removed without the owner having heard it.

| File | What it is | The pick | How it was made | Licence |
|---|---|---|---|---|
| `equip.ogg` | Taking the blaster in hand | `equip-synth-b` | Made in code | Clear: original |
| `unequip.ogg` | Putting it away | `unequip-synth-b` | Made in code | Clear: original |
| `reload.ogg` | Five darts in, the slide pulled and let go (1.37 s) | `reload-asm-a` | MOSS-SoundEffect v2.0 renders of one dart click and a slide, placed in order in code | Clear: Apache-2.0 model |
| `fire.ogg` | One dart leaving | `fire-synth-c` | Made in code | Clear: original |
| `impact.ogg` | A dart sticking to something | `impact-1` | MOSS-SoundEffect v2.0 | Clear: Apache-2.0 model |
| `impact-2.ogg` | The same, a second take: one of the two is heard each time | `impact-synth-c` | Made in code | Clear: original |
| `fall.ogg` | A dart letting go and dropping | `fall-synth-b` | Made in code | Clear: original |
| `hit.ogg` | A dart reaching a person, heard by them and those near | `hitBody-3` | MOSS-SoundEffect v2.0 | Clear: Apache-2.0 model |
| `tick.ogg` | The tick whoever fired hears, with the hit mark | `hitMarker-synth-b` | Made in code | Clear: original |

All are mono Ogg Opus at 48 kHz, levelled like the kit's own cues. The licences are as the sound session
reported them, and are not legal advice. `scripts/make-items.mjs` copies each beside the models under its
hash, which is the name the blaster's description knows it by.

# The rifle's sounds

In [`rifle/`](rifle). Every one is made in code by `scripts/rifle-sounds.mjs`, from sine waves and noise: no recording,
no model, nothing downloaded. The owner heard them on 29 December 2026: the reload is the pick of two made that day, and the
others were approved as they are. None is added, swapped or removed without the owner having heard it. The script writes only the
files it is given by name. Changing one changes its hash, and with it the rifle's description.

| File | What it is |
|---|---|
| `equip.ogg` | Taking the rifle in hand |
| `unequip.ogg` | Putting it away |
| `fire.ogg`, `fire-2.ogg`, `fire-3.ogg`, `fire-4.ogg` | One shot, four takes: one of them is heard each time |
| `reload.ogg` | The magazine out, a new one home, the handle drawn and let go (2.2 s, in time with the clip) |
| `dry.ogg` | A press with none left and none to load |
| `impact.ogg` | A shot striking something, for a kit that has no sound of its own for what is struck |
| `hit.ogg` | A shot reaching a person |
| `tick.ogg` | The tick whoever fired hears, with the hit mark |
