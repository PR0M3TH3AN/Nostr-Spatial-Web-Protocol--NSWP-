# The Docent as the player's body

- **Asked:** 2026-11-30, by the owner, to the orchestrator: "id like to
  use the docent model as the new player model. The face pixels could be
  the users nostr profile image. And the chest could be their nostr
  banner. Unless the override it with something else. Like an image URL
  (if they dont want to use their nostr profile or banner) or we could
  allow them to use a chat command to display any emojis they pick in
  chat in their face. Id also like to allow users to customize their
  colors, shader, glow accent colors etc. And the body should not be
  visible to the user only the other users in the room. The hands should
  stay as the blue ghost for the user. The other players will see docent
  hands. does this make sense?" Earlier the same day, of the hand's
  size: "a human driving the Docent body in VR".
- **Who:** a plan first (this entry). Then the 3D artist (a player's
  Docent), the kit (the figure, the looks, rooms), NSWP-05 and NSWP-06 by
  names given, BitPortal ("Your look"). Not briefed to build.
- **State (2026-12-08):** live: phase 1 (NSWP 697 to 714, kit 0.101.0 and 0.102.0), phase 2 (NSWP 722 to 751, kit
  0.103.0 and 0.104.0; mended in 0.107.0), and phase 3's look changed only in the game, with hats (BitPortal 322 and
  328, 2026-12-03). Sitting on a world's own seat is the kit's since 0.136.0 (NSWP 1237). The phases' own headset
  checks (the owner's Quest checks 16 to 22) are still open.
  Earlier state: **started, 2026-11-30.** The owner, asked "Start building
  the Docent as the player's body now?": "Yes, start it". Briefed the same
  day: the NSWP builder on phase 1 (a plan at `docs/plans/docent-figure.md`
  first, then slices); the 3D artist on the range the legs and arms can
  change, the screens taking a picture and the paint taking a look. The
  agents session was told the kit takes the body's code, read only.
  Phase 1, slice 1 built (2026-11-30): other people are drawn as the
  Docent in their look's colours, walked from where their heads are, an
  arm reaching a tracked hand at the Docent's own size; three levels of
  detail and at most 16 moving fully (`docent.ts`, `trials/docent.mjs`).
  The screens, the emoji, the own body and the tell are slices 2 to 4.
  Phase 1 built (PRs 697 to 714). Phase 2, "a headset drives it", planned
  in `docs/plans/docent-figure.md` (2026-11-30): drawn to the player's
  size, read without posing, said as `size`; hands closing, said as
  `hands`; sitting.
  **Phase 2 built, 2026-12-01**, its four slices merged: size fit and size
  read and said (PRs 722, 725; live since kit 0.103.0); hands where the
  visitor grips, bare hands too (PR 742); hands closing, the word `hands`
  (PR 747); a seated visitor's Docent sits on `seatUnder` (PR 751). The
  last three are on main, not released. None of phase 2 has been tried on
  a real headset: the owner's Quest checks 16 to 19.
  **A live fault found 2026-12-01 and mended in kit 0.107.0:** in Chromium
  (Chrome, Brave, the Quest's browser) no Docent body was drawn on the live
  sites, only what it held. three's model loader reads a model's own
  pictures by `fetch(blob:)`, the pages' `connect-src` had no `blob:`, the
  five pictures were refused and the paint's shader failed. Every trial
  passed because local serving and the trials sent no content rules; the
  live trials have one visitor. Mended by `blob:` in `connect-src` (the
  owner's word at the release, the rule change said to him), a plain
  picture where one is refused (`docentPlainPicture`), a trial under the
  rules as built, and the trials of both repositories made to meet each
  build's own rules. Most likely so since the Docent first went live
  (0.102.0); the owner's Quest check 22 is the proof on the live sites. Not built: sitting in
  a world's own seat (waits for `xrInput.sit`), a flat open hand for a
  tracked hand, a held thing in the Docent's palm.

## What is already there to build on

- **The body and how it moves:** the playground drives the Docent today:
  walking legs, sitting, arms bent to grips, gaze, hands that close
  (D114 to D152). That code is the agents session's, not the kit's.
- **Colours, finish and glow:** a look already has `color`, `accent`,
  `light` and `finish` (NSWP-05), which are the Docent's paint, trim, glow
  and finish. "Your look" already lets a visitor choose them.
- **Other people's pictures:** the kit already fetches a person's profile
  picture under rules (no cookies, no referrer, type and size checked,
  128 px), and each visitor can turn other people's pictures off.
- **The face and chest are screens:** the Docent's eye is a 24 by 24
  pixel screen and its chest shows an emoji (`a-robot`).
- **A person's own model** (a VRM or GLB of their own, NSWP-05) stays for
  whoever set one.

## Shape

1. **The Docent is the standard figure** every world draws for a visitor
   who has set no model of their own, in their look's colours, finish and
   glow. The mark that follows a person everywhere stays on it.
2. **The face** shows, in this order: an emoji they are showing just now;
   else a picture they chose for it; else their profile picture; else a
   face from the artist's pixel set by their mark. All of it as lit dots
   on the eye's screen, so a picture is a pixel portrait, never a photo.
3. **The chest** shows a picture they chose for it, else their banner,
   else their mark.
4. **A picture of their own choosing** is named in their look as a
   picture is named for a model's thumbnail: an address and the file's
   hash, fetched under the same rules as a profile picture and only by
   people who see pictures at all.
5. **An emoji on the face from chat:** a chat line that is only emoji
   shows on the sender's face for a few seconds, and a command sets one
   until it is changed. Drawn by each viewer's own emoji font into the
   dots; nothing is fetched.
6. **Whose body:** the visitor never sees their own body, only the
   others'. Their own hands stay the kit's blue hands. Everyone else sees
   the Docent's hands, closed as the visitor's are (the artist's clips,
   the palm node matching a person's hand at 0.070 m).
7. **Agents and people can be told apart at a glance,** since both are
   Docents: the kit draws one consistent tell (proposed: an agent's chest
   shows its designation and never a banner; a person's name plate has
   their mark).

## Open, the owner's

- **The arms and the height: decided.** The owner, asked "How should the
  Docent's arms fit a real person's reach?" (lengthen the arms, or scale
  the body to the player): "Scale to the player" (2026-11-30). So in a
  headset the body is drawn to the visitor's own size: its height from
  theirs, and its arms long enough to put its hands where theirs are.
  The Docent's own look and its 1.75 m stay for agents and for a visitor
  on a flat screen, who has no size to read. To settle in the build: how
  a visitor's height and reach are read (standing or seated, and without
  asking them to pose), and that the rig's arm and leg parts take being
  lengthened without the look breaking (the artist).
- **And how far: the owner, the same hour:** "legs and arms should adjust
  to the players body shape without distorting the docent too much". So
  the legs and the arms are what change, each within a range the artist
  sets as still looking like the Docent; the head, the hands and the
  screens keep their size, and the torso changes least. Past that range
  the body stops adjusting: the hand is shown at the arm's full reach
  rather than the arm stretched further.
- **The tell** between an agent and a person, above.
- **A world's say:** a world may already re-dress, recast or make uniform
  how visitors look (NSWP-05). Whether a world may turn off pictures on
  faces and chests for everyone in it.

## Must

- Nothing a visitor's look names is fetched except under the picture
  rules; a visitor who turned pictures off sees none; a blocked person's
  picture and emoji are never drawn.
- Many at once: the Docent's three levels of detail, one file for
  everyone, and the far ones drawn simply (`agents-at-scale`).
- A guest has a face and chest without a profile: the pixel set and their
  mark.

## Order

1. The artist: a player's Docent (the same file if it can be: screens
   that take a picture, the paint from a look).
2. The kit: the Docent as the standard figure, driven by a visitor's head
   and hands in a headset and by the walker on a flat screen, taking the
   body's code from the playground; own body hidden; faces and chests.
3. NSWP-05 and NSWP-06: the look's two pictures, the emoji on a face.
4. BitPortal: "Your look" for the Docent, with the mirror.

## Phases (the orchestrator, 2026-11-30)

1. **Others see a Docent, on any screen:** the Docent as the standard
   figure, walked by the kit as figures are today, in the look's colours,
   finish and glow; the face and chest screens (profile picture, banner,
   mark, the pixel set); an emoji from chat; the visitor's own body never
   drawn to them; the tell between an agent and a person.
2. **A headset drives it:** head and hands move the body, drawn to the
   player's size; the Docent's hands close as the visitor's do; sitting.
3. **Their own pictures and the editor:** the look's two pictures in
   NSWP-05, and "Your look" in BitPortal with the mirror.

## Decided since (2026-11-30)

- **The Docent's file ships in the kit's public repository,** as the
  held hands' files do. The owner, asked "May the Docent's model file
  ship in the kit's public repository?": "Yes, ship it".
- **The plan is merged** (`docs/plans/docent-figure.md`, PRs 682 and
  683) and every name in it given. A headset visitor's tracked hands in
  phase 1: the arms reach them at the Docent's own size, a hand past
  reach drawn at full reach.
- **Given beyond the plan:** `PresenceOptions.pictures` (a world may turn
  pictures on faces and chests off for everyone in it); the room word
  `face` and the command `/face`; the pass tag `banner` (BitLogin asked
  to fill it in its next release; until then a chest shows the mark).

## The model's side, delivered (bitportal-art e72e624, 2026-11-30)

The artist's note is `assets/robot/docent/PLAYER.md`; names given as
proposed.

- **Limbs that lengthen, nothing stretched:** each segment is a sleeve
  with a thinner piston sliding in it, on eight new slide joints
  (`<side>UpperArmSlide`, `<side>LowerArmSlide`, `<side>UpperLegSlide`,
  `<side>LowerLegSlide`). Ranges, as a factor of what each is: upper arm
  0.80 to 1.25, forearm 0.80 to 1.34, thigh 0.78 to 1.29, shin 0.78 to
  1.22. Standing eye height 1.42 to 1.74 m (1.57 as built), which fits
  players of about 1.52 to 1.86 m; arms 0.40 to 0.65 m shoulder to wrist.
- **Past the range** (decided by the orchestrator, on the artist's
  advice): the whole body is scaled by the remainder, up to 8 percent
  (0.92 for a 1.4 m player, 1.075 for a 2.0 m one), and there it stops.
- **How a player is read:** the legs from the headset's eye height, the
  arms from the controllers' reach. The Docent's hips sit lower in its
  height than a person's, so its legs come out shorter than the player's
  own; a headset doesn't measure legs.
- **Screens:** the eye 24 by 24 (material `eye`), the chest 36 by 24
  (material `screen`); a picture is drawn in as lit dots. A banner is 3
  to 1 and the chest 3 to 2: the banner's middle is used. The eye shows a
  picture or a face, one at a time.
- **Paint:** the look's `color` is the shell, `accent` the trim (the
  neck, the joints, the collars), `light` everything that glows; `finish`
  is `matte`, `gloss` or `sheen`, a few numbers and no textures.
