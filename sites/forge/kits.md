# Forge Phase B · Build with context

## Build away from the grid

1. Choose **Overview → Wall**. Click **Snap** so the label reads **Free**. Desktop **G** toggles the same setting. In the wrist editor turn off **Build → Snap to grid**. Drag from any start to any end. The wall follows the stroke. Leave **Measured lines** on to judge scale or hide them separately.
2. Draw a room or floor. Choose **Select**. Tap the piece, then drag its surface to move it horizontally. Gold handles pull an edge, mint changes height or floor elevation and violet turns the piece. To turn from an overhead view, sweep around the pivot. Use the Build angle field for precision or a shallow viewing angle. A trigger drag edits the object. Grips manipulate the tabletop. Undo reverts one accepted gesture.
3. Start another **Room** on an outside wall and drag outward. It inherits that building’s orientation and storey. Even after switching back to Snap, the starting edge stays flush. Starting on open ground makes an independent room. Selecting a different kit leaves Free active.
4. Choose **Select**, then **Connect** for a single eligible neighbour. With multiple choices use **Build → Connect rooms** and pick a local side. Walk through the result. Pulling that partition updates both widths. Dragging the surface moves the connected building. Use **Group angle** to turn it together, or **Disconnect** to separate it.

Free stores construction distances in millimetres and angles in hundredths of a degree. Snap rounds new footprints and applies increments to pulls and moves. Numeric nudges use the selected step. Existing geometry stays where it is when changing the setting. Snap, guides, the selection, roof visibility and the tabletop transform are local view or tool choices. The underlying terrain keeps its voxel resolution.

A connection needs a level, shared edge in the same local coordinate system, room for a 1.5 m opening and clear space through both walls. There is one link per side. A connected room keeps its own exterior entrance unless it already faces that passage. A second room rotated independently to a similar angle may have a different pivot. Extend from an edge to share a plane. Choose Trace to draw curves and irregular shapes.

## Trace a shape

In Overview, choose **Wall**, **Floor** or **Room**, then turn on **Trace**. On a headset these controls are in **Editor → Build**. Drag with the mouse, one finger or a controller trigger. The same Trace setting follows you across these three tools. Turn it off to return to straight walls and rectangular brushes. Choosing a kit’s building settings preserves the current Trace setting.

- **Wall** follows the stroke, rounds the bends and keeps both ends. Thickness and height come from Build. A tight bend can fold a thick wall. A red line means the shape needs adjustment.
- **Floor** closes the last edge when you release. Try an L or an angled bay. The walkable area, selection and My Worlds thumbnail follow the outline.
- **Room** adds perimeter walls and a 1.5 × 2.2 m doorway. Its footprint must span at least 3 m on both axes. An unambiguous nearby path can suggest an entrance. Otherwise the longest side gets the opening. The mint bar shows where it will be. Choose **Turn** to cycle through sides with enough space. Use the same fittings as a rectangular room under **Build**. Shared partitions still require rectangular rooms.
- **Path** always draws freehand. The default width is 1.6 m. Enter 0.4–6 m in Build. Choose a width while drawing tools are armed for the next path, or switch to Select to change an existing path. **Follow terrain** samples the top surface under the centre and sides of the trail. Turn it off before drawing to use one elevation for the whole stroke. Each cross section uses the highest sample plus a 4 cm lip. Steep side slopes can leave a raised edge. This tool does no excavation or grading. Draw inside a cave with Follow terrain off.
- **Select** shows gold points for reshaping, mint for elevation or height and violet for rotation. Drag the surface between the points to move the piece. Movement and rotation preserve a path’s saved elevations. **Fit path to terrain** resamples after a move or a terrain edit. Editing a control point or path width uses the current Follow terrain setting. Undo restores a whole gesture. A cancelled drag leaves the previous shape and collision intact.

### Alignment and spacing

**Hints** offers a mint guide near a corner, endpoint, midpoint, edge, door or axis through the stroke origin. **Magnet** accepts nearby matches. **No hints** disables the guides. On the wrist, cycle **Alignment** in Build. These settings are independent of **Snap to grid** and **Measured lines**. Snapping applies to corners and stroke endpoints after simplification so intermediate curve samples stay smooth. Disable Snap to keep millimetre placement. The terrain grid stays unchanged.

### Save and performance limits

Each trace is one brush in the existing 128-brush budget. The editor retains at most 256 input samples during drawing and reduces these to at most 24 editable points. Curves use two smoothing passes. A trail has fewer than 160 cross sections. The recipe stores local millimetre points, a width for paths, optional terrain elevations and a door edge for rooms. Closed outlines are simple polygons with no holes. Reject crossing control lines, collapsed edges, folded sections and out-of-bounds solids. Reopen new shapes in a build that supports them.

Committed traces share one reusable indexed geometry buffer. The preview uses a separate buffer. Alignment searches nearby spatial cells. A terrain stroke never silently changes an accepted path. Device profiling should cover sustained drawing on heavily sculpted ground, repeated point pulls, stereo fill and large overlapping selections.

## Weather a landscape

