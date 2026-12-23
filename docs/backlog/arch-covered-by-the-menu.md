# The open menu on the wrist can cover the arch from the hand that presses

- **Found:** 2026-12-23, by the NSWP builder, while mending the trial `arm-place` for kit 0.176.0. Not yet reported by a person.
- **Who:** the NSWP builder (`packages/sdk/src/arm-up.ts`; `console.ts`; the Godot add-on places by the same sums).
- **State (2026-12-23):** in kit 0.176.0. Pictures of today and of two ways to mend it are with the orchestrator. It is the
  owner's look, so nothing is built before a word on the pictures.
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

## What to do

Slide the menu along the forearm, on this side of the arm only, far enough for the bar to clear both buttons: 11 to 14 cm, by how
many keys the bar has. Its words stay upright, and on the other side it stays exactly where the owner set it.

Which way, from the pictures (the Gallery's five keys, 12 cm):

- **Toward the elbow,** most of the menu is out of view below, beside the body.
- **Toward the hand,** the whole sheet is in view beside the hand, and both buttons are free. The fingers cover part of the bar,
  so it may have to stand a little farther out there. This is the better one of the two.

## Done looks like

- In a unit test, with the arm at each of the places above, the arch and the world's button are free from the pressing hand, on
  both arms, with one to six keys on the bar.
- `trials/arm-place.mjs` has one part with the arm before the chest, and stays green in the rest.
- Pictures from the eyes and from the pressing hand, looked at by the owner. The same in a Godot world.
