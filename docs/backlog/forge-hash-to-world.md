# The Forge: a world stored as a recipe and addressed by its hash

Read the [Forge authoring specification](../plans/forge-authoring.md) and [implementation plan](../plans/forge-implementation.md) for the proposed editor, building tools, asset library and playable worlds. The proof described below remains the starting point.

- **Asked:** 2026-12-10, by the owner, after sharing a design of his own ("Hash-to-world procedural construction
  system", v0.2, kept by him). First: "Is this even possible? ... I just want to talk." Then: "can we get the world
  builder to do a proof of concept on this voxel forge world editor idea?"
- **Who:** the Worlds session (the proof of concept, in `sites/forge`); the NSWP builder later, for any part that moves
  into the kit.
- **State:** Astra runs the Forge from 2026-12-15, at the owner's word ("Keep Astra's Alpha", "let astra run forge"):
  its code, its deploys to the Vercel project nswp-forge, and its door (the Forge's own key, 1ebcbe55…, d `forge`).
  Live is Astra's "The Forge · Alpha" at https://forge.bitblocks.network/, with its door in Cyberspace (the starter
  set re-signed to it). NSWP's release no longer builds, lists or deploys it (NSWP's official-key listing of
  2026-12-14 is retired, id 8e2e8d44…, `sites/announcements/forge.event.json`). `sites/forge` and
  `trials/forge.mjs` stay here, where Astra's PRs land; `node sites/forge/build.mjs` builds it for its trial. Before:
  the proof of concept built 2026-12-11, and listed by NSWP for one release (0.156.0) on the owner's word of 2026-12-14.
  Next: the owner's Quest 3S (Quest check 87, on the Alpha).

- **Next, from the owner (2026-12-14): Astra's main job.** "Can you hand this to Astra as its main job to explore the
  feasibility of this and get it working with the quest 3S and bitbrowser as its target? I would like for this to be an
  engine that a human can edit from the inside with state that can be saved as a nostr note. And agents like your
  selves should be able to edit and design in the worlds from the outside at the same time and the engine should be
  able to seamlessly update and change around the user while they are inside." He sent THE DESCENT's agent NPC
  specification (v0.1, 2026-12-08) with it as part of the concept: the world's inhabitants come from the nswp-agents
  runtime (skills, a utility decider, the World Director). Astra's brief and the spec are in the owner's agent-docs
  (`bitblocks/forge/`). First a feasibility study (`docs/plans/forge-edit-from-inside.md`: the edit model and merging
  many writers, edits applied live around the visitor, Quest 3S budgets, where the agent layer runs), then the smallest
  slice on the Quest, built on `sites/forge`. Worlds now owns COMBATRIG; the Forge's direction is Astra's.

## The idea

A world is kept as an editable recipe, not as final triangles: a seed, a base terrain preset and an ordered list of
sculpt operations (and later semantic buildings and a style pack). The recipe's canonical bytes are hashed (SHA-256)
to a state root that names exactly that world. Each visitor's device builds the terrain mesh, collision and detail from
the recipe; meshes are a disposable cache. Signed Nostr events announce revisions, and Blossom holds the bytes.

## The proof of concept (what is being built first)

Two questions only: can a headset mesh terrain fast enough while you sculpt, and does sculpting feel good, in VR and
at a desk.

- One bounded patch (64 × 32 × 64 m), a seeded rolling-hills base, a signed Int16 millimetre density field at 250 mm
  cells in sparse 32-cell chunks, Marching Cubes in a worker with exact seams.
- Two brushes (add and dig), quantized to integer millimetres, one stroke one undo step; mouse at a desk, the
  controller's trigger in a headset; undo and redo; only touched chunks re-meshed.
- The recipe in canonical JSON, its state root shown in the world; reopening from the hash in a fresh browser gives
  the same root and the same terrain.
- Not in it: buildings, styles, foliage, publishing, multiplayer, Dual Contouring, LOD.

## Known so far