Start with a hill, or open `?recipe=/ravine.json` in a build that includes this sample. Put away any building tool. Choose **Erode** in the strip or **Editor → Terrain → Erode** on the wrist.

1. Drag **Runoff** from the shoulder of the hill towards the foot. Follow the line you want water to take. Try a broad **Light** pass, then a smaller **Deep** pass down the middle. Repeated passes deepen the channel and expose more soil and stone. Switch to **Strata** and sweep sideways across a steep face to cut tilted rock beds.
2. Cycle **Light**, **Medium** and **Deep** with the strength button. The brush starts at 2.5 m radius. Use the terrain size controls or scroll at ground level. In Overview, scrolling changes the view. A drag or trigger sweep makes one edit. Undo restores both the cut and its surface.
3. Gray and orange show the effect inside the brush while retaining measured lines elsewhere. Turn on **Natural ground** for continuous cover. **Rock slope** sets the middle of the grass-to-rock transition, measured from horizontal. Cycle 25°, 35°, 45°, 55° and 65°. Lower values expose rock sooner. Soil shows on disturbed ground and between grass and stone. **Rock layers** mixes fractured rock at 0% with sediment bands at 100%. These two controls appear on natural terrain or while Erode is active.
4. Apply **Orchard** at 55° and then **Fjord** at 35° to the same cut. Compare the rock line, soil and bedding. Mix just the soil using **Kits → Mix and share**. A captured kit carries the palette, slope and bedding. Stroke pattern, strength and radius are recorded on each world edit. The kit’s tool radii cover Raise and Dig.
5. Walk along the channel and inspect the sides. Existing plant positions stay fixed horizontally and resample the terrain vertically. Refit a previously placed trail explicitly using **Fit path to terrain**.

Each `erode` stroke stores a centreline and radius in millimetres, a `runoff` or `strata` pattern and a strength from 1 to 3. Seeded noise and a smooth falloff remove material inside the swept volume. Holding still never accumulates wear. This is an art tool for directing weathering. It does not simulate water flow, sediment transport or deposition. A later Raise or Dig replaces exposure where it replaces field samples.

The editor reconstructs the exposure mask locally. Terrain meshes, masks, generated textures and shader code stay out of saved events. Existing recipes keep their hashes. Earlier natural terrain gains smoother material blending. Use an updated Forge build to reopen new weathering strokes or import kits with soil, cliff angle or bedding. Without these fields Forge derives soil from the rock color and uses 45° and 65% bedding.

## Materials and planting

The blank Studio keeps its measured surfaces. In **Build**, select any brush and cycle **Surface** through boards, stone and panels. **Inherit** restores its kit surface or the measured grid. Timber uses boards, civic uses stone, and tower and hull use panels. A single 128 × 128 RGBA tile packs the four patterns, including shingles for pitched timber traces. Forge creates the tile locally and filters smaller levels as surfaces recede. Changing a surface leaves its tint, dimensions and movement intact.

In **Terrain**, choose **Natural ground** to see grass and rock pigments. Choose oak, pine, grass or erase on the wrist. The desktop strip offers **Plant** while tools are put away. Press the same icon to cycle choices. Tap to plant once or drag across the ground. Erase removes nearby plantings of all kinds. Undo restores the whole stroke. The terrain brush and the planting brush have independent histories within the same undo timeline.

Planting uses the uppermost surface. A saved entry holds its type and horizontal position in millimetres. Its position determines orientation, scale and tint variation. After a terrain edit the roots follow the new surface. A brush occupying a root hides that plant until there is room again. Plants are scenery and have no collision. This first collection supports 96 trees and 320 grass patches, in up to three instanced draws. A tree canopy can overhang a room. Keep the entrance and the camera path clear when planting.

## Shape the room

Select a room, open **Kits**, choose **Orchard**, **Fjord**, **Neon** or **Atrium** and press **Restyle room**. A first style on an empty traced shell also fits the roof, openings and trim. Subsequent profile changes preserve the enabled options. Use **Paint world** separately to adopt the palette. For an example on a build with the sample installed, open `/?recipe=/orchard.json` and choose Overview. The [sample source](orchard.mjs) is also used for the offline event measurement.

- **Cover room** adds a ceiling. Pitched kits also add a single ridge along the long local axis. Each roof triangle is clipped at that ridge, leaving concave cutouts open when the room rotates. The ceiling is the solid boundary. The pitch above it is decorative. **Look inside** hides roofs in Overview and leaves collision intact. Returning to ground restores them.
- **Bring in daylight** cuts window openings in available walls. On a traced plan, each eligible wall receives an opening and a wide entrance gets flanking windows. **Frame openings** adds trim. Windows have no glass or baked light. Trim is decorative.
- Raise a room with **Move Y +**. **Support room** fits a solid base to the lowest sampled support. For a traced room Forge samples each corner and edge midpoint. The base follows the perimeter. **Reach entrance** fits straight steps to a clear, nearly level approach 0.1–3 m below the door. Clear a landing before adding stairs. The stairs follow the outward normal of the chosen edge. Turning a traced door resamples the new approach. An invalid landing cancels the edit. Changing the terrain or moving the building horizontally can change the ground under it. Remove and reapply supports and stairs to sample it again.
- **Studio** starts with measured surfaces. **Orchard** uses timber posts and pitched roofs. **Fjord** uses ribs, narrow openings and a shallow roof. **Neon** uses broad windows and luminous bands. **Atrium** uses a flat cap, framed windows and a canopy. **Use building settings** starts new themed rooms with roof, windows and trim. **Restyle room** changes the selected room’s profile while respecting which features are enabled. **Paint world** changes the palette independently.