- **Sizes:** one file, 1.00 MB; 11,964, 5,577 and 1,524 triangles at the
  three levels; 57 joints.
- **A change to its look, said by the artist:** as built, a short length
  of each piston now shows at rest.

## 2026-12-03: the owner's next word, phase 3 reshaped

The owner, 2026-12-03: "Lets also remove the "Your Look" button from the
landing. That should be something the user can only do in game. And we
need to set up our new docent model as the user model and remove the
current user model system. We will be using docent and all its features.
Id like for the face to be nostr profile images (pixelated with the dots
we have. same for the chest screen) or emojis, and we need customize
colors and glow accents. and hats as well. And the UI in the menu should
render a 3d model in the menu for you to see how you look in the UI. this
should work on mobile, desktop and VR."

What it means, against what is built:

- **Built already** (phases 1 and 2, live since kit 0.103.0 to 0.107.0):
  - others drawn as the Docent in their look's colours, finish and glow;
  - the face from the profile picture as lit dots;
  - the chest from the banner;
  - an emoji from chat and `/face`.
- **New or changed:**
  1. **No "Your look" on the landing page.** The look is changed only in
     the game. The flat page `/look/` retires once the in-game editor
     exists.
  2. **The Docent is the default body,** replacing the old figure
     (`createFigure` and its parts) wherever a person is drawn. People's
     own models stay. The owner, asked whether they go too: "No people
     should be able to still upload and create their own model skins for
     their body, unless the world they are in overrides it. The docent
     should just be the default." (`avatars-own-models`)
  3. **Face and chest each choose:** the profile picture as dots, or an
     emoji picked in the menu. The chest may also show the banner. Each
     is chosen separately.
  4. **Colours:** shell, trim, glow and finish, chosen in the game.
  5. **Hats** (the artist's twelve, as items: `hats`), worn from the bag
     on the head's one socket.
  6. **"Your look" in the menu, with your own Docent drawn live in 3D**
     beside the choices, on a phone, at a desk and in a headset. The
     visitor never sees their own body in the world; they see it here.
- **Order:** a plan first (the NSWP builder: the editor and the preview in
  the kit's menu, the look's new fields in NSWP-05, the old figure's
  removal). Then the kit's slices, the template, and BitPortal (the
  landing button now, `/look/` after).
