# The open menu on the wrist can cover the arch from the hand that presses

- **Found:** 2026-12-23, by the NSWP builder, while mending the trial `arm-place` for kit 0.176.0. Not yet reported by a person.
- **Who:** the NSWP builder (`packages/sdk/src/arm-up.ts`; `console.ts`; the Godot add-on places by the same sums).
- **State:** live since kit 0.177.0 (2026-12-23, NSWP 2237). The orchestrator chose the way from the pictures and has seen the new
  ones. All six arm trials and Godot's are green; not yet tried on a Quest.
- **Next, for the following kit:** a long line on the wrist runs behind the hand, and the right arm's "More" is dim there. Measured
  pictures of both arms come first. Short lines stay where the owner placed them.
- **Related:** [headset-menu-on-the-arm](headset-menu-on-the-arm.md); the owner's Quest check 119.

## What happens

The left palm is up and the forearm points ahead, held before the chest or farther right. The menu opens on the right side of the
arm, between the arch and the right hand. To the eyes the arch lies free. The right hand's ray meets a key of the menu's bar about
4 cm before it, and the press is the key's. In the Gallery that key is the room's: Join room, or Leave room. The right arm is the mirror.

Why that side: with the arm there, the thumb's edge is seen well below the other, and on it the menu's words would lean upside
down. It shows since 0.176.0 because the menu now stands about as high as the arch. At the old height it did this too, but less.

## Measured

In a unit test at 8eb247a1 with four keys on the bar, not in a headset. The left controller's ray starts 30 cm below and 32 cm
ahead of the eyes. Where the arch begins to be covered, by where the left hand is:

| How the arm gets there | Covered from |
|---|---|
| Most ways of raising it | between 5 and 6 cm right of the body's middle |
| A watch checked, the arm hung at the side, then raised | between 6 and 4 cm left of the middle |
| The controller's tracking jumps there | somewhere between 6 cm left and the middle |

How often a ray at the middle of each button reaches it, over five places of the left arm (6 to 16 cm right of the middle) and
the places round the usual one for the pressing hand:

| | 4 keys: arch | 4 keys: world's button | 6 keys: arch | 6 keys: world's button |
|---|---|---|---|---|
| Today | 16% | 14% | 13% | 13% |
| Menu 8 cm along, toward the elbow | 100% | 81% | 94% | 39% |
| Menu 11 cm along, toward the elbow | 100% | 100% | 100% | 93% |
| Menu 14 cm along, toward the elbow | 100% | 100% | 100% | 100% |
| Menu 8 cm along, toward the hand | 71% | 99% | 30% | 90% |
| Menu 11 cm along, toward the hand | 100% | 100% | 82% | 100% |
| Menu 14 cm along, toward the hand | 100% | 100% | 100% | 100% |
| Arch and world's button 6 cm toward the hand | 87% | 30% | 49% | 13% |
| Menu 2 cm farther from the arm | 43% | 43% | 40% | 40% |
| Menu at its height before 0.176.0 | 68% | 68% | 68% | 68% |

## What was built

Two ways were drawn. Toward the elbow, most of the menu is out of view, beside the body. Toward the hand, the whole sheet is in
view beside the hand; that one was chosen, with a distance outward so that the fingers don't hide the bar. `FOREARM.aside` in
`packages/sdk/src/arm-up.ts`:

- **Only on the side toward the hand that presses:** the little finger's edge with the palm up, the thumb's with the back up. On the
  other side the menu is where the owner set it, to the last digit.
- **Slid by the bar's own width,** until the bar ends 8 mm up the arm from the wrist, and 4.5 cm farther out. With one to six keys
  that is about 10 to 17 cm.
- **Settled as the menu opens** or changes sides, and kept. A key more on the bar, or the hand turned a little, doesn't slide it.
- **Not where the menu stands up over the arm** (the owner's drawing, thumb up with the back of the hand seen). Slid there, it
  would be behind the hand. With the thumb almost straight up its bar still lies before the arch there, as in 0.176.0.
- **A line said while it is open** ("You are in the room", with its More) stays beside the arch, where it stood before. It went
  along with the menu at first, and its end was behind the fingers.
- **Godot** places by the same sums. It draws the sheet and the bar as one picture, with bare room beside the bar, so a ray that
  meets a button through that bare room is the button's.

Measured with the kit's own hands, from 180 places of the pressing hand, as the share that reaches each thing of the places its
face is turned to (about 115 for the arch). A hand level with the arm, or lower, is behind the arch's face and can't press it, as
before:

| Arm (left and right alike) | Keys | Arch and world's button, before | Now | Every key reached and seen, now |
|---|---|---|---|---|
| Palm up, 6, 10 and 16 cm across | 4 | 18% | 100% | yes |
| Palm up, 6, 10 and 16 cm across | 6 | 17% | 100% | yes |
| The back up, 10 cm across | 4 | 12% | 100% | yes |
| The back up, 10 cm across | 6 | 11 to 12% | 100% | yes |

In 304 arm poses on both arms, the 244 where 0.176.0's menu covered neither button have it in the same place, to the last digit; in
the other 60 both buttons are free now.

Not at 100%: the arm turned 15° across with the palm up (98%), and the back of the hand rolled between those and the owner's
drawing (78 to 90% for the arch).

## Done looks like

- In a unit test, with the arm at each of the places above, the arch and the world's button are free from the pressing hand, on
  both arms, with one to six keys on the bar.
- `trials/arm-aside.mjs` presses the arch, the world's button and a key there, on both arms, from places the arch faces; `trials/arm-place.mjs` stays green.
- Pictures from the eyes and from the pressing hand, looked at by the owner. The same in a Godot world.
