# The Docent in Godot

- **Asked:** the Docent's phase 3, slice 7 (docs/plans/docent-figure.md): "Engines: the Docent in Godot (a plan of
  its own)". The owner agreed that engines keep the simple figure until then (that plan's question 3).
- **Who:** the NSWP builder (the kit's half and the Godot add-on), by names the orchestrator gives.
- **State:** a plan, 2026-12-03. Nothing is built.

## Where it stands

- In every Three.js world, other people are the Docent: the artist's robot (`docent/kit/docent.glb`, 1.08 MB, one
  skin of **57 joints**, three materials `body`, `eye` and `screen`, and 25 clips). It's painted in their look, with
  their eye and chest screens, walking, at their size, sitting, hands closing, with what they hold and their hat.
- In a Godot world, other people are still the **simple figure**: three shapes (head, body, a hand) that the kit
  hands over once as corners (`NSWP.figure(name)`). Godot moves them each frame from a head, a body and two hand
  places (`engine-people.ts`, `nswp_people.gd`).
- The engine script already runs the kit's own people code unchanged on a scene with nothing in it to draw
  (`engine-world.ts`, `engine-presence.ts`), with three.js inside it (`engines/nswp-engine.js`, about 3 MB). Whatever
  presence decides about a person (where, how big, which way, what they hold) is already worked out on the page.
- Godot 4.7 is the add-on's engine, with the **GL Compatibility** renderer, the web export (`npm run build:godot`,
  Godot and its web templates on this machine) and trials on its flat page. A Godot world can't be entered in the
  made-up headset (`trials/godot-leave-vr.mjs`: it needs WebXR Layers), so headset checks are the owner's.

## The choice: who poses the Docent

1. **The kit poses it, Godot draws it. Recommended.** The Docent stays one copy:
   - the kit's walker, sizes, sitting, hands and held grips run where they already run, on the page;
   - Godot loads the same file once, and each frame sets each person's bones to what the kit worked out.

   That's the path rooms took in Godot (godot-next.md: "Nothing about a room was written twice"). It costs a few
   bytes per bone per frame across the page's bridge, and it's measured below.
2. **The walker written again in GDScript.** Godot would play the artist's clips and solve legs and arms itself. That
   makes two copies of about 1,300 lines that would drift: every change to how the Docent stands, walks or holds
   would be made twice. **Not recommended.**
3. **The kit draws each person as a picture, and Godot shows it on a card.** Cheap, but flat: it is wrong in a
   headset and from the side. **Not recommended.**

## What the kit hands Godot (recommended way)

- **The file, once:** `NSWP.docent()` says where the world serves the Docent's files, as a Three.js world does: from
  its own site (`docent/kit/`), fetched by the kit, never a third party. It hands back:
  - the GLB's bytes (base64, once, about 1.4 MB as text);
  - the faces' atlas (`docent-faces.png` and `.json`);
  - the order of the 57 bones the poses come in.

  Godot reads the GLB with `GLTFDocument.append_from_buffer`.
- **Each person, in the frame's `people`, as today** (`head`, `body`, `hands`, boards, held), plus:
  - `figure: "docent"`, or the stand-in's shapes while the file is coming, or where it can't be had (`createStandIn`,
    as Three.js worlds do);
  - `root`: where their Docent stands and which way it faces;
  - `pose`: each bone's turn, in the order `NSWP.docent()` gave, as base64 of 32-bit floats. That's 57 × 4 floats plus
    the hips' place, 924 bytes, about 1.2 KB as text. Godot decodes it with
    `Marshalls.base64_to_raw(...).to_float32_array()`, with no JSON numbers to parse;
  - `paint`: `shell`, `trim`, `glow` (`#rrggbb`) and `finish` (`matte`, `gloss` or `sheen`), as `docentPaint` gives;
  - `screens`: the eye's and the chest's pictures, as board keys (already dots, as `docentScreens` decides), or the
    face atlas tile for a mark's face;
  - `level`: 0, 1 or 2 (`DOCENT_LIMITS`). A level-2 Docent's pose is handed at `farHz` (5 a second), as Three.js
    worlds step them;
  - `hat`: what they wear on their head and where `headSocket` is, drawn by the add-on's item model as held things
    already are.
- **At most** `DOCENT_LIMITS.rigs` (16) people posed in full. That's about 20 KB a frame at most, against today's
  frame, which is JSON already.
- **Only for an add-on that can draw it:** the add-on asks with `NSWP.people('{"docent":true}')`. An older add-on,
  in a world a builder made before this, asks with nothing and keeps the simple figure. Nobody's world breaks when
  the kit is taken.

## What the Godot add-on does

- **`NswpDocent`** (new, `addons/nswp/nswp_docent.gd`): the file loaded once into a scene to copy.
  - For each person, a copy: its `Skeleton3D` posed with `set_bone_pose_rotation` from `pose`, the hips with
    `set_bone_pose_position`, and the root placed.
  - The meshes are shared, and each person has their own material.
  - Far people use Godot's visibility ranges at the kit's `lod1` and `lod2` distances.
