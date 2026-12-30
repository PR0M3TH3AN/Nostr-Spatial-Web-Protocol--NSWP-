# NSWP-11: The visitor's console

**Status:** Implemented in the reference SDK for a desk, a touch screen and a controller in a headset, with the settings that travel; tracked hands with a hidden console, and a world's skin (core's cleaning only), are proposed · **Code:** core [`ui-skin.ts`](../packages/core/src/ui-skin.ts), SDK [`ui/summon.ts`](../packages/sdk/src/ui/summon.ts), [`ui/hud.ts`](../packages/sdk/src/ui/hud.ts), [`form.ts`](../packages/sdk/src/form.ts), [`settings.ts`](../packages/sdk/src/settings.ts), [`engine-menu.ts`](../packages/sdk/src/engine-menu.ts) · **Guides:** [`controls-kit.md`](../docs/controls-kit.md), [`other-engines.md`](../docs/other-engines.md)

A visitor carries a few things from world to world: the way home, how they
move, how loud things are, who they have muted, the way out of a headset.
[NSWP-09](09-what-a-world-owes.md) lists them. This document is about the
one place they are all found, which we call the visitor's console, and how it
shares a screen with a world that has an interface of its own.

A world may be a game with a score, a toolbar and a pause menu. It should be
able to fill the screen with those and nothing else. And a visitor should
still be able to reach their own controls in it, the same way they do
everywhere, without the world's interface being disturbed.

Both hold if three things do.

## 1. The world leads

A world chooses how much room the console takes, and may change it from
moment to moment:

| Level | What shows | For |
|---|---|---|
| Full | The world's name, a row of things always at hand with the visitor's own pins, a menu | A world with no interface of its own |
| Quiet | The same as Full; the keyboard is the world's (the row's number keys, the menu's key and the chat's are off) | A world with its own interface, a game |
| Hidden | Nothing at all | A world whose own interface fills the screen |

What is in the console is the same in every world. A world may draw it in its own skin, or draw its HUD itself and
leave the console to its mark ("A world's skin", below). It chooses less only by hiding it altogether.

**While a round is being played,** a world says so (`playing`, [NSWP-02](02-doors.md), "A world's description"), and the row and its name step aside in any level but Hidden. One small mark, in a corner the world picks, opens everything else. A line says the row comes back when the round ends, and it is back the moment it ends. It is for the length of a round, never a whole visit. On a touch screen the row stays; in a headset, the wrist.

A world may also take every key for itself while it needs them.

Hidden means hidden: no mark, no edge, no hint. A world that wants its own
interface to be the only one on screen gets exactly that.

## 2. The visitor can always summon it

One gesture on each kind of device belongs to the visitor, in every world.
It brings the console up over whatever the world is showing, at any level,
whatever the world has done with the keys:

