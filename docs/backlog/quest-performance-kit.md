# The kit's Quest performance pieces: fewer draws for every world, and figures by distance

- **Asked:** 2026-12-16, by the owner: "do we need a better LOD system for all of bitportal? Or better optomize our
  engine for quest and bitbrowser?"
- **Who:** Performance designs and measures each piece. The NSWP builder builds the kit parts. BitBrowser builds its own
  part.
- **State (2026-12-16, evening):** every starter world measured is within the draw budget (the table just below).
  Item 3's atlas, trial and door pieces are merged. Its still-scenery merge (`settleScenery`) is parked: no world needs
  it now. Items 1 and 2 are in progress; the console's per-frame view is merged (NSWP 1749). Next: Cyberspace's
  arrival and frame times, then COMBATRIG's cockpit after the owner's Quest check 102.

## Where it stands (2026-12-16, evening)

Draws an eye at the arrival, the worst way faced (`npm run budget`, a made-up Quest 3 in stereo; the budget is 50).
Draw counts don't depend on the machine or its load.

| world | first table (morning) | main 40a3b224 | after 1796 (offer tiles) | after 1807 (veils, lights) |
|---|---|---|---|---|
| gallery | 59 | 50 | 36 | 34 |
| grove | 49 | 44 | 30 | 28 |
| tour | 61 | 45 | not measured | not measured |
| arcade | 72 | 48 | not measured | not measured |
| observatory | 57 | 48 | not measured | not measured |
| workshop | 77 | 57 (over) | 36 | 32 |
| cathedral | not measured | 48 | not measured | not measured |
| library | 57 | 45 | not measured | 29 |

The worlds not measured since 40a3b224 were already within; the later pieces only take draws away (each door's tiles,
veil and light), never add them. Triangles are unchanged throughout. No world logged a shader or WebGL line.

**What landed, in order:**
- **One label atlas** (label-atlas.ts): every label on a page is one draw. With the baked skyline, it brought the
  gallery, tour, observatory and library within.
- **The skyline baked into one mesh** (NSWP 1782).
- **Shaders warmed behind the arrival** (NSWP 1773), and a world's own headset session features (`sessionFeatures`,
  NSWP 1784; the template's RULES.md, template 293).
- **The draw-budget trial** (NSWP 1787; exit 3 on a shader or WebGL line, NSWP 1791). It is item 3's trial helper.
- **A door's offer tiles in one draw** (NSWP 1796): the workshop's three doors were 18 of its 57.
- **Every doorway's veil and light, two draws a scene** (NSWP 1807).
- **In review: every doorway's frame drawn together** (branch kit-door-frames), polished and neon a draw each a
  scene. Expected to take the workshop to about 29.

**`settleScenery` is parked.** It was for the arcade and the workshop, at about 57 and 59 after the atlas. Both are
within now, the workshop by 18, without it. Merging still scenery at load is main-thread work every world would pay on
arrival, so it waits until a world is over the budget again. The trial already fails a world on a long merge step, if
it ever comes. Its start is on branch kit-settle-scenery.

## What the measurements say

Polygons are not what is slowing us. Every measurement so far points at draw calls, main-thread work, and the
browser's own copies:

- **COMBATRIG (contract 2010, 742febdc):** 1,668–1,988 draw calls a frame, with submission about 23 ms of a 30–35 ms
  frame. The Quest's GPU was only 5–23% busy (the owner's 19:00 play test).
- **Cyberspace arrival (Performance, 2026-12-16):** the long tasks are kit and portal start-up, the console rebuilding
  the whole menu view every frame (2 s of 15), 4–5 menu redraws, and shader compiling in the first frame.
  `createCyberspace` itself is 70 ms.
- **Cyberspace frames (Performance, 2026-12-16, a laptop's GPU at a 4× slower CPU, made-up Quest 3):** live, the
  page's own headset frame is 3.7 ms (p95 5.3), median frame 7.4 ms. With BitPortal 549 and the glow walls in one draw
  (NSWP 1814) it is 2.9 ms (p95 4.4), median 6.6 ms. Of that, three's render is about 2.1, kit code 0.7–0.9 and
  BitPortal's own 0.16. The one page spike is BitPortal's search checking events on the main thread (about 25 ms).
- **Made-up headset figures carry IWER's own cost:** each frame IWER reads the clear colour, depth and stencil
  values back from GL (`iwer/lib/session/XRSession.js`), about 2.7 ms a frame at `--cpu=4` on the laptop. A real
  headset never does this. Its session callbacks also ran inside IWER's own frame callback, so they were timed twice.
  Since the PR that brought this note, `perf.mjs` counts a frame once and reports the page's own headset frame
  (`xrWorkP50`) and IWER's reads (`iwerP50`) apart. Compare `xrWork` between builds, never `work` against a real
  headset. Earlier made-up-headset "work" figures in these notes include both.
- **GPU by material (Performance, 2026-12-16, after 1855 and 1864):**
  - **How:** a made-up Quest 3 at 1440×900 on the laptop's GPU, timed with TIME_ELAPSED over XR frames, each
    material hidden in turn.
  - **Whole frame:** 1.85 ms at the Grove's arrival, 0.97 ms at Cyberspace's (BitPortal 549 on the main kit). At
    Cyberspace no material beats the noise (±0.1 ms). At the Grove only the kit's sky does (0.34 ms).
  - **The sky, swapped within one page, two rounds each:** stars, band cloud and planet each make no difference
    beyond the noise. A flat-colour sky costs what the full one does (2.14 ms against 1.93–2.32; hidden, 1.83–1.89).
  - **So:** the sky costs by the pixels it covers, not by its maths. On Quest that is foveation and the eye-buffer
    resolution (item 1, sent to BitBrowser). No kit shader is worth changing for the GPU now. The frame is
    main-thread bound next: the kit's per-frame code, profiled in `xrWork`.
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
   and 59 after the atlas, and for whatever else is still over. Begun on branch kit-settle-scenery. **Parked
   (2026-12-16, evening):** every world is within without it (see "Where it stands").

The cathedral at z −21 is over on the Docent's near triangles. That is item 4 (figures by distance), not item 3.

Each piece's PR gives before and after against this table, measured on that day's main.

## What done looks like

- Each piece lands with Performance's before/after figures on the desktop runner, measured alone.
- A Quest 3S check for the owner on the pieces he can feel.
