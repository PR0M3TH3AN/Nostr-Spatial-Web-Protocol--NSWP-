# In a headset, the menu lives on the arm: one deliberate way in, every button left to the world

- **Asked:** 2026-12-09, by the owner, word for word: "Also, for VR mode, lets not have the "B" button on the
  controller bring up the bitportal menu. It should be only via the arch. And it should be on the users left or right
  arm when they turn there hand face up. Does this make sense? Only one way into the bitportal menu and it should be
  deliberate. Worlds should have access to all the face buttons. And the left quest menu button is reserved for
  BitBrowser and the right quest menu button is reserved for quest stuff. The floating arch icon in front of the
  player keeps getting in the way. And when the player does open the menu by turning their hand around and clicking
  on the arch that appears it should be the same horazontal menu as in the "B" button press showing now with the
  item/icon bar below it. Just smaller on the arm and not floating in space. it should be tied to the position on the
  arm. Like a virtual fallout pipboy if that makes sense."
- **Who:** the NSWP builder (the kit's headset menu, `console.ts` and the menu drawing, and the same in the Godot
  add-on); the template's README and RULES.md (worlds own every face button); BitPortal (its own room on the kit's
  menu); BitBrowser (its left Menu button stays "Where to?").
- **State:** live since kit 0.149.0 (2026-12-09; the one-HUD PR, NSWP 1460) for the kit's own worlds and the
  template's, in a headset, at a desk and on a phone; the owner's Quest check 77. The arm in a Godot world's
  headset built after (NSWP, the Godot arm, 2026-12-11); see "Built (2026-12-11)".

## It changes earlier answers

- `headset-menu-like-the-flat-one.md`: "Closed: the floating Menu button stays as it is. The owner likes it." Now: no
  floating arch in front of the visitor.
- The same file, 2026-11-24: "narrow layout on the wrist with no bar." Now: the full horizontal menu with the bar
  below, smaller, on the arm.
- Kit 0.87.0 on: B and Y open the menu. Now: no controller button opens it.

## The shape

- **The way in, the only one:** turn a hand palm up (either hand; a controller turned over counts, as does a tracked
  hand) and the arch appears on that forearm. Press it with the other hand (ray, finger or pinch) and the menu opens
  there. No button opens it, and nothing floats in front of the visitor while it is closed.
- **The menu:** the same horizontal menu the B button opens today (tab strip, sheet, the item and icon bar below),
  scaled down and laid along the forearm, moving with the arm, not fixed in the room. Turning the hand back, or the
  arch pressed again, closes it.
- **Buttons:** A, B, X, Y, the sticks, the grips and the triggers all belong to the world. The left Menu button is
  BitBrowser's ("Where to?"); the right is the Quest's own. The kit binds none of them.
- **Hands:** never covered by the menu (the 2026-11-24 rule stands).

## A world's own menu beside the arch (the owner, 2026-12-09)

- **Asked:** "i think having the menu behind the arch on the back side of the arm is a good way to keep bitportals menu
  from being invasieve if other worlds want their own menu. They can also have an icon on the back side of the arm
  next to the arch if they want. And the user can select which one they want to open"
- So the forearm holds the arch and, beside it, the world's own icon, if the world asks for one. The visitor presses
  whichever they want: the arch opens BitPortal's menu, the world's icon opens the world's own menu or panel, drawn by
  the world. A world without one shows the arch alone.
- The kit gives worlds one call for it (an icon, a name, and what pressing it does), the same in the Godot add-on. The
  arch keeps its place and its look; a world's icon sits beside it, never over it or in its place.
- And the same day: "that should be built in as a part of the kit to extend bitportals menu to whatever the game
  needs". So the world's menu is the kit's own: the world gives its rows, tabs and tiles (as it adds to the menu
  today), and the kit draws them in the same menu design on the arm, opened from the world's icon. A world can also
  give a press of its own instead, for something the kit doesn't draw. The same at a desk and on a phone, where the
  world's menu sits beside BitPortal's.

## The same HUD on every device, one step to reach it (the owner, 2026-12-09)

- **Asked**, after trying a prototype (a sketch artifact, not the kit) of desktop, phone and headset: "it should be
  literally the same bitportal hud that we currently have on mobile and desktop. just the only difference is how its
  accessed. I want the layouts and locations to stay the same. The VR one is a bit different but your mockup here is
  pretty close to being right. There is now that extra step on each mode, mobile desktop or VR, that allows games to
  have their own stuff in a more seamless and accommodating way. I think this will make it easier for games to
  integrate with this method across whatever device. In the VR mode. Lets make sure we dont have any new mesh geometry
  and we just use our glass like menus. Like we currently have." And: "lets modify our current HUD with these changes
  and not try to rebuild a new one based on this prototype." On the phone: "I dont like the little flag the icon is
  in. lets just have it floating and small like the desktop version but smaller." Earlier the same day: a desktop
  game's console may use Shift + `~`; the plain `~` stays BitPortal's; nothing may leave full screen.