| On | The summons |
|---|---|
| A desk | The key left of 1 (`` ` ``, by its place on the keyboard and not by what it types), alone: with Shift it is the world's |
| A touch screen | A tap on the mark, or two fingers held still for a little over half a second |
| A headset | A hand turned palm up and held a moment: the mark stands on that forearm, and the other hand presses it |

**Games with their own interface** follow the [game standard](../docs/world-owned-interface.md).
A direct visit and a door use the same game UI and sign-in service on each
device. The unmodified desk key and two-finger hold summon the game's own
menu or pause first. Shift with that key remains the game's. Only deliberate
activation of the Arch (including its keyboard equivalent) switches into
the visitor interface. It stays reachable in one action, including from
pause. Turning a wrist reveals the choice. Neither arrival, Escape, a
controller button nor a result automatically opens the visitor interface.
Opening it hides game panels and suspends game input. Returning via the
game mark or dismissing restores the previous game view and focus.

**Default console.** For worlds without a game interface, the summons brings
the console up, releasing the mouse without leaving fullscreen. Worlds with
a menu tile show their own menu first and keep the Arch one action away.
A workspace with dedicated commands and no pause screen, such as Forge,
may use the unmodified desktop key as the Arch's keyboard equivalent.
This leaves explicit game actions, the wrist and the touch gesture intact.

It is put away the same way, or with Escape or its Close button, or by a
press anywhere outside it. That press puts the console away and is nothing
else: it is not a step, a shot or a door in the world underneath. In a
headset, its Close button or the palm turned down puts it away. Every face
button there is the world's: no controller button opens or closes the
console, and the hands are never covered.

For the default console in fullscreen at a desk, where the browser lets a page hold Escape, Escape
is the console first: the first press brings it up, and a press with it up
leaves fullscreen and leaves the console up. Where a browser doesn't let a
page hold it, the first press leaves fullscreen, as the browser insists,
and the console comes up then. Either way a visitor can always leave
fullscreen with Escape: a client never holds the key so that they can't.

A world:

- **never binds a gameplay action to the summons.** A pinch, a two-finger
  drag, Shift with the key left of 1 (a world's own console) and every
  controller button are still the world's: it is the hold, the tap on the
  mark, the palm turned up and that one key alone that are the visitor's.
- **always honors the menu routing above.** The reference console listens
  before the world does, so a world built with it can't do this by accident.
- **never draws anything that could be taken for the console,** summoned or
  not. This is the same rule as never drawing a sign-in
  ([NSWP-09](09-what-a-world-owes.md)).

## 3. Coming and going leaves nothing behind

- **It is drawn over everything,** the world's own interface included, while
  it is up. In a headset it comes up in front of the visitor.
- **The world is told** when it comes up and when it goes (`menuOpen`,
  `menuClose`), and should leave the visitor's input alone in between: a game
  pauses, or at least stops reading keys.
- **When it goes, nothing is left.** At the hidden level the screen is
  exactly as it was: no mark, no message, no changed layout.
- **Whatever had the keys has them back.** If the world's own menu was open
  and focused, it still is.
- **Nothing in the world was pressed.** The summons is heard by the console
  and by nothing else, so it can't also be a key in the world's game.

So a visitor can be deep in a world's own menus, bring up their console to
turn the music down or go home, put it away, and be exactly where they were.

## What is in it

The console holds what [NSWP-09](09-what-a-world-owes.md) says a visitor can
always do, in the same order in every world, and then the world's own
additions in sections of their own. A world may add to it. It may not take
one of the visitor's things out.

**The same order in every world.** The things every place has stand in one
order wherever a world's code happened to add them, so the taskbar reads the
same everywhere and a number key does the same thing everywhere:

1. the visitor's client's main place ("Go to Cyberspace"), where their client
   names one ([NSWP-03](03-arrival.md), `main`), or the world's home client's
   for someone who opened its address themselves; where they stand in it
   already, the same first row as a plain line, "You are in Cyberspace";
2. the way home (or, for the visitor whose home this world is, the way to
   their doors: [NSWP-07](07-homes.md));
3. into a headset, where there is one;
4. joining the room here, then the microphone;
5. jumping, where there is no key for it.

A world's own things come after, in the order it added them. A client's own
place has no way home, being home: its doors stand first there. The sections
are in one order too: Travel, You, Room, People, Camera, Panels, View,
Moving, Sound, Display, Help, and then a world's own. "Display" is how the
controls themselves look; how the *visitor* looks is under "You".

Not every world has every thing: one with no room has no Join, and a device
with no headset has no VR. What a world has is in the same place as
everywhere else.

A world that hides the console no longer has to put those things in menus of
its own, since the visitor can summon the console. It may still do so, and a
good pause menu will. The one place the duty still stands is a headset used
with tracked hands and no controllers, where a hidden console has no summons
yet (below): there, a world that hides it offers those things itself.

## Drawing it yourself

A world may put any of the visitor's things into an interface of its own,
wherever it likes: the way home on its pause menu, the volumes on its own
settings screen, a button on a wall that brings the whole console up, a
headset wrist of its own design. It may draw them in its own style, with its
own art, in its own order.

What makes that safe for a visitor is that it is the same thing behind the
button, not a copy of it:

- **It does what the console's does, and nothing else.** A world's "home"
  button takes the visitor to *their* home, wherever their own client says
  that is, by the way home ([NSWP-02](02-doors.md)). It is never the world's
  idea of home, and never a link of the world's own.
- **It reads and writes the visitor's settings.** A volume set on a world's
  own slider is the visitor's volume: the console shows the same number, and
  it goes with them to the next world ("Settings that travel", below).
- **It says what it does in words a visitor knows.** "Go home" may be drawn
  as a house, a door or a rune, but it is called home.
- **The console stays whole and follows the menu routing in section 2.** Drawing
  some of it elsewhere takes nothing out of it.
- **It never looks like an Airlock or a sign-in.** Those are the visitor's
  client's own pages and no world draws them
  ([NSWP-09](09-what-a-world-owes.md)). A world may draw the button that
  *leads* to the sign-in, wherever it likes: `signer`, below, where the
  visitor's client named a signer, and `identity` where it named none.
  Pressed, `signer` opens a window at their sign-in address, and they stay
  in the world; `identity` leaves for the visitor's own client and comes
  back ([NSWP-10](10-identity.md), "One sign-in" and "Signing in from
  inside a world").

The things a visitor has, by the names a world presses them by:

| Name | What it does |
|---|---|
| `home` | Takes them home (or to their doors, in a world that is their home) |
| `signer` | Where their client named a signer: signs them in here, in a window at their sign-in address, and signs them out again. They never leave the world ([NSWP-10](10-identity.md), "One sign-in") |
| `identity` | Says who they are here, and leaves for their own client to sign in, switch profile or go on as a guest. Then brings them back. Absent where their client named a signer |
| `figure` | Leaves for their own client to change how they look, and brings them back wearing it ([NSWP-05](05-looks.md), "Changing a look") |
| `vr` | Into a headset session, or out of one |
| `fullscreen` | Whether they prefer a filled screen, in every world; fills it, or gives it back |
| `fps`, `move-style` | Casual or intense, at a desk and in a headset: what they prefer, in every world |
| `look-speed` | How fast the view turns under a mouse or a finger |
| `fov` | How wide they see at a desk |
| `jump` | Jumps |
| `sound-all`, `sound-effects`, `sound-music`, `sound-voices`, `sound-hum`, `sound-echo`, `sound-words` | Their volumes, the place's hum and its echo, and "Words of what is sung" |
| `sound-nudge` | "Sound comes late? Nudge": what their sound takes to reach them beyond what their browser says, from −100 to +400 ms, a step of 50 a press, for a browser that says too little (Bluetooth headphones, often). Mouths and hands drawn to go with a sound wait for it too |
| `sound-piece` | Says which piece of the place's music is playing, and goes on to the next |
| `gate-buy`, `gate-buy-2`… | In a paid world, while its gate is shut: asks their sign-in address to sell them what the row names, or signs them in first ([NSWP-10](10-identity.md), "The front room"). Absent everywhere else |
| `room-join`, `room-mic` | Joining the room here, and their microphone |
| `room-everyone` | "Join everyone here": from a private room, or an invitation to one, to the open room ([NSWP-06](06-rooms.md), "Arriving in the room"). Absent everywhere else |
| `room-chat` | What the people in the room have written, and a place to write ([NSWP-06](06-rooms.md), "Words") |
| `room-chat-show` | Whether they see what people write at all |
| `feed` | Their own public posts, and a place to send one out, where they have a signer ([NSWP-10](10-identity.md), "Posting from a world") |
| `people-pictures` | Whether they see other people's pictures |
| `people-models` | Whether they see people's own models, where the world draws them ([NSWP-05](05-looks.md), "A model of your own"). On a person's card, `person-simple` draws that one person as their simple look instead, for this visitor alone |
| `files-own-hosts` | Whether other people's files are loaded only from the file hosts the visitor already uses, the stricter choice; off, from where their makers keep them ([NSWP-17](17-items.md), "Where a file is fetched from") |
| `look-size`, `look-motion` | The size of their text, and whether things move |

In the reference kit a world reads the whole list with `controls.view()`,
presses one with `controls.run(name)`, and hears of changes with
`controls.subscribe()`. In another engine, through the engine script:
`NSWP.view()`, `NSWP.run(name)` and a `changed` event; and
`NSWP.open("1")` for a button that brings the console up. In Godot:
`Nswp.console_view()`, `Nswp.run(name)`, `Nswp.open_console()` and the
`console_changed` signal.

A world built some other way keeps the same rules by hand: its home button
is `<the visitor's Airlock>` with no destination, and its settings begin
from the arrival and go out on the link.

## A world's skin

**Status:** proposed. The words, and core's cleaning of them (`cleanUi`,
`uiProblems`, `uiHudNow`, `uiLookOf`; [`vectors/ui-skin.json`](../vectors/ui-skin.json)),
and the reference kit's drawing of it at a desk, on a phone and in a headset (SDK `ui/skin.ts`,
`controls.setSkin`, `controls.openMenu`; `trials/ui-skin.mjs`). Plan:
[`docs/plans/worlds-skin-their-ui.md`](../docs/plans/worlds-skin-their-ui.md).

