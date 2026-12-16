# The kit's Quest performance pieces: fewer draws for every world, and figures by distance

- **Asked:** 2026-12-16, by the owner: "do we need a better LOD system for all of bitportal? Or better optomize our
  engine for quest and bitbrowser?"
- **Who:** Performance designs and measures each piece. The NSWP builder builds the kit parts. BitBrowser builds its own
  part.
- **State:** items 1 and 2 in progress; the console's per-frame view is merged (NSWP 1749). Item 3's first table is
  in, and it sets item 3's order (below).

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

## Item 3: the first table, and the order it sets (2026-12-16)

The draw-budget trial (item 3's trial helper, branch kit-draw-budget-trial) was run over the starter worlds.

**How it was measured:**
- A made-up Quest 3 (iwer, stereo), at the arrival, facing four ways; the worst way is shown.
- The budget is 50 draws and 100,000 triangles an eye.
- Draw counts don't change with the machine's load.
- COMBATRIG's live figures are left out: the made-up headset didn't enter VR there, so they were desk views, not
  Quest figures.

**Six of the eight starter worlds are over the budget.**

| world (spot) | draws an eye | triangles an eye | result | biggest cost (draws a frame) | next biggest (draws a frame) |
|---|---|---|---|---|---|
| gallery | 59 | 71,333 | over | 11 label sprites (22) | the environment's 7 shader layers (14) |
| grove | 49 | 63,139 | within | the environment's 7 shader layers (14) | 3 shader meshes (6) |
| tour | 61 | 66,077 | over | 16 label sprites (32) | the environment's 7 shader layers (14) |
| arcade | 72 | 91,737 | over | 16 label sprites (32) | 15 shader meshes, 95k triangles (29) |
| observatory | 57 | 61,593 | over | 9 label sprites (18) | the environment's 7 shader layers (14) |
| workshop | 77 | 56,491 | over | 19 label sprites (38) | the environment's 7 shader layers (14) |
| library | 57 | 54,439 | over | 13 label sprites (26) | the environment's 7 shader layers (14) |
| cathedral, arrival | 48 | 92,717 | within | the Docent's 20 parts (40) | 3 sprites (6) |
| cathedral, near the stage at z −10 / −14 / −18 | 46 / 46 / 49 | 64,039–65,801 | within | 4 shader meshes (8) | 3 sprites (6) |
| cathedral, near the stage at z −21 | 56 | 119,358 | over (triangles) | the Docent's near parts, 107k triangles (14) | 4 shader meshes (8) |

**The order by payoff** (the orchestrator, 2026-12-16):
1. **One label atlas.** Every label is its own draw today. One atlas brings the gallery, tour, observatory and library
   within the budget on its own, and every world with labels gains.
2. **The environment's 7 shader layers as one kit merge.** That gives 14 draws a frame back in every world.
3. **Still scenery merged at load (`settleScenery`).** This is for the arcade and the workshop, which are still about 57
   and 59 after the atlas, and for whatever else is still over. Begun on branch kit-settle-scenery, and parked there
   until 1 and 2 land.

The cathedral at z −21 is over on the Docent's near triangles. That is item 4 (figures by distance), not item 3.

Each piece's PR gives before and after against this table, measured on that day's main.

## What done looks like

- Each piece lands with Performance's before/after figures on the desktop runner, measured alone.
- A Quest 3S check for the owner on the pieces he can feel.
