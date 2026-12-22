# The Forge: water that moves, floats things and meets the shore

- **Asked:** 2026-12-22, by the owner, in the Forge session: "and can we drasticly improve our water simulation and
  shore line and other water features? Something like this? So long as we can get performance on Quest to allow it."
  With it came notes on Three.js Water Pro and two public ocean projects.
- **Decided:** 2026-12-22, by the owner ("yes, write the water steps into the roadmap there"): the steps below, right
  after the building designer and before shadow types and window rays.
- **Who:** the Forge session.
- **State (2026-12-22):** asked. Nothing is built.
- **Related:** [forge-lights](forge-lights.md), [forge-pbr-materials](forge-pbr-materials.md),
  [forge-engine-areas](forge-engine-areas.md).

## What the Forge has today

- Ripples, two simple rolling waves, shoreline foam, sky reflections, rivers, waterfalls with spray, and an underwater
  view.
- Floating things follow the flat water level. They ignore the waves (`sites/forge/src/dynamics.ts`).

## Wanted, in this order

1. **Floating that follows the waves.** Boats, crates and swimmers rise and tilt with the water that is drawn. In a
   shared room everybody sees the same wave at the same time.
2. **A real shoreline.** Large waves shrink in the shallows while small ripples stay. Waves roll in, run up the beach,
   and leave wet sand and foam. **Measured on a Quest 3S before the next steps are built.**
3. **Better waves.** Several wave sizes together, so no pattern is seen to repeat. On a Quest they are worked out
   beforehand and played as a loop.
4. **Foam that lasts.** Whitecaps drift and fade, and boats and swimmers leave a trail.
5. **Rivers and waterfalls.** Foam round rocks, better splash and mist.
6. **Light in water.** Moving light patterns on the bottom, and a glow through the tops of waves.

A live simulation of a whole ocean, and reflections of the whole scene, are for strong computers only.

## On a Quest

Water that fills the view is drawn over everything behind it, in both eyes, so each added layer costs. Over its budget,
a world takes the cheaper version by itself, and the builder can preview that version, as with
[the lights](forge-lights.md#the-light-budget). How each step will run on a Quest is an estimate until it is measured.

## What to learn from, and what not to take

- Three.js Water Pro is commercial. Nothing of it is copied.
- [Tidewater](https://github.com/dgreenheck/tidewater) (MIT) runs on WebGPU, and the Forge on WebGL. It is worth reading
  for how waves weaken near the shore and how a boat follows them.
- [Clean-room FFT Ocean](https://github.com/booherbg/clean-room-fft-ocean) (MIT) runs on WebGL2 and recommends a desktop
  graphics card. It is worth reading for lasting foam and for reading the water's height cheaply.
- Code taken from either keeps its licence notice.

## Done looks like

- Each step has a before and after measured the same way on a Quest 3S at 72 Hz.
- Every water setting works on a flat screen and in VR.
- A world saved before a step opens unchanged. A new look for its water is the builder's choice.