A world can say how the client's HUD is drawn in it, as plain data. It says
it in its `world.json` as `ui`, and from its page (in the reference kit,
`controls.setSkin`):

```json
"ui": {
  "hud": "restyled",
  "skin": {
    "accent": "#7cf0c8", "ink": "#e8fff6", "glass": "#04130f", "warn": "#ff7566",
    "corners": "square", "type": "mono", "icons": "line", "bar": "top", "size": 1,
    "pieces": { "bar": { "corners": "round" }, "meters": { "accent": "#ff5a36" } }
  },
  "mark": { "corner": "top-right", "dim": 0.6 }
}
```

| Field | Values | Meaning |
|---|---|---|
| `hud` | `full` (the default), `restyled`, `own` | How much of the client's HUD is drawn, and in what |
| `skin.accent`, `ink`, `glass`, `warn` | `#rrggbb` | The world's colours for the console |
| `skin.corners` | `round` (the default), `soft`, `square` | |
| `skin.type` | `sans` (the default), `mono`, `narrow`, `serif` | Each is a system font stack. No font file is fetched |
| `skin.icons` | `line` (the default), `bold` | The kit's icons as drawn, or with a heavier line |
| `skin.bar` | `bottom` (the default), `top` | Where the bar sits at a desk and on a phone. In a headset it is on the wrist either way |
| `skin.size` | 0.85 to 1.25 | Multiplied by the visitor's own size, never in place of it |
| `skin.pieces` | `bar`, `console`, `panels`, `prompts`, `meters` | Any of the fields above but `bar`, for one piece only |
| `mark.corner` | the four corners: `top-left`, `top-right` (the default), `bottom-left`, `bottom-right` | Where the mark sits while the HUD is the world's own |
| `mark.dim` | 0.4 to 1 (the default) | How faint the mark is. It is never fainter, never covered, and never off the screen |

