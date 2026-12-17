# Forge interaction review

The primary authoring paths are desktop and VR. Touch starts in the blank editor with Explore available. This is a review of working controls with automated input, not a study with human participants. The live Alpha and its door are released separately.

## Which interface owns the input?

| Situation | Expected result |
| --- | --- |
| Desk with mouse-look preference | Editing needs a free cursor. Entering Edit releases capture without changing the visitor’s saved preference. Explore lets normal navigation take over. F2 switches modes. |
| A Forge shortcut | Dispatch the same action as the Editor or My Worlds tab. Keep hover, focus, unavailable and active states distinct. Only a tool that will act on the next stroke should look active. |
| Arch and Forge | In the workspace only the arch remains from the Portal HUD. Press it to hide the dock and open BitPortal. The Forge mark takes its place and returns to the active tool. Backquote toggles the same BitPortal HUD. Use the toolbar or wrist tile for the editor. |
| Wheel on desktop | No selection or travel through hidden Portal shortcuts. A wheel over the canvas zooms in Overview or changes brush radius when sculpting on foot. Preserve form inputs and native scrolling. |
| Co-op | Approve each editor in Overview. Confirm a shared change on both devices before saving. A late joiner needs the same starting or current revision. |
| 3D skybox | Use a selected save as scenery. In Lighting change origin, angle and scale. Confirm the horizon responds to the sun and disappears in Overview. |
| Wrist or modal keyboard | The kit owns the press. Avoid editing through a panel, treat a held trigger as already down after opening the menu, cancel a drag when taking the model in hand, and keep the active hand in control until release. |
| View or history change | A fade or pending update must not silently apply input to a different tool. Show the busy state. Separate navigation and selection from content changes. |
| Phone | Offer Worlds and Explore from Edit. Use the narrow dock for occasional edits. Keep the kit’s movement, scrolling and keyboard. A two-finger camera gesture must not commit a brush. |

## Tool walkthrough and evidence

Browser checks below use the independent build. Desktop runs at 1100 × 700 and touch at 390 × 844. The shared bar also runs at widths 320, 390 and 1280. Stereo uses a simulated WebXR device. The wrist checks select named console rows and verify the resulting mode. They do not demonstrate that a human can comfortably reach each button with a ray.

