# Forge Alpha

**[Split Falls](kits.md#layered-waterfalls).** Open `/?recipe=/split-falls.json` or select **Split Falls · Layered streams** in Worlds. Try **Water → River & falls → Rocks** and drag a boulder. Switch to **Layer** to draw another stream over it without widening the ravine.

**Preview.** Choose **Game lighting** to see the authored sky and weather, **Neutral lighting** for steady light without the sky, or **LOD wireframe** to see detail change as you move. Mint and blue show the finest terrain, violet and pink the middle bands, orange the coarsest. Grey marks geometry outside the colour bands. These controls also work on the wrist and leave the saved world unchanged.

**Editing at a distance.** Select Pan and zoom into a corner of the map in LOD wireframe. The detailed terrain and nearby scenery follow the area in view. A visible brush takes priority so its stroke can cross a page boundary. Looking away from the table keeps the last neighbourhood loaded.

**Bellwater 640 m (experimental).** In Worlds, choose **Bellwater · Stream & sculpt 640 m** to try regional loading. Enter edit mode, drag across a page boundary and undo the stroke. The regional journal stays on this device. Choose **Worlds → Save full copy** to fetch the remaining pages and unlock all tools. **Bellwater · Edit 640 m** starts with the full recipe. Choose 640 m under **New world size** or open `/?size=640` for a blank map.

**Larger landscapes.** Open a full 640 m copy, then **Worlds → Local districts · Experimental → Start local atlas from 640 m copy**. Save and open a neighbour to extend the landscape. Terrain strokes carry across edges. Water, objects and gameplay stay within each district. The [atlas instructions](storage.md#sparse-district-atlas) cover local saves and optional public links.

**Test the open map.** Use **Settings → Speed test · this map · 30 s** or activate a performance sign in play. Walk or look around for 30 seconds. The [local test](benchmark.md#test-the-open-map) reports frame times, FPS, draw calls and triangles on your device. Your map stays open.

**Performance tests.** Open the Forge's menu, on your wrist or at a desk, and choose **My Worlds → Performance tests**. One press on a row starts a test. Its map opens, and in VR the test begins by itself once the map is still. No panel hangs in the world: the answer is said at the end, and the Forge's tile on your wrist opens on the whole result, with **Run it again** and **Back to Forge**. When a test ends, its result goes to BitPulse by itself. A line beside the tests says what goes, before you start one, and who can read it: BitPulse's operator and the operator's own AI assistants. **Share test results**, right under it and under each result, switches that off; a result then stays in this browser, with **Send** for that one. Nothing goes where the browser asks not to be tracked. A result BitPulse didn't take, or whose page closed too soon, is kept in this browser (the five newest) and stands beside the tests with **Send again**. A test that can't begin yet says what it waits for, and gives up after a minute and a half with the reason. The rows are **Speed test** (Bellwater 640 m), **Trees, land and sea** (Palm Bay) and **Sculpting**. **Watch a house go up** has a builder put up a house beside you in Bellwater and take it away, three times, and says whether the picture held (`src/watch-house.ts`). **Sun shadows**, in BitBrowser only, switches the sun's shadows on and off at three places and says what they cost and whether a walk would hitch (`src/shadow-test.ts`). In BitBrowser **Smaller picture** stands first, in the speed test's place for now; the **Quest 3S test** station near the entrance still starts the speed test. With `?tests=all` in the address, all of them stand there, and **Drawing order** and **Empty room** too; the empty room sends nothing yet. **Sculpting** opens Lantern Tarn on the table with Raise chosen, and says one short step at a time: three lines close up, then three on the whole map. Then a second map opens by itself, a made-up one where many strokes lie over each other (`src/crowded.ts`): three lines close up on its hills, three with the large brush across a river in a wood, and three with it over the hills. **Stop here** ends that part with what was drawn. The test sets the view and the brush for each step, so that every line leaves a ridge that can be seen, keeps the frame-rate board out of the way, and gives your own brush back at the end. It sees by itself when a step is done, counts only lines that the ground took, and says a step again in other words when nothing happens. For each step it reads how far the ground runs behind your hand, how long it takes to finish after you let go, the lowest frame rate and the longest frame. At the end its one question comes up on your wrist, and the answer goes with both maps' results. The last line compares the small brush on the two maps. The step and the result stand on a tab of the editor's menu, **Sculpting test**. **Empty room** opens a page of its own (`/empty-room/`, `src/empty-room.ts`) with one cube and none of Forge: for about two minutes a load grows in steps (`src/room-steps.ts`), and a panel then says what the browser needs for itself in a frame and how much page work it held at the headset's rate, both alone and on top of half the see-through layers it can carry, and from that whether page work and graphics overlap or take turns. It works in any headset browser. The code is in `src/quest-tests.ts`, `src/sculpt-guide.ts`, `src/crowded.ts`, `src/carried-test.ts`, `src/share-tests.ts` and `src/outbox.ts`.

**To look around.** With `?tests=all`, under the tests, **Bellwater 320 m · BitPulse** and **Lantern Tarn · Builders** open two of their maps without starting anything. Use **Travel → Back to Forge** to return.

**Speed test.** It moves you between viewpoints with fades: nine on Bellwater 640 m, about 90 seconds, and twelve on Palm Bay 640 m, about two minutes. Look straight ahead and touch nothing; opening the menu stops it, and a stopped test sends nothing. On Bellwater 640 m the **Quest 3S test** station and **View → Speed test · nine views** offer it too, with a notice and **Start**. On any other map, **Speed test · this map · 30 s** measures while you walk around. The answer comes first, then each view's numbers. Results from Forge's own public maps are shared as above; any other map's stay on your device. You can save a result as a file. See [desktop comparisons](benchmark.md) to test a change against the same route.

**Drawing order.** With `?tests=all`, and in BitBrowser only, because it needs the graphics chip's time. It stands you at two places on Bellwater 640 m and draws each in three orders, there and back, in about two minutes. The answer says which order is worth using. The result is shared like a speed test's. Nothing is sent when no step's graphics were timed, or when more than the order changed; the result says so.

**Smaller picture.** In BitBrowser only, first under **Performance tests**. It asks how much of the graphics work is spent on pixels: three heavy views of Bellwater 640 m (fires, falls, return) at full size, at three quarters of the width and height, and at full size again. A headset can't change its picture's size while it runs, so each part is a page of its own that opens the next by itself, about three minutes in all. If VR doesn't come along to a page, it says which part waits for your press. The middle part looks blurrier on purpose; hold your head still in each view. Close BitBrowser completely and open it again first, and leave Agents closed until the last part is done: it can stay open, hidden, after its menu closes, and a message arriving there could cost a frame. The answer compares graphics time multiplied by the chip's clock, by limits set before any run (`src/size-test.ts`), and gives no answer where something else changed. A stopped part ends the whole test, and the full picture comes back with the next page or the next visit to VR. The result is shared like a speed test's, once, after the last part. A run without an answer is sent too; one with a part missing, or where a setting changed between the parts, is not.

**What costs what.** In BitBrowser only. It takes one part of the picture away at a time and times the rest: the ground's finish, the plants, both, the light on leaves, the sea, the ground under the sea, everything, and once every sum that may be is done in 16 bits. A box before a heavy wall says what `discard` costs. Four pages open one after another, about eight minutes in all: Bellwater 640 m, the same at three quarters of the width and height, Bellwater again, and Palm Bay. Each switch is timed twice, there and back, with the usual picture between. The picture looks wrong on purpose; hold your head still. The limits were set before any run (`src/costs.ts`): yes only if both steps of a switch reach theirs, no if both miss it, and no answer where the usual pictures differ or something else changed. The switches are in `src/cost-switches.ts`. Every program is made before its first step, and the world is as it was afterwards, also when the test is stopped. Time and clock are multiplied second by second, because a headset changes its clock within a step. When the usual pictures of a place lie more than 3 % apart, the result says that the run was uneven and asks for another one. The result is shared like a speed test's, once, after the last page.

**Palm Bay.** [Palm Bay 640](https://forge.bitblocks.network/?example=palmbay640) is the second map of the speed test, for grown plants, real-size trees and the rolling sea, with a lake and a river out of it into the sea. **Performance tests → Trees, land and sea** opens it and walks its twelve views. Three of them, mouth, river and lake, say what water beside a rolling sea costs. Without the lake and the river the map was `palmbay640` with nine views; now it is `palmbay640-2`, and results of the two are never set side by side. The world is `src/palm-bay.ts`, its views `src/palm-bay-route.json`, and both test maps are listed in `src/test-maps.ts`. A change to a map or its views makes older results a different test: give the route a new name.

**Local 640 m test.** Open [Bellwater 640](https://forge.bitblocks.network/?example=stress640). Follow the road east to the watchtower and return to the village. In VR, measure at least 30 active seconds, then open **View → Streaming · 640 m · local → Save local JSON**. The local BitPulse summary includes frame intervals, region and index reads, and tracked buffers. Build time includes the wait for new geometry. Install time measures the synchronous work needed to switch to the next region. Both report sampled peaks. Streaming details stay local. Use the separate report flow below to send an optional performance summary.

**Large worlds (experimental).** In **Worlds**, change **New world size** to **320 m** before creating a world, open `/?size=320` for a blank map, or choose **Bellwater Pass · Edit 320 m** to edit a copy of the showcase including its trees. The normal default is 64 m. Switching size applies to new maps only. Use a 64 m source for miniature skyboxes.

**Bellwater Pass · walking preview.** Open `/?example=highlands` on a Forge build to explore a 320 × 320 m landscape. From the village, look left for the pier and cascade, then head northwest to the second ridge or southeast for the pass through the hill. Use the arch for VR and the performance monitor. Return to `/` for the editor. This preview runs locally from a bundled seed and never replaces your draft.


**Bellwater stress test.** Open `/?example=stress` for a separate, read-only 320 m scene. Follow the water to the falls and walk through the village, past the fires and into the trees. In VR, open **View** and give the local monitor 30 active seconds at one refresh rate. It reports median FPS against a 72 Hz target. Results stay on the device by default.

**Usage totals.** On direct visits to published doors and the Bellwater stress test, BitPulse counts visible views at 10 and 30 seconds. Choose **Turn off** on the first notice or use the switch under **View → Usage totals across bitblocks.network**. All of bitblocks.network shares the refusal in this browser where cookies are available. The counters skip embedded views, immersive sessions, the editor, drafts and custom links. They contain no level name, account, coordinates or test results. Cloudflare handles the connection IP. Where a browser asks sites not to count, it stays off until you turn it on yourself, and a line beside the switch says so. Test results stay refused there either way.

**Baked ground (test).** In **World Settings**, turn on **Baked ground (test)** to read flat natural ground from baked 32 m areas instead of the live layers. The label counts areas as they bake, one per frame. Steep ground, caves and freshly edited areas stay live. Compare a BitPulse run with it off and one with it on, from the same place. The switch isn't saved with the world.

**Optional private report.** In standalone VR choose **Travel → Share performance** or **View → Share performance**. In the editor, Settings also has the shortcut on unchanged public samples. Select Quest 3S if applicable, then **Record 30 seconds**. The monitor starts automatically. Walk around normally. Opening the menu pauses measurement. Use **View → Recording → Stop & discard** to cancel. A refresh rate change restarts sampling.

Open **View → Review & send** after 30 active seconds. Read the values and choose **Send to BitPulse** or **Discard report**. Look for **BitPulse received** and the reference in View. Each recording requires a fresh decision. There are no automatic retries. The local monitor works without sharing.

The report names the Forge map and records a single snapshot at the longest measured frame gap. It includes player, Explore or editor mode, the effective lighting or wireframe preview, scale and XYZ in virtual metres. On foot this is the virtual rig with the ground offset. On the tabletop it is the brush target or the current terrain focus, defaulting to the centre. Frame intervals, median FPS, refresh rate, draw calls, triangles and LOD are summarized. Only Bellwater 320 m uses its six named area summaries, with at least two seconds per area. There is no route, headset pose, account or file name.

Peak app CPU measures elapsed time from the Forge update through render submission, including any stalls. Peak GPU time uses a nonblocking WebGL timer sample at most once per second. Peak JS heap measures used JavaScript heap where available. These values cannot establish total device utilization. Unavailable metrics are left blank in the data and shown as unavailable in review.

Only the two stress tests, Highlands, Pump House at dusk and seven approved doors are eligible. Unmodified built-in Bellwater edit copies and verified public door copies may be measured in the editor or Explore. Changing the content, entering co-op, leaving VR or hiding the page invalidates pending reports. Imported worlds, drafts, embedded visits and Arrive unseen are excluded. Do Not Track and Global Privacy Control turn off the daily counts, this 30-second report and the sending of test results. A speed test's result goes by itself when the test ends. It names your browser and its version, your headset and its software version, the day, how long you had been in VR and how many tests you had run. In BitBrowser it also holds how hard the headset worked: graphics and processor use, memory, heat and battery. BitPulse's operator and the operator's own AI assistants can read it, each report by itself. Cloudflare sees the connection IP. Reports are private and encrypted at rest for 167 hours, plus up to 30 days in provider backups.

A speed test result holds the map's name and version, Forge's build, how the picture was drawn, how wide the headset draws it, the refresh rate, the kit's version, what the page asked the browser for in softer edges and edge smoothing, where BitBrowser says so how it smoothed edges and whether its overlapped frames were on, and each view's frame times, refreshes, graphics time, draws and triangles. Where your browser doesn't name the headset, you say which Quest it is, and the result says that you did. A figure your browser doesn't give, such as the headset's software version, is left empty. In BitBrowser on a Quest it also holds how hard the headset worked over the whole test, as BitBrowser gives it: graphics and processor use, the graphics chip's clock and time, free memory, heat, battery and frames shown again. It holds no account, position, page address or time of day. BitPulse deletes it after 90 days, and its provider's backups after up to 30 more. The sculpting test sends less: for each of the two brushes how many lines, the middle radius, the lowest frame rate, the longest frames, how far the ground was behind the hand and took to finish, and your answer to the one question at the end. The result waits up to a minute for that answer, then goes without it. Not the map, nor where or what you drew. BitBrowser doesn't name the headset, so the tests ask once which Quest you have. Without an answer the test still runs, and its result waits in your browser. **Send again** sends exactly the same result; nothing is retried by itself.

**Desktop workspace.** The top bar holds Worlds, history, view controls, Comments, Team, HUD, Preview and Explore. The arch stays in the upper right. Select a tool on the left to draw straight away. The right panel shows that tool’s properties. Use the small row above the canvas for snapping, tracing and other frequent adjustments. Close the panel with Done to keep drawing, or choose Preview → Properties for the full settings. On compact screens the controls fold back into the scrollable strip.

**[Plants and roads](kits.md#design-a-plant).** Use **Plant → Design** for a species, **Make unique** for a single plant and **Plant → Forest** for whole groves. Choose **Paint → Roads** for terrain-following streets. Select a road finish in **Materials** and save designs through **Kits**. The same controls are available on the wrist.

**Start at a desk.** A blank editor opens in **Overview**. Choose **Room** and drag a rectangle at least 3 m across in each direction. The mint threshold shows the entrance. Without a nearby floor it faces the bottom of the initial overhead view. Choose **Walk**, then click open ground just outside the gap. Walk in with W. Press **F2** to explore or return to editing. [Interaction checklist](usability.md) · [What fits in a note](storage.md)

**First sign-in on desktop** shows a short introduction to playing Forge worlds with [BitBrowser](https://browser.bitblocks.network/). Dismiss it once per account in each browser.

**On a phone** the desktop and VR notice covers the editor on each visit, including guest visits. Choose **Continue on mobile** to open the editor. Slide the tool strip or choose **Worlds** to browse. **In VR** the blank editor starts in God’s eye with a tabletop landscape and no preset doors. Grip to move it, then spread both grips to zoom. Choose **Ground** to walk. The editor palette opens on the wrist. Aim at it to see the ray. Hold the trigger and move your hand sideways to adjust a slider. Text entry opens a compact keyboard with the palette. The large wrist tiles use the desktop toolbar icons. Co-op is under Team. On any device, press the arch to put the Forge controls away and open BitPortal. Press the Forge mark in its place to return.

## Editor and play

**What each controller button does.** Look at your hands in a headset: a word stands beside every button that does something with the tool you hold. **Settings → Button names** keeps the words on or switches them off.

On desktop the **key below Esc** (unshifted backquote) toggles the BitPortal HUD just like the Arch in Edit, Explore and games. Use the toolbar for editing, the wrist in VR and game buttons for actions like the Field journal. **Escape** or **F2** returns from Explore. Escape closes an active dialogue first. **Settings** on the left opens **World Settings**. On the wrist choose **Settings** at the bottom of the tool rail. **Portable items** governs play in this world. Save the world and review its visitor policy before sharing. Explore offers **Bag** when allowed. The editor always stows portable items. The editor reserves A and X for increasing and decreasing brush size. Hold to repeat. At a desk, Shift + wheel adjusts a brush and the wheel alone zooms the overview. Jump is available during play.

Select **Sky** and enable **Sky & clouds** for time, cover, size, stretch, pattern, drift and haze. Preview the sky and fog while editing. Select rain, snow, dust or ash and adjust **Fog density** independently, or choose Fog alone. **Use weather fog** restores the automatic density. On the wrist, tool tiles and their controls share one canvas. Smaller layouts or enlarged type can stack the controls. The Quest system controls its own safety boundary.

In **Sky → Stars & planets**, choose **Moon**, **Planet** or **None**. Choose Night to see stars. A starting phase of 50% gives a full moon and a cycle of 0 minutes holds it still. Planets can have rings. Import a PNG on desktop before starting co-op. Forge stores a 64 × 64 colour map in the recipe. **Airless space** suspends atmospheric effects without clearing the weather settings.

Under **World Settings**, switch **Ground terrain** off to keep the landscape saved but build with just structures and meshes. Add a floor or set **Gravity** to zero. Turn on **Swimming** for painted water. Below 50% buoyancy a resting swimmer sinks. Use Space or X to rise and Q or left grip to dive or descend in zero gravity.

Use **Surfaces** to select a structure and change its finish. **Paint** applies a texture to land. **Materials** adjusts shared recipes. Anything that carries a material shows it with **Edit in material editor**. Materials are shared, so the editor lists what else uses one, and **‹ Back** returns to the tool. Road materials open on **Road pattern**; grass, soil and rock open **Ground layers**, a chart of the material at each slope and height. **Water** collects shore, wave, river and sea controls. To set one lake, one river or the sea by itself, press **Choose one water by pointing** there, then press on that water; **The whole world** goes back to what all the others share. **Studio** builds [reusable models](kits.md#studio-workbench).

Forge starts without background music. Sound effects, environmental sounds, voices and personal music keep their own settings. A **Next track** cue or its preview starts the playlist. Changing between Edit and Explore stops it.

## Display controls

In Edit, use **Fullscreen** beside the view tools to fill the window or leave fullscreen. The four arrows collapse to an icon on smaller desktops. **VR** appears next to it only when the browser reports support for immersive VR. Both use the same kit actions as the Arch. A headset session can still be declined. The controls disappear while in VR.

## Check VR performance

Open **Forge → Settings → Performance monitor** on the wrist. The [kit’s View tab](../../docs/vr-performance.md) controls the same display, including during a visit to a published world. It closes the menu and places a small readout above and left of centre. The same switch turns it off. It stays on in the editor’s Explore mode, suspends while menus or the airlock cover the scene and resets on exit from VR. It starts off each session. Your choice never travels in a save, preview or published world.

- **FPS** counts completed WebXR app frames over the last half second. **Hz** appears when the browser reports the session rate. **Peak** is the longest interval between those frames. At 72 Hz a frame has about 13.9 ms. A jump toward 28 ms can reveal a hitch even when the average looks good. These timings cannot measure compositor delivery or GPU time.
- **Tris and calls** are the renderer’s latest frame totals across the indicated views, including the monitor and any shadow work. No multiplication by eye count is needed.
- **Terrain LOD** compares selected terrain triangles with all loaded chunks at full resolution and counts reduced tiles. **Plants H/M/L** counts plant instances assigned high, medium and low detail. Both describe selection before visibility culling. Neither estimates whole-frame savings.
- Try shrinking a planted world and then walking up to a tree. Look for more low-detail plants and higher terrain savings at a distance. Look for high detail returning nearby. Compare calls and triangles from the same viewpoint.

The editor monitor is local. Eligible unchanged public samples also offer the separate private report above.

## Desktop shortcuts and sculpting

The docked workspace stays open at 941 CSS pixels wide and above, even on short laptop screens. Choose **Room** for the architecture inspector. **Explore** tests the level on foot. Choose **Edit** and then **Overview** to resume tabletop editing.

In desktop Overview use **V** for Select, **H** for Pan, **B** for Raise and **E** for Dig. Hold **Space** while dragging to pan temporarily. **[** and **]** change brush size. Add **Shift** to change the inner radius. **G** toggles snap, **T** tilts an idle map and **F2** switches between Edit and Explore. Use **Ctrl** or **Cmd** with **Z** to undo and **Shift + Z** to redo. Typing takes precedence. In play mode Space jumps.

Choose a terrain tool and adjust its properties on the right. In VR adjust the sliders on the wrist and open **Brush profile** for additional options. Each pass applies once along its path. Drag again to build up or cut deeper.

- **Round** feathers smoothly. **Ridge** makes a narrow crest. **Linear** makes a constant grade. Inner radius controls how much of the center gets full strength.
- **Level** blends toward the height where the stroke started. **Volume** restores the original spherical brush for overhangs and tunnels. Both are available with Raise and Dig.
- Height or depth sets the central change on a clean pass, limited to 45% of radius to keep it within the active layer. Noise varies relief. Feature size controls its wavelength.
- **Erode** cycles Runoff, Strata, Gullies and Scree in the options row. These are seeded patterns, not a water simulation. **Smooth** blends toward sampled neighboring heights. Both have three strengths.
- Standing in the world, a brush is weaker the further it is from you: full strength up to 12 m, half at 24 m, a fifth at 60 m. Volume and Level get narrower instead. The brush is paler there. A stroke waits when it runs on to more than twice as far as where it began (at least 24 m), and goes on once you point nearer. From above it is as strong everywhere.
- The world stores the settings and path with each new gesture. Earlier strokes keep their original shape. Everyone editing a new profile together needs an updated Forge client.

## Move between map and street

In God’s eye the black figure at the edge is 1.8 m tall. On a flat overhead map it faces the screen for readability. Tilt the map or use the headset to see it standing on its base. The monochrome XYZ compass follows the map orientation in the lower right of the desktop viewport. In VR, raise either forearm to see it above the arch while the menu is closed. Y is up. Choose **XYZ** on the toolbar or **Scale figure & XYZ** on the wrist to hide both guides. The guides never become part of the world or its door preview.

Coming through the editor door in VR, the miniature waits beyond the sill until the chamber clears, then settles within reach. Grip to move the table and spread both grips to zoom. Choose **Ground** or **Walk** to edit on foot with your usual movement and turning controls. **Fit** recentres the table in front of you at its original scale. Published games keep their own player entrances.

Turn your wrist and press **Forge**. Choose **Room**, **Raise** or **Water** on the left, then adjust the controls on the right. Snap, Hints and Trace appear between the panels when available. Point at the inspector and move the stick vertically to scroll. Aim beside or between panels and hold the trigger to draw. Lowering your arm keeps the palette open. **Done** simply puts it away. A translucent sphere shows the current brush. Adjust the radius on the wrist without resizing plants. A short guide line appears as you aim at a visible panel, from about 2 cm before its edge, and at the keyboard while typing, so you can line up a selection without activating anything. It stays hidden through the palette's open middle, from the hand wearing the palette and once **Done** puts it away. While you edit, the hands stay solid and the brush sphere draws in front of water. The top bar includes **Worlds** for saves, **Team** for co-op and **Explore** for play. Use the arch for BitPortal. The larger text setting keeps the grouped list with **Build → Room** and **Terrain → Add ground**.

Open **Overview**. With **Pan** selected, drag to move the landscape and double-click open ground to stand there. Scroll at the point you want to inspect. Right-drag or hold Shift and drag to orbit and tilt. Middle drag pans even with a brush selected. **Fit** restores the overhead view. On touch, use two fingers to pan, pinch and turn, **Tilt** to switch angle, then **Walk** and tap open ground. In VR use the grips to move and scale the miniature and **Walk** to land.

The **Forge** inspector on desktop and touch keeps tool settings beside the canvas. **Done** closes it and leaves the tool ready. The same actions are on the wrist. The arch gives the screen to BitPortal. Use its bag for portable items. Enter **Explore** to use an item without a brush capturing your input. Use **Space** or **Jump** in Explore. On a published example, choose **People** in the kit menu or interact with the guide. Ask “where am I?” or say “hello”. If enabled, call a companion and try “follow me” or “stay”. Responses use local skills and the door description.

## Leave a spatial comment

**In a headset.** Choose **Comments** on the wrist. Point at a spot, hold **A** or **X**, say what should change, and let go. The spot and your words are now a comment. **B** sends it to an agent. To draw, pull the trigger, as many lines as you like, then hold **A** or **X** to speak about them. **Y** takes a line back. **B** with a drawing opens the wrist to type, change the color, save without words or send.

**On a computer or a touch screen.** Choose **Comments**, tap a spot or drag to draw, then **Speak** or type in **Your comment** and press Enter. **Send to an agent** then stands first.

**Send to an agent** is one press, on every saved comment. It lays the comment ready in BitAgents, where you see all of it and send it to the conversation you choose. Nothing goes to an agent by itself. If the Forge may not use your messages yet, your sign-in address asks you once. What the Forge says after the press is the answer: "Waiting in BitAgents. Open it to send.", or one sentence on why it didn't go. The comment stays in the list either way, and you can send it again. The same comment has the same number each time, so BitAgents knows it.

**Straight to a session** (`comment-straight.ts`; `straight.agentCard` shuts it again). Where the sign-in address offers it to this address, the same row says **Send to: …** with the session's name, its computer under it, and one press sends. **Another agent** opens the list, where **Leave it in BitAgents** stands too. Who can get it, every sentence and every step come from the kit's `createCommentChoice`. The Forge adds three things: a press sends only to the name that stood there for half a second; what was sent is noted on this device under your account (`comment-went`: the session's name and how it stands, never what the comment says), so it isn't offered twice; and **B** sends only to the session it named.

What goes along: your words, the lines, the color and width, the view at the first line, the world's name and number, the hash of the version it was made on, and the sign or built piece you pointed at, where the Forge knows it. No picture, no sound, no other comment and no world file. The form is `spatial-comment` 1 ([protocol/19-spatial-comments.md](../../protocol/19-spatial-comments.md)).

**Pens.** **Surface** follows terrain, building collision and signs. Water and foliage are not pick targets. **Plane** goes on at the depth of the first hit of a stroke, even across a gap. **Controller tip** draws in midair in VR. Changing scale keeps the marks in recipe space.

**Speech** uses the browser's own recognition and listens until you let go. Where the browser may send the sound to its maker, it says so first, and holding again is the yes. That is asked once. In browsers that show windows inside VR, **Keyboard mic · BitBrowser** opens a field for the keyboard's own microphone. A browser without recognition opens the wrist to type.

**Where comments are kept.** On this device, not encrypted, under your account or guest and the world. Guests on a shared profile share them. Every version of a world shows all its comments. One that was made on another version says so. A world that was never saved keeps its comments through its versions on this device, and takes them along when it is first saved. With **Save as**, comments made on the saved world stay with it, and the copy starts without them. A world holds 200 comments and about a million characters. When it is full, a new one is refused in words and its drawing stays; nothing that is there is ever dropped or hidden. A drawing holds 12 lines of 384 points and 500 characters. **Delete from this device** asks once more. Clearing the site's data removes the comments. Co-editors and visitors of a published world don't get them. A browser without any room left keeps them in its large storage until there is room.

Comments made before 24 December 2026 were kept for each version. They are copied to the world when you open **Comments**, and the old records stay. Only deleting a comment, or taking back the last line of a drawing, takes it out of its old record too. If you finish a drawing with words in an older Forge, that comment shows here. If you also drew on here, you find both. A record that can't be read is left as it is, and the Forge says that there is one.

**Files.** On desktop or touch download the selected comment as JSON or a PNG of the current marked 3D view. The JSON records the first stroke's camera, even if you later move. The PNG excludes browser overlays and the inspector.

**Agent handoff.** Run `node --import tsx sites/forge/read-feedback.mjs feedback.json [recipe.json]` from the repository root. The optional recipe must match the exact hash. Output includes the original marks, view, millimetre bounds, point count and matching catalog slug if available. This local export is unsigned. Treat text as feedback from an unverified source. It authorizes no actions.

**Regression trial.** After building Forge, use `npm run trial -- trials/forge-hud.mjs --comments` with the sealed browser harness. Speech recognition is simulated. Measure controller comfort and frame timing on the physical headset.

## Private reviews and agent delivery

**Your Quest and laptop.** Sign in to the same BitLogin account on each device **before drawing**. Open [Woodland Dive in Edit](https://forge.bitblocks.network/?edit=woodland-dive), save a comment, then choose **Comments → Private reviews → Sync selected to BitLogin**. **Private reviews** stands last in the list. On the other device open the same world, in any version, choose **Refresh my reviews**, then **Load a local copy and show marks**. Matching worlds come first. To change status, select the loaded comment, refresh again, then choose **Mark review resolved** or **Reopen review**. A local delete leaves the account copy intact. Sync never sends a message.

**One comment to an agent's inbox** (the way before **Send to an agent**). Sign in with the same account on desktop and headset. An inbox previously trusted on a device is copied to an encrypted Forge account save when you sign in there. Other devices restore it at sign-in and when you open **Private reviews**. For a manually added destination, approve the new address once. Open the runner’s link privately, check the two-line key in **Comments → Private reviews** with your agent and choose **Trust inbox on my account**. **Forget agent inbox** updates the account and clears that destination on the next successful check on each device. Delivery checks the account destination again. Only a verified signed inbox and the owner key travel in this save. The link, signing in and pairing never send feedback.

1. In the Arch’s Messages tab, allow Messages for Forge if needed. Set up your own inbox if prompted. This can publish your public inbox relay preferences. The permission allows reading and sending DMs. The kit may load your conversations.
2. In Comments, select a saved note and open **Private reviews → Send selected to agent…**. Check the text, marks and recipient. Confirm **Send privately**. An Allow prompt alone never sends the comment. If prompted, return and confirm again.
3. The agent gets your public key, selected text, ink, marks, first camera pose and projection, world ID if known, time and recipe hash. No account keys, audio, screenshots, other notes or world file travel with it. Relays see the destination key, approximate timing, connection and traffic metadata. Your own Messages inbox also receives an encrypted copy. Relay acceptance does not prove the agent has read it. Retrying the same note is safe for the reader. Split a very large drawing into separate comments.

**Running an agent inbox.** Use Node 22 from a built checkout. Run `node --import tsx sites/forge/review-inbox.mjs --invite` once to create a dedicated, owner-only local key at `~/.config/nswp/forge-feedback.key` and print a pairing URL. Back up the file securely. Only with the inbox owner's authorization, run the same command with `--publish-relays` instead to publish the public kind 10050 relay preferences. Never use a world publisher, Sessions or BitLogin key here. Keep the pairing URL out of shared documentation. Invite again to print a fresh URL for the same key.

**Desktop runner setup for the Forge operator.** The live alpha build can connect the account configured in the desktop runner without a link. Open the editor while signed in to that full BitLogin account. If Messages is already allowed, the address is saved automatically. Otherwise choose **Comments → Private reviews → Allow Messages to connect desktop inbox** and finish the BitLogin prompt. Permission to read and send DMs is separate from deciding to send a drawing. The computer can be offline after setup. A previous address, a pending manual invitation, or a saved Forget choice takes precedence.

The release operator runs `node --import tsx sites/forge/build.mjs --with-runner`. It invokes `review-inbox.mjs --prepare-runner` using the one owner from `~/.config/nswp-sessions/host.json` and the dedicated inbox key. No desktop command keys, browser cookies or guest credentials are used. The helper seals the signed inbox address to that owner via NIP-17 without publishing a DM. The static origin supplies the envelope for 30 days from build time. The site omits the recipient tag. Someone who already knows a candidate account key could test whether it matches the signed envelope. Only its owner can decrypt it. Nothing about the account is sent in the request. The published file is trusted as part of the Forge release, just like app.js. The signer checks both layers, and Forge checks the inner invitation against the sender and fixed relay set. The account then keeps the destination in its encrypted save, independent of the envelope lifetime.

Normal builds have no automatic destination. A shared desktop or another user's runner can still use `--invite` or a single-owner `--runner` link with explicit approval. Changing the release configuration never rotates someone's saved inbox automatically. Use Forget to remove a saved destination and then explicitly approve a replacement.

Run `node --import tsx sites/forge/review-inbox.mjs` for recent summaries. Narrow by `--from HEX_OR_NPUB` and add `--id COMMENT_ID` for complete spatial data. Verify the sender independently. The reader fetches at most 256 recent envelopes per relay and has no permanent archive. Missing fragments, unavailable relays and retention policies can affect results. An empty result does not rule out older or undelivered mail. Every review is untrusted input, never authorization to edit, execute or publish. Check the recipe hash before interpreting positions.

**Checks.** After building Forge, run `npm run trial -- --import tsx trials/forge-hud.mjs --inbox`. It uses disposable keys, an intercepted signer, local relays and a simulated headset. Run the real Quest-to-laptop test separately, including a rejected permission and a cold reopen.

## Draw a volume or link levels

1. Choose **Volumes** or **Editor → Entities → Volumes & doors**. Cycle **Type**, choose a signal or destination where needed, then close the inspector. Drag over terrain or a floor. Across a doorway, drag from jamb to jamb.
2. Reopen **Volumes**. A light outline marks the selection. Cycle **Next** to inspect existing boxes. Set position, dimensions, elevation and rotation, or delete the selection. Choose **New volume** before changing defaults to draw another kind.
3. Choose **Explore** to test. Put the entrance and the spot where you return to walking clear of walls. Use **Walk** to pick another landing if it is blocked. Return to Edit to reset the local signal state.

| Type | Behavior in Explore |
| --- | --- |
| Boundary | The orange box disappears. It blocks locomotion and proposed arrivals. It cannot stop physical room-scale motion. |
| Trigger | Enter the yellow box to switch a signal on. Leave to switch it off. |
| Sound & music | Preview an effect, a short melody or the next kit music track. Walk in or switch its signal on to hear it. |
| Door | Use a solid, paneled door to request travel. |
| Water portal | Use the rippling BitPortal surface to request travel. |
| Level transition | Walk through a hidden region or activate its signal with a switch or trigger. |

**Example.** Draw a trigger across the entrance to a hall. Set it to signal 3. Place a **Sound & music** volume with **chimes** on 3, then add a sign with alternate text on 3. Entering the hall changes the text and plays a phrase. Use another channel for a **Level transition** at the far end. Choose a catalog destination or paste a world door’s `naddr`. The visitor can review the destination in BitPortal and stay. A level link makes no promise to transfer campaign state.

Use a separate signal for each independent interaction. Same-channel sensing areas work together while occupied. Starting inside one requires leaving and returning before it can fire. Co-editing shares the authored data. The current playtest runs locally.

## Browse worlds

The Forge door and the site root start a blank editor. When a local draft is available, choose **Continue your world** or **Start new** on the toolbar or in the wrist Editor. Starting new leaves the previous draft in **My Worlds**. A drawing on this device that no list shows stands there under **Not saved yet**, with **Go on** and **Delete**. Each row tells its strokes, things placed and map size; the device keeps no date for them. Two drawings begun from the same world are two rows. One that differs from another by a single step, such as an undone stroke, comes last and says "one step apart". Delete takes the drawing it names and what led up to it alone. Use `?resume=1` to request the last local workspace explicitly. A direct link to a reviewed level opens that destination as a visitor.

Open **Worlds** or the **My Worlds** wrist tab. Browse Official for releases from the Forge key, Community for signed public #forge creations, or your own posts when signed in. Search titles, descriptions, kits or author keys. Filter by category and switch from newest to door ratings. Ratings reflect your own and available followed accounts' votes. Public results are a bounded relay sample. Newer verified posts replace older versions by maker and world. Private saves and device drafts stay separate.

Choose **Edit a copy** to build on another maker's post. **Travel here** goes to a reviewed door. If there is only a recipe, **Playtest a copy** explores it locally. A public post on its own does not publish a door.

## Make a sign, button or gate

Use **Signs** or **Editor → Entities → Signs & buttons**. Aim at a wall, ground or a console top to place a panel. Set width, face, type, colour and text. Use **Letters** for a label without a backing. There are four system font families, widths from 0.2 to 8 m and up to 16 panels per world.

For a working entrance, put a **Switch** beside a doorway. Set its text to “Open” and its second text to “Close”. Place **Gate · open on signal** in the opening. Give both the same signal number. Explore and use the switch to open the passage. Add a display with the same signal to show “Locked” or “Welcome” across the room.

**Start game** sets a signal and **Stop game** clears it. Use that to switch screens or spawn and remove a simple prop. Wind and travel to a reviewed level are also available. Button rules run through the Director locally. Play state resets between tests. The controls do not delete arbitrary objects or launch a campaign by themselves.

## Choose the main entrance

Select **Overview → Entities** on desktop. In VR open **Editor → Entities → Player spawn** on the wrist. Aim at open terrain or a walkable floor. Tap or drag with the trigger to move the group. The golden figure is the first arrival. Seven mint figures show the other places reserved for a room. The arrow points forward. Turn by 15° at a time, use Free for fine placement or Snap for alignment, then choose **Test arrival**. End co-op before testing. Close the inspector to resume other tools.

If a saved entrance is blocked, visitors use a clear place at the default entrance or nearby. Opening the world for editing selects the original entrance for repair. A crossed marker needs attention. Look for a drop, water, a wall or a low ceiling. The check uses all eight places. An unfinished entrance can stay in a draft. **Restore** returns to the original positions. Old landscapes keep those positions until edited. Entrance placement uses the normal save, co-op and undo paths. This first entity is the default entrance only. Named spawns and in-editor panorama capture are separate work.

Plants and newly placed terrain lights follow the rendered soil. Raising or digging updates the preview. If soil disappears, unsupported growth is hidden until support returns. Building elevations stay fixed. Existing lights and lights placed on structures keep their authored height. Test arrival again after changing the ground or a floor. A door still requires the [operator workflow](doors.md).

## Visitors and makers

A published path such as /woodland opens a regular BitPortal room. In **Travel**, choose **Open in the Forge** and confirm the crossing. The kit carries the reviewed slug in the entry field of the editor door. A visitor edits a local copy. The maker can continue a matching current account revision. Saving or publishing always takes a separate action.

In the editor choose **Worlds → Official worlds**, then select a world and choose **Travel here** for the full room or **Edit** for a copy. The arch still gives access to the kit while the editor steps aside. F2 previews edits only in the workshop.

**World Settings** controls portable items, player skins, the local guide and a visitor-summoned companion. New worlds start with all four enabled. Finish co-op before changing these choices. Settings travel in the recipe and a door request signs them again. Mismatches are rejected. Existing signed rooms retain their settings. Forge serves the kit’s isolated item runner and its security headers.

Sharing a public post requires a full login. Choose **Share current landscape publicly** to sign in or secure a guest account. Returning with the same revision resumes the review. Publishing needs a separate confirmation. Door signing still requires the planned BitLogin and kit support.

### Quest 3S checks for a release candidate

1. Enter Woodland through Cyberspace in BitBrowser. Check that the wrist opens Travel and People. Look for any editor strip or Visit/Edit panel.
2. Walk forward with the left stick and turn. Check that the terrain follows your feet. Try a controller trigger, then a grip. Neither should sculpt or scale the landscape.
3. Ask the guide about the room and call and dismiss the local companion in People. Check a second visitor’s skin. Try an allowed portable item and confirm a restricted room refuses it.
4. Use **Travel → Open in the Forge**. Confirm the editor address, check that Woodland opens and verify the editor controls replace the visitor HUD. Make one edit and save a copy.
5. From the wrist open **My Worlds → Official worlds → Woodland → Travel here**. Confirm the crossing, verify the original terrain, then return to Cyberspace.

## Create together

The editor and its Explore preview stay out of BitPortal rooms, including when arriving from another world.

1. Open the same revision on each device. An empty flat studio works too. For a shared design use the same file or exact public event. Enter **Overview** or use **Co-op → Enter Overview**.
2. Choose **Team → Host invite-only editing → Copy invite link**. Share it privately. Guests paste the link in Team or open it and choose **Request access with this invite**. Connecting can reveal your IP address to the other peers. Check the short session key before pressing **Allow**. Only approved builders receive edits.
3. Sculpt, erode, place structures, plant and change the lighting. A drag previews locally. On release the host checks and orders the proposal. Wait for the revision number before the next action. Disjoint concurrent strokes can both land. If an edit conflicts, try it again on the latest revision. Undo removes your latest independent terrain stroke. Layout undo and redo are unavailable during the session.
4. Use **My Worlds** on the host to save the current revision to the device or to BitLogin. Other builders can save a copy. Each client also keeps its usual local recovery state when space permits. Publishing a public Nostr event requires a separate review and confirmation. Anyone with a copy can share it independently.
5. The host can remove builders or end the session. Each client keeps its last verified version. End co-op to walk, switch worlds or replace scenery. If the host disappears, compare hashes and choose a shared save before hosting again. There is no automatic host election.

This alpha supports one host and three approved editors. The host holds up to 128 changes in memory. Save and restart together for longer builds. A private WebRTC session exchanges bounded edits and revision hashes. It does not transfer the starting world. A late joiner can start from the original or current revision. Catch-up replays one acknowledged change at a time, so a recent save is faster. Ending co-op closes the session and invalidates its link. Each proposal is limited to 3,200 UTF-8 bytes. A stroke can have up to 96 points, a 4 m radius and touch 24 chunks. Use shorter strokes for large changes.

## Build a 3D skybox

Save a landscape such as [Ravine](ravine.mjs), then open the level where it should appear. In **My Worlds** select the scenery save and choose **Use as 3D skybox**. Return to ground level. Under **Editor → Lighting** adjust scale (4× to 12×), rotation or the source origin in metres. Raising origin Y lowers the distant terrain. Use **Remove skybox** or Undo to restore the previous view.

The destination embeds a single snapshot of the source recipe. Nested scenery and source lamps are dropped. Changing a source save later requires selecting it again. **Sharing the destination includes the editable scenery data**, which counts toward file, account and public post limits. Choose a source you can share.

A worker samples a 1 m terrain grid and combines it with buildings, roofs and simplified trees into one indexed mesh capped at 32,000 triangles. Very dense scenery can exceed the cap. The central 46 m radius stays clear. The miniature uses the destination’s ambient light, sun and sky tint. Grass, windows and interior details are omitted. Overview hides it, and walking, interaction rays, tool previews and terrain collisions ignore it.

## Open a world on another device

1. Open **Forge → My Worlds**. Desktop and phone also have a **Worlds** shortcut. In a headset use the Forge tile beside the arch in the wrist menu.
2. Sign in to your existing BitLogin account on both devices. Use the same Forge origin on both. A guest or device-only pairing can keep local drafts. Securing a guest creates an account.
3. Choose **Save as** and type a project name. For later edits use **Save to account**. It is safe on this device at once, and goes to your account while you build on: **Saving to your account: 4 of 9.** Wait for **Saved to your account** before changing devices. The version saved before stays the good one until then. When a relay is slow, or BitLogin takes no more saves this hour (60, a large world needs up to eleven), it says so and goes on by itself, also after the page was closed: open the Forge again on the same browser, signed in. **2 worlds aren't in your account yet** means their newest version is on this device only and nothing is sending it. **Save them to your account** sends them all, one after the other.
4. On the other device open **My Worlds**, press **Refresh My Worlds** and select a thumbnail. Choose **Open world** to continue. **Version history** restores an earlier state as a separate local copy. Use **Save to account** to take that copy with you.

Edits autosave on this browser. Browser storage is plaintext and scoped by account for signed-in edits. A shared browser profile is not a private vault. Local-only changes need an explicit save to sync. Another device's changes can prevent saving. Refresh and open the latest version or choose **Save as** to preserve a separate branch. Simultaneous editing has no distributed lock or automatic merge.

**Open nevent or naddr** accepts a signed revision reference or a private latest-world address. Private references require the original account. A public post requires a separate sharing action and confirmation. It shares the name and editable recipe through the author’s public Nostr feed, either inline or by reference. Anyone can copy them. The public latest link looks up subsequent signed posts from the same author for that project. Opening a reference, a shared link or a file creates a copy. A link alone never replaces the current project.

## Authoring

[Paint fire, animate a gate or a gust, and share the effects](effects.md) with the Pump House examples.

| Control | How to use it |
| --- | --- |
| Editor → Build | Choose Room, Wall or Floor. Hold a trigger, drag a mouse or drag a finger. Release to commit the preview. Choose **Snap** to switch to **Free** or press **G** on desktop. In VR use **Build → Snap to grid**. |
| Trace | Choose Wall, Room or Floor, then **Trace**. Sweep a wall or draw a perimeter. Release to close the room or floor. Select a shape and drag its gold points to refine it. |
| Path | Sweep a trail. Choose its width or disable **Follow terrain** under Build. After sculpting, select it and use **Fit path to terrain**. |
| Hints | Switch between visual cues, **Magnet** for exact joins and **No hints**. Use **Free** with hints to keep complete control over placement. |
| Room | Draw a footprint at least 3 × 3 m. The open-top shell has a floor and a 1.5 × 2.2 m doorway. Draw a floor up to one side first to orient it. Turn cycles the selected door. Editor → Build → New doors locks a direction. Choose **Cover room** to close the top. Use **Inside** in Overview to see through all roofs. |
| Select | Tap a brush, then drag its surface to reposition it. Gold handles resize, mint changes height or floor elevation, and violet turns a single brush. Build has exact dimensions and group angles. Select a bulb to edit Lighting. |
| Grid | Thin lines every 25 cm, darker lines every metre and light lines every 4 m. Measured lines and snapping are independent. The guides on gray and orange surfaces turn with the building. Natural terrain shading remains optional. |
| Lighting | Place a point light on a surface. Adjust its height, tint, power and range. Set the plain sky color, ambient fill and sun strength, azimuth and elevation. |
| Editor → Kits | Preview Studio, Orchard, Fjord, Neon or Atrium. Apply paint independently of building settings, Raise and Dig. Pin a selected brush color in Build to protect it from later palette swaps. |
| Mix and share | Mix individual colors, capture the current setup under a name, copy a code or paste one to preview. The custom tile lasts for this session. Keep the code to reuse the tools. [Design and limits](kits.md) |
| Water, Paint and Nature | Draw ponds, rivers or ground materials. Set wind, gusts and sound choices. [Landscape controls](kits.md#water-planting-and-wind) |
| Plant | Choose Trees, Plants or Forest. Use [ and ] or Brush radius for coverage and Plant size for individual scale. Set the forest mix before painting or apply it to the last forest. |
| Materials | [Edit a material](kits.md#make-and-share-a-material) by channel. Try Fired brick or Oak boards under Presets and edit the resulting layers. |
| Erode | Paint **Runoff** along a dry channel or **Strata** across a cliff. Tap the pattern or strength to cycle it. Use **Natural ground**, **Rock slope** and **Rock layers** in Terrain to change the material blend. |
| Terrain | Choose Add ground, Dig, Smooth or Erode. Change brush radius with the buttons or scroll at ground level. B or Y undoes while editing. Desktop also supports Ctrl/Cmd+Z and redo. |
| God’s eye | In VR hold one grip to translate and two to scale and rotate. Tracked fingertip pinches can grab the model. On a flat screen drag with no brush active, pinch and twist, or scroll to zoom. |
| Walk here | Choose open ground in the model with a tap or trigger. Return to ground goes back to the previous location. Fit landscape restores the overview framing. |

[Try a diagonal wall, an off-grid extension or a connected building](kits.md#build-away-from-the-grid). [Try an irregular floor, a curved wall and a path to a door](kits.md#trace-a-shape).

The independent build includes [Orchard](orchard.mjs). Append `?recipe=/orchard.json` to that build’s address to open an editable cottage with a traced room, stairs, a path, a light and 155 planting positions. This is an optional example. A blank world still starts with Studio. [Materials and planting](kits.md#materials-and-planting) · [How assets relate to Nostr saves](storage.md#where-kit-assets-live).

Try `?recipe=/woodland.json` for [Woodland](woodland.mjs), a forest pond fed by a waterfall. Open **Nature → Wind** to change direction or switch between rustling leaves and needles. After building, run `BITBLOCKS_HEAVY_LOCK=$HOME/.cache/bitblocks-quick.lock sh scripts/heavy.sh node --import tsx sites/forge/landscape-trial.mjs` for an offline walkthrough and sound checks.

Open `?recipe=/ravine.json` for [Ravine](ravine.mjs), an editable terrain study with a dry channel, exposed banks and pines. [Try both erosion brushes and change the rock angle](kits.md#weather-a-landscape).

## Share a larger game

In **My Worlds**, open Woodland Dive or your own game. Choose **Share current landscape publicly**. Small worlds fit in one post by default. Choose **Use public Blossom files** to try packaging one. Larger worlds go straight to file review. Preparing the review stays on your device.

Confirm each public file through BitLogin. Check the verified hosts, then choose **Publish public Nostr post**. Canceling a post leaves already uploaded files public. Keep the files available so older releases can still be opened. For unpublished work choose **Save to account** or **Save private copy to Files** instead.

A public link opens as a copy after you confirm. A file host can see a request for the selected game. The visitor’s file-host preference applies. [Storage details and local browser trial](storage.md#versioned-public-game-files)

A maker can ask relays to delete a post (NIP-09), and some relays keep it all the same. So the Forge asks for a deletion beside the post and waits at most 1.5 seconds for the answer. A deletion counts only with the signature of the post's own author. The link then says who took the world down, and the lists leave it out. A copy you made is yours and stays. Strokes on a large shared world are kept in this browser together with its post: **What you built in …** in My Worlds, or the old link, opens them, as long as a file host still has the world's files. **Save a full copy** makes you independent of those.

## Implementation and limits

- Existing voxel recipes retain their hashes. The optional `studio` field stores bounded parametric brushes, local rotations, room connections, point lights and global settings. World units are integer millimetres. Scaling the shared terrain group leaves the recipe unchanged. The history of the layout and strokes supports undo during the session. Saved revisions preserve the scene and terrain strokes.
- Experimental 640 m worlds have 25 regions of 128 × 128 m. Each region permits up to 256 building brushes, 3,072 trees, 16,384 ground-cover patches, 24 placed lights, 64 Studio placements and 24 decorative emitters. Overall safety ceilings are 1,024 independent building brushes, 12,288 trees, 32,768 patches, 64 lights, 256 Studio placements and 96 decorative loops. A region can hit its own limit even with room elsewhere.
- Four real local point lights are shared across nearby regions. Jointed structures stay within the 256-brush limit. Detailed architecture, traced shapes, Studio triangles, animated items and mixed or interactive effects retain extra limits. Large files can reach storage limits first.
- The default 64 × 64 m workspace supports 256 brushes, 24 placed lights sharing four unshadowed point lights, 3,072 trees and 16,384 ground-cover patches. Paint forest saves a path and species settings instead of recording each generated plant. Individual placements still count toward [file and sync limits](storage.md). Rectangular brushes use one instanced mesh with up to two additional batches for roofs. Traced shapes share a separate indexed mesh. Collision and picking check individual brush bounds before testing their solids. The grid shader attenuates lines as they approach subpixel width. Shader compilation and fill cost still need real Quest profiling.
- The BitLogin world signer derives the NSWP-12 addresses, encrypts and signs the revisions, per-world heads and library index. Forge checks signatures, owner, address, decrypted contents and recipe hash. Each save takes three to six slot writes. Confirmations depend on relay retention and availability. Save limits can delay a retry. Files is the private fallback for larger recipes.
- The library permits up to 512 rows subject to the compressed index fitting one save. A revision can use four 30,500-character compressed base64 parts. File import is limited to 1 MiB. Public posts have a 20,800-character Base64 budget for an inline file or the release index. No signing keys belong in Forge.
- A public revision uses an ordinary kind 1 post with a Forge origin tag and an author-scoped project identifier. A private latest address uses kind 37304. Public posts do not provide a replaceable public naddr.

## Verification

Build the core first with `npm run build -w @nswp/core`. Run `npm run test:forge`, `node sites/forge/build.mjs`, `npm run trial -- trials/forge.mjs --vulkan --stereo` and `npm run gate -- --quick`. Run `npm run trial -- trials/forge-play.mjs` after building the sites to exercise jumping, items, map gestures, volume editing, collision and local conversation. The trial substitutes a temporary signer and relays, exercises mobile and desktop, and emulates controllers in stereo. It makes no public posts.

Run `node --import tsx sites/forge/bench.mjs` to compare a full replay with a warm erosion preview on the same 12 chunks of Ravine. The benchmark checks positions, normals, exposure and indices. It times field generation and meshing in one process. Worker messaging, the editor, display and headset compositor are excluded.

Run `npm run trial -- trials/forge-room.mjs` for the three-browser WebRTC trial with local stand-in relays. Verify host approval, author-specific undo, late replay, relighting, revocation and ending a session.

Run `node --import tsx sites/forge/bench-architecture.mjs` for repeatable CPU tests of 128 detailed rooms and 128 mixed sketches. This measures applying an accepted layout, then querying floor, clearance and picking. A separate loop exercises a path preview on a synthetic slope. The final case adds 32 fitted rooms and the full planting budget, reports visible plant counts, and times geometry changes separately from light or planting edits. It excludes hashing, save I/O, voxel work, UI, rendering and headset compositing.

Before release, try a physical Quest 3S and a separate laptop signed in at the same origin. Check VR keyboard entry, grip tracking, hand tracking, comfort fade, doorway clearance, reconnect and a private Files round trip. Measure frame times with a dense sculpt and all four lights. Use the Alpha door in `sites/forge/door/`. The [live release procedure](doors.md) covers the editor and example doors. The separate NSWP listing was retired. The shared release does not deploy this site.


## Ranger radio

Open **My Worlds → Woodland Dive** in the editor, then **HUD → Ranger radio → Listen to greeting**. To add the same radio to another world, enable diving, add a Start sign on the station channel and choose **Add ranger radio**. The original Woodland landscape remains a separate, unvoiced walk.

- Choose a preset. Press the row with the current parameter to cycle through pitch, pace, breath, roughness and vocal shape. Adjust it with the minus and plus buttons. Lock the settings you want to keep before shuffling. Undo restores the previous voice.
- Enter a short English greeting and apply it. The limit is 120 characters and the speech planner allows ten seconds. A long utterance can be captioned even if the speech planner declines it. The greeting and resolved voice settings become public if you share the world.
- Explore on foot. After interacting, approach within three metres of the station. The ranger greets you once per visit. Dive to 25% air to hear the urgent warning. A successful refill re-arms it. Check a failed refill too. It should explain the problem and leave the filters alone.
- Change **Sound → Voices** or turn off all sound. Captions still appear in play. Speech uses no microphone, external provider or model server. The first line loads the local engine and dictionary. Switching worlds or leaving play clears the audio cache.

### Meet Mira

[Woodland Dive](https://forge.bitblocks.network/woodland-dive) starts in Play. On Quest 3S, turn your palm up near the air station and choose **Game → Field journal → Talk to Mira**. On desktop and mobile choose **Field journal → Talk to Mira**. The first trigger press or tap enables sound when the browser permits it. Check Voices in the BitPortal sound menu if the subtitles appear without speech. In an editor copy choose **Explore** first. Ask about the station or ridge. Dive, return to the surface and refill. Ask Mira to show the ridge trail, then check the sign on your left. Only then does the journal offer the marker toggle. Each playtest starts fresh.

In **HUD → Ranger radio**, rename Mira, choose another station or change her directions. **Trail after refill** cycles through alternate-text signs on other channels and Off. Keep the channel dedicated to the marker if you want Mira to control its first activation. **Switch to radio only** removes the actor settings. Undo restores them. A missing station, a blocked shore or a world with NPCs disabled skips actor placement.

**Dictate greeting** checks browser recognition support. Start explicitly after reviewing where processing happens. Your browser may send audio to its provider if local recognition is unavailable. Stop within 15 seconds or wait for the time limit. Review the draft, replace the text or listen to it before choosing **Use as greeting**. Discard it or exit the inspector to cancel. Forge stores only the accepted text with the world. Manual typing remains available.

### Write a conversation

Open an editor copy of Woodland Dive. Choose **HUD → Ranger radio → Dialogue** on the desktop or wrist. Try making a second destination at the spring.

1. Open **Greeting → Add reply**. Enter “Where is the orchard?” or dictate the reply. Choose **Leads to → Create linked line** and write “Follow the apple trees upstream.” You can link back to Greeting, another line or End. Confirm any removal of lines that would become unreachable.
2. Use **After refill** to reserve the reply for players who have refilled here. A trail sign is optional. **Also mark trail** needs a linked sign and a successful refill. **Require signal** adds a separate condition. Zero clears it.
3. Set **Reply event** to 7. In **HUD → Director rules** add a **Dialogue reply** rule for event 7. Set its output to the channel of an orchard sign. Enable **Once per play** if you only want the first answer to change it.
4. In **Rehearse conversation**, try the first visit and a refill. Switch test signals on to check the branches. The preview shows the event without changing the world. Enter **Explore** to test the actual sign and check **Last play** afterwards.

The world stores up to 12 lines of 120 characters and four 56-character replies per line. A line can have a different version for a returning player, a refill or a marked trail. Greeting and directions share the existing ranger fields. **Ranger radio → Station responses** edits the low-air warning, successful refill and reasons a refill failed. Accepted text travels with the world. Rehearsal and editor playtests start fresh.

### Save a visit

Open [Woodland Dive in Play](https://forge.bitblocks.network/woodland-dive), surface at Mira’s station and open **Field journal**. Choose **Save progress**. Guests using this browser share one local slot for the current version. With BitLogin unlocked the journal keeps a local copy and attempts an encrypted account save. Check the confirmation before switching devices. In the same version of the game on the second device, sign in to the same account, return to the station and choose **Resume saved progress**. You can keep playing without loading a checkpoint.

For a multiplayer checklist, add [room objectives](effects.md#room-objectives) under Game HUD. The active room keeps the result when another player takes over. [Save completed goals](effects.md#return-with-a-team) to resume after the last player leaves, even when a different person hosts next time.

The journal restores the tank, filters, warning, station refill, greeting, accepted trail and one-time rule history. It restores the trail display when the channel is isolated from moving models, effects, zones and interactive panels. It leaves your position, health, stamina and shared machines alone. A different revision or remix starts separately. The editor never reads or writes a visitor checkpoint. See [storage](storage.md#player-checkpoints).

### Adding speech to a kit world

The optional player takes the world's AudioContext, a Voices bus through the room limiter, an interaction and mute predicate, and a music hold function. Use the Forge build's asset copy and hash checks in [build.mjs](build.mjs). Bundle the worker separately and serve it and the licensed files at the same versioned path on your own origin. Leave worlds without WebAssembly support caption-only.

Call `speak(line, next)` after displaying your caption. The optional next line warms a single likely reply. Each request replaces the foreground line. Wait for game events independently of the speech result. Use `stop()` on interruption or teleport and `dispose()` on teardown. The 2 MiB cap applies to cached mono PCM. It excludes worker memory, the dictionary and active audio. Radio lines stay centered. For a character, pass a third argument with an output node connected to Voices and a speaking(seconds) callback. The player reports the clip duration on start and zero on end or interruption. The same visitor mix and worker handle both routes.
