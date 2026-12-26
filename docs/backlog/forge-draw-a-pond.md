# Forge: draw a pond's outline and it fills

- **Asked:** 2026-12-24, by the owner: "drawing a pond does not work correctly. Maybe I'm not completing the ponds outline or
  something. But I want it to work like where I can draw it out and it will fill in that outline with a pond from the shape I
  drew. It should default to non-wave flat water. And something other than ocean water colors."
- **Who:** the Forge session.
- **State (2026-12-24):** live since 2026-12-24, Forge 5c6571a6 (PR 2453), not yet tried on a Quest. The outline is the first choice, the water flat and
  fresh. A painted pond gets the same water, but still takes its level from where the brush began. The trial is
  `trials/forge-draw-pond.mjs`.
- **For the next change of the saved form** (the BitPortal Orchestrator, 24 December): from ten metres away a pond looks grey, because
  it mirrors the sky as strongly as the sea does. A weaker mirror for one water needs a new saved setting, so it goes in with the next
  form that changes anyway, not with one of its own.
- **For later:** on a steep hill the bank that holds the water up looks ugly. It can stay for now.
- **Related:** [forge-river-lake-sea](forge-river-lake-sea.md), [forge-water](forge-water.md).

## Why it goes wrong today

- **Filling an outline exists, but it is off.** "Paint pond" lays a band of water along the line, like a river. Only after
  pressing "Trace shoreline · Off" does the same line close itself and fill. Nothing says so while drawing a ring.
- **A pond gets the world's one water.** Without settings of its own it has the world's colours and the world's still-water
  waves. A new endless ocean sets those waves to the sea's, 25 cm high.

## Done looks like

- **Draw and let go.** One draws a shape, at a desk or in VR, and letting go fills it. The ends needn't meet: the pond closes by
  itself. While drawing, the closing line and the area that will be water can be seen.
- **A new pond lies flat:** no waves and no surf, also in a world with a rolling ocean.
- **It looks like a pond:** fresh water, green to brown and clear at the edge, not the sea's colours. Both can be changed for
  that one pond, as for any water now.
- **On a slope** the water lies level and doesn't stand above the lower bank like a wall.
- A line too short to be a pond says so in plain words and leaves the ground alone.
- Painting water with the brush stays, as the second choice.
- One Undo takes away the pond with its settings. Saved worlds stay as they are.

The saved world already has fields for all of this (closed outlines, and settings for one water), so older copies of the Forge
that know both can open it.