- **So: today's HUD, changed, not a new one.** `hud.ts`, its sheet, bar and mark keep their look, sizes and places:
  the name top left, the menu's tile top right, "Fill the screen" top centre, what you point at and the sliding bar
  bottom centre, the sheet above the bar, the corner marks. What changes is only these:
  1. **The world's tile beside the arch.** Top right, just left of the menu's tile, the same glass tile in the world's
     colour with the world's icon. Pressed, it opens the world's own tabs and rows in the same sheet, in the same
     place, in the world's colour (or the world's own press, for something the kit doesn't draw). A world without one
     shows the arch alone. The same one call as on the arm.
  2. **The step in, where a world has the screen** (quiet, playing, or the mouse captured): only the mark stays, faint,
     where the menu's tile sits. At a desk the summons (`~`, the key left of 1) brings the whole HUD up in its places,
     lets go of a captured mouse, and never leaves full screen; the arrows, Enter or a click move between the world's
     menu and the arch (see "the game's menu first" below), and the number keys press the bar. `~` again or Escape puts it away and play goes on. With a free
     cursor, the mouse into the mark's corner does the same. Shift + `~` stays the world's (the summons already takes
     only a plain press); the template's RULES.md says to use it for a console.
  3. **On a phone,** the faint mark floats by itself, smaller than at a desk, with no tab or flag behind it. A tap
     brings the HUD up as it is today; a tap on the game puts it away. The two-finger hold stays.
  4. **In a headset,** the arm as above, with no new geometry: the arch, the world's tile, the menu and its bar are the
     kit's glass panels as drawn today, laid along the forearm.
- **Then, the game's menu first (the owner, 2026-12-09):** "one change i think id like to make is the ~ menu should
  be the games menu by default with the option to select the bitportal menu also. if bitportals menu is selected then
  it draws over everything. I think thats the right way to do it. Same for mobile i think. VR this is not as much of an
  issue." So, in a world with its own tile, the step in (`~` at a desk, the tap on a phone) opens the world's menu
  straight away, with the HUD in its places around it and the arch beside the world's tile to switch to BitPortal's.
  BitPortal's menu, once chosen, is drawn over everything, the world's own panels included. A world with no tile of
  its own: the step opens BitPortal's menu, as today. In a headset the visitor picks on the arm, as above.
- Worlds at `"full"` keep the HUD up as today; the step is for a world that has taken the screen. The world's tile is
  everywhere. This is the orchestrator's reading (2026-12-09), to make the owner's "same HUD, only reached
  differently" true without hiding the HUD in rooms that show it now.

