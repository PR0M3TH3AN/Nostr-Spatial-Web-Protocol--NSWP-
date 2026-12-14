# The Docent as the kit's figure: phase 1, "others see a Docent, on any screen"

**For:** `docs/backlog/docent-as-the-player.md`, phase 1 (the owner, 2026-11-30:
"Yes, start it"). **By:** the NSWP builder. **State:** a plan; every name below
is proposed (rule 11) until the orchestrator gives it. No code in this PR.

## What phase 1 is

Other people in a room are drawn as the Docent, in their look's colours, with a
face and a chest of lit dots, walked from the poses rooms already carry. A
person's own model (NSWP-05) still wins. The visitor never sees their own body.
Nothing new is sent between people: a face's emoji is read from chat, pictures
from the pass, colours from the look.

## Where it comes from

**The art** (bitportal-art `ff11fec`, read only): `docent.glb` (49 bones, three
levels of detail under one skin, 11 clips and the hand clips, materials `body`,
`eye`, `screen`), `docent-faces.png` and `.json` (the 24 by 24 face atlas).
Copied into `packages/sdk/assets/docent/` with a `PROVENANCE.md`, as the held
hands were, and served by each world beside them (`docent/kit/`). Fetched once,
when the first other person is drawn; a visitor alone fetches nothing.

**Taken from the playground** (nswp-agents `agents/playground` `1eb288d`, read
with `git show`), rewritten as kit code and trimmed to what phase 1 draws:

Only what the agents session calls **settled** (tested and used for weeks):
walker stepping and planted feet, `twoBone` (D114, D131), the neck's range
(D47, D115), clips owning only their bones, and the hinge and hip limits
(D149).

| Playground | Kit | What is taken |
|---|---|---|
| `src/walker/walker.ts` | `docent-walk.ts` | The two-legged gait: the clock, planted feet, the swing to where the body will be, the hips' rise, sway and lean, `twoBone`, the arm swing (`arms`), the shapes `LegShape` and `ArmShape`. Pure arithmetic, no three.js, so it is tested without a page. Not taken: four legs, manners, reaching and holding out (`reachFor`, `holdOut`), carrying (`carryWith`, `bodyPoint`), sitting (`sit`, phase 2) |
| `src/walker/legs.ts` | `docent-walk.ts` | The runner that hands a pose (legs, arms, lean) to a rig, and the rig interface it hands it to. Not taken: the code-made legs it draws |
| `src/docent/limits.ts` | `docent-walk.ts` | `limitLeg`, `limitArm`, the hinge limits (one way, at most 150°), the hip's range |
| `src/docent/rig.ts` | `docent.ts` | The bones by their VRM names, the shapes measured from the bones, limbs posed by turning bones toward points, the eased neck and head, the LOD switch, a clip owning only the bones it keys, the `hand-relaxed-*` clips at rest. Not taken: `turnHand`, the palm node, the hand clips sampled at an amount, the trigger finger, `aim`, `grip` |
| `src/gaze.ts` | `docent-walk.ts` | Only the neck's range (`HEAD`: 80° either way, 45° up, 60° down; past that the body turns) |
| `src/docent/paint.ts` | `docent-paint.ts` | `paintBody`, the finishes |
| `src/docent/screens-three.ts`, `faces.ts` | `docent-screens.ts` | The LED shader, the blink lid, the rim's glow, `checkAtlas` |

**Left for phase 2, as still moving there** (D150 to D152): hands and holding
(the palm node, the hand clips' amounts, `closed`, the trigger finger), the
rounded torso that re-solves an arm pushed out of it, carry places and the
offer on a hand-over. `src/held.ts` (the grip and carry format) belongs to
items and phase 2; `src/embed/agent.ts` is an agent's glue (the kit takes its
pattern, not the file); `src/idle.ts` and the arena's aim numbers are the
agents' own.

**What the playground learned, kept from the start:**

1. **A clip owns only the bones it keys.** Playing a whole-body clip once
   stopped the rig posing the other limbs, and they fell to the T-pose.
2. **The torso is measured from the skin, as an ellipse.** Measured from the
   shoulders it was 6 cm inside the belly; as a box its corners pushed elbows
   out and dragged the hands. Phase 1 takes the hinge limits only; the torso
   comes with the arms that reach (phase 2, or the question below).
3. **The hand turns from its own rest axes** (fingers along ±X, palm −Y, as
   the palm node's), the wrist placed by the palm node's offset, not the hand
   bone. Phase 2's, recorded so it isn't relearned.
4. **Placements come from the shapes, never human numbers or constants**
   (the Docent's arms are 0.5 m, its chest 0.21 m deep): read for each figure
   each time, since phase 2 draws it to the player's size.
5. **three's types lack `KeyframeTrack.createInterpolant`:** a typed
   wrapper, in one place.
6. **A page in a hidden tab doesn't render:** the trial's pictures are taken
   with its page in front, or they are stale frames.

The agents session keeps its copies; nothing there changes.

**Written new:** wiring into `presence.ts`; the look-to-paint map; the face and
chest order; a shared atlas of people's pictures; pictures as dots; reading an
emoji-only chat line; the cap on full rigs; the Docent in the selfie and the
mirror; the tell; the fallback to today's figure.

## How it is drawn

- **One file for everyone.** Each person is a `SkeletonUtils.clone` of the
  loaded scene, sharing its geometry. Per person: three materials (body, eye,
  chest) whose programs are shared (one `customProgramCacheKey`), so a new
  person compiles nothing. One draw call at every level of detail: body, eye
  and chest are one mesh in one material that paints each part as its own
  does (`docent-far.ts`, each level's shape made once for every Docent; far off
  first, 2026-12-10, the near two 2026-12-11). The eye's and chest's own
  materials stay, holding their pictures, which that one material reads. The
  look's accessory, at the near two levels, is in the same draw (2026-12-14):
  its points after the chest's, held by the head's bone, painted as the body;
  each Docent draws its own copy of the shared shape and shows or hides the
  accessory by how far it is drawn (`accessoryInOneDraw`).
- **The look's colours** (NSWP-05): `color` is the shell, `accent` the trim,
  `light` the glow (the atlas keeps trim and glow in separate quadrants, so
  the three stay three). `finish`: `matte` is matte, `gloss` is gloss, `sheen`
  is the Docent's pearl. A world's `figureStyle.palette` still applies; a world
  with a `material` of its own keeps today's figure, and one that dresses
  everyone its own way (`dress: "own"`) still does.
- **Walked from the pose:** the head is where the pose says; the body stands
  under it, facing where the head faces unless the neck can take the turn; the
  legs step as the head moves (flat-screen walking, a teleport is a jump, not
  a walk); the arms hang and swing. Eye height from the eye screen (D144).
- **The mark stays:** over the head on its plate, as over an own model, and in
  a corner of the chest screen (below).
- **Until the file has loaded, where it can't be had, or for an engine that
  isn't JavaScript's,** a person is drawn as today's figure.

**Many at once** (`agents-at-scale`), the nearest first, re-chosen twice a
second as own models are:

| Distance | Level | Moves |
|---|---|---|
| under 4 m | LOD0 | Full rig every frame |
| 4 to 12 m | LOD1 | Full rig every frame, up to 16 people in all |
| beyond, or past the 16 | LOD2 | Legs and arms set 5 times a second; screens hold still |
| beyond 30 m | LOD2 | Glide, no steps |

The PR for slice 1 says the frame cost measured for 1, 10 and 50 people, on this
machine and as a guess for a Quest 3S.

## The face and the chest

Both are LED panels: each pixel a round lit dot, so a picture is a pixel
portrait, never a photo.

- **The face** (24 by 24), first that applies: an emoji they are showing now;
  their profile picture; a face from the artist's set chosen by their mark.
- **The chest** (36 by 24): their banner, else their mark large. A person's
  chest also has their mark small in its corner whenever it shows a banner.
- **Pictures** come from the pass and nowhere else (NSWP-10, "Pictures"),
  through `picture.ts`'s rules (https only, nothing sent, type and size
  checked), only for a viewer who sees pictures. `loadPictureDots` is the same
  fetch, cropped to fill a width and height instead of a round badge. A guest
  has no pass, so they get the face set and their mark.
- **One texture for everyone's pictures:** a 384 by 384 atlas of 24 by 24
  faces and a 360 by 240 atlas of 36 by 24 chests. A person takes a tile; the
  shader picks it by a uniform. Emoji are drawn there too, by the viewer's own
  emoji font; one the artist drew is taken from the face atlas.
- **The banner is not on the pass yet.** Proposed: a pass tag `banner`, by the
  same rules as `picture`, which BitLogin fills from kind 0 as it fills
  `picture`. Until it does, chests show the mark. NSWP-10 and BitLogin, by
  names given.
- A blocked person is not drawn at all, as today.

## An emoji from chat

A chat line that is only emoji (Extended_Pictographic with emoji presentation;
joined sequences, skin tones and flags kept whole; at most eight) shows its
first emoji on the sender's face for 5 s, then the face goes back to what it
was. Read from the chat line everyone already gets; nothing new is sent. Not shown
to a visitor who has turned chat off, and never for someone blocked.

**Proposed, not taken:** a command that holds an emoji until changed,
`/face 😀` and `/face` to clear, needs a room word, `face` (NSWP-06), said with
the look, so someone arriving later sees it.

## Whose body

- **The visitor never sees their own:** `presence.ts` draws only others today,
  and keeps doing so. Their hands stay the kit's blue hands.
- **The selfie and the mirror** (`camera.ts`, `selfLook`) draw the Docent with
  the visitor's own face and chest (their picture is their own signer's).

