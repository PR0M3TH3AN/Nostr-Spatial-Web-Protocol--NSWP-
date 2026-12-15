# Forge Alpha

**Start at a desk.** Open **Overview**, choose **Room** and drag a rectangle at least 3 m across in each direction. The mint threshold shows the entrance. Without a nearby floor it faces the bottom of the initial overhead view. Choose **Walk**, then click open ground just outside the gap. Walk in with W. Press **F2** to explore or return to editing. [Interaction checklist](usability.md) · [What fits in a note](storage.md)

**On a phone** the workspace opens in Edit with no brush selected. Slide the tool strip or choose **Worlds** for saves. **In VR** turn the wrist toward you and choose the Forge tile for Editor, My Worlds or Co-op. On any device, press the arch to put the Forge controls away and open BitPortal. Press the Forge mark in its place to return. A desktop backquote opens the editor.

## Visitors and makers

A published path such as /woodland opens a regular BitPortal room. In **Travel**, choose **Open in the Forge** and confirm the crossing. The kit carries the reviewed slug in the entry field of the editor door. A visitor edits a local copy. The maker can continue a matching current account revision. Saving or publishing always takes a separate action.

In the editor choose **Worlds → Browse #forge examples**, then **Visit** for the full room or **Edit** for a copy. The arch still gives access to the kit while the editor steps aside. F2 previews edits only in the workshop.

**My Worlds → Visitor settings** controls portable items, player skins, the local guide and a visitor-summoned companion. New worlds start with all four enabled. Finish co-op before changing these choices. Settings travel in the recipe and a door request signs them again. Mismatches are rejected. Existing signed rooms retain their settings. Scripted items require the separately reviewed kit item runner and headers.

Sharing a public post requires a full login. Choose **Share current landscape publicly** to sign in or secure a guest account. Returning with the same revision resumes the review. Publishing needs a separate confirmation. Door signing still requires the planned BitLogin and kit support.

### Quest 3S checks for a release candidate

1. Enter Woodland through Cyberspace in BitBrowser. Check that the wrist opens Travel and People. Look for any editor strip or Visit/Edit panel.
2. Walk forward with the left stick and turn. Check that the terrain follows your feet. Try a controller trigger, then a grip. Neither should sculpt or scale the landscape.
3. Ask the guide about the room and call and dismiss the local companion in People. Check a second visitor’s skin. After the item runner ships, try an allowed portable item and confirm a restricted room refuses it.
4. Use **Travel → Open in the Forge**. Confirm the editor address, check that Woodland opens and verify the editor controls replace the visitor HUD. Make one edit and save a copy.
5. From the wrist open **My Worlds → Browse #forge examples → Visit Woodland**. Confirm the crossing, verify the original terrain, then return to Cyberspace.

## Create together

1. Everyone joins the same BitPortal room and opens the same revision. An empty flat studio works too. For a shared design use the same file or exact public event. Enter **Overview** or use **Co-op → Enter Overview**.
2. One builder chooses **Co-op → Host shared editing**. Others choose **Ask to join**. Check the name and short session key before pressing **Allow**. Use a private room for private designs. Everyone in the room can read the edit messages, including people without permission to edit.
3. Sculpt, erode, place structures, plant and change the lighting. A drag previews locally. On release the host checks and orders the proposal. Wait for the revision number before the next action. Disjoint concurrent strokes can both land. If an edit conflicts, try it again on the latest revision. Undo removes your latest independent terrain stroke. Layout undo and redo are unavailable during the session.
4. Use **My Worlds** on the host to save the current revision to the device or to BitLogin. Other builders can save a copy. Each client also keeps its usual local recovery state when space permits. Publishing a public Nostr event requires a separate review and confirmation. Anyone with a copy can share it independently.
5. The host can remove builders or end the session. Each client keeps its last verified version. End co-op to walk, switch worlds or replace scenery. If the host disappears, compare hashes and choose a shared save before hosting again. There is no automatic host election.

