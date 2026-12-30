# How much fits in a Forge note?

In **My Worlds → Check world size**, Forge measures the current revision on this device. It needs no signature or relay. Public sharing shows the inline estimate or the public file sizes before the separate confirmation. Changing the name, parent, thumbnail or recipe can change the size. A successful size check cannot predict relay acceptance or retention.

## Device recovery

On this browser, Forge reads existing local saves and moves new revisions and pointers to IndexedDB when space runs low. Both stores are unencrypted and can be cleared with site data. On desktop **Worlds → Download world** makes an unencrypted JSON backup. Use **Open local world as copy** to verify and edit it separately. A downloaded world includes placed Studio model versions. It excludes the private workbench draft. BitLogin Files remains available for private backups.

## Experimental scale tests

The [large-world study](../../docs/plans/forge-implementation.md#large-worlds-on-quest-3s) has a local, in-memory experiment for splitting stroke history by location and reusing identical bytes. Public streaming uses a signed release index. Local and private full saves hold complete revisions. Regional sculpting keeps a separate device journal.

### Roadmap for tiled worlds

- [x] Separate the number of editable plants from the number of detailed meshes drawn. Check both eye views and keep trunk collisions independent of visibility.
- [x] Exercise dense forest painting, replay and camera turns on the current 64 m square. See the [stereo comparison](creation-checklist.md#dense-forest-check).
- [x] Stream terrain detail around the brush or player from the verified recipe. Retain the previous patches during a swap and use a dead band at boundaries. Keep exact cave geometry and independent tree collisions.
- [x] Load nearby vegetation, surface marks, static models, independent architecture and their local collision with terrain. Use sparse masks on the 640 m grid.
- [x] Include neighbouring contributors in a brush sweep. Test a four-way corner, eviction, undo, redo and full verification.
- [ ] Predict fast travel and bound the CPU time spent installing each batch. Measure on a headset before widening the default view.
- [x] Sign a small Nostr revision containing a versioned index. Store spatial pages as hash-addressed Blossom blobs. Reuse unchanged pages across revisions and verify newly fetched bytes before use. Keep the previous verified revision available on failure.
- [ ] Test edits across tile boundaries, offline recovery, corrupt or missing pages, memory pressure and sustained frame times on Quest 3S before expanding the default grid.

A storage page can cover multiple render chunks. File size, working memory and per-frame rendering need separate budgets. The editor should handle page boundaries automatically.

## Current Alpha format

- The recipe describes a 64 × 32 × 64 m volume or experimental 320 × 32 × 320 m and 640 × 32 × 640 m starting volumes (landscape strokes expand the latter two to 512 m vertically), a seed and terrain generator, ordered add/dig paths in millimetres, and optional parametric construction and lights. A room is one brush even when it generates multiple collision boxes and a staircase. Moving a light changes the current record. Undo history for layout changes, rendered triangles and the collision cache stay out of the file.
- The file is UTF-8 JSON with revision metadata and a 12 × 12 thumbnail. The file and decompressed import must each fit 1 MiB. Separate limits include 256 construction brushes, 512 landscape marks, 24 placed lights per region, 8,192 sculpting strokes, 512 points per stroke and a sculpting work check. These bounds interact. A small file can still be too expensive to open.
- An inline public kind 1 event holds gzip then Base64 in ordered `forge-v1` tags of up to 400 characters. The current maximum is 20,800 encoded characters, or 15,600 compressed bytes before padding. At that maximum there are 52 payload tags, three metadata tags and a signer-added origin tag. The human-readable content is short. The event still has JSON, timestamps, hashes, a public key and a signature. Check the complete UTF-8 `["EVENT",event]` message against the relay's limits. The local estimator uses fixed-width hex stand-ins and the current timestamp. The byte-count test includes a Unicode name.
- A private BitLogin save splits the same packed payload into one to 48 **data parts** of up to 30,500 characters each. The first part also names the saves of the others, so from 35 parts on it is shorter (29,573 characters at 48). Readers join the parts whatever their length. A world that needs more parts is refused before anything is sent. Two further encrypted writes update the head and library. The encrypted messages have their own overhead. Saves require readback and space in the index. Files is a fallback within the file limit.
- Public sharing publishes the entire editable snapshot. Review private information first. An account revision stays encrypted. A root identifies a recipe and verifies it once obtained. Finding it on a new device requires the data or a resolvable reference.

### Surface sculpting and regional saves

Recipes retain the original ordered brush points, strengths and materials. Editing, worker preparation, import and regional saves accept up to 600 million weighted units. The work estimate is independent of the current device and zoom. The separate 1 MiB file, 8,192 stroke and 512 point limits still apply. Physical erosion and live co-op have smaller per-gesture envelopes.

A surface brush pays for the projected path and a coarse overview of its clipped bounds. The accounting pitch is the saved landscape pitch or the largest supported pitch with at least 32 steps per radius, from 250 mm to 4 m. The path footprint is the smaller of its clipped rectangle and the brush square swept along the path’s horizontal and vertical map axes, with sample halos. The projection weight per site is 12 plus the point count for immediate profiles, or 32 plus the point count for landscape layers. Noise, forms or erosion add eight. The overview adds four units per 4 m site. All site counts round spans up and add three. A single 320 m radius Smooth dab at the centre of a 640 m map without noise costs 163 × 163 × (12 + 1 + 4) = 451,673 units. This estimate never increases the previous charge or changes the sample positions in the terrain field.

True volume edits keep the original volume charge. Unpitched Raise and Dig at radii of 64 m or more retain the previous guard above 150 million samples per footprint, except Level. Auto uses landscape layers for those large lifts. A user can still select Detail to work at full resolution within that guard.

Regional scenes use the oldest reservation that fits. Original scenes use path count times voxel volume. The next model, `columnWork: true`, discounts column work and reserves landscape interpolation on a metre grid. New larger histories use `surfaceWork: true`. The two flags are mutually exclusive and require a signed work total. Reads verify the base reservation, every partial assembly and the exact total on completion. When editing older streamed worlds, Forge credits the known base profiles and reserves the original cost of unloaded pages. Older editors may refuse an extended history. Keep the original revision for use with those builds.

## Landscape and district persistence

Distant tree and building silhouettes keep horizon version 1 unless a tree needs the extended elevation envelope. Such a file uses version 2 with the same decimetre coordinates and source indexes.

Wide landscape strokes travel in the base recipe. Local edits can still occupy separate spatial pages. Tall terrain bypasses the legacy fixed-height tile layout. Zoom, lighting probes and generated meshes are transient. A view change alone writes no world files. The base still has to fit and load, so the broadest edits are not independently streamed height pages.

When editing an atlas district, reuse a prior encoded page only on an exact byte match. Rebuild the changed manifest and affected neighbours. A seam stroke uses district coordinates and a common sampling grid. This does not provide a cross-district runtime for arbitrary objects. In Explore, an unchanged local or public atlas district can prepare one cardinal neighbour within 44 m of a boundary. A public tiled visit requests the landing region. Local visits verify the saved district against the device store. Forge schedules at most 24 patches per batch, with a limit of 512 keys and 24 MiB of terrain output for the adjacent district. At most 48 terrain meshes form the temporary edge preview.

At an open edge the scene origin shifts by exactly 640 m. Heading and the tracked headset pose stay unchanged. A failed fetch, missing district, held object, co-op session or unsaved change prevents automatic crossing. The system also checks landing height and nearby obstacles. Avoid corners, which need multiple neighbours. A local walk leaves the saved resume point unchanged until the next district save. Travel remains available on public atlas visits and goes to the destination spawn.

## World format

Format 21 saves a planted area as a rule, in `sow` on a `forest` stroke: `v` (the generator's version, 1), `seed`, `plants` (each plant's name and its share in percent; trees and low plants count to 100 separately), and optionally `gap` (room between plants, 50–200 percent of the brush's), `vary` (size up and down, 0–50 percent) and `without` (the places of up to 1,024 single plants a person took out). A plant keeps its room where water, a slope, a road or a person takes it away, so nothing else appears in its place. The stroke's `scale` is in percent of a real plant. [The generator](src/sown.ts) grows the same plants on every device, so a changed one gets a new version and the old one stays. Several such strokes can lie over each other. Later `clear`, `grow` and `shrink` strokes change what stands. The Forge reads and grows these areas. No tool sows one yet.

Format 11 stores up to twelve fitted openings per room in `blocks[].openings`. Each cut records a local wall face or traced edge number, a signed centre offset, width, sill and height in millimetres. A zero sill represents a passage. The primary entrance stays implicit. The renderer and collision queries derive the same wall pieces from those cuts. Removing the last manual cut drops this extension.

A recipe states `format` when it uses a feature that older editors can't read. Recipes without such features omit the field and keep their original root. This editor reads up to format 50 and refuses a newer world with a message that names both numbers.

- **Format 36** adds `layers` to the paint and to a painted ground layer set (`paint.regions`): 1–8 materials from the bottom up, each with a `material` from [terrain-library.ts](src/terrain-library.ts) and, only where they differ from the usual, `slope` (two whole degrees, 0–90), `height` (two values in mm), `slopeFade`, `heightFade`, `breakup`, `coverage`, `worn`, `color` and `off`. The bottom one lies under everything. A set without layers keeps its older rules, and a world without any keeps its bytes. Never rename a material's `id`.
- **Format 48** adds a world's own effects and the settings of the particle editor to `paint.effects`. A recipe can have `also` (up to five more layers), `light`, `haze`, `burns` and, on each layer, the optional settings of [effect-fields.ts](src/effect-fields.ts), each saved only where it differs from its usual value. `paint.effects.own` holds up to 24 effects of the world's own, each with an `id` and a `name`, and a placement names one in `own`. Its `burst` is then the built-in effect nearest to it. A world without any of these keeps its bytes. Every build reads it. A build with `--no-particles` makes none. A world that needs both 48 and 49 says 48: every Forge that reads 48 reads 49, but the Forge of 29 December 2026 reads 49 and not 48. In older worlds, a build without the editor skips kit designs, stamps tied to them and any preset requiring format 48. It explains the omission. Existing format 48 worlds keep their designs on paint reset. Command handles are scoped to a visit and never written to the world.
- **Format 50** adds `cast`, up to 12 people and animals in a level: `id`, `who` (one of the names in [character-level-data.ts](src/character-level-data.ts)), `x`, `y` and `z` of its feet in millimeters (`y` from −8 to 24 m, and from −128 to 384 m on every map of 320 m and more, since the hill they stand on can come in a later piece), `turn` in whole degrees (0 faces +Z), `size` in percent, `mode` (`stay`, `roam` or `follow`) and `ring`, how far from its place it walks, in millimeters. Only the place is saved, never where it has walked to. `follow` holds for the visit it was chosen in, and for everyone else the character stands at its place. A world that needs 48 or 49 and has characters says 50, and every Forge that reads 50 reads both. Every build reads, draws and keeps them. Only a build with `--cast` places or changes them. A world without characters keeps its bytes. Where two devices change them without knowing of each other, both stay: [character-join.ts](src/character-join.ts).
- **Effects made at once by two who don't know of each other** go by one rule, in co-op and in saved edits: [effect-join.ts](src/effect-join.ts). What each of them changed in the paint stays, setting by setting. A new effect takes a free `id` by chance, so two seldom have the same. If they do, the later one gets another, and what was placed with it goes along. In saved edits the new number isn't written: it follows from the edit that made the effect, and a number in an edit means what it meant to the page that made it (`knew`, `on`). A version doesn't tell which number was whose, and somebody may go on from the version before it. So an edit that places an effect made since the version it is on brings along how that effect looks, as a `set` of the setting `paint.looks`, the same before and after. No world has that setting, so a Forge that doesn't know of it leaves it alone. On a later version it is found by its look, then by its number and name. So does one that puts a placed effect back whose maker took it away meanwhile: it brings along how that one looked last. One that is nowhere to be found gets a number of its own, never that of somebody else's. A world holds 24 effects. Of two made at once where only one more fits, the later one is left out, and what plays it goes on with its `burst`.
- **Co-op effect edits** use the existing 3,200-byte envelope. A paint patch can replace one run of designs with `["paint","own",[start,remove,designs]]` or one built-in recipe with `["paint","recipe",[preset,recipeOrNull]]`. The variant `"linked"` in place of `"own"` also recomputes placement fallbacks and removes references to deleted designs. The receiver uses the confirmed paint or the studio defaults, applies the change and validates the complete world. A null recipe restores the preset. Older peers reject the unfamiliar tuple. End co-op to edit a design too large to send.
- **Format 10** adds optional room fields `roofStyle` (flat, gable, hip or shed), `roofPitch` (5–60 cm of rise per metre of span, default 25, total rise limited to 3 m) and `openingProfile` (a kit profile for window dimensions). Omitting the roof override follows the kit. Flat roofs have no rise. This format also allows up to 24 lights per 128 m region, with 64 total on 640 m maps and 24 total on smaller maps. Existing 640 m maps with up to four lights per region keep their previous format unless they use a new feature. Rendering still uses at most four point lights.

- **Format 9** adds optional `terrain.map.curve`, `terrain.map.regions` and generated water mark `followBank`. The [curve](src/voxel/elevation-curve.ts) has 2–16 ordered integer [input, output] points in thousandths of relief relative to `baseMm`, from −250 to 1000. Inputs increase strictly and include both extremes. Outputs never decrease. Monotone cubic interpolation, softened terraces (0 off, 1–32 per relief) and vertical scale (25–200 percent) run after erosion and before broad lifts. Omit a neutral global curve and empty regions. Each of up to eight regions has a curve and 1–128 [x, z, radius] dabs in millimetres relative to the original district. A dab covers its inner half then fades smoothly to zero. Use the strongest dab per region. In order, blend toward each region’s mapping of the original eroded input. Remove a region to recover the previous mapping. The sampled lattice and preview mesh are disposable. A regraded generated branch may carry its original bank clearance in millimetres so subsequent changes can follow its path without regenerating deleted channels. Unsupported portions are hidden only in the derived water field.
- **Format 8** adds four [regional shapes](src/voxel/regions.ts) and an optional `terrain.map.erosion` layer for any generated landscape. The layer stores integer percent strength and a canonical base64 string of 129 × 129 signed little-endian 16-bit millimetre deltas in row-major order (44,376 characters). The outer nodes and spawn stay fixed. The sampler interpolates the displacement into the original height lattice within the original map footprint. Adjoining districts see the unmodified generator beyond this footprint. Moving a river or digging later does not rerun erosion. The [generation worker](src/landscape-generation.ts) also writes ordinary water marks and plants. These can be moved or removed and use the existing storage and rendering paths. Rivers stay within the water tool's height band. They are local to their district.
- **Format 7** adds `terrain.preset = "heightmap-v1"`. Store the world seed, base and relief in millimetres, and `terrain.map` with the landscape kind, original span in millimetres and roughness percentage. Never store generated pixels. [The v1 sampler](src/voxel/heightmap.ts) evaluates a world-aligned 16-bit lattice at the original span divided by 256. Samples interpolate bilinearly before millimetre rounding. The 320 m and 640 m grids retain the extended height range even with no strokes. The 64 m grid keeps its original range. Each worker caches up to 512 KiB of node values. Reusing a page slot cannot change the terrain. A new generator algorithm needs a new version.
- **Format 6** adds `loft` to a rectangular room. Store the editable room and stair parameters once. Regenerate the floor opening, stairs, exterior and collision geometry together. See [kits](kits.md).
- **Format 5** adds `profile.pitchMm` on eligible landscape strokes. Spacing is 500, 1000, 2000, 4000, 8000 or 16000 mm. The first such stroke extends the 320 m or 640 m recipe's vertical bounds to −128000…384000 mm. Buildings, foundations and lamps can use this extended range. On a rolling-hills base, removing the last landscape stroke requires those items to fit the legacy band again. Each stroke stores points, profile and pitch. Rebuild its world-aligned lattice and interpolate the vertical displacement bilinearly. Fine edits retain their authored detail relative to earlier lifts. Reader and worker use the same rules, independent of camera or residency. Pitch changes the work charge, with a halo and a separate charge for horizontal reconstruction. The 600 million work ceiling and byte limits still apply.
- **Format 4** adds a framed `bitportal` zone. Ordinary transition volumes still work with their original format.
- **Format 3:** `enclosed: true` on a natural pond fills the closed XZ outline at one level. The rounded outline is stored once with the first point repeated at the end. Radius sets the bank width, depth sets the bed. The same scanline rule fills water cells and terrain samples, including pages entirely inside the lake.
- **Format 2:** `studio.ocean: true` extends an existing `sea` level to the horizon visually. It adds no simulation pages, swimming area or editable land. Remove the flag when removing the level.
- **Format 1:** painted ground layer sets (`paint.regions`, up to three) and the `region` strokes that paint them. Each stroke stores the set (1–3, or 0 for the world's own rules), its radius and its edge fade.

Builds from before the format field reject any recipe that states it.

## Versions in the person's own folder

Read by every Forge from the release before this one on, and written by none yet (`streamed.open`). Each version is one file that names the earlier files it needs, at most nine. [stream-pack.ts](src/stream-pack.ts) packs and checks it, [stream-parts.ts](src/stream-parts.ts) cuts a world into parts, [stream-own.ts](src/stream-own.ts) finds the newest one.

| Bytes | Meaning |
| --- | --- |
| 0–3 | `FGPK` |
| 4 | The file's form, 1. Any other number is refused as a newer Forge's. |
| 5–8 | Length of the list, big-endian |
| then | The list: JSON, raw deflate |
| then | The new parts, each raw deflate, one after the other |

| Field of the list | Meaning |
| --- | --- |
| `is` | The version's stamp: a hash of the recipe with its table of names |
| `from` | Up to 40 stamps of versions that are in this one, the one before it first. A version without names stands here by its recipe's root. |
| `holds` | For each author's tag, the number of the last edit that is in it |
| `needs` | The world format a Forge must know to open it. A higher one than its own is refused before anything else is read. |
| `files` | The other files, `[SHA-256, bytes]` |
| `parts` | Sorted by name: `[name, SHA-256 of the plain part, file (0: this one, else the place in files), start, bytes, key?]` |

| Part | Contents |
| --- | --- |
| `scene` | The settings, and what isn't cut by place |
| `made` | The table of names |
| `info` | Name, date, thumbnail and the version before, for My Worlds. Damaged or missing, the world opens all the same. |
| `edits` | The edits that went into this version since the one before, with their authors |
| `model/<hash>` | One model |
| `at/strokes/<number>` | Strokes in the order they were made: ids 1–64, 65–128 and so on |
| `at/<cell>/<layer>/<number>` | The other lists, cut by place |

Finished ground is never in it: each device works it out from the strokes.

Which of two versions is the later one is told by `is`, `from` and `holds`, never by a clock. A version that has something the open one lacks, and comes from it, opens. Where neither comes from the other, both are kept and the person chooses. No save to the account goes over a folder version whose `holds` it doesn't cover.

**Held to the packed size.** A private save that begins with `"table":26` may be up to 8 MiB unpacked. Forges from before refuse that number by name. It stands only there: `recipe.format` still says which features a world uses, and can be higher.

## Versioned public game files

Forge uses the same ordinary signed kind 1 event, origin, #forge, project identifier, root and optional door policy for all encodings. The existing ordered `forge-v1` tags carry a gzip-compressed, Base64-encoded Forge document. The decompressed JSON discriminator selects the reader. Old `forge-terrain/1` documents remain self-contained. The `forge-release/1` document is a Forge application index. It introduces no NSWP message, signing permission or new event kind. Older readers will refuse it.

| Index field | Meaning |
| --- | --- |
| `format` | Exactly `forge-release/1` |
| `info` | Same public revision metadata as the self-contained file, including thumbnail and normalized recipe root. No account event or address. |
| `parts` | Ordered list of one terrain file and, only if present, one studio file |
| `slot` | `terrain` holds the normalized recipe except studio. `studio` holds that exact subobject including HUD, signs, signals, lighting and planting. |
| `hash`, `url` | Lowercase SHA-256 of the gzip bytes and a public HTTPS address ending in that digest, optionally with an extension |
| `bytes`, `decoded` | Exact positive byte counts before and after decompression of each UTF-8 JSON part |

Signatures pin the compressed files. The recipe hash separately verifies the meaning after assembly. Changing the journal leaves the terrain part reusable. The compact index fits 4,096 bytes. Aggregate compressed and decoded budgets are each 1 MiB and the reconstructed editable file must also fit 1 MiB. Keep the normal generator, sculpt work and entity limits. There are no recursive dependencies. Both parts are required before opening. Streaming chapters and independent dialogue packs are future stages of the [implementation plan](../../docs/plans/forge-implementation.md#woodland-dive--from-a-published-world-to-a-voiced-game).

### Streaming public terrain

For eligible 320 m and 640 m maps choose **Use streaming Blossom tiles** during public sharing. Older clients may reject releases using a newer version. The 640 m bundled test uses local files in the same format. Its files never count as published Blossom dependencies.

**Spatial releases (`forge-release/3` and `forge-release/4`).** A scene file keeps global settings, broad height profiles for the horizon, gameplay and dependencies that need stable indices. The v3 index lists up to 32 regional files directly. The v4 index uses a directory layer for more than eight files. Both retain the 32 KiB index, signed post limit, 256 KiB decoded leaf and 1 MiB aggregate content guards. Each of five cells per axis spans 64 m or 128 m according to world size. The midpoint of each object's swept bounds determines ownership. Large rows stay whole. A dense cell can span several files.

- In v4 the signed post pins the scene and up to 16 small directories. Each holds up to 16 regional file descriptors, with at most 128 leaves in total. The directory budget is 16 KiB each and 128 KiB combined. Each directory covers a fixed geographic group. Its signed summary gives the bounds, count and byte totals for the child files. The loader verifies that summary and each digest, keeps verified descriptors for the visit and evicts distant file data. There is no recursive URL traversal.
- The publisher asks for approval for new regional blobs first. Their confirmed public locations determine the directory hashes. Unchanged directories can be reused. The final press verifies all dependencies and the complete revision. Corruption prevents publication. This is a two-level index, with bounded memory for a full copy. It does not remove the current whole-recipe size limit.
- Each row stores its kind, original order or ID and value. Rows include sculpting, material and water strokes, forest and rock marks, plants, lights, independent blocks and static Studio poses. Each immutable model definition is stored once. Jointed buildings, tracked or physics-linked models and gameplay effects stay resident. Only entirely decorative sets of silent looping emitters can restart on load.
- An in-memory bounds tree finds overlapping pages. The outer fetch and retention distances are 80 m and 104 m. Frame or buffer pressure can reduce these to 64/88 m or 48/72 m. The 64 MiB soft target covers tracked terrain buffers, masks and decoded active region sizes. Actual heap and GPU use are higher. Required dependencies stay pinned. A worker prepares ground cover and bed data before the swap.

**Layers and model versions.** The publisher groups rows by cell and layer before hashing each file. A lamp adjustment can reuse the surrounding terrain, plants and buildings. Optional `region.layer` labels on v3 and v4 files preserve the existing row format. The reader accepts older mixed files, rejects unknown labels and checks each row against its label. Above 128 files the writer combines layers within each cell, starting with decorative details. Mixed files use the outer distance.

| Layer | Normal fetch distance from swept bounds |
| --- | --- |
| Terrain, water, roads, independent architecture, material strokes | 80 m |
| Forest, individual trees and vegetation strokes | 72 m |
| Static Studio placements | 64 m |
| Grass and fern placements, lights, decorative particles and decals | 48 m |

All distances can shrink to 48 m under pressure. Each layer stays resident an extra 24 m. Required supports and brush sweeps override distance. A failed read keeps the last complete view.

**`forge-release/5`** covers independent Studio models, decals, interactive systems and 640 m scenery. Older readers reject this format. The signed index names the scene, up to eight model files, seven system files, one optional skyline and 16 directories. The scene reserves the original slots, copy counts and triangle costs before loading placements. The first placement requests its model. Forge verifies the file digest, model version and triangle cost before use and caches verified models for that visit. Tracked and physics-linked models stay in the scene. The existing total size and publishing checks still apply. The bundled 640 m Bellwater map uses v5.

- Audio, gameplay, movers, NPC settings, physics, ropes and triggers each get a separate file when present. Each file groups rows by cell with the original indices. Forge restores all these systems together before spawning so a cable can reference a lift and a sign can trigger a sound across cells. Moving objects retain terrain along their authored paths. These files remain resident. They contain authored instructions and settings only.
- A compact table restores array order for each layer in each cell. Inserting ground cover can reuse a distant forest file even when the original indices shift. If the table exceeds 64 KiB or the remaining release budget, the writer uses absolute indices. Stroke IDs and Studio copy addresses always stay intact.
- On 640 m maps Forge retains up to 128 additional short ridge profiles with radii from 8 to 16 m. A v5 map can include up to 32 KiB of distant tree and building silhouettes when space permits. These never affect collision or authoring. Play can continue without that file. The publication check still requires it when listed.

- **Stream playtest → Edit** keeps new terrain gestures in a local journal scoped to the account and source revision. Sweeps request missing contributors with an 8 m margin. Each gesture remains a single undo step. The signed scene reserves the original sculpting workload, including unloaded rows. Missing work metadata forces full loading. **Save full copy** checks the entire original root, applies the journal and saves a complete local revision before clearing recovery. Other authoring tools, co-op and publishing require the full copy. Unchanged verified public files can be reused in the same session. Final publication rechecks dependencies.
- Run `npm run trial -- trials/forge-release.mjs --regions` for a sealed flat release or `npm run trial -- trials/forge-release.mjs --tree` for a hierarchical publish, cross-border edit, undo, redo, incremental republish and fresh readback. The trial intercepts file and relay traffic.

**Terrain-only releases.** The previous format still loads all files before editing.

- `forge-release/2` permits a 32 KiB decoded index inside the existing post limit, one `base` containing the generator and Studio with an empty edit list, and 1–32 `tile` files of at most 256 KiB decoded each. The 1 MiB aggregate limits still apply. Older versions of Forge may reject this format.
- The signed `region` gives the owning cell, zero-based part, count and swept XZ bounds in millimetres. The first point assigns the complete stroke to one of five 64 m cells per axis, starting at −160 m. An endpoint at +160 m belongs to cell 4. Fetch by bounds and replay by ID. A cross-border edit changes only the owning file when it fits. File addresses also depend on the compressed bytes.
- The loader fetches up to two files concurrently and validates each file against its signed digest, sizes and declared content. Until all files arrive it relies on the publisher's signed extents for absent edits. It requests terrain within 48 m of the focus and retains it to 64 m. Buildings, paths, rivers, custom specimens and gameplay can keep additional files resident. Ordinary vegetation follows replacement ground. The base and Studio remain resident.
- The old meshes and collision stay active until a complete replacement is ready. Failed reads retry. Movement into unresolved ground is blocked. Playtest data never replaces the local draft. This does not provide offline play or independently paged private saves.

**Publishing.** My Worlds offers Blossom for a small world and automatically prepares the file review when the inline budget is exceeded. Preparation is local. Each public file needs a press. The BitLogin signer handles consent and storage. A public file remains public if the post is canceled. Private results and missing or mismatched bytes cannot advance. If a VR file confirmation omits the URL, try only the author's signed file hosts by digest. Absence of a verifiable public copy stops publication. The current visit remembers up to 322 confirmed locations per account and checks a matching file before offering another upload. Account changes clear them. The final press checks dependencies again, verifies the signed post and checks relay readback. Retain these files for as long as their releases should open. Redundant copies are not guaranteed.

**Reading.** Search verifies the post and index without requesting game files. The Blossom label means that file availability is checked on open. The kit orders allowed locations according to the visitor's host preference. Fetch without credentials, redirects or a referrer. Reject an excessive stated or streamed length, wrong digest, over-expansion, unsupported recipe or mismatched project and root. A temporary worker handles splitting and assembly on browser builds. The editor waits for a fully checked document before switching. An exact nevent stays pinned. The latest link tries the newest signed update from the same creator and project and falls back to its pinned post on a broken update. A post remains distinct from an approved door.

## Player checkpoints

The journal uses the kit’s NSWP-12 saves for verified dive games with a station ranger. The slot is a digest of the published author, project and exact world root with separate prefixes for guest and account play. The versioned payload checks all three fields again. A press saves locally first. Signed-in account sync uses the signer. An unsuccessful sync can leave a device-only save. The browser retains local copies. Guests on the same device share their guest slot. A new revision gets a new slot until compatible migration is available.

Resume is explicit at the surface beside the station. Changing visits or accounts during a read discards that result. A sign-out clears the station state. The save includes no positions, live room snapshots, code, speech, names or pending interactions. Use the normal game state to display a restored trail marker without publishing a signal. One-shot completion bits only accumulate across resumes within a play session. This checkpoint is personal progress, never proof for an award or a shared-world action.

Run `npm run trial -- trials/forge-release.mjs --checkpoint` with a local build. Two isolated browser profiles use a disposable signer and stand-in relays. Dive, surface, spend a filter, ask Mira for the trail and save. Close the first browser. Resume on a fresh mobile profile and check the remaining filters and active marker without replaying a signal.

## Saved room objectives

**Save completed goals** keeps a separate private copy for the player who pressed it. The room itself has no account or shared secret. Signed copies use the kit’s NSWP-12 saves. Guests use device storage. The game stores a version, revision scope and a 16-bit completion mask, with a 512-character read limit. Published scopes include the verified author, world and root. Explicit editor playtest copies use a separate scope with only the recipe hash. Neither contains the recipe. The slot uses the first 27 hexadecimal digits of the scope SHA-256 after `fg-r-` for a full account or `fg-t-` for a guest. Changing accounts clears a pending review. Closing Explore cancels the offer and keeps any explicitly saved copy.

Saving a partial checklist combines it with the previous readable copy. Concurrent writes on different devices or an unreachable relay can still leave independent versions. Finish syncing on one device before switching. Restoring adds completions, never clears them. A player can choose to [offer the additions](effects.md#return-with-a-team) in a new room. Only a local host confirmation changes the simulation. This feature does not restore full physics, save campaign rewards or automatically publish anything to a door.

Run `npm run trial -- trials/forge-release.mjs --goals` to verify an encrypted desktop save and a fresh mobile restore with a disposable account. Run `npm run trial -- trials/forge-room.mjs --physics` to check guest recovery, a different host, withdrawal and acceptance over local WebRTC after closing every browser profile.

## Release checks

**Local verification.** Build Forge and run `npm run trial -- trials/forge-release.mjs`. In sealed Chrome, edit a station response, create a refill rule and rotate Woodland Dive’s entrance, save privately, then close the writer. A fresh profile using the same disposable signer opens the encrypted revision from My Worlds and checks the content hash. This second profile approves the two files separately and posts a test note. A guest mobile profile opens the nevent, checks the same hash, response, spawn, rule, eight HUD pieces and Mira. All relay and file requests are intercepted.

Repeat with `--without-url` to test an upload response without a URL, locate files via a signed kind 10063 server list and include the four visitor settings for a door candidate. Both paths assert the #forge tag. They create no real door. One run used 424 bytes for terrain, 2,210 bytes for Studio and 1,242 bytes for the signed post or 1,293 bytes with the door policy. Sizes depend on metadata and host addresses. Live accounts, relay retention and headset hardware need separate verification.

### Phase C placement data

The optional `studio.entities` array currently holds at most one record such as `{"id":"main-entrance","kind":"spawn","x":1250,"z":4000,"yaw":15}`. The coordinates are integer millimetres and yaw is 0–359 degrees about +Y, starting along −Z. A floor hit also stores the support height as `floor` in millimetres to distinguish stacked slabs. Otherwise the surface determines the height. Empty lists disappear during normalization. The seven other positions are generated at 1.2 m spacing in the rotated local frame. The reviewed catalog copies the entrance for synchronous startup. Verification checks it against the signed post. An old recipe with no entrance retains the original eight locations.

A new terrain light records `aboveSoil` in millimetres alongside its original coordinates. Derive its elevation from that offset at display time. A pre-existing light or one placed on a building has no such field and retains its elevation. No plant height, preview marker, validation result or editor selection is serialized. The co-op patch carries the changed records, never all the affected terrain heights.

## Reproduce the measurements

From the repository root after building core, run `node --import tsx sites/forge/note-sizes.mjs`. The benchmark signs with a fresh temporary key, checks the origin and opens every accepted event locally. It measures compact JSON bytes including the submission wrapper. No relay receives anything. Results below use Node 22.23.1 with fixed names and dates. Woodland uses the generated terrain thumbnail. Other examples use schematic thumbnails. Browser compressors, real thumbnails and other edits can differ.

| Test scene | File bytes | Gzip bytes | Base64 characters | Relay message bytes |
| --- | ---: | ---: | ---: | ---: |
| Empty | 668 | 342 | 456 | 1,102 |
| One room | 890 | 474 | 632 | 1,278 |
| Orchard cottage with 155 plant positions | 7,115 | 1,883 | 2,512 | 3,238 |
| Woodland with wind and 416 generated plants | 2,556 | 1,104 | 1,472 | 2,150 |
| 128 similar rooms in a grid | 14,116 | 976 | 1,304 | 1,982 |
| 100 one-point dabs | 7,461 | 1,640 | 2,188 | 2,898 |
| 1,000 one-point dabs | 69,632 | 12,381 | 16,508 | 17,794 |
| 50 paths of 20 samples | 21,973 | 8,592 | 11,456 | 12,534 |
| 100 paths of 20 samples | 43,362 | 16,652 | 22,204 | Over Forge cap |
| 128 rooms and 50 paths of 20 samples | 35,421 | 9,357 | 12,476 | 13,602 |

Woodland uses eight terrain edits and eight landscape strokes including five forest strokes. The local renderer generated 71 pines, 25 oaks, 229 ferns and 91 grass patches. The signed event was 2,140 bytes. Its 1,472 payload characters used 7.1% of Forge’s 20,800-character limit. The same sample without the wind settings and sound choices used 2,060 signed bytes. The signature test uses an ephemeral key and verifies the recipe after decoding. A real name, timestamp or door policy can change the size.

The synthetic dab and path samples use a radius of 500 mm and deterministic varying positions. Repeated dimensions and coordinates compress well. The cost of a continuous stroke rises with the number and unpredictability of its samples. A fixed number of edits per event would be misleading. The illustrative 4 KB facility, 122 KB region and 493 edits per note in the design discussion are hypotheses, not measurements of Forge.

## Where kit assets live

**In this build**, the world site ships the local generators and the optional Orchard and Woodland recipes. Private NSWP-12 saves and public editable posts describe the same level. Each brush records the resolved profile, appearance overrides, outline, openings and support choices. Each manual planting records its species, position and optional scale. A forest records the brush path, size and scale. Pond and river strokes record surface heights, radius and depth. Wind records peak strength, heading and gust variation. Local generators supply the water mesh, plant instances, motion and audio. Common colors appear once in the palette. The recipe hash covers these inputs. The generated vertices, texture pixels and instance buffers stay on the device. No external package is required and the current recipe hash does not pin the renderer or its code.

**For future external kits**, follow [NSWP-17 cross-world item file resolution](../../protocol/17-items.md#where-a-file-is-fetched-from). This is a proposed asset contract. A design asset does not give anyone a portable inventory item or permission to use one.

1. The maker publishes immutable files on their world’s HTTPS site, for example `https://maker.example/assets/<sha256>.glb`. The server permits cross-origin reads of public files and long-lived caching for hash names. Serve one copy per digest. Keep previous releases reachable when the site changes.
2. The maker signs a release manifest naming compatible slots, file hashes, locations, sizes, costs, license and available detail levels. Pin its publisher, version and digest once in the level’s dependency list. A thousand trees can then share one short slot reference. The recipe root includes the pins. Updating a kit is an explicit new revision.
3. On open, verify the level and the pinned manifest before fetching files. Reuse verified bytes by digest. Follow the visitor’s own-hosts preference. Otherwise try the maker’s eligible URL first, then permitted hash mirrors. Use the item reader’s address, credential, redirect and size rules, and verify each digest before decoding. Check decoded costs too. Do not fetch executable generators from a recipe.
4. A missing cosmetic asset may use a marked preview fallback. Keep the last playable revision until all required collision and interaction dependencies resolve. Respect redistribution rights when mirroring or exporting a level. The maker’s site may disappear, so test reopening with its mirror and with neither copy available.
5. Public asset requests can reveal interest in a kit. Encrypting an account save does not make a public file private. Keep unpublished assets local until a private distribution design is approved. The public game file path above only supports Forge recipe data. External kit code and uploads of third-party assets remain out of scope.

## Proposed larger worlds

1. Keep the existing inline format readable. Evaluate first-point plus signed variable-length coordinate deltas, indexed materials and repeated prefab transforms before gzip. Accept a new codec only when it wins on real designs, preserves the exact canonical recipe root and meets worker time and bounded decode budgets. Avoid lossy path simplification for collision geometry.
2. Give each published revision a small signed root listing a generator version, asset lock digest, spawn region and bounded region index. Pin the author and revision separately from the content hash. Repeated scenery should use deterministic generators with explicit exceptions for hand edits. Store creator-authored locations, semantics and lighting independently of generated triangles.
3. Use content-addressed pages for larger regions and verify every digest and size. Preserve operation order across region boundaries and reference crossing edits by stable ID. Bound dependencies, traversal depth and decompression. Upload and read back changed children first. Publish the new root last. A failed revision must leave the old one playable. Verify independent copies and offer a complete export.
4. Fetch spawn and nearby support data before scenery. On Quest, decode off the render thread, reuse geometry, bound resident memory and fall back safely at missing collision boundaries. Test seams, revision consistency, frame time, cold load and headset memory separately from byte counts.
5. Treat [relay limits](https://github.com/nostr-protocol/nips/blob/master/11.md) as separate checks on message bytes, tag count and content characters, with conservative defaults for missing information. A target near 1–2 KiB for a root is a planning target. [NIP-78](https://github.com/nostr-protocol/nips/blob/master/78.md) is private application storage. Investigate [Blossom](https://github.com/hzrd149/blossom/blob/master/buds/01.md) for larger verified blobs with redundant hosting. Review protocol, reader permissions, retrieval, availability and private encryption before adopting external storage. Use the game file path above as the first bounded case. Keep any future shared format in sync with the protocol work.

### Signs and buttons

The optional signs list holds up to 16 stable IDs with millimetre positions and widths, orientation, surface support, two printable labels of up to 96 characters each, a system font family, style, colour, action, signal number and optional reviewed level slug. Saved recipes carry no script, remote font or destination URL. The renderer builds one shared text atlas. Current signal values, the atlas and the resulting play objects are transient. Co-op edits change the recipe. Playing a button changes only local play state.

## Volumes and Director signals

Optional `studio.zones` holds up to 32 boxes including at most four water portals. An empty list normalizes away. Each record stores a unique 12-digit hexadecimal ID, kind, X/Z center, bottom Y, dimensions in integer millimeters, yaw in whole degrees and a signal from 1 to 16. Only audio regions take a cue. Only destinations take a level. A reviewed Forge slug resolves through the catalog. A world `naddr` is checked for kind, stripped of relay hints and passed to the kit for resolution and visitor confirmation. Unknown slugs cannot navigate. Audio uses a fixed local cue list and the world's playlist.

Co-edit patches and undo include the boxes. Generated meshes, playback state, agent conversations and current occupants stay off the note. The editor draws one instance batch for colored boxes. Door trim shares another batch. Motion checks use cached rotations. Portal surfaces use the kit shader. Check the existing post size budget before publishing even if every individual component passes its limits.

## Sparse district atlas

The atlas indexes 640 m districts by signed 32-bit X and Z coordinates. An empty atlas has a null root. Each occupied district points to a complete Forge release index (v1 through v5), preserving its own file limits, validation and streaming policy. The atlas has no combined recipe-size ceiling. Storage capacity, hosting, network and rendering budgets still apply.

- The caller supplies a trusted root and a content-addressed store. Each node is canonical UTF-8 JSON with version 1, a compressed path and either child hashes or one release. The client verifies the SHA-256 digest, path and node format on every fresh read. A missing or corrupt file is an error. Only a verified path can establish that a district is empty.
- Paths interleave four bits per axis after zigzag encoding the signed coordinates. Empty space costs no files. A cold lookup reads at most eight branches and one district index, each at most 33 KiB. A visit caches up to 64 verified nodes and shares pending reads. Failed reads can be retried.
- A batch can change up to 256 districts. Forge rewrites affected paths from the leaves upward, reuses untouched hashes and removes empty branches. It checks write receipts and reads every new file back before returning a new root. Interrupted writes leave the old root readable. The caller controls when to save or publish the replacement root and how to handle concurrent writers.
- The atlas indexes releases. Opening a district still requires verifying its referenced game files. The index by itself grants no publishing permission and does not simulate unloaded districts.

The local district editor uses the release codec with `https://forge-local.invalid/<hash>` placeholders. It requests bytes directly from the local content store, skips verified unchanged blobs, and reads back new ones. Reopening a district verifies the full revision in a worker. This path performs no host discovery, relay request or public upload.

A save propagates terrain strokes and undo to every district the brush actually touches, including corners and wide strokes. Each copy uses the same trajectory in local coordinates. Reopening a neighbour does not paint another copy. Missing shared strokes, a changed terrain base or an exceeded district budget abort the save before the new head is promoted. The previous head remains usable. New districts inherit the terrain seed, environment and paint palette. Placed objects, gameplay, painted marks and clipped hydraulic simulations stay in their authoring district.

### Publish and open a district atlas

1. Open a saved district and use **Share current landscape publicly**. After publishing, choose **Local districts · Experimental → Include last public post**. Repeat for the districts you want to share. The first selected district is the entrance.
2. **Verify selected public districts** checks the public releases for a common author, compatible terrain and valid references. The current publication screen accepts up to 256 districts. Review the selection, approve each public Blossom index and choose **Sign and publish public atlas**. Saving local districts alone never publishes them.
3. Use **Copy last public atlas link**. A visitor opens the link, chooses **Open linked public atlas** and walks to an open edge or uses **Travel** in Worlds. A missing neighbour keeps the previous district in place. Crossing an internal streaming page boundary needs no command.

The public link uses a separate kind-1 Nostr event with a Forge origin tag and a `forge-atlas-v1` tag containing the root hash, Blossom URL and initial X and Z. It creates no door or replacement world listing. Requests follow verified hashes in the same directory with the same file extension. Each visit has one active district. Object movement, simulation state and changes to private drafts do not cross this public boundary.
