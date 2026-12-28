# Forge · Build one game across several BitPortal worlds

27 December 2026 · Design study for Quest 3S in BitBrowser · [Try Signal Ridge offline](forge-open-world-review.html)

## From the builder’s wrist

1. **What I want.** “Keep the valley I made, let me change the land beneath it, and let me give a player a reason to go over the next hill.”
2. **First use.** Choose a heightmap in a new world. Paint a grove, draw a stream, sculpt a bank and place a workshop. Open **Game**, point to the keeper and choose **After a reply**. Point to the bench and choose **Make a cell**. Walk through it with **Try it**. Point and trigger in VR, click at a desk, tap on a phone. On the tenth trip start at any step with test supplies.
3. **Many places.** Reuse a recipe or encounter and point it at local objects. A region is drawn once. Every player, menu and character reads the same named rule for that region. The builder can see all connected sites without loading them.
4. **What should feel familiar.** Undo removes one gesture. Painting a clearing stays a clearing. Changing a hill never moves a switch. A missing ingredient has a visible reason. The wrist map shows what the player has discovered.
5. **Coming back.** Reopening the editor restores the creator’s layers. Returning to play restores the player’s last compatible checkpoint. Preserve the existing sign-in across approved worlds where supported. Keep guest progress local and explain what is available on this device. A disconnected site leaves a playable way back.

## The central rule

**Only the initial heightmap uses the terrain seed.** Once accepted it is the bottom layer. Everything built above it is authored. No rolling new trees when another district loads. No new river because the maker opened a world in another version of Forge. No change to an existing published game when the generator improves.

Changing the base after editing is an explicit **preview on a copy**, never part of normal play, loading, saving, walking or a Director event. Show the differences with a way back. The player’s game never changes seed midway through a trip. A builder can make an entire world by hand starting on flat ground.

## What the tutorial contributes