## The tell between an agent and a person

- **A person:** the name plate with their mark over their head, as today (the
  lit frame where their pass is proven), and their mark in the chest's corner.
  Never a designation.
- **An agent** a world draws: `createDocent` is exported for a world's own
  figures, and takes `designation` ({ emoji, title }, the agents' existing
  name) for its chest. The chest then shows only the designation, with no
  mark. A member of a room is always drawn as a person.

## Names proposed

| Name | What |
|---|---|
| `createDocent(look, options?)` → `DocentFigure` (`nswp-sdk/three`) | The Docent for a look. `DocentFigure` extends today's `Figure`, so held items, labels and the fade keep working |
| `DocentOptions` { `at`, `designation`, `proven` } | Where the world serves the files (default `docent/kit/`); an agent's designation; the proven frame |
| `DOCENT_LIMITS` { `rigs`: 16, `lod1`: 4, `lod2`: 12, `glide`: 30, `farHz`: 5 } | The cap and distances above: what a Docent wears and does (hat, accessory, closing hands, how often its limbs are set) |
| `DOCENT_MESH` { `height`: 1.75, `finest`: 600, `middle`: 160, `hysteresis`: 0.1 }, `docentMeshBySize` | Which of its three meshes is drawn, by its height on the screen in pixels (a headset's eye buffer's), never finer than its level, and changed only 10% past a threshold. Every Three.js world's Docents since 2026-12-14; an engine's keep to the level |
| `PresenceOptions.figure`: `"docent"` (default) \| `"simple"` | A world that wants today's figure |
| `loadPictureDots(address, width, height)` (`picture.ts`) | A picture cropped to fill, under the picture rules |
| `emojiOnly(text): string[] \| null` (core `chat.ts`) | The emoji in a line that is nothing else |
| `FACE_EMOJI_MS` = 5000 | How long a chat emoji shows |
| `PERSON_FACES` | The atlas faces a mark chooses among (calm ones: `idle`, `happy`, `curious`, `thoughtful` and the like), until the artist draws a set for people |
| Files: `docent.ts`, `docent-walk.ts`, `docent-paint.ts`, `docent-screens.ts`; `assets/docent/`, served at `docent/kit/` | Kit-internal |
| Pass tag `banner`, `VerifiedPass.banner`, `Member.banner` | The chest's picture (NSWP-10; BitLogin fills it) |
| Room word `face` and the command `/face` | Proposed only |
| `trials/docent.mjs` | The trial: people drawn, screens, emoji, the cap |

## What phase 2 needs from phase 1, so nothing is built twice

- **Limb lengths as data** read from the bones, so drawing to the player's size
  sets them; the walker and `limitArm` take them per figure.
- **`twoBone` and `limitArm` already in the kit**, so hands that drive the arms
  are wiring, not new code.
- **The mixer and the hand clips loaded,** so closing the hands as the
  visitor's is sampling clips already there.
- **The own-body rule in one place** (`presence.ts`, plus the selfie and the
  mirror), so a headset's own body (seen only in the mirror) changes one rule.
- Sitting (`walker.sit`) is phase 2's, taken then, with the hands and
  holding once the agents session has settled them (D150 to D152).

## One question for the orchestrator

**A headset visitor's tracked hands in phase 1.** Today others see them as two
floating hands. Drawn as a Docent with its arms hanging, those hands would be
lost. Proposed: the arms reach for tracked hands at the Docent's own size
(`twoBone` and `limitArm`, which are settled and which phase 2 needs anyway;
no sizing, no closing fingers, the hand at rest), and a hand past reach is
drawn at full reach. It would bring forward the torso as an ellipse from the
skin, which the agents session counts as still moving. The alternative is
floating hands beside a Docent until phase 2.

## Slices, each its own PR under rule 16

1. **The figure:** files served, loaded, cloned, painted from the look, the
   three levels and the cap, walked from the pose, the mark over the head, the
   fallback. Trial: 1, 10 and 50 people, pictures and the measured cost.
2. **The screens:** the LED panels, the face order, the face set, the two
   shared atlases, `loadPictureDots`, the chest's banner and mark, `banner`
   read from a pass once named.
3. **The emoji:** `emojiOnly`, shown from chat, muted and blocked kept off.
4. **The own body and the tell:** the selfie and mirror as a Docent,
   `createDocent` with a designation for a world's agents, the mark in the
   chest's corner.

Pictures go to the orchestrator with each; none is committed.

## Slice 1, as built (2026-11-30)

- **The file** is the artist's player Docent (bitportal-art 552b432, `PLAYER.md`, `TOPPINGS.md`): 57 joints with the
  limbs' eight slides, regions by quarter for `primary`, `trim` and `accent` (the look's `color`, `accent`
  and `light`), finishes as numbers. Shipped on the owner's "Yes, ship it" (`assets/docent/PROVENANCE.md`).
- **Phase 2's room:** each figure reads its limbs' lengths from its own bones on every step and never turns a
  slide; a limb's rest direction is measured from where its joints are, not from its child's translation.
  The torso is the ellipse from the skin, as the orchestrator chose with (a); its numbers move when the agents
  session's do.
- **The look's `accessory`** is the file's own node under `headTop` (`accessory-<choice>`), shown for the look
  that names it and hidden at LOD2. `headSocket` (proposed name) is the place a worn thing hangs, on `headTop`
  (`docs/backlog/hats.md`).
- **What it costs** (`trials/docent.mjs`, this laptop, Chrome, several runs): posing, the room's choice
  included, about 0.2 ms a frame for one Docent, 0.3 to 0.5 ms for ten, and 1.3 to 2.5 ms for fifty or for
  thirty all within 12 m (sixteen moving fully); it varies that much from run to run. Three draw calls each,
  and one or two more for an accessory, worn only nearer than LOD2. Fifty spread from 2 to 40 m: 167 draw
  calls and 141,000 triangles (3 at LOD0, 8 at LOD1, 39 at LOD2); thirty within 12 m: 112 calls, 138,000
  triangles. A Quest's processor is slower: as a guess, two to four times the posing time. Reading this
  frame's matrices instead of three's `getWorldPosition` halved it.
