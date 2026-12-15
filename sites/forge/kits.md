# Forge Phase B · Build with context

## Build away from the grid

1. Choose **Overview → Wall**. Click **Snap** so the label reads **Free**. Desktop **G** toggles the same setting. In the wrist editor turn off **Build → Snap to grid**. Drag from any start to any end. The wall follows the stroke. Leave **Measured lines** on to judge scale or hide them separately.
2. Draw a room or floor. Choose **Select**. Tap the piece, then drag its surface to move it horizontally. Gold handles pull an edge, mint changes height or floor elevation and violet turns the piece. To turn from an overhead view, sweep around the pivot. Use the Build angle field for precision or a shallow viewing angle. A trigger drag edits the object. Grips manipulate the tabletop. Undo reverts one accepted gesture.
3. Start another **Room** on an outside wall and drag outward. It inherits that building’s orientation and storey. Even after switching back to Snap, the starting edge stays flush. Starting on open ground makes an independent room. Selecting a different kit leaves Free active.
4. Choose **Select**, then **Connect** for a single eligible neighbour. With multiple choices use **Build → Connect rooms** and pick a local side. Walk through the result. Pulling that partition updates both widths. Dragging the surface moves the connected building. Use **Group angle** to turn it together, or **Disconnect** to separate it.

Free stores construction distances in millimetres and angles in hundredths of a degree. Snap rounds new footprints and applies increments to pulls and moves. Numeric nudges use the selected step. Existing geometry stays where it is when changing the setting. Snap, guides, the selection, roof visibility and the tabletop transform are local view or tool choices. The underlying terrain keeps its voxel resolution.

A connection needs a level, shared edge in the same local coordinate system, room for a 1.5 m opening and clear space through both walls. There is one link per side. A connected room keeps its own exterior entrance unless it already faces that passage. A second room rotated independently to a similar angle may have a different pivot. Extend from an edge to share a plane. Diagonal walls are straight segments. Polygon rooms and curved strokes still need a separate footprint tool.

## Shape the room

- **Cover room** adds a ceiling. Pitched kits also add a ridge along the long axis. **Look inside** hides roofs in Overview and leaves collision intact. Returning to ground restores them.
- **Bring in daylight** cuts window openings in available walls. **Frame openings** adds trim. Windows have no glass or baked light. Trim is decorative.
- Raise a room with **Move Y +**. **Support room** fits a solid base to the lowest sampled corner. **Reach entrance** fits straight steps to a clear, nearly level approach 0.1–3 m below the door. Clear a landing before adding stairs. Changing the terrain or moving the building horizontally can change the ground under it. Remove and reapply supports and stairs to sample it again.
- **Studio** starts with measured surfaces. **Orchard** uses timber posts and pitched roofs. **Fjord** uses ribs, narrow openings and a shallow roof. **Neon** uses broad windows and luminous bands. **Atrium** uses a flat cap, framed windows and a canopy. **Use building settings** starts new themed rooms with roof, windows and trim. **Restyle room** changes the selected room’s profile while respecting which features are enabled. **Paint world** changes the palette independently.

## Make a room from a path

Draw a short floor as a path. Start a room on bare ground and drag until the middle of a wall meets the end of the floor. The translucent shell and mint threshold are the proposal. Move the far corner and see the result before releasing. Release commits one room. Undo removes it and leaves the floor. Walk through from either side. In Build, lock an orientation for new rooms or rotate the selected doorway. Later floor edits leave accepted doors alone.

A floor must reach within 250 mm of the wall, extend at least 750 mm outward and cover the middle metre. Ignore high or low approaches, other brushes blocking the opening and ambiguous matches. The fallback is the existing +Z door. The rule only considers construction brushes. It cannot guarantee clearance from sculpted terrain. A plain room uses seven boxes. The same local transform drives geometry, picking and collision. Automatic door inference only considers brushes on the same plane. Only resolved values enter a recipe. The existing default direction takes no extra bytes.

## Mix and share

1. Select a brush in Build. **Pin this color** keeps its current color when the world palette changes. **Use kit color** restores inheritance. Explicit repaint also removes a pin.
2. Open **Editor → Kits**. The tile shows both construction colors, grass and rock. Choose a sample. **Paint world** changes colors. **Use building settings** sets up the next room. Raise and Dig select individual sculpt tools. A kit cannot silently change the terrain, paint and tool together.
3. To see grass and rock, set the terrain material to natural in Build. Under **Mix and share** choose a single slot to take just that pigment from the selected sample. Undo reverses each paint operation. Restore studio paint drops the world palette and retains pinned colors.
4. Set the construction settings and brush radii you want. Capture a name under **Mix and share**. The capture uses the current world palette, construction defaults and last used radius for each operation, falling back to the chosen sample for unused operations. Copy the selected kit code. On another device paste it into **Preview kit code**. Inspect the sample before applying. Capturing or importing replaces the single custom tile in memory. The world keeps its resolved colors and geometry after a reload. Save the code separately to keep the presets.

The local fg1 code contains a checksum and canonical JSON, capped at 500 characters. It accepts fixed integer parameters, colors and an optional built-in architecture profile. No account, world edits, external URLs or executable code travel in it. Anyone can generate the checksum. It detects corruption and does not authenticate a creator. The code uses the Forge menu field and copy controls. No Nostr announcement is sent.

A single byte per terrain vertex selects the slope class. The vertex shader resolves it to the original linear RGB before interpolation. Mixing pigments needs zero terrain jobs. The shared room preview uses one reusable instanced mesh. The threshold and outline are visible only during editing. The floor rule visits at most four sides × 128 brushes and performs no model inference or network calls.

## Interaction direction

Pounce Light shows paths creating entrances and buildings adapting to elevation in the [Tiny Glade description](https://store.steampowered.com/app/2198150/Tiny_Glade/). Its [developer notes](https://steamcommunity.com/app/2198150/announcements/) describe quick tools near the cursor, context hints and style transfer. Forge can use these lessons in a walkable editor with its own controls and visual language.

The desktop strip stays clear of the BitPortal bar. During a building drag it yields to dimensions and the ghost. The VR wrist keeps setup and exact settings off the work surface. Selection handles share a single instanced mesh. One grip moves the model, two change scale, and a trigger pulls a selected edge. Test the same operation from inside, outside and at tabletop scale. Retain numeric entry.

Next try the reverse drawing order. Bring a path to an existing wall and suggest an opening. Show what will change, preserve a manual lock and require acceptance before cutting anything. Then explore curved walls, polygonal footprints, stairs between landings and railing breaks. Give each suggestion a visible reason, one-step undo, and a plain shape option. Test clearance and persistence before decoration.

## Still to build

The samples cover pigments, tool parameters and built-in architectural profiles. Meshes, texture files, authored shape generators, signed creator packages, version history for kits, per-region assignments and a shared library are future work. Keep geometry sockets, clearance and collision independent of decorative assets. Pin content hashes, budget decoded textures and triangles, and show missing dependencies explicitly before applying. See the [authoring plan](../../docs/plans/forge-authoring.md).