The source is Coding Quests’ [How I Made an Open World That Builds Itself](https://youtu.be/DfPt2vHxUOM). The observations use its original English captions and all 14 public storyboard sheets. They establish the examples and sequence. They do not measure continuous motion, device performance or the author’s code.

| Moment | What happens | Forge decision |
|---|---|---|
| [2:31](https://youtu.be/DfPt2vHxUOM?t=151) | A drainage plan guides the surrounding terrain. | Let a river brush shape a bed and banks in its own edit. Preserve course, crossings, outlets and rock edits. A valley in a heightmap is just ground until water is authored. |
| [3:42](https://youtu.be/DfPt2vHxUOM?t=222) and [6:08](https://youtu.be/DfPt2vHxUOM?t=368) | A small tree library covers a hillside through spacing, variation and local exclusions. | A maker can scatter with one brush gesture and then hand-edit any tree. Keep the placements and cleared gaps. |
| [8:57](https://youtu.be/DfPt2vHxUOM?t=537) and [11:23](https://youtu.be/DfPt2vHxUOM?t=683) | Haze gives distance. Nearby grass, distant trees and towns use different amounts of detail. | Keep a cheap skyline visible across the valley. Test what a visitor can see at the lowest detail. Leave distant websites unloaded. |
| [14:14](https://youtu.be/DfPt2vHxUOM?t=854) | A tower, a rock formation and a lone tree compete for attention. A hill delays the tower reveal. | Let the maker mark two viewpoints. Check “hidden from camp” and “visible from the crest” after a terrain change. Pair every landmark with a reason to visit. |
| [15:44](https://youtu.be/DfPt2vHxUOM?t=944) and [16:20](https://youtu.be/DfPt2vHxUOM?t=980) | Starter materials lead to tools and a workbench. Needing resin changes which trees the player notices. | Show where the next ingredient comes from. Test the route with the equipment available **before** crafting. |
| [17:00](https://youtu.be/DfPt2vHxUOM?t=1020) | Night waits for a fire. A tended fire and a prepared bed can bring a visitor. | Let the Director wait for a meaningful player action. Combine a place, a condition and time to start an NPC encounter. |
| [17:55](https://youtu.be/DfPt2vHxUOM?t=1075) | Trees and streams change around a handmade start. The route and nearby supply remain dependable. | The owner wants stronger protection. Keep every authored layer, wherever it is. Validate supplies and routes. Never relocate them automatically. |

## What Forge can reuse

Read in the local source at `0b0bd60ae`, cross-checked relevant paths against `3e77e484f`. These are source findings. A live release and a headset were not tested.

| Existing work | What remains |
|---|---|
| [Generation](../../sites/forge/src/landscape-generation.ts) can generate rivers and vegetation at creation. [ElevationDraft](../../sites/forge/src/elevation-draft.ts) previews elevation changes separately. [Basins](../../sites/forge/src/voxel/basins.ts) orders landscape marks with strokes. | Give the initial pass only height generation. Keep the existing river and planting tools as explicit authoring actions. Preserve original stroke interleaving and clearings through edits, undo, district packing and reopening. |
| [WorldDirector](../../sites/forge/src/world-director.ts) supports events, conditions, named actions, character skills and timers. [PlayRules](../../sites/forge/src/play-rules.ts) exposes eight local cards with sixteen signal channels. [Circuits](../../sites/forge/src/circuits.ts) connects controls to effects. | Show dependencies across cards, inventory, places and goals. Separate the broader Director capabilities from the smaller set currently available to world makers. Use typed, bounded actions. |
| [Game HUD](../forge-game-hud.md) already has a wrist editor, map, meters, menu, inventory and crafting. [Expedition](../../sites/forge/src/dive.ts) has a station check, request IDs and a specific air refill recipe. | Generalize that transaction and its refusal messages to maker-defined recipes, requirements, tools, stats, equipment and rewards. |
| [District atlas](../../sites/forge/src/atlas-editor.ts) locates terrain within one world. [Volumes](../../sites/forge/src/volumes.ts) already route crossings to catalog entries or world addresses. | Add an overworld that links sites by named arrivals, gates and return routes. Loading neighboring land and opening another website are different operations. |
| [Journal](../../sites/forge/src/journal.ts) binds a personal checkpoint to author, world and revision. [Kit saves](../../protocol/12-saves.md) scope saves by origin and slot. | Decide with the kit and client owners how a campaign can carry a small set of facts between approved worlds. An unrelated world must never read the player’s save. |

## How the layers should work

| Layer | What stays put | What the builder can change |
|---|---|---|
| Heightmap | Accepted terrain and its generator version, scale and coordinates | Preview a different initial ground on a copy. Preserve the accepted samples or a reproducible, versioned base. |
| Sculpt and paint | Ordered dabs, hand-cut caves, texture, smoothing and erosion results | Keep the actual shape by default. Offer a relative adjustment explicitly for a lift that should follow new ground. |
| Rivers, lakes and roads | Course, banks, crossings, width, heights, drains and stone edits | Restitch only the requested sections. Flag uphill water, blocked culverts and cut roads before applying. |
| Forests and objects | Actual placements, shapes, deleted instances and empty clearings | Thin, expand, erase or move by hand. A local brush can vary a group while it is being made. Freeze its result independently of the world seed. |
| Gameplay | Stable IDs, entrances, volumes, NPC routes, resources and menu links | Review a blocked arrival, unreachable post or submerged prop. Fix or undo it. Do not move one to make a check pass. |

Layers express ownership and editability. Preserve the real order of operations across them, including a channel drawn before a later cut. Store changed regions sparsely, including removals. A repeated brush may store realized samples or an immutable local recipe with a pinned version and exceptions if it reproduces the identical result. If an old save cannot distinguish planted and generated trees, protect both. Keep its legacy reader. Never infer permission to regenerate from a missing field.

**One coupling to fix.** [field.ts](../../sites/forge/src/voxel/field.ts) uses the recipe seed for height generation and for relief inside a textured stroke. In a local test, two flat 640 m recipes had the same 4 m Mountain dab, 1.6 m height, 25% core, scale 3000, at the centre. With noise zero the 33 samples along the diameter at 25 cm intervals matched. With noise 60, changing only seed 20261108 to 20261109 changed 31 samples, by up to 504 mm. The flat base isolates the stroke effect. Test that the same authored shape remains identical after substituting an equivalent base. Keep the old noise inputs on old saves. Do not replace the shared seed in place.

## A game loop you can lay out on the map

Use **Game → Steps** to point at the actor or object in the world. For each card choose **When**, **Needs** and **Then**. The wrist shows one card and a reason it is waiting. Pull back to a tabletop view to see a path between places. Selecting a step highlights both the source and the destination. The same data supplies the desk view and agent commands. “Why is the lift stopped?” should lead to the missing charge and the bench that supplies it.

| Place and event | Needs | Result and next reason to move |
|---|---|---|
| Camp keeper, choose a reply | First visit | Learn the cell recipe. See a clue to the first signal post. A sign offers the same start if the keeper is away. |
| Post, enter and take wire | Within reach and still stocked | Give one coil once. A second post may require leaving the first path. |
| Bench, press Make | Known recipe, at the bench, two coils | Consume both coils and make one charged cell together. The storm can now begin. Show charge on the wrist. |
| Lift, enter volume | Cell full and destination available | Checkpoint at camp. Offer the ride to the ridge site. Cancelling leaves the charged cell available. |
| Ridge switch, press | Confirmed arrival and charged cell | Discharge once, light the beacon and call the survey crew. If the crew is absent, leave a message at the beacon. |
| Crew, claim scanner | Beacon lit, reward unclaimed | Gain the scanner. Return to camp and reveal an existing transmitter the player could not locate before. |

**A loop needs a reason to repeat.** The scanner changes which places matter on familiar ground. The transmitter can teach a better cell recipe or open a route to a third site. A maker can replace that reward or stop with an ending. Mark repeatable steps and their reset condition separately from once-only story events.

**Menus and character stats.** Start with a bounded number, a range, an owner and reset rules. Examples include personal stamina, equipment charge, NPC trust and shared generator power. A meter observes one value. A menu requests an action through the same check as a world button. Show ingredients held and missing, required tools, station, output and the next unlock. Keep tools distinct from consumed items. Recheck costs and space together before making anything. Repeated presses, agent attempts and delayed replies must leave one result. An NPC can explain or demonstrate a recipe without having permission to grant it. A public layout cannot grant kit Bag possessions.

**Environmental triggers.** Support entering, leaving, holding a button, a dialogue choice, a tool in a socket, a storm beginning and a meter crossing a threshold. Trigger on a change, with a separate reset threshold for noisy readings. Let a maker view the last event, the condition that failed and the resulting state. Put a limit on chained actions. Warn about a key behind its own lock, supplies already spent on another mandatory step, or an inaccessible station. Distinguish a proved shortage from a route that still needs a walk test.

## Overworld across websites

A single game can have a camp website and a ridge website. Give the maker a tabletop map of worlds, entrances and routes. At a smaller scale, the same map shows districts within one world. The visitor sees discovered places, actionable clues and return routes on the wrist. Unknown sites can be hidden from search under the existing [door discovery policy](../backlog/worlds-found-only-through-doors.md). Hiding a listing is not access control.

| Where a fact belongs | Example | Trip behavior |
|---|---|---|
| Authored release | Terrain, placements, recipe and quest definitions | Stay in their published world. Keep the player’s playtest separate. |
| Local scene or host | Pressed switch, live NPC position, room machinery | Reconstruct locally. A personal checkpoint never turns on shared machinery. |
| Personal world save | Locally emptied posts, conversations, last safe entrance | Save through that world’s existing slot. |
| Campaign progress, proposed | Cell available or spent, beacon solved, scanner learned | Only named facts with permitted readers and writers travel. Never pass a raw save, account identity, executable rule or private inventory in the URL. |

For a **first trial**, start with one personal campaign and two controlled sites. The kit and client owners must specify a campaign ID, permitted world identities, named entry points, compatible release versions, fact ownership and transfer support. Keep the existing [Airlock](../../protocol/02-doors.md) for website changes. A quiet in-world transition is suitable for a streamed district. Test XR departure and re-entry in BitBrowser. A new page may need a user gesture.

1. Save a departure checkpoint locally, retain a trip ID and revision, and mark the cell reserved for that crossing. Do not finalize a spend on departure.
2. After the expected destination and entry are verified, accept the minimum approved state once. Treat retried arrivals as the same trip. Confirm who owns the cell before the button can use it.
3. On confirmed cancellation release the reservation. If the outcome is unknown, reconcile the same trip before allowing a second spend. On confirmed return, remember the spent cell and scanner once. Test Back, refresh, offline arrival, a closed tab, revision mismatch, a changed destination and a direct link to the second site.
4. A site without support can still offer ordinary travel with separate progress. Explain what stays behind before leaving. No assumption of shared local storage between origins. A full cross-site campaign needs a kit/client decision and real device tests.

## What the offline study proves

[Signal Ridge](forge-open-world-review.html) uses four 320 m Forge valley heightmaps. Parameters are relief 100, roughness 60, erosion 35, rivers and vegetation off. Heights are sampled every 4 m and rounded to 0.5 m for the drawing. The unrounded centre readings to two decimals were 6.40, 10.83, 11.91 and 6.43 m. The authored floor stays at 10 m. Sketch a hill, clear part of a grove and change the base. A tree in water remains present with a warning. The three-coil option deliberately exceeds the two available posts.

The sketch uses its own small map and step simulator. One reset restarts play while keeping the drawing. Reloading the file discards edits. It does not run Forge in a browser, calculate river flow, verify navigability, persist a campaign or visit a real site.

## Order and acceptance

1. [Protect all authored layers](../backlog/forge-protected-layers.md). Diff old saves, sculpt and water seams, edits, undo and reload before offering new base previews.
2. [Make the loop editable](../backlog/forge-game-loop.md) in a single world first. Reuse the existing [HUD work](../backlog/forge-game-ui-editor.md). Walk the route with a controller and inspect every refusal.
3. [Connect two websites](../backlog/forge-campaign-map.md). Prove arrival, cancellation, recovery and a return reward in BitBrowser before increasing the number of places.

Use Quest 3S at 72 Hz, with page work below 4 ms per frame as the project target. Compare baseline, active brush, map open, card editing, travel and return. Keep generation and path checks off the frame loop. Rebuild only affected regions plus their seams. Use the existing wrist renderer and update on changes. Do not simulate distant websites. Keep save formats, shared permissions and public switches unchanged until integration is reviewed.
