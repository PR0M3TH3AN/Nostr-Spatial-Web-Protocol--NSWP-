# Pump House workshop

Open [daylight](https://forge.bitblocks.network/?recipe=/pump-house.json) or [dusk](https://forge.bitblocks.network/?recipe=/pump-dusk.json). These are editable samples under Worlds. The bare editor still starts blank.

Select **Explore** or press **F2** to play. In the editor a press edits the world. In Explore, face a control within two metres and press **E** or **F**, click or tap it, or point and press **A** or squeeze the controller trigger. In Pump House, **X** jumps. On a phone tap **Use** when the target comes into reach. The whole panel is a generous target. The large text describes the next action. The smaller line shows the current signal state.

* Try the brass wheel, the door itself or **OPEN GATE**. Wait for the gate to clear. Both panels and the wheel use signal 1. An inside control also operates the gate.
* At the back, turn the left wheel for **VENT** (2). The gust crosses the fire, leaving ash behind. **RESET FAN** returns the gust. The right wheel starts the pump with steam and a water loop (3). **IGNITE** (4) on the right wall sparks a separate flame.
* Outside, try the lift on the left (5) and the stack of boxes on the right. Returning to Edit resets the simulation without changing the recipe.

### Try the crates

Face the single crate to the right of the gate and press **E** or **F**. Look up, walk or turn to carry it. Press Use again to let go. You can also tap the prompt. In VR, point the right controller and hold the grip, then release to drop. The alternate A or trigger action toggles pickup. A damped pull moves the box through physics. Obstructions, lost tracking or leaving Explore can release it.

Try the pond beside the building or drop a crate into the painted fire. Under **Rigging** adjust **Allow pickup**, **Buoyancy** (0 sinks, 100 is neutral, 165 floats like wood) and **Burn time** (0 is fireproof, otherwise 1–60 seconds). Fire darkens the box, emits flames and smoke, crackles and eventually breaks it. Submerging more than a quarter of the box puts it out. Flotation uses the water height at the center and the authored box height. It ignores visual ripples, rotation and currents. Fire contact checks the active painted front and looping emitters, not individual sparks. Crates don't ignite other crates.

### Trigger machinery with an item

In Explore, equip the dart blaster. Aim at the single crate beside the stack and fire to push it. Shoot the orange top crate to break it and toggle the lift on channel 5. A held primary action gets the click or trigger on crates and hit-enabled fixtures. Use E/F, the touch prompt or a grip for pickup. Unequip to click a crate again.

Under **Rigging**, set **Item push** from 0 to 8 for a crate. The default is 6. Zero disables the push. Set **Hit toggles channel** on a crate, gate, valve, lift or glass pane. Zero disables the trigger. A nonzero setting toggles that circuit on each local projectile landing that the kit reports on the fixture. The receiving world chooses the channel and material response. Hits use the timber, metal or glass burst and sound without leaving a decal suspended in air when a prop moves. For glass the projectile must actually collide with the pane. The kit ignores nearly transparent surfaces.

## Bind Use once

**World Settings → Use controls** maps USER_ACTION to E, F or both, the controller trigger or A plus trigger, and the touch prompt. **HUD → Use controls** (on the wrist, **Use prompt**) edits the same touch label and positions the prompt left, center or right. Test with Explore. Aim at a reachable button, valve or gate. Toggle a signal to change the action text. Volumes still react automatically when entered.

The tree quality switch in Settings is a device preference. Visitors can find it in Travel. It does not change the design. Plain oaks now use the realistic style up close. Previously customized forms and explicit styles keep their design. At most five nearby detailed oaks use the highest tier, up to 24 use either of the two closer tiers and the rest use distant meshes.

## Give players feedback

1. Choose **Signs → Make a push button**. Write the action, such as *Start pump*, and its **When on** action, such as *Stop pump*. Set status text separately, for example *Stopped* and *Running*. Use short verbs and keep panels near hand height.
2. Pick a raised button on the right or left, or choose **Panel** for a flat interactive surface. A raised cap depresses when its signal is active. Its color, label and status give redundant feedback. Use a Display with the same signal for a separate status board.
3. Choose a signal from 1 to 16. Match it on receivers under **Entities → Effects & timeline → Timeline**. The sign inspector lists matching effects. A trigger volume can drive the same signal on entry and release it on exit. Raised gate panels show OPENING, CLOSING or WAIT until travel finishes. A red cap signals a lock, an obstruction or a missing track. **Gate needs channel** pauses motion until a separate channel is active. Use a different channel from the gate's command. If the next gate pose intersects the local player it waits and shows BLOCKED. A tilted crate in the way shows JAMMED. Remove it to resume. Each player checks their own body locally. In **Timeline → Last play**, inspect up to 16 recent signal changes, newest first. Start a new playtest or load a different world to clear the trace. This history stays on the device and is never added to the recipe.
4. Add a **Sound** placement for a one-shot or looping sound. A valve can have its own turning sound. Use a burst emitter for sparks and a looping one for fire on the same signal. **Particles** changes the recipe audio, volume and deposited decal. Deposits appear on nearby ground or floor under an active source, up to six per stroke and 24 per play session at once. They survive extinguishing until reset. Particle trajectories do not each run a collision test.

## Physics, cables and shade

Choose **Rigging** to place a crate, cable, valve or lift. Set a mass and break speed (zero keeps the crate intact). A positive Director channel kicks a crate on its rising edge. Walking into it and local projectile hits also impart force. The first Explore with boxes loads Rapier on demand. Up to 12 boxes use a 60 Hz fixed step with up to three steps per frame. Terrain uses a coarse heightfield. Regular structural brushes and moving gates and lifts collide. Freeform sketches, caves, plants and arbitrary models have no rigid colliders yet. Breaks use a timber chip effect.

For a shared playtest, end co-editing, join the same BitPortal room, open the same saved revision on both devices and enable **Team → Share physics in Explore** on each before entering Explore. Published play uses the current room automatically for worlds with crates or machinery. With no room, physics runs locally. The earliest reported Explore start simulates, with the lowest room key breaking ties. This assumes comparable device clocks. Leaving transfers simulation from the latest received pose, including velocities and burn progress. It does not transfer the editor host or grant save rights.

The room carries one bounded value per second. Players interpolate up to four crate poses per update. Crates, gates, lifts, valve channels, cable reels and extinguished fire can catch up on arrival. A peer's pickup or shot can take a round trip to appear. One holder wins per crate and stale grips expire. This is cooperative play, with no independent verification of remote hand position. A local player blocking a gate may see a different position until they move away.

Only channels used by effects are shared. Rapid changes can collapse into one final state. Shared levels refresh panels without replaying a press, prize, dialogue or travel request. A timeline cannot trigger automatic travel after another player participates in this run. Use a local button or travel volume instead. Studio-only animations, one-shot audio and individual particle paths are not synchronized.

The room-only `forge:physics` value contains the revision hash, play start time, transient room and holder identifiers, crate motion, pushes, grip targets, effect channels and bounded timeline positions. When a strip exceeds 4096 bytes, the oldest poses drop first. No private draft geometry or text is sent. The two-profile test is `npm run trial -- trials/forge-room.mjs --physics` after building the sites.

For a cable, tap the first surface, select the cable, then **Pick second anchor** and tap the other surface. Either end can instead follow a numbered fixture. Set sag, thickness, color, braid and optional pulley height. With **Tension** at zero the cable is decorative. For a working hoist, attach B to a crate, place A above it, dial sag down to zero, set tension near 90%, set **Reel in on signal** to 1500 mm and choose a channel. Place a switch on that channel. The winch reels in while on and pays out while off. Add one guide above the first anchor and optionally a second guide with XYZ offsets from the first anchor. The same 18 rendered segments follow the new path. One or both ends must be crates for the physics to have an effect. The spring pulls at the center of mass and can stretch. The cable itself does not collide with geometry. Guides are fixed. The crate's pose is shared, while the winch is operated on the simulator. A kit capture keeps the style and offsets. Reattach scene-specific pins after importing.

**Light** adjusts interior and canopy shade separately. Regular roofed rooms and tree clusters bake into a shared 256 × 256 field. This dims skylight and sunlight without dimming local lamps. It approximates one vertical interval per column, so stacked stories, window openings and freeform roofs may need manual lighting.

## Animate a door or a prop

1. Choose **Entities → Effects & timeline → Place → Gate**. Place it across an opening. **Select placed effect** cycles through placements. A selected effect moves on the next tap. Use **Duplicate as brush** to make a separate copy.
2. Adjust the start coordinates, width, height and depth under **Place**. The gate blocks walking while it covers the opening. Leave enough space for its travel.
3. Under **Timeline**, enable **Animate position**. The gate starts with a 3 m lift over 2.5 seconds. Set end offsets in millimetres, delay and duration in milliseconds, then scrub between the diamonds. The preview leaves the saved start intact. Choose Smooth or Linear.
4. Give a toggle sign or a trigger volume the same signal number as the Director channel, from 1 to 16. Zero starts automatically. **Return when released** reverses travel when the signal clears. Turn it off for a one-way move.
5. For a custom model use **Animate Studio copy**. Select one copy, set its starting X and Z and its height above its support. Other copies keep their poses and use the same mesh. Studio copies are decorative. Use a Gate for a moving barrier.

Scrub between 1% and 99% and press **Add key** to insert a stop on the current path. Select its diamond to edit offsets or remove it. Up to eight intermediate keys fit on each track. Offsets and yaw turns are relative to the start. Repeat an offset at a later key for a pause. Smooth eases into each stop. Linear keeps each segment at a constant rate. A yaw turn rotates about the object center, including its gate collision. A gust turns its direction and box together. Emitters only move.

**Send channel** fires on crossing a key in Explore. Connect it to a Sound or another track. For example, set a gate's end channel to 6 and place a Snap sound on 6. The latch clicks when the door finishes moving. Running backwards turns that channel off when leaving the key. Channels are shared switches, so use an unused number for each independent event. Scrubbing sends no signals. Motion and particles restart locally on entering Explore. Shared edits carry the authored data. Live playback clocks are still local.

## Paint a fire and blow it out

* Choose **Paint particles**, adjust the diameter and drag across a floor. The first point ignites first. Each stroke is one undo step. Under **Particles** choose the recipe and set spread speed. Zero fills the connected area immediately. Try Steam or Embers on the same path. Recipe edits affect all users of that recipe in this world.
* Add a **Mask** and choose Box, Sphere or Cylinder. **Exclude inside** cuts away space. **Keep inside** limits particles to the union of the keep volumes. Exclusions take priority. Masks affect all particle sources and live particle centers, including impacts. Set a channel to switch a mask. Keep the ignition point clear and leave a route around the obstacle within the paint.
* In **Particles**, **Follow surfaces** grounds a painted fire on slopes, floors and fixed Studio meshes. Use **Free space** to suspend a stroke. A surface stroke samples up to 2,048 cells around the traced height, checking neighbouring cells and their midpoints. A drop, a wall or water can stop the front. Masks reroute it without resampling geometry. Use short strokes on steep slopes. Vertical faces, moving props and spreading outside the painted area need separate effects.
* Static geometry uses full-detail triangles even when the view switches LOD. The extra index for sketches and static copies stops at 24,000 triangles, 100,000 references and 512 entries per metre-square bin. Dense meshes can lose contact detail. Moving gates block direct heat rays but need a linked mask to change the spread path.
* **Fire damage** defaults to 0. Set 1–100 HP/s for a painted fire or looping flame and add a Health meter in Game HUD. The strongest flame touching the player's feet drains local health during play. Stepping away allows recovery. Depletion gives a warning and does not change BitPortal account health or cause travel. Both the damage setting and surface choice travel with the effect stamp.
* Place a **Wind volume** beside the stroke. Turn sets the wind direction. The original box is axis aligned. Timeline turns rotate it. Feather increases the soft edge as a percentage of the half extent. Set the track to sweep over the ignition point and give the vent switch a separate channel. Above 55% effective strength at the source, the whole fire patch goes out. Switch the fire's own channel off and back on to relight, or restart. Short separate patches let the gust put out sections in succession.
* The example uses channel 1 for the gate and 2 for the fan. Fire combines a flame, embers, smoke, a shared glow and a small heat shimmer sampled from the room. A burning crate can ignite a neighbouring combustible crate after 0.6 seconds of burning. The host checks reach and obstructions independently of the visible particles.

## Finish the room

* **Impact** assigns concrete, plaster, metal, earth, water, timber or glass to building and ground slots. Pick a burst, mark and sound. Test by tapping in the scene. The preview uses temporary marks. Permanent decals use the decal tool.
* Place a **Reflection probe** in the room. Size its box to the interior and use **Bake room** after changing the set. The silver helper marks the viewpoint. Static room surfaces supply reflections for shiny finishes and glass. People and other moving objects do not appear in this cube.
* **Glass** changes all workshop panes. Try Stained at dusk, then adjust leading, pattern size, roughness and edge reflection. This is approximate transmission. Place a **Lamp** and enable **Cached spotlight shadow** under Light. Static shadows refresh on edits or activation.
* Under **Maps** choose a finish and import local PNGs up to 2 MB each for color, normal, roughness, metalness, occlusion, emission and opacity. The editor downsamples to 32 × 32 and packs three layers into one texture array. Adjust repeat and mix. Opacity cuts holes. High-resolution remote packs remain future work.

## Reuse and limits

Use **Capture … in kit** to save one reusable placement with its relative path or track. Under **Kits → Mix and share**, choose **Capture current kit as**, then **Copy kit code**. Preview the code in another world and choose **Use effects** to apply the palette without replacing the architecture. Choose **Use kit …** under Place and tap to stamp it. Reconnect channels in the destination. Share the world for the full layout. The kit stores data and embedded tiles. It never contains scripts, baked images or live particles.

* Per scene, 24 placements including up to six strokes, eight masks, one lamp and one probe. Each stroke has an origin and up to 80 offsets. Growth visits up to 2,048 connected cells per stroke.
* One instanced batch holds up to 256 particles. There are 24 temporary decal slots and 48 authored decals. The cube renders one 128 × 128 face per bake step and swaps after six. The 256 × 256 local shadow turns off in overview or beyond 14 m.
* Run the Forge build and then `npm run trial -- trials/forge.mjs --pump --vulkan --stereo` from the repository root under the shared heavy runner. The trial compares the same building with and without the workshop additions. On a Quest 3S, check the wrist inspector, slider reach, eye comfort, frame time during a bake, walking under the moving gate and repeated vent activations. Compare the same viewpoints with the performance monitor. Browser stereo trials cannot establish headset frame rate.

### Contact shadows and firelight

Under **Light**, tune **Contact shadows** for corners and plinths, **Interior shade** for the daylight floor and **Firelight** for the moving warm pool. One 128 × 64 × 128 byte field stores nearby structural surfaces in recipe coordinates. A rebuild stops at four million cell visits. Very large scenes lose fine contact detail and later brushes may be omitted. Moving boxes and doors sample the field but do not rebake it. This is approximate local shading. Both eyes share one flickering light. About eight times a second it chooses a nearby visible fire or burning crate and favours the current source to reduce switching. The light has no shadow pass, so spill around thin partitions is still possible.
