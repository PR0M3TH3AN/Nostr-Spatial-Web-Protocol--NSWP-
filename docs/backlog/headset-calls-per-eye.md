# A headset's draw calls for each eye: what the kit itself draws there

- **Asked:** 2026-12-14, by the orchestrator, from the first headset measure in NSWP 1601 (about 74 calls an eye at the
  Cathedral's z −18, against the kit's 50): "matters for this week's Quest blocker, since every world pays it … count
  the kit's own headset calls in an empty room and in the Cathedral (iwer); say which parts cost what; propose how to
  cut them … The cathedral look trial should judge headset calls per eye too." Part of
  [bitbrowser-combatrig-quest-performance](bitbrowser-combatrig-quest-performance.md), the week's blocker.
- **Who:** Performance (the kit). Worlds for the Grove's own scene.
- **The kit's half, and the client's half.** All of it is the kit's: what it draws in every world's headset. The
  Grove's own scene is the world's.

## What was counted

A sealed probe (scratch branch `perf-headset-calls-probe`, never merged) counted every draw by object for one frame,
in iwer's Quest 3 in stereo, on main ba0efd94. The owner's desktop ran it.

| | desk | headset, both eyes | an eye |
|---|---|---|---|
| Grove | 45 | 148 | 74 |
| Cathedral, z −18 | 35 | 130 | 65 |

three r187 draws each eye on its own, so a headset draws the world's scene twice. The kit's own headset-only draws,
an eye, were the same in both:

- **The held hands and controllers: 26.** Each side is the controller's six parts (shell, trigger, squeeze, stick, two
  buttons), each part's edges as lines of their own (six more), and the hand: 13.
- **The two pointer rays: 2.**
- **The console's said line: 1.**
- **The menu button:** not drawn in those frames.

## What was done, and what wasn't

1. **The held hands in three draws a side** (Performance, branch `perf-held-hands-merged`). A controller's six parts
   are one mesh and their edges one set of lines. Each part's place goes to the graphics card as a matrix before the
   draw, so nothing is rewritten as a button moves. 26 → 6 an eye, the same look (pictures in the PR). The script cost
   a frame with both sticks and the trigger moving is the same as before. The probe after: Grove 148 → 108 (54 an
   eye), Cathedral 130 → 90 (45 an eye).
2. **The two rays in one draw (2 → 1 an eye):** held by the orchestrator. Taken up only if a world is left just over.
3. **The Grove's own 45 calls at a desk** are world work for Worlds: the door offers (8, two draws each), 7 sprites,
   the environment's 7 meshes, the portal and the gate glow. In a headset each is drawn twice, so the Grove stays over
   50 an eye (54) until its own scene is under about 47.
4. **Both eyes in one pass (multiview): not available.** three r187's WebGLRenderer doesn't draw with OVR_multiview2;
   only its WebGPU renderer does. If three's WebGL renderer gains it, or the kit moves to the WebGPU renderer, every
   world's per-eye cost halves. Named here so it isn't lost.
5. **`trials/cathedral-look.mjs` judges the headset for each eye:** the frame's calls and triangles over its views
   (`drawn().views`), against the kit's 100,000 triangles and 50 calls, at z 12 and at the four stands near the stage.
   The kit's own headset drawing is included, as a visitor's headset draws it. Before, the headset was printed and not
   judged.

6. **The Grove's own scene, from Worlds (2026-12-15).** Counted by object on main b47e096a (held hands in): only 8 of
   the 45 desk calls are the Grove's own code, its one built mesh, the ball and six glows (the hearth's two, the four
   lamps'). The six glows are one draw now, the kit's halo material on one mesh of squares that face the eye as a
   sprite does (`sites/grove/src/main.ts`, `glows`). Where one arrives: 45 → 40 at a desk, 108 → 98 in iwer's Quest 3
   in stereo, **54 → 49 an eye**, the triangles the same. The look, the sprites and the merged glows drawn in the
   same frame of the same page: the difference is smaller than the frame's own between two draws. The rest of the
   Grove's 40 is the kit's: the door offers (8 tiles a door, 16 calls for its two doors, `door-offers.ts`), each
   door's arch, portal, glow and name, the sky and ground (10), the "The Grove" label. That leaves one call of room
   an eye; the door offers in one draw a door (one texture for a door's tiles) would give 14 more, in every world
   with doors. That is the kit's, for Performance.

## Done looks like

- The held hands merged and live: 6 calls an eye for both hands.
- The Cathedral within 50 calls an eye at every stand in `cathedral-look`'s headset (45 at z −18 after the hands).
- The Grove within 50 an eye, once Worlds trims its own scene: 49 where one arrives, from 2026-12-15 (item 6).

## Must not

- Change how the hands or controllers look.
- Add script work a frame on the Quest's CPU.
- Lift the 50-call budget for a headset, or judge it for both eyes as one.

- **State:** building. The held hands are in review on `perf-held-hands-merged`; the Grove's own scene isn't briefed
  to Worlds yet.