- **`full`:** the client's bar, menu and panels, in the world's colours,
  with the world's keys on the bar. Only the skin's colours are read.
- **`restyled`:** the same pieces, each drawn from `skin`, with any
  piece's own fields over the skin's. A world can restyle one piece and
  leave the rest.
- **`own`:** the world draws all of its HUD. The client draws only the mark,
  in the world's colours, at `mark.corner`, at a desk and on a phone. Its bar
  steps aside on a phone too. In a headset, nothing shows until it is called.
  The world's actions are then the world's to draw: its own touch buttons,
  which it says as its meanings (`controls.means`), so captions and
  remapping still read them. **A world whose HUD is its own but which means
  no action keeps the client's bar,** drawn as `restyled`: the bar is then
  the only place a visitor finds its keys. The kit's movement stick is the
  kit's whatever `hud` says.

Each field is taken by itself: one that is wrong is left out, or held to its
bounds, and costs none of the rest. Nothing in it is run or fetched.

**This is how the console is drawn, said once. The level in "The world leads"
is how much room it takes, from moment to moment.** The two go together: a
world whose HUD is its own may still be `quiet` (its keys are its own) or
`hidden` (no mark at all, while its own interface fills the screen, as
Hidden always meant). **Choosing `own` never hides the mark by itself:**
only the level `hidden` does, as before. The summons is the visitor's at
every `hud` and every level.