- **The paint**, the kit's `docent-paint.ts` written as a Godot shader. The model's one `body` material sorts each
  part by the quarter of its picture:
  - shell where u < .5 and v < .5;
  - trim where u > .5 and v < .5;
  - glow where v > .5.

  A finish is roughness and a sheen. The Compatibility renderer has no clearcoat, so "gloss" is a low roughness and a
  stronger specular. The plan says so, and the pictures show it.
- **The screens**, the kit's LED panel (`ledPanel` in `docent-screens.ts`) written as a shader: a dots texture drawn
  as lit cells. It takes the eye's and the chest's pictures from the board keys, and the mark's face from the atlas.
- **`NswpPeople`** draws a person as a Docent when the frame says `figure: "docent"`, and as the shapes otherwise,
  as now. Boards, voices and held things are unchanged.

## Not in this slice

- **The visitor's own body in Godot:** the selfie, the mirror, and "Your look" beside the headset console. Those
  come with the engine menu's "Your look", after slice 8, when BitPortal's shell draws the editor over every world.
- **A Godot visitor's own headset size read and said:** already the kit's, through `NSWP.hands`. Nothing new.
- **Unity and others:** no add-on yet (other-engines.md, "Others").

## How it is measured

- **A trial on Godot's flat page** (`trials/godot-docent.mjs`), like `trials/godot-pixels.mjs`. Two visitors are
  in one room: a Godot example page and a Three.js Grove page with stand-in relays. It checks:
  - the Godot page draws the other as the Docent, in their look's three colours, read from its own pixels;
  - their eye's screen shows their emoji, and their hat stands on their head;
  - walking and sitting change the pose;
  - the frame's bytes per person stay under 1.5 KB;
  - an older add-on (asking without `docent`) still gets the simple figure.

  Pictures of each side go to SHOTS.
- **Godot's own frame time** on the flat page, with 1, 8 and 16 people posed, against the simple figure.
- **The owner's Quest 3S:** two Docents in a Godot world, walking and sitting, and how smooth it feels. It goes into
  `docs/owner-quest-checks.md` when it's live.

## Slices, each its own PR under rule 16

1. **The kit's half:**
   - `NSWP.docent()`, and `people({ docent: true })`;
   - engine presence drawing the Docent in its hidden scene, and handing over `root`, `pose`, `paint`, `screens`,
     `level` and `hat`;
   - unit tests of the packing (the bone order, a pose decoded back);
   - Godot unchanged: it doesn't ask yet, so it gets the shapes.
2. **The Godot add-on:** `NswpDocent`, the paint and screen shaders, `NswpPeople` asking for the Docent;
   `npm run build:godot`, `trials/godot-docent.mjs`, and pictures.
3. **Far people and cost:** visibility ranges, the 5 Hz poses, and the frame-time numbers at 1, 8 and 16 people.
4. **Docs:** other-engines.md ("Godot"), the add-on's README, godot-next.md, and the Godot pages of the kit plugin's
   skills.

## Names proposed

- **Kit:**
  - `NSWP.docent()` (the file, the faces, the bone order);
  - `people({ docent: true })`;
  - a person's `root`, `pose`, `paint`, `screens`, `level` and `hat` in the frame;
  - `DOCENT_POSE_FLOATS` (232: 57 turns of 4 and the hips' place of 3, with one spare to keep the length a multiple
    of 4).
- **Godot add-on:** `NswpDocent`, `nswp_docent.gd`, `docent_paint.gdshader`, `docent_screen.gdshader`.

## Questions for the owner, through the orchestrator

