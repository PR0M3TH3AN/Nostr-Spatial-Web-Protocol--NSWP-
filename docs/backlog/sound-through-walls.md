# Sound shaped by walls and rooms

- **Asked:** 2026-12-11, by the owner, after a video of a 2D game's ray-traced audio (J.A.R.E.D.: walls muffle by
  material, rays find reflected paths): "Is a spacial/ray traced audio system like this one or a 2D game something we
  could do in our low end browser 3D VR experiences? I dont want to spend too much compute on it but it soulds like it
  might be a good way to add dimension and atmosphere to our spaces and worlds without too much trouble."
- **Who:** NSWP builder (kit), after the HUD and sign-in work (the owner's word of 2026-12-11: UI/HUD and sign-in first).
- **State:** asked; the shape below is the orchestrator's recommendation.

## What the kit has today

- A world's echo, as data (`ctx.acoustics`, `room-echo.ts`, kit 0.130.0): one room sound for the whole world, a
  convolver or four cheap feedback delays, and the visitor's "Room echo" switch.
- Voices and the choir placed with HRTF panners; people's sounds as three.js PositionalAudio; distance fall-off.
- Nothing knows about walls: a sound behind a wall is a nearer sound turned down.

## The cheap version, in three parts (no per-sound ray tracing)

1. **Through walls (occlusion).** For each sound that is loud enough to matter, a few times a second (not every frame),
   one ray from the listener's head to the source against the world's simple collision shapes. If something is in
   the way, the sound's own low-pass filter and level glide to that material's numbers (stone dull and quiet, wood
   less, glass a little). A world names a wall's material as data; unnamed walls are "solid". Cost: a handful of rays
   at about 5 Hz and one BiquadFilter per sound, which Web Audio runs off the main thread.
2. **Rooms of their own (zones).** A world may give an area its own echo (a box or a shape with `acoustics`), and the
   kit glides between them as the visitor walks: a small metal room sounds tinny, a cavern long, outside dry. No rays:
   the room's size and materials pick its echo once.
3. **Optional, later: a few early reflections** from the nearest walls of the room the visitor is in, as short delays,
   only if 1 and 2 leave spaces sounding flat.

Not proposed: the video's 48 rays with 3 bounces per sound. In 3D with many sounds that is main-thread work every
update for a difference the cheap parts get most of.

## Done looks like

- A world names materials and zones as data, in the template too, and the kit does the rest; a world that names
  nothing sounds as today.
- A trial: a source behind a stone wall is darker and quieter than the same source in the open at the same distance,
  and walking from a small room into a hall changes the echo without a click.
- Measured on a phone and in the made-up headset: no frame-time cost a trial can see; the owner hears it on the
  Quest 3S with Bluetooth headphones.
