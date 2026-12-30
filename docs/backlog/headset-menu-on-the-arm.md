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
  arch keeps its place and its look; a world's icon sits beside it, never over it or in its place. (For a game with
  its own interface, the owner's answer of 2026-12-14 below makes the arch a toggle instead.)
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
- **Confirmed (the owner, 2026-12-11):** "i think in our worlds were we want to use bitportals HUD as the default we
  can keep it visable and in a world where they want their own HUD we share behind a picker". So the reading below
  stands: a world that uses BitPortal's HUD keeps it in view; a world with its own HUD has the screen, and the two are
  reached through the step in, the world's menu first with the arch beside it to switch.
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
- A world can never cover or take the arch: it is the visitor's way out of any world. (A game's toggle back, shown in
  the arch's place only while BitPortal's own interface is open, is the owner's 2026-12-14 answer below, not a cover.)

## The arch as a toggle, for a game with its own interface (the owner, 2026-12-14)

- Asked whether a game's mark should sit beside the arch rather than in its place (COMBATRIG puts its return mark in
  the arch's place while BitPortal's menu is open), the owner: "I see the arch icon as a toggle. When you see the
  arch the games UI is the UI, when you toggle it to see the bitportal then bitportals UI is visable and the icon
  becomes the games icon. So you can click to toggle back to the game. I think thats the best user experience."
- So, for a game that owns its interface: while the game's interface is up, the arch shows, in its place and look, and
  opens BitPortal's interface. While BitPortal's interface is up, that same spot shows the game's icon, which goes
  back to the game. One spot, one press, either way, on the desk, the phone and the arm alike.
- COMBATRIG already works this way (its CR mark on desk and phone, its return tile in the headset). The kit's guide
  `docs/world-owned-interface.md` and the port-a-game skill say so, and the kit gives worlds the toggle as one call.
- A world without its own interface (the kit's own worlds) keeps the arch alone, as before.
- **State (2026-12-14):** written into the game standard (`docs/world-owned-interface.md`, "The Arch is a toggle"),
  port-a-game and its skill, and controls-kit's line for a game with its own menu; the template's "Games:" lines follow.
  The kit's one call: `controls.worldMenu({ name, icon, press, toggle: true })` (merged in NSWP 1627; live with the
  next kit release): no tile beside the arch; while BitPortal's menu is open the arch's spot wears the game's tile,
  and its press puts the menu away as Close does (the game restores its view on `menuClose`; its press is the
  summons's, a change made with the game standard's checks, `trials/game-standard.mjs`). In the HUD (desk and phone), on the arm, in the engines' arm pictures and Godot's `world_menu`, and in a
  framing client's port (NSWP-02 `tile.toggle`). Its trial is `trials/arch-toggle.mjs`; the owner's Quest check is in
  docs/owner-quest-checks.md.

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

- **State: building** (2026-12-11): the first build faced the eyes; rebuilt aligned with the arm, below.

## Aligned with the arm, from his drawings (the owner, 2026-12-11)

- **The owner:** "it should be aligned with the arm. Not angled to the face." The first build stood the menu on the
  forearm facing the eyes; that is not wanted.
- **His drawings** (left hand held thumb up): the arch just behind the wrist, where a watch face sits; the open menu
  beside the forearm, as long as it, its bar along the forearm's edge between the arm and the sheet, the sheet beyond.
  Mirror it for the right hand. Thumb up shows the arch, not only palm up.
- **The orchestrator's ruling:** the open panel lies flat in the forearm's own plane and follows its roll, like a
  screen strapped along the arm: no facing the eyes, no tilt toward them, no turning to them. Small smoothing is fine.
  It goes on whichever face of the wrist the eyes see, the back or the inside (palm up was his first ask; his drawing
  was the back), so both are his.

## Built (2026-12-11): aligned with the arm

