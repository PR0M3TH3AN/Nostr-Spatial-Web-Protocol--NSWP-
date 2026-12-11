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
  visitor instead, and names the kit hook that would replace it.
- Headset timings wait for the owner's Quest 3S and the Framework; laptop figures are labelled as such.