| Tool | What to do | What was exercised |
| --- | --- | --- |
| Editor | Open the inspector after selecting an object. Use Build, Terrain and Lighting to change task. | Dock hidden during inspector. Wrist changes sections. Changing section disarms drawing tools. |
| Entities | Move the main entrance, turn the arrow and test arrival. | Desktop drag without remeshing, undo, redo, test position and heading. Touch placement, rotation and dismissal. Simulated wrist selection and trigger placement. Unit cases cover blocked places, water, slopes and replay. |
| Ground attachment | Raise the soil under an oak, then undo. | Desktop checks the live preview, accepted height and undo. Unit checks cover a tunnel, missing soil, recovery, fixed architecture and a terrain light. |
| Room | Drag an outline at least 3 × 3 m. The mint threshold faces one clear adjacent floor or defaults to +Z. Turn rotates the selected entrance. | Real desktop drag, save, reload, W/S through both sides of the 1.5 m doorway. Wrist selection. |
| Wall | Choose Snap for an axis or Free to follow the stroke. | Diagonal desktop wall, reopen by hash, G toggle, undo, solid jambs and wrist selection. |
| Floor | Drag a platform, cross the edge and release movement. | Mouse drag and undo. Keyboard walking onto and off a 20 cm slab. Unit paths for a seam, corners, thresholds, low ceilings and overhead slabs. Wrist selection. |
| Select | Pick a room or bulb and open Editor. | Click the room, repaint, enter a width, move X by one snap, delete, undo and compare the original root. Wrist selection. Bulb selection by pointing still needs hardware evaluation. |
| Trace | Draw a curve, a concave floor and an irregular room. Move the door, then undo. | Desktop all three shapes, saved hash reopen, simulated XR trigger stroke and undo. Unit tests check empty corners and a rotated entrance. |
| Path | Draw over hills or at fixed height. Drag the first gold point. | Mobile touch on hills, desktop reshape and undo, unit checks on sloped paths. |
| Alignment | Cycle Hints, Magnet and No hints independently of Snap. | Desktop magnet endpoint, cue and dismissal. Unit checks for door, edge and free placement. |
| Direct manipulation | Pull a gold edge, rotate with violet and drag a selected surface. | Desktop resize, rotation, undo and controller pull in simulated VR. Unit checks cover rotated collisions, connected movement and cancellation. |
| Architecture | Join two rooms, move the partition, cut away roofs and walk the approach. | Desktop connection, partition drag and local roof visibility. Unit checks cover both directions of a stair and rotated shared entrances. |
| Freeform fittings | Trace an L, apply Orchard, toggle Inside and walk the stairs. | Browser kit change, roof visibility, hash reopen and two-way keyboard walk in the Orchard example. Unit tests cover four profiles, both windings, rotation, window holes and blocked treads. |
| Plant | In Terrain plant an oak, a pine and grass. Erase a patch and undo. | Desktop strokes, erase, undo and reopen. Simulated headset trigger planting. Unit checks for changed heights, counts and cancellation. |
| Brush defaults | Change Standard to Fine. Override snap, height, thickness or color. | Fine changes snap to 25 cm without changing the current selection. Preset validation refuses bad versions, hashes, fields and limits. Existing brushes keep concrete dimensions. Individual custom combinations need human review. |
| Erode | Sweep a channel. Change pattern and depth. On natural terrain change Rock slope and Rock layers. | Desktop cross-chunk drag, undo, redo, reopen, paint without worker jobs, touch sweep and undo, simulated headset trigger sweep and undo. Check exposed faces in both eyes and near the ground on Quest 3S. |
| Raise / Add ground | Hold and sweep. Wheel changes radius on the ground. | Mouse and simulated controller strokes. Check one stroke, no unintended step, air at the eyes, and eased support after an edit. |
| Dig | Sweep through a hill, then undo and redo. | Mouse stroke, exact root recovery, wrist selection. |
| Light | Tap a surface. Adjust tint, power and range. | Desktop placement and individual changes followed by undo. Reload checks light count. Wrist selection. Check bulb aim, falloff and placement height in headset. |
| Kits | Select a sample, paint or use one tool. Expand Mix and share only when needed. | Browser capture and paste preview, undo, natural terrain and kit radius. Wrist tab entry. Real headset keyboard and clipboard still need testing. |
| Sky and lighting | Change sky, ambient strength, sun strength, direction and altitude. | Each desktop setting changes the root without generating additional voxel mesh bytes. A lighting edit survives the simulated device-to-device save. |
| Undo and Redo | Use dock, Ctrl/Cmd+Z and redo, or B/Y while editing. | Desktop Ctrl+Z/Y and dock buttons. Simulated B restores the pre-stroke root. Check Y and left-handed comfort on device. |
| Overview / God’s eye | Zoom, pan and fit. Use one grip to move, two to scale and turn. | Room tool survives entry. Fit returns to framing. Touch pinch and simulated two-grip scale preserve the revision. Unit checks cover midpoint, yaw, clamping and one-hand release. |
| Walk / Ground | Pick a level landing or return to the previous position. | Desktop Walk returns to 1:1. Simulated headset exits Overview. Test near walls, on sloped terrain and under stacked decks before expanding level support. |
| Explore / Edit | Put away tools and roam. Return with F2. | Mouse and keyboard with intense movement enabled. Touch starts with the editing strip and a Worlds shortcut. |
| My Worlds | Save, reopen, estimate the size, review sharing and back out. | Device-local save, mock encrypted relay round trip, size preview without signing, reopened private revision in a clean browser. No public post. |

## Physical review still needed

In Entities on Quest 3S, try both hands. Place the group beside water and on an upper floor. Check visibility of the facing arrow, crosses and wrist message. Test arrival and compare the height, direction and comfort fade with entering a door. With another editor connected, reshape a planted hillside across a chunk boundary. Check both views for floating roots and compare frame times against an untouched patch.

1. On Quest 3S in BitBrowser enter directly and through Cyberspace. Compare the wrist, arch and keyboard while standing and seated. Try the left trigger as well as the right. Check that pressing UI never places a light or walks the visitor.
2. Build the same room at three scales. Grab while drawing, lose a hand, re-grab, and walk through the opening at normal and slow speeds. Check edge drops, narrow corners, low overhead objects, uneven ground and stacked supports. The current system follows one terrain layer plus analytic slabs. It is not a general multistory physics solver.
3. On a Quest 3S draw slowly and quickly over hills. Check hand jitter at three scales, guide visibility in both eyes and comfort when pulling a point near an edge. Walk from a path through a traced door. Measure frame time while dragging and on release.
4. Keep head tracking natural. Turn, crouch, stop and lean near the lintel. Observe transitions and motion discomfort. Verify reachable areas for physical tracking separately from artificial movement.
5. Open the Orchard sample and check the window frames, roof and path at grazing angles. Plant, erase and undo in both hands. Use a dense sculpt and four lights. Measure frame times, hitches on first use, memory, menu latency and two-hand comfort on the headset. Desktop and emulated runs cannot establish 72 Hz.
6. Sign in to the same account on a headset and laptop. Save, refresh, open, change devices, test interrupted uploads, restore a copy and compare the root. Keep public sharing off during private testing.

Run the [Forge checks](README.md#verification), then run the kit’s game standard against the independent build with `GAME_DIST="$PWD/sites/forge/dist" GAME_ORIGIN=https://forge.bitblocks.network npm run trial -- trials/game-standard.mjs`. The standard tests the first Forge tab. The sign-in row is in My Worlds and requires a separate check.