- **Mended after the merge (the orchestrator, from the pictures):** a crouch in the Grove, which was the
  playground's standing height (hips at 0.97 of the leg's reach) bending the Docent's short legs 26 degrees at
  the knee, never the head's pitch; it now stands at 0.995 (about 10 degrees). And a far figure in the bind
  pose: a Docent first seen beyond 30 m was never posed, and one past the cap waited 0.2 s first; each is now
  posed once before it rests. `trials/docent.mjs` checks both (knees, hips over feet, soles on the floor,
  arms down; nobody's arms within 20 degrees of level).
- **Not yet tried in a headset:** a tracked hand reached for, and the cost on a Quest. `DOCENT_LIMITS` is read
  afresh every frame, so a headset may lower `rigs` while it runs.

## Slice 2, as built (2026-11-30)

- **The eye and the chest are panels of lit dots** (`docent-screens.ts`, after the artist's `led-screen.js`): one
  program for every Docent. The eye: their profile picture, 24 by 24, in a ring that glows their `light`; else a
  face of the artist's set chosen by their mark. The chest: their banner's middle, 36 by 24, their mark small in the
  corner; else their mark, large.
- **A picture is a small texture of its own** (24 by 24 or 36 by 24), given to the panel whole, as the artist's
  `PLAYER.md` has it, in place of the one shared atlas of pictures this plan said: the same draw calls, a few
  hundred bytes each, and nothing to share out. The faces of the set are tiles of the artist's atlas, one picture for
  everyone (`packages/sdk/assets/docent/docent-faces.*`).
- **`PERSON_FACES`** are eight calm faces of the artist's atlas (idle, smile, happy, curious, thoughtful, wink, ok,
  star): there is no set drawn for people yet.
- **The banner** is on the pass (`banner`, by the rules of `picture`; protocol/10); BitLogin fills it, as asked.
  Until it does, chests show the mark.
- **Proposed names:** `DocentFigure.setFace`, `setChest` and `showing`; `screens` in a person's info, for tests.
- Not yet: the emoji (slice 3), the blink, a designation on an agent's chest (slice 4).

## Slice 3, as built (2026-11-30)

- **A chat line that is only emoji** shows its first on the writer's face for `FACE_EMOJI_MS` (5 s), read from the
  line every reader has. **`/face 😀`** sets one until changed (the room word `face`, said with the look; a change
  taken at most once in 2 s); `/face` alone clears it.
- **The face, first that applies:** the emoji just written; the `/face` one; their picture; the face their mark
  chooses. Only for a viewer who shows the room's words; drawn by the viewer's own emoji font into the 24 by 24 dots.
- **Proposed names:** `RoomSession.setFace(emoji)`, `Member.face`, the room event `face`; `faceEmoji` in a person's
  room info, for tests.

## Slice 4, as built (2026-11-30)

- **The selfie** draws the visitor's own Docent where the world draws Docents (`Presence.selfDocent`,
  `SelfieOptions.docent`): their picture and banner as their pass says in a room, and their `/face` emoji. The kit
  has no mirror of its own: BitPortal's "Your look" mirror (phase 3) calls the same.
- **The tell** is the chest: an agent's designation (`DocentOptions.designation`, one emoji) and no mark; a person's
  mark, and never a designation. Over a person's head, their mark and name plate, as before.
- **Proposed names:** `Presence.selfDocent()`, `SelfDocent`, `SelfieOptions.docent`, `CameraOptions.docent`; the chest
  `showing` value `"designation"`; the world's test hook `selfDocent`.

## Not in phase 1