- **A priority, and a trial (the owner, 2026-12-09):** "ok i think the UI/HUD is described the way i would like
  it. Lets make it a priority after whatever is being worked on now.  And this will be a good experiment to see how
  seamlessly Bitportal HUD updates get translated across to other worlds." So after the release, each world session
  takes it up, and the orchestrator writes down per world what it took: nothing (the kit did it), a version bump, or
  code of its own (its tile, its menu's rows), and how long. Anything a world had to do by hand is a kit gap, written
  here.

## The orchestrator's notes for the design (2026-12-09)

- Deliberate means hard to open by accident: the arch shows only after the palm has stayed up a moment, and opening
  needs the other hand's press. Aiming a held thing (a blaster) must not bring it up.
- Found once: on a visitor's first time in VR, a one-time line ("Turn a hand palm up to find your menu") so nobody is
  lost without the floating arch.
- Readable on a Quest 3S at forearm distance: size the text for that, and say the measure. If some page is too dense
  to read on the arm (a long list, the keyboard), it may come forward to read and go back, but the arm is home.
- A world can never cover or take the arch: it is the visitor's way out of any world.

## Where it sits, from the owner's Quest (2026-12-11)

- **The owner, from his Quest in BitBrowser (voice-typed):** "this floating a menu for bit portal is in the wrong
  location on the underside of my wrist and also once it's open the panel is too close and on the close side of my
  race when it should be at an angle aligned with my arm above the wrist". He sent four screenshots with it, which he
  is drawing on; they will be added here.
- **The fault:** the arch shows under the wrist, and the open menu sits too near the face, on the side nearest it.
- **Wanted:** the arch and the menu on the top of the forearm, above the wrist, the menu laid at an angle along the
  arm (the Pip-Boy shape asked for on 2026-12-09), at a comfortable reading distance, not near the face.
- **Who:** the NSWP builder, the kit's arm placement, and the Godot add-on's the same. A trial puts the made-up
  headset's hand palm up and checks where the arch and the open menu sit against the forearm and the eyes.

- **State: building** (2026-12-11), below.

## Built (2026-12-11): where it sits, on top of the forearm

- **Why it was under the wrist.** The kit took the grip's z for the forearm and went 10 cm along it. In WebXR's grip
  space (Meta's for the Quest's Touch Plus, as iwer carries it, and the artist's hands) the wrist is 5.6 cm along the
  grip's y and the forearm runs back along the controller's ray, half y and half z. The grip's z is the pinky side. On
  a Quest, whose grip is turned 45° from its ray, the old spot was beside the forearm palm up, and below the grip, by
  the knuckles, as the hand rolls toward thumb up: the owner's screenshots. The made-up headset has the same grip
  offset, so the trials now work the grip out from the ray and Meta's offset themselves.
- **Now** (`armPlace` in `arm-up.ts`, used by the kit's own worlds and answered by `hands()` to an engine):
  - **The arch:** 5 cm up the forearm from the wrist, 3.5 cm off its middle on the side the eyes see: on top of it,
    palm up, and still on top rolled 50° toward thumb up. Turned to the eyes, as before.
  - **The menu:** standing on the forearm as the eyes see it, its lower edge just over the forearm, the arch and the
    hand, whichever is seen highest, so none of it is behind them. Half a metre or more from the eyes, pushed out
    along their line of sight, never between the arm and the face. It faces the eyes and is turned in view to lie
    along the forearm as it is seen (the Pip-Boy way, the arm across the body), up to 40°. It eases back to level as
    the forearm is seen more upright, and is level with the forearm held straight out. It never flips. Half the
    floating menu's size, as before: 0.5 m wide at 0.5 to 0.6 m, 45° to 53° across, against 51° floating.
  - **Thumb up alone shows nothing.** The arch comes with the palm within 53° of straight up and stays until it is
    past 69°, so a hand turned palm up and then rolled toward thumb up keeps it. Unchanged.
- **The Godot add-on** draws both where `hands()` says (`armPlace`, engine script 30), given each grip's `along` (its
  z), which the add-on already handed in. An older engine script places them as before.
- **Trials:** `trials/arm-place.mjs` (in the Gallery, the made-up Quest 3, whose Touch Plus grip is the 3S's: the arch
  and the open menu measured against the forearm and the eyes, palm up, rolled, held out and across the body; 21
  checks), and `trials/godot-arm.mjs` with a grip turned as a Quest's is.
- **Not yet:** the owner's word from his Quest 3S.

## Done looks like

- In the made-up headset, then the owner's Quest 3S: palm up, the arch on the forearm; pressed, the same menu with its
  bar on the arm, moving with it; B, Y and every other button do only what the world gives them; no floating arch.
  Pictures for the owner before the merge that changes what he sees.

## Built (2026-12-09)

- The world's tile: `controls.worldMenu(...)`, NSWP-02's `tile`, core `cleanMenuWorld`, and the Godot add-on's
  `world_menu`. In the made-up headset: palm up shows the arch and the tile on the forearm; the arch opens BitPortal's
  menu above it, and the tile the world's. B held opens nothing. Nothing floats while a hand is tracked.
- **Measured for a 3S** (`ARM_TILE` and `ARM_MENU` in `console.ts`):
  - The tiles on the arm are 4.5 cm wide, about 45 cm from the eyes: 5.7° across, about 110 of the 3S's roughly 19
    pixels a degree. The floating arch was 11.4°.
  - The menu on the arm is half the floating menu's size, and nearer: 0.5 m wide at about 0.45 m, 58° across, against
    51° floating. So its words look a little larger than today's, which were sized to be read on a 3S.
- **Chosen here:**
  - Where no hand is tracked at all (gaze and pinch with no hands), the floating arch stays, since there is no
    forearm to put it on.
  - Above a framed world the tile shows its icon: a world's picture isn't carried across the port.
- **Not yet** (at the time): the arm in a Godot world's headset. Built 2026-12-11, below.

## Built (2026-12-11): the arm in a Godot world's headset

- **The kit decides, the engine draws.** The palm-up test and its timing moved into `arm-up.ts`, used by the kit's
  own worlds (console.ts) and by the engine script's `hands()`: an engine that gives each pad its `grip` (where it is,
  the way its palm faces) and the `head` is answered with `arm` and `armDropped`. `armTiles()` and `armTilesPixels()`
  hand it the arch and the world's tile, painted by the same code (`arm-tiles.ts`), and take their presses. `kit()`
  gives `armTile` and `armMenu`. Engine script version 29. Since version 30, `hands()` also answers `armPlace`, where
  they go on the forearm (above, "where it sits").
- **The Godot add-on** hands its grips (Godot's default pose is WebXR's grip space) and the head, draws the two tiles
  on the forearm turned up, opens the console above it at half size from the arch, the world's tabs from its tile,
  and puts it away when the palm turns down. B is the world's. With an older engine script, or an engine that gives
  no grips, there is no `arm` and B opens the console as before.
- **Trial:** `trials/godot-arm.mjs`, made-up hands with grips in the Godot example.
- **Not yet:** where no hand is tracked at all, the floating arch (a Three.js world has it); and in a Godot world BitPortal's
  console shows the world's tabs beside its own, where a Three.js world shows them only from the world's tile.