## Make a room from a path

Draw a short floor as a path. Start a room on bare ground and drag until the middle of a wall meets the end of the floor. The translucent shell and mint threshold are the proposal. Move the far corner and see the result before releasing. Release commits one room. Undo removes it and leaves the floor. Walk through from either side. In Build, lock an orientation for new rooms or rotate the selected doorway. Later floor edits leave accepted doors alone.

A floor must reach within 250 mm of the wall, extend at least 750 mm outward and cover the middle metre. Ignore high or low approaches, other brushes blocking the opening and ambiguous matches. The fallback is the existing +Z door. The rule only considers construction brushes. It cannot guarantee clearance from sculpted terrain. A plain room uses seven boxes. The same local transform drives geometry, picking and collision. Automatic door inference only considers brushes on the same plane. Only resolved values enter a recipe. The existing default direction takes no extra bytes.

## Mix and share

1. Select a brush in Build. **Pin this color** keeps its current color when the world palette changes. **Use kit color** restores inheritance. Explicit repaint also removes a pin.
2. Open **Editor → Kits**. The tile shows both construction colors, grass, rock and any explicit soil tint. Choose a sample. **Paint world** changes colors. **Use building settings** sets up the next room. Raise and Dig select individual sculpt tools. A kit cannot silently change the terrain, paint and tool together.
3. To see grass and rock, set the terrain material to natural in Build. Under **Mix and share** choose a single slot to take just that pigment from the selected sample. Undo reverses each paint operation. Restore studio paint drops the world palette and retains pinned colors.
4. Set the construction settings and brush radii you want. Capture a name under **Mix and share**. The capture uses the current world palette, construction defaults and last used Raise and Dig radii, falling back to the chosen sample for unused operations. Copy the selected kit code. On another device paste it into **Preview kit code**. Inspect the sample before applying. Capturing or importing replaces the single custom tile in memory. The world keeps its resolved colors and geometry after a reload. Save the code separately to keep the presets.

The local fg1 code contains a checksum and canonical JSON, capped at 500 characters. It accepts fixed integer parameters, colors and an optional built-in architecture profile. No account, world edits, external URLs or executable code travel in it. Anyone can generate the checksum. It detects corruption and does not authenticate a creator. The code uses the Forge menu field and copy controls. No Nostr announcement is sent.

One byte per terrain vertex carries interpolated exposure. The shader uses surface normals and three filtered reads of one shared 128 × 128 RGBA texture. Local coordinates keep detail fixed while the tabletop rotates or scales. Unpainted grid chunks keep the simple grid shader. Workers allocate a mask only for chunks reached by an erosion brush. For the current erosion gesture, a worker reuses up to 1.5 MiB of field buffers from before the gesture. It compares the full terrain recipe excluding the last stroke and layout, so branching after undo cannot reuse stale ground. Moving the brush always starts from the same field. The three-worker cap bounds those buffers to 4.5 MiB across the pool. Mesh data, worker messages, height caches and GPU memory are separate. Mixing pigments needs zero terrain jobs. The shared room preview uses one reusable instanced mesh. The threshold and outline are visible only during editing. The floor rule visits at most four sides × 128 brushes and performs no model inference or network calls.

## Interaction direction

Pounce Light shows paths creating entrances and buildings adapting to elevation in the [Tiny Glade description](https://store.steampowered.com/app/2198150/Tiny_Glade/). Its [developer notes](https://steamcommunity.com/app/2198150/announcements/) describe quick tools near the cursor, context hints and style transfer. Forge can use these lessons in a walkable editor with its own controls and visual language.

The desktop strip stays clear of the BitPortal bar. During a building drag it yields to dimensions and the ghost. The VR wrist keeps setup and exact settings off the work surface. Selection handles share a single instanced mesh. One grip moves the model, two change scale, and a trigger pulls a selected edge. Test the same operation from inside, outside and at tabletop scale. Retain numeric entry.

Next try the reverse drawing order. Bring a path to an existing wall and suggest an opening. Show what will change, preserve a manual lock and require acceptance before cutting anything. Then explore fittings on arbitrary walls, stairs between landings and railing breaks. Give each suggestion a visible reason, one-step undo, and a plain shape option. Test clearance and persistence before decoration.

## Still to build

The samples cover pigments, tool parameters, generated materials, vegetation and built-in architectural profiles. External meshes, texture files, authored shape generators, signed creator packages, version history for kits, per-region assignments and a shared library are future work. Keep geometry sockets, clearance and collision independent of decorative assets. Pin content hashes, budget decoded textures and triangles, and show missing dependencies explicitly before applying. See the [authoring plan](../../docs/plans/forge-authoring.md).
