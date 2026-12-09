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
- **State:** briefed (2026-12-09).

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

## The orchestrator's notes for the design (2026-12-09)

- Deliberate means hard to open by accident: the arch shows only after the palm has stayed up a moment, and opening
  needs the other hand's press. Aiming a held thing (a blaster) must not bring it up.
- Found once: on a visitor's first time in VR, a one-time line ("Turn a hand palm up to find your menu") so nobody is
  lost without the floating arch.
- Readable on a Quest 3S at forearm distance: size the text for that, and say the measure. If some page is too dense
  to read on the arm (a long list, the keyboard), it may come forward to read and go back, but the arm is home.
- A world can never cover or take the arch: it is the visitor's way out of any world.

## Done looks like

- In the made-up headset, then the owner's Quest 3S: palm up, the arch on the forearm; pressed, the same menu with its
  bar on the arm, moving with it; B, Y and every other button do only what the world gives them; no floating arch.
  Pictures for the owner before the merge that changes what he sees.