A headset driving the body, sizes, hands closing as the visitor's, sitting, a
look's own two pictures, BitPortal's "Your look", metallic and chrome finishes
(NSWP-05's list has three). **Godot** (`engine-people.ts`) keeps today's figure:
a Docent there would need the file served to the engine and each person's 49
bone turns every frame (about 800 bytes a person), or the walker in GDScript.

---

# Phase 2: "a headset drives it"

**For:** `docs/backlog/docent-as-the-player.md`, phase 2, and its "The model's
side, delivered". **By:** the NSWP builder, 2026-11-30. **State:** a plan; every
name below is proposed until the orchestrator gives it. No code in this PR.

## What phase 2 is

A visitor in a headset is drawn to the others as a Docent of their own size.
Their head and hands move it, its legs walk under the head as in phase 1, its
hands close as theirs do, and it sits where they sit. Nothing of their own body
is drawn to them; their own hands stay the kit's blue hands. A visitor on a flat
screen, an agent, and anyone whose size isn't known yet are drawn at the
Docent's own size, as now.

## Drawn to a size (the artist's rule)

Given a standing eye height `E` and an arm reach `R` (shoulder to wrist), the
fit is worked out from the file every time. Lengths are read from its bones and
ranges from its `extras.bitportal.limbs`, so a new file changes the fit and not
the code:

1. **The legs, from the eye.** The legs' factor
   `k = 1 + (E − 1.57) / (thigh + shin)` (the file's own eye height and lengths,
   1.57 m and 0.677 m as built) goes to the thigh and the shin alike. Each
   stops at its own range (thigh 0.78 to 1.29, shin 0.78 to 1.22), and when the
   shin stops the thigh carries on alone. That reaches an eye height of 1.42 to
   1.74 m.
2. **The remainder, as the whole body.** The body is scaled by
   `s = E / (the eye the legs reached)`, held to 0.92 to 1.075 (the eight
   percent). That covers an eye height of about 1.31 to 1.87 m, players of
   about 1.40 to 2.00 m.
3. **The arms, from the reach.** At that scale, the arms' factor is
   `R / (s × the file's shoulder-to-wrist)` (0.50 m as built). It goes to the
   upper arm and the forearm alike, each within its own range (0.80 to 1.25,
   0.80 to 1.34), the forearm carrying on when the upper arm stops.
4. **Past the ranges:**
   - A taller player's head is where the Docent's head can no longer follow,
     so its head stops at its tallest and others see it a little shorter
     than its player.
   - A shorter player's Docent bends its knees to keep its head at theirs, as
     phase 1 does for anyone whose head is low.
   - A hand past the arm's reach is drawn at the arm's full reach, as in
     phase 1.
5. **How a segment is lengthened:** the next bone and its slide both get the
   rest translation times `k` (`<side>LowerArm` and `<side>UpperArmSlide` for
   the upper arm, and so on, as `moves` names them). A slide is never turned.
   The whole-body scale goes on the model's root. The head, the hands, the
   screens and the torso keep their size, so a hat or a held thing on them
   needs nothing.
6. **The walker and the arms** take the fitted lengths per figure (phase 1
   already reads them from the bones, so this is passing them in). They are
   worked out again only when the size changes.

The Docent's hips sit lower in its height than a person's, so fitted to the eye
its legs are a little shorter than its player's. The artist says so, and it is
the right trade: a headset measures the eye, not the legs.

## Reading a player's size, without asking them to pose

This is the hard part. Nothing here asks the visitor to stand straight or hold
their arms out, and nothing reads anything but the poses a headset already
gives the page.

**The eye height.**
- **Samples:** each frame in a headset, the head's height above the floor (the
  kit's `local-floor` space). A sample counts only when the head is upright
  (pitch within 25°, roll within 15°) and steady (rising or falling less than
  0.1 m a second), which is how people stand at ease.
- **The reading:** the 90th percentile of the last 60 seconds of samples that
  count, kept as a histogram in 1 cm bins, so it costs almost nothing. A
  crouch, a lean or a look at the floor doesn't shrink anyone, and a moment
  on tiptoe or a jump doesn't grow them.
- **The first minute, in a world with no reading yet:** the standard Docent,
  until the first reading comes after 5 seconds of samples. Then one eased
  change to it. After that the drawn size changes only when the reading
  differs from it by more than 3 cm, eased at 2 cm a second at most. It never
  jumps each time the estimate moves.

**The reach.**
- **Samples:** the distance from where the shoulder would be to the wrist.
  The shoulder is placed from the head, as the Docent's own shoulders are
  placed from its eye: 0.36 m down and 0.28 m to that side, turned with the
  head's heading and scaled with the fit. The wrist is placed from the grip
  pose by the palm node's offset, as phase 1's notes say.
- **The reading:** the 95th percentile over the visit. It never shrinks, since
  people reach out often and rarely all the way.
- **Before any reach is seen:** the arms start at a person's proportion,
  0.353 × the eye height (an arm is about 0.33 of a person's height, an eye
  0.936), and grow past it only when a longer reach is seen.

**A seated visitor, which is where it gets hard:**
- **In a world's seat** (`xrInput.sit`, seated mode): the kit knows. The
  reading pauses, since their head is put at the seat's eye point. The
  others see the Docent sitting, at the size last read (or its own),
  hips at the seat's height under the head, feet forward on the floor:
  the playground's `sit`.
- **Seated in their own room, in a world for standing** (a sofa): the head is
  low and stays low, and the eye height alone can't tell a seated adult from a
  short or young player who is standing. The reach can:
  - A standing person's reach is about 0.35 × their eye height. A seated
    adult's reach is long for how low their head is.
  - While the reach read is more than 0.42 × the eye read, the visitor is
    taken as seated. Their standing eye is taken as the reach ÷ 0.353,
    within the range.
  - **The Docent sits, never on nothing** (the orchestrator, 2026-11-30). It
    sits on a small seat the kit draws under it (`seatUnder`), a plain low
    pedestal in their look's glow colour, at the height their head implies.
    The seat goes when they stand. Not knees bent under the head, which reads
    as crouching or hurt. The artist may make a better seat later, and
    nothing waits for it.
  - Otherwise they are taken as standing, short, and the Docent is drawn at
    its smallest with its knees bent.
- **Seated from the first moment, before any reach is seen:** the Docent is at
  its own size with its knees bent, until a reach is read. In practice, a few
  seconds of using the controllers.
- **What others see of a seated visitor, then:**
  - In a seat: a Docent sitting in it.
  - On a sofa: a Docent sitting at their height, on the kit's small seat.
  - For the first seconds before a reach is read: a Docent at its own size,
    crouched under their head.
**Theirs to keep back** (the orchestrator, 2026-11-30). The size is a
measurement of someone's body said to a room, so it is theirs to keep back.
- **The switch:** under Your look, **"Drawn at my own size"**, against the
  standard Docent. It is on to start with in a headset, as the owner chose
  "Scale to the player".
- **One line beside it** says what is told to others: their eye height,
  their reach, and whether they are seated.
- **Off,** nothing of it is measured or said, and others see the standard
  Docent.
- **Where it is:** the switch travels as their other settings do. It is the
  kit's row in the visitor's look tab, and a client's own Your look where the
  client has one.

**Through a door: never on a link, through the client yes** (the
orchestrator, 2026-11-30). A link is anyone's to write and shouldn't carry a
body's measurements. But measuring afresh for a minute in every world would
have their body change size at each door.
- **With a client:** the reading is kept by the visitor's own client and
  said to the next world in its first word, whole, as `pinnedItems` are.
- **A world opened with no client** measures for itself and keeps the
  reading for that site.
- **Never on a link:** settings put on a link always leave it out.

## The size, said to the room

Proposed word: **`size:<eye>,<reach>,<sitting>`**, for example
`size:1.62,0.58,0`.
- **The numbers:** the standing eye height and the arm reach in metres, to
  the centimetre, and `1` while seated (a world's seat, or taken as seated).
- **Who says it:** only a visitor in a headset whose size has been read, and
  whose "Drawn at my own size" is on. A flat screen says nothing.
- **When:** a few times, 700 ms apart, whenever it changes by 2 cm or more
  (and no more than once in 5 seconds), and with the look to anyone who
  comes in later.
- **The receiver:**
  - clamps each number to what the file can draw (eye 1.31 to 1.87, reach
    0.37 to 0.70, sitting 0 or 1), and ignores anything unreadable;
  - works out the fit with its own copy of the file, so the same file draws
    everyone the same everywhere;
  - takes a change no more than once a second from a member.
- **Why measurements, not the file's factors:** the numbers are the
  person's, not this file's. A new Docent file, or a person's own model
  later, can fit to the same words.

## The hands close as the visitor's do

Proposed word: **`hands:<lt><ls><rt><rs>`**, four digits from 0 to 9: the left
trigger, the left squeeze, the right trigger, the right squeeze, in tenths. For
example `hands:0009` is the right hand's grip squeezed (written `hands:0090` until slice 3, which by this order is the right trigger).
- **From controllers:** the trigger and squeeze buttons' values.
- **From tracked hands:** the trigger is the pinch (how near the thumb's and
  the index's tips are), and the squeeze is how far the other three fingers
  are curled. So the same four numbers whatever the input.
- **When it is said:** on a change of one step or more, at most ten times a
  second, again every 2 seconds while any is not 0, and with the look to
  anyone who comes in later.
- **The receiver chooses the artist's clip for each hand** and samples it at
  the amount (each runs from open at 0 s to closed at 1 s):
  - holding a thing whose first press is a trigger, in that hand:
    `hand-trigger`, at the trigger;
  - squeeze with no trigger: `hand-point`, at the squeeze (the index out, as
    a headset's own hands do);
  - squeeze and trigger: `hand-wrap`, at the squeeze;
  - trigger alone: `hand-pinch`, at the trigger;
  - neither: `hand-relaxed`.
  - `hand-flat` is left for an open tracked hand, once the agents session's
    code says when a hand is flat.
- **A held thing** goes in the Docent's palm (the palm node, with the item's
  grip) in place of today's place at the side. It is the playground's
  holding code, taken only as far as the agents session calls it settled.
  I'll ask the orchestrator for its newest map before that slice.

## Sitting on a seat

The playground's `sit` (taken then): the hips at the seat, the thighs along it,
the shins down to the floor, the arms still reaching for the hands. It is drawn
when `size` says `1` for sitting. A world's seat sits the visitor through
`xrInput.sit`, which sets that. Taken as seated with no seat of the world's
under them, the Docent sits on `seatUnder`.

## Their own body, and what stays as it is

- **Nothing of a visitor's own Docent is drawn to them.** Their own hands are
  the kit's blue hands, as now.
- **The selfie:** a headset visitor's selfie shows their own Docent at their
  size.
- **Flat screens, agents and Godot:** a flat-screen visitor and an agent are
  drawn at the Docent's own size. Godot keeps today's figure, as phase 1 says.
- **The cap and the levels of detail** stay as phase 1 has them. A far
  Docent is drawn at its size, with the fitted lengths set once and not
  worked out each frame.

## Names proposed

| Name | What |
|---|---|
| `PlayerSize` { `eye`, `reach`, `sitting` } (core) | A visitor's size, as said and as kept |
| `buildSize(size)`, `parseSize(text)` (core) | The word `size:` |
| `buildHands(h)`, `parseHands(text)`, `HandsClosed` { `left`, `right`: { `trigger`, `squeeze` } } (core) | The word `hands:` |
| `docentFit(file, size)` → { `legs`, `upperArm`, `forearm`, `body` } (`docent.ts`) | The fit: pure, tested without a page |
| `DocentFigure.setSize(size \| null)`, `.setHands(h, holding?)`, `.size` | A figure drawn to a size, its hands closed |
| `createSizeReader()` → `SizeReader` { `sample(head, grips, dt)`, `size`, `onChange` } (`size-reader.ts`) | Reading a visitor's size in a headset |
| `RoomSession.setSize`, `Member.size`, event `size`; `RoomSession.setHands`, `Member.hands`, event `hands` | Said to the room |
| `nswp:size` | Where a site keeps the reading, for a world opened with no client |
| Settings `size` (`PlayerSize`), said only in a client's first word and never on a link; settings `ownSize` (boolean, travels) | The reading through a door, and the switch |
| Row `look-size`, "Drawn at my own size" | The switch, in the kit's look tab |
| `seatUnder` | The small seat the kit draws under a Docent taken as seated, with no seat of the world's there |
| `trials/docent-headset.mjs` | The trials, in the made-up headset |

## Answered (the orchestrator, 2026-11-30)

1. **The sofa case:** it sits, never on nothing, on the kit's small seat
   (`seatUnder`). Written above.
2. **A switch:** yes, "Drawn at my own size", on to start with in a headset.
   Off, nothing is measured or said.
3. **Through a door:** never on a link; through the visitor's own client, in
   its first word. A world with no client measures for itself.

The room words `size:` and `hands:` are right in kind. Their names are given
with this plan's PR.

## Slices, each its own PR under rule 16

1. **The fit.**
   - **What:** `docentFit`, the slides and the scale, `setSize`; set from a
     test hook, nothing read yet.
   - **Trial:** pictures of the shortest, as built and the tallest, and of
     1.40 and 2.00 m players.
   - **For the owner's Quest:** none yet. Nothing a headset does changes in
     this slice.
2. **The size read and said.**
   - **What:** `SizeReader`, the word `size`, the switch "Drawn at my own
     size", kept per site and carried in a client's first word, the arms
     reaching for the hands at the fitted size.
   - **Trial:** in the made-up headset, Ada's scripted head stands at 1.80 m
     and then 1.50 m, and her reach is 0.62 m. Ben sees her Docent's eye at
     hers and its hands where hers are. A seated Ada reads as seated.
   - **For the owner's Quest:** join the Grove's room from the Quest with a
     laptop or phone in the same room. Stand at ease for ten seconds, then
     look at your Docent on the laptop:
     - its eye level with yours;
     - your hands at its hands when you reach out;
     - it doesn't grow when you stand on tiptoe, or shrink when you crouch.
3. **The hands.**
   - **What:** the word `hands`, the clips, a held thing in the palm.
   - **Trial:** the made-up headset's trigger and squeeze, each pose seen
     from Ben.
   - **For the owner's Quest:** on the laptop, your Docent's hands make a
     fist, point and pinch as yours do. With the dart blaster held, its index
     finger pulls the trigger.
4. **Sitting.**
   - **What:** in a world's seat, and on a sofa on the kit's `seatUnder`, the
     playground's `sit`.
   - **Trial:** both, from Ben.
   - **For the owner's Quest:** sit on a sofa in the Grove; on the laptop,
     your Docent sits at your height on a small seat in your look's glow
     colour, which goes when you stand. In a world with a seat, it sits in it.

Pictures go to the orchestrator with each; none is committed.

## Phase 2, slice 1, as built (2026-11-30): the fit

- `docentFit(file, size)` and `DocentFigure.setSize(size | null)`, with `size` and `fit` to read. The ranges are
  read from the file's `extras.bitportal.limbs`, the artist's numbers where a file doesn't say them.
- **Two segments share a factor until one reaches the end of its range, and the other carries on alone.** So
  the thigh goes on to 1.294 after the shin stops at 1.22, and the forearm to 1.341 after the upper arm stops at
  1.25.
- **The hips are raised with the legs**, by what the legs gain times the walker's standing share (0.995). So the
  knees stay near straight at every size, about 9° as built.
- **The model is scaled at its root.** The walker steps in the world's metres (the legs and arms times the scale),
  and its points are divided by the scale into the model's own space.
- **As this file stands,** the legs alone reach an eye height of 1.418 to 1.738 m, a little under the artist's
  1.42 to 1.74, which were measured with the legs straight. With the body's 8 percent, that becomes 1.30 to
  1.87 m. A 2.00 m player's eye (1.872) is drawn 3 mm short.
- **Where a sized Docent's feet go:** its visitor's own eye height below their head. Bending its knees for a
  head held lower than its smallest stance comes with the size read in a headset (slice 2), where the floor
  is known.
- **Mended:** measuring the same file twice lowered its hips twice. Only tests measure it twice.

## Phase 2, slice 2, as built (2026-11-30): the size read and said

- **`createSizeReader(from?)`** (`size-reader.ts`):
  - It reads as the plan has it. The numbers are in one place (`SIZE_READING`).
  - The shoulder is placed from the head at 0.23 of the eye height down and 0.18 out, the Docent's own proportions.
  - The wrist sits 5 cm behind the grip.
  - It begins from a size kept or carried, and replaces it only once a reading differs by more than 3 cm.
- **`own-size.ts`:**
  - **The switch:** `drawnAtOwnSize` and the rows `look-size` and `look-size-told` (`sizeSwitch`), in a world's own menu and for a client's.
  - **The reading kept:** `keptSize` and `keepSize`, under `nswp:size`.
  - **Through the client:** both are reported as settings and taken from it.
  - **Turned off,** the reading is forgotten, and the room and the client are told.
- **Presence:**
  - **Reading and saying:** in a headset, with the switch on, it reads each frame and says each change.
  - **On leaving the headset,** or with the switch off, it says `size:`.
  - **Others' Docents** take a size eased (`setSize(size, { ease: true })`), from the standard Docent where they had none.
  - **The selfie** shows them at their size.
- **What a world may report to its client** gained `size`, and `ownSize` only as off (`MENU_REPORTED`). A link never carries `size` and is never read for it (`encodeSettings`, `decodeSettings`).
- **Seated:** a seated visitor is read and said as seated. Their Docent is drawn at their standing size until slice 4 sits it.

## Phase 2, slice 3, part one, as built (2026-12-01): hands from grips

- **The room's pose carries where each hand grips** (WebXR's grip space), not its target ray. That is the same 88 bytes with a new meaning, which protocol/06 now gives.
  - Older readers draw a hand a few centimetres nearer where it really is.
  - Nothing reads the pose's hands as a ray: aiming and the visitor's own held thing use the ray on their own page.
  - So no new word was needed, nor a grip offset said once, which tracked hands would break, as their grip moves against their ray.
- **A tracked hand's grip too** (`own-grips.ts`). three.js reads an input's grip space only where no hand is drawn for it, and the kit draws tracked hands' joints (`getHand`), so for a tracked hand its grip stays hidden. Its grip space is read here instead, each frame, from the frame being drawn. Without that, a visitor with bare hands sent no hands at all (the orchestrator's reading of the first version).
- **Which hand is which** comes from each input's own `handedness` (its `connected` event). Before, the first slot was taken as the left.
- **The Docent's palm goes on the grip.**
  - The hand is turned as the grip is: the fingers along its −Y, the palm toward +X on a left hand and −X on a right.
  - The wrist is the file's palm node back from there.
  - The elbow is bent toward where the grip says the forearm runs.
  - In the trial, both palms land on Ada's grips (0 cm), her hands 4.4° off her forearms: the palm sits 3 cm out of the hand. By the agents session's knuckle measure that is near their 6 to 10°, the same posture.
- **The reach is read from the grips, from where the Docent's own shoulder is:** 0.276 m out, 0.355 m down and 0.243 m back of its eye, scaled as its body is for the eye height (`sizeBody`, held to `docentFit` and the file by a test), less 6.4 cm from the grip back to the wrist. Measured from beside the head, as in slice 2, its palms fell 5 cm short.
- **Not this part:** the `hands:` word and the hand clips sampled at an amount (part two); a held thing in the palm.

## Phase 2, slice 3, part two, as built (2026-12-01): the hands close

- **The word `hands:<lt><ls><rt><rs>`** (core `hands.ts`), four digits in tenths, 9 fully closed. The plan's example `hands:0090` was the right trigger by its own order; the right grip squeezed is `hands:0009`. `hands:0000` is both open, or none tracked.
- **Read** each frame in a headset (`own-grips.ts`, `closed`):
  - from a controller, its xr-standard buttons 0 (trigger) and 1 (squeeze);
  - from a tracked hand, the trigger is the pinch (thumb and index tips 1.5 cm apart is fully closed, 6 cm open), and the squeeze is the mean curl of the middle, ring and little fingers (each tip's distance from its metacarpal against the finger's own length: 0.95 straight, 0.5 in a fist).
- **Said** on a change, ten times a second at most, again every 2 s while either is closed, and to anyone who comes in later (`HANDS_SAID`). Taken at most twenty times a second from one member.
- **A Docent's fingers** (`setHands`, `docentHandPose`) close toward the artist's clip for each hand, sampled at the amount (the said tenths over 0.9, so 9 is the clip's end), easing over a few frames:
  - holding a thing that is aimed (`aim`), the right hand, where others' held things are drawn: `hand-trigger` at the trigger;
  - squeeze and trigger: `hand-wrap` at the squeeze;
  - squeeze alone: `hand-point`;
  - trigger alone: `hand-pinch`;
  - neither: `hand-relaxed` at half.
- **Not this part:** `hand-flat` for an open tracked hand, and a held thing in the palm (it stays at the side).

## Phase 2, slice 4, as built (2026-12-01): sitting

- **Taken as seated** (the size's `sitting`), a Docent sits:
  - its body as it stands, its eye at its visitor's head;
  - its legs folded from its hips down onto the floor, the feet a thigh's length ahead (0.9 of it), the knees bent up and forward;
  - never bobbing or leaning.
- **The floor** is the one they last stood on at their size (their head less their eye height), else the viewer's own, else as low as its shins put its feet. Never above its own seat.
- **`seatUnder`:** a plain pedestal (0.17 m across at its own size, a little wider at the foot), in the look's glow colour, from that floor to 6 cm under its hips, turned with it. It goes when they stand.
- **In a world's own seat: not built.** The kit has no seat yet: `xrInput.sit` is step 2 of docs/plans/seated-mode.md. When it is, a world's seat should say the visitor seated (the size's `sitting`) and draw no `seatUnder` where the world has a seat.
- **Seated before any reach is read** (a Docent at its own size under a low head): not changed. A receiver doesn't know the floor of a visitor whose size it hasn't been told.
- **The lost opening** (the orchestrator, on part two): `hands:0000` is said once more 2 seconds on. Of the two ways offered, this one needs no timer in every receiver and costs one word.

## The kit's turn at things held, piece A, as built (2026-12-01): a held thing in the palm

The owner's pick after phase 2 ("Held item in palm"; docs/backlog/how-things-are-held.md, "The kit's turn"). Nothing
new is said to a room or signed: what a visitor holds is still its coordinate alone.

- **The grip, worked out** (`howHeld`, `held.ts`), from the item's box (its colliders, else its size about the middle
  of its base) and its `aim`:
  - **with an `aim`:** the right hand round a handle under its back, the index along the frame (the artist's
    `hand-trigger` at 0.48), the left cupped flat under it (`hand-flat` at 0.5); carried `aimed`;
  - **wider than 0.35 m:** two flat hands under it; carried `front`;
  - **anything else:** hanging from the right hand as by a handle on its top, the fist 5 cm above it (`hand-wrap` at
    0.6); carried `side`.
- **In the palm:** the thing hangs from the file's `rightPalm` (-Y out of the palm, -Z along the fingers), turned
  so the grip's palm and fingers are the node's, and moved so the grip's point is on it. It keeps its own size
  whatever the Docent is drawn to.
- **At a desk the arm carries it,** bent by the two-bone solve:
  - `side`: the arm hangs and swings as at rest, a little straighter, out from the leg by as much as the thing is
    wider than the hand; the hand turned 0.7 of the way from down the forearm to straight down, so the thing hangs
    nearly plumb and still swings a little with the walk;
  - `aimed` and `level`: the right palm before the belly, a little right of its middle and a little under the
    shoulders (`DOCENT_AIMED_AT`): the Docent's arms reach 0.5 m and its belly is 0.27 m deep, so this is where the
    left hand still reaches to cup the right (2 cm off its grip, as the artist measured 2.6 cm);
  - `front`: before the chest; `shoulder`: at the shoulder.
- **In a headset** the right hand is where the visitor's right hand grips (slice 3), so the thing is too; the left
  hand is the visitor's own. A hand round a controller is turned as a pistol is held, so:
  - **a thing aimed** is turned so its front runs along the visitor's ray, 45° from the grip's -Y toward its -Z and
    7° toward its -X on a Quest's controllers (`DOCENT_RAY_IN_GRIP`, iwer's numbers): where the visitor's own copy,
    drawn on that ray, points. Held by the grip alone, it pointed 27° below it in the trial;
  - **anything else** hangs upright from the palm, facing the way the body does, its grip's point on the palm: by
    the grip alone, the trial's mug and lantern stood out along the forearm.
- **Found on the way, live since slice 3 (0.104.0):** a controller held level before the body put the Docent's palm
  0.4 m off its grip. The elbow was bent toward where the grip says the forearm runs (WebXR's grip +Y, up and back
  for a controller held so), above the shoulder, and the arm's limits put it back by moving the hand. The elbow now
  never bends above the shoulder; the trials of slice 3 held the hands out to the sides, where it didn't show.
- **The hand closes round it** by the grip's clip, unless the visitor presses something else (a squeeze alone still
  points); the same clip pressed further closes further, never less far than the grip.
- **By level of detail:** levels 0 and 1, in the palm with the fingers closed round it and the left hand on a
  second grip; level 2, in the palm, the limbs set a few times a second, no finger pose and no second hand;
  gliding, where the hand was last posed. The thing itself is drawn at every level.
- **Unchanged:** the visitor's own held thing, on the target ray; the simple figure and a model of their own, which
  carry it at the right side as before; hats.
- **Piece B,** the item saying it (`grip`, `carry`, `muzzle`), is a plan for the orchestrator's answer:
  docs/plans/held-things.md.

# Phase 3: your look, in the game

From the NSWP builder, 2026-12-03, for the orchestrator. A plan, not code: nothing is built until it is answered. Read
against `docs/backlog/docent-as-the-player.md`, "2026-12-03: the owner's next word, phase 3 reshaped", and main at
f344c75. The owner: "we need to set up our new docent model as the user model and remove the current user model
system… the face to be nostr profile images… or emojis, and we need customize colors and glow accents. and hats as
well. And the UI in the menu should render a 3d model in the menu for you to see how you look… on mobile, desktop and
VR."

## Two facts first, which change the brief

1. **A look is not signed today.** NSWP-05 says so ("the reference editor keeps looks on the device only"). BitPortal's
   `src/shared/look.ts` keeps it in the browser, and it reaches a world only inline, through the Airlock, when the
   visitor chose to go as themselves. No avatar event (kind 37301) is published from any client of ours, and BitLogin
   has no method that signs one. "Signed through BitLogin, as today" would be new.
2. **NSWP-05 says a world never edits a look.** "A world never edits a look and never sends one back… changed in one
   place: their client." That is because a look a world could write would be a mark it could follow a visitor by. Today
   a world's "Change how you look" leaves for the client (`who=look`). An editor in **every world's own menu**, where no
   client is above it, breaks that rule unless what it saves is checked by something that isn't the world.

So the plan below:
- puts the editor (and its live Docent) in the kit, for every page that draws the kit's menu;
- has it save only through a store the page hands it: BitPortal's own (its room, and its shell over every world) keeps
  the look exactly where it is kept today;
- in a world's own page with no client, keeps "Change how you look" as it is, until question 1 below is answered.

Since BitPortal's shell draws the menu over every world opened from it, the owner's "only in game, on every screen"
holds for everyone who comes in through BitPortal.

## 1. The Docent, the only standard body

Where the old figure (`createFigure`, figure.ts, and a look's old parts) is still drawn, and how each goes:

| Where | Today | Phase 3 |
|---|---|---|
| `presence` | The Docent, unless `figure: "simple"`, a `figureStyle.material`, `dress: "own"` in the world's manifest, or the Docent's file couldn't be had | Always the Docent. `figure` is read and ignored. `figureStyle.palette` keeps working (it already does). `material` and `omit` are read and ignored, with one console line. A world that says `dress: "own"` gets the Docent in its palette (NSWP-05's "Re-dressed"). While the file is coming, or if it can't be had: a plain stand-in (a dim upright capsule at their height, their name and mark over it), never the old figure |
| `camera.ts` (the selfie) | The old figure where the Docent isn't ready | The Docent, after waiting for its file; nothing drawn if it can't be had |
| `sites/shared/world.ts` | The trial hook `figure` with its four skins | Removed |
| The template | `SceneHandle.figureStyle`, passed to presence | Kept, as the palette. Its docs say `material` and `omit` are ignored now |
| Engine worlds (`engine-presence`, `engine-people`) | Three shapes of the simple figure, which the engine draws | Kept until a Docent in Godot (slice 7). figure.ts stays only for this |
| BitPortal `src/look/` (`/look/`) | The flat editor, with the old figure | Retires once the in-game editor is live (the owner: "only in game") |
| BitPortal `walk/main.ts` | The room's mirror, `createFigure` | The Docent |
| BitPortal `walk/you.ts`, `shared/look.ts` | The room's menu: every old part, stepped through | The kit's editor (below), with BitPortal's store. The old parts' rows go. `LOOK_TITLES` keeps only colours, finish and the accessory |
| BitPortal's landing "Your look" | A button to `/look/` | Removed now (BitPortal's step, already asked) |

