# The Forge: a world stored as a recipe and addressed by its hash

- **Asked:** 2026-12-10, by the owner, after sharing a design of his own ("Hash-to-world procedural construction
  system", v0.2, kept by him). First: "Is this even possible? ... I just want to talk." Then: "can we get the world
  builder to do a proof of concept on this voxel forge world editor idea?"
- **Who:** the Worlds session (the proof of concept, in `sites/forge`); the NSWP builder later, for any part that moves
  into the kit.
- **State:** asked; the proof of concept is briefed and planned (2026-12-10). Served locally only, never deployed.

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
  the feet at y = 0, with the rig's own easing.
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