1. **Where a Godot world gets the Docent's files.**
   - (a) **Recommended:** served by the world itself, in its export (`docent/kit/`, about 1.2 MB), as a Three.js
     world serves them. Nothing is fetched from anywhere else.
   - (b) From one kit host (the Grove's `/docent/kit/`), as items' files are: a smaller export, but every Godot
     visitor's address goes to that host.
2. **Finishes in Godot's Compatibility renderer:** "gloss" without clearcoat, a low roughness and a stronger specular
   instead. Is that close enough, judged on the trial's pictures? Or would you rather move Godot worlds to the Mobile
   renderer, which has clearcoat but costs more on a Quest?

## Slice 1, as built (2026-12-03): the kit's half

- `NSWP.people('{"docent":true}')` dresses everyone as the Docent from then on: engine presence's `figure` is asked
  each time someone is dressed (`askDocent`). It also fetches the file. An add-on that doesn't ask is unchanged.
- `NSWP.docent()` hands back the file, the faces, `bones`, `fitted`, `poseFloats`, `screens`, `seat` and `limits`,
  fetched once from `/docent/kit/`. It answers `{ ok: false, waiting: true }` until all of it has come.
- In each frame, a Docent person has `figure: "docent"`, `root` (with `s` and any `seat`), `pose` (only where it
  changed, about 1.5 KB at most as text), `paint`, `screens`, `level` (`docentPlan` from the engine's own view) and
  `hat`.
- Found on the way: engine presence's stand-in items had no `worn`, so a hat said in a room by someone in an engine
  world would have thrown on the page. It now hands back an empty place for the engine to draw on, as `held` does.
- `PersonDrawn` gains `wearing`, `wornTints` and `worn`.
- Godot's add-on doesn't ask yet: slice 2.

## Slice 2, as built (2026-12-03): the Godot add-on

- `NswpDocent` (`addons/nswp/nswp_docent.gd`) reads the file once (`GLTFDocument.append_from_buffer`). It makes a
  copy for each person, with its own body material, and applies each frame:
  - the root's place, turn and scale;
  - the pose: `set_bone_pose_rotation` for the 57 bones by name, the hips' place and the fitted bones' places;
  - the paint, the accessory (`paint.accessory`, added to the kit's frame here), the level (LOD0 to LOD2), the
    screens and the seat.
- **Shaders:**
  - `docent/docent_paint.gdshader`: the kit's paint by the picture's quarters. The finishes, in Godot's
    Compatibility renderer: matte (roughness 0.78), gloss (roughness 0.16, specular 0.9, in place of clearcoat) and
    sheen (roughness 0.5, a pale edge);
  - `docent/docent_screen.gdshader`: the LED panels.
  
  A person coming close is drawn as a fine screen of dots, never a see-through pass.
- `NswpPeople` asks for the Docent (`docent`, on to start with), draws each person who is one, and their hat, as a
  held thing is drawn. Its report says what each Docent is (for trials).
- The add-on carries the Docent's files in `web/docent/kit/`. `npm run build:engine` copies them there and
  `engine:check` checks them, so a world's export serves them from its own site.
- **Found on the way, in the kit's half:**
  - the root it handed was the Docent's holder group, not its body (`DocentFigure.model` holds the file's `docent`
    node);
  - the stand-in's shape was a capsule with shared corners and no tones, which Godot would have read wrongly. It is
    now handed laid out, in its look's colour.
- The example has a hook for trials only, `window.nswpStandAt`, to stand the visitor and turn them.
- `trials/godot-docent.mjs`: 16 of 16. In it:
  - a Godot room (Ben sees Ada) and a Three.js room (Dee sees Cy), in the same look, for each finish;
  - the Docent is drawn, posed (57 bones), in the look, finish and antenna, with the smile on its eye and the mark on
    its chest, facing Ben;
  - walking moves the pose, which is 1,496 characters at most. Near, it comes every frame (a Docent breathes as it
    stands); far (14 m, level 2), 14 poses came in 152 frames;
  - the files come from each world's own `/docent/kit/` only, with no script or page errors.
  
  Pictures, Three.js beside Godot: `side-by-side-matte.png`, `-gloss.png` and `-sheen.png`.

## Slices 3 and 4, as built (2026-12-03): far people, the cost, and the docs

- **Far people** need nothing more in Godot. The kit already poses a far Docent five times a second and hands no
  pose between (slice 2's trial: 14 poses in 152 frames at 14 m), and the add-on draws the level the kit says (LOD0
  to LOD2).
- **The cost in Godot,** measured by `trials/godot-docent.mjs` with a test crowd (`NswpPeople.crowd(n)`: copies of a
  Docent, each handed its whole pose every frame, through the same reading of a frame and the same drawing, from
  2 m to 12 m round the visitor), on this laptop with its GPU:

  | Docents in view | Frame (median / 95th) | Godot's own work for the copies, a frame |
  |---|---|---|
  | 1 | 16.7 / 33.3 ms | none |
  | 8 | 16.7 / 33.4 ms | 1.16 ms mean, 1.40 ms 95th |
  | 16 | 16.7 / 33.4 ms | 2.39 ms mean, 3.00 ms 95th |

  So about 0.16 ms a Docent a frame for reading its pose and setting its 57 bones, which grows straight with the
  count, and no change to the frame rate here. A Quest's processor is slower: say three to four times, about 8 to
  10 ms for 16 near Docents, which is why the kit's cap (`rigs`, 16 posed fully) and the 5 Hz far poses matter.
  How it feels is check 31 in `docs/owner-quest-checks.md`. The kit's own posing on the page is the same as in a
  Three.js world (`trials/docent.mjs` measures it).
- **Docs:**
  - `docs/other-engines.md` ("Other people", "Godot");
  - the add-on's README;
  - `docs/plans/godot-next.md`;
  - the kit plugin's skills `add-the-kit-to-an-existing-site` (Godot's add-on parts, and copying `web/` beside the
    export) and `keep-up-with-the-kit` (copying `web/` again);
  - the owner's Quest check 31.