**The visitor's own settings win.** Their size, motion and contrast apply on
top of any skin. Every colour is kept readable on the glass, each moved
toward white or black only as far as it needs: the ink at least 4.5 to 1,
the accent and the warning colour at least 3 to 1. A visitor may choose to
have every world's console drawn in their client's own look instead (off
unless they choose it, and kept for them; in the reference kit, in Display,
"Use BitPortal's look in every world"). A world whose HUD is its own still
draws its own.

**Always back to the client,** at every `hud`, in every mode:

1. **The mark,** at a desk and on a phone. A world can make it fainter, never
   remove it, cover it or move it off the screen. It is drawn above the
   world's own HUD, as the console is.
2. **The summons** ("The visitor can always summon it", above). No world can
   take it.
3. **A button of the world's own for the console,** as a convenience: in the
   reference kit, `controls.openMenu()`. It opens the console where the client draws
   it, and the kit's own where none does. It is never the only way back.

**Always the client's, at every `hud`:** signing in, the wallet, files and
purchases (NSWP-10's asks), leaving, the crossing and its card, and the
visitor's own settings. A world asks for these. The client draws them, in
the skin's colours, so no world can draw a copy.

## The same form on the other side

A visitor is in one of three forms: using a touch screen, at a desk with a
mouse and keys, or in a headset. Going through a door doesn't change which.

| They leave | They arrive |
|---|---|
| On a touch screen | Laid out for touch: things to tap, nothing that needs a key |
| At a desk | Laid out for a mouse and keys |
| In a headset | Offered the way back into the headset first, alone, in one action ([NSWP-02](02-doors.md), "How many actions a crossing takes") |

Most devices can only be one of the first two, and a world works that out
for itself. Some can be both: a laptop with a touch screen, a tablet with a
keyboard. So the form travels:

- **A world says** `form=touch` or `form=desk` on the link, for what the
  visitor was last using. A headset session is `xr=1`, as before, and `form`
  beside it says what they are out of the headset.
- **The visitor's client passes it on** as `form` in the arrival context
  ([NSWP-03](03-arrival.md)).
- **The world they arrive in starts them that way,** if their device can do
  it, and works it out for itself if not. A phone told `desk` is still a
  phone.
- **It is a preference and nothing more,** like how a visitor moves. Using
  the other changes it: a visitor who arrives laid out for touch and picks up
  the mouse is at a desk from then on.
- **It is not sent on the way home.** A visitor's own client knows their
  device.

A browser ends a headset session when the page changes, and only a press can
start another. So headset to headset costs one press on arriving, and no
more. That is the web's rule, not this protocol's. The press is made as
small as it can be: it may land anywhere on the page, and be made with
anything, as the press that fills a screen again may ([NSWP-02](02-doors.md)).
Where a browser offers to carry a session across (the `sessiongranted`
proposal), the reference SDK takes it and nothing is asked. No browser does
between two sites.

## Settings that travel

Each world is a different website, and a website can only remember what a
visitor chose on that site. So someone who turned the music down, made the
text larger or filled their screen had to do it again in every world. A few
settings now go with them instead, the same way the form they are in does:

| Setting | In the link and the arrival | |
|---|---|---|
| Their volumes | `sound`: `off`, `effects`, `music`, `voices` (each 0 to 1), `hum`, `echo`, `words`, `nudge` | `words` is "Words of what is sung": `false` where they turned the words of a performance off ([NSWP-18](18-performances.md), "The words on screen"). `nudge` is "Sound comes late? Nudge", in milliseconds, from −100 to 400 in steps of 50: one off its step is taken to the nearest, one past either end to that end, and one that isn't a number is left out. It travels so that it stays the device's, in every world it goes on to |
| The size of text and controls | `text`: 0.85 to 1.5 | |
| Whether things move as they open and close | `motion` | |
| Their hands in a headset | `wrist` (`left`, `right`, `off`), `hand` (which stick moves them), `turn` (30, 45 or 90 degrees a notch), `narrow` (the view narrowed while moving), `fade` (the view fades to black and back when the client jumps them: a step, being stepped aside) | |
| That they prefer a filled screen | `full` | Looked for first, before the place is built, and taken up at their very first press of any kind. A browser gives up a filled screen whenever the page changes and fills it only on a press: no page can do it sooner |
| That they prefer the intense way of moving at a desk | `intense` | The mouse looks round and keys walk, from the start, with nothing to switch on |
| How they prefer to move in a headset | `headset`: `casual` (point at the floor to step there, turn a notch at a time) or `intense` (one stick walks and the other turns, smoothly) | Said both ways once they have chosen, so a world can tell someone who chose casual from someone never asked. `turn` stays the size of a notch |
| How fast the view turns under a mouse or a finger | `look`: 0.25 to 3, 1 being the world's own speed | |
| How wide they see at a desk | `fov`: 50 to 110 degrees, top to bottom. Left out, each world's own | Not applied on a touch screen, where a world fits its view to the window, or in a headset |
| Whether they see other people's pictures | `pictures`. Left out, they do | A picture is fetched from its owner's own host, which learns the viewer's address ([NSWP-10](10-identity.md), "Pictures") |
| Whether they see people's own models | `models`. Left out, they do, where a world draws them | Off, everyone is drawn as their simple look. A model is fetched from where its maker keeps it, as an item's file is ([NSWP-17](17-items.md), "Where a file is fetched from") |
| Whether they see what people write in a room | `chat`. Left out, they do | Turned off, nothing anyone writes is shown to them and they write nothing ([NSWP-06](06-rooms.md), "Words") |
| That other people's files are loaded only from the visitor's own file hosts | `filesOwnHosts`: only `true` travels. A link or a client may turn it on, never off. The older `filesAnywhere: false` is read and means nothing now | On, a file is fetched by its hash only from the file hosts on the visitor's own list and the kit's; off, the default, first from where its maker keeps it ([NSWP-17](17-items.md), "Where a file is fetched from") |
| That every world's console is drawn in their client's own look | `ownLook`: only `true` travels. A link or a client may turn it on, never off | Whatever skin a world has ("A world's skin", above). A world whose HUD is its own still draws its own |
| Whether anything people carry is fetched, drawn or run for them | `items`. Left out, it is, in a world that has items | Turned off, it is how they mute every item, in every world ([NSWP-17](17-items.md), "Muting") |
| What is in their hand | `holding`: an item's address, the colours they chose for it by slot, and the hash of its script if it was running for them; or `""` when they put it away themselves | Taken in hand again only if it is in the visitor's own bag, and its script runs unasked only if it is the one named ([NSWP-17](17-items.md), "Holding one"). If the settings would be too long for a link, this is left off after the pins |
| What is on their head | `wearing`: a hat's address and the colours they chose for it by slot; or `""` when they took it off themselves | Put on again only if it is in the visitor's own bag, where the world draws items and lets them wear it ([NSWP-17](17-items.md), "Worn things"). If the settings would be too long for a link, this is left off after `holding` |
| Whether they arrive unseen | `unseen`: `true` for "Arrive unseen". Their own client says it both ways; an arrival (a link) carries only `true` | On, they arrive in a world out of its room, nobody seeing them until they join; off, the default, in its open room, seen, their microphone off ([NSWP-06](06-rooms.md), "Arriving in the room") |
| Whether they are drawn at their own size in a headset | `ownSize`: `false` when they turned "Drawn at my own size" off. Left out, they are | Off, nothing of their size is measured, said or kept, and others see the standard Docent. A world's report takes it only as off ([NSWP-02](02-doors.md)) |
| Their size, as their headset read it | `size`: their standing eye height and reach in metres and whether they are seated; or `""` when they turned it off | **Never on a link, and never taken from one:** a link is anyone's to write and to read. Only their own client says it to the next world, in its first word, so their Docent is their size from the first moment |
| Which things from their bag they keep on their bar | `pinnedItems`: the things' addresses (`37303:<maker>:<name>`), in the order they pinned them, six at most | A world shows each on its bar: one press holds it, as from the visitor's Bag, and a press on the one in hand puts it away. One the world doesn't let be held is shown dimmed, not dropped. Only the visitor pins. Through a client all of them go; on a bare link only those that fit, the rest left off first, before the pins |
| What their Airlock does at a door that checks out | `doors`: `through` (left out, the same) or `ask` ("Ask at each door"); and `doorsNoted`: only `true`, that the note on the first card was shown | `ask` is taken from anyone; `through` never turns a visitor's own `ask` off, which only their own press does ([NSWP-02](02-doors.md), "Doors straight through"). A door with anything off stops at the card either way |
| That they were told once that the mouse looks round, and which keys bring the menu | `mouseNoted`: only `true` | A world where the mouse is taken at a desk says it the first time it really has it, once for each person, in one line: "The mouse looks round now. Press M or Esc for the menu." With this, it doesn't say it again. Taken from anyone: it spares them a line and nothing else |
| Whether the pages they visit keep a fault log | `faultLog`: `true` or `false` ("Keep a fault log"). Their own client says it both ways; an arrival (a link) carries only `false` | Off, this page's log stops and what it held is gone, for this visit. One switch for the world and the client above it ([NSWP-02](02-doors.md), "The fault log"). A client takes it from a world's report only where that world is on a site of its own |
| Which tabs of the console they keep on their bar | `pins`: the tabs' names, in the order they pinned them, four at most. Each is a short plain word: a lowercase letter, then up to eleven more letters, digits or hyphens. An empty list says they took them all off | A world shows the ones it has a tab for and keeps the rest to pass on. Only the visitor pins: a world never adds to the list. If the settings would be too long for a link, these are left off first, after the things kept on the bar |

**They say what the visitor prefers, not what happened to be so when they
left.** Someone who prefers a filled screen and pressed Escape for a moment
in one world still prefers a filled screen, and the next world fills it at
their first press. Someone who prefers the intense way arrives moving the
intense way. What changes a preference is the visitor's own hand on the
control for it, in any world's console or in their client's settings, and
nothing else: not the state of the screen as they leave, and not the device
they happen to be on. A world reports `full` and `intense` from what the
visitor chose, never from `document.fullscreenElement` or from whether the
pointer is held. Where a world can't offer a thing at all (the intense way,
on a phone) it says nothing about it, and the preference passes through
untouched.

