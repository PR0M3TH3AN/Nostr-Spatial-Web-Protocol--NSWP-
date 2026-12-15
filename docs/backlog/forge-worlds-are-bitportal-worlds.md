# A world made in the Forge is a BitPortal world; the editor is the editor

- **Asked:** 2026-12-15, by the owner: "can you send astra a fix for the forge worlds not being able to walk around
  in or seeing the bitportal HUD? I only see some kind of visit/edit panel and the arch. Again once a forge world is
  created, unless it has its own game UI (from a forge UI system we have not built yet) it should look and function
  just like a bitportal world does. Now listing worlds in the forge editor is a totally different UI. That should not
  include bitportal hud and use our editor UI instead. Also the forge world's agent should be able to talk and have
  dialogue like the bar tender from the playground."
- **Who:** Astra (the Forge) for 1 and 2; the kit builder for 3, then Astra wires the Forge guide to it.
- **State (2026-12-15):** briefed to Astra and to the kit builder. Nothing built.
- **Seen live, 2026-12-15, read only, desktop:** `https://forge.bitblocks.network/woodland` draws the world and the
  HUD's first-visit panel, but also the editor's "Forge workspace" bar (Worlds, Visit, Edit) and "Explore: Edit or F2
  to return". A published level still opens as the editor in explore mode.

- **Added the same day:** "Yeah each world should use the bitportal kit. And including support for all our cool
  stuff like items, agents skins etc. If the world owner allows"

## Wanted

1. **A published Forge world is an ordinary BitPortal world.** This holds for every door route (`/woodland`,
   `/emberwick`, `/switchyard` and the rest) and later for every maker's world. It has:
   - none of the Forge editor's own UI: no workspace bar, no Visit/Edit panel, no explore mode, no F2;
   - the BitPortal HUD, walking, the menu and VR, the same as any kit world, at a desk, on a phone and in a headset.

   Its one extra is a row in the HUD menu, "Open in the Forge", which opens the editor with this world (a copy, if it
   isn't the visitor's). A world's own game UI waits for a Forge UI system that isn't built; until then a world has
   none.
   It is a full kit world. Visitors' items, agents and skins (avatars) work there as in any kit world, through the
   kit's own pieces (the item box, avatar formats, the Docent and agents), not Forge copies. The world's maker
   switches each on or off in the editor. The choice is kept in the world's recipe and published with it. Defaults are
   the kit's usual ones for a world.
2. **The Forge editor keeps its own UI.** Listing worlds, My Worlds, browsing, Visit and Edit are the editor's UI,
   with no BitPortal HUD. Visit goes to the world's own route (1), not to an explore mode inside the editor.
3. **A Forge world's agent talks like the playground's bartender.** That means the playground's dialogue:
   - branching lines;
   - choices by arrows, the wheel or the trigger, never number keys;
   - the face and the voice.

   That dialogue isn't in the kit yet (step 3 of [agents-playground-world](agents-playground-world.md), "into the
   kit"). Kit first: the dialogue comes into the kit so that any world's agent uses it, and the Forge guide is wired
   to it. The Forge doesn't copy the playground's code meanwhile. The kit's plan, with the face and the voice:
   [dialogue-into-the-kit](dialogue-into-the-kit.md).

## Tried

- A trial checks that a level route has the HUD, walks, and has no workspace bar, at a desk and in the made-up
  headset.
- Quest checks for the owner: walk in a Forge world in the headset; open the menu; talk with its guide.
