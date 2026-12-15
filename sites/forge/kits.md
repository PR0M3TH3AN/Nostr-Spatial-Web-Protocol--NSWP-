# Forge Phase B · Build with context

## Make a room from a path

Draw a short floor as a path. Start a room on bare ground and drag until the middle of a wall meets the end of the floor. The translucent shell and mint threshold are the proposal. Move the far corner and see the result before releasing. Release commits one room. Undo removes it and leaves the floor. Walk through from either side. In Build, lock an orientation for new rooms or rotate the selected doorway. Later floor edits leave accepted doors alone.

A floor must reach within 250 mm of the wall, extend at least 750 mm outward and cover the middle metre. Ignore high or low approaches, other brushes blocking the opening and ambiguous matches. The fallback is the existing +Z door. The rule only considers construction brushes. It cannot guarantee clearance from sculpted terrain. A room uses the same seven boxes for its shape and collision at all orientations. Only resolved values enter a recipe. The existing default direction takes no extra bytes.

## Mix and share

1. Select a brush in Build. **Pin this color** keeps its current color when the world palette changes. **Use kit color** restores inheritance. Explicit repaint also removes a pin.
2. Open **Editor → Kits**. The tile shows both construction colors, grass and rock. Choose a sample. **Paint world** changes colors. **Use building settings** sets up the next room. Raise and Dig select individual sculpt tools. A kit cannot silently change the terrain, paint and tool together.
3. To see grass and rock, set the terrain material to natural in Build. Under **Mix and share** choose a single slot to take just that pigment from the selected sample. Undo reverses each paint operation. Restore studio paint drops the world palette and retains pinned colors.
4. Set the construction settings and brush radii you want. Capture a name under **Mix and share**. The capture uses the current world palette, construction defaults and last used radius for each operation, falling back to the chosen sample for unused operations. Copy the selected kit code. On another device paste it into **Preview kit code**. Inspect the sample before applying. Capturing or importing replaces the single custom tile in memory. The world keeps its resolved colors and geometry after a reload. Save the code separately to keep the presets.

The local fg1 code contains a checksum and canonical JSON, capped at 500 characters. It accepts fixed integer parameters and colors. No account, world edits, external URLs or executable code travel in it. Anyone can generate the checksum. It detects corruption and does not authenticate a creator. The code uses the Forge menu field and copy controls. No Nostr announcement is sent.

A single byte per terrain vertex selects the slope class. The vertex shader resolves it to the original linear RGB before interpolation. Mixing pigments needs zero terrain jobs. The shared room preview uses one reusable instanced mesh. The threshold and outline are visible only during editing. The floor rule visits at most four sides × 128 brushes and performs no model inference or network calls.

## Interaction direction

Pounce Light shows paths creating entrances and buildings adapting to elevation in the [Tiny Glade description](https://store.steampowered.com/app/2198150/Tiny_Glade/). Its [developer notes](https://steamcommunity.com/app/2198150/announcements/) describe quick tools near the cursor, context hints and style transfer. Forge can use these lessons in a walkable editor with its own controls and visual language.

The desktop strip stays clear of the BitPortal bar. During a building drag it yields to dimensions and the ghost. The VR wrist keeps setup and exact settings off the work surface. The next experiment should put a few grabbable handles directly on a selected piece. One grip moves the model, two change scale, and a trigger pulls a selected edge. Test the same operation from inside, outside and at tabletop scale. Retain numeric entry.

Next try the reverse drawing order. Bring a path to an existing wall and suggest an opening. Show what will change, preserve a manual lock and require acceptance before cutting anything. Then explore paired room thresholds, stairs between landings and railing breaks. Give each suggestion a visible reason, one-step undo, and a plain shape option. Test clearance and persistence before decoration.

## Still to build

The samples cover pigments and existing tool parameters. Meshes, texture files, authored shape generators, signed creator packages, version history for kits, per-region assignments and a shared library are future work. Keep geometry sockets, clearance and collision independent of decorative assets. Pin content hashes, budget decoded textures and triangles, and show missing dependencies explicitly before applying. See the [authoring plan](../../docs/plans/forge-authoring.md).