- **A world says** `set=<settings>` on the link, for what the visitor has
  now: the settings as JSON, base64url, at most 400 characters.
- **The visitor's client passes them on** as `settings` in the arrival
  context ([NSWP-03](03-arrival.md)). It starts from what it keeps for the
  visitor itself, with what the link says over it, so a door that says
  nothing (one opened from a list on a page) still takes their preferences
  along.
- **The world they arrive in starts from them,** in place of whatever that
  site remembered, and keeps them for next time.
- **They go home too.** On the way home the link carries them, and the
  visitor's own client starts from them. What was changed in a world is not
  forgotten on leaving it.
- **A reader keeps what it knows and is in range, and ignores the rest.**
  So a setting added later doesn't break an older world.

**They are preferences and nothing more.** A link that says them falsely
has turned a volume down or made some text larger, and the visitor changes
it back. So nothing is asked about them, and nothing that would need asking
is ever one of them: a microphone, who is blocked, and hearing other
people's music are not settings, and travel under rules of their own or not
at all ([NSWP-02](02-doors.md)). A world's colours don't travel either:
those belong to each place.

**Between devices is the client's business.** What goes through a door is
the settings a visitor has now. A client may also keep them with the
visitor's profile, so that a second device starts from them: BitPortal does,
when the visitor asks, as one note on their relays that only their own key
can open (NIP-78 application data, sealed with NIP-44). A world never reads
such a note, and has no reason to: it couldn't open it, and a world asking
relays about its visitors would be a way to follow them. A world is told a
visitor's settings one way only, by their client, as they arrive.