- It must not be called Foundry: that is our Godot world.
- The kit has no way for a world to raise the visitor onto its own ground; the proof lowers its terrain under the
  visitor instead (`sites/forge/src/forge.ts`, `follow`), eased only while they walk (faster than 0.35 m/s along the
  ground) and never while they stand and sculpt. When an edit (a stroke ended, an undo, a redo) changes the ground
  under someone standing still, they are settled onto it once, eased over 0.3 s (the orchestrator, 2026-12-11): one
  move for each edit, never the ground followed while they stand. Buried by a stroke, they come up at once. **The kit hook that would replace it:** a world-supplied ground
  height for the rig, `WorldHandle.groundAt?(x: number, z: number): number | null` (metres; null where there is no
  ground, so `canStand` says no), read by the kit's walk, its step-to-a-point and its seat drop wherever it now puts
  the feet at y = 0, with the rig's own easing. Written up for the builder as `a-worlds-own-ground` (2026-12-11),
  with the step ring and floor marks, which lie at y = 0 under the hills.
- The kit draws its own floor (a 900 m plane at y = 0) under every world; the Forge hides it by finding it in the
  scene. **Hook:** `environment: { floor: false }` beside `skyline`, `dust` and `constellations`.
- The headset's trigger needs no kit hook: while sculpting, the Forge says the meaning `fire` of its terrain
  (`controls.means([{ meaning: "fire", things: [terrain] }])`), so the kit tells the world and never steps the
  visitor to where the hand points; the Forge reads which hand from the controller's own trigger. The held-item path
  (`presence.holdOwn` with `use`) isn't open to a world's code (no `kit.holdOwn`) and isn't needed.
- At a desk, the Forge's drag is taken before the kit's (capture-phase pointer listeners, only while a brush is
  chosen), so a drag sculpts instead of turning the view and a click doesn't walk. The wheel sizes the brush;
  Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes.
- Headset timings wait for the owner's Quest 3S and the Framework; laptop figures are labelled as such.
- **Aim at the recipe, never at what is drawn.** At first a stroke aimed at the terrain's meshes, its own preview
  among them: an add sweeping across the hills climbed its own mound towards the eye, point after point (z 903, 2207,
  3570 mm, the visitor at 4000), until it buried them. Now the ray is stepped through the field of the recipe as it
  stands (125 mm steps, then halved six times), so a stroke aims at the ground as it was before it began.
- **Laptop numbers** (ThinkPad, 4 cores, software rendering in a headless browser, load about 5; trial run of
  2026-12-11): each chunk's field and mesh in a worker, median 14 ms and 95th percentile 56 ms; a stroke's chunks made
  again once it ends, 86 ms median at a desk; a preview while drawing, 57 ms median, 226 ms at the 95th; the whole
  patch at load, 2.5 s. In the made-up headset a stroke's chunks took 425 ms and its previews 409 ms: the page's
  thread there is busy drawing each frame in software, and the answers wait for it. None of these are Quest numbers.
- **How it felt in the made-up headset** (by numbers only: a made-up headset can't be felt): the trigger held on the
  hills sculpted and never stepped the visitor; the ground under them stayed put while it was held; when the stroke
  ended they were settled onto the new ground in one move of 0.3 s. Whether that is comfortable is the owner's Quest
  check.
- Known and not yet done: the kit's step ring still shows on its own floor at y = 0, under the terrain (the
  ground-height hook above would put it on the ground); in a headset Undo is B or Y, and Redo is only in the menu (the bar holds two of the world's rows beside the kit's
  four).
- **The next pass (2026-12-11, the orchestrator's notes):** the welcome and hash signs side by side, each held 1.7 m
  above the ground under it, rising and coming down with that ground (no stroke can bury them); the eye keeps 0.3 m
  of air each way after every stroke and undo (standing, settling and respawning all ask it, not only the head's one
  point); a press the Forge won't make a stroke of is told to the visitor in a few words, a sound and a red flash on
  the brush, never quietly nothing, and the mesh worker always answers; Add ground and Dig wear the kit's new `raise`
  and `dig` icons (NSWP 1502); the trial's pictures go under `.shots`.