This alpha supports one host and three approved editors. The host holds up to 128 changes in memory. Save and restart together for longer builds. The room exchanges bounded edits and revision hashes. It does not transfer the starting world. A late joiner can start from the original or current revision. Catch-up replays one acknowledged change at a time, so a recent save is faster. Edit messages use `roomOnly` and expire on room change. Each proposal is limited to 3,200 UTF-8 bytes. A stroke can have up to 96 points, a 4 m radius and touch 24 chunks. Use shorter strokes for large changes.

## Build a 3D skybox

Save a landscape such as [Ravine](ravine.mjs), then open the level where it should appear. In **My Worlds** select the scenery save and choose **Use as 3D skybox**. Return to ground level. Under **Editor → Lighting** adjust scale (4× to 12×), rotation or the source origin in metres. Raising origin Y lowers the distant terrain. Use **Remove skybox** or Undo to restore the previous view.

The destination embeds a single snapshot of the source recipe. Nested scenery and source lamps are dropped. Changing a source save later requires selecting it again. **Sharing the destination includes the editable scenery data**, which counts toward file, account and public post limits. Choose a source you can share.

A worker samples a 1 m terrain grid and combines it with buildings, roofs and simplified trees into one indexed mesh capped at 32,000 triangles. Very dense scenery can exceed the cap. The central 46 m radius stays clear. The miniature uses the destination’s ambient light, sun and sky tint. Grass, windows and interior details are omitted. Overview hides it, and walking, interaction rays, tool previews and terrain collisions ignore it.

## Open a world on another device

1. Open **Forge → My Worlds**. Desktop and phone also have a **Worlds** shortcut. In a headset use the Forge tile beside the arch in the wrist menu.
2. Sign in to your existing BitLogin account on both devices. Use the same Forge origin on both. A guest or device-only pairing can keep local drafts. Securing a guest creates an account.
3. Choose **Save as** and type a project name. For later edits use **Save to account**. Wait for **Account save confirmed** before changing devices.
4. On the other device open **My Worlds**, press **Refresh My Worlds** and select a thumbnail. Choose **Open world** to continue. **Version history** restores an earlier state as a separate local copy. Use **Save to account** to take that copy with you.

Edits autosave on this browser. Browser storage is plaintext and scoped by account for signed-in edits. A shared browser profile is not a private vault. Local-only changes need an explicit save to sync. Another device's changes can prevent saving. Refresh and open the latest version or choose **Save as** to preserve a separate branch. Simultaneous editing has no distributed lock or automatic merge.

**Open nevent or naddr** accepts a signed revision reference or a private latest-world address. Private references require the original account. A public post requires a separate sharing action and confirmation. It puts the name and editable recipe on the author's public Nostr feed. Anyone can copy them. The public latest link looks up subsequent signed posts from the same author for that project. Opening a reference, a shared link or a file creates a copy. A link alone never replaces the current project.