How a visitor moves (`moving`) and the form they are in (`form`) are
settings of the same kind. They have fields of their own because a world
needs them before anything else is set up. At a desk, `intense` in the
settings is the word that counts where both are said, and in a headset
`headset` is: each says "casual" as plainly as "intense", which a flag that
is only ever present can't.

### Asked once

At a desk with a mouse, the reference kit starts in Intense unless the
visitor chose Casual. An explicit arrival setting takes priority, then
the saved choice on this site. Moving in the menu switches between
Casual and Intense. A client can send the desk default to older worlds
that understand the setting. Direct visits use the world's installed kit.

In a headset, with nothing said (no `headset`) and nothing kept, they are
not asked: the reference SDK starts them the intense way, walking and
turning smoothly, and the first time tells them so, in the console, with
one press that puts them in steps instead and one that keeps it. It goes
by itself after a while; gone, or put away, it is the intense way, kept
(the owner, 2026-12-11). A world that starts a headset in steps needs no
note.

A choice goes through doors with the other settings. Desk and headset
choices are independent. Touch alone never enables mouse look. When
the client draws the menu above a world ([NSWP-02](02-doors.md)),
its desk switch sets the preference across the worlds it shows. In
a headset the world draws the console and offers the headset controls.

## Who draws it

While a visitor is in a world, only that world's page is running. A web page
can't draw over another site, so no client can lay a console over a world
from outside. The console is drawn by the world's own page.

