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
  person compiles nothing. Three draw calls each, at one level of detail.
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
| `DOCENT_LIMITS` { `rigs`: 16, `lod1`: 4, `lod2`: 12, `glide`: 30, `farHz`: 5 } | The cap and distances above |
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