**NSWP-05's old parts** (`build`, `head`, `face`, `body`, `shoulders`, `pattern`): still in the lists, still
generated and read, and never refused, so every look ever kept or sent still works. The Docent ignores them, and the
spec says so. `accessory` stays meaningful: the Docent's file has the six, drawn on `headTop`, and a hat replaces
it. The generated look doesn't change, so a key's colours stay the same.

**People's own models stay** (the owner, 2026-12-03: "No people should be able to still upload and create their own
model skins for their body, unless the world they are in overrides it. The docent should just be the default"). The
Docent replaces only the old **default** figure:
- a signed-in person who wears a model of their own (NSWP-05, "A model of your own": the `model` tag on their avatar
  note, `readLookModel`) is still drawn as it, as today (`createLookModels`, `chooseLooks`);
- a world's word still overrides it (its manifest's `avatar`, `dress`), as today;
- wherever no model of their own is drawn, it is the Docent, never the old figure;
- building more of the model tier stays parked in `avatars-own-models`.

## 2. Face and chest, each chosen

Two new look fields, each one word or one emoji:

| Field | Values | Left out (and a generated look) |
|---|---|---|
| `eye` | `picture` (the profile picture, as lit dots), `mark` (the face their mark chooses), or one emoji | `picture` |
| `chest` | `banner`, `picture`, `mark`, or one emoji | `banner` |

