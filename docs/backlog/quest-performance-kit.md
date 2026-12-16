# The kit's Quest performance pieces: fewer draws for every world, and figures by distance

- **Asked:** 2026-12-16, by the owner: "do we need a better LOD system for all of bitportal? Or better optomize our
  engine for quest and bitbrowser?"
- **Who:** Performance designs and measures each piece. The NSWP builder builds the kit parts. BitBrowser builds its own
  part.
- **State:** written down. Items 1 and 2 are already in progress; items 3 and 4 follow them.

## What the measurements say

Polygons are not what is slowing us. Every measurement so far points at draw calls, main-thread work, and the
browser's own copies:

- **COMBATRIG (contract 2010, 742febdc):** 1,668–1,988 draw calls a frame, with submission about 23 ms of a 30–35 ms
  frame. The Quest's GPU was only 5–23% busy (the owner's 19:00 play test).
- **Cyberspace arrival (Performance, 2026-12-16):** the long tasks are kit and portal start-up, the console rebuilding
  the whole menu view every frame (2 s of 15), 4–5 menu redraws, and shader compiling in the first frame.
  `createCyberspace` itself is 70 ms.
- **BitBrowser:** fixed foveation does nothing in Chromium 150; every frame is copied once more on its way to the
  headset; no multiview.
- **Where it was done by hand, it worked:**
  - the Docent drawn in one call at each distance (`docent-far.ts`);
  - instrument meshes merged (NSWP 1516);
  - COMBATRIG's facade arrays, 180 → 6 draws.

## The order, and why

1. **BitBrowser's own path** (BitBrowser): real foveation through GL_QCOM_texture_foveated, no extra frame copy, then
   multiview. It helps every world at once, with no world changing. In progress.
2. **The kit's main-thread costs** (Performance, then the builder): the console's per-frame view, coalescing the
   HUD redraws, and shader warming behind the loading veil. Every world gets these with the next kit release. In
   progress.
3. **A draw-budget toolset in the kit**, the hand-made wins made automatic:
   - merge a world's still scenery by material at load;
   - instance anything repeated;
   - one shared sign and label atlas;
   - a live draw and triangle counter in the developer HUD;
   - a trial helper that fails a world over its budget (50 draws, 100,000 triangles at the arrival).
   World makers get it by default, with a way to opt one object out.
4. **Figures by distance (the LOD that matters):**
   - every person-shaped thing (visitors, NPCs, Docents, agents) drawn at near, mid (one draw) and far (a card), as
     the Docent already is;
   - a cap on how many are drawn at full detail at once, nearest first;
   - nothing past a set range except a name.
   This is what big worlds full of players, NPCs and agents need. Still scenery needs LOD less than it needs item 3.

## What done looks like

- Each piece lands with Performance's before/after figures on the desktop runner, measured alone.
- A Quest 3S check for the owner on the pieces he can feel.
