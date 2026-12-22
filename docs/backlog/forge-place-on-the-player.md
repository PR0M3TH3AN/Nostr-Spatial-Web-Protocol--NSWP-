# Place on the player: holsters, a backpack and wrist menus set by hand, in VR, in Forge

- **Asked:** 2026-12-21, by the owner, about the desktop [Placement tool](placement-tool.md): "i can imagine someting like it
  in the VR editor for placing like where the user can grab inventory like where a holster or knife or backpack is located.
  That would be a really great way to see, place and test ingame VR menus and interfaces within our forge editor."
- **Who:** the kit first (the NSWP builder), then Forge.
- **State (2026-12-22):** planned, nothing built.
- **Related:** [forge-game-ui-editor](forge-game-ui-editor.md),
  [things-to-pick-up-and-an-inventory](things-to-pick-up-and-an-inventory.md),
  [intent-in-every-mode](intent-in-every-mode.md) (its `swap` needs a holster), and
  [how-things-are-held](how-things-are-held.md).

## What a maker does

1. In Forge, in the headset, opens "Place on the player". A see-through figure of their own body stands in front of them, and
   the same markers are on themselves.
2. Picks a thing: a holster, a knife, a backpack, ammunition, a wrist panel, or a menu that opens in front.
3. Holds it where it should go and lets go. It stays there. At a desk, sliders do the same.
4. Presses "Try it". Forge asks them to grab each thing in turn: standing, looking elsewhere, crouching and seated. It shows
   which grabs missed, and by how much, so the place can be moved or made bigger.
5. Saves. The layout is part of the world, and can be shared as other Forge pieces are.

## One layout

- The desktop tool and Forge write the same kind of file: a name, what the thing hangs from, its place, turn and size, and how
  far around it a grab still counts.
- A thing hangs from a wrist (left, right, or the hand not in use), the hips, chest, thigh, shoulder or back, from in front of
  the eyes, or from the world.
- One switch mirrors it for left-handed players. Players may move the places for themselves; that never changes the world.

## What is hard

- **A headset knows only the head and the hands.** The hips and back are worked out from the player's height, and turn slowly
  with the body, not with every glance. The kit makes that guess once, for every world. It is what has to be tried first on
  the Quest.
- **Places are kept as shares of the player's height,** so they fit a child and a tall adult. Seated needs its own check, as a
  chair is in the way of the hips.
- **The cameras lose a hand behind the back,** so a backpack is a wide area over the shoulder, not a point.
- **Two places near each other:** the nearest to the hand wins. A small buzz says one is under the hand, and the thing lights
  up.

## Order

1. The kit, after 0.173.1: the guess at the body, named places on it, the buzz, and `swap`.
2. Forge, after its ground and its Quest tests: holsters left and right, chest and over the shoulder, then "Try it".
3. Wrist panels and in-game menus in the same place, from the pieces in [Forge's game HUD](../forge-game-hud.md).
4. COMBATRIG and the dart blaster use it first.

## For the owner to choose, with pictures

How the see-through figure looks, and whether players see holsters on their own body while playing or only feel the buzz.
