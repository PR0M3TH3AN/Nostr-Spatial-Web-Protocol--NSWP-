# Pump House workshop

Open [daylight](https://forge.bitblocks.network/?recipe=/pump-house.json) or [dusk](https://forge.bitblocks.network/?recipe=/pump-dusk.json). These are editable samples under Worlds. The bare editor still starts blank.

Select **Explore**. Use **OPEN GATE** by the entrance, wait for clearance and go inside. Look back at the entrance and use **VENT**. Watch the particle direction change as the gust crosses the fire. **RESET FAN** returns the volume. To restore the whole scene, return to Edit and enter Explore again.

## Animate a door or a prop

1. Choose **Entities → Effects & timeline → Place → Gate**. Place it across an opening. **Select placed effect** cycles through placements. A selected effect moves on the next tap. Use **Duplicate as brush** to make a separate copy.
2. Adjust the start coordinates, width, height and depth under **Place**. The gate blocks walking while it covers the opening. Leave enough space for its travel.
3. Under **Timeline**, enable **Animate position**. The gate starts with a 3 m lift over 2.5 seconds. Set end offsets in millimetres, delay and duration in milliseconds, then scrub between the diamonds. The preview leaves the saved start intact. Choose Smooth or Linear.
4. Give a toggle sign or a trigger volume the same signal number as the Director channel, from 1 to 16. Zero starts automatically. **Return when released** reverses travel when the signal clears. Turn it off for a one-way move.
5. For a custom model use **Animate Studio copy**. Select one copy, set its starting X and Z and its height above its support. Other copies keep their poses and use the same mesh. Studio copies are decorative. Use a Gate for a moving barrier.

Each track has two position keys. A channel can coordinate several tracks with different delays. Emitters, panes, valves and gusts can also travel. This first timeline does not rotate, scale or edit curves. Motion and particles restart locally on entering Explore. Co-editing shares the authored data, without synchronizing live simulation clocks.

## Paint a fire and blow it out

* Choose **Paint particles**, adjust the diameter and drag across a floor. The first point ignites first. Each stroke is one undo step. Under **Particles** choose the recipe and set spread speed. Zero fills the connected area immediately. Try Steam or Embers on the same path. Recipe edits affect all users of that recipe in this world.
* Add a **Mask** and choose Box, Sphere or Cylinder. **Exclude inside** cuts away space. **Keep inside** limits particles to the union of the keep volumes. Exclusions take priority. Masks affect all particle sources and live particle centers, including impacts. Set a channel to switch a mask. Keep the ignition point clear and leave a route around the obstacle within the paint.
* Paint follows a bounded horizontal grid with sampled stroke heights. Steep steps can disconnect it. Very thin barriers can fall between samples and long curves can exhaust the grid. Use several short strokes for complex areas. Ordinary walls do not automatically block particles.
* Place a **Wind volume** beside the stroke. Turn sets the wind direction. The box stays axis aligned. Feather increases the soft edge as a percentage of the half extent. Set the track to sweep over the ignition point and give the vent switch a separate channel. Above 55% effective strength at the source, the whole fire patch goes out. Switch the fire's own channel off and back on to relight, or restart. Short separate patches let the gust put out sections in succession.
* The example uses channel 1 for the gate and 2 for the fan. Fire combines a flame, embers, smoke, a shared glow and a small heat shimmer sampled from the room. Particles do not spread to unpainted surfaces or cause gameplay damage.

## Finish the room

* **Impact** assigns concrete, plaster, metal, earth, water, timber or glass to building and ground slots. Pick a burst, mark and sound. Test by tapping in the scene. The preview uses temporary marks. Permanent decals use the decal tool. Portable weapons would need an impact callback to trigger the same responses in play.
* Place a **Reflection probe** in the room. Size its box to the interior and use **Bake room** after changing the set. The silver helper marks the viewpoint. Static room surfaces supply reflections for shiny finishes and glass. People and other moving objects do not appear in this cube.
* **Glass** changes all workshop panes. Try Stained at dusk, then adjust leading, pattern size, roughness and edge reflection. This is approximate transmission. Place a **Lamp** and enable **Cached spotlight shadow** under Light. Static shadows refresh on edits or activation.
* Under **Maps** choose a finish and import local PNGs up to 2 MB each for color, normal, roughness, metalness, occlusion, emission and opacity. The editor downsamples to 32 × 32 and packs three layers into one texture array. Adjust repeat and mix. Opacity cuts holes. High-resolution remote packs remain future work.

## Reuse and limits

Use **Capture … in kit** to save one reusable placement with its relative path or track. Under **Kits → Mix and share**, choose **Capture current kit as**, then **Copy kit code**. Preview the code in another world and choose **Use effects** to apply the palette without replacing the architecture. Choose **Use kit …** under Place and tap to stamp it. Reconnect channels in the destination. Share the world for the full layout. The kit stores data and embedded tiles. It never contains scripts, baked images or live particles.

* Per scene, 24 placements including up to six strokes, eight masks, one lamp and one probe. Each stroke has an origin and up to 80 offsets. Growth visits up to 2,048 connected cells per stroke.
* One instanced batch holds up to 256 particles. There are 24 temporary decal slots and 48 authored decals. The cube renders one 128 × 128 face per bake step and swaps after six. The 256 × 256 local shadow turns off in overview or beyond 14 m.
* Run the Forge build and then `npm run trial -- trials/forge.mjs --pump --vulkan --stereo` from the repository root under the shared heavy runner. The trial compares the same building with and without the workshop additions. On a Quest 3S, check the wrist inspector, slider reach, eye comfort, frame time during a bake, walking under the moving gate and repeated vent activations. Compare the same viewpoints with the performance monitor. Browser stereo trials cannot establish headset frame rate.