That makes this an agreement and not a guarantee:

- **A world built with the reference SDK, the template or the engine script
  keeps it without doing anything.** The console and the summons come with
  them, for Three.js, for Godot, and for anything else that can run the
  engine script.
- **A world built some other way keeps it by doing the same:** drawing a
  console with the visitor's things in it, and answering the summons.
- **A world can break it.** Nothing outside a world can check
  ([NSWP-09](09-what-a-world-owes.md), "Not decided"). The browser's and the
  headset's own controls are still the visitor's sure way out, and nothing
  security depends on the console.

**Where a client keeps the screen, it can draw the console.** A client that
shows a world in a frame of its own page is above that world, and can draw
there. [NSWP-02](02-doors.md), "The client has the menu", has the words:
the world's console steps aside, the world describes the tabs that are its
to fill, and the visitor's own tabs, and the way home, are the client's.
For a world shown that way the way home is then a guarantee, and a world
can no longer break it. (Status: the words are in the kit's core; no world
or client speaks them yet.)

A client that stays with the visitor inside every world, whatever that world
does, has to be the browser itself. [`browser/spec.md`](../browser/spec.md)
is the plan for one. There, the console would be the browser's own, the
summons would be one no page could intercept, and this document would say
what a world may ask of it instead of what a world owes.

## In code

```ts
import { createControls, mountHud } from "nswp-sdk/ui";

const controls = createControls({ title: "My game" });
const hud = mountHud(controls);

controls.setPresence("hidden");     // my own interface fills the screen
controls.claimInput(true);          // and I need every key
controls.onSignal((name) => {
  if (name === "menuOpen") pause();   // the visitor summoned their console
  if (name === "menuClose") resume();
});
```

In another engine, through the engine script: `NSWP.presence("hidden")`,
`NSWP.claim("1")`, and `menu` events from `NSWP.events()`. In Godot:
`Nswp.set_presence("hidden")`, `Nswp.claim_keys(true)` and the
`menu_toggled` signal.

## Proposed, not built

- **The palm turned up, tried on a real headset.** The summons in a headset
  is a hand turned palm up and held, with controllers or bare hands. It is
  built and tried in a made-up headset. Whether it never comes up while a
  visitor aims something held, on a real Quest, is still to be tried.
- **Saying so in the manifest.** Whether a world should be able to say it
  keeps this agreement, so a client can warn before a crossing into one that
  doesn't (Q33).

Background and reasoning: [`spec.md`](../spec.md) §21.3.