## Authoring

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
| Nature | Draw ponds, rivers, forests or ground materials. Set wind, gusts and sound choices. [Landscape controls](kits.md#water-planting-and-wind) |
| Plant | In Terrain, paint oaks, pines, ferns or patches of grass. Select Erase plants to clear an area. On desktop, put tools away and use Plant to cycle brushes. |
| Erode | Paint **Runoff** along a dry channel or **Strata** across a cliff. Tap the pattern or strength to cycle it. Use **Natural ground**, **Rock slope** and **Rock layers** in Terrain to change the material blend. |
| Terrain | Choose Add ground, Dig, Smooth or Erode. Change brush radius with the buttons or scroll at ground level. B or Y undoes while editing. Desktop also supports Ctrl/Cmd+Z and redo. |
| God’s eye | In VR hold one grip to translate and two to scale and rotate. Tracked fingertip pinches can grab the model. On a flat screen drag with no brush active, pinch and twist, or scroll to zoom. |
| Walk here | Choose open ground in the model with a tap or trigger. Return to ground goes back to the previous location. Fit landscape restores the overview framing. |

[Try a diagonal wall, an off-grid extension or a connected building](kits.md#build-away-from-the-grid). [Try an irregular floor, a curved wall and a path to a door](kits.md#trace-a-shape).

The independent build includes [Orchard](orchard.mjs). Append `?recipe=/orchard.json` to that build’s address to open an editable cottage with a traced room, stairs, a path, a light and 155 planting positions. This is an optional example. A blank world still starts with Studio. [Materials and planting](kits.md#materials-and-planting) · [How assets relate to Nostr saves](storage.md#where-kit-assets-live).

Try `?recipe=/woodland.json` for [Woodland](woodland.mjs), a forest pond fed by a waterfall. Open **Nature → Wind** to change direction or switch between rustling leaves and needles. After building, run `BITBLOCKS_HEAVY_LOCK=$HOME/.cache/bitblocks-quick.lock sh scripts/heavy.sh node --import tsx sites/forge/landscape-trial.mjs` for an offline walkthrough and sound checks.

Open `?recipe=/ravine.json` for [Ravine](ravine.mjs), an editable terrain study with a dry channel, exposed banks and pines. [Try both erosion brushes and change the rock angle](kits.md#weather-a-landscape).

## Implementation and limits

- Existing voxel recipes retain their hashes. The optional `studio` field stores bounded parametric brushes, local rotations, room connections, point lights and global settings. World units are integer millimetres. Scaling the shared terrain group leaves the recipe unchanged. The history of the layout and strokes supports undo during the session. Saved revisions preserve the scene and terrain strokes.
- The default 64 × 64 m workspace supports 128 brushes, four unshadowed point lights, 96 trees and 320 grass patches. Rectangular brushes use one instanced mesh with up to two additional batches for roofs. Traced shapes share a separate indexed mesh. Collision and picking check individual brush bounds before testing their solids. The grid shader attenuates lines as they approach subpixel width. Shader compilation and fill cost still need real Quest profiling.
- The BitLogin world signer derives the NSWP-12 addresses, encrypts and signs the revisions, per-world heads and library index. Forge checks signatures, owner, address, decrypted contents and recipe hash. Each save takes three to six slot writes. Confirmations depend on relay retention and availability. Save limits can delay a retry. Files is the private fallback for larger recipes.
- The library permits up to 512 rows subject to the compressed index fitting one save. A revision can use four 30,500-character compressed base64 parts. File import is limited to 512 KiB and public posts to 20,800 base64 characters. No signing keys belong in Forge.
- A public revision uses an ordinary kind 1 post with a Forge origin tag and an author-scoped project identifier. A private latest address uses kind 37304. Public posts do not provide a replaceable public naddr.

## Verification

Build the core first with `npm run build -w @nswp/core`. Run `npm run test:forge`, `node sites/forge/build.mjs`, `npm run trial -- trials/forge.mjs --vulkan --stereo` and `npm run gate -- --quick`. The trial substitutes a temporary signer and relays, exercises mobile and desktop, and emulates controllers in stereo. It makes no public posts.

Run `node --import tsx sites/forge/bench.mjs` to compare a full replay with a warm erosion preview on the same 12 chunks of Ravine. The benchmark checks positions, normals, exposure and indices. It times field generation and meshing in one process. Worker messaging, the editor, display and headset compositor are excluded.

Run `npm run trial -- trials/forge-room.mjs` for the three-browser WebRTC trial with local stand-in relays. Verify host approval, author-specific undo, late replay, relighting, revocation and ending a session.

Run `node --import tsx sites/forge/bench-architecture.mjs` for repeatable CPU tests of 128 detailed rooms and 128 mixed sketches. This measures applying an accepted layout, then querying floor, clearance and picking. A separate loop exercises a path preview on a synthetic slope. The final case adds 32 fitted rooms and the full planting budget, reports visible plant counts, and times geometry changes separately from light or planting edits. It excludes hashing, save I/O, voxel work, UI, rendering and headset compositing.

Before release, try a physical Quest 3S and a separate laptop signed in at the same origin. Check VR keyboard entry, grip tracking, hand tracking, comfort fade, doorway clearance, reconnect and a private Files round trip. Measure frame times with a dense sculpt and all four lights. Use the Alpha door in `sites/forge/door/`. Its signed description and pictures are unchanged. The separate NSWP listing was retired. The shared release does not deploy this site.