- **Written** as the other parts are: `["simple", "eye", "😀"]` on an avatar event, and `"eye": "😀"` inline. An emoji
  is one grapheme that the chat's `emojiOnly` takes, at most 16 bytes. Anything else is read as left out, so an old
  reader and a bad value both fall back to today's face.
- **A guest, or anyone whose picture isn't shown** (this world's `pictures: false`, the viewer's switch, no picture),
  falls from `picture`/`banner` to `mark`. An emoji isn't a picture, so it shows wherever the chat shows.
- **What the eye shows, first that applies** (one core function, `docentScreens`, the same everywhere):
  1. an emoji they wrote alone in the room just now (`FACE_EMOJI_MS`);
  2. the emoji they set with `/face` (the room word `face`), until they clear it;
  3. the look's `eye`;
  4. the face their mark chooses.
  
  The chest has no chat word: the look's `chest`, then the mark.

## 3. Colours

Shell, trim, glow and finish are the look's existing `color`, `accent`, `light` and `finish` (docent-paint.ts already
paints the Docent from them). The editor's rows:
- each colour as a strip of swatches (the menu's `swatch` rows), a dozen to a list, plus "More", which opens the
  colour picker on a desk and a phone, or steps through 36 hues and four lightnesses in a headset;
- the finish as `matte`, `gloss`, `sheen`;
- the accessory as its six.

## 4. Hats

The kit draws a worn hat on `headTop` already (NSWP-17, "Worn things"; `mayWear`; the Bag's Wear and Take off). In
"Your look" there is a **Hat** row: the hats in their bag, one press to wear, one to take off, and nothing new in the
look (a hat is worn, not part of the look). Before any hat can be worn:
- **the artist:** each of the twelve hats as an item's file (bitportal-art 552b432 has them built) within the worn
  budget, with its tint slots;
- **the builder:** their notes in `sites/items/items.json` through `make-items.mjs`, and the six starter items' path for
  offering them;
- **the owner:** signing (through `sign-as`) and publishing them. That is his word, as for every item.

## 5. "Your look" in the menu, with your own body live

**Its first row is "Body"**, for which body others see: "The Docent" now. "Your own model" goes in the same row when the
model tier's editor is built. That stays parked in `avatars-own-models`, and the row is there so nothing moves when it
comes. Until then, someone who wears a model of their own (from their own avatar note) sees "Your own model" named in
that row, with the Docent's rows below it saying they show wherever their model isn't drawn.

**The preview shows whichever body others will see here:**
- their own model, where they wear one and this world draws it (`chooseLooks`);
- otherwise the Docent in their look.

The colour rows change the Docent, and so the preview, only where the Docent is what's drawn. Over their own model they
say so.

- **At a desk and on a phone:** the section's card draws a small turning figure of them (`createLookPreview`): the
  Docent, or their own model where this world draws it, the same way the
  Bag's card draws a thing (`card.draw`), in the one small view the item pictures use: about 240×320 at desk, and the
  card's width on a phone. A drag turns it. It faces you when a row is pressed.
- **In a headset:** a full-size figure of them (the Docent, or their own model where it is drawn) stands half a metre
  to the side of the console, facing the visitor, only while the section is open. It is the visitor's own, in their look and their hat, so they see their body only here, never in
  the world.
- **Changes show at once,** on the preview, and on the visitor as others see them once saved. **Saving is one press,**
  "Keep this look". "Back" puts it as it was.
- **Where it is kept:** the store the page hands the editor (`save(look)`). BitPortal's is its device store, as today,
  so a world receives it inline through the Airlock or the shell. A guest's is the same. Nothing is published.
- **The cost:** one more Docent, drawn only while the section is open (desk and phone: its own small view, about
  256×320, drawn while the card shows; headset: one Docent at level 0). None while it is closed; the view's renderer is
  the one the item pictures share. A trial reads draw calls with it open and closed.

## 6. Whose menu

The kit's: `addLookEditor(controls, { look, save, … })` makes the section, its rows, its card and the headset Docent.
- BitPortal's room and its shell use it, with BitPortal's store. The shell draws it over every world as it draws the
  rest of the menu.
- A world's own page, with no client, and the template: "Change how you look" stays as it is (it leaves for the client)
  until question 1 is answered.
- Engines get it through the engine script's menu when slice 7 brings them the Docent.

## Names proposed

- **NSWP-05:** the look's `eye` and `chest`, with their values as above.
- **Core:**
  - `LOOK_EYES` = `["picture", "mark"]`, `LOOK_CHESTS` = `["banner", "picture", "mark"]`;
  - `cleanEye` and `cleanChest` (an emoji, or one of those words, or "" for left out);
  - `docentScreens(look, member, now)`: what the eye and the chest show, by the order above.
- **Kit:**
  - `addLookEditor`, its section `your-look` labelled "Your look";
  - `createLookPreview`;
  - `LookEditorOptions` (`look()`, `save(look)`, `hats()`, and `model()`: the model of their own this world would
    draw, or null);
  - the row `your-look-body` ("Body": "The Docent", and later "Your own model");
  - the press words "Keep this look" and "Back".
- **Removed or ignored:** presence's `figure` option; `FigureStyle.material` and `.omit`; the trial hook `figure`.
  `createFigure` stays exported for engines until slice 7, marked as on its way out.

## Questions for the owner, through the orchestrator

1. **A world's own menu, with no client above it.** Should "Your look" be there too? It would need a look kept somewhere
   that isn't the world's:
   - (a) **Recommended for now:** no. It stays "Change how you look", leading to BitPortal, which keeps NSWP-05's rule.
     Nearly everyone comes in through BitPortal, where the shell draws the editor over the world.
   - (b) **Later:** a signed look note (kind 37301), signed in BitLogin's own window at the visitor's press, which shows
     the colours and choices in words. Then any world's menu can offer the editor, and a signed-in person's look
     follows them without BitPortal. That needs BitLogin's half (a `look` signing method) and NSWP-05's text.
2. **`dress: "own"` worlds** (a world that dresses everyone its own way) get the Docent in their palette: agreed?
3. **Engines keep the simple figure** until a Docent in Godot: agreed?

## Slices, each its own PR under rule 16

1. **NSWP-05 and core:** `eye`, `chest`, `docentScreens`, with vectors from the generator. The spec text on the old
   parts (read, ignored by the Docent, never refused).
2. **The kit draws them:** presence paints the eye and the chest by `docentScreens`. A trial with two visitors' looks at
   a desk.
3. **The Docent only:** presence's `figure` and `material` are ignored, the stand-in replaces the fallback, the selfie
   draws the Docent, and our page's trial hook goes. Draw calls at the stand-in. Desk, phone and the made-up headset.
4. **The editor, at a desk and on a phone:** `addLookEditor` and `createLookPreview`, with a stand-in store. Trials:
   desk and phone, changes shown at once, the preview's cost with the card open and closed.
5. **In a headset:** the Docent beside the console. A made-up headset trial, with pictures for the owner's Quest
   checks.
6. **Hats in "Your look":** the Hat row (the artist's files and the owner's publishing first).
7. **Engines:** the Docent in Godot (a plan of its own: [godot-docent.md](godot-docent.md)).
8. **The template and BitPortal:** the template's docs; BitPortal's room and shell on `addLookEditor`, `/look/`
   retired, and the mirror as the Docent. BitPortal's session does its half, on the orchestrator's brief.

Every slice keeps the docs current: NSWP-05, `docs/controls-kit.md`, the template's AGENTS.md (its `figureStyle`), and
the kit plugin's skills that name a look or `figureStyle`.

## Phase 3, slice 4, as built (2026-12-03): "Your look" at a desk and on a phone

- `addLookEditor(controls, LookEditorOptions)`, the section `your-look` ("Your look"). The rows are:
  - "Body" (`your-look-body`);
  - Shell, Trim, Glow, Finish, On top, Eye and Chest, each opening its choices with "Done";
  - "Keep this look" and "Back", shown only while something is changed.
  
  The options are `look`, `save`, `model` and `pictures`. `hats` comes with slice 6. `pictures` is new, for the
  preview's eye and chest.
- `createLookPreview()`: one Docent in its own 240×320 view, turning, drawn only while the menu is up (the controls'
  `menuOpen`/`menuClose`) and the card asks, and let go 4 s after it was last drawn.
- Found on the way: the menu's card loop (`hud.ts`) drew on behind a menu just put away at a desk. The sheet stayed
  on the page, unhidden, for a moment. It now stops when the menu isn't open, so the Bag's turning pictures stop too.
- Our page offers it only to a trial (`__nswpTrial.lookEditor`), with a store in memory: a world's own page keeps
  "Change how you look". BitPortal's room and shell take it in slice 8.
- `trials/look-editor.mjs`, at a desk and on a phone: 14 of 14 three runs running.

## Phase 3, slice 5, as built (2026-12-03): "Your look" in a headset

- `addLookEditor` returns `beside` (`LookBeside`): their whole body, standing beside the headset's menu while "Your
  look" is the section open there. The page adds `beside.group` to the scene and steps it each frame:
  `beside.update(dt, xrConsole, camera, floor)`.
- Where: half a metre past the menu's left edge (`LOOK_BESIDE_GAP`, from the middle of a 1.0 m menu), on the side away
  from the chat panel, on the floor, facing the visitor. At least 1.2 m from their eyes, so a menu on the wrist puts
  it no nearer.
- Which body: the Docent in the look being changed, drawn to their size where a headset read it
  (`LookEditorOptions.size`, new: `presence.sizeRead`), with the eye and the chest as others see them. It is their own
  model where this world draws one. A colour chosen shows on it at once.
- In a headset the card draws no small view as well.
- `XrConsole.section` is new: the section the console has open, or "" while it is put away.
- Gone when another tab is up or the menu is put away, and let go four seconds after.
- Hats wait for slice 6.
- `trials/look-editor.mjs` now runs in a made-up Quest 3 as well. The tab is pointed at and pressed with the trigger:
  - the Docent stands about 1 m from the menu's middle, on its left, on the floor, facing the visitor;
  - no small view is drawn;
  - Teal shows on it at once, kept by nobody;
  - another tab or Close takes it away.
  
  24 of 24 at a desk, on a phone and in the headset. Pictures: `headset-your-look.png`, `headset-your-look-turned.png`
  and `headset-teal-not-kept.png`.
- **For the owner's Quest, once a page he uses offers it** (BitPortal's room and shell, slice 8). Open the menu, then
  "Your look", and look to your left: your own Docent, your size, facing you, the menu on your right. Choose a shell:
  it changes at once. Put the menu away: it's gone. Not checkable live before slice 8: our own page offers the editor
  only to a trial.

## Phase 3, slice 6, as built (2026-12-03): hats in "Your look"

- `LookEditorOptions.hats()` returns `LookHats` (`list`, `wearing`, `wear(item)`, and `model()`, a copy of the worn
  hat), or null where hats aren't worn.
- The row "Hat: <name>" ("Hat: None" with none on) comes after "On top". Its choices:
  - the hats in their bag (`your-look-hat-<i>`), one press to wear, one to take off;
  - "No hat";
  - "Done";
  - with none that can be worn here, "No hat in your bag can be worn here."
- A hat is worn, not part of the look: it goes on at the press, with nothing to keep.
- It shows on the desk preview and on the body beside the headset's menu (`putHatOn`: a copy of its own on each
  Docent, asked for again where its file isn't drawn yet). `preview.info()` and `beside.info()` say which hat.
- The Bag gives a page what the row needs:
  - `Bagging.hats()`: the hats in the bag that can be worn here, asking for any thing not yet described;
  - `Bagging.wear(item)`: on, as Wear does, in its colours and switching items on where they were off; "" takes it off.
- `trials/look-editor.mjs` uses a stand-in bag of one hat: the party hat, signed with a throwaway key and kept by the
  script's own relay, its file the Grove's /items/. Nothing is signed or published. At a desk and in the made-up
  headset: listed, on at one press, on the preview or the body at once, off at another, nothing to keep. 29 of 29.
  Pictures: `desk-hat-on.png` and `headset-hat-on.png`.
- **How our twelve reach a bag** (the orchestrator, 2026-12-03, as the owner wants the Bag tab to show only the dart
  blaster): the Hat row offers them beside those in the bag. `LookHats.offered` (the Bag's `hatsOffered(ours)`: the
  given ones that can be worn here and aren't in the bag). One press wears one and puts it in the bag through the Bag's
  own adding (`Bagging.wear` adds only). Where the bag can't be changed from here, the line says so plainly ("It
  isn't kept: no bag is kept on this visit.", "Your bag isn't changed from here: it is kept by your own client."), and
  the hat is still worn for the visit. No Bag-tab offer. BitPortal hands the row the twelve's coordinates once they
  are published (slice 8).

