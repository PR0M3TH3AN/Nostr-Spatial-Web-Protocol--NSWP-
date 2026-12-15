# A world's own ground: the kit stands, steps and marks on it, not on y = 0

- **Asked:** 2026-12-11, by the orchestrator, from the owner's Forge ask of 2026-12-10 ("can we get the world builder
  to do a proof of concept on this voxel forge world editor idea?", `forge-hash-to-world`). The orchestrator: the step
  ring under the terrain "is a kit hook, so write it up for the builder rather than building it in the kit yourself".
- **Who:** the NSWP builder (the kit's half: `sites/shared/world.ts`, `packages/sdk/src/floor-mark.ts`, the kit's
  types and docs, the template). Then the Worlds session (the Forge takes it up and drops its own workaround).
- **State:** asked.

## What is wrong today

The kit assumes every world's ground is the plane y = 0. A world whose ground has height, like the Forge's sculpted
hills, gets these four things wrong:

1. **The step ring and the floor marks lie at y = 0, under the hills.** `floorUnder()` (`world.ts`, by
   `const floor = new THREE.Plane(…, 0)`) intersects the pointing ray with the plane y = 0. The headset's reticle is
   then set at `(spot.x, 0.02, spot.z)` and drawn with `depthTest: false`, so it shows through the hill, below where
   the visitor is pointing, and too far away, because the ray meets y = 0 behind the hill. The desk's hover ring and
   path dots (`floor-mark.ts`, `ring.position.set(o.hover[0], y, o.hover[1])`, one fixed `y`) do the same.
2. **A step goes to the wrong place.** The point a press leads to is where the ray meets y = 0, not the ground pointed
   at. On a hill it lands past the hill.
3. **The visitor's feet are at y = 0.** The rig's height is `floorY` plus jump, crouch and seat drop (`world.ts`, by
   `rig.position.y = floorY + …`). The kit has no way to raise them onto a world's ground. The Forge lowers its whole
   terrain under the visitor instead (`sites/forge/src/forge.ts`, `follow`), a workaround no other world should copy.
4. **The kit's own floor shows through.** It draws a 900 m plane at y = 0 under every world. The Forge hides it by
   finding it in the scene.

## The hook (proposed, the builder's to shape)

- `WorldHandle.groundAt?(x: number, z: number): number | null`: the height of the world's ground at a point, in metres,
  or null where there is no ground (then `canStand` says no there). Without it, nothing changes: y = 0, as today.
- Read in one place by everything that puts something on the ground:
  - the pointing ray: where the ray meets the world's ground, found by stepping along the ray against `groundAt` (the
    Forge's own `hit()` does this: 0.125 m steps out to 60 m, then halvings). It replaces the y = 0 plane in
    `floorUnder()`, for the headset and the desk alike;
  - the reticle, the hover ring, the path dots and their turns, each laid on `groundAt` at its own point, a few
    millimetres above it;
  - the rig: walking, a step to a point, a jump's landing, the seat drop and arrival. The feet go on
    `groundAt(head.x, head.z)`, eased with the rig's own easing when it changes under them (a stroke, or a lift), and
    never jolted.
- `environment: { floor: false }`, beside `skyline`, `dust` and `constellations`: no kit floor plane, for a world that
  brings its own ground. Split out as its own item, to ship first: `environment-floor-false`.

## Done looks like

- In the Forge, with its workaround removed: pointing at a hill puts the ring on the hill's surface where the ray meets
  it, at the desk and in a headset, and a step lands there. Walking up a hill raises the visitor with it, and after a
  stroke under them they settle onto the new ground in one eased move.
- Every world without `groundAt` is unchanged: same ring, same steps, same draws (the Cathedral look trial still
  judges 50).
- A trial in the kit: a world whose `groundAt` is a slope. The ring lies on the slope at both ends of the reach, a
  step lands at the slope's height, and `canStand` says no where `groundAt` is null.
- Docs everywhere the kit's world handle is described: the kit docs, the template's README/RULES.md, the
  `plugins/bitportal-kit` skills. The template page wired the same as ours.

## Must not

- Cost a world without `groundAt` anything per frame.
- Step the ray against the world's meshes. `groundAt` is the world's own answer, cheap and exact. A world that wants
  mesh picking can answer from its meshes itself.
- Move the visitor while they stand still and nothing under them changed.