- **Where the forearm is** (unchanged from the first build): in WebXR's grip space (Meta's for the Quest's Touch
  Plus, as iwer carries it, and the artist's hands) the wrist is 5.6 cm along the grip's y and 3.8 cm toward the back
  of the hand, and the forearm runs back along the controller's ray. The kit took the grip's z before, which put the
  arch under the wrist on a Quest.
- **Now** (`armPlace` in `arm-up.ts`, used by the kit's own worlds and answered by `hands()` to an engine):
  - **The face:** whichever face of the forearm the eyes see, the back of the wrist or the inside. The other is
    taken only once it is turned well past edge-on (0.2), so nothing flickers between them.
  - **Set by hand since 2026-12-21:** the owner put the arch, the world's tile and the menu where they want them in the
    placement tool (bitportal-art, `assets/hands/wrist-poser/`), with the left palm up. Kept in `arm-up.ts` as `FOREARM`,
    `ARM_TILE` and `ARM_MENU`; the numbers below are theirs. The same layout serves the back of the wrist and,
    mirrored, the right arm.
  - **The arch:** a watch face 8 cm up the forearm from the wrist, flat on that face, 3.5 cm off the forearm's middle
    (about its surface), turning with it. The world's tile beside it, toward the elbow.
  - **The menu:** flat on the same face, in the forearm's plane, turning with its roll and never toward the eyes. Its
    bar runs along the forearm's edge and its sheet lies beyond, the middle of its lower edge 10 cm up the forearm
    from the wrist, 2.4 cm off its middle across it and 3.3 cm off its middle toward the eyes, about as high as the arch
    (the owner's second layout, 2026-12-22; 1 cm before). Their 13° round the forearm and 11.5° tip together leave it
    1.5° from the forearm's plane. 0.26 of its floating size: 0.26 m wide; at the 40 to 50 cm a forearm is from the eyes, 29° to 36° across, its words about six tenths the size of the
    floating menu's: a row's 0.55° high at 45 cm, the smallest (a card's tag) 0.42°.
  - **The said line,** while the menu is open there, lies below the arch and the world's tile, not over them.
  - **Which edge:** the one that is up as the eyes see it, so its words are upright. That is the edge in his drawing
    and needs no other choice. The inside of the wrist to the eyes (the forearm across the body, thumb up) makes it
    the thumb's edge. A watch checked (the back of the wrist up) makes it the far edge, the little finger's, since
    the thumb then points at the body. Kept until the other edge is seen well above it, and
    chosen afresh when the other face is taken (2026-12-23). Its words run toward the hand
    on the left arm and toward the elbow on the right.
  - **What brings the arch:** the palm up (within 53° of straight up), or the back of the wrist half turned to the
    eyes (0.5: held thumb up with the back of the hand seen, as in his drawing, or a watch checked), or the inside
    of it turned to them (0.75, since a hand held naturally a little left of the eyes is about 0.4 that way). Once
    it is up, either face at 0.35 keeps it, so the menu stays as the arm is turned to be read. So palm down no longer
    puts it away (the back of the wrist is then seen): the wrist turned away does, held palm in as a controller is,
    or the arm let down out of view. The first-time line
    says "Look at your wrist, as at a watch, or turn a hand palm up, to find your menu."
- **The Godot add-on** draws both there too: the tiles flat by the arch's ways, the console by the menu's
  (`armPlace`, engine script 30). An older engine script places them as before.
- **The trial's checks** (`trials/arm-place.mjs`, the Gallery in the made-up Quest 3, whose Touch Plus grip is the
  3S's). The grip and the forearm are worked out from the ray and Meta's offset in the trial itself, and everything is
  measured from the forearm and the wrist, not the head:
  - A: held as a controller is held, palm in: nothing shows.
  - B: palm up: the arch 7 to 9 cm up the forearm from the wrist, its normal within 3° of the forearm's own.
  - B2: thumb up, the back of the hand seen: the arch flat on the back of the wrist.
  - C: the menu opened, palm up: its normal within 3° of the forearm's, its lower edge along the forearm within 3°,
    9 to 11.5 cm up from the wrist, 2 to 3 cm off the forearm's middle and 2.5 to 4 cm out on the face seen, at 0.26 size.
  - D: turned across the body to read, the inside of the wrist to the eyes: the same, its words upright and toward
    the hand.
  - E: a watch checked: the same on the back of the wrist.
  - `trials/godot-arm.mjs` checks the same plane and offsets in the Godot example; unit tests in `arm-up.test.ts`.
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
  - (Before the owner's layout of 2026-12-21, above: the tiles are now 3.1 cm wide, 3.9° across, still pressed over
    4.5 cm; the menu 0.26 of its size.)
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
  and puts it away when the wrist turns away (since 2026-12-11; before, palm down). B is the world's. With an older engine script, or an engine that gives
  no grips, there is no `arm` and B opens the console as before.
- **Trial:** `trials/godot-arm.mjs`, made-up hands with grips in the Godot example.
- **Not yet:** where no hand is tracked at all, the floating arch (a Three.js world has it); and in a Godot world BitPortal's
  console shows the world's tabs beside its own, where a Three.js world shows them only from the world's tile.

## Nothing opens in the air any more (the owner, 2026-12-28)

- **Asked:** "an opening up the bit portals bit agents panel seems to work differently in depending on which world i'm in and or i like when the
  large panel is open connected to the arm and not floating in space".
- **Why it differed:** in BitPortal's own rooms BitAgents is drawn in the kit's menu, on the arm. In other worlds, in BitBrowser, it is a window of the
  browser's over the world, which a world can't place. And the kit's menu itself opened 45 cm ahead when something opened it with no wrist up.
- **The kit's part** (`ON_THE_WRIST`, `console.ts`): what opens with no wrist up waits at the wrist with the line "It's on your wrist."; with one up it is on
  that arm at once; under a held trigger the menu stands still, a second at the most; on an arm the
  headset loses it keeps its place half a second and is then put away (it used to go up in front of the eyes). Trial: `trials/stays-on-the-arm.mjs`. Quest check 175.
- **Found by that trial:** the line came only once nothing else was being said, so the note from arriving held it back. It comes first now, and the note
  is back afterwards for the time it had left (`said-line.ts`). The same holds for "BitLogin is asking. Look at your wrist."
- **Still in front of the eyes, on purpose:** without any hand or controller; the first-time note about moving, which the owner asked to float up
  (2026-12-11); "Menu on your arm: off"; and a world with its own HUD that calls the menu.
- **Later:** BitBrowser's window on the forearm (BitBrowser's part); "Leave it here", a button beside Close; the same standing still in an engine's world,
  where the engine places the menu.

## The arch comes to a hand that reaches for it (the owner, 2026-12-30)

- **Asked:** "in any bitportal world, if one arm gets close enough to activate the pointer for the other arms wrist arch, the arch should appear on
  the wrist. Regardless of if it was turned correctly to activate the button."
- **The rule** is `createPointedArm` in `arm-up.ts`, asked before the turned wrist: within 45 cm of the arch's place and 15° of its edge, for a tenth of a
  second. What is opened there stays while the arm is near and in view. What came like this may lie
  on any of the forearm's four sides, flat on it: the two broad ones both stand edge-on to the eyes with the thumb up, so the arch was there and couldn't be seen (found by the trial's
  pictures). Neither hand may hold something, and none that presses or pushes its stick begins it.
- **What a hand holds** is said by the kit's own presence and grabs (`hand-holds.ts`), so no page has to be changed for it.
- **In another engine's world** the pads say where they point (`ray`) and, for a thing of the world's own, `holds` (engine script 34). An older world is
  answered as before.
- **One limit, left as it is:** an arm that points straight away from the eyes has the arch behind its own hand, and hands are drawn over it.
- **Trial:** `trials/arch-to-a-pointing-hand.mjs`. Quest check 177.
- **Not tried yet:** on a headset, where the 45 cm and the 15° have to prove right; and in a Godot world.
