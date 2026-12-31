# The controls kit

One set of controls for every world: what a visitor can do, drawn as a HUD on
a flat screen and as a console inside a headset. It is part of the SDK, and
the template, the reference worlds and BitPortal's room all use it.

## How it fits together

```
your world ──► controls (a list of actions) ──┬─► HUD      flat screen   nswp-sdk/ui
                                              └─► console  in a headset  nswp-sdk/three
```

- **The controls** (`createControls`) hold everything: the actions, their
  sections, what the visitor is pointing at, and the look. All the logic is
  here.
- **The HUD** (`mountHud`) is real HTML in a shadow root: a hotbar of the
  things always at hand, and a sheet with everything else by section. Keys 1
  to 6 press the hotbar, M opens the sheet, Escape closes it.
- **The console** (`createConsole`) is one panel drawn in the scene. Where a
  hand or controller is tracked, raising that wrist in front of the face
  brings it up above the wrist. A small arched Menu button, low in front of
  the visitor, opens the same console for anyone, including with
  gaze-and-pinch, which tracks no hand.

Neither renderer knows what the actions do. That is why they always offer the
same things, and why a change to the controls shows up in both.

## Using it

```ts
import { createControls, mountHud } from "nswp-sdk/ui";
import { addCameraControls, addRoomControls, addViewControls, createConsole } from "nswp-sdk/three";

const controls = createControls({ title: "My world", address: "example.org", theme: { accent: "#62d9ff" } });
const hud = mountHud(controls);
const xrConsole = createConsole(controls, { renderer, rig });
scene.add(xrConsole.group);

// The client's main place first (protocol/03-arrival.md, `main`), then home: the same first rows in every world.
// Under a client that has the menu, both are the client's own rows: the kit leaves this page's out of what it says.
const main = arrival.mainPlace();
if (main) controls.add({ id: "main", section: "travel", icon: "door", label: `Go to ${main.title}`, short: main.title, hotbar: true, act: () => portal.main() });
controls.add({ id: "home", section: "travel", icon: "home", label: "Go home", short: "Home", hotbar: true, act: () => portal.home() });
await addViewControls(controls, { renderer, rig, camera, hud }); // Enter VR, Turn around
addRoomControls(controls, presence);                             // Join, microphone, invite
addCameraControls(controls, { renderer, scene, camera,           // Picture, selfie, clip
  look: () => presence.selfLook(), recording: (on) => presence.setRecording(on) });

// each frame
xrConsole.update(dt, camera, renderer.xr.isPresenting);
// when a controller's ray is aimed
const hit = xrConsole.pick(raycaster); xrConsole.aim(hit); // or, better, all of it with createMenuAim (below)
// on select
if (hit) xrConsole.press(hit);
```

**Pointing at the menus, whole.** `createMenuAim` does all of a headset's pointing at the kit's menus: which button a hand
means, what is lit, the press, the tick, and the line and dot. A page gives it what it has and where its hands point:

```ts
const menus = createMenuAim(scene, { console: xrConsole, panels, crossing, tick: (hand) => input.pulse(hand, ...MENU_AIM.tick), pressed: (hand) => input.pulse(hand, ...MENU_AIM.pressed) });
// each frame in a headset; `hands` in the order of createLeadHand, each { hand, side, down }
menus.update(dt, camera, hands, { ray: (hand) => rayOf(hand), world: (hand) => whatOfMine(hand) });
// on selectstart, before anything of your own: a key of the keyboard is typed as the trigger goes down
if (menus.down(raycaster, hand)) return;
// on select: that press was the keyboard's, or nobody's (below); else the menus', and then yours
if (menus.up(raycaster, hand)) return;
const on = menus.pick(raycaster);
if (on) return menus.press(on);
// on selectend, whatever came of it
menus.drop(hand);
// out of the headset
menus.hide();
```

**Letting go presses only what was there at the pull.** After `down`, `up` also answers true where the hand is now on a menu, a page of it,
a row or a panel that came up while the trigger was held: that release presses nothing, and the next pull counts. The same goes for a row that
has come to mean something else meanwhile ("Join them", now "Leave"); one in whose words only a count changed ("Chat: 2 new") is the same row. A panel
of your own says what a button means with `means` in its boxes (`pressMeans(label)`, from `nswp-sdk/three`, is the kit's rule), or leaves it out.
On a flat screen the menu and the bar go by the same rule, and a key held down is one press.
The kit's console says which page is up by itself, a door's card which place and which buttons, and a conversation which step it is at.
A menu or a panel of your own with several pages says it with `onPage`, any text that differs from page to page. Hand over the same object for a panel each time: a new one counts as a panel that has just come. A menu just opened takes no ray before its first `update`.

`world` is asked only for a hand that is on nothing of the kit's, or on the word **More** of a line the kit just said. That
line hangs low in view, in front of the room, so More gives way to a door, a button or a thing behind it: say those with `what`,
and the same press then goes to them. The rest of the line takes no press. **A page that asks `xrConsole.pick` itself** does
this by hand: where it answers `SAID_MORE`, look for a door or a button of your own on that ray, and press that first. That holds for a page with `createMenuAim` as well: a
null from `menus.pick` is final, so what you do next on that press mustn't ask `xrConsole.pick` again, or the door is lit and
More is pressed.

From `world`, return `{ what, hit }` where the line and dot should show
(`pointsTo` says when), `{ what }` where not, or null for nothing. Say `what: "floor"` for the floor: a hand that hangs points
there, so it is the least of all. Both hands may be asked in one frame: light what the hand that has it is on
(`MenuSeen.hand`), after `update`.

**One hand points and the other hangs:** the one on something to press has the line, whichever hand that is. With both on
something it stays with the hand that has it, until the other presses or is clearly moved there: 10 degrees or 8 cm within half
a second (`LEAD_HAND`), as the body holds it, so walking or turning with a stick moves neither. A hanging hand sways
about 3 degrees, and never takes it. A hand that sways off a menu's button keeps the line for 1.5 seconds (`MENU_AIM.keepsS`),
though the other is on one. The hand that has the line is asked first, so one that only sways never takes it back. A hand that was clearly moved has it where it arrives, not while it flies past. A panel of your own joins in through `own: () => [palette]`:
an object with `pick`, `aim` and `press` as the kit's have them, and a `boards()` that says which plane it is on and where its
buttons are (`PressBoard`; `menu: true` where the way to it should show). **Which rows a press just beside them sets off.** A held-out hand sways, so a press up to 1.5° beside a row counts as that
row's. The kit does that only where it does no harm: for its tabs, its Close, bars that are moved along, and those of its own rows that open, show
or change something the same press puts back. Every other one (it pays, signs, sends, allows, hands something over, lets
others see or hear, blocks, takes away, or goes somewhere) takes only a press on itself. The kit goes by what a row is, never
by its words.

**A row of your own takes only a press on itself until you say it is harmless,** with `careful: false`:

```js
controls.add(
  { id: "map", section: "play", label: "Show the map", careful: false, act: showMap }, // a press just beside it counts too
  { id: "ride", section: "play", label: "One more ride · 5 sats", act: ride },         // only a press on it
);
```

A row that pays, signs or sends says `careful: true` itself, so that nothing else can ever decide it.

**On a board of your own,** `carefulRow(row)` gives the kit's answer for a row, by its own `careful` and its `id`. Asked with only a label
it always answers true, as no words say what a row does: decide it yourself there, or pass the row's own `careful`.

The same goes for a button on a sheet you draw yourself (`WorldSheet`, `ConsolePanel`; give each its `label`, and `off: true`
where it does nothing now) and for a crossing card's buttons (`careful: false` on "Back"). In the chat, a suggested answer's
"Send it" and the links people wrote take only a press on themselves. Before kit 0.180.0 the kit guessed by a row's first word.

**A board that people read, in a headset.** The first time somebody is in a
headset, one line tells them where the menu is, and everything else the kit
says comes up in the same place, low ahead of their eyes. That is also where a
lectern or a search panel close by is read. Name yours, and nothing said
covers it:

```ts
const xrConsole = createConsole(controls, { renderer, rig, reading: () => [lectern.group, searchPanel.mesh] });
```

A board counts within 2.5 m, in the middle of the view or where the line would
hang, while it is drawn. While somebody reads one, every line comes at once, as
ever, but over the board's top edge; under a board too tall to look up over. A
wall of text that fills the view has it on the board, as high as is
comfortable. The line about the menu waits as well: until no board has been in
the way for half a second, or for half a minute at most. The kit's panels,
keyboard, library, crossing card and the panel of a talk count by themselves.

A hidden object doesn't count. Where many boards are drawn as one mesh, don't
name the mesh: its box is the whole place. Name a `readingPlace(width, height)`
(`nswp-sdk/three`) for each instead, in metres. Put it where the board is and
turned as it is, in the scene. It is never drawn, and dozens are fine:

```ts
const place = readingPlace(1.2, 0.8);
place.position.copy(board.at);
place.quaternion.copy(board.turn);
scene.add(place);
const stop = kit.readable(place); // or return it from `reading`
```

A world on our own page has its signs (`kit.sign`) counted, and names any other
board with `kit.readable(board)`; a scene made from the template, with
`ctx.readable(board)`. Both return how to stop.

**Both hands pointing: one lit, the lead hand's.** A page that walks its
controllers each frame and keeps the last one's target lights the right hand's
row while the left presses another. Ask `createLeadHand()` (from `nswp-sdk`)
which hand to aim with first: the one that last pressed (`lead.pressed(i)` on
`selectstart`), or the other once it is clearly moved, more than 10° or 8 cm
within half a second, at most once a second (`LEAD_HAND`; an arm that only
sways never takes it, nor does walking or turning with a stick). Each
frame, `lead.order(poses, seconds)` gives the hands lead first; light the
first target found (a menu row, a panel, a door, the floor) and nothing from
the other hand. "Nothing" includes the floor: a hanging hand points there, and may lead. `createMenuAim` (above)
sees to all of that by itself. Our worlds' page does (`state.aimLit` says what, for trials:
`trials/two-hands-aim.mjs`); the template's takes it with the release after.

## Adding to it

| To add | Do this |
|---|---|
| A button | `controls.add({ id, label, icon, section, act })`. Add `hotbar: true` to keep it at hand, `on: () => boolean` if it is on or off |
| A section | `controls.addSection({ id, label, icon, note })`. The note is where to say what a visitor should know first |
| Words for a moment | `controls.say("Saved")`. Said again while it is still up, it stands once and stays longer. Longer words: `controls.say("You are in the room", "Others here can see you…")`, one line with **More** beside it that shows the rest in place, so the menu's strip stays one line and a tab's rows are never pushed out of sight (at most 200 and 300 characters; a client above carries both). In a headset the said line ends in **More** too: a ray and the trigger on that word show the rest in place, with the menu put away or open. The line may end in its own mark or not: shown whole, the kit adds ". " only where it has none (`sayWhole(text, more)`, from `@nswp/sdk/ui`, joins them so for a client drawing its own words). A line that stops being true before it has gone is taken back by its own words, `controls.unsay("Saved")`, wherever it is up |
| What is being pointed at | `controls.setTarget("World B, at example.org")` |
| Still loading, though they are in | `controls.setLoading({ fraction: 0.4, words: "Loading the arena" })`, and `controls.setLoading(null)` when it is done. Plain text, at most 80 characters; nothing is held up by it |
| How far something is | `controls.add({ id, section, kind: "line", label: "Saving your world", progress: () => done / all, act() {} })`: 0 to 1, or `null` while it goes on and nobody knows how far. A bar under the words, at a desk, on a phone, in the headset, and in the menu of a client above. It is only to be seen: no arrows, no knob, nothing to press, point at or reach with the keyboard, and a screen reader hears it as progress. With `null` a light goes along the bar; for someone who asked for less motion it is short dashes along the whole bar, standing still, so that it never looks done. The menu reads it again by itself while it is open, about twice a second. Let the words say what is going on: a kit from before this shows them alone. Don't use a slider for it, which looks as if it could be moved |
| An icon | One line of SVG path data in `packages/sdk/src/ui/icons.ts`. Both renderers draw from it. The names a row's `icon` may be: `home`, `turn`, `room`, `leave`, `mic`, `micOff`, `list`, `vr`, `exit`, `look`, `help`, `menu`, `door`, `link`, `save`, `play`, `pause`, `next`, `previous`, `rewind`, `forward`, `shuffle`, `repeat`, `music`, `pin`, `step`, `size`, `full`, `motion`, `check`, `camera`, `selfie`, `record`, `panel`, `note`, `sound`, `soundOff`, `you`, `close`, `key`, `chat`, `people`, `bag`, `trophy`, `tip`, `invite`, `sit`, `stand`, `coin`, and for sculpting, `raise` (a mound with a plus: ground made) and `dig` (a shovel: ground taken away) |
| A new kind of control | A `kind` in `ui/model.ts`, and one drawing function for it in `ui/hud.ts` and in `console.ts`. `"swatch"`, a choice of colour, is the worked example. `"tile"` is a thing with a picture of itself (`picture`), laid out side by side with its neighbours: what is in a bag. Rows are drawn in the order they were added, and swatches or tiles that come together are one strip or one grid, where they were put `"line"` is something to read and not to press: an icon, a whole sentence (`label`) and whether it is so (`on`); `run` refuses it, it is never focused or on the hotbar, and the console wraps it whole. A door's details list what its world offers as lines (`door-controls.ts`). |
| Something about a tile at a glance | `mark` (an icon from the console's own set, drawn small in the tile's corner) and `faint` (drawn greyed, and still pressable). The Bag gives its items the bag mark when they are in the visitor's bag or hand, and draws an item offered here faint: grey means not theirs yet, never unavailable |
| The menu as a file of your own build | `const { mountMenu, portHere } = await import("nswp-sdk/menu")`, then `mountMenu(portHere(controls))`, and take `createControls` from `nswp-sdk/three`, not `nswp-sdk/ui` (which carries the menu with it). The menu is then fetched apart from your first file. `mountHud(controls)` is the same thing under its old name, in one file |

## People and the camera

Two sections come with the kit and need no account.

**People** lists who else is in the room, each in the colour of their own
light. Selecting one stands a column of light over them for a few seconds, so
they can be found in a crowd. `addRoomControls` fills it.

**Arriving in the room** (protocol/06-rooms.md, "Arriving in the room"): a
visitor is in the world's open room as soon as they arrive, seen, their
microphone off and one press away, and is told so at once, unless they turned
"Arrive unseen" on (`unseen` in the settings that travel; the Room tab's
switch `room-arrive-unseen`, `unseenSwitch` from `nswp-sdk/menu`, the client's
own where a client draws the menu). Under a client its first word is waited for
before deciding. A world that is one visitor's alone says
`addRoomControls(controls, presence, { arrive: "asked" })`: then nobody joins
until they press Join. A visitor holding an invitation to a private room is
asked about it, as before, and one who pressed Leave in this tab stays out of
the room there, a refresh included. In a private room, or with an invitation to
one, the Room tab has "Join everyone here" (`room-everyone`) beside Join: the
open room from then on, the private one out of the address, their microphone
off. Leave alone keeps the invitation. A row of your own with that id takes its
place.

**Signing in or out while in the room** changes who the room sees, so the
room is left and joined again as whoever signs for them now: the same room,
open or private, screens they were watching let go, their microphone turned
on again if it was on, and they are told "The room sees you as Ada now." (or
"a guest", signing out). The kit does it by itself when the world's own
signer changes. A page that signs a visitor in or out itself without a reload,
as a client does in its own room, asks for it after each change with what
`addRoomControls` returns: `const room = addRoomControls(controls, presence);`
then `await room.rejoinAsSignedIn()`. It is true once joined again; false,
doing nothing, where they are in no room or one is being joined or left
already; false too where joining again didn't work, and they are told so. A
microphone the browser doesn't give back is said, one press away. Don't
copy the steps: they change with the room. Whoever they had chosen in People is
chosen again once in sight, and who the room sees isn't said over what came of
a press they signed in for (`signInFirst`).

**Going from one room to another** is one call, `presence.join(name)`: it leaves
the room they are in by itself. Don't call `presence.leave()` first: `leave`
means they are in no room, so Mic and Chat go from the bar. While the join is on
its way `presence.joining` is true, and the bar's keys keep their places and
numbers; Mic and Chat are dimmed, and pressed they say the room is still being
joined. Where the join fails, they go. Nothing for a page to do.

**Arriving still in the room** (protocol/02-doors.md, "Staying joined"):
given the arrival (`addRoomControls(controls, presence, { arrived: context })`),
a visitor who came joined is in the open room at once, and told so. Their
microphone is offered one press away, never opened on the arrival's word. It
is opened without a press only on their own client's word, said in its first
word over the menu's port (`room: { joined: true, mic: true }`), from a
client this page names itself (`namedHere`: its default Airlock's site, its
signer's, or one in `configure({ trustedClients })`), by the origin the
browser gives the word. Never by what the arrival says: a link writes that.
The world waits for that word up to `CLIENT_WORD_MS`
(1.5 s) while it draws, then asks the browser, shows the microphone on, and
says so. A client says it with `portBelow(frame, { room: (place) => … })`:
its own record for the place, asked once for each page that speaks the
menu, never a link's word. `place` is `{ origin, path }`: the page's origin
as the browser gave it with its `here`, and the path its `here` said (`at`),
so a client can tell its own pages (its Airlock) from a world's. Return
`{ joined: true, mic: true }` or null; anything else is said as nothing.

**The first press of Mic in a frame not lent the microphone** (protocol/02-doors.md,
"Staying joined"): the room's Mic row asks the client (`mic: "wanted"`) where
the browser says the frame may not have it, and a client has the menu. On the
client's `again` the world keeps the room with the microphone on and loads
again, keeping where they stood (`createStay`), and the microphone is open on
the new page with no second press; on `no` it says the page it is shown in
didn't lend it. A client answers with `portBelow(frame, { mic: { lent, lend } })`:
`lent()` says whether the frame's `allow` names the microphone now; `lend()`
names it there (the client owns its frame's attributes), turns its own switch
on and keeps its own record. The kit calls `lend()` only for the visitor's
own press, in the client's menu or bar, on the world's microphone row
(`MIC_ROW`, `room-mic`, drawn in the client's own words, and drawn off
wherever `lent()` says the frame hasn't the microphone, whatever the world
says), within
`MIC_PRESS_MS` (3 s), once, with the client's page still active from it. A
press anywhere in the frame makes the client's page active too, so activation
alone would lend it after any press. A world can ask whenever it likes, and
is answered `no` for anything else, as for a press on its own console in a
headset, which the client can't see. Left out, every ask is answered `no`.

**Your look goes with you** (protocol/05-looks.md): `arrival.look()` and
`arrival.avatar()` are how the visitor is seen. At the top of a tab only an
Airlock's arrival sets or clears them, and a reload or a link inside the
world keeps them. Under a client, its first word rules on every load: the
kit waits for it up to `CLIENT_WORD_MS` (1.5 s), only for the look, believes
it only from a client the page names (`namedHere`), and takes the Airlock
arrival's look where no word comes in time. A word that comes later still
wins: `arrival.onLook(fn)` tells you, and a presence given
`onLookChange: (fn) => arrival.onLook(fn)` tells the room again. A client
says it with `portBelow(frame, { look: (place) => ({ look, avatar }) })`, or
`{ look: null }` for plain, or undefined to say nothing. The banner is on the
visitor's pass, and is there wherever the pass is.

**A world's rows, marked as the world's** (protocol/02-doors.md, "The client has the menu"): where a client draws the
menu over a world (`portBelow`, `mergeView`), every row and key the world described carries `world`, its name, and the
menu draws it in a look of its own (a broken edge, its name in italics on the bar) and says the name with its words to a
screen reader ("Pay, from the Gallery"): in a tab both fill, a tab of the world's own, on the bar, in hand, and on a
card. The client's own keys come first on the bar and the world's after them behind a line; in the Bag, what is in hand
comes after the client's own rows. Nothing to add in a world: its rows are marked by whoever draws them.

**A tab the client lends** (protocol/02-doors.md, "A tab the client lends"): in a headset only the world draws, so a
client may lend one of its own tabs to the world in its frame, which draws it in its own menu. The client says which,
and to which page: `below.lendTab("agents", { from, letters })` lends that tab of `from` (the port's own controls unless
said), with the conversation it has up where `letters()` says it is the tab's; `below.lendTab(null)` takes it back. It
is lent to the page in the frame now and to no other: lend again for each page that may have it. Its rows are said with
their ids, and a press comes back only for an id last lent, as its kind allows; anything else is refused. The world
can read and press whatever is lent, so lend only to a world trusted as the visitor's own. Nothing to add in a world:
`portAbove` draws a lent tab after its own (ids begin `lent:`), sends presses up, and never describes it back.

**Camera** takes a picture of what the visitor sees, a selfie, or a clip of up
to thirty seconds, and saves it to their device. Nothing is sent anywhere.
`addCameraControls` adds it.

- A picture is the scene drawn once more into a file, so the HUD is never in
  it. Pass `hide` for things in the scene that shouldn't be either.
- A selfie is taken from a camera held out in front of the visitor, with their
  own figure put in for the moment.
- A clip records the page's canvas: picture only, no sound. It isn't offered
  inside a headset, where the page's canvas isn't what is drawn.
- Inside a headset a save can't be shown, so pictures are kept and offered
  under **Save** once the visitor is out.
- **Recording is said out loud.** While a clip is being recorded the others in
  the room see a red light over the recorder, their name in the People list
  says so, and each is told once. A single picture gives no notice.

A world with a camera of its own can use the pieces directly: `takePicture`,
`takeSelfie` and `recordClip`.

## Hands in a headset

`createXrInput` is the kit's part for whatever a visitor is holding:
controllers of any make, or their own tracked hands. It adds to pointing and
selecting and never replaces it.

```js
import { createXrInput } from "nswp-sdk/three";

const input = createXrInput({
  renderer, scene, rig, camera, controls,
  canStand: (x, z) => insideMyWorld(x, z),
  stepFrom: (slot) => stepWhere(controllers[slot]),   // the same step a select on the floor makes
  onMenu: () => xrConsole.setOpen(!xrConsole.open),
});
// each frame:           input.update(dt)
// in your select handler: if (input.claimed(slot)) return;   // that pinch picked something up
input.grabbable(mesh, { release: "return" });
```

**The ring where a hand can take a thing** comes by itself for everything given to `grabbable`: open and faint when a hand
is within 35 cm of the place to hold, closed and bright, with one light buzz, where a squeeze takes the thing, and gone
once it is held. Each hand has one at most, on what that hand would take. What a thing can say for itself:

| Option | What it does |
|---|---|
| `grips` | The places to hold, in the thing's own space, before its scale. The ring sits on the nearest. Left out, it goes round the middle of a small thing, and lies on the nearest side of a large one |
| `may(slot)` | `true`, or why not in a few plain words ("Someone else has it."). A no shows no ring, and a squeeze there takes nothing and says the reason; `""` says nothing. Asked every frame a hand is near, so keep it cheap |
| `farReach` | How far from the eyes, in metres, it may be taken by pointing. Left out, 6 m from the hand |
| `mark: false` | No ring, for a game that hides what can be taken |

Tell `createXrInput` when nothing should show with `quiet(slot)`: a round is on, or that hand holds something of your own.
If your page draws the pointer's line, leave it out for a hand where `input.marking(slot)` is true.

**Something the world moves itself**, such as a physics body, takes `attach: false`. The kit never moves it or puts it in the
hand. While it is held, `onCarry(slot, { middle, at, turn })` says each frame where it would be, for your physics to pull
it there: the middle of the box round it, its own position, and its turn, all in the scene's space (world space). If your
thing sits in a group that is moved or turned, convert them. `onRelease(slot, thrown)` says how it was let go, and the flight is yours. To let go of it yourself, because
something got in the way, call `input.letGo(mesh)`. **That is never a throw**, even from a hand in mid-swing: the thing just
drops. `onRelease` gets a throw of nought (`thrown.speed` is 0), and with `release: "throw"` the kit lets it fall where it is.
The hand takes nothing again until it is opened and squeezed once more.

**Something that comes and goes**, such as a crate that breaks: `grabbable` returns a function that takes it back. Held just
then, the hand is free at once, the ring goes, and `onRelease` is called with a throw of nought. The kit leaves the thing
where it is and moves it no more, also one that was flying. Taking it back twice is no error. A world built on our page has both without the input: `kit.grabbable`
returns the same function, also for a thing given before the headset's input is there, and `kit.letGo(mesh)` lets go; in a scene made from the template,
`ctx.grabbable` and `ctx.letGo(mesh)`. In a page of your own, `createEarlyGrabs()` does that: hand its `grabbable` and `letGo` to your world's code, and call
`begin(input)` once you have made the input.

```js
input.grabbable(crate, {
  attach: false,
  farReach: 3.2,
  may: () => heldBySomeoneElse(crate) ? "Someone else has it." : true,
  onCarry: (slot, to) => blocked(to.middle) ? input.letGo(crate) : physics.pull(crate, to.middle),
  onRelease: (slot, thrown) => physics.let(crate, thrown.velocity),
});
```

**Solid things** (docs/plans/seats.md): a bench, a plinth or a model of your own that
nobody should walk through goes in one list, which your `canStand` asks. The kit's
pieces hand back their footprints where you placed them, and a bench its seat:

```js
import { addBench, createSolids, createSeats } from "nswp-sdk/home";

const solids = createSolids();
const seats = createSeats();
const bench = addBench(builder.at([4.4, 0, 4.4], -90), soft); // { footprint, seat }
solids.add(bench.footprint);
seats.add(bench.seat);                       // a seat for two: where one may sit
solids.add({ at: [0, -3], w: 2, d: 0.6, facing: 0, height: 1.1 }); // a pew of your own
const canStand = (x, z) => insideMyWorld(x, z) && !solids.blocks(x, z);
const input = createXrInput({ /* … */ canStand, canFlyThrough: (x, z, y) => insideMyWorld(x, z) && !solids.blocks(x, z, { y, pad: 0 }) });
```

A footprint is `{ at: [x, z], w, d, facing, height }`: its middle on the floor, its size
across (`w`) and back to front (`d`) before it is turned, `facing` in degrees (0
toward +z, 90 toward +x) and its height, the agents' playground's own words.
`blocks` keeps a person's width (`BODY_RADIUS`, 0.2 m) off each thing; given a
height, only what is taller blocks, so a thrown ball goes over a bench. In our
worlds' page it is `kit.solid(footprint)` and `kit.seat(seat)`.

**A bench in one line** (docs/plans/seats.md, part 4): `addBench(builder, soft, {
length })` is any length across, 1.4 m left out (two places), kept to 0.6 to
12 m; its slats, its line of light and its legs follow it, with another pair of
legs under the middle every 1.6 m. Its seat seats one person for every 0.6 m
(`SEAT_PLACE`: 1.8 m seats three, 2.4 m four). In our worlds' page,
`kit.bench([x, 0, z], { facing, length, says })` draws it, makes it solid and
makes its seat, and hands back `{ footprint, seat }`. A home layout's pieces come
the same way: `createHome(layout)` hands back `solids` (each bench, table, lamp,
plant and plinth's footprint) and `seats` (each bench's), in the home's own frame,
for the page that draws it to make solid and seated where it puts the home.

**Sitting** (docs/plans/seats.md, part 3): in our worlds' page, `kit.seat(seat, {
says, onSit, onStand })` is one press to take, in every way of playing:

- A click, a tap or a headset's trigger on the seat, or its row on the bar
  while a free one is within `SEAT_NEAR_M` (3 m): "Sit down", or your own
  `says` ("Sit on the bench", "Sit in the third pew"), for the keys and a
  screen reader too.
- From afar they are walked to its front, from its sitting side only (round
  its nearer end from behind, never through it: `routeTo`); in a headset, a
  jump there. Then the view fades and they are on the nearest free place,
  facing out. A place someone's head is within `SEAT_TAKEN_M` of is taken: the
  next one along is offered, and a seat with none free says "Someone is
  sitting there".
- Seated at a desk or on a phone, the view is a crouch's lower (0.45 m); in a
  headset it is their own head's. Everyone in the room sees them seated on the
  seat, at its height (their size says `sitting`; each page draws a seated
  Docent on a seat of its own world's, with no small seat of its own).
- "Stand up" leads the bar while seated; any walk stands them too (a key, a
  stick, a tap or a step on the floor, or walking off it in their own room
  in a headset). They stand just in front of it, facing as they sat.
- `onSit` and `onStand` are told as they do: a pew that starts the choir.
  The pieces of it are `seating.ts` in `nswp-sdk/home` (`placesOf`,
  `freePlace`, `routeTo`, `frontOf`).

| A visitor does this | And this happens |
|---|---|
| Flicks a stick left or right | Turns 30° at once. Held, it turns once |
| Pushes a stick forward, points at the floor, lets go | Steps there, as a select would |
| Pulls a stick back | One step back |
| Squeezes the grip on a thing, or pinches it with tracked fingers | Picks it up. Lets go, and it stays, goes home, or flies as thrown |
| Swings a thing into a shape of the world (`strikes: true`) | A strike: `onStrike(slot, met, { at, speed, velocity })`, at least 1 m/s where it met, one on one thing per 0.3 s, no help. A slower push is a touch, and nothing |
| Holds a thing across the front of their body (`blocks: true`) | A block: `onBlock(slot, true)` as it begins, `false` as it ends (its length within 30° of straight across, its middle a forearm in front, below the eyes) |
| Swings a thing and opens the hand (`release: "throw"`) | It leaves with the hand's own speed and way over its last tenth of a second, spinning as the wrist turned, falls, and rests on the floor. No help: it goes where the hand sent it. `onRelease(slot, thrown)` is told the throw either way, for a game's own physics |
| Points a hand at something its trigger would act on now, in a headset: the menu, a keyboard, a panel, a card, a sign or seat in reach, a person, a door in reach | A short white line from the controller's tip, fading out after 28 cm, and a dot on the thing, 0.9° across to the eye however far it is: a small bright middle in a see-through disc, so that a word under it can be read. Only from the hand that leads. Nothing over the floor, on what is out of reach, on the world behind an open menu, while they move faster than 0.6 m a second, or from a hand whose trigger is the held thing's (`createPressPointer`, `pointsTo`, `PRESS_POINTER`, from `nswp-sdk/three`) |
| Points a hand at an open menu, a keyboard or a card, or near it, in a headset | On a button: it is lit, with a white line round it and a light over it (`SHEET_LOOK.aimed`; the menu's own colour only ever says what is open or on), the dot is large and see-through, and the hand feels one light tick as it arrives. On an empty place: a smaller, plain dot, 0.6° across. Up to 15° outside the menu's edge: the line, faint, along the hand, and the same plain dot on the edge nearest to where it points, so it shows which way to go; not from the hand that wears the menu. A press up to 1.5° beside a button is that button's, where no other is as near, and what is lit is what is pressed. Never one that pays, signs, sends, allows, deletes, leaves or the like (`careful`, above): only a press on the row itself is one. With nothing open, none of this (`createMenuAim`, `MENU_AIM`, from `nswp-sdk/three`) |
| Brings a hand within 35 cm of a thing that can be taken | A soft ring round the place to hold, in the world's accent. Where a squeeze takes the thing, it is smaller, bright and filled, with one light buzz. One for each hand, on what that hand would take; no line and dot from that hand meanwhile. None on what may not be taken, what the other hand holds, while a menu is open, or while they move faster than 0.6 m a second (`GRAB_MARK`, from `nswp-sdk/three`) |
| Points at a thing across the room and squeezes | It comes to their hand |
| Squeezes the free hand's grip on the item the other hand holds, or pinches it with a free bare hand | Takes it into that hand, by that hand's grip (mirrored), in the same frame: nothing is dropped between, and the first hand opens with its controller drawn again. The tag, the trigger and B or Y follow it (Y on the left). Within `SWAP_REACH` (6 cm) of the thing, from the grip, or for a bare hand from where it pinches (between the thumb's and index's tips, `ownGrips.pinchAt`); farther off it takes nothing of it. A bare hand's pinch is its select too: the pinch that took it is no press of what that hand points at (`input.claimed(slot)`, which a page already asks before a select presses anything), and the next pinch is. Everywhere else it is the Bag tab's "Swap hands" press (`presence.swapHands`). The room is told (`hand:left`, NSWP-06), and others see it move to that hand of the holder's Docent |
| Presses B or Y | The world's: no controller button opens the console. On a free hand it is `onUpper(slot)` (`createXrInput`), for the world to use. While a hand holds something with a second press, that hand's B or Y is the press (Reload). A tag over the holding hand says so ("Trigger Fire", "B Reload"; Y on the left) for a few seconds when the thing is taken up, and again while the thumb rests on B or Y (`held-tag.ts`), and the console's bar leads with Fire and Reload while it is held |
| Turns a hand palm up, or a wrist toward the eyes as to read a watch, and holds it a moment (a controller, or a bare hand) | The arch, a watch face, and the world's own tile if it has one, lie flat on the face of that forearm the eyes see. The other hand's trigger or pinch on the arch opens BitPortal's menu lying flat beside the forearm in its plane, 0.26 of its size, its bar along the forearm's upper edge as seen and its words upright, turning with the arm and never toward the eyes (`armPlace`, arm-up.ts), and on the side toward the hand that presses slid toward the arm's own hand, so that its bar is not before the arch (`FOREARM.aside`, settled as it opens); on the world's tile, the world's menu. Each tile is drawn 3.1 cm wide and can be pressed 4.5 cm wide (`ARM_TILE`). What the kit says while that menu is open lies below the tiles. The wrist turned away puts both away. A hand that holds or presses anything never brings it up, so aiming a held thing doesn't. The first time in a headset, one line says "Look at your wrist, as at a watch, or turn a hand palm up, to find your menu." It waits while they read a board and comes when they look away, or over the board after half a minute; somebody who opens the menu first never hears it (`reading`, below). Nothing else of the menu floats in front of the visitor, but where no hand is tracked at all: then the arch floats low in front. Pressed in a session's first seconds (`ARM_MENU.waitS`), or once a hand or controller has been seen, the menu opens at the arm's size, `ARM_MENU.ahead` in front, and goes on to the forearm when one turns up: the hands' poses come a moment after a crossing, and it was full size a metre ahead until 2026-12-16. With no hand or controller past that, it is the floating menu, full size |
| Reaches with one hand for the other's wrist, however that arm is turned | The arch is there, on whichever of the forearm's four sides the eyes see (with the thumb up the two broad ones both stand edge-on: `armPlace`, `allRound`), a tenth of a second after the hand is within 45 cm of it and its ray within 15° of its edge (`ARM_POINT`, arm-up.ts; the 15° are `MENU_AIM.near`), and the line and dot lead to it as to an open menu. Opened like this, the menu stays while that arm is near and in view, turned up or not. The hand gone, the arch goes after half a second; it is held on to out to 60 cm and 25°, so it doesn't flicker. Turned up meanwhile, the row above takes over. Never by accident: not from a hand that holds something, nor to one that does (two hands on a rifle point along each other's wrists all the time), not from a hand that presses or pushes its stick, and never from the arm that has it to the other. A trigger already down as it comes doesn't press it. A page wires nothing: what the kit put in a hand it knows (hand-holds.ts); a hand busy with something the page itself drew there is said with `createConsole`'s `busy`. The same with bare hands, and in another engine's world whose pads say their `ray` (engine script 34) |
| Has something open the menu while no wrist is up (`controls.signal("show:<tab>")`, or the console's `setOpen(true)`) | It waits at the wrist, never in the air: a line says "It's on your wrist.", and as a wrist comes up the menu is there on that tab, with no press on the arch. The line comes before whatever is being said, and that is back afterwards for the time it had left. After 20 seconds nothing waits (`ON_THE_WRIST`). With a wrist up it is on that arm at once and nothing is said. Bare hands at rest, which a headset doesn't see, count as there. Without any hand or controller it opens in front of the eyes. The kit's own first-time note about moving still floats up by itself. A page that means "in front of them" says `setOpen(true, "here")`. A menu open in front of them stays there as they put the controllers down; a bare hand takes it onto its arm with the palm turned up, not by pointing |
| Holds the trigger on the menu that is on their arm | The menu stands still until it is let go, a second at the most, so a button doesn't slide away under the press |
| Has the menu on an arm the headset loses (the other hand over it, a controller put down) | The menu keeps its place for half a second, then it is put away, as with an arm that goes down |

- **Any controller.** WebXR gives every tracked controller the same layout, so
  nothing here knows a make or a model. A wand with a touchpad and no stick
  uses the touchpad, counted only while it is clicked. With one stick, that
  stick turns and steps.
- **Smooth, with steps one press away.** The default is the intense way: one
  stick walks and the other turns, smoothly (the owner, 2026-12-11). The first
  time in a headset the menu comes up at a note saying so, with **Move in steps
  instead** and **Keep moving smoothly**; it goes by itself after 15 seconds
  (once they have pressed or scrolled anything in that menu, it stays until
  they put it away)
  (`MOVE_NOTE`). Under **Moving** a visitor can go back to steps, change how far
  a turn goes, swap which hand moves them, and keep or drop the darkened edge
  that goes with moving smoothly. Their choices are kept in their browser, for
  that site, and someone who chose before keeps their choice.
- **A buzz** in the hand on a turn, a step, a grab and a press, where the
  controller can. `input.pulse(slot, strength, ms)` sends one.
- **What is drawn.** A plain controller in the kit's own style, the same for
  every make, with lights that answer the trigger and the grip; and a tracked
  hand as its joints. Nothing is downloaded, so no request says which headset
  someone owns. A world with hands of its own passes `models: false`.
- **The kit's held hands, for a Quest's controllers:** pass `handsAt` with
  where your page serves the kit's hand files, copied from
  `packages/sdk/assets/hands/` beside it as its sounds are (the reference
  worlds use `"/hands/kit/"`). A Quest's controllers are then drawn as a
  see-through hand round a see-through controller's handle, as the owner posed
  it, whose fingers follow the trigger, grip and thumb; a thing
  held is put on the hand's palm by its own grip, so its grip is where the
  real handle is. About 620 KB, from your own site, fetched only for
  somebody in a headset: as they are carried in, once your place stands still
  in a headset's own browser, or else on the first Quest controller. Until
  the hands are there nothing is drawn, for a second at most, then the kit's
  own drawing. Left out, or for any other
  controller, the kit's own drawing is kept. The files' licence and where they
  come from go with them (`LICENSE-webxr-input-profiles.md`, `PROVENANCE.md`).
  The thumb touches and presses each control, and rides the stick
  (`held-thumb.ts`). With `thumb-lower-pressed`, `thumb-upper-pressed` and
  `thumb-stick-pressed` in the hand file it presses what it touches, in 40 ms and out in 60, and the button is drawn
  in just as far; a button that gives a number of its own is taken at its
  word. With `thumb-stick-ride` it rides the stick in the same frame, and
  presses it on top of that. That clip isn't played: its 25 keys, at 0 to 24
  seconds, are the thumb at 25 tilts, key `row * 5 + column`, from left to
  right (x from -1 to 1 by halves) and from forward to back (y the same), as
  that hand's own controller gives them; key 12 is `thumb-stick`. With any of
  the four a tilted stick counts as touched, a control pressed comes before
  one only touched, and going from one to another takes 90 ms. Each of them
  places and turns the same four bones as `thumb-stick`. The kit's files have
  all four; one of your own with none of them is still drawn, its thumb only
  touching.
  Each side is three draws for each eye: the hand, the controller's six parts
  as one mesh, and their edges as one set of lines, the parts still moving with
  their buttons: the graphics card puts each part where it is, so the script
  writes nothing again as they move (it was thirteen draws, 26 of a headset's
  50 an eye for the two). The controller's see-through shell is 800 triangles
  and its stick 200 (2,400 and 491 in the model it comes from, the most a
  surface moves 1.5 mm), each with the edges of its full shape, which the file
  carries: 3,782 triangles an eye fewer for the two, the same outline.
  While both controllers are shown, the two sides' controllers are drawn
  together (`held-pair.ts`): one mesh and one set of lines for both, each
  point where its own side would have put it, so the pair is four draws for
  each eye where it was six. Either side hidden (holding something, not
  tracked, or still having its programs made) draws itself, as before; so
  does each side until the pair's own program is made, at most
  `WARM.handsWithinMs` after both are first shown.
- **A world's own held things in the same hand.** A thing that isn't a Bag
  item (a world's own blaster) goes in the kit's held hand by its grip with
  one call from `nswp-sdk/three`: `holdInHand(thing, palm, how, side,
  points)`, where `palm` is `heldModelOn(grip)?.palm` (or `palmOnGrip(side)`
  on a controller's grip with no held hand), `how` is `howHeld(item)` or your
  own, and `points` the way the holding hand points. It turns the main hand's
  grip over for the left, aims a thing carried `aimed` along `points`, hangs
  anything else upright, and gives the grip used, for the hand to close round
  (`heldModelOn(grip)?.hold(...)`); its `closed` says whether it holds
  anything now, cheaply enough to ask each frame. `heldInPalm`, `heldTurn`,
  `mirroredGrip` and `palmOnGrip` are there too.
- **A world's own held thing, as a Bag item is.** `presence.holdOwn(thing,
  how, does)` does all of it for you: in a headset it puts the thing in the
  holding hand's palm by its grip each frame, aimed along that hand's ray, the
  hand closed round it (and closed again the frame it is found open while the
  thing is still in its palm, whatever opened it); the free hand's grip (or bare hand's pinch) on it takes
  it, as "Swap hands" in the Bag tab does at a desk and on a phone; the room is
  told which hand; the tag over the hand says its presses; and B (Y on the
  left) on the holding hand is its second press, the menu the free hand's.
  `does` is `{ use: "Fire", second: "Reload", onSecond, onSide }`: the words
  shown, what B does, and the side it went to (draw it on that side at a desk,
  where you still draw it). The first press stays yours, from the holding
  hand's trigger. The thing's origin is its foot, as an item's, for `how`
  (`howHeld({ size, colliders: [], carry, muzzle })`). `release()` on what it
  gives lets it go; a Bag item taken lets it go too, and `holdOwn` puts a Bag
  item away. `presence.holdsAnything`, `presence.heldDoes` and
  `presence.pressSecond()` answer for either. `createHeldTag` and
  `heldTagLines` are exported from `nswp-sdk/three` for a world that draws its
  own hand.
- **What is drawn never blocks pointing.** The visitor's own controller and
  fingers are skipped by rays, so they can't be "in the way" of a step.
- **Held things are local.** What a visitor picks up moves on their screen
  only. Others in a room don't see it move: rooms carry people, not objects.

The pure part, `actions.ts`, turns a gamepad into intent and has no three.js in
it: `readPad`, `Locomotion`, `Comfort`. Use it alone in a world that draws and
moves things its own way.

### While the headset's own keyboard or menu is up

A headset's own keyboard or menu, or a browser's panel, leaves the session running and marks it `visible-blurred`. The
kit goes on drawing the world, with its sound, voices and people. Until the session is `visible` again, what a hand does
is meant for what is in front of the world, so:

- no trigger, grip, stick or button reaches the world, and a press begun on the keyboard and let go in the world
  presses nothing;
- a thing in the hand stays held, whether the browser leaves the controllers or takes them away and gives them back. If
  the hand has let its grip go meanwhile, the next grip let go lets the thing go;
- nothing ends the session or opens a door because of it.

The kit's own controls do this for every session they begin. A page that starts its own session says
`keepHandsOff(session)` before `renderer.xr.setSession(session)`, and asks `handsOff(session)` before it reads a pad
itself (both in `nswp-sdk/three`).

## Panels

A panel is a flat thing a visitor hangs in the air: a note, a picture or a
video, in a frame with a bar along its top.

```js
import { addPanelControls, createPanels } from "nswp-sdk/three";

const panels = createPanels({ scene, camera, accent, input, keep: "my-site:panels" });
panels.open({ kind: "note", title: "Read me", text: "Welcome." }, { keep: false });   // the world's own
addPanelControls(controls, panels, { presenting: () => renderer.xr.isPresenting, kept: true });
// each frame:   panels.update(t, dt)
// with a ray:   const hit = panels.pick(raycaster); panels.aim(hit);
// on select:    if (hit) panels.press(hit);
// flat screen:  pointerdown -> if (panels.pointer("down", raycaster)) the panel has the drag
//               pointermove -> panels.pointer("move", raycaster);  pointerup -> panels.pointer("up", raycaster)
```

| A visitor does this | And this happens |
|---|---|
| Drags the bar with a mouse or a finger | The panel follows, and turns to face them |
| Squeezes a grip on the bar, or pinches it | The same, in a headset. From across a room it stays at arm's length and moves from there |
| Selects **−** or **+** | It gets smaller or larger |
| Selects **×** | It is put away |
| Selects a video, or its play button | It plays or pauses |

- **What a panel shows is drawn by the kit:** words it lays out, a picture or
  video the page may load, or a file the visitor chose from their own device.
  It is never another website. No page can draw one into a 3D scene; a browser
  that could is a different thing ([`browser/spec.md`](../browser/spec.md)).
- **Kept, where the page asks.** With `keep`, a visitor's panels are stored
  in their browser, for that site, and hang where they left them next visit.
  A file they chose is kept there too, up to 64 MB. Nothing is sent anywhere.
- **A world's own panels** are opened with `keep: false`. They are there for
  every visitor and belong to none of them.
- **Loading tells.** A picture or video from another site tells that site who
  is looking. The kit loads whatever the page's own rules allow, and the
  reference sites allow only their own files and the visitor's.
- **Writing works in a headset.** The kit draws a keyboard in the scene
  (below), so "Write a note" is offered everywhere.
- **The device's own files are shown by the browser,** as a flat window, so
  "Hang a picture or video from this device" is offered outside a headset.
  Inside one, the visitor chooses from their library (below).
- **A panel is in the way of what is behind it,** like any solid thing: a
  select on a panel is not a step onto the floor past it.
- **Yours only.** Others in a room don't see a visitor's panels.

`panel-store.ts` is the part with no three.js in it: what may be kept, where a
new panel goes, how a note is wrapped.

### See-through, and pinned in the view

Every panel's bar has two more buttons beside − + ✕.

```js
panel.setLook({ opacity: 1, dark: 0.08 });   // dark parts gone: letters hanging in the air
panel.setPinned(true);                        // it comes along, where it now sits in the view
```

- **How see-through.** `opacity` is the whole panel. `dark` is how much of
  its dark parts is left, so a dark panel can let the world through between
  its bright parts. The button goes round four looks (`PANEL_LOOKS`).
- **Pinned.** On a flat screen a pinned panel keeps its place on the screen.
  In a headset it does not: something glued to the eyes is tiring and makes
  people ill. It stays put while the visitor looks about, so it can be read,
  and comes round when they have turned or moved well away.
- Both are kept with the panel.

### Staying put through a refresh

```js
const stay = createStay();
const stood = cameThroughADoor ? null : stay.before;   // { x, y?, z, yaw, headset } after a refresh, null on any arrival
// now and then, and on pagehide:  stay.keep({ x, y: floor, z, yaw, headset: renderer.xr.isPresenting })
```

`y` is the height of the floor they stood on: the rig's, without a jump, a
crouch or a seat on top. Their head is that floor and their own height above
it (in a headset, as it reads them), so keeping the floor keeps their head
where it was. An entrance may be higher than the main one, and a refresh
must not drop them to the main one's height. Kept by a page that says it;
left out, they are put on the world's own floor, as before.

Someone building a world refreshes it all day, and being sent back to the
entrance each time makes every change feel like starting again. It is kept
for the tab, and given back only when the page was refreshed. A refresh
always ends a headset session, which is the browser's rule: `headset` says
they were in one, so the way back in can be offered first and alone
(`addViewControls`' `arrived`).

A client that keeps a world in a frame can be refreshed too, and the browser
then calls the frame's page an ordinary arrival. Where the world is on the
client's own origin, the client says it, having asked the browser about
itself, just before it gives the frame its address:

```js
import { markReloaded } from "nswp-sdk/keep-open";   // light; also in nswp-sdk/three

if (thisPageWasReloaded) markReloaded("/");           // the path of the world about to be loaded in the frame
frame.src = "/";
```

The world's `wasRefreshed()` is then true, and everything that goes by it
follows: where they stood, the room they had joined, their terminals. The mark
counts for that path only, for a minute, and the first page of the kit's that
starts in a frame takes it away whether it was meant for it or not. So load no
other page of the kit's in a frame between the two lines.

### Speaking instead of typing

`panels.keyboard.voice` is one button's worth of speech: press to start,
press again to finish, and the words are typed. The drawn keyboard always has a
**Speak** key, in the same place. Where nothing can listen it is dim, and says so when it is pressed.

```js
panels.keyboard.voice.toggle({ onText: (words) => field.value += words, say: (line) => status.textContent = line });
panels.keyboard.voice.add(clipListener({ name: "my computer", stays: "yours", transcribe: (pcm, lang) => sendSomewhereOfTheirs(pcm, lang) }));
```

- **Who turns the sound into words is the whole question.** A visitor's own
  computer is preferred when one is connected
  ([`browser/bridge.md`](../browser/bridge.md)). Otherwise the browser's own
  recognition is used where it exists, on the device where the browser can.
- **Where the browser would send the sound away, the visitor is told first,**
  once, and a second press goes ahead.
- **Speaking never presses Enter.** Words come back as one line.
- **Nothing is said twice.** The kit records, and a listener only turns the sound into words, a stretch at each pause. Where one
  fails, the next gets the same sound from the end of the last settled words; where all do, the recording is kept in the page's
  memory, and pressing Speak tries again. It is gone once the words are there or the keyboard is closed.
- **The room doesn't hear them meanwhile,** and the keyboard says so. It hears them again as they finish, or as the
  keyboard closes, or as anything fails. `createPresence` sees to it for
  every voice on the page, one of your own from `createVoice` too.
- **The headset taken off, or its session over,** ends the recording as a press on Speak would, and the words still come. At a desk they may look at
  another page while they speak. The kit's keyboard knows its session; a voice of your own is told it:
  `createVoice({ session: () => renderer.xr.getSession() })`.
- **A listener of your own** is a `Listener` (`packages/sdk/src/listen.ts`): it takes 16-bit, one-channel sound at 16,000 a
  second. `clipListener` makes one of anything that turns a clip of up to 9 seconds into words, `""` where there are none. `stays` says where the sound goes:
  `"here"`, `"yours"` or `"away"`, tried in that order (`LISTEN_ORDER`), and one that sends it away only after the visitor's yes.
- **BitBrowser** can be such a listener on the headset, from the release that has it: the kit takes it up by itself, in a page that
  isn't in a frame.
- A browser's own recognition can't be handed a recording, so it is used where no listener can hear.
- Not every browser has it. `voice.source` is null where nothing can listen: that is when the key is dim.

### Pasting

The drawn keyboard has a **Paste** key wherever the browser lets a page ask
for the clipboard (`navigator.clipboard.readText`). Pressed, it types what is
there, in the headset, without ending the session. Where the browser says no
(it may ask first, or refuse a page in a headset), it hands over to the
headset's own keyboard where it has one, whose paste is the browser's own and
never seen by the page, and says so in place of its title (`PASTE_SAID`).
Where there is none, it says what every row that reads what was copied says
(`copiedRefused`): in a world shown inside another page, why, and to open the
world by its own address. An empty clipboard says so too.

### A keyboard in the headset

`panels.keyboard` is a keyboard the kit draws: its keys are pressed with a
select, like everything else, so it works on every headset.

```js
const text = await panels.keyboard.ask({ title: "A name for the room", maxLength: 48 });   // null if they gave up
```

In a world made from the template, a scene asks with `ctx.ask({ title, maxLength })`: the same keyboard in a headset, a
box on the page on a flat screen, one at a time, and `null` where they gave up, went through a door or took the headset
off. The console's own rows are written the same way.

- **A browser with a keyboard of its own hears of it:** where `nswp.can("keys")`, the kit calls `nswp.keys(true)` as its keys come into
  sight in a headset and `nswp.keys(false)` as they go, for whatever reason, and once more after a sleep. Nothing to do for a page.
- **Its keys are a file of their own,** fetched as the headset's session begins (`createPanels({ session })`, `keyboard-late.ts`), so a
  first visit doesn't carry them. Asked for sooner, the asking is kept and answered when they are here, and nothing is put up until
  then. After 0.6 s the menu's line says that the keyboard is loading. Where the file doesn't come it says so, the answer is `null`,
  and the next press fetches it again. A build that makes one file of everything has them in it.
- **For a field of the console it is the lower part of the console.** The keys are on the menu's own sheet, right under the
  field that was pressed, with the menu's colours and corners. The menu stays on the arm that wears it, at its own width,
  and the other hand types; while that hand's trigger is held the menu stands still. Another tab or row
  pressed meanwhile ends the writing and is then done. Only where no arm wears the menu does it come forward to be written in,
  66 cm from the eyes and square to them.
- **An arm lowered ends nothing.** The menu is out of sight, `xrConsole.lowered`, with `open` and `section` as they were, and
  `panels.keyboard.open` is false, so triggers and sticks are the world's. As an arm comes up it goes on in the same place.
- **A panel you draw in the console yourself asks on its own sheet** (`ConsolePanel`, a client's `localPanel`). Its `press` is
  given `ask` as a second argument:

  ```ts
  press(id, kit) {
    if (id !== "local:message") return open(id);
    void kit?.ask({ title: "Your message", value: draft, multiline: true, does: "Put it in", onText: (text) => (draft = text) })
      .then((answer) => { if (!answer) draft = before; });
  },
  room(height) { free = height; },   // what is left above the field, in the panel's own units; null: all of it again
  ```

  The panel keeps its size and its place, with the field and its keys over its lower part. Of one 1120 by 738 units about 240
  stay free with one line written, 165 with three or more: the field shows three lines and scrolls from there. Draw what matters there, by the number `room` gives you. It is still
  scrolled and pressed above the field.
  The answer is `{ text, by }`: `by: "done"` for the key that ends it, `by: "left"` for anything else (another thing pressed,
  another tab, the menu closed, `until` aborted, the headset taken off). Those words may be half a sentence: only `"done"` may
  send. `null` where they gave up on purpose. `onText` has had every word before, and a second field pressed begins only when
  the first has its answer. A panel that takes no second argument goes on as before.
- **A plain row whose press asks something** does it with `xrConsole.ask(o)`: the same question and answer, on the tab that is up.
  It is `null` at once, not a promise, while the console is put away: `xrConsole.ask(o) ?? panels.keyboard.ask(o)` asks in the
  room then, whose answer is the words alone.
- **What was typed and not sent waits in its field,** where that is safe. In the chat panel it waits for the room, for the feed
  or for the one conversation, each by itself; `controls.letters.attach({ key })` says which conversation it is, since two
  people can share a name, and without `key` it is forgotten when a conversation is put up again. A row says what it is about:
  `about: "search"`, or `about: () => sign.id` where it depends on what is chosen. It waits for that thing alone, and only while
  `holds` is as it was. A row that doesn't say opens with what it holds, every time. Whenever somebody signs in or out, all of
  it is forgotten.
- **The headset's session over, the keyboard is put away,** as Close puts it away, and takes no key at the desk. Words still
  being worked out are waited for first; nothing is sent. A scene that asked gets `null`.
- **Asked for by your scene, with no menu up, it is a sheet of its own** with the same look: your title, the field and the keys.
- It goes along as a stick walks or turns the visitor, and comes after them when they turn or step well away themselves. It
  is drawn over the room, so it is never behind a wall, and under the visitor's hands.
- Letters with a row of numbers, two more pages of signs and accented letters, shift (once for one capital, twice to stay), and
  a capital at the start of each sentence. There is a cursor: press in the words, or use the arrows.
- `does: "Search"` names the key that ends it, for `ask` and for a `kind: "field"` row. Left out, a row's own first word is
  taken where it is one like Search, Send or Save, and "Done" elsewhere.
- **The keys fit what is asked** where a row, or `ask`, says so with `fits`: `"number"` opens on a pad of large keys with the full stop
  and the minus, `"color"` on one with 0 to 9, A to F and #. `"plain"` is for an address, a key or a search: the letters, with no
  capital put in at the start. From a pad, ABC brings the letters. What is typed isn't checked: that stays the row's own to do.
- **The key under the hand as the trigger goes down is the one typed,** at once, whichever hand it is and wherever it dips
  to while it pulls. What ends the writing (Close, Done), and Speak, Paste, Clear and the headset's own keyboard, wait until the
  trigger is let go. A page has this through `createMenuAim`'s `down`, `up` and `drop`; one that calls `panels.press()` on
  `select` types as the trigger is let go, as before.
- **No place among the keys types nothing:** between two it is the nearer. Never one that ends the writing.
- Each hand has the menus' white light on its own key, brighter as it is pressed. Delete, and a terminal's arrows, go on while held.
- **A row that is typed into opens with what it holds** where it says so: `holds: () => sign.words` on a `kind: "field"` row.
  Cleared there and sent, that row's `act` is given `""`; a row that holds nothing is never sent empty words.
  It stays in the page: a client above is never told it.
- **A real keyboard types into it too,** and so does a paste. While it is up,
  nothing behind hears the keys: no walking, no shortcuts.
- **It is in front of everything.** Its keys are found by `panels.pick()` and
  pressed by `panels.press()`, with no wiring of their own. A world that has a
  console asks `panels.keyboard.pick()` before its console (`createMenuAim` does), and puts the console away while
  `panels.keyboard.open && !panels.keyboard.inMenu`. Pass `createConsole` your `ask` whole, `ask: (o) => panels.keyboard.ask(o)`:
  that is how the menu's own fields get their keys. A page that puts the console away for every keyboard still works: the
  keys then come up on a sheet of their own.
- **The headset's own keyboard,** where its browser offers one to a page, is
  one key away. It is the visitor's choice, because it has been tried on no
  headset here.

`keys.ts` is the part with no three.js in it: the layout, and what each press
does to the words.

For something that takes keys as they are typed, a terminal, the same
keyboard has a second mode: `panels.keyboard.live({ title, onKey, onClose })`.
It has Esc, Tab, Ctrl and the arrows, sends each key as it is pressed, and
stays up until it is put away. Ctrl is pressed first and the letter after,
because there is one pointer and not ten fingers. `term-keys.ts` is its part
with no three.js in it.

### A panel of the page's own

A `custom` panel shows a texture the page draws, and can hear about it:

```js
panels.open({ kind: "custom", title: "Scores", texture, aspect: 16 / 9,
  onPress: (x, y) => {},      // where on the picture, each from 0 to 1, y downwards
  buttons: () => [{ id: "week", x: 0.05, y: 0.8, w: 0.2, h: 0.12, careful: false }], // what can be pressed on it now, in the same measure
  onClose: () => {} });
```

**Name its buttons,** and the kit lights the one pointed at, by a hand or a mouse, and a hand's pointer finds it as it finds
a menu's: the larger dot and the light tick. A press still comes to `onPress`, with where. `buttons` is asked each time, so a
picture drawn anew needs nothing said. A button takes only a press on itself until it says `careful: false`; then a hand's
press just beside it counts too. Say that of one that only shows or changes something the same press puts back (another
page, another week). `off: true` is one that does nothing now. The world's details panel and the terminal's row of buttons are
named this way.

It is never kept between visits. The terminal panel (`nswp-sdk/terminal`,
[`browser/bridge.md`](../browser/bridge.md)) is one of these. That entry is
for a home: it needs the visitor's signer, which a world is never given.

### A library of the visitor's own

A page can't show the files on a visitor's device. What it can hold is what
they have already given it. `panels.library` keeps every picture and video
they hang, in their browser, and shows them on a board to choose from.

```js
panels.library.showing = true;                       // the board, in front of them
addCameraControls(controls, { ..., onCapture: (c) => void panels.library.add(c.blob, c.name) });
```

- Select one to hang it. **Remove one** turns the next select into removing:
  the file goes, and any panel showing it goes with it.
- With `onCapture`, every picture taken with the kit's camera goes into the
  library, so a picture taken in a headset can be hung without leaving it.
- Sixty files at most, 64 MB each, with a small picture of each to recognise
  it by. Kept for this site, in this browser. Nothing is sent anywhere.

## A hall of doors

`createDoorHall` (from `nswp-sdk/three`) lines a corridor with doorways that
come from whatever feeds it, a page at a time, for as far as the visitor
walks: a feed of worlds, a shop's own doors, a game's levels. It knows
nothing of feeds or search.

```ts
const hall = createDoorHall({
  feed: async (cursor) => ({ doors: [{ destination, label, why, picture, pictureNow }], next }),
  device: () => (inHeadset ? "headset" : onPhone ? "phone" : "desk"),
  look: "neon", // doorways as lit edges; "plain", the polished arch
});
scene.add(hall.group);
// each frame: hall.update(dt, head, camera), and your canStand asks hall.canStand(x, z)
```

- It costs the same however far they walk: what is far behind is taken
  away, at most `HALL_DOORS_MOST` doorways and `HALL_PICTURES_MOST`
  pictures standing at once.
- Give `update` your camera and the few pictures go to the doors in sight,
  nearest first. Doors stand at the sides, so on an upright phone the nearest
  ones are out of sight, and without a camera the doors ahead stay soft.
- Walking back and forth costs nothing more. A door's picture is checked
  with the browser's own hashing and decoded off the page's thread
  (`decodePanorama`), at `HALL_PICTURE_SIZE` (1024x512) whatever size its
  file is. All halls on a page share pictures by hash. They keep the last
  `HALL_PICTURES_KEPT` (eight) unused pictures. While any are in use, idle
  pictures can also fill unused desktop slots. With four showing on phones
  and headsets, twelve can wait for the return walk without another upload.
  When the last picture is released, only eight remain. The last
  `HALL_GATES_KEPT` doorways taken away are kept to stand again as they
  were. A door's tiles share their pictures with every door
  showing the same (`OFFER_TILES_KEPT` kept that none shows), and a
  doorway's sign is drawn once for all a page sets on it together.
- A door's picture loads as they near it only where your feeder cleared
  it (`pictureNow`). Otherwise its sign says "See where it leads", and it
  loads at that door's own press (`hall.seeWhereItLeads(gate)`): a
  stranger's server would see the visitor's address.
- A door's picture is asked at your page's own site always (your own copy
  of it, `/previews/<hash>.webp`, or a `blob:` your page made: the visitor
  is already loading your page from there), and anywhere else only at an
  https address on a public name and the default port (core
  `publicAddressProblem`, `mayFetchUnasked`), with no redirect followed and
  nothing of the visitor's sent. An address is read as the browser reads it,
  against your document's base address (your page's own, unless a `<base>`
  says otherwise): `//name/…`, or a relative one under a `<base>` on another
  site, goes to that site, and is held to the rule. An address with a name or
  password in it is refused, on your own site too. One that can't be had leaves the
  doorway as it stands. On your own machine (`isTryingHost`) local names
  and ports are asked too, as your worlds are served there. The same rule
  holds for a hall door's "Check this site" and a home frame's picture.
  `loadPicture` takes the same names, and still follows redirects.
- **A hall that gathers worlds says so** (`through`: `"search"`, `"feed"`,
  `"ranked"`, `"starter"`, `"shop"`, or `{ list: <its signer> }`), and then
  stands no door to a world whose own announcement (the door's
  `announcement`) says it is found only through doors (protocol/01-worlds.md,
  "Found only through doors"; `hallMayShow`). Left out, it is a hall of your
  own doors, or of the visitor's Saved Doors or history, and shows every door
  you hand it, save one that came only through a list another key signed
  (its `listedBy`). Core's `gathered(things, through, worldOf)` is the same
  rule for a feeder that filters before it hands doors over.
- It never ends in a blank wall: while a page is coming or failed, unlit
  arches and the kit's words; at the feed's end, a lit arch, "That's all
  for now". Those words are the kit's. Yours are a door's `label` and `why`,
  and, over the end arch, `endWords(doors)`: your words ("Search above" over
  a search hall nobody has searched yet), `null` for no sign, or `undefined`
  for the kit's own.
- **Every doorway is clear glass** (`surface: "glass"`, the default for every
  window since 2026-12-16: the owner, "Can we go back to our original doors
  360 images? I decided that i no longer like that shader over the door
  images"; docs/backlog/doors-clear-again.md). Its 360 picture is still and
  sharp, seen as through a doorway, as before 0.135.0. Before any picture it
  shows the door's own colour, still, and its picture fades up when it comes
  (`setPortalPicture`, `PORTAL_PICTURE_FADE_S`). A window made with no picture
  (`createPortalWindow(geometry, null, { field })`) is that colour alone.
  Water (`surface: "water"`: slow ripples, a shimmer, a glow at the edge,
  deeper water over a soft picture) is still there for a world that asks for
  it. The Cyberspace door (`createPortalGate`'s main door) is untouched.
- **Soft pictures as stand-ins** (a door's `soft`: its world's `pano-soft`,
  protocol/04-previews.md): every doorway standing shows its soft picture,
  clear, at a few kilobytes, fetched nearest first, while the full one
  loads. The full picture (`picture`) takes its place on the nearest few as
  the visitor nears (`sharpen: "near"`, the default since 2026-12-16; at most
  `HALL_PICTURES_MOST`: 8 at a desk, 4 on a phone or in a headset). A world
  may choose `sharpen: "never"`: every door stays its soft picture and
  nothing large is fetched; a door with no soft picture still shows its full
  one near.
- **A door's light in its own picture's colour** (`glow`, default
  `"picture"`; docs/plans/door-glow-from-its-picture.md): the glow round each
  door's arch and the pool on the floor in front of it take the average of the
  far room in its soft picture (its middle band, in linear light:
  `pictureAverage`), lifted to a light colour (core `doorGlowOf`: lightness
  0.55 + 0.25 × its own, saturation at least 0.35 and at most 0.9, a near-grey
  picture a soft white), so the room's light seems to fall round its door.
  Worked out once as the picture is decoded, never per frame; eased in over
  0.6 s (`DOOR_GLOW_FADE_S`), at once with Motion off. Before its picture
  comes, and for a door with none, the hall's colour. The frame, its veil,
  its sign and its tiles keep the hall's colour. `glow: "accent"` keeps the
  hall's colour for every door's light; our worlds' own doors do the same
  unless a world says `doorGlow: "accent"`. A page's own doorway takes
  `gate.setGlow(colour)`. Every door's light is drawn at 1.8 × its strength
  before 2026-12-07 (`DOOR_GLOW_STRENGTH`, the owner's "Make it stronger"),
  whatever its colour.
- **Names on far doors** (`farNames`, on unless `false`; `FAR_NAMES` in
  far-names.ts): a sign's letters are 12 cm tall, a few pixels from across a
  hall. So from 6 m on, the nearest doors show their name alone in the sign's
  place, its letters 1.55° in the view however far off they are: about 11 px
  on an upright phone. Walking up, they shrink to the sign's own size, and the
  sign with its address is back before a press can go through the door. A name
  has the room to its neighbours: two lines at most, then letters a fifth
  smaller, then without its "The", then cut with "…". A door with no room for
  one keeps its sign; a far sign a name would run into is left out meanwhile.
  At most three names stand within 45° of each other. It goes by where the
  visitor stands, never by where they look, and all halls in a scene are
  reckoned together. The names are labels in the shared atlas: no draw more.
  `gate.setFarName` is what a hall tells its doorways; the door to the main
  place keeps its sign.
- **On a window of water only** (`surface: "water"`), **finer, stronger water over a soft picture** (`PORTAL_SOFT_WATER`): small
  crossing ripples that bend what is seen along their slope, and light
  gathered into thin lines curving round uneven cells, as at the bottom of a
  pool. The eye goes to the liquid, not to a 256x128 picture's blur, and the
  place still reads through it. Under reduced motion it stands still, as
  strong; over a full picture the water is as it was. A full picture stays until its door is
  `HALL_PICTURE_HOLD_M` (2 m) further off than the nearest few's furthest,
  so a step back and forth changes nothing, and it fades back down to the
  soft one when it goes.
- **A slow connection never holds a door** (`HALL_FETCHING`): soft pictures
  come first, three at a time, each given up on after 8 s for the visit (the
  door stays water); full ones only once every standing door's soft one has
  come or been given up on, two at a time, each dropped the moment no doorway
  wants it.
- **Moving water on the nearest few** (`waterMost`, `HALL_WATER_MOST`), still
  water beyond, for a hall of water windows; glass has nothing to move.
- **Doors that arrive** (`arriving: true`): a page's doors appear nearest
  first, each drawing up from the floor and settling a little after the one
  before (`HALL_ARRIVING`), and the end arch travels back to the end of what
  stands over the same time. A door is among `hall.gates()` (pressable,
  walked into, in the menu) only once it has settled. `hall.again()` starts
  over in the same hall: what stands leaves backwards, the arch comes back
  toward the mouth, and your feeder is asked for its first page again. The
  floor never moves out from under the visitor. With the visitor's Motion
  off, all of it is in place at once. `hall.info()` says `arriving`,
  `end: { at, to }` and `settled`, which a trial waits for.
- Doors come and go. A page takes them with `followHall(hall, { add,
  drop, travel, controls, section })`: told of each doorway as it stands
  and before it goes, for walking into and aiming at, with the hall's
  standing doors in a menu section of their own ("Doors here").
- **A feeder may not make the kit's claims.** Its `label` and `why` are
  drawn as your words. What is said of another world comes only from what
  the kit checked: a door's signed announcement (`announcement`, naming
  where it leads) gives its tiles and kind; a signed list naming it
  (`listedBy`) gives "Listed by …"; whether its site vouches for it is
  never taken from a feeder: its card says "Not checked", with "Check
  this site" at the visitor's own press; and what people thought is the
  kit's own tally, asked once for each page of doors.
- In our worlds' page, `kit.useHall(hall)` does all of that: the hall's
  doorways are the world's own for walking into, pointing at and the
  menu, the visitor may stand in its corridor past where the world itself
  ends, `hall.update` runs each frame from the visitor's head, and a door
  taken goes by their Airlock as any other door does. The template's
  `ctx.useHall` comes with the release that carries the hall.
- **Glowing walls behind its doors:** `walls: true` (or their look:
  `{ color, height, density, motes }`) stands a wall of light either side,
  `HALL_WALL_X` (2.75 m) out from its middle, behind its doors and past
  where a visitor walks, from its origin to `HALL_WALLS_PAST_END` (2.5 m)
  beyond its end arch, following the arch as it travels. Their colour, left
  out, is the hall's own. `info().walls` says how they stand.

## Glowing walls

`createGlowWalls` (from `nswp-sdk/home`) marks where a place ends with a
wall of light: brightest in a line on the floor, fading upward into
nothing, with thin traces running in lanes along it, some climbing, faint
level lines low down, and gone into the dark with distance. It is
Cyberspace's look (the owner's ask, 2026-12-05,
docs/backlog/cyberspace-glowing-walls-and-detail.md), for every world.

```js
import { createGlowWalls } from "nswp-sdk/home";

const walls = createGlowWalls({
  segments: [{ from: [-8, -8], to: [8, -8] }],            // one wall, floor point to floor point
  runs: [{ at: [0, 4], turn: 0, half: 3, length: 20 }],   // a corridor's two sides, along its own -z
  color: "#1f9dff", height: 3.2, density: 0.45, motes: 200,
  motion: () => theme.motion,
});
scene.add(walls.group);
// each frame: walls.update(dt)
```

- A run's `length` may be a function, read five times a second: a
  corridor whose end moves. `closed: true` walls its far end too.
- **Light only.** Nothing in it is pointed at, pressed or stood on: a ray
  finds none of it, and it doesn't stop anyone walking (make what should
  stop them solid, or keep them out with your `canStand`). Drawn added to
  what is behind it, a wall seen at an angle tints the doors and people
  beyond it, never covers them (the owner, seeing it in Cyberspace: "Keep
  the tint").
- **Motion off:** the traces and motes stop where they are; the glow stays.
- **What it costs:** one draw for all its walls together (every wall a quad
  in one shape, its traces laid out along each wall as before) and one for
  all the motes; nothing on the processor each frame but a clock, and a
  few hundred numbers written again when a run's length changes. Cyberspace's
  17 walls were 17 draws an eye, and are one.
  trials/glow-walls.mjs measures a hall with and without its walls on a
  phone-sized view.
- In our worlds' page it is `kit.glowWalls({ segments, runs, … })`: added
  to the scene, kept in time, and following the visitor's Motion.

## Leaving and arriving

A crossing between two sites can't be made seamless: a browser shows flat
pages in between and asks for a press to go back into a headset. The kit makes
the two ends the same place, and makes that press the only thing asked.

```js
import { addViewControls, arriveImmersive, createCrossing } from "nswp-sdk/three";

arriveImmersive({ title, accent }); // first thing, before the scene is built
const crossing = createCrossing({ scene, camera, accent, motion: () => controls.theme.motion });
let offered = !!context?.immersive;
if (context) crossing.arrive({ title, address: location.host, ready: loaded, hold: () => offered });
await addViewControls(controls, { renderer, rig, camera, hud,
  ...(context?.immersive ? { arrived: { title } } : {}), onOffer: (showing) => (offered = showing) });
// each frame:  crossing.update(t, dt)
// on a door:   await crossing.leave({ title, address }); portal.go(dest, { xrSession });
// may they stand here?  crossing.allows(x, z) && ...
```

- **Arriving,** a visitor who came through an Airlock starts inside the
  chamber. Its doors open when `ready` settles, and then it sinks away.
- **From a headset,** they are first shown one large **Launch**, focused,
  with a quiet "Look around on this screen" under it. The whole page is
  that button: a press anywhere but on the quiet link, with anything,
  starts the session (`ui/headset.ts`). The doors wait for their answer,
  so they are seen to open from inside. Where the browser gives the session
  at once (`arriveImmersive`; BitBrowser does), nothing is offered: the
  visitor is back in VR, `onOffer(false)` comes all the same, and the doors
  open when the world is ready. (Before 0.160.1 it didn't, and the doors
  stayed shut.)
- **Leaving,** the walls rise round them with the destination over the doors,
  and the page goes on to their Airlock about half a second later.
- **A door that didn't open** never leaves them waiting. A browser that takes
  doors itself is asked just after the frame. If it answers no, they are put a
  metre back out of the arch and the door works again. What they are told
  depends on why (`stayed(why)`, `stayedLine(why)`): nothing where they chose
  to stay or their browser has told them already, "That world couldn't be
  reached. Try again in a moment." where it couldn't, and otherwise "That door
  didn't open. Walk in or press it to try again."
  If it gives no answer, a door walked into lets go once they walk a metre out
  of it, and a chosen door's shut chamber opens after 10 seconds in view
  (`GoOptions.stayed`, `stepOutOfDoor`; docs/backlog/door-didnt-open.md).
- **What a door shows of where it leads** (`portal.go(dest, { card })`, with
  `card = doorCard({ title, summary, image, logo, announcement })` from
  `nswp-sdk`; docs/backlog/the-door-card.md). A browser that takes doors itself
  is handed it as `navigate`'s third argument and shows it on its Airlock's
  page about the place. An Airlock page isn't given it. `doorCard` cleans it
  as the browser reads it:
  - **Text:** a title of 1 to 60 characters, or no card at all. A summary cut
    to 280 characters. Both plain text, with control characters and the marks
    that turn text round taken out.
  - **Pictures:** only at an https address, with the sha256 of their bytes.
  - **The announcement:** only while the whole card stays within 12 KB.

  All of it is shown as "As <this page's host> describes it". The place's own
  words are shown only when its announcement is **Verified**
  (protocol/01-worlds.md, "Verified"): the manifest at the place's own
  `https://<origin>/.well-known/nswp.json` names the signing key under
  `publishers`, with this world's `d`, and that world's `entry.url` is the
  announcement's address (core `verifyOrigin`). Then it reads "As <the place>
  describes itself", with no badge for any key. A signature alone proves only
  that some key signed it. Our worlds' page hands each door's sign and its
  picture, and for a hall's door the summary and announcement it came with.
- **Where a browser carries the session over** (`sessiongranted`), the offer
  is answered for them, and they arrive facing the room. They face wherever
  they faced in the world before, and a world faces its arrival place along
  the rig's -Z, so on the session's first frame with the head's pose the kit
  turns the rig about the head by the head's yaw, once (`faceAsMeant`, in
  `addViewControls`). The room is ahead and the door behind, and they don't
  move. A session started by a press here is not turned. `onFaced` says by how
  much. A page with its own way into VR asks the kit's
  `whenSessionGranted(fn)` (from `nswp-sdk/three`) instead of listening itself:
  the kit hears the event from the moment it loads, so it is never missed for
  coming first. It runs `fn` at each word, not only the first, with `again`
  true after the first: BitBrowser says it again when a sign-in window it
  opened in VR closes itself, and the kit's worlds then go back into VR as if
  Enter VR were pressed, not turned. It returns how to stop.
- **Asked for at once, first thing** (`arriveImmersive`, from `nswp-sdk/three`,
  or light, with no three.js, from `vendor/nswp/sdk/arrive.js`). A browser that carries the session holds
  the visitor in the headset only a moment for the new page to ask (BitBrowser:
  about 3 s), and `addViewControls` is set up only once the scene is built:
  seconds later in a heavy world, so the visitor was dropped to a flat, white
  window and pulled back in. Call `arriveImmersive({ title, accent })` before
  anything else. At the browser's first grant it asks for the session at once
  and holds it, showing the kit's quiet room: dark, a card ahead at eye height,
  "Arriving at <title>" in `accent` (`#rrggbb`), and a line that moves. With
  `style: "wormhole"` it stands among the crossing's moving stars instead of
  the dark (`docs/wormhole-crossing.md`), still where `motion: () => false` says
  so or their device asks for less. Then
  `addViewControls` takes that session over (`renderer.xr.setSession`), turned
  to face the room, and never asks twice. The quiet room stays up while the
  world's shader programs are made (`warmPrograms`, below), so the world's first
  frame in the headset doesn't stop to compile them. With no grant, nothing changes. A
  later grant on the page (a sign-in window closed) is the world's own way in,
  as before. A page with its own way into VR takes the held session with
  `takeArrival()`: a promise of the session, or null if none was asked for; it
  settles null if the browser refused it or it ended. `arrivalTimes()` says when
  each step came. The kit's own worlds and the template call it from the top of
  `startWorld` (`trials/arrive-immersive.mjs` measures it;
  docs/backlog/arrive-immersive-at-once.md).
  - **On the arrival alone.** Where the visitor's arrival says they left a
    headset session to come (`#nswp=`, `immersive`), it asks at once with no
    grant: a browser that carries the session may grant the page's first ask
    with no word before (BitBrowser does). A browser that wants a grant or a
    press refuses it, and they arrive as before; a grant after that is asked
    on again. `arrivalTimes().why` says which it was: `"grant"` or
    `"arrival"`. A world whose own arrival says so, in a fragment of its own
    rather than `#nswp=` (BitPortal's `#…&xr=1`, an Airlock's), says it with
    `arriveImmersive({ immersive: true })`: asked at once just the same, with
    the same held session and the same fallback. Left out or false, only
    `#nswp=` is read; false never stops a `#nswp=` arrival that says so.
  - **The controllers come with it.** three connects a controller only when
    the session says a source was added after `setSession`, and a held
    session has said so already. So `addViewControls` says it again once, for
    the sources there are (`sayInputSources`, from `nswp-sdk/arrive` and
    `nswp-sdk/three`, for a world that takes the session with `takeArrival()`
    itself: call it right after `renderer.xr.setSession(session)`). It leaves
    out a source the session said it added while `setSession` ran, which three
    heard itself: said again, three would connect it twice, and every
    `"connected"` listener would run twice. `addViewControls` listens from just
    before `setSession` to just after; a world doing it itself passes what it
    heard (`sayInputSources(session, heard)`). `trials/arrive-immersive.mjs`
    presses each hand's trigger and squeeze after arriving, counts each hand's
    `"connected"` (once for its ray, once for its grip), and opens the menu on
    the left wrist and presses Leave VR on it.
  - **The world's programs, made behind it** (`warmPrograms(renderer, scene,
    camera)`, from `nswp-sdk/three`). three makes a material's shader program
    the first time a frame draws it, and a world's first frame draws nearly
    everything: on BitPortal's Cyberspace arrival (a made-up headset, the
    processor slowed four times) that one frame spent 260 to 420 ms compiling.
    So `addViewControls` makes them while the quiet room is still up (it draws
    on, taken or not, until the world's own layer takes its place), with
    three's `compileAsync` (the browser compiles on its own threads where it
    can) and three's first-use check, and only then hands the session over. A
    world that hides its own view while it loads does the same itself:
    `await warmPrograms(renderer, scene, camera)` before
    `renderer.setAnimationLoop`. It never throws, does nothing in a session
    already drawing, and waits `WARM.withinMs` (3 s) at most: what isn't
    finished by then is left to the first frame, as before.
  - **A world built in pieces behind it** (`pauseForStars()`, from
    `nswp-sdk/arrive` and `nswp-sdk/three`). In a headset a page draws its own
    frames, so a world built in one go holds the quiet room, or the stars,
    still for as long. Put `await pauseForStars()` between heavy pieces of the
    start: once 90 ms of work are done (`STARS_TURN`) it waits for the next
    frame of the held room, 100 ms at most, and otherwise it goes straight on.
    With no carried session it is settled at once, in the same task, so a page
    on a screen starts just as before. `starsHeld()` says whether one is asked
    for or held. **What can come in between:** a message, an answer from the
    network, a key. So let nothing lead to a part that isn't made yet: hold
    presses back while `starsHeld()`, and keep a client's Home until the
    world stands. `warmPrograms` makes the programs a few at a time then, and
    sends up the pictures in sight one by one. The environment's skyline has
    `horizonLater` and `raiseHorizon(pauseForStars)`, and `createSounds`
    has `setAcousticsInTurns(acoustics, pauseForStars)`. The kit's own worlds
    have it as `kit.pause()` in an `async build(kit)`, and `kit.stands` for
    what a world loads by itself: fulfilled once every part round it is made.
    Never `await kit.stands` inside `build`, as `kit.pause()` is: it comes
    after `build` has returned, so the world would wait for ever. Hang the rest
    on it: `void kit.stands.then(…)`.
  - **What comes after the warm, held until its programs are made**
    (`holdUntilWarm(object)`, from `nswp-sdk/three`). What a scene gains once
    it is standing (a hall's doorways as they arrive, the doors' shared draws,
    a door's offer tiles, the held hands and controllers on entering a
    headset) was made inside a frame. On BitPortal's Cyberspace that was 13
    programs and 58 to 133 ms of waiting in the first seconds, a made-up Quest
    3 at a quarter speed. The kit now holds each of these undrawn. At its
    scene's next frame, before three chooses what to draw, it is shown at
    once if its materials' programs are made already. Otherwise three makes
    them between frames (`compileAsync` with the scene's lights and fog, on
    the browser's own threads) and it is shown when they are done, a frame or
    a few later. Where the browser can't compile on its own threads it is
    shown at once, as before. It is never held past `WARM.withinMs`, and
    the held hands and controllers never past `WARM.handsWithinMs` (150 ms):
    a visitor entering a headset who sees no hands reads it as broken, so
    past that they are shown and the rest is made in a frame. A hall's
    doorways, a door's offer tiles and each kind of the doors' shared draws
    (veils, lights, polished frames, neon ones, each shown when its own
    program is made, never waiting on another's) are never held past
    `WARM.doorsWithinMs` (200 ms): a visitor looks at the hall first, and
    uncapped, a hall's doors stood bare for up to half a second at a Quest's
    speed. The cap is read at each frame as well as by a timer, which can
    wait behind a long task. Measured at a quarter speed (made-up Quest 3,
    BitPortal's Cyberspace, five visits): doorways held 33 to 197 ms, the
    doors' shared draws 131 to 279 ms, offer tiles 32 to 135 ms, the hands
    65 to 135 ms; once 335 ms, where a long task drew no frame at all until
    then. What a cap leaves to a frame: nothing in three visits; three
    programs at 0.2 to 0.6 ms in one; in the one with the long task, five,
    31 ms in all (the doors' lights 16.8 ms). Held,
    its `visible` reads false, and what its owner sets meanwhile is kept and
    given back. A world can hold its own late additions the same way:
    `holdUntilWarm(group)` once, after adding it to the scene.
  - **A world's own session features** (`sessionFeatures(...names)`, from
    `nswp-sdk/arrive` and `nswp-sdk/three`, or `arriveImmersive({ features })`).
    Every headset session the kit asks for (on arriving, at a press, and in the
    browser's own way in, `offerSession`) asks for `local-floor` and
    `hand-tracking` (`ARRIVE_SESSION_INIT`). A world that needs more, such as
    `"layers"` for projection layers and multiview, or `"depth-sensing"`, adds
    them here, in place of wrapping `navigator.xr.requestSession`. They are
    always optional: a browser without one still gives the session, and
    `session.enabledFeatures` says what it gave. Add them first thing, before
    `arriveImmersive` asks (or give them to it as `features`): a session
    already asked for keeps what it was asked with. `sessionInit()` is what
    the kit asks with now.
  - **However early the grant.** A grant the browser gives before the world's
    modules have loaded is lost: nothing of the kit's is there yet to hear it
    (Worlds' perf-2040 probe of COMBATRIG, 2026-12-15). A world that wants it
    heard puts this first in its page's `<head>`, before any module, and the
    kit counts it as heard when it loads (`trials/arrive-early.mjs`):

    <!-- early listener -->
    ```html
    <script>
      // First in the head, before any module: a headset session carried from the page before is heard however early (nswp-sdk/arrive).
      if (navigator.xr && !/WebXRViewer\//.test(navigator.userAgent)) navigator.xr.addEventListener("sessiongranted", function () { window.nswpGranted = (window.nswpGranted || 0) + 1; });
    </script>
    ```

    A page whose Content-Security-Policy says `script-src 'self'` (the kit's
    own worlds do) won't run a script written in the page: serve the kit's own
    file (`packages/sdk/assets/early.js`; the template copies it to
    `vendor/nswp/sdk/early.js`) and load it there instead, as
    `<script src="early.js"></script>`, still first and not a module. The
    kit's own worlds do. It helps a world with no `arriveImmersive` as well:
    `addViewControls` answers a grant it heard.
- **A world is never reloaded under someone signing in.** A world updated
  while its page was open loads the latest when the page is shown again with
  nothing in hand; signing in counts as something in hand, from the press that
  opened BitLogin's window or phone page until they are signed in, the window
  is shut, or five minutes pass (`signer.signingIn`, `reloadWouldBreak`).
  So does a terminal on the page, until its program ends or its line closes
  (three minutes at most while it is still being reached): the program would
  end with the page. They are told, and refresh when it
  suits them.
- **Asked for from a menu above the world,** the same screen comes up, saying
  **Launch**. Where a visitor's client draws the menu above a world in its frame,
  their press on **Enter VR** is a press in the client's page, and a browser
  starts a headset session only at a press in the world's own. So the world asks
  for one: two presses, each with its own name (the owner, 2026-11-23).
- It is scenery: it asks nothing, claims nothing and has nothing to press.
  [NSWP-02](../protocol/02-doors.md) says why.
- **A client's own chamber may hold its Airlock's card** (`crossing.ask`), and
  only a client's: BitPortal's shell, round a framed world, in its own page.
  A world's page never calls it. The card is the kit's to draw, from data:

  ```js
  const answer = await crossing.ask({
    title: "The Gallery", address: "https://gallery.example/east-wing", // drawn whole, never cut
    lines: [{ text: "Its publisher changed since you were last here.", warn: true }],
    switches: [{ id: "mic", label: "Bring your microphone", on: false }],
    choices: [{ id: "as", label: "Go as", options: [{ id: "name", label: "By name" }, { id: "guest", label: "A guest" }], chosen: "name" }],
    pages: [{ id: "more", label: "More about this place", lines: [{ text: "..." }] }],
    buttons: [{ id: "back", label: "Back", careful: false }, { id: "go", label: "Go" }], lead: "go", // three at most
    countdown: 5, // on the card, with Cancel: at 0 it answers "timeout", and moves nothing
  });
  // answer: { button: "go" | "back" | "cancel" | "timeout", switches: { mic: true }, choices: { as: "guest" } }
  crossing.update({ buttons: [{ id: "go", label: "Go (signing...)", enabled: false }] }); // redrawn in place
  await crossing.stop("Stop"); // a known world going straight through: Stop alone, resolved by its press
  crossing.dismiss(); // Back: the card goes, and the room opens again. Going on, the page move takes it
  ```

  - The card stays up after a press, until the client asks again, dismisses
    it or moves. A press with no ask waiting does nothing, and isn't kept.
  - No button, Cancel or Stop is taken sooner than 0.9 s after the card came
    up or its buttons changed.
  - Pages and long cards scroll: a stick while a ray rests on the card, a
    ray dragged up or down it with the trigger held, and on a flat screen a
    wheel turned over it.
  - In a headset, route the rays to it first: `crossing.pick(raycaster)` in
    the select handler, then `crossing.press(hit)`, unless
    `crossing.dragEnd(hand)` says that release ended a drag;
    `crossing.dragStart(hand, raycaster)` on selectstart and
    `crossing.dragMove(hand, raycaster)` as the rays move, with
    `crossing.aim(hit)`; and treat `crossing.holding` as sticks taken. On a
    flat screen, a wheel over it is `crossing.scrollBy(px)`. Our worlds' page
    does all of it (`sites/shared/world.ts`). `crossing.read()` says what is
    drawn, for a test, with `sign`: what the room's sign over the doors says
    (during Stop alone, the address is there and not on the card).
  - Before Stop alone, `crossing.leave({ title, address })` shuts the room
    for the door, and its sign says where: a long address is wrapped whole
    onto further lines, never cut or squeezed.
  - While a card or Stop is up, the room keeps them inside: `allows` says
    so, and where a control moved the camera's parent (the rig) and took
    the head past 0.35 m inside its wall (`CROSSING_HOLD`), the chamber
    moves the rig back by that much. Pass `allows` to your stick, walking
    and teleport anyway, so they stop at the wall instead of being pushed
    back. Their own body is never moved against: a step or lean in a
    headset leaves the rig alone, and "Step back into the chamber" shows
    over the card. Turning is never touched. The card follows them: past
    25° it swings round, gently, to in front of them, and it stays still
    while a ray rests on it.

## Who the visitor is, and signing in

`addViewControls` adds what says who the visitor is here, under "You".
Where their client named a signer, as the reference client does, it is the
signer's row, "Sign in, at bitlogin.network", and they never leave your
world ("Signing as the visitor", below). Where it named none, it is a
control that offers the way to change it: "You are a guest here. Sign in",
or "Here as Alice. Switch profile, or go as a guest". A world writes nothing
for either. Pressed, the second leaves for the visitor's own client
(`portal.signIn()`), which asks them on its own page and brings them back to
this world, by name if they chose that
([NSWP-10](../protocol/10-identity.md), "Signing in from inside a world").

- Pass `leaving` to `addViewControls` to send their state along, so they
  come back as they left: `leaving: () => ({ ...travelling(), moving })`.
- To put the button somewhere of your own, press the same one:
  `controls.run("signer")` for the signer's row, `controls.run("identity")`
  for the other. `identityWords()` has the second's words, and
  `identityHost()` the host it leads to.
- The second is absent when there is no Airlock to go back to, and where
  the visitor's client named a signer: then signing in is the signer's row
  ("Signing as the visitor", below), and there is one sign-in, not two.
- When they come back, `arrival.identity()` has their name and key, checked.

A world never draws the sign-in itself, in a panel or anywhere else.

"Change how you look" is added beside it (`figureAction`, `controls.run("figure")`,
`portal.changeLook()`), and leaves and comes back the same way. Pass
`leaving` as a function that brings your crossing's room up first, and both
leave by it, as through any door:

```js
leaving: async (to) => { await crossing.leave(to); return { ...travelling(), moving }; }
```

**Their agents** are their own client's to show, never a world's. Right after Travel, `addViewControls` adds a
**BitAgents** tab with one large button (`agentsAction`, packages/sdk/src/ui/agents-row.ts) wherever it adds the sign-in row
(an Airlock on a site the page names). The button takes the first way that works where the visitor is and says before the
press where it leads. A world has nothing to add for any of them, and leaves the tab's id, `agents`, to the kit:

1. **"Open BitAgents"** ("Opens here. You stay in this world."), in a browser that shows a page's window in the headset (`nswp.can("windows")`, BitBrowser): their
   client's own `/agents/` page opens over the world, from the press. They stay in VR and in the world. It is opened
   with `noopener`: the world has no handle on it and can't tell whether it opened.
2. **No tab of the kit's**, while their client lends this world its BitAgents tab ("A tab the client lends", above): that one
   stands in its place, beside Travel.
3. **"Go to your agents"** ("They open in your room. Its way back brings you here, where you stand."), anywhere else. Pressed, it leaves by the same `leaving`, with `who=agents` on the
   door back (`portal.ask("agents")`), and their client opens their BitAgents panel and offers the way back.

After 3 they come back where they stood: the button marks the tab first (`markComingBack`), as "Who you are" and
"Change how you look" do since kit 0.184.0, and a page that keeps where they
stand with `createStay` puts them back on arrival when `stay.cameBack` says so:

```js
const stay = createStay();
const stood = arrival.read().context && !stay.cameBack ? null : stay.before;
```

If your page keeps more than where they stand, such as the work that was open, ask `goingToComeBack()` (from
`nswp-sdk/three`) as the page goes (`pagehide`): it is true only when they are leaving for their own room just now, to come
back. Read the mark only through it, since its name in the tab's storage may change.

Under a client that draws the menu, the world doesn't describe the tab upward, and a client takes none from a world: the
client's own BitAgents stands there. An engine's menu has the same button (`agentsRow`): it opens the window by itself, and only for the room is the engine
told `{ type: "agents" }`, to call `NSWP.agents(state)`.

### A comment to their agents

`addViewControls` also adds **"Comment to an agent"** under Travel (packages/sdk/src/comment-row.ts, and the tool behind it in comment-tool.ts). It
closes the menu, and then the pen has the presses:

- **At a desk and by touch:** a press is a pin, a press held and moved a line. The other mouse button looks round; so does
  "Look round" on its card, for touch. Escape puts it away and keeps what is drawn.
- **In a headset:** the trigger of either hand, on what is there, or in the air from the hand's tip ("Pen: in the air").
  The arch on the forearm still opens the menu, and with the menu up the trigger is the world's again.
- Where there is nothing to draw on, it is in the air at arm's length.

Then the words, said or typed, and **Send to an agent**, **Save for later** or **Throw away**. Sending only lays it ready in
their BitAgents ([NSWP-19](../protocol/19-spatial-comments.md)); a guest can where their client's page is above the world.
What isn't sent stays in this browser, for this world, at most 20: pins that only they see, and "Comments not sent" in the menu.
Where the browser's store for the site is full, or it keeps nothing, the sheet says so as soon as the pen is out. **Save for later** then leaves
the words on the sheet (a second press puts the comment away until they leave), and **Send to an agent** works as ever.

**Straight to a session.** Where the visitor's sign-in address offers it to your world's address, the button reads
**Send to: <session>**, with the one used last first and the others behind the button beside it. BitLogin asks them once
whether your world may, on its own page; in a headset without windows they can say yes on their phone, under Sites you allowed. Their yes
given, the comment they pressed Send for goes by itself where they have one session. With several the list comes up, and choosing sends:
**Send to Builder**. A comment that was
sent keeps its pin until the session has it, and a press on the pin says where it stands. BitLogin's list holds
the Forge (`https://forge.bitblocks.network`) and no other world today. Everywhere else, and inside BitPortal's frame, the card is as described above.

**A card of a world's own**, such as the Forge's panel, shows who a comment can go to with `createCommentChoice`
(packages/sdk/src/comment-choice.ts), and takes its sentences from there too: write none of your own.

- `state`, `targets` and `chosen` say what to draw; `send` gives back what to `said`.
- `nobody` is the sentence for when there is nobody to send to. Show it as it is. Where the person has no computer connected
  it reads "No computers found. If you've added one, open BitPortal once.", and only after a look at their own press:
  call `look(true)` from the press, and `look()` everywhere else. Most people have no computer, so they aren't told unasked.
- `builds` of a target is `"yes"` or `"no"`: whether that session can build in a world at all. Left out, it isn't known: let them ask it all the same.
- `starts` holds the new sessions their computers can start, a row each, apart from `targets`: show them only where a person would
  want one, as where they can build. `choose` one and `send` as with any other. After that nobody is chosen until the new session
  stands in the list, and then that is: the kit asks about that one by itself. Keep `starts: true` in what you write down of
  the comment, and give it to `commentStandingSaid`, whose sentences are others then. Leave to build can go with that first comment, from one press on a button that says both,
  like "Send, and let Claude build here". The kit's own card shows none of them.
- `ask: true` on one of `starts`: they are asked once whether this world may start a chat. Call `allow({ start: true })` straight
  from the press that is to start it, and `send` once that is true: the list has been read again by then. A `send` before is refused with
  `not-allowed`, and the list stays as it is. In a headset that shows no window, offer to leave VR and allow it there (`outOfVr`, from that press),
  and keep the comment meanwhile; their phone is the second way (`COMMENT_CHOICE_SAYS.onPhone`).
- `builders(here)` gives the rows of who can build in your world, by one rule for every world: `top`, one for each agent and so two at
  most, the one who built here last first; `others`, new ones for "On another computer" below; and `not`, an agent that has no row, with
  `said`, why. `here` tells whether a world is yours. Where `not` has `again`, a button "Try again" calls `look(true, { check: kind })`.
- `commentSpent(target)`, asked at each drawing, says for a row that the agent's allowance is used up. Make the row wait only where `wait`
  is true. Without an hour it is said, and the press stays: they may have bought more since.
- `goesOn(sessionId)` holds the new sessions that can go on from that one, told what was said there last. Send with
  `send(comment, build, { after: sessionId })`, **only from a press on a button that says so**. Where it is empty there is no such button, and
  a new session knows nothing of the one before: don't say that it does.
- `why`, `until` and `kept` in a result or a standing say why a comment stands where it does. Give `commentStandingSaid` the whole
  standing, and what `commentWent(target)` gave you when it went (`kind` and `computer`, kept with the name): some sentences name the agent and
  its computer. The reason can change while the step stays, so compare both.
- `buildsIn` of a target is the world it was started for, `{ site, name, id?, address? }`: where that is yours, offer it before a new one.
- `send(comment, build)` gives the session leave to build in your world along with the comment
  ([NSWP-19](../protocol/19-spatial-comments.md), "Leave to build"). **Call it so only from the person's own press for that**, on
  a button that says it: neither the kit nor BitLogin can see the press, so your world has to hold it, best with a test. With a
  `step`, `build` in the result is `true` or `false`: whether the leave went along. Read it again with `standing` after
  `onChange`, where one left out means `false`. `refused: "build"` means it was wrong or over and the comment didn't go: make a new
  one at their next press.

A page with a card of its own takes these from `nswp-sdk/comments` (`createCommentChoice`, `COMMENT_CHOICE_SAYS`, `commentStandingSaid`, `commentWent`, `commentSpent`,
`commentNotYes`, `sendCommentToAgents`, `addCommentTool`). They are then in that page's first files. Where `allow()` answers `false`, say
`commentNotYes()`: it knows whether they said no, or were asked a moment ago and so weren't asked now.

It draws one mesh, and nothing with no comments. A world is told nothing and need do nothing. Its options:

```js
await addViewControls(controls, { renderer, rig, camera, comments: false });              // no comments here
await addViewControls(controls, { renderer, rig, camera, comments: {
  place: () => level.id,                                                                   // several places on one page
  world: () => ({ id: level.id, name: level.name, revision: level.version }),              // what a comment says of it
  siteName: "the Forge",                                                                   // "Allow … on your phone": "this site" unless said
  toSession: false,                                                                        // never straight to a session from here
} });
```

A world that reads the session's `selectstart` itself is asked after the tool if it listens after `addViewControls` has
taken the session. One that reads the trigger off the gamepad each frame still sees it pressed while somebody draws: read
`selectstart` instead, or turn the tool off.

**It comes after the first picture.** The two rows are there from the start; the tool behind them is a file of its own, which the kit
fetches quietly once the page has loaded and the world has drawn in peace for two seconds (packages/sdk/src/late.ts). With comments
waiting it is fetched as soon as the world draws, since their pins come with it. A press before that isn't lost: the row says
"One moment, it's loading…" where that takes more than a moment, and the pen comes out as the file arrives. A file that failed is asked for again at the next press.
A world that knows better when it is ready, for example one that loads its ground after its first picture, says so:

```js
await addViewControls(controls, { renderer, rig, camera, settled: groundIsThere });        // a promise; what comes late waits for it
```

Your build has to make more than one file for this (esbuild's `splitting: true`, as the template's; Vite does by itself), and all of
them have to be uploaded. With a build that makes one file, everything is in it, as before.

### What a visitor prefers, in every world

Four things are the visitor's standing preferences. They arrive with them,
the kit starts from them, and its controls change them everywhere:

| Preference | Control | In your world |
|---|---|---|
| A filled screen | `fullscreen` | Nothing to do: it is taken at their first press (`resumeFullscreen`, called by `arrival.read()`) |
| The intense way at a desk | `fps` | Nothing to do with `createFps` |
| How fast the view turns | `look-speed` | `createFps` uses it. Multiply your own drag-to-look by `lookScale()` |
| How wide they see at a desk | `fov` | `addViewControls` keeps your camera to it. If you set `camera.fov` yourself (to fit a window, say), pass `fov: false` and use `visitorFov() ?? yours`, calling your fit again from `onDeskChange` |

They are what the visitor chose, not how things stand: `prefersFullscreen()`
stays true after Escape, and the next world fills the screen again. Never
report `full` from `document.fullscreenElement`.

On a desk, while the screen isn't filled, the HUD shows a small "Full
screen" button at the top centre (`fullscreenButton`): never on a touch
screen or in a headset, and gone once the screen is filled. Keep the top
centre of your own interface clear for it. In a window too
narrow for it to be clear of your world's name it is an icon beside the menu's
button at the top right, or just under it. In fullscreen the kit holds
Escape where the browser lets a page (Chromium's Keyboard Lock): the first
Escape brings up the menu, and Escape again with the menu open leaves
fullscreen (`escapeDoes` is the one rule; don't answer Escape yourself as
well). Firefox and Safari don't let a page hold it, so there the first
Escape leaves fullscreen and the menu comes up then. A long hold of Escape
always leaves, whatever the page does.
always leaves, whatever the page does.

**A game a slip of the fingers can't close** (`nswp-sdk/keep-open`). With
W to walk, Shift to run and Ctrl to crouch, the browser's Ctrl+W is under
one hand. The kit's own world page does three things for you, and a
client's page above a world does the same on the world's word that it is
being played:

- **While a round is played** (`controls.setPlaying(true)`), leaving the
  page asks first: the browser's own "Leave site?". Never through the
  kit's own ways out (a door, home, the doors), and never when nothing is
  being played.
- **In full screen at a desk,** the game's keys (`GAME_KEYS`) are held for
  the page with Escape, where the browser lets it (Chromium's: Chrome,
  Edge, Brave), so Ctrl+W there is only W. Firefox and Safari don't, and
  the kit says so once, the first time Ctrl is pressed in full screen.
  Typing in a row or a box still gets every key.
- **While the game's keys are in use,** Ctrl (or Cmd) with one of them has
  its browser shortcut refused: save, bookmark, find, reload, another tab.
  Never in a box being typed in. Ctrl+W, Ctrl+T and Ctrl+N no page may
  refuse: only full screen answers them.

**Under a client,** the client's page asks and holds, since a browser does
both only for the top page; a world's page in its frame refuses alone
(`refuseShortcuts({ keysInUse })`, the same rule), for a press made while
the frame has the focus.

Crouched on Ctrl, a player does what they could crouched on C: Space
jumps, F uses, R reloads and M is the menu.

**Crouch is seen, at a desk and on a phone.** Where your world means
crouch and it is held, the kit takes the visitor's eye down 0.45 m
(`CROUCH_DROP`), eased over 0.15 s, and back up on release; walking is
half a walk's pace (`CROUCH_PACE`), with no run. (A brisk world, below, crouches lower and climbs with it.) Never in a headset,
where the visitor crouches with their own body. It is the same in every
world; you hear crouch as before (`means.is("crouch")`), and may do more
with it.

A client's page runs it itself:

```ts
import { keepOpen } from "nswp-sdk/keep-open";
const kept = keepOpen({ playing: () => worldSaysPlaying, keysInUse: () => worldSaysPlaying, atDesk: () => !inHeadset, say: (w) => show(w) });
// kept.check() when the way of playing changes; kept.stop() to end it.
```

A visitor can keep a tab of the menu on their bar: each tab has "Keep this
tab on your bar" beside Close, and a pinned tab stands after your own keys
and brings the menu up on it. Four at most. It is theirs: `controls.pins`
says which, and `controls.setPinned(tab, pinned)` is what the button calls,
but don't pin for them. What they pinned travels with their other settings,
so a tab pinned in one world is on their bar in the next that has it. Give a
tab of your own a short plain id (a lowercase word of twelve letters at
most) and it can be pinned and travel too. A tab with any other id is in
your world's own menu and in no client's, rows and all, and the console
says so once as you add it.

Six keys of your own and four pinned tabs are wider than a phone. The bar
then slides sideways, with an arrow at each end that has more, as the
menu's tab row does. The arrows stand beside the keys, never over one.
What is in hand (Fire, Reload) leads the bar, and taking something up
brings the bar back to its start.

### Where the room's others are, for your scene

`presence.roomHeads()` says where each of the room's other members is now,
for your world's own things: NPCs and bodies keeping room from live
players. Each is `{ id, at, yaw, headset }`: `at` their head in the
world's space (x, height, z); `yaw` where their head faces, its turn about
up in radians as three.js turns things (0 looking along -z, π/2 along -x;
forward on the floor is `[-Math.sin(yaw), -Math.cos(yaw)]`); `headset`
whether they are in a headset (their pose packets carry a hand, which only
a headset's do; with neither hand seen it is false until one is); and `id`
this page's own name for them (`m1`, `m2`, ...), the same while the page is
open, even if they leave and come back. Never their key or their name: a
scene is told where people are, not who. `yaw` and `headset` come from the
pose packet every client already receives (its floats 3 to 6 and 21,
[NSWP-06](../protocol/06-rooms.md)): nothing more goes on the wire, and
working them out is a few multiplications a head. A keeper that stays out
of a headset visitor's view tests the heads near it, not every pair: at a
desk the camera isn't a head, so keeping room is enough. Only
those drawn here (one arriving unseen isn't), and never the visitor
themselves. Read it each frame; it is read only. The template's scenes get
it as `ctx.presence.heads()`.

```js
for (const { at } of presence.roomHeads()) if (Math.hypot(at[0] - npc.x, at[2] - npc.z) < 1) npc.stepAside(at);
// In a headset, out of their forward view: within 45° of where they face.
for (const { at, yaw, headset } of presence.roomHeads()) {
  const dx = npc.x - at[0], dz = npc.z - at[2], d = Math.hypot(dx, dz);
  if (headset && d < 3 && (dx * -Math.sin(yaw) + dz * -Math.cos(yaw)) / d > Math.cos(Math.PI / 4)) npc.stepOutOfView(at, yaw);
}
```

### Values of your own, said to the room

`presence.say(name, value)` holds a value of your world's own and says it
to everyone in the room, and to anyone who joins later; `presence.heard(name,
fn)` tells you each member's (protocol/06-rooms.md, "A world's own values").
For things everyone in a room should see alike that nobody needs to keep:
which hall a group stands in, a member's place on a board, a game's turn.

- **A name** is `<world>:<word>`: a-z, 0-9 and -, 32 characters at most,
  never the kit's own `juke:` or `room:`. **A value** is anything JSON of
  4096 bytes at most; `null` holds it no more.
- **The latest only.** Each member holds one value of each name; a new one
  takes its place, and nothing is queued. At most one a second goes for each
  name: said oftener, the latest goes when the second is up. The same value
  again is not said.
- **Over the room only.** It goes over the room's own connections, never a
  relay, and nothing keeps it: what a member holds goes with them. `say`
  returns false, and says nothing, outside these limits or with no room
  joined.
- **`heard`** calls `fn(sessionPubkey, value)` at once for each member's
  value held now, then for each new one, and with `null` when they let it go,
  leave or drop (the moment `onGone` is told), and for everyone when this
  visitor leaves the room. The key is the member's session key in this room,
  the one `presence` draws them by, not who they are. Your own values are
  not told back to you. It returns how to stop.
- **Through leaving and joining.** What `heard` asked for stays through
  `leave()` and the next `join`, and what this page holds is said in the new
  room by itself. Say `null` to stop holding one.
- **In a big room.** A newcomer is told each name by the 64 members who
  changed theirs most recently, not by everyone, and each member holds the 64
  most recent of a name (the one longest unchanged is let go, and told as
  `null`). At 200 members, a newcomer receives about 5 KB for a 60-byte
  value, and at most about 264 KB for a name every member fills to 4 KB:
  keep big values to names few members hold.
- **In a room that shows only named people**, a member's values are heard
  only once their pass has checked out, as everything else of them is.

```js
presence.heard("cyberspace:in", (who, v) => (v ? showInHall(who, v.hall) : leftHall(who)));
presence.say("cyberspace:in", { hall: "observatory" });
```

In our worlds' page it is `kit.say` and `kit.heard`, the same, and in a
template world's scene `ctx.say` and `ctx.heard`. In a world made in
another engine it is `NSWP.roomSay`, `NSWP.roomHear` and `NSWP.roomHeard`,
and in Godot `Nswp.room_say`, `Nswp.room_hear` and the signal `room_heard`
([other-engines.md](other-engines.md), "Other people").

### People's names and pictures

Someone who came by name is shown by the name and the picture from their
Nostr profile, both off their pass. `createPresence` draws the picture as a
round badge over the name. It is a button: wherever your world asks what a
pointer is on, ask the room too.

```js
if (presence.pressAt(raycaster)) return; // someone's picture: they are chosen, and the menu comes up on People
```

`presence.personAt(raycaster)` says whose picture it is without pressing.
`controls.signal("show:people")` brings the menu up on a section from
anywhere. (Where a client above your world has the menu, the same signal
asks the client for that tab, as the word `show` in NSWP-02. The client
brings its menu up there, and never puts it away for the asking.) The visitor's switch is `people-pictures`; `showsPictures()` reads
it, and `loadPicture(address)` fetches one the safe way for anything you
draw yourself.

### Signing as the visitor

A world never holds its visitor's key. The kit embeds their own client's
hidden signer and asks it ([NSWP-10](../protocol/10-identity.md), "Signing
from a world"). `addViewControls` adds the control: **Sign in, at
bitlogin.network**, under You, in every world. It opens a window of the
visitor's sign-in address, where they say yes. Nothing is typed in your
world.

Where a signer is named, that is the one sign-in in your world
([NSWP-10](../protocol/10-identity.md), "One sign-in"). Signed in, the row
reads "Signed in as Alice. Sign out here", under a card with their picture,
name and key. Until then they are a guest in a room, whatever pass they
arrived with, and the older "Here as Alice" row is not shown. `hereAs()` is
who they are now; `signerNamed()` says whether this applies; `youCard()` is
the card. `createPresence({ identity: () => hereAs() })` is what you write:
`hereAs()` is the one gate for who they are, in the menu and the room alike. A
pass counts only while a signer the page has (named, or handed over with
`useWorldSigner`) is unlocked for this world and holds the pass's own key;
with no signer, they are a guest. Signed in
with no pass for that key, the kit asks their signer for one
(`signer.pass(session)`, "A pass from the signer"), checks it, and keeps it
where `arrival.identity()` finds it; `onHereAs(fn)` says when who they are
here has changed.

**BitLogin asks sites to slow down, and the kit waits** (after kit 0.173.2).
A sign-in address may refuse with `why: "slow"` when a site has asked for
more in a minute or an hour than it gets. For a pass there is nothing to do:
the kit asks again by itself, after 1, 2, 5, 15 and 40 minutes, and
`onHereAs` tells you when they are known. After kit 0.174.0 it does the same
when the sign-in address doesn't answer at all, and tells the visitor once,
and in You for as long as it lasts: "The room sees you as a guest for a
moment. bitlogin.network is busy, trying again." (or "isn't answering"). For a world
with a menu of its own, `passWait()` says why, or null, and
`passWaitWords(wait, host)` gives the line. A post keeps what the
visitor wrote, back in the box, with "One moment, then try again." If your
world asks for a signature of its own (`signer.sign`), use
`refusedWords("Your own words for a no.")` from `nswp-sdk/three` straight
after a null: it gives that sentence when that is why, and
`refusedForNow()` says whether it was, so you can keep what they made.

**A payment being answered is kept open** (after kit 0.174.0). While a
payment, a tip, a wallet send or a purchase is waiting for the visitor's
answer, the kit puts nothing else to them and opens no other page of their
sign-in address. The payment comes to the front, and the world says "Finish
the payment that's open first." Once they have said yes to it in VR, nothing is
left to finish, and it says "A payment is still on its way. Try again in a
moment." What was asked comes back at once, not asked:
null, or `{ is: "refused", words }` from `payAnswer`, `tipAnswer`,
`walletSendAnswer` and `buyAnswer`, with that sentence to show
(`refusedWords` gives it too). It is over as soon as the payment is answered,
its window is closed or its time has run out. If your world opens the sign-in
address some way of its own, ask `signer.paymentFirst()` at the press, and do
nothing where it is true: the line is already being said.

**A closed window is noticed at once** (after kit 0.183.0). When a visitor
closes their sign-in address's window, or their client's panel, without an
answer, the kit knows it about a second later. Whatever was asked comes back as not
done, and in a headset they are offered the way back into VR. Of a payment nobody knows
yet, so it is never called unpaid: `payAnswer`, `tipAnswer`,
`walletSendAnswer` and `buyAnswer` give `{ is: "unanswered", later }`, where
`later` is a promise of what is heard after all. The kit's own rows first say
"Checking whether anything was paid…", for three seconds at most, and "Not
paid." where the sign-in address says so. Without its word they say "We
don't know yet" and offer **Look again** in place of the price: for a purchase
it looks for their receipt, for a tip it opens their wallet, and only then can
they be asked to pay again. If your world sells or takes tips with rows of its
own, do the same: say "Not paid." only of `{ is: "declined" }`, ask
`signer.have(listing)` before you offer to buy again, and say it whenever
`later` brings an answer. A paid gate says how it stands with
`gate.closedBuy`; at "unknown", `gate.buy()` only looks. A window that reads closed from
the start is taken to be shown some other way, and is waited for as before.

**Buy pressed too often** (after kit 0.183.0). A sign-in address takes only so
many questions from one site in a while. A press on Buy beyond that is never put to
the visitor, so `buyAnswer` gives `{ is: "refused", why: "slow", words }`, and
the words are "Not paid. Your sats are still yours. Try again in a little
while." A thing for sale and a paid entrance say so by themselves, and Buy can
be pressed again. An entrance you draw yourself has the words in
`gate.refusal`, "" after any other end.

**A row that waits says so itself** (after kit 0.183.0). A press that needs the visitor's sign-in address used to leave its row
as it was, with a line in the strip that went away. Now the row they pressed shows how it stands, in its own place and height, flat
and in a headset:

| The row says | When | Its buttons |
|---|---|---|
| "BitLogin is asking" | Its window is up | Not now ("Don't pay" of a payment), Show it (neither in VR, and only Show it while they sign in) |
| "Still being checked." | "Don't pay" was pressed, and the payment had begun | Show it |
| "Following Ada…", "Checking whether anything was paid…" | It is being done, or looked for | |
| ✓ "You follow Ada." | Done. Four seconds, then the row as it now is | |
| "Not paid." | By the sign-in address's own word. Four seconds | |
| "That didn't work." and why | Certain that nothing was done. Stays until they press | OK, Try again |
| "We don't know yet." and what may have happened | Stays until they press | OK, Look again |
| Its own words, "The browser held the window back." | The browser opened no window | Open BitLogin |

"Not now" asks the sign-in address to put its question away: the kit never closes that window, and what came of it is said as if they
had pressed it there. Where the sign-in address gives no word of it, its window comes forward.

Buttons that come up under a finger are faded for 0.9 seconds and take no press; where the list moved, nothing in it does. A
payment never says "That didn't work". With the menu away, or on another tab, the strip says it, with the same button. The kit's
rows for following, tips, the Bag and a paid door do all of it. "Asking" and "held back" come by themselves for a row of yours. For what came of it:

```js
import { rowHere } from "nswp-sdk/ui";

controls.add({ id: "join-guild", section: "guild", label: "Join the guild", act: async () => {
  const row = rowHere(controls);                         // as the press runs, before anything is awaited
  row.working("Joining…");
  const joined = await join();
  if (joined.ok) controls.say(row.done("You're in."));
  else controls.say(row.failed("Nothing was changed.", () => controls.run("join-guild")));
} });
```

Each gives back what is still to be said: "" where the row is in sight, else the words, for `say`. `rowHere(controls, id, still)`
names another row, for one that goes as it is pressed, and says when it is no longer about the same thing (another person
chosen). A client that draws the menu shows the words as the row's label.

**A question of BitLogin's in the menu has the same states** (`addVrWayControls`). The answer shows at once ("Allowing…"), then
a tick for two seconds, three for a payment, and the menu is back on the tab and at the row they pressed. A failure, and "We don't know yet", stay until they
press. Closing the menu on a question is a no; after a yes it only puts the menu away. In a headset the question comes where
their menu is, or waits at the wrist with the line "BitLogin is asking. Look at your wrist."; an arm that goes down answers nothing. A
long Allow shows everything sensitive first, then two plain lines, with the rest behind "More info".

A tab of yours that says to sign in can have the same press right there:
`controls.add(signInHere(controls, "my-tab"))` (from `nswp-sdk/ui`), before
the tab's other rows, puts a **Sign in, at bitlogin.network** row at its top,
with the id `sign-in-my-tab`. It does what You's row does, in one press (the
client's sign-in under a client that has one, the sign-in window otherwise),
and isn't there once they are signed in or where no signer is named. The
kit's own Achievements and Scores tabs use it while something waits on
signing in. And a press of the kit's that needs signing in, made signed out
(Follow, Write, Show, Post, joining a room only for people who are signed
in), says why and starts the sign-in there and then. **What they pressed is
remembered, and done once they are signed in:** "Signed in. You follow Ada."
It is done once, within five minutes, on the same page, and only the newest
press counts. Closing the sign-in without a yes ends it, however soon, its window or the
panel a client draws, and so does pressing a plain "Sign in" row: they are signing in for something else then. Signing in as a guest doesn't do it: a guest is asked to make
the account their own first, and then it is done. What the row named exactly
is done (follow Ada, post this score, show these). What they would still
write, or could still change, is only opened: a post, a message, a purchase.

A row of yours that needs somebody signed in does the same with
`signInFirst(controls, line, wish)`, from `nswp-sdk/ui`:

```ts
import { signInFirst } from "nswp-sdk/ui";
import { worldSigner } from "nswp-sdk/three";

act: () => {
  const save = async () => (await saves.save(JSON.stringify(garden), "garden", { now: true })).said;
  if (worldSigner().state !== "unlocked") return signInFirst(controls, "Sign in to save.", { then: save });
  void save().then((words) => controls.say(words));
},
```

`line` is said at the press. What `then` returns is said after "Signed in.";
return nothing where what it opened speaks for itself. `more: "follows"` (or
`"messages"`, `"items"`) names what the press needs their say for besides, so
that it is asked on the sign-in's own page and not in a second window; `then`
is told whether it was (`asked`), and where it still isn't allowed, they said
no. Do in `then` only what your row named exactly, what becomes public
included: "Post my best: 42 s". What they would still write or could still
change, only open. And never pay or delete from it: that is always a press of
their own.
For a guest account the same row and the same presses say "Secure this account"
(first), and open the sign-in address's page on it (`"secure"`), where the
visitor's client draws it.
**The You tab** (docs/backlog/you-menu-overhaul.md) is the same in every mode,
at a desk, on a phone and in a headset:

- **Its card says who you are first:** "Guest" with "Saved on this device
  only", your name and short key, or "Not signed in" (`youCard()`). At a desk
  "Change how you look" sits inside the card (`UiCard.acts`).
- **One main button**, for a guest or someone signed out: **Sign in with your
  phone** (`signerAction`; `signer.signInFromPhone()`, whose `done` is true
  once they are signed in as an account, not a guest). In a headset it leaves
  VR for a moment, and "Back into VR" is one press.
- **Under it, smaller, each saying what it does** (a row's `detail`):
  **Other ways to sign in** (`otherSignInAction`: the sign-in address's own
  page, in the client's panel or its window) and, for a guest, **Keep this
  guest as your account** (`keepGuestAction`: the page's `"secure"` in the
  panel at a desk; in a headset BitLogin's window where the browser shows one,
  else `signer.createFromPhone()`).
- **Signed in:** **Sign out** and **Switch account** (`switchAccountAction`),
  with no main button.
- **Your things,** each with its own icon: **Account**, **Files**,
  **Purchases** and **Wallet** (`walletAction`). The sign-in address is named
  once, in the tab's note, never in every row. In a headset whose browser shows a page's window there
  (`windowsShownInVr()`, BitBrowser), each opens the sign-in address's own page over the world, from the press, with
  `noopener`: the visitor stays in VR, with everything that page has, and the world has no handle on it and can't tell
  whether it opened. A world adds nothing for it. This comes before the menu's own Wallet and Files tabs, which are for
  whoever chose BitLogin inside VR in any other browser. A guest's rows stay as they were, since such a window can't
  see this world's guest.
**Where the browser shows windows in VR** (`windowsShownInVr()`, BitBrowser:
browser/spec.md section 4), signing in in a headset is a desk's: You's row
reads **Sign In**, and opens BitLogin's own sign-in window over the world
(passkey or password, or making an account there), with VR going on; signed
in, the window closes itself and the visitor is where they stood. A guest's
**Sign In** opens the same window. A guest's **Create an account** opens
BitLogin's window at `#secure` (`signer.secureInWindow()`, BitLogin 170): it
finds the guest through the world that opened it and makes it an account with
the same key and everything it has, VR going on. The Quest's own browser keeps
both phone rows, as above (docs/backlog/bitlogin-window-in-vr-where-windows-work.md).
Every way out of VR (`outOfVr`, `ui/vr-aside.ts`) first says why in VR, every
time, in its reason's own line (`VR_ASIDE_SAYS`: what to do out there, and that
Back into VR brings them back), and holds it up to be read: 2.5 s the first
time on a device, 1.5 s after (`VR_ASIDE_HOLD`). Then it opens BitLogin's page
from the same press, still inside the browser's few seconds for it, and ends
the session. A world's own press that needs BitLogin's screens calls
`outOfVr` from `nswp-sdk/three` and gets the same; in a headset what it returns
says `shown: true` at once, and `gone` once the page opened has gone. Pass
the reason for what the press opens, since the line says what to do out
there: `"sign-in"` for BitLogin's sign-in window (a world's own Sign in,
finished in that window), `"phone"` only for pairing a phone (BitLogin's
`/headset/` page, `signInFromPhone` and `createFromPhone`: finished on the
phone), and `"secure"`, `"wallet"`, `"files"`, `"buy"`, `"allow"` or `"file"`
for the rest.
**A browser that shows windows in VR** (`nswp.can("windows")`, browser/spec.md
section 4: BitBrowser) is the exception. There `outOfVr` opens the page at the
press and keeps the session: the browser shows the window over the world, and
the world goes on being drawn behind it (`windowsShownInVr()`). What it says is
the window's own line, nothing about leaving (`VR_WINDOW_SAYS`: "BitLogin's
window is open, here in VR. Sign in there, and you stay where you are." for
`"sign-in"`; only `"phone"` says to finish on the phone). Should VR end there
while the window is up, without the kit ending it (the headset paused the
page, or the visitor pressed its own button), "Back into VR" is put up as
above, pressable once the window has gone; the session is looked at every
half second while the window is up (`OUTSIDE_END_LOOK_MS`). Only a window that browser refused, or a file from the
device (`"file"`, which is no window), goes out as above.

When who they are here changes, the HUD says so once at the top centre of
the view: their picture and name under "Signed in as", for a few seconds, and
"Signed out" the same way. It never lies over a button: where your page has a
bar of its own along the top, it stands just below it, and with no room there it
is said as a line. It sees buttons in open shadow roots too. Those
drawn on a canvas it can't see: say where they are with `addViewCover`, which
keeps what a visitor holds clear of them as well. It reads the card at the head of You, so a client
that fills that card in its own room (`card` on the section) gets the same
badge. Nothing is shown to a guest who never signed in.

**Whose sign-in.** A page offers a sign-in only at an address it names: its
own signer (`configure({ defaultSigner })`, `"signer"` in a world's files), or
a client's on its own default Airlock's site, or on a site it names with
`configure({ trustedClients: ["https://beta.client.example"] })` (empty unless
you set it). An arrival's word for any other address is dropped and the page
offers its own, and a page that names no signer frames none
(protocol/03-arrival.md, "What a page believes of an arrival"). The same list
decides whether an arrival's main place is offered, and whether "Change how
you look" and the guest's "Sign in" (`portal.ask`, `figureAction`,
`identityAction`) lead to the client that brought them: only to one it names.
`NSWP.start` takes `trustedClients` too.

**BitLogin under bitportal.network.** A page under bitportal.network (a world
at `<world>.bitportal.network`, or the portal itself) that names BitLogin
(`https://bitlogin.network/`) is given BitLogin's second address,
`https://login.bitportal.network/`, the same build. There BitLogin's frame is
on the page's own site, so no browser keeps its storage apart and nobody is
asked for a press to be signed in (BitLogin's docs/one-site-login.md). Every
other page keeps bitlogin.network, and a signer that isn't BitLogin's is never
changed. Nothing to set: `configure({ defaultSigner })` does it, and a page of
its own can ask `signerForPage(address)`.

A signer that was named and says nothing is loaded once more by the kit
before anyone is told. After that the row reads "bitlogin.network didn't
answer. Press to ask again", and a press does (`signer.retry()`).

```js
const signer = worldSigner();        // the page's one signer: its own, or a client's this page names; none where it offers none
// or, for a site that isn't a world: createWorldSigner({ at: { signer, window } })
signer.state;                        // "none" (no client offers one), "locked", "unlocked"
signer.onChange(() => {});
const note = await signer.sign({ kind: 1, content: "Hello", tags: [] });  // null if locked or refused
if (note) await publishEvent(relays, note);                               // sending it is yours to do
```

- Once allowed, your world stays allowed on that device until the visitor
  signs out of it there, or the signer's own limit (BitLogin's is thirty
  days). `signer.state` is "unlocked" from the first answer after a page
  load: nothing is asked again.
- A note (kind 1) and a reaction (kind 7) are signed once the visitor has
  allowed your world. Everything else is refused, and a refusal never says
  why. Three a minute, twenty an hour.
- What comes back carries `["nswp:world", "<your origin>"]`, put there by
  the signer. `sign()` returns only a note that checks out.
- `signer.unlock()` must be called from a press: a browser opens a window
  for nothing else. Never draw anything that looks like the visitor's
  sign-in, and never ask for a password: there is nothing you could do
  with one, and asking is how a visitor is robbed.
- Under Room, **Send out a post** is there whenever the visitor has a
  signer. Signed out, the row says where they sign in first, and pressing it
  opens that window. Signed in, it opens **My public feed**: their own posts,
  newest first, and the place to write another. It is the other side of the
  panel the chat is on (`controls.signal("toggle:feed")`,
  `hud.setChatOpen(true, "feed")`), and a panel of its own in a headset.
  Nothing said to the room is posted. A post goes to the relays the visitor
  says they write to, in their own relay list (NIP-65), and their earlier
  posts are read from the same. `addRoomControls(..., { noteRelays })`
  names the usual relays: where that list is looked for, and where a post
  goes for someone who has published none. `controls.feed.view()` has `{ ready, title, who, posts, loading,
  said, unsent }` if you draw it yourself; `unsent` is a post to put back in an empty box, for them to try again.
- A world has nothing more to do. `{ notes }` is for a visitor's own client,
  in a room of its own where they are already signed in: it gives a signer
  of its own in place of the world signer. A world never passes one: it has
  no key to sign with, and must not acquire one.
- Your site's security policy must let the client be embedded:
  `frame-src 'self' https:`.

### Which relays

Whatever a world sends for a visitor (a post, a save) goes to the relays
they say they write to, in their own relay list (NIP-65): that is where
anyone looking for it will look. The kit adds one thing, which is knowing
which relays are working.

```ts
import { askOwn, askSoon, askWell, sendWell } from "nswp-sdk/three";

const sent = await sendWell(event, { own: theirWriteRelays, usual: DEFAULT_RELAYS }); // { took, relays, own }
const got = await askWell(filter, { own: theirWriteRelays, usual: DEFAULT_RELAYS });
// For what a screen waits on: called soon after the first relay that has it, and once more when all have finished.
await askSoon(filter, { own: [], usual: DEFAULT_RELAYS }, (got, whole) => show(got, whole));
// A person's own note: their relay list found for you, and "none" said only when it is so.
const mine = await askOwn(filter, theirKey, { usual: DEFAULT_RELAYS, mine: { kept } }); // { events, state, relays, own }
```

- **A signed-in person's records can have more room on BitRelay** than
  anyone's do, once their account has claimed it. Saves use it by
  themselves. For what else your page sends for them (a score, an
  achievement, their bag, records of your own through `sendWell`), give
  `publish: worldPublish()`. It is called like
  `publishEvent` and answers the same. Where BitRelay asks for a sign-in,
  it hands the record to the visitor's sign-in address, which sends it as
  them. With an address that can't, everything stays as it was. Its answer
  for BitRelay says "restricted: … is full" where making room helps, and
  "rate-limited: … today …" where only the next day (UTC) does.
  A save that BitRelay hasn't said it has is remembered on the device, by
  its id. Where the visitor left halfway, the next visit finds it on their
  other relays and hands it over, some fifteen seconds after the world has
  loaded, and says nothing about it. A page that stays open does the same
  while something is owed: BitRelay is asked again about five minutes after a
  save it didn't answer, then less and less often, down to every half hour,
  and a few seconds after the page is back in sight or online. A page that tells people where a save
  is can ask `savesOwed(theirKey)`: the ids of those BitRelay still lacks.
  What was saved before the kit noted this stands in no such note. A page with
  a library of its own can give those records' ids, the ones that matter most
  first, and the kit hands over what BitRelay lacks:

  ```ts
  const { left, gone, why } = await handOverSaves(worldSigner(), ids, {
    may: (id) => (deleted.has(id) ? "never" : !playing), // asked before each; false: again in a while; a promise will do
    most: 40, // each takes from what they may save today
  });
  ```

  One at a time, in the same line as what they save now, so call it after your
  library has been read and leave it alone. It ends at the first "full" and at
  "no more today", clears nothing and says nothing. `why: "hour"` is no refusal:
  go on an hour later, or at the next visit. Never give it the ids in `gone` again.
  One that got no clear answer in two visits goes last by itself, whatever your order.
- **BitRelay is the first of the usual relays** (`BITRELAY`, at the head of
  `DEFAULT_RELAYS`), and always one more than would be asked without it, so
  no backup loses its place. It holds nobody up either: once the other
  relays have finished and one has answered, it is waited for half a second
  more (`RELAY_PICK.oneMoreMs`), by `queryRelays` and `publishEvent` too; what
  it says after comes to `onLate`. Its having nothing isn't taken for an
  answer, as it holds nothing older than itself.
  It refuses a question with more than 100 values of one tag, 500 authors or
  8 filters, and more than 20 open on a connection. `queryRelays` asks a
  larger one in parts (`RELAY_ASK_MOST`) and puts at most 8 on a connection;
  a relay that refuses any part has not answered. A world with a socket of
  its own keeps to these itself: `relayQuestions(filters)` cuts them.
  In an address (`naddr`) name `relayHints(relays)`: the first two, and
  BitRelay as well where it comes among them.
  Someone whose own relay list leaves it out
  isn't sent to it, or read from it as theirs. It refuses everything live
  (kinds 20000 to 29999): for those take `LIVE_RELAYS`, `ROOM_RELAYS`, or
  `liveRelays(named, usual)` for a list someone else wrote.
- **It remembers how each relay answered,** on the device, and puts the ones
  that have been answering first. Lately counts for more, and a relay that
  hasn't been tried for a week is given another chance.
- **`askSoon` doesn't wait for the slowest relay.** One silent relay used to
  hold a name or a score up for four seconds and more. `use` now has what was
  found 0.3 s after the first relay that has it finishes
  (`RELAY_PICK.soonMs`), and again with everything at the end. So take the
  newest version of a note each time, and say "not found" only when `whole`
  is true: another relay may still have it. Where an older version would do
  harm (who may come in, where a message is sent, which address a world is
  at), use `askWell`, which waits for them all.
- **Their own relays are never dropped** for being down. If fewer than three
  of them are up, the best of the usual relays are added, so what is sent is
  kept somewhere that is.
- **A note is sent once three relays took it** (`RELAY_PICK.took`), counted
  from what they said. Fewer: the rest of the usual relays are tried once,
  and `took` says how many have it, so you can tell the visitor and send it
  again later. The Bag says "Only 1 relay has it so far" and sends it again
  at the next look. **And a visitor's own newest note is put back** on the
  relays that answered a look without it: their own first, then the usual
  ones, up to six a look (`RELAY_PICK.mend`), each once a day. So it can
  reach more usual relays than `RELAY_PICK.usual` says for a send: a
  reader without their list looks there.
- **A person's own note always reaches at least one usual relay too**
  (`RELAY_PICK.usual`), however many of their own took it: a world that
  hasn't their relay list yet looks only there, and the list itself is
  found only there. Never a wrapped private message, which goes only where
  its reader said.
- **A relay that refuses for a sign-in or a payment takes no place.** Told
  from how it said no: CLOSED to a question, or OK false to a note, with
  "auth-required:" or "restricted:" (NIP-01), or a monitor's finding.
  Closed to reading and to writing are kept apart: a paid relay that
  refuses a note still answers a question. A challenge to sign in followed
  by an answer to the end is an answer like any other.
- **`askOwn` looks for a person's own note.** Their relay list is asked of
  the best of the usual relays while those are asked for the note, and
  taken once one has given it and the rest have had a second
  (`RELAY_PICK.graceMs`), or once all have answered, never waited for longer
  than six (`RELAY_PICK.listWaitMs`); their own relays are asked as it
  comes. Each step of the look is done the same way once something is
  found, so a relay that never answers holds nothing up once another has
  answered. `relaysOf(who, …)` gives a person's relays by the same rules,
  for sending something of theirs. With
  `mine`, the visitor's own note on their own device: where nothing is
  found, the rest of their relays (up to `RELAY_PICK.listed`, 24) are asked
  four at a time (`RELAY_PICK.wave`, three seconds each), then any that ran
  out of time once more for six (`RELAY_PICK.lateMs`); their newest note is
  put back on up to six relays that answered without it
  (`RELAY_PICK.mend`), each once a day; their relay list is kept on the
  device and put back on a usual relay that lacks it. `state` is "none"
  only once every relay there was to ask was asked and more than half of
  them, never fewer than three, answered to the end; otherwise
  "unreached", never "empty". A relay silent three times over more than a
  day has no more say in it until it answers. Someone else's note gets the
  first look only, and there half is enough.
- **If nothing takes it at all,** the rest of the usual relays are tried once.
- **If still nothing, there is a backup** (NIP-66). Relay monitors publish
  which relays they found working. The kit asks for that only then, takes
  relays that at least two monitors found open to anyone (no proof of who
  you are, no payment), and tries a few. The same when nothing answers a
  question. One monitor is never believed alone, and nothing depends on
  any of them: with no monitor to ask, everything is as it was.
  `relayBackup(false)` turns it off for a page. A private message is never
  sent to a backup: it goes where its reader said, or nowhere.
- **For a page that calls relays itself,** `queryBacked` and
  `publishBacked` (from `nswp-sdk/ui`) are called exactly as the core's
  `queryRelays` and `publishEvent`, with the backup behind them. A backup's
  "nothing here" says nothing of a person's notes: none was ever sent to it.
- **Before your page writes a first note of someone's** (their settings, a
  list), because it found none: ask
  `surelyNone(answer.relays, Date.now(), theirRelays)` (from `nswp-sdk/ui`).
  True only when every one of their relays answered and none had it, but for
  those that refuse to be read or have long been silent. False: keep what you
  have on the device, and look again later. A note written over one you only
  failed to reach is lost.
- What is remembered is about relays, never about a person, and is sent
  nowhere. A visitor's relay list is theirs: the kit never changes it.

Not built: taking a relay monitor's word (NIP-66) for relays the device has
never tried. A monitor's report is someone's claim, so it would only ever be
a first guess.

### Following people

A person's card in a room has **Follow** on it, for someone who came by
name, when your visitor is signed in, or can sign in from that press: then
they follow as soon as they have. There is nothing for you to add: it comes
with `addRoomControls`. It changes their own Nostr follow list
([NSWP-14](../protocol/14-people-and-messages.md)), the same one every other
Nostr client reads.

The first time in your world, their sign-in address asks them whether your
world may change who they follow. After that it works there without asking.
To use it yourself, say for a leaderboard row:

```ts
import { worldPeople, worldSigner } from "nswp-sdk/three";

const people = worldPeople();
if (worldSigner().more.includes("follows")) {
  const done = await people.follow(theirKey, "Ada"); // { ok, why, said }
  controls.say(done.said);
}
```

The menu also has a **Following** tab: who they follow, by name, with
unfollowing and following by a copied key. It is there for a visitor who is
signed in, and asks them once before it shows anything.

There is a **Messages** tab as well: their private messages (NIP-17), and a
conversation with one person on a panel of its own, beside the room's chat.
Each conversation is a row with the person's name and what is new; the one
that is up says "open". A person's card and the Following tab each have "Write to them, privately".
It asks them once, in their sign-in address's window, before your world can
send or read anything. You add nothing; and there is nothing for your code
to read: the kit holds the messages, and shows them to the visitor.

A **Sessions** tab is there only in a world served from a laptop whose
local server carries its owner's Sessions relay (docs/local-server.md, "The
Sessions relay, carried"): his Claude Code sessions, each a thread with him,
in the same panel, each reply under what it answers, written to with the
headset's keyboard and its microphone key. Each row says when the session
last started, what is new (a session saying it has started is never
counted), whether its owner's last message is still not answered, and
"open" for the thread that is up.
You add nothing here either. A deployed world never has it.

**For a client that fills these itself** (BitPortal's own Messages and
BitAgents panels, at `nswp-sdk/ui`):

- **Relays that ask the visitor to sign in.** Many inbox relays keep
  private messages for the person they're for, and give or take them only
  after a sign-in (NIP-42). Give `createMessages`' hand an
  `auth(relay, challenge)`, as the Sessions tab's hand has. It's asked only
  when a relay refuses with "auth-required:", and only for that relay, with
  the challenge that relay sent. It returns the signed kind 22242, or null.
  Without it, such a relay is passed over, as before. Core's `queryRelays`
  and `publishEvent` take the same `auth`, for a page that calls relays
  itself.
- **A suggested next message.** A conversation put up with
  `controls.letters.attach({ ..., suggestion: () => words })` shows those
  words faded in the box where the visitor writes: an agent's own suggested
  next prompt, as Claude Code and Codex show one. One press sends it: Tab or
  Send on the empty box at a desk, or the trigger on "Send it" in the
  headset. It's never sent on its own, and once it's sent the same words
  aren't suggested again. When there's no suggestion, nothing is drawn.
- **Each side of the panel keeps its own words.** What a visitor typed and
  hasn't sent waits with the room, the feed or the conversation it was typed
  for. If that goes away while they write, the box is let go of, the panel
  says so, and nothing is sent. Say which conversation it is with `key` in
  `controls.letters.attach({ ..., key })`: the other person's public key, or
  a session's id. Without it the words are forgotten once another
  conversation is put up. All of it is forgotten at sign-in and sign-out.

A world's own Messages tab can't sign in to relays yet: its signer, the
visitor's sign-in address, signs a relay sign-in only for the owner's
Sessions relay.

Where they haven't let your world yet, call `worldSigner().want(["follows"])`
and then `worldSigner().unlock()`, both from the same press. Don't ask on
arrival: ask when they press the thing that needs it.

### Keeping score

Optional. If your world keeps score, name a board and record what a visitor
makes ([NSWP-15](../protocol/15-scores.md)):

```ts
import { addScoreControls, createScores, worldPublish, worldSigner } from "nswp-sdk/three";

const scores = createScores({
  world: "37300:<your publisher key>:<your world's d>",
  worldUrl: location.origin,
  boards: [{ id: "lantern-run", title: "Lantern Run", order: "low", format: "time" }],
  hand: { pubkey: () => worldSigner().pubkey, sign: (w, b, s) => worldSigner().score(w, b, s) },
  publish: worldPublish(), // sent with the room their account has on BitRelay
});
addScoreControls(controls, { scores, signedIn: () => worldSigner().state === "unlocked" });

scores.record("lantern-run", 42_500); // a run just ended
```

- **Their best is kept on the device,** for anyone, as they make it.
- **Posting it is theirs to do,** from the Scores tab this adds to the menu.
  A posted score is public: it says they were here, and how they did.
- **The tab lists who else is on the board:** people they follow first,
  where they have let your world see who that is, then everyone else.
- **A score is a claim.** Nothing checks it, and the tab says so. Don't call
  anyone a winner or a record holder on it.

### Marking what they did

Optional, and built like scores. Name your achievements, and say when a
visitor earns one ([NSWP-16](../protocol/16-achievements.md)):

```ts
import { addAchievementControls, createAchievements, worldPublish, worldSigner } from "nswp-sdk/three";

const achievements = createAchievements({
  world: "37300:<your publisher key>:<your world's d>",
  worldUrl: location.origin,
  list: [
    { id: "all-twelve", title: "All twelve", about: "Catch every lantern in one run" },
    { id: "under-thirty", title: "Lamplighter", about: "In less than thirty seconds", hidden: true },
  ],
  hand: { pubkey: () => worldSigner().pubkey, sign: (w, id, title) => worldSigner().achieve(w, id, title) },
  publish: worldPublish(),
});
addAchievementControls(controls, { achievements, signedIn: () => worldSigner().state === "unlocked" });

achievements.earn("all-twelve"); // they just did it
```

- **What they earn is kept on the device,** for anyone, and they are told
  as it happens.
- **Showing it as theirs is their choice,** from the Achievements tab this
  adds. Shown, it is public.
- **A hidden one isn't named** until it is earned.
- **It is a claim.** Nothing checks it, and the tab says so.

### What people thought, on your doors

Optional. A door can say what the people your visitor follows thought of
where it leads ([NSWP-13](../protocol/13-ratings.md)):

```ts
import { createDoorRatings, worldPeople, worldSigner } from "nswp-sdk/three";

const signedIn = () => worldSigner().state === "unlocked";
const ratings = createDoorRatings({
  doors: [{ world: "37300:<publisher>:arcade", url: "https://arcade.example/" }],
  me: () => (signedIn() ? worldSigner().pubkey : null),
  counted: () => (signedIn() && worldSigner().more.includes("follows") ? worldPeople().follows() : null),
});
ratings.onChange(() => gate.setRating(ratings.mark("37300:<publisher>:arcade")));
void ratings.load();
```

A guest sees nothing and nothing is asked. Someone signed in sees their own
rating; the people they follow are counted once they have let your world
see who that is. Your world only shows ratings: giving one is done at the
visitor's own client.

### Keys in the menu

Left and right go along the menu's tabs, from anywhere in the menu that has
no use of its own for them (a box being typed in, a slider); Home and End
go to the first and last. The Tab key stops once on the strip, at the tab
that is up. A wheel turned over the strip slides it. While the menu has an
arrow key the world doesn't hear it.

### What they carry, and hold

A world has items unless its announcement says `none`
([NSWP-17](../protocol/17-items.md)). It draws the one thing each person
holds, and lets its visitor take something from their bag, by giving its
presence somewhere to fetch items from. A world that doesn't do this can't
draw them, and says `"items": "none"` in its announcement:

```ts
import { addBagControls, createBag, createItems, createPresence, worldPublish, worldSigner } from "nswp-sdk/three";

const items = createItems();
const presence = createPresence({ scene, camera, items, itemsRule: () => "allowed" /* …the rest */ });
const me = () => (worldSigner().state === "unlocked" ? worldSigner().pubkey : null);
addBagControls(controls, {
  bag: createBag({ me, publish: worldPublish() }),
  items,
  me,
  rule: () => "allowed",
  holding: () => presence.holding,
  hold: (item) => presence.setHolding(item),
});
```

- A guest has no Bag tab. Someone signed in looks through theirs and holds
  one thing; everyone in the room sees it.
- **Things for sale** (`createSelling`, as `selling` to `addBagControls`;
  [NSWP-10, "A maker's own note as the listing"](../protocol/10-identity.md)).
  A thing whose own note sells it through a platform (`readThingForSale`) is,
  to each visitor, free, not known yet, for sale, or theirs. Whether it is
  theirs is asked of their own sign-in address once per visit (`have`), and
  believed only on a receipt the kit checks itself (`readReceipt`). The Bag
  shows one that isn't theirs with its price and "Buy" where Hold or Wear
  would be, and nothing holds or wears it from any press. "Buy" is their
  sign-in address's own panel (`buy`), and once it is theirs the Bag says "You
  have this". Selling is in stage 2, pretend sats: no sign-in address sells a
  maker's own-kind note for real yet.
- **Closed, until the owner says** (`SELLING_OPEN`, a kit constant, false).
  While it is false nothing is bought. Only a trial on this machine's own
  address opens it (`open: true`), against a sandbox.
- **For sale, and not sold here** (`not-here`). A thing whose note says any
  word of a sale (`saysForSale` in the core) is never free. Where this page
  can't sell it, because selling is closed or because the kit can't read that
  sale, the Bag shows it with "This world can't sell this yet." (`NOT_SOLD_HERE`)
  where Hold or Wear would be. "Your look" tries it on the preview and doesn't
  wear it. Their sign-in address is still asked whether they have it, and
  someone who does holds and wears it as ever. `settled(thing)` waits for that
  answer. A world that passes the Bag no `selling` gets this from the kit.
- **Not known whether they have it** (`waits`, on `not-here` and
  `not-known`). `sign-in`: nobody is signed in. `again`: their sign-in
  address gave no answer, to this or to who is there. That is never taken for
  a no: it is asked again by itself for as long as the page is open
  (`ASK_AGAIN_MS`), and at once when they press Hold, Wear or "Check again".
  A page says whether anything was heard with `who`; for the kit's own signer
  that is `signerWho`. `SALE_WAITS` has the words. `settled(thing)` is false meanwhile, so what they arrived wearing
  waits, and goes on when the answer comes.
- **Theirs without an answer.** A receipt the kit has checked is kept on the
  device, for the one account that is signed in. On their next visit the thing
  is theirs at once, whether or not their sign-in address answers, and a
  "none" from it doesn't end that. The receipt is checked again each time it is
  read: its signature, this person, this thing, its last day, and the service's
  list of cancelled receipts. It goes from the device as they sign out here, or
  as somebody else signs in. A page that signs people in without the kit's
  signer calls `forgetReceipts()` when they sign out. `storage: null` keeps none.

  ```ts
  const selling = createSelling({ note: (thing) => items.note(thing), signer: () => (me() ? worldSigner() : null), who: signerWho, me });
  addBagControls(controls, { bag, items, selling, me, rule: () => "allowed", holding, hold });
  ```
- **Receipts taken back** (`createCancelled`; `readCancelled` in the core;
  [NSWP-10, "The receipts taken back"](../protocol/10-identity.md)). The kit
  keeps the newest signed list of cancelled receipts for each service it
  believes, never an older copy. `answer(mark, service)` says `cancelled`,
  `clear` or `unknown`: only `clear` lets a paid thing be drawn on someone
  else, and a list past its `validUntil` answers `unknown`. It fetches the
  service's list when asked with no copy in date, and again once the copy in
  hand is an hour old (`CANCELLED_FRESH_SECONDS`), never more than once in
  five minutes (`CANCELLED_RETRY_SEC`). Where a fetch fails it keeps using the
  copy in hand until its `validUntil`. Once the service splits its list (its
  route answers 409 `cancelled_list_split`), it reads the part for each mark
  it is asked about (`GET /v1/cancelled/<0-f>`). Where the service is silent
  it asks the usual relays for the same signed note. The newest copies stay on
  the device until their `validUntil` (`storage: null` keeps none), and a
  receipt on the list is asked about again each hour, so one given back counts
  again with the page open. `take(note)` takes a copy from anywhere else,
  since its signature is what counts. The proof
  check beside a held or worn thing (below) asks it.
- **Paid things on other people** (`createPaidShown`;
  [NSWP-10, "A paid thing held or worn shows its proof"](../protocol/10-identity.md)).
  Hand it to `createPresence` as `paid`, with the item store's `note` and a
  `createCancelled`. A thing whose own note says any word of a sale, one the
  kit can't read among them, is drawn on someone only beside a proof that checks out (the room word `proof:`): signed for that
  thing and the key their checked pass names, not run out, and not on a
  cancelled list in date. Otherwise they are seen holding or wearing nothing.
  The proof is checked when the thing is about to be drawn, and looked at
  again within the hour. Your own paid things go out the same way: hand
  presence `ownPaid` (`selling.own`, which gives the proof that came with the
  receipt) and `showsBought`, and call `presence.retellPaid()` when either
  changes. Then a paid thing is said to the room only with its proof, and not
  at all where the visitor turned "Show what I bought" off (the Bag's row,
  `setShowsBought`). All of it holds whether or not the kit sells anything
  itself. A world that passes no `paid` gets the kit's own, made from `items`.

  ```ts
  const cancelled = createCancelled();
  const paid = createPaidShown({ note: (thing) => items.note(thing), cancelled });
  const presence = createPresence({ /* … */ paid, ownPaid: (item) => selling.own(item), showsBought });
  selling.onChange(() => presence.retellPaid());
  onBoughtChange(() => presence.retellPaid());
  ```
- **Your world's own lists** ([NSWP-17, "A world's lists"](../protocol/17-items.md#a-worlds-lists)):
  hand the same `itemLists: () => ({ items_only, items_refused })` to
  `createPresence` and `addBagControls`, as your announcement says them.
  Presence hands it to play. Then an item you refuse isn't drawn on anyone
  and does nothing, its holder's Bag says "Not allowed here" on it, and it
  stays in their bag. Ask the core yourself with `itemAllowed(world, item)`.
  A door's sign takes the world itself (`gate.setItems(world)`) and says
  "Only some items here".
- Your world can't change a bag. Things are put in and taken out at the
  visitor's own client.
- **A thing's picture, anywhere you draw one yourself:** `createItemPreviews`
  from `nswp-sdk/three` is what the Bag's own pictures are made with. Give
  it what gives an item's model (`{ model, size? }`), and it answers a
  still or a turning picture of the item as a canvas. The same code as a
  world's Bag, so a thing looks the same wherever it is drawn. It needs the
  renderer, so it is in this entry and not in `nswp-sdk/bag`, which hands
  on only its type.
- **An item, or someone's name, that no relay has:** asked for on its own a
  few more times (`ITEM_ASK_AGAIN`: after 5 s, then 10 s), and meanwhile
  its "no answer" is kept: held 30 s, twice as long each time it gets none
  again, at the most 10 min (`NO_ANSWER_HOLD`, which `ITEM_ASK_AGAIN.hold`
  is). Whatever asks in between (a menu drawn every 400 ms, a list rebuilt
  as things change) is answered from what is known and starts no query of
  its own. Never ask from inside a draw: mark what you want, and ask after.
  A visitor's own "Look again" (`items.lookAgain`), or opening someone
  (`profiles.fetch(keys, { fresh: true })`), asks afresh at once. A list
  is told of a profile only when one arrived or changed, never of an empty
  answer.
- **Trying an item before it is published:** `createItems({ trying: [words] })`
  takes unsigned descriptions, each as an item under `TRYING_MAKER`, but only
  where the page's host is the builder's own (`isTryingHost`: localhost,
  127.0.0.1, ::1, `*.localhost`, `*.test`, or a private network address) and
  never anywhere else. The Bag shows each as "Try: …", saying it is seen only
  by you (`TRYING_WORDS`), and one press holds it. It is never put in a bag,
  never said to the room. A file it names on the page's own host is fetched
  from the page itself, at that file's path, so a page served over plain http
  (the template's `npm run dev`) works too; every file is checked by hash ([NSWP-17, "Trying an item before it is published"](../protocol/17-items.md#trying-an-item-before-it-is-published)).
- Each person fetches what another holds for themselves, checks it against
  its hash, and counts it (`ITEM_BUDGET`). Where it fails, a plain marker of
  its size is drawn.
- **Your page has to be let fetch models from wherever makers keep them:**
  `connect-src` with `https:`. A world with no items shouldn't have that.
- **Every page that draws a model needs `blob:` in `connect-src`,** items or
  none: three's loader takes a model's own pictures out of its file through
  `blob:` addresses, and in Chromium it fetches them. Without it, no model's
  pictures load: a model is drawn without them. The Docent (people's
  figure) is still drawn in its paint, a plain picture in place of its own.
- **A ray target, collider or stand-in that never draws itself: `skipWhileHidden(mesh)` (from `nswp-sdk/three`).**
  Each frame three goes through every mesh and sprite in view, tests it against both eyes' views, gets its buffers
  ready and works out its distance, and only then sees that its material is hidden. `skipWhileHidden` makes it pass
  over the object while its material is hidden (`material.visible = false`), so none of that is done; it still goes
  through its children, rays still find it, and once shown again it is drawn as before. Nothing drawn changes. The
  kit does it for its own: each doorway's opening, light and frame, each offer tile and its column, each label on the
  atlas, each portal window while the shared draw draws it. In BitPortal's Cyberspace they were 228 of the 280 objects
  three went through each frame. A skinned mesh is left as it is (rays through it read bones worked out there).
- **Still scenery of many objects: `keepStill(group)` (from `nswp-sdk/three`), never round anything that moves on its
  own.** People, agents, NPCs, held things, animated models, doors that swing: a group holding any of them must not be
  kept still, or must call `moved()` after every move; keep them outside it. Each frame three walks every object
  in the scene to work out where it is, moved or not, and the time is in the visiting, not the sums: BitPortal's
  Cyberspace hall is 614 objects, and the walk was about 0.8 ms of a 4.5 ms headset frame on a phone-speed processor.
  `keepStill(hall)` leaves the group and everything in it out of the walk while nothing about it changes. It is walked
  again, all of it, the frame after the group itself moves, the frame after what it stands in moves, the frame after
  anything is added anywhere inside it, and the frame after `moved()` on what `keepStill` returned. In Cyberspace,
  keeping its 359-object hall still took the walk from 0.8 to 0.4 ms a frame, with every object exactly where three
  puts it. Keep what moves by itself (an animated model, a swinging door, a figure) outside it, or call `moved()` after
  each move; `scene.updateMatrixWorld(true)` does not reach inside. A move made inside without `moved()` is found
  within `STILL_CHECK_EVERY` frames (60): a console line names it and the group is walked every frame again from then
  on, so a slip is a moment's lag, never a lasting wrong picture. `release()` hands it back to three's walk. It changes
  nothing drawn; a flat scene of a few hundred separate things gains little (the Grove's whole scene is 264 objects).
- **A skinned model of your own: `shareSkeletons(model)` (from `nswp-sdk/three`) before it is first drawn.** Three's loader, and its
  skinned clone, give every skinned mesh a skeleton of its own, even where a model's meshes share one skin (its
  pieces, its levels of detail). The renderer works out each skeleton's bones and sends them to the graphics card
  once a frame for every one in view, so a figure of three pieces does it three times. `shareSkeletons` gives the
  meshes that move with the same bones at the same rests one skeleton between them; what is drawn is the same. The
  Docent and every wearer's look do it already (the Cathedral's twelve singers went from 36 sends a frame to 12). At
  every level of detail a Docent is also one draw, not three: its body, eye and chest are one mesh in one material,
  and look as they did (200 Docents far off: 600 draws before, 200 now; the Cathedral at a desk by the stage, 59 draws
  before, 35 now). Its look's accessory (worn at the near two levels) is in that one draw too, held by the head's bone,
  so a Docent near by is one draw and not two (`accessoryInOneDraw`; the Cathedral's band in a headset: 7 to 13 calls
  fewer an eye by the stage); a hat a Docent wears is still its own. Which of its three meshes
  is drawn goes by how tall it is on the screen (`DOCENT_MESH`: the finest from 600 pixels, the middle from 160, the
  plainest under that, changed only 10% past each), never finer than its level, while what it wears and does keeps to
  `DOCENT_LIMITS`' distances: a choir across the room is drawn plainest and looks the same (the Cathedral with the
  Messiah's band at the stage: 135k triangles at a desk, about 72k).
- **Is anything in the way of the floor? `floorIsClear(raycaster, floorPoint, roots, { skip })`** (from `nswp-sdk/three`),
  for a ring on the floor under a hovering pointer, where a press would take the visitor. Pointing at a pillar is not
  pointing at the floor behind it. It tries each shown, opaque mesh under `roots` (nothing in a hidden group) by its
  box in the world: a figure by the box round its bones, anything smaller than 6 m where its box is. Only a large mesh,
  or one round the eye (a hall's own walls), is tried by its triangles, in runs, each run's box first. `skip` says what
  is never in the way, with all it holds: the sky, the ground, the reticle. Trying every triangle of every mesh with
  three's ray cast took 32–34% of a desk's time with a mouse over the Cathedral; this takes 3.6–3.9%. A box is
  a little larger than what it holds, so just round a small thing the ring may not show where a triangle would have let
  it. The worlds page calls it for you.
- **WebAssembly isn't in a page's rules unless the world needs it.** A world
  whose engine is shipped as WebAssembly (Godot, a voice or a physics engine)
  needs `'wasm-unsafe-eval'` in `script-src`. No other world does: it lets a
  page compile code at runtime from bytes it fetched. In a world made from the
  template it is one line in `world.json`, beside `world`: `"webassembly": true`,
  the owner's choice. `'unsafe-eval'` is never needed.
- **Try a page under the rules it goes out with.** The local server
  (`scripts/serve-local.mjs`) and the kit's own trials (`siteRules` in
  `trials/lib.mjs`) send each build's own headers, read from what the build
  wrote (`scripts/site-headers.mjs`), so nothing passes locally that a live
  site refuses.
- The visitor's own switch, "Items: off", holds in every world
  (`showsItems`).
- A visitor's own client, which can change the bag, may pass `offered`: a
  few items to put in with one press. A world never does.
- A client may start someone's first bag with things of its own (a guest's
  starter set): `bag.start(items)`, one note and one signature. It writes
  only where there is surely none (enough of their relays answered, every
  relay on their own list was asked, and the device keeps none), and never
  over a bag found anywhere. A world never does.
- **Items that do something** (a blaster that sends out darts) need three
  more things from your world:
  - `itemScripts: true` and `sounds` on `createPresence`, to let an item's
    own logic run and be heard;
  - the locked box served as `item-box.html` beside your page: write out
    `ITEM_BOX_HTML` from `@nswp/core`, serve it with exactly `ITEM_BOX_CSP`
    as its Content-Security-Policy, and leave your world's own content
    rules off that one page;
  - `addItemControls(controls, { play: () => presence.play, holdingHand: () => presence.holdingHand, dom: renderer.domElement })`
    for the two presses, and a call to its `trigger(hand)` where you handle
    a headset's trigger, after your own console.
- **What runs them is a file of its own** (`play-late.ts`), so a first visit
  doesn't carry it. It is asked for as soon as your world reads the note of
  a thing that acts: one laid there, one in a Bag that is opened, one in
  somebody's hand. `presence.play` is there from the start and takes
  everything meanwhile. Taken in hand early, such a thing comes to hand with
  the file (six seconds at most), and after 0.6 s it is said to need a
  moment. Where the file doesn't come, the thing is in hand all the same and
  says so (`play.notReady` has the words); it is asked for again by itself
  and at each press, and a press is kept for three seconds and carried out
  once. A build that makes one file of everything has it in there.
- Where you handle a press on the view yourself, ask `pressOf(way, hit)`
  (below, "One rule decides every press") with `item: { heldMs }` where
  something in hand does something. Where it answers `item`, call
  `itemControls.tap(raycaster.ray, heldMs)`: it returns true when the press
  was the item's, and you do nothing more with it. A press held (`TAP_MS`
  or longer) is still yours, for walking or a door.
- Pass `sight: (on) => presence.setSighting(on)` to `addItemControls` for
  aiming along an item's sight, and `theme` to `createPresence` so that how
  a visitor is shown is in your world's colour.
- Things an item sends out stick to any mesh of your scene. Nothing of
  yours has to be an item. Give `solid` to say what isn't solid, and
  `onStruck` to be told what was struck and decide what that means.
- A bullet (NSWP-17, "A bullet") leaves a mark and dust or sparks by what it
  strikes. The kit goes by the look and the name of your meshes. Say it
  yourself with `mesh.userData.nswpMadeOf = "wood"` (or `concrete`, `metal`,
  `ground`, `water`, `glass`), on the mesh or anything it stands in, or a
  function of the hit where one mesh is made of several things.
- On concrete, metal and wood the mark is a hole. It lies on your mesh's own
  triangles, so it goes on round an edge or a pipe, and has depth up close.
  It is lit like a `MeshLambertMaterial` of your scene; goes along with what
  moves; and goes when that does. Swap a mesh's geometry, or raise
  `needsUpdate` on its positions, and it is cut again from what is there now.
  At most 32, the oldest going first, in one draw. You have nothing to do.
- The kit looks through your scene for what a shot can strike every 1.5
  seconds, and leaves out what is hidden. A mesh you show now and then, such
  as a wall's finer one close by, says `mesh.userData.nswpComesAndGoes = true`.
  Then it is struck as soon as it is drawn, and never while it is hidden.
- A visitor whose world has an older kit sees the same item send a slow dart
  at 40 m/s. It falls sooner and lands elsewhere than the bullet you see.
- In a world that says nothing about items, the tab still shows the bag,
  says nothing carried works there, and offers nothing to hold.

### What someone has done, on their card

Optional. Where your world keeps score or marks achievements, a person's
card (in People, and in Following) can say where they stand and what they
show:

```ts
import { worldPersonLines } from "nswp-sdk/three";

const about = worldPersonLines({ scores, achievements });
addRoomControls(controls, presence, { about });
```

It reads your world's own boards and achievements, once, when a card is
first shown, and asks no relay about the person on it.

### Keeping their progress

A world with something to remember for a visitor keeps it as a save
([NSWP-12](../protocol/12-saves.md)):

```ts
import { worldSaves } from "nswp-sdk/three";

const saves = worldSaves();
const last = await saves.load();                    // { data, at, from: "account" | "device" } or null
const r = await saves.save(JSON.stringify(state));  // { kept: "account" | "device" | "nowhere", said, later? }
```

- **A save is text,** the world's own, 32 KB at most, in a slot (`"main"`
  unless you name another). `saves.clear(slot)` empties one.
- **It is kept on the device at once,** whoever they are. For a visitor who
  is signed in here it is also kept with their account, on their own relays,
  encrypted so that only they can read it. `load` gives the newer of the two.
- **Save as often as you like, within reason:** the first goes to their
  account at once, then the newest at most every five minutes, and as they
  leave by a door or the page is hidden. Until then `later` is true and
  `r.said` says so. Closing the tab sends it too where a relay's connection
  is still open (30 seconds after it was last used). Otherwise, or in a
  crash, another device may be up to five minutes behind; this device never
  is, and sends it the next time the world is opened.
- **An older copy never replaces a newer one.** Opening a world signs nothing
  that was signed before. With their relays out of reach, `load` gives this
  device's copy with `away: true`, the menu says so, and nothing is sent until
  they have been asked. Where `load` gives null, `saves.looked(slot)` says which
  it was: "none", or "unreached" (there may be one that isn't here yet).
- **Where two devices both went on,** the newer save is used and the other is
  kept on this device for 30 days (three for each slot). The menu says so, and
  offers it under You: "Use your other save, 14 Dec, 18:20". Pressed twice,
  it becomes the save and the world opens again with it. `addViewControls`
  adds the row; a world with its own menu has `saves.others()`,
  `saves.useOther(slot, at)` and `addSavesControls(controls)`.
- **A Save button is different:** pass `{ now: true }` where the visitor
  pressed for it (`saves.save(data, slot, { now: true })`), and it goes at
  once.
- **A world reaches its own saves and nobody else's.** It never says where
  one is kept: their signer works that out from the site's address.
- **Say where it went** when it matters: `r.said` is words for them ("Saved
  to your account", "Saved on this device. Sign in to keep it with your
  account").
- **Load again when they sign in** (`worldSigner().onChange`): they may have
  a save from another device. The Arcade does this for its best time.
- A signer has to implement its side. Until the visitor's does, `kept` is
  `"device"`, and nothing else changes for the world.

### Saves too large for a save

`worldSaves()` holds small things. A world people build in, whose saves run
to many kilobytes, can keep them as files in a folder of its own among the
visitor's files ([NSWP-10](../protocol/10-identity.md), "A site's own
folder"). They allow it once, on their sign-in address's page, and from then
on it saves with no question. No sign-in address offers it yet, so
`signer.own` is null everywhere for now: write for both.

```ts
import { worldSigner } from "nswp-sdk/three";

const signer = worldSigner();
signer.useOwnFiles({ name: "the Forge", saves: "worlds" }); // once, as the page starts: its line stands in the sign-in's Allow

async function saveWorld(pressed: boolean) {
  const own = signer.own; // null: not here. Save as you do without it
  if (!own) return saveOldWay();
  const kept = await own.put({ key: worldId, name: worldName, bytes: pack(), type: "application/gzip", base: openVersion, ask: pressed });
  if (kept.is === "saved") openVersion = kept.file;
  else if (kept.is === "refused" && kept.why === "newer") askWhichToKeep(kept.files);
  else keepOnThisDevice(kept);
}
```

- **`ask: true` only from a press.** It opens the sign-in address's window
  where they haven't allowed it, and goes on with the save after their yes.
  A save your page makes by itself leaves it out.
- **`not-allowed` and `unanswered`:** after their own no (`not-allowed`) a
  save doesn't ask again in this visit, so put a button of your own beside it
  that calls `own.ask()`. `unanswered` means that the question ended with
  neither: its window went first, say. Nothing was sent. Don't call it a no:
  the next press on Save asks again, and a save by itself never does. Say, for
  example, "Nobody answered BitLogin's question, so this version is only on
  this device. Press Save to be asked again."
- **`unknown` is not a no.** The bytes may have arrived. Look for their
  `sha256` in `await own.list(key)` before you say it wasn't saved.
- **`newer`:** another device saved since `base`. Nothing was lost and
  nothing was saved. Ask the person; to go on from here, save with the
  newest as `base`.
- **`uses`** names every earlier file a version needs, where you save only
  what changed. On `missing`, send a whole one. A file whose own version has
  been cleared stands in no list, so `get` has no hash to hold it to: keep
  the hash of each part in the file that names it, and check it yourself.
- **To open the newest,** take `newest` from `own.list(key)`, not the latest
  `at`: two devices' clocks may differ.
- **In a headset** the yes can't be given where the browser shows no
  windows: `why: "in-headset"`, with words to show once. Save as before.

### Talking with a character

A character's conversation is the world's own data: branching lines, what
the visitor may answer, and what each answer changes. `nswp-sdk/dialogue`
checks it and runs it, with no three.js
([dialogue-into-the-kit](backlog/dialogue-into-the-kit.md); from the agents
playground's bartender):

```ts
import { checkConversation, DialogueRunner, savedStories, type Conversation } from "nswp-sdk/dialogue";
import { worldSaves } from "nswp-sdk/three";

const problems = checkConversation(conversation, { things: ["lamp"], scenes: ["bow"] }); // [] when it is sound
const stories = await savedStories(worldSaves());
const talk = new DialogueRunner(conversation, { world: "garden", visitor: "me", store: stories, say: (line) => show(line) });
let turn = talk.open();          // { point, says, options: [{ index, say }] }
turn = talk.choose(0);           // the next turn, or null when it ends
talk.answer("an apple please");  // their own words, matched to an option shown, with no model
talk.leave();                    // they walked away
```

- **A conversation** has points. Each says a line (or the first of several
  whose conditions hold) and offers options, each leading to another point
  or to `"end"`. A point with no options ends it.
- **Conditions** are a flag, how the character feels about them
  (`attitude`, -10 to 10), a thing's state, something the world saw them do
  (`talk.note("picked")`), a point visited, an item they carry, or an
  achievement from a world it names in `takesFrom`. A condition on something
  brought from elsewhere asks for `claimed` (their word, which holds now) or
  `granted` (signed by the world that gave it, which holds nowhere yet).
- **Effects** set a flag (`shared` for everyone in the world), change the
  attitude, write a line in their quest log (`talk.quest`), give the
  character's body an order (`order`, which the world checks and carries
  out), or play a scene the world gave by id (`play`). Nothing a visitor or a
  model writes becomes an effect.
- **Check it before it ships:** `checkConversation` names every point that
  leads nowhere, that nothing reaches, or whose every option could be
  hidden; and every condition or effect it can't read.
- **The story is a save:** `savedStories(saves)` keeps each world's story
  in one slot (`"story"`), on the device at once and with their account
  when they are signed in, so it is there on their next device. It writes
  at most once a minute (a save may be written 60 times an hour), the last
  change always: `stories.flush()` writes now, and hiding the page does
  too. `memoryStore()` keeps nothing past the visit.
- **Shared flags** are kept with the visitor's own save unless the world
  passes its own place for them (`savedStories(saves, { shared })`).
- **Lines are text**, shown and spoken, never run. `baked` ships lines said
  in character once, by `"point/variant"`; a `voice` is a mind's, for the
  paid tiers, and none is in the kit.

#### The panel: `addTalk`

```ts
import { addTalk } from "nswp-sdk/three";

const talk = addTalk(controls, { who: docent.group, name: "Guide", conversation, host: { world: "garden", visitor: "me", store: stories },
  camera, parent: scene, presenting: () => renderer.xr.isPresenting });
// each frame:
talk.update(dt);
```

In our own worlds' page it is one line, `kit.talk({ who, name, conversation })`: the page hangs it, keeps the story
in the visitor's saves for the world, and moves it each frame.

- **Using them opens it:** `use` is said of `who` ("Talk to Guide", or the
  world's own `says`). A click on them at a casual desk, a tap, the trigger
  pointed at them, or F with them ahead at an intense desk. Further off than
  a press reaches, the visitor walks there first, as for any thing.
- **A panel in the sheet's look** hangs between them and the visitor, to
  the side, its near edge clear of their face (`TALK_PANEL.beside`), turned
  to the visitor: their name, their line, then
  the visitor's lines, with Goodbye last unless the conversation has its
  own farewell. On a phone it hangs nearer, so the lines are larger. On a
  screen all of it is always in view: on a phone held upright it comes in
  front of them, its top under their face so the face is still seen
  (`TALK_PANEL.underFace`), and further off if it must.
- **Each line is a thing `interact` means:** a click, a tap, or pointing
  and the trigger says it, through the same press as everything else. The
  press that opened it never chooses (400 ms). The line under a mouse is
  marked, and in a headset the line a hand points at is lit, and no other; only a press on it says it. In a page
  of your own that points with `createMenuAim`, hand it the open ones: `own: () => (talk.isOpen ? [talk] : [])`.
- **A click, moving the intense way:** with the mouse the view's, a click
  says the lit line, as F does. A line can't be taken back, so a click counts
  only once the lines have stood 0.6 s (`CLICK_AFTER_MS`) with the lit one in
  view; one click says one, and never the press that opened it. While the
  mouse is still free, its pointer shows, the view holds still, and a press on
  a line says that line and leaves the mouse free; a press beside the panel
  takes the mouse. None of these uses, fires or takes what is behind the
  panel. In a page of your own that hears presses on the window itself, ask
  `repliesUp()` first, and do nothing while it is true. It is false on a touch
  screen, the casual way and in a headset, where a line is pressed where it is.
- **Keys at a desk, while it is open:** ↑ and ↓, or the wheel, move the
  mark; F or Enter says it. They are its own then: they don't walk or use
  what is ahead. W and S still walk; ← and → still step. On a casual desk
  Escape leaves; on an intense desk Escape is the menu's. The number row
  is never its: it stays the bar's.
- **In a headset** the stick isn't taken: it walks. The wrist menu opens
  as ever while it is up.
- **It ends** at Goodbye, when the conversation ends (its last line stays
  three seconds), or when the visitor walks 4.5 m away. Then the story is
  saved at once (`flush`).
- **A face that speaks:** give `face` a Docent (`createDocent`; anything with
  `speaking(seconds)` will do). Each line said, its eye shows the artist's
  speaking faces in turn (`DOCENT_SPEAKING`: smile, then curious, a mouth
  shutting and opening) for as long as the line takes to say
  (`lineSeconds`: about 15 characters a second, 0.8 to 6 s), then settles
  back to what it showed; closing stops it.
- **A Docent that talks** is posed from its head in the room, its `group` left
  at the scene's origin (as every Docent the kit draws): put its `head` where
  it stands, at `DOCENT_STANDING_EYES`. Give `who` something standing there
  that a press can meet: the Tour's guide has an unseen capsule round it
  (`MeshBasicMaterial({ visible: false })`; a ray still meets it). The Tour's
  guide (`sites/tour/src/main.ts`, its words in `guide.ts`) is the first:
  beside the first ring, in sight as visitors arrive, turned to whoever it
  talks with.
- **A voice:** give `voice` (below) and each line is heard as well as shown.

### A character's voice

`nswp-sdk/voice`: a character's lines heard, in a voice made in the page by CHIMERA, a model of a body speaking. It
is the playground's voice, moved into the kit (the owner, 2026-12-15: "Yes to all"). Nothing is recorded and nothing
is sent anywhere: each line is made from its words on the visitor's own machine, and costs nothing.

```ts
import { createVoice } from "nswp-sdk/voice";
const voice = createVoice({ out: { context: sounds.context, destination: sounds.input("effects") } });
addTalk(controls, { who, name: "Guide", conversation, host, camera, parent: scene, presenting, voice });
```

In our own worlds' page it is one word: `kit.talk({ who, name, conversation, voice: true })`, or a voice given
(`voice: "woman"`, or the numbers below).

- **A world switches it on.** Its files (the engine, its pronunciation dictionary and its audio-thread script, 2.1 MB
  with their licences: the kit's one copy of CHIMERA in `packages/sdk/assets/chimera/60ae9f9/` and the script in
  `packages/sdk/assets/voice/`, `PROVENANCE.md`) are served by the world at `voice/kit/`. The
  engine is WebAssembly, so the world's rules must allow it. In our worlds both are one word each in the world's
  `sites/sites.json` entry, `"webassembly": true` and `"voice": true` (the build refuses the second without the
  first), and only that world gets the files. The Tour is the first. A world that doesn't switch it on has none of it,
  and doesn't fetch the module either: our page loads it when a character first asks.
- **Where it can't speak** (no files, rules that refuse WebAssembly, a browser with no AudioWorklet, sound not let out
  yet), nothing is heard, and every line is shown as ever. Nothing waits on it.
- **Heard as the world's sound:** at the visitor's own effects volume, in the room's echo, through the one limiter,
  and from where the character stands (`talkHeardFrom`: left or right of the way the visitor faces). "All sound off"
  silences it. The press that uses the character is the press that lets sound out.
- **Each character has its own voice,** drawn from its name, the same every visit and on every machine
  (`voiceByName`); or one given: `"low"`, `"mid"`, `"high"`, `"woman"`, `"small"` (`LOOKS`), or the numbers that
  differ (`{ pitch, rate, female, child, roughness, breathiness }`).
- **No waiting:** a line is made a sentence at a time and heard once its first part is ready (`partsOf`); the lines a
  character may say next are made while the visitor chooses (the runner's `expect`); each part made is kept in the
  visitor's browser (`linesInBrowser`, at most 60 MB, the longest unused let go first), so the next visit has it at
  once. A line that waited over 6 s behind the same voice is let go, not said late. The next line, closing the
  panel, or walking away stops what is being said.
- **Mood words:** a line may carry a cue in brackets before the words it colours, `"[whispers] Over here."`, and an
  emoji. Neither is said: the cue shades the voice (softer, quicker, higher: `moodDials`), and only the cues on the
  kit's list (`CUES`) pass. A bracket no one chose ("[explosion]") is dropped.
- **For a trial:** `voice.status()` says how many lines were made and played, and how loud the last one was where it
  left (`out`, from 0): a line really went out.
- **A world with its own engine** (Godot) isn't given it: the kit's voice is a three.js world's for now.

### Who someone is

Choosing someone, from People or by the picture over their head, puts a card
at the head of the People section: their picture, name, whether they came by
name, their key, and what they wrote about themselves. `addRoomControls`
does it. On a flat screen it is in the menu; in a headset, on the console.

A section of your own can have a card too:

```js
controls.addSection({ id: "shop", label: "Shop", card: () => ({
  title: "The keeper", tag: "", proven: false, sub: "Open until six", copy: "",
  text: "", picture: "", color: "#ffb65c", now: [],
}) });
```

Every field is plain text. `text` is drawn as a quotation: for a person it
is what they say about themselves, and never the world's word for it.
`picture` is fetched with `loadPicture` and nothing else.

### What people write

Join a room and there is written chat, with nothing to add: `addRoomControls`
wires it. A line someone writes is drawn over their head for a few seconds,
and listed in a panel.

- **On a flat screen** the panel is at the right-hand side (across the
  bottom on a phone). Put away, the newest lines pass by for a few seconds.
  Enter or T opens it to write in; Enter sends; Enter on an empty line, or
  Escape, puts it away. No key pressed in its field reaches your world.
- **In a headset** it is a panel of the visitor's own, pinned beside them
  until they move it. Its one button puts the kit's keyboard up, with its
  Speak and Paste keys.
- **A link in a line** (an https address) is shown whole, in the accent and
  underlined, on a flat screen and in a headset. It can be pressed once your
  page says how to go through one: `controls.chat.onFollow(fn)`. Someone else
  wrote it, so it is a door chosen for the visitor: go with `portal.go({ url },
  { ask: true, ... })`, and their Airlock shows the whole card whatever "Ask at
  each door" says. The worlds page and the template shut the crossing's room
  first, naming the address's host, and say "That link didn't open" if the
  browser said no. Until `onFollow`, a link is only words.
- **The control** is `room-chat`, on the taskbar once a room is joined, with
  a count of what hasn't been read. `room-chat-show` is the visitor's switch;
  `showsChat()` reads it.

```js
controls.chat.view();              // { ready, title, lines, unread, limit, version }
controls.chat.send("Hello");       // says it; returns a few words if it couldn't be said
controls.chat.onFollow((url) => portal.go({ url }, { ask: true, xrSession })); // a link pressed in a line
chatParts("see https://a.example/");  // [{ text: "see " }, { text: "https://a.example/", link: "https://a.example/" }]
controls.signal("toggle:chat");    // open the panel, or put it away
presence.whereIs(pubkey);          // { distance, pan }: where someone is from the visitor's head
controls.setKeys({ chat: null });  // your world needs T and Enter for itself
createPresence({ ..., bubbles: false }); // you draw what people write your own way
presence.session.on("said", (member, line) => {}); // every line, the visitor's own included
```

A line that arrives is heard as well: the `chat` cue, played from where its
writer stands (`sounds.play("chat", { distance, pan })`). It is quieter and
duller the further off they are, never silent, and nothing like the kit's
`notice`. A theme can give `chat` a file of its own, or `null` for none.

A line is plain text, already cleaned: draw it as text and as nothing else.
Never make a link in one open by itself, and never fetch anything a line
names. What the rules are, and why, is in
[NSWP-06](../protocol/06-rooms.md), "Words".

### One order everywhere

`controls.view()` puts the things every place has in one order, whatever
order your code added them in (`STANDARD_ORDER`): home, doors, the headset,
the room, the microphone, chat, jump. So the taskbar and its number keys are the
same in every world. Your own controls follow in the order you added them.
Sections have a standard order too, and "Sound" and "Display" are part of
it. `hud.setOpen(true, "sound")` brings the menu up on a section by name.
Named a section the menu doesn't have yet, it comes up where it last was,
and goes to that section if you add it within two seconds
(`MENU_SHOW_KEEP_MS`), unless the visitor has chosen another or put the
menu away.

## Sharing the screen with a world's own interface

A world with an interface of its own leads, and the kit stays out of its way
(spec §21.3). Three levels, set at the start or changed as the world goes:

```ts
const controls = createControls({ title, presence: "quiet", corner: "top-right", keys: { hotbar: false } });

controls.setPresence("full");   // a world with no interface of its own
controls.setPresence("quiet");  // a game: the same console, the keyboard the world's
controls.setPresence("hidden"); // a cutscene, or a world that draws these itself

controls.setPlaying(true);      // a round begins: the bar steps aside, one mark in the corner
                                // (a second and a half later where no press of theirs began it, so a press on its way still lands)
controls.setPlaying(false);     // the round is over: the bar is back at once
```

| Level | Flat screen | Headset |
|---|---|---|
| `"full"` | Name, hotbar, the menu's button (the mark, no words; "Menu, M" on hover with a mouse), and the world's own tile beside it if it has one | The arch on a forearm turned palm up |
| `"quiet"` | The same as `"full"`, in every world. The keyboard is the world's: the bar's number keys, M and T are off (the summons stays) | The same as `"full"` |
| `"hidden"` | Nothing | Nothing, until the visitor summons it or the world calls `xrConsole.setOpen(true)` or `hud.setOpen(true)` |
| While a round is played (`setPlaying(true)`, any level but hidden), or `"quiet"`, or the mouse taken | What the kit does, in every world: only the faint mark in the chosen corner. The summons (`~`) brings the whole HUD up in its own places, lets the mouse go and leaves full screen alone; Enter, the arrows or a click move between its menus and the number keys press its bar; `~` or Escape puts it all away. With a free mouse, moving it into the mark's corner does the same. On a phone the mark floats alone, smaller, with no tile behind it: a tap brings the HUD up, a tap on the game puts it away. A world with a tile of its own has its menu opened first, the arch at the head of its tabs; the first time, a line says "BitPortal's menu: the arch, or ← then Enter." | The arch on a forearm turned palm up; select it |

**A game with its own menu** follows [the game standard](world-owned-interface.md) on top of that. Keep the Arch clear. The menu key and two-finger hold summon the game's UI (its `worldMenu`, with `press` for a menu the game draws itself). Only activating the Arch opens the visitor interface, and the Arch is a toggle: while that is up, the game's mark is in the Arch's spot and goes back to the game ("The Arch is a toggle" in the game standard): `worldMenu({ name, icon, press, toggle: true })` ("The world's tile"). The kit's own renderer can expand on hover and show a full bar, so check both behaviours when adapting it for a game.

The menu's button is the mark in every form: a lit doorway in a glass tile, in the world's colours, with no words. Its name, "Menu", is read aloud, and its key opens it; with a mouse, a hint says both on hover. While the page holds the mouse (moving the intense way at a desk) nothing can be hovered, so the key stands on the button's corner, as the bar's keys have theirs: M, the key you gave the menu with `setKeys`, or Esc where the menu has none; on the mark in the corner it is ~. It goes as soon as the pointer is free, and a world in a client's frame has it on the client's button. Nothing to do for a world. `markSvg()` (from `nswp-sdk/ui`) gives the same mark as a picture, from the same numbers, for a page's or an app's icon: `markSvg({ accent: "#4fd08b" })` in a place's own colour, `markSvg({ tile: false })` for the doorway alone. The kit's own pictures of it are in `packages/sdk/assets/mark/` (`mark.svg`, `mark-tile.svg`, and the tile at 180, 192 and 512, and 512 maskable), made by `sh scripts/heavy.sh npx tsx scripts/make-mark.mjs`; `--accent '#rrggbb' --out <dir>` makes a set in another colour. Each reference site's page has the mark as its icon, in its own accent, and the tile for a phone's home screen.

- **The summons.** At every level, and whatever the world has done with the
  keys, the visitor can bring the controls up with the one gesture that is
  theirs in every world ([NSWP-11](../protocol/11-the-visitors-console.md)):
  the key left of 1 at a desk (alone: Shift with it is yours, for a console
  of your own), a tap on the mark or two fingers held still on a touch
  screen, a hand turned palm up (or a wrist to the eyes) in a headset. `mountHud` and the headset's
  console listen for them before your page hears anything, so you can't
  take them by accident, and there is nothing to wire. Every controller
  button is yours. Never bind a gameplay action to the summons.
- **The world's tile.** A world with a menu of its own puts its tile beside
  the arch, and the visitor's summons opens the world's menu first (below).
- **Escape that puts the sheet away is the kit's alone.** It is heard first
  and consumed, so a game's own Escape (its back or pause) doesn't act on the
  same press (the game standard's "Consume dismissal").
- **Coming and going.** The sheet is drawn over everything while it is up.
  `controls.onSignal` says `menuOpen` and `menuClose` (and `menuTab` when the
  visitor changes tab with it up): pause, or stop reading
  keys, in between. When it goes, whatever had the keys has them back, and
  at `"hidden"` nothing at all is left on screen.

- **Where it sits.** `controls.setCorner("bottom-right")` moves the quiet mark.
  `hud.bounds()` returns the rectangle of every visible part, to lay your own
  interface out around; `hud.cover()` says how much of each edge the full HUD
  takes: `{ top, bottom, left, right }`, in pixels. **Both answer the same
  whoever draws the menu.** Where a client above your world has the menu, the
  kept menu (`keepMenu`) answers them from what the client says it covers of
  your view (`covers`, NSWP-02), so a world's code is one code. `cover()`
  leaves the sheet out, since it comes and goes and a view moved clear of the
  menu shouldn't move each time; the sheet is in `bounds()` while it is up.
  In a headset session nothing is covered.
- **The same, from your controls, with no menu in hand:** `controls.cover()`
  answers what the kept menu's `cover()` does, whoever draws it, and zeros
  where no menu is drawn. `controls.onCover(fn)` (the `cover` event) is told
  when it changes, measured a moment after the bars change, never each frame.
  A bar that isn't laid out yet covers nothing: you are told again once it is.
  And the same four are on the page's root as CSS variables, kept current:
  `--nswp-cover-top`, `--nswp-cover-bottom`, `--nswp-cover-left`,
  `--nswp-cover-right`, so your own words keep clear with no script:

  ```css
  .score { position: fixed; top: calc(var(--nswp-cover-top, 0px) + 8px); right: 12px; }
  ```
- **What a player can mean, never a key:** say the meanings that apply now,
  from one list (core `MEANINGS`: `use`, `fire`, `reload`, `crouch`,
  `choose`, `throw` and the rest), each in your own words, and hear them:

  ```ts
  const means = controls.means([{ meaning: "fire", says: "Fire" }, { meaning: "crouch", says: "Crouch" }]);
  means.on("fire", (on) => …);   // a hold: true down, false up
  means.is("crouch");            // held now
  means.mean("fire", true);      // the same, from your own code or an agent's
  means.done();                  // as the place is left; anything held is let go
  ```

  The kit gives each meaning its input in each way of playing from one table
  (core `MEANING_TABLE`): on an intense desk F is use, Ctrl or C crouch (held), R
  reload, Q swap, G let go; the number row is the bar's unless you mean
  `choose`, and then it chooses until you're done. Escape is always the
  menu. Keys are never heard while the visitor writes or their menu is up.
- **How the visitor plays:** `controls.moving()` is `"headset"`, `"intense"`
  (at a desk, the mouse is the view), `"casual"` or `"touch"`, and
  `controls.onMoving(fn)` is told when it changes. Lay out for it: bigger
  presses for touch, nothing on screen to press in a headset. It is the
  visitor's own, read on their page only: nothing of it is said to a room.
  A page that makes its own controls says it, each frame:
  `controls.setMoving(renderer.xr.isPresenting ? "headset" : currentForm() === "touch" ? "touch" : fps?.enabled ? "intense" : "casual")`,
  as the template's page and ours do. Never set, `moving()` stays `"casual"`:
  in a headset "Your look" then draws its small view as well as the body
  beside the menu, and keys are heard as a desk's.
- **What a visitor holds sits in one place, the kit's, in every world.** On a
  flat screen it is placed by shares of the view (`held-view.ts`, `HELD_HOLD`):
  low to the right and near, seen from behind, turned in a little, its grip
  off the foot of the view and behind the bar. A rifle (0.6 m or longer, with a
  sight or a muzzle) is at the shoulder instead (`HELD_HOLD_SHOULDER`): large,
  its muzzle just below and right of the middle, its stock past the eye and out
  of the picture, as the owner asked on 2026-12-29. On a touch screen held upright
  it is `HELD_HOLD_TOUCH`; the kit knows which from the form it is used in and
  this page's own size (a frame's, under a client), never from the page.
  The owner chose it on 2026-12-03: "like cyberspace for the gun position".
- **What matters on it is never behind a bar or a button.** Its sight, its
  muzzle and its counter are kept 8 px clear of everything over the view
  (`clearParts`). It is moved up, no more than `HELD_NUDGE_MOST` (0.06 of the
  view's height), and where that isn't enough it is drawn smaller, down to
  `HELD_SMALLEST` (0.6), its highest part kept where the most it may move
  put it. It is never carried across, or further towards the middle.
- **What is held never goes into a wall.** At a desk and on a phone the kit
  draws it over the world (`held-over.ts`, `drawnOver`): its depth is squeezed
  into the nearest hundredth of the depth range (`HELD_OVER.share`), so a
  wall, a door or a person nearer than its muzzle cuts nothing out of it,
  while its own parts still hide each other. It is drawn in the same pass,
  lit by the world's lights and casting its shadow as before, on copies of
  its materials made for it alone (every other copy of the item, on a shelf
  or in another hand, is drawn true to depth). In a headset it is true to
  depth again: held in a real hand, it meets a wall as the hand does. A Bag
  item and a world's own thing (`presence.holdOwn`, a template's `ctx.hold`)
  alike, and nothing for a world to write. A world drawing a held thing of
  its own outside `holdOwn` can call `drawnOver(thing, true)` itself.
- **What is held never covers a card or a key** (`held-clear.ts`). While a held
  thing is between an eye and one of the kit's boards (a panel, the keyboard, a
  talk's), it is drawn at 18 % (`HELD_CLEAR.share`) and the board is read
  through it; it stays in the hand and works as before. Out of the way for 0.3
  seconds, it is solid again. At a desk, on a phone and in a headset, for either
  eye: a Bag item, a world's own (`holdOwn`), and whatever a hand picked up
  (`grabbable`). Nothing for a world to write. The hands themselves stay as they
  are. A board a world draws itself doesn't count.
  A board counts within 2.5 m, a wide one within 2.5 times its own width.
- **What covers the view is the kit's to know** (`viewCovers`): its own
  bar, an item's thumb buttons, the touch pad, and a client's menu over the
  world, each saying itself as it is made and read afresh each frame. A page
  passes nothing. Something of a page's own over the view (a search box)
  says itself with `addViewCover(() => boxes)`. The item's buttons and the
  touch pad stand above every bar at the foot (`barsAtFoot`), the client's
  included. `heldClearOf` and `heldHold` on `createPresence` are for a trial
  only.
- **VR's place on the bar is held** while the browser is still finding out
  whether a headset can be used: where it said yes on this device last time,
  and in a headset's own browser. The key is dimmed meanwhile and says so when
  pressed, and no key after it moves (`addViewControls`).
- **The bar's one order:** the place's own keys first (the main place, Home,
  joining the room: `BAR_FIRST`), then what is in hand does (Fire, Reload),
  then the rest, then what the visitor keeps there. The same under a
  client's menu. Home is `home` (the visitor's own) or `go-home` (a place's
  own way to its home): either leads.
- **The lines said over the view keep clear of the item's buttons,** under a
  client's menu as in a world's own: the world says where its buttons are
  (`buttons` in its description, protocol/02-doors.md), and the client's
  lines stand above them where they don't fit beside, and so above what is
  held under them, its count and its sight. Never higher than half the view
  (`SAYS_LIFT_MOST`, in a world's own menu too), and only for boxes clipped to
  the world's frame: a framed world's word can't take the client's lines out
  of sight. Nothing for a page to do.
- **A panel of your own over the view** (an editor, a list of tools): say it
  once, and the kit makes room for it.

  ```ts
  const stop = addViewCover(() => (panel.hidden ? [] : [panel.getBoundingClientRect()]));
  ```

  Where the lines said over the view would lie on it, the newest shows alone,
  as in the menu; the others show again once the panel is closed, if their
  time isn't over. "Signed in as" stands below the whole panel, words and all,
  not only below its buttons. What a visitor holds keeps clear of it too, so
  give no boxes while your panel is closed. This is for the menu your page
  draws: where a client above has the menu, its own lines don't know of your
  panel yet.
- **The lines said over the view stand clear of a thing held in the left.**
  At a desk and on a phone, something swapped into the left hand is drawn
  low on the left of the view, where the lines stand. While it is there the
  lines stand on the right instead, mirrored, still above Fire and Reload
  where they don't fit beside them, and the chat's own lines stand above
  them. The thing never moves for a line said. The item's controls tell the
  menu (`controls.setHeldSide`, `UiView.heldSide`), and a framed world tells
  its client the same (`state.heldSide` in its description,
  protocol/02-doors.md), so a client's own lines move too. On an upright
  phone what is held is near the middle in either hand: the lines clear it
  by standing above Fire and Reload, and a held thing with no buttons can
  still have a line across its top. Nothing for a page to do.
- **Keys.** `controls.setKeys({ menu: "p" })` moves the menu key,
  `{ menu: null }` removes it, `{ hotbar: false }` frees 1 to 6.
  `controls.claimInput(true)` takes every key for the world until you give
  them back. Escape still closes a sheet the kit has opened, and the mark can
  still be clicked.
- **The visitor's things, wherever you like.** You needn't choose between
  the kit's menu and none: put the way home on your pause screen, their
  volumes in your settings, a button that brings the whole console up on a
  wall. `controls.run("home")`, `controls.run("sound-music")`,
  `hud.setOpen(true)`. Each is the same thing the console has, with the
  visitor's own settings and home
  ([NSWP-11](../protocol/11-the-visitors-console.md), "Drawing it
  yourself", has the names).
- **Your own menu instead.** Use the list without either renderer: don't call
  `mountHud` or `createConsole`, read `controls.view()` for the sections and
  their buttons, call `controls.run(id)` when one is pressed, and
  `controls.subscribe()` to hear of changes. `addViewControls` and
  `addRoomControls` still fill the list for you.
- **Hiding it.** A world that hides the kit needn't put the visitor's things
  in menus of its own, since they can summon it. A good pause menu still
  offers the way home. The one case where the duty stands is a headset with
  tracked hands and no controllers, which has no summons for a hidden
  console yet: there, offer the way home, leaving VR, the room and the
  microphone, and turning and stepping somewhere of your own.
- **Settings that travel.** A visitor's volumes, the size of their text,
  whether things move, their hands in a headset, whether their screen was
  filled and the tabs they keep on their bar go with them from world to world
  ([NSWP-11](../protocol/11-the-visitors-console.md)). The kit does all of
  it: `arrival.read()` takes them in, each part begins from them, and
  `portal.go()` and `portal.home()` send on what the visitor has now. A
  screen that was filled is filled again at their first key or press. If
  you keep a setting of your own that should begin from theirs, read
  `arrivedSettings()`; to send one on, `reportSettings(name, () => ({...}))`.
- **The form a visitor arrives in.** `startingForm()` is `"touch"` or
  `"desk"`: how they were in the place they came from, where this device
  can do the same, and otherwise what the device is. Lay your own interface
  out by it. The kit carries it on through a door for you.

### The world's tile

A world with a menu of its own puts a tile beside BitPortal's arch, top right,
just to its left, the same size, in the world's own colour whatever look the
visitor chose. It is one call, the same at a desk, on a phone and on a
headset's forearm:

```ts
// The world's own tabs, drawn by the kit in the same sheet: they leave BitPortal's menu.
controls.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout", "range"] });
// Or a press of the world's own, for a menu it draws itself.
controls.worldMenu({ name: "Inventory", icon: "bag", press: () => inventory.open() });
// Or, for a game with its own interface: the arch is a toggle with it (below).
controls.worldMenu({ name: "COMBATRIG", icon: "trophy", press: () => game.showInterface(), toggle: true });
// Or a picture of its own (a small canvas), drawn inside the tile's frame, never full-bleed.
controls.worldMenu({ name: "The Range", picture: () => badge, tabs: ["loadout"] });
controls.worldMenu(null); // gone
```

- **Game interfaces.** Follow [the game standard](world-owned-interface.md).
  The desk key and two-finger hold open game pause first. Only activation of
  the Arch switches to the visitor controls. Keep the two interfaces mutually
  exclusive. Return to the game with its mark or dismiss.
- **The arch as a toggle** (`toggle: true`, with `press`): for a game that
  draws its own interface ("The Arch is a toggle" in the game standard). No
  tile stands beside the arch. While BitPortal's menu is open, the arch's own
  spot wears the game's tile (its icon in the game's colour; "Back to
  COMBATRIG" read aloud and in the hint), and a press there puts BitPortal's
  menu away, as Close and Escape do: the game hears `menuClose` and shows
  its own view again, as it was. Its `press` is the summons's: the key left
  of 1 and two fingers held still open the game's menu, never BitPortal's,
  while the arch (the quiet mark in its corner too) opens BitPortal's. With
  the menu put away the arch is there as always. The same at a desk, on a
  phone, on the forearm, in an engine's arm
  pictures (`armTiles`: `world` is false, and the arch's half is the game's
  tile while the menu is open) and through a framing client (NSWP-02,
  `tile`). Without `press`, `toggle` isn't read: a tile of tabs stays beside
  the arch.

- **It never passes for the arch.** `worldMenu` returns false (and says why in
  the console) for the names "BitPortal", "Menu", "BitPortal's menu" or
  "BitPortal menu" in any case, a name over 24 characters, the arch's icon or a
  door's (`menu`, `door`), BitPortal's own tabs, or a tile with neither tabs
  nor a press. A client above a framed world cleans it again as a stranger's
  words (NSWP-02, `tile`). A picture isn't carried up: there the tile shows
  its icon.
- **Which menu shows.** `controls.menuOf` is `"world"` or `"kit"`, set by
  whatever draws the menu as the visitor picks, and told to everyone who
  draws it.
- **Godot.** `Nswp.world_menu("The Range", "trophy", tabs)`, each tab a
  Dictionary of `id`, `label`, `icon` and `rows` (each row `id`, `label`,
  `icon`). The kit draws them, and a row pressed is the signal
  `world_row_pressed(id)`. For a menu the world draws itself:
  `Nswp.world_menu("The Range", "trophy", [], {"press": true})` and the signal
  `world_menu_pressed()`; for the arch as a toggle,
  `Nswp.world_menu("COMBATRIG", "trophy", [], {"press": true, "toggle": true})`.
  An empty name takes the tile away.

**What a world must do.**

- **Nothing,** for everything else: the arm, B and Y let go, no floating
  arch, the step in at a desk, the phone's mark, and the full HUD kept for
  worlds at `"full"`. It comes with the new kit (a template world:
  `npm run kit:update`; the reference worlds: the build).
- **Code,** only for a tile of its own: the one call above.
- One caveat: a world that relied on B or Y opening the menu needs nothing, but
  its visitors now use the arm. `createXrInput`'s `onMenu` and `onSummon` are no
  longer called. `onUpper(slot)` gives B or Y on a free hand to the world.

## The look

Seven values in `ui/theme.ts`: the accent, the ink, the glass, the warning
colour, whether things move, the size, and which wrist carries the console.
Three sources, weakest first:

1. The kit's defaults.
2. What the world asks for: `createControls({ theme })`. The template passes
   the home's accent, so the console takes the colour of the place.
3. What the visitor chose, in the Display section every world gets. It is
   kept in that browser, for that site.

The visitor wins, because the controls are theirs to read. Someone whose
device asks for less motion gets less without choosing it.

**Inside a client that draws the menu, the client's bar is in your colours.**
Your world doesn't write anything for it. `createControls` tells the page
above it the four colours you asked for (`{ nswp: "look" }`, NSWP-02's "A
client that keeps the screen"): the accent, the ink, the glass and the
warning colour, and never the visitor's choice. It says them again when
`setTheme` changes them (not kept). `controls.worldColours` reads them. The
client's end is `portBelow`: it draws its own bar, menu and panels in them
while your world is in its frame. It keeps them readable with
`coloursFromLook` (from `nswp-sdk/ui`: ink at least 4.5 to 1 on the glass,
accent and warning at least 3 to 1), fades over `LOOK_FADE_MS`, and goes
back to its own colours when a page says none within `LOOK_WAIT_MS`. The
visitor's own choice in the client still wins. A client that doesn't want
it passes `worldColours: false`.

**A clock stands over the open menu's top right corner:** the date, and the
time, as the visitor's own browser writes them (12 hours or 24). It is the
same at a desk, on a phone and in a headset, where it moves with the menu,
also on the arm. Where nothing fits above the menu (a phone held sideways) it
is in the menu's foot, beside Close. It is read and never pressed, and a press
on it goes to what is behind it. It comes from the page that draws the menu:
there is nothing for a world to do, and nothing a world can make it say
(`ui/clock.ts`; its measures are `SHEET_LOOK.clock`).

The one shape is the arch, from this project's doors: hotbar keys, colour
swatches, the mark beside a world's name, the Menu button in a headset.

### A world's skin

A world can have the visitor's console drawn in its own style, not only its
colours (NSWP-11, "A world's skin"; docs/plans/worlds-skin-their-ui.md). It
is `ui` in world.json, handed to `createControls({ ui })` or changed later
with `controls.setSkin(ui)`. Core's `cleanUi` keeps each field it can read and
drops the rest, so a bad field never costs the others:

```json
"ui": {
  "hud": "restyled",
  "skin": { "accent": "#ff9f1c", "corners": "square", "type": "mono", "icons": "bold", "bar": "top", "size": 1.1,
            "pieces": { "console": { "glass": "#f3efe4", "ink": "#1d1d1d" } } },
  "mark": { "corner": "bottom-left", "dim": 0.6 }
}
```

| `hud` | What the kit draws |
|---|---|
| `"full"`, the default | The HUD as it always was. Only the skin's colours are used: the four on the whole, and each piece's own |
| `"restyled"` | The same pieces in the skin: `corners` (round, soft, square), `type` (sans, mono, narrow, serif: system fonts, nothing fetched), `icons` (line, or bold: the same drawings, heavier), `bar` (bottom or top), `size` (0.85 to 1.25, times the visitor's own) |
| `"own"` | Only the mark, in `mark.corner`, as faint as `mark.dim` (never under 0.4), on a phone too. In a headset, nothing until called. The world draws its own HUD |

The pieces are `bar` (the hotbar, the name, the mark), `console` (the sheet),
`panels` (chat), `prompts` (what is said, and who you are writing as) and
`meters` (loading, what is pointed at). A piece's look goes over the whole
one. Every colour is kept readable on the glass it stands on, as the world's
four are (`LOOK_CONTRAST`). The headset's console reads the same values
(`skinOf` in `nswp-sdk/ui`) for its canvas.

**`own` needs actions.** A world whose HUD is its own must say what a player
can do (`controls.means`). Until it means at least one action, the kit draws
`"restyled"` and keeps the bar, which is then the only place a visitor finds
its keys. It says so once in the console after four seconds.
`controls.hud` is the level drawn now; `uiHudNow` in core works it out.

**Every way back stays.** At `own` the mark opens the console, and so do the
menu's key, the summons (the key left of 1, a tap on the mark or two fingers held, a palm turned up),
and a world's own button: `controls.openMenu()`. Where a client has the menu,
`openMenu` asks the client to open it.

**Presence is apart.** `setPresence` (full, quiet, hidden) and `setPlaying`
still work at every level. `"hidden"` still means no mark.

**The visitor can say no.** Display has "Use BitPortal's look in every
world". On, every world's console is drawn in the kit's own look, skin and
colours left out; a world whose HUD is its own still draws its own. It is
`ownLook` among the settings that travel, and only on travels: a link or a
client may turn it on, never off.

**Inside a client.** The look word carries the skin
(`{ nswp: "look", ..., ui }`), with `hud` as the world draws it now, so the
client never needs the world's actions. `portBelow` draws its own bar, menu
and panels in it (`setSkin(ui, { drawnNow: true })`), and lets it go when
the world does.

`uiProblems` in core is the builder's check: errors for a field it can't
read, warnings for colours under the contrast floors.

## Your look, in the game

`addLookEditor` (from `nswp-sdk/three`) adds a "Your look" section to the menu: the visitor's own body, live and turning
in its card, and what they can choose of it:

- the Docent's shell, trim and glow (the look's `color`, `accent`, `light`), a dozen named colours each, with any colour
  of their own shown first;
- its finish, and what is on top of its head (`accessory`);
- what its eye and its chest show (`eye`, `chest`): their picture, their banner, their mark, or one emoji, picked or
  typed (NSWP-05, "The eye and the chest");
- with `hats`, a hat from their bag (the "Hat" row, after "On top"): one press puts it on, another takes it off, and
  "No hat" takes off whichever is worn. Hats offered to everyone (`offered`: a client's own, BitPortal's twelve) are
  listed after theirs, and one press puts one on and in their bag (adding only). Where the bag can't be changed from
  here, the line says so plainly, and the hat is still worn for the visit. The Bag tab never offers them. A hat is worn, not part of the look: it goes on at the press, through the
  page's own wearing (the Bag's), with nothing to keep. It shows on the preview, and on the body beside the menu in a
  headset.
- a hat for sale that isn't theirs (the Bag's `hats()` gives its `price`, where selling is open): its row says the price.
  One press tries it on the preview, on their own body for them alone, worn for nobody (a second press, "Done" or
  closing the menu takes it off). "Buy" under it is their sign-in address's own panel (`LookHats.buy`, the Bag's `buy`).
  Once bought it is worn, through the Bag's own `wear`, which wears no paid hat that isn't theirs. `modelOf` gives a
  copy of any hat for the preview.
- a paid hat that is theirs (the Bag's `hats()` marks it `bought`), where they turned "Show what I bought" off
  (`LookHats.showsBought`, from `showsBought()`): its row says "only you see it", the Hat row's name says so while it
  is worn, putting it on says why, and a line under the hats says where to turn it on. The Bag's tile and its "You
  have this" line say the same.

A change shows at once on the preview, and nowhere else. "Keep this look" keeps it, and "Back" puts it as it was. Both
appear once something has changed, after every other row: a row never goes in above the others, where it would move
them from under the pointer. "Your own", a colour of theirs that is none of the list's, is offered from the look they
keep, so it stays where it is whatever they pick. The first row, "Body", says which body others see: "The Docent", or
"Your own model" where this world draws one of theirs.

The Docent's file is asked for before the card first wants it: 3 s after the editor is made
(`LOOK_DOCENT_EARLY_MS`), or at once when the menu comes up, whichever is first. Without it, the card shows its letter
until the file comes.

Where a client draws the menu over the world (BitPortal's shell), the preview goes up as the card's picture
(`card:your-look`, as a bitmap), five times a second (`MENU_TURNING_HZ`), and only while the client says "Your look" is
the tab it shows (`{ open: true, tab }`, protocol/02-doors.md): it stops the moment the visitor changes tab or puts the
menu away. Any card with a `draw` is sent so, described as `turning`. In a headset nothing is sent: the body stands
beside the menu instead. Nothing to add: `portAbove` does it, and a client's `portBelow` says the tab from its menu's
`tab` (a `mountMenu` HUD has it, signalled as `menuTab`).

```ts
import { addLookEditor } from "nswp-sdk/three";

addLookEditor(controls, {
  look: () => kept,              // the look they keep now
  save: (look) => keep(look),    // kept in the page's own store: a client's, never a world's
  model: () => theirModel(),     // optional: a model of their own this world draws, shown in the preview
  pictures: () => ({ picture, banner }), // optional: their profile picture and banner, for the eye and the chest
  size: () => presence.sizeRead, // optional: their size as read in a headset, for their body beside the menu there
  hats: () => ({                 // optional: the Hat row, where hats are worn here
    list: bagging.hats(),        // the hats in their bag that can be worn here (`addBagControls`'s `hats()`)
    offered: bagging.hatsOffered(ourHats), // optional: hats given to everyone, by coordinate, not in their bag yet
    wearing: presence.wearing,   // the one on their head, or ""
    wear: (item) => bagging.wear(item), // on (and in the bag, for an offered one), or off with "", as Wear does
    showsBought: showsBought(),  // optional: false where they don't show what they bought; their paid hats say so
    model: () => presence.selfDocent()?.hat?.() ?? null, // a copy of the worn hat, for the preview
  }),
});
```

**In a headset** the card draws no small view. Instead their whole body stands beside the headset's menu, at their own
size, while "Your look" is the section open there: half a metre past the menu's left edge (`LOOK_BESIDE_GAP`), on the
side away from its chat panel, on the floor, facing them. It is the one place a visitor in a headset sees their own
body. It's the Docent in the look being changed, or their own model where this world draws one. Add the editor's
`beside.group` to the scene, and step it each frame with the console you draw and the height of the floor they stand
on:

```ts
const editor = addLookEditor(controls, { look, save, size: () => presence.sizeRead });
scene.add(editor.beside.group);
// each frame, after xrConsole.update(dt, camera, presenting):
editor.beside.update(dt, xrConsole, camera, rig.position.y);
```

The console says which section it has open (`xrConsole.section`, "" while it is put away). The body is let go four
seconds after the section was last open there.

**Whose page offers it.** A look is changed in the visitor's own client (NSWP-05, "Changing a look"): BitPortal's room
and its shell, which draws the menu over every world opened from it. A world's own page, with no client above it, keeps
"Change how you look", which leads there. Don't put `addLookEditor` in a world's own page with a store of the world's
own.

**What it costs.** The preview (`createLookPreview`) is one Docent in a small view of its own (240 by 320). It is drawn
only while the menu is up and the card is shown, and its view is let go four seconds after it was last drawn. While the
menu is closed it draws nothing at all. `preview.info()` says how often it has drawn and whether its view is held. In a
headset the cost is one Docent at full detail, standing only while the section is open; `beside.info()` says whether
it stands, which body, and where.

## Updating it across worlds

There is one source, in `packages/sdk/src/`. There is not one live copy: every
world is its own site with its own bundled copy, so a world gets an update
when it takes the new SDK and rebuilds.

| Site | To update |
|---|---|
| Reference worlds, the Starter Home, The Foundry, BitPortal | All ten together, from here: `npm run release:all -- --go` (below), once BitPortal and the template carry this kit (`npm run vendor` in each) |
| A world from the template | `npm run update && npm run build` in a copy of the template (`npm run vendor` in the template's own repository beside this one), then upload `dist/` |

Loading the kit live from one address into every world would mean one site's
code running inside all of them, able to read how each visitor arrived. The
template's checker refuses exactly that.

**A new entry of the kit** (a line in `packages/sdk/package.json`'s
`exports`, such as `nswp-sdk/keep-open`) is named in BitPortal's
`scripts/sdk-entries.mjs` (taken, with its alias, its path and its test, or
left with why) and in the template's `scripts/vendor.mjs` and
`tsconfig.json`, in the same go as the kit's own pull request. Otherwise the
release stops for it: `npm run release:prepare` asks BitPortal's own list at
its first step, before anything is cut, and stops on an entry it doesn't
know. Kit 0.112.0 stopped at BitPortal's vendor step for `nswp-sdk/keep-open`,
after its version was merged; that check is why it stops first now.

**A new row of the menu** (`controls.add({ id: … })` anywhere in the kit) is
decided in BitPortal: may a press just beside it, in a headset, set it off?
Yes for a row that only opens, shows or looks again
(`src/shared/exact-press.ts`), else no (`test/exact-press.test.ts`).
`npm run release:prepare` runs that test with the kit as `main` has it before
anything is cut, and stops on a row it doesn't know. Kit 0.184.0 stopped
halfway for `bag-check-again`.

So what keeps them together is knowing when they aren't. Every world says
the kit it was built with, in its manifest (`"kit"`), and BitPortal says its
own in `/version.json`. One command sets them side by side:

```
npm run kits              # the public sites
npm run kits -- --local   # the copies on the development server
```

It lists each site with its kit, marks any that differ from this repo's, and
exits 1 if any do. A world we serve that is deployed from another repo (the
Agent Playground, from nswp-agents) is listed too, with the command that
deploys it there, and counts only where it is behind this kit: a release here
doesn't deploy it. A portal on a newer kit than the worlds it sends people to
is the case to avoid, so they are deployed in one sitting, by one command:

```
npm run release:all            # a look: what is public, what would change, what stands in the way
npm run release:all -- --go    # all ten sites: the worlds, the Starter Home, The Foundry, then BitPortal
```

It starts only when this repo, BitPortal and the world template are each on
main, clean, the same as GitHub, and carrying this repo's kit; when Godot is
here to export The Foundry; when Vercel has room for ten deployments; and,
with `--go`, after every test and build
has passed. Then it deploys the worlds first and BitPortal last, and checks
what came up. If it stops part way it says which sites were deployed.
Deploying is the owner's to approve each time: `--go` is run on their word.

### The fault log

Every Three.js world keeps a short log on the visitor's device: the last ten
minutes at most, in a fixed amount of memory. `addViewControls` starts it, so
a world does nothing for it. In the menu's **Help** a visitor can read it,
copy it to whoever is helping them, clear it, or turn it off (then what it held
is gone). The switch goes with them to the next world (`faultLog`). While it is
open, the words on how to move stand aside, so the log has the tab to itself.

- **What it notes:** how long the menu, the shaders and the first picture
  took; one row for each second of frames, with how many were late and what
  was new in the worst one; a part of the frame that stopped (`frame-guard`);
  a door and what came of it; the room's state; the graphics being lost; a
  headset session beginning and ending.
- **How long the arrival took** (`arrival`): from the page's start to the first
  picture (`drawn`), to the first in the headset for someone who arrives in VR,
  not for someone who presses to go in (`headset`), and the long tasks in the ten seconds after,
  added up (`busy`). While the stars are up nothing counts as a picture: that
  time is in the first two, and not in `busy`. A page that keeps daily totals of its own hears them, in
  ms, with `onArrivalTimed((figure, ms) => …)` from `nswp-sdk/three`, and counts
  them in coarse steps. The kit sends nothing, and a figure it can't have isn't
  given. **If your world draws before it is there** (a sky while the ground is
  still loading), say so before `addViewControls`:
  `const here = arrivalWaits();`, and call `here()` when it is.
- **What it ran in** is its first line: the browser and its version,
  BitBrowser's build, the kit, the day, and the device where the browser says
  which. BitBrowser names no Quest, so there it says "Device not given".
  `whereItRan()` from `@nswp/core` reads it. Use it for a report or a test of
  your own too, so every one says it the same way.
- **What it can't hold:** anything but that line and the words and capped
  numbers in `packages/sdk/src/world-events.ts`. Never which world, who is in it, a key,
  an address or an error's text. It has no network code.
- **After a reload** the page before is still there, under "The page before
  this one": the fault that made someone reload isn't lost with it.
- **To note something of your world's own,** use a word already on the list:
  `noteWorld("open", { step: "world-code", result: "failed", ms })` from
  `nswp-sdk/three`. An unlisted word is kept as unknown.
- **A world with a log of its own** (`new DebugLog(list, { ran: whereItRan(),
  build })`, `watchFrames`) counts the frames in one of them only:
  `worldLog()!.countFrames = false`.
- **Under a client with a log of its own** the visitor sees one log, with both
  parts in it (protocol/02-doors.md, "The fault log"). A world does nothing for
  that.

**A client with a log of its own** gives it to `portBelow`, and Help then has
one set of rows for both:

```ts
import { portBelow, type ClientLog } from "nswp-sdk/menu";
const log: ClientLog = {
  name: "BitPortal",                    // the heading over its lines
  on: () => shellLog.on,
  setOn: (on) => { /* off: also forget the page before and the last door */ },
  clear: () => { /* forget all three, and go on */ },
  parts: (shared) => [{ which: "now", words, report: shellLog.packed() }],
  ours: (origin) => OUR_SITES.includes(origin),
};
portBelow(frame, { controls, log });
```

- `parts` is asked for at each Read: `now`, then `before` (`log.previous()`)
  and `door`, where there is one. `shared` is true where they go to a world's
  page to be drawn in a headset: leave out, from both `words` and `report`,
  what is only for the client's own page.
- `ours` says which places may have them there, and may clear or switch the
  client's log. Left out, none may.
- `portBelow` says the switch to each world (`faultLog`) from `on()`. It never
  reaches `onReported`. A client whose first file answers a world's `here`
  before the menu has loaded says it there itself, in that word's `settings`.
- The log is **`nswp-sdk/debug-log`** (`DebugLog`, `checkSchema`,
  `checkReport`, `describe`, `readKept`, `forgetKept`): one file that loads
  nothing else, for a client's first file.

It doesn't replace `?meter` (docs/headset-checklist.md), which measures one
run when it is asked to.

### The latest, in a page that is already open

`addViewControls` adds one more control, which shows only when it has
something to say: **This place has been updated. Reload for the latest**, on
the bar and under Help. The page asks its own site, now and then and
whenever the visitor comes back to it, whether the page or its script has
changed since it was loaded (`watchFresh`: a HEAD request for each, compared
by the mark the host puts on a file). A visitor who comes back to the tab
with nothing in hand is given the latest at once, and the plumbing puts them
back where they stood. Someone in a headset, signing in, writing, or in a
room with someone else or with their microphone open is told and left to
choose. Alone in a room, they are not busy: everyone joins the open room as
they arrive, and a reload puts them back in it (the chat's `company`, which
the room fills in).

```js
import { freshAction, watchFresh } from "nswp-sdk/three";

controls.add(freshAction(controls, { busy: () => inTheMiddleOfMyGame() }));   // addViewControls does this already
const fresh = watchFresh({ onStale: () => showMyOwnNotice() });                // or watch it yourself
```

`freshAction` also takes `prepare({ manual })`, asked last, just before the
page is loaded again: `manual` is true where somebody pressed, false where it
happens by itself. Answer true to go on, false to keep the page open. There is
no limit on how long it takes, so a page whose client reloads the whole tab
instead can leave it unanswered while that goes on. If the tab stays after all,
answer, or the row says "Checking world…" for good: false for the kit's own
line, words of your own to say those instead, or `""` to say nothing.

It needs your host to put an `ETag` or `Last-Modified` on what it serves,
which nearly all do. And it is the second half of a rule whose first half is
your host's: serve your page and scripts with `Cache-Control: no-cache`
([NSWP-09](../protocol/09-what-a-world-owes.md)).

## The draw budget

A headset pays for every draw call on its main thread, whatever its size:
draws cost, triangles at these counts hardly do. So the kit holds every world
to one budget **at its arrival, for each eye: 50 draws and 100,000
triangles**. That is per view: a headset without multiview draws each eye on
its own, so a whole frame is about twice that. Every GL draw counts, the
kit's own menu, hands and rays included: a world can't hide a cost in the
kit, nor the kit one in a world.

Measure a build of this checkout, or any built world, from this repository:

```sh
npm run budget -- --site=grove                          # this checkout's build (npm run build first)
npm run budget -- --dist=../my-world/dist               # any world's build folder, under its own vercel.json
npm run budget -- --live=https://my-world.example/      # the live site, read only and sealed
npm run budget -- --site=cathedral --at=0,-14 --yaw=0   # standing somewhere else, facing 0° (toward -z)
```

It serves the build under its own content rules, refuses every other host,
answers every relay with nothing, and enters a made-up Quest 3 (iwer, both
eyes, no multiview) by a press of **Enter VR**. Standing where the world puts
a visitor (or at `--at=x,z`, the kit's `teleport`, turned by `--yaw`), it
faces ahead, left, behind and right, still for 0.7 s and then counted for
3 s each (`--seconds`). `--then=<file>` runs a script in the world's page
once there, for a spot only the world's own code can reach.

It prints a row for each facing: frames counted, draws and triangles a frame
(the middle frame, and the most), the same for an eye (a frame's figure over
the views the headset drew), and the WebGL programs and textures alive. Then
the worst facing, and **within the budget** or **FAILED** with why. Over it,
it names the ten biggest costs by draws in the worst facing: how many draws a
frame and an eye, how many objects, their triangles, whose they are (`kit`
for the kit's own, told by name: anything under `nswp-…`, the panels, the
keyboard, the library, captions, floor marks, door offers; `world` for the
rest), the material's type and name, and the mesh's name with its parents'.
Objects alike are one row (`pew-#` for `pew-3` and `pew-12`). `--costs`
names them when within too. Draws no three.js object made (a shadow map, a
pass of the renderer's own, another engine's page) are one row of their own.

It also fails on a console line `settleScenery: … moved after merging`, and
on a `settleScenery` merge step longer than `--step-ms` (16), said on the
console or as a performance measure: the kit's merging of still scenery says
both. It fails, too, on any shader or WebGL line in the page's console (a
program that didn't compile, a GL error, three's own warnings): those are
printed, and it exits 3. Otherwise it exits 0 within, 1 over or failing, 2
when nothing could be measured.
Draws and triangles carry across machines; this machine's frame times don't,
and it judges none.

A trial of the kit's measures the same way, in its own page, from
`trials/lib/draw-budget.mjs`: `prepareDrawBudget(context)` before the page is
opened, then `measureDrawBudget(page, { at, draws, tris, seconds })` once the
world is ready (it enters the headset if the page isn't in one), which gives
`{ ok, text }`; `expectDrawBudget` throws with the table instead.

## Not built

- **A look that follows the visitor from world to world.** Today each site
  remembers its own. Carrying it across means sending a preference to every
  world visited, which is one more thing to tell visitors apart by. It needs a
  decision first (spec Q32).
- **Controls that aren't buttons:** a compass of where the doors are, a
  slider, a map. The `kind` mechanism is where they go.
- **A layout a visitor can rearrange.**
- **Things two people can hand each other.** One thing held is seen by the
  rest of a room ([NSWP-17](../protocol/17-items.md)); it does nothing yet.
- **A hand drawn as a hand.** Tracked hands are shown as their joints.
- **Controllers drawn as the ones in the visitor's hands.** That needs each
  make's model served from the world's own site.
- **Any test on a real headset.** Sticks, grips, hands and the buzz have been
  driven only in an emulated Quest 3. The wrist gesture is tuned by guesswork: it
  opens when the chosen hand is held within about half a metre of the face,
  near the middle of the view, for a third of a second.

## It is the world's console

Every world draws its own copy. A world can change it, or draw something that
only looks like it. So it is never a trusted surface, and nothing security
depends on it: a visitor's sure way out of any world is their headset's or
browser's own controls (spec §3.2, §21.2).

## Sound

```js
import { createSounds, addSoundControls } from "nswp-sdk/three";

const sounds = createSounds({
  context: THREE.AudioContext.getContext(),
  seed: "The Grove",                       // what the place's own music is made from
  theme: { cues: { step: "sounds/step.ogg", hover: null }, music: "sounds/loop.ogg" },
});
addSoundControls(controls, sounds);        // the Sound part of the menu, and the controls made audible
                                           // (with "Sound reaches you after: 51 ms", as the browser says,
                                           // and "Sound comes late? Nudge", the visitor's own on top)
sounds.play("cross");                      // a cue, by name
// each frame, with how far the visitor was moved (not how their head swayed):
sounds.moved(metres);
```

- **When the sound reaches them.** `heardLatency(ctx)` (from `nswp-sdk/music`)
  is how long a sound takes from where it is scheduled to the visitor's
  ears: what the browser says (`baseLatency` plus `outputLatency`, read
  each frame, so headphones connected mid-visit count) and the visitor's
  own nudge on top. Draw anything that goes with a sound (a mouth, a hand
  on a key) at `currentTime` less it; the kit's choirs do. The nudge is
  the Sound row's "Sound comes late? Nudge", from −100 to +400 ms in steps
  of 50, a step a press, with a line under it ("Mouths and hands move
  before you hear them? Nudge until they match."). It is for a browser
  that says too little, as many do for Bluetooth headphones. It is kept
  in this browser and goes with the visitor (`sound.nudge` in what
  travels), so it stays this device's. `saidLatency(ctx)` is the
  browser's part alone. Like the volumes, it is the visitor's own row:
  under a client, the client draws it, once. A world doesn't describe it
  upward (it is in `VISITOR_SWITCHES`), and where a world of an earlier
  kit still does, the client leaves the world's out (`KEPT_ABOVE`). The
  world still reads its own figure for its singers: the same browser,
  speakers and nudge.
- **The Sound tab's note** has two parts (`soundNote`, from
  `sound-note.ts`): what the place plays ("This place plays its own
  music.") and where the visitor's own music is kept. Under a client each
  is said by the page it is true of. The world says what it plays, under
  its name. The client says where their music is kept, and that all sound
  is off when it is. The client's own page plays no place's music, so its
  "no music of its own" is never shown over a world that has some
  (`soundNoteAbove`, used by the client's merge).

- **Cues** are a closed list (`CUES`): `step`, `land`, `bump`, `grab`, `drop`,
  `hover`, `press`, `menuOpen`, `menuClose`, `cross`, `arrive`, `join`,
  `leave`, `micOn`, `micOff`, `notice`, `chat`, `error`. Each has a default
  made in the browser. `play(cue, { distance, pan })` plays one from where
  somebody stands: `chat` is, when someone writes.
- **A jump and its landing sound the same:** two footsteps back to back, a
  little louder than a step (`jumped()`, `landed()`; the owner, 2026-12-17).
  The landing is heard where a jump comes down (`addJump`) and where a long
  move at once lands (`moved`, past 1.2 m in a frame). A theme's own `land`
  file is played in its place; a theme that sets `land` or `step` to `null`
  hears no landing. An engine's `play("land")` is the same landing.
- **The kit's own files.** Serve `packages/sdk/sounds/` from your site and
  pass its address: `createSounds({ kit: "/sounds/kit/" })`. The defaults are
  then recorded: seventeen cues, a room's hum, a piece of music. Without it,
  or where a file can't be played, the defaults are made in the browser.
- **After the world is ready.** `createSounds({ fetchAfter: ready })`, with a
  promise your world settles once it is ready to walk into: no cue, hum or
  music file is fetched before then, so they don't share a slow link with
  what the world needs to be drawn. A cue played before then is the one made
  in the browser. What the kit's files are (`sounds.json`, 2 KB) is read at
  once. Left out, the files are fetched at the visitor's first touch, or at
  once where the browser lets the page play sound from the start: for a room
  that waits on relays before it is ready, that is a megabyte or more before
  it is.
- **A theme** names a file on the world's own site for any cue, or `null` for
  silence; a list of files is chosen among each time. `music` is a file, a
  list to play in turn, or `null` for none. `hum` is a file or `null`. What a
  theme leaves out keeps the default.
- **Limits.** A cue file is at most 512 KB and three seconds, and is brought
  down to the loudness of the defaults. Everything passes one limiter.
- **Footsteps** are quieter than any other cue (under half as loud), and no
  two are alike: each is a little higher or lower, lighter or heavier, softer
  or brighter than the last, and a touch to the side of the foot that made
  it. This is done as each is played (`stepShape`), to the kit's step and to
  a world's own alike, so one step file is enough. None is heard in the air.
- **What is playing.** The Sound section names the piece of the place's
  music that is playing now, by its file's name ("Playing here: room-e. Next
  of 8"), so a visitor can say which one they mean. Pressing it goes on to
  the next. `sounds.piece` and `sounds.nextPiece()` are the same from code.
  Give your music files names worth reading.
- **The visitor's volumes** (effects, music, voices, all off) are in the menu
  and are kept for the site. Wire voices with
  `sounds.onChange((l) => presence.setVolume(l.off ? 0 : l.voices))`.
- **Their own music** is added from their device in the same menu, kept in
  the browser, and heard by nobody else. While it plays, the place's music
  steps back to a tenth.
- **Stepping the place's music back for a moment of your own** (a
  performance, a speech, a film on a panel): `const done =
  sounds.holdBack("the choir")`, and `done()` when it ends; in our worlds,
  `kit.holdMusicBack(reason)`. Held by reason and counted with every other
  reason, the visitor's own music among them: the music comes back only when
  all have let go, so two never undo each other. `sounds.stepBack(on)` still
  works, as one holder said on and off by name.
- **Other people's footsteps** are heard from where they walk, once the
  presence is given the sounds (`createPresence({ sounds })`): a step each
  stride, quieter and duller the further off and to their side, at the
  visitor's effects volume, and silent where the world silenced `step`.
  Only the nearest four walking, within 15 metres (`OTHERS_STEPS`): a few
  can each be placed by ear, more blur into a patter, and the cost stays
  the same however many are in the room. None from someone seated or
  standing still, nor from someone whose voice the visitor muted. Your own
  code can play one with `sounds.stepFrom({ distance, pan })`.
- **Anything the controls signal** that is a cue's name is played:
  `controls.signal("join")`. A press and the menu are signalled already.
- **Music shared with people nearby** comes with the room's controls when they
  are given the sounds: `addRoomControls(controls, presence, { sounds })`. A
  visitor offers what their jukebox is playing, and others hear it only if
  they turned that on, by distance. `sharedMusic: false` leaves it out.

### Music from Wavlake

```js
import { addWavlakeControls } from "nswp-sdk/three";
addWavlakeControls(controls, sounds);      // after addSoundControls: a tab of its own, "Wavlake"
```

The visitor searches [Wavlake](https://wavlake.com)'s catalog for an artist, an album or a song, and plays what
it finds through their own music's player: heard only by them, the place's music stepping back while it plays, and
offered to people nearby only as their own music is. The same rows at a desk, on a phone and in a headset, where
the search box is typed in with the kit's keyboard.

- **What a search finds:** albums whose title or artist matches, and songs. An album pressed opens: "Play … in
  order", and its songs. A song pressed plays, and the album's songs after it; pressed while other Wavlake songs
  play, it is put after them ("Press it again to play it now"); pressed while it plays, it pauses. "Play … after what
  is queued" puts a whole album there.
- **The player's rows in Sound work for these too:** the place in the song, back and on, the next and previous of
  what is queued, shuffle, repeat, and the bar's key. Next and previous go through Wavlake's queue while one of its
  songs plays, and through the visitor's own songs while one of those does. A Wavlake song is never kept in the
  browser, so it has no "Take out".
- **From code:** `sounds.jukebox.listen(songs, from?)`, `queueUp(songs)` and `queued()` play songs from an address
  (`src`) that are never kept; `wavlakeSong(track)` makes one of a Wavlake track.
- **Where it comes from.** Wavlake publishes its catalog as signed Nostr events on its own relay,
  `wss://relay.wavlake.com` (kind 34139 a release, 36787 a track), which only Wavlake writes to. The kit reads all of
  it at the first search (eight pages of releases and eighteen of songs, December 2026) and searches it in the page:
  the relay has no search. Each song is played from `https://stream.wavlake.com/v1/audio/<its name>`, made by the kit
  from the song's own name, never an address an event gives.
- **Songs Wavlake asks payment for.** About two in three ask a cent a play, paid from a Wavlake account. Nothing in
  the kit pays: those play their first 40 seconds (Wavlake's preview), marked "a preview", and the tab says so once.
  While one plays, a row gives the whole song's page on Wavlake (`https://wavlake.com/track/<its name>`) to copy:
  copied, not opened, so nobody is taken out of the world. Free songs play whole.
- **Where a client draws the menu** (BitPortal's shell), the client's page plays the visitor's music, so Wavlake
  belongs there: `addWavlakeControls(controls, sounds, { hidden: () => above.has })` leaves the world's tab out
  while a client draws the menu, as our worlds do. A client adds it to its own menu, on its own sounds
  (`nswp-sdk/menu` exports it), where it would also play on through doors.
- **Content rules.** The page that plays it must have `https://stream.wavlake.com` in its `media-src`: our worlds'
  pages, which play it when opened on their own, and a client's page that adds it. Its catalog comes under the
  `wss:` a world already reaches. No pictures are drawn, so no picture host is needed.
- **Leaving it out:** don't call `addWavlakeControls`, and leave the host out of `media-src`.
- **Not built:** boosting or zapping an artist from the tab (Wavlake's release feeds name a Lightning split, 90 to
  the artist and 10 to Wavlake; a visitor's own wallet would pay, at their word each time), and playing on through
  a door.

### The room's echo

A place can sound like the room it is: a stone hall rings, a library is
close. Say it in world.json, and the kit hears the place through it:

```json
"acoustics": { "reverb": { "decay": 4.5, "wet": 0.35, "predelay": 0.03, "tone": 5000 } }
```

- `decay` is the seconds the echo takes to fall by 60 dB: a living room
  0.4, a hall 2, a stone cathedral 4 to 6 (0.1 to 8). It is the one number
  needed.
- `wet` is how much of the echo is heard beside the sound, 0 to 1 (0.3).
  `predelay` is the seconds before it begins, as far walls are (0 to 0.2,
  0.02). `tone` is the hertz above which it is dulled, as stone and cloth
  take the highs (500 to 16000, 6000).
- `way` is `"room"` (the default: the sound through a made answer to a
  clap, the truest) or `"network"` (four delays feeding each other: cheaper
  on a headset's processor, a little less smooth).
- **What rings and what doesn't:**

  | Rings with the room's echo | Heard dry |
  |---|---|
  | The visitor's own footsteps, jumps and landings; walking into something | The menu opening and closing, a press, a hover |
  | What items do: a thing's own sounds, fired, landing, set down (heard from where it happened) | A microphone on and off |
  | Picking up and putting down (`grab`, `drop`) | Someone joining or leaving the room |
  | Going through a door, and arriving | The kit saying something (`notice`), and a fault (`error`) |
  | A line written in the room, heard from where its writer stands | The visitor's own music |
  | People's voices, and music they share | |
  | The place's music and its hum | |
  | The world's own sound, given to `kit.audio` | |

  Other people's footsteps are not made by the kit today.
- Nothing is fetched: the room's answer is made in the page from these
  numbers (core `roomImpulse`), the same for every visitor.
- **The visitor's own:** "Room echo", under Sound, shown only where the
  place has one, turns it off whatever the world says. It goes with them,
  as their volumes do. Their volumes still rule what goes in.
- **"Words of what is sung"** (protocol/18-performances.md, "The words on
  screen"): the visitor's own switch under Sound (`sound-words`), on unless
  they turn it off, carried as `sound.words`. The kit's captions follow it
  when given the place's sounds: `new Captions(singer, parent, { sounds })`
  from `nswp-sdk/music`, or in our worlds `kit.captions(singer)`. Off, the
  words are hidden at once and stay hidden until it is on again; a world
  may not show the words its own way where it is off.
- **A room that changes as they walk** (a nave, then a crypt):
  `kit.acoustics({ reverb: { decay: 1.2 } })`, or `null` for a dry room.
  What was ringing fades out as the new room begins. With your own
  sounds, `sounds.setAcoustics(…)`; `createSounds({ acoustics })` at the
  start, and `sounds.room.input` is where voices go in (presence puts them
  there by itself).
- **A world's own sound rings too** (a choir of its own singers, each
  through its own panner; an organ; a bell): make its nodes in
  `kit.audio.context` and connect them to `kit.audio.music` (heard at the
  visitor's music volume, stepping back while their own music plays) or
  `kit.audio.effects` (at their effects volume). Either rings with the
  room's echo, passes the one limiter, and goes quiet at "All sound off".
  Never connect to the context's own destination: nothing of the
  visitor's would rule it, and it would be the one dry thing in the hall.
- A builder's check: core `acousticsProblems(world.acoustics)` says each
  number out of its bounds.
- **A world that performs** (protocol/18-performances.md, "Where the sound
  comes from"): bring each work in with
  `nswp music add <work> --world <the world's folder>` (its files into
  `music/<work>/`, pinned by hash, with the soundfonts it names), then
  name the works in world.json, at its top level: `"music": ["<work>"]`.
  The build then serves the archive's engine at `music/kit/` (the kit's
  `packages/sdk/assets/music/`, with its provenance and licences) and each
  work beside it, each file as its pins say, and stops on one that isn't.
  A world that names no music serves none of it. The engine is
  WebAssembly, so the world needs `"webassembly": true` too, or the
  browser refuses it and only the stand-in voices sing. Then
  `makeSingerParts({ library: "/music/kit/render/renderer.js", engineBase: "/music/kit/engine/", workBase: "/music/<work>/" }, choir)`
  from `nswp-sdk/music` makes each singer's part on the visitor's device
  and hands it to the choir.
  That takes a device minutes, so serve the parts made:
  `nswp music make <work> --world <the world's folder>` makes each once on
  your machine (headless Chrome, as `npm run preview`; about four minutes
  for the Doxology) into `music/<work>/parts/`, Opus in WebM, pinned in
  `parts.json`, each part in pieces as well as whole. The build serves
  them with the work, and `makeSingerParts` fetches them first, one voice
  of every section at once and the nearest first with
  `distance: (id) => choir.distanceTo(id, visitorAt)`: the first whole
  chord in seconds, and the engine not loaded at all. Each part plays
  from its opening while the rest comes, each piece checked against its
  pin before it is heard. The choir holds each part as it came (about
  2.4 MB for six minutes) and decodes it a window of five seconds at a
  time as it is due, each meeting the next at one sample, so a work of
  any length holds a few windows decoded, never the whole part; give it
  `choir` (its `usePart`), not a function of samples, which holds each
  part whole (`Choir.useSamples`, for samples of a world's own).
  What is seen goes with what is heard: the figures and the words go by
  `choir.heardAt`, where the music is as it reaches the visitor's ears
  (`choir.at` less `heardLatency(ctx)`, the browser's `baseLatency` and
  `outputLatency`, about 50 ms at a desk and often 150 to 250 ms more over
  Bluetooth). `choir.at` stays the scheduled time, for anything that plays
  or ends a work.
  `choir.forget()` lets every part go and keeps the figures;
  `dispose()` does too, and a disposed choir holds no part handed on
  later (a fetch still on its way). To stop the fetching itself, give
  `makeSingerParts` or `makeParts` a fourth argument `{ signal }` (an
  `AbortController`'s) and abort it when the choir is let go: a fetch on
  its way is aborted, nothing more is fetched, read back, made or handed
  on, and the call rejects with the signal's reason. With `makeParts`,
  that holds for the players' parts too (the organ, the strings): none
  is asked for or made once it is aborted.
  Ask for a work's list of parts beside its performance:
  `const list = askServedList("/music/<work>/")` when you fetch its
  `performance.json`, then `servedList: list` in what you give
  `makeSingerParts` or `makeParts`. Left to them, the list is asked for
  only once they are called, after the performance has come, and the
  first parts only once the list has. The list never rejects; where the
  world serves none it is null, and every part is made on the device as
  before.
  For a programme, ask for the next work's parts a while before the one
  playing ends, not as soon as it begins (a visitor who leaves early
  fetches nothing they never hear), and give a slow link longer:
  `leadFor(servedBytes(nextList, "singer"), rate, 60)` is how many
  seconds before, at least 60, and one and a half times what those parts
  take at `rate`. Measure `rate` from the work's own fetch: the
  `fetchedBytes` that `makeSingerParts`' progress says, over the seconds
  since you called it. Until something is measured it is the least.
  Keep a choir to a timeline others share (a jukebox's room): give
  `start` where that timeline is, `choir.start(ctx.audio.context,
  ctx.audio.music, from, { keep: () => (Date.now() - startedWall) / 1000 })`
  (null from `keep` once the work isn't the one sung). It begins exactly
  there, and every two seconds it reads how far its own audio clock has
  slipped (a stall of the device's sound, a busy phone or headset, a
  little drift anyway); past 50 ms it moves back, from a moment a tenth
  of a second ahead, with a 4 ms dip so the jump makes no click (moved
  later, a little is heard again; moved earlier, a little is left out).
  Left out, a page that stalls stays behind everyone else to the work's
  end. `choir.inStep` says its last reading and the moves it made. Any
  other player kept to a shared timeline can use the same reading:
  `new InStep(where)`, `look(at)` as often as it looks ahead, and move its
  clock by what it returns (`PartPlayer.moveTo` for a part played a
  window at a time).
  `choir.perform(work)` changes works in place, for a programme sung by
  one choir: its figures stay where they stand, and each takes the new
  work's notes, words and dynamics by its part and its place in it (a
  part's first singer the first singer's); one with nothing in the new
  work waits through it. It stops and lets every part go first
  (`forget`): hand it the new work's parts and `start` it, as for the
  first. Build the choir with every work's cast (`o.waiting`, the rest of
  a programme's parts): a part it has no place for (more singers in a
  part than it has, another instrument in a player's place) is refused by
  its name, and nothing is changed (`castMisfits` in `@nswp/core`, the
  kit's one rule). A choir built with only the first work's cast (as one
  that fetches the first work alone before it is ready is) can't sing a
  later work with a part or a singer more: `nswp music check` refuses
  such a served work, naming the part, so it can't drop out of a jukebox
  unseen. Serve the largest cast first, or build with every work's cast
  and say so in `world.json`: `"musicCast": "every"`. A world that sings
  its works' choir alone, every instrument part left out of what it
  performs, says `"musicCast": "singers"`: only the singing parts are
  held to the first work's. `nswp music check`, and the build of a world
  that serves the work, also refuse a work with a performer nobody would
  see perform: one with no notes, or a singer with notes and no words
  (three carols once went live so, every face still). One meant to rest
  the whole work says `"rests": true` in `performance.json`. A choir hidden (its `group.visible`
  false, or anything it stands in) is posed by nothing and three.js walks
  none of its figures' bones, at no cost a frame; seen again, each takes
  up where the music is, which went on being heard. Parts made before
  pieces get them with `nswp music make <work> --pieces`. Make them again
  when `nswp music check` says the work or the engine changed. With a
  band, `makeParts` fetches the players' parts once the singers' first
  round has its openings, so the first chord never waits on a player's
  file. The choir plays each part at the kit's level, with nothing made
  again: each singer at `singerLevel(n)` for a choir of n (−6 dB at
  twelve, 3 dB less each doubling, never above its part as made), so
  the voices summed sit over the place's own sounds and not into the one
  limiter; each player's part measured on the device and played at
  `PLAYER_LOUDNESS`, −17 LUFS, about 7 LU under a choir of twelve (an
  instrument comes out of its engine far quieter than a voice). A part's
  own level in dB goes on top, from the stage's `levels`
  (`{ organ: -3 }`) or `choir.setPartLevel("organ", -3)` while it plays.
- **A jukebox** (protocol/18-performances.md, "A jukebox"): a world's works
  played one after another for everyone in its room, each the next one
  somebody asked for, or, with nobody asking, the one played longest ago.
  `new Jukebox(programme, { begin, stop, titles })` from `nswp-sdk/music`;
  `jukeboxBoard(juke)` is the board by the stage (what plays and the next
  three, with who asked), `jukeboxMenu(juke, controls)` the "Ask for the
  next piece" tab. In our worlds' page the room comes as
  `kit.jukeboxChannel()`: ask it each frame, and give it to
  `juke.setChannel(...)` only when it is a different object (the same one
  for as long as the room is the same; null out of a room, where the
  visitor is their own host). The Cathedral's choir runs this way
  (sites/cathedral/src/choir.ts). Everyone in the room goes by the host's
  clock: each member asks it the time over the room (`juke:ping:`/`pong:`,
  to the host alone, a few on joining, then every 20 s), so a phone whose
  clock is off still hears the work with everyone. `juke.time` is the
  reading (`{ offsetMs, tripMs, answered }`); `juke.position(work)` is where
  the work is by the room's time, in seconds. Each `begin` is handed it as
  its third argument, `keep`: forward it, and the performers stay in step
  with the room. `begin: (work, from, keep) => choir.start(ctx, out, from,
  { keep })`. A kept choir begins where the room is, and is moved back
  whenever its device's sound slips (a busy page or phone can come out
  100 ms late at a start) and onto the host's clock once its member has
  read it (a work begun before the host's first answer). Leave `keep` out
  and the choir plays by its own audio clock from where it began.

## Casual and intense: the two ways of moving

```js
import { createFps } from "nswp-sdk/three";

const fps = createFps({
  dom: renderer.domElement, camera, rig, controls, hud,
  canStand: (x, z) => insideMyWorld(x, z),
  presenting: () => renderer.xr.isPresenting,
  onUse: () => useWhatTheMiddleOfTheViewPointsAt(),
  arrived: context?.moving === "intense" && !context.immersive,   // their own client says so, for a desk
});
// each frame, in place of your own keys:      if (!fps.update(dt)) walkWithKeys(dt);
// in your own click and drag handlers:        if (fps.enabled) return;
// when sending the visitor on:                portal.go(dest, { moving: (presenting ? input.intense : fps.enabled) ? "intense" : "casual" })
```

- The menu, under Moving, has "Desk controls: casual / intense" (this) and
  "Headset controls: casual / intense" (`createXrInput`, which takes
  `arrivedIntense` the same way). Each is kept for the site, by itself.
- The first time a world really has the mouse, it says once: "The mouse looks
  round now. Press M or Esc for the menu." Once for each person: it goes on
  with their settings (`mouseNoted`). A world with no menu key names Esc
  alone, and one with a pause screen of its own (`worldTile`, `toggle`) says
  nothing.
- The mouse looks, at once: a visitor who arrives moving the intense way is
  moving that way before they have pressed anything. A browser hands a page
  the pointer only after a press, so until then the kit turns the view from
  the mouse's own movement over the canvas, with the pointer's picture
  hidden, and takes the pointer at the first key or click. Leave the
  canvas's `cursor` alone while `fps.enabled`. W A S D and the arrows
  walk, Shift runs, F or a click uses, Escape brings up the menu.
- **The white dot** in the middle of the view is always there, unless you pass
  `middleDot: () => boolean` and it says no. The kit's worlds hide it while
  the visitor aims through the sight of what they hold, and while the dot of
  its laser can be seen (`play.laserDotSeen`). It stays if a press would use
  what is under it (`middleDotWanted`, `nswp-sdk/three`).
- **The first click counts.** The click that takes the pointer also calls
  `onUse`, so a press on the thing under the dot is never lost. On empty air
  it only takes the pointer. A doorway is still walked into, never clicked.
  They may only have meant to get back into the world, so a thing that
  spends, signs, or takes them out of the world waits for the next click:
  `if (takingMouse()) return;` (`nswp-sdk/three`), asked as the press
  arrives, before awaiting anything. The kit's world details do this for
  Enter and Buy. In Godot it is `visitor.taking_mouse`, read in your `used`
  handler. A game with its own pause screen (`worldTile.toggle`) keeps its
  first click for that, as before.
- **A window of the client's beside the world.** `createFps` leaves the
  mouse free while the client asks for it, and `enabled` is false for as
  long, so your own clicks and drags work. A mouse look of your own asks
  `clientFreesMouse()` before it takes the mouse, and lets go at
  `onClientFreesMouse` (`nswp-sdk/three`).
- While they are on, aim from the middle of the view: set your pointer to
  (0, 0) when `fps.update` returns true.
- `addViewControls` adds Fullscreen to the menu.

### Marks on the floor, and the reach of a door

Moving the casual way on a flat screen, a visitor is shown where a press
would take them before they press, and the way there once they have:

```js
import { createFloorMarks, DOOR_REACH } from "nswp-sdk/three";

const marks = createFloorMarks(accent);
scene.add(marks.group);
// each frame, on a flat screen, moving the casual way:
marks.update({ hover: stroll.reach(spot.x, spot.z), from: [head.x, head.z], path: stroll.path, t });
// in a headset, or moving the intense way:
marks.update({ hover: null, from: [head.x, head.z], path: null, t });
```

A press on the floor is `stroll.tap(x, z)`, with the spot pressed, however
far off it is. And each frame of a walk, the view turns to face the way they
are going, unless they are turning it themselves:

```js
stroll.update(dt);
if (stroll.going && !dragging) rig.rotation.y = stroll.face(rig.rotation.y, dt);
```

- **A ring** under the pointer, on the spot a press would walk them to. It
  is never further off than one press reaches (`TAP_REACH`, six metres), so
  it also shows how far that is. A finger has nothing to hover with, so on a
  touch screen there is no ring.
- **A dot** where they are headed, once they have pressed, and **a dotted
  line** from their feet to it.
- **A path, pressed out as they walk.** A press while they are walking adds
  a stretch to the way they are going, from where the last press ended, as
  far as one press reaches from there. The line is drawn through every spot
  with a small ring at each turn, and they walk it in order at the same
  pace. Twelve stretches may be waiting (`PATH_MOST`).
- **An edge is walked along.** Where your `canStand` says no, the walk
  slides along the edge, as walking with the keys does, for as long as that
  brings them nearer to where they pressed. Where it doesn't, it looks once
  for a short way round (a pillar, a table) and the line on the floor shows
  that way. With none, the walk is over there: the marks go, `onBlocked` is
  called, and the rest of the path is dropped. A doorway in a wall they are
  only passing isn't walked into. Nothing to wire: it is in `createStroll`.
  It never holds a frame: it looks for 4 ms of one at most and goes on in the
  next, so on ground where your `canStand` is dear (much of it sculpted) they
  stand at an edge for a moment instead.
- **A headset's step does the same**, if you use `stepAlong(fromX, fromZ,
  toX, toZ, canStand)`. It gives back a question, "where does it land?": ask it
  at the press, and then once each frame for as long as it says null. The spot is
  the one pressed or as near as sliding brings them, never further than the step
  is long. With nothing in the way it is known at the press. At an edge it looks
  for 2 ms of a frame at most and goes on in the next, so on dear ground a step
  lands a moment later and isn't lost.
- **They face the way they walk.** The view turns to look along the stretch
  being walked, no faster than `FACE_RATE` (a little under half a turn a
  second), and settles there. So a press ahead is a press where they are
  looking. It never turns anyone in a headset, and it waits while they drag
  the view themselves.
- **Two presses close together are a run straight to that spot,** with the
  rest of the path forgotten. That is how to change one's mind. A key
  pressed to walk does the same as before: the keys take over.
- **Only they see them.** Nothing about them is sent to anyone else.
- **A door is chosen from within `DOOR_REACH`** of it, ten feet, and no
  further. Nearer than that it lights when pointed at, and a press goes
  through. From further off it is not lit, and a press on it is a few steps
  towards it, so nobody crosses to another world by a stray click on a door
  at the far end of the room. The menu still lists every door, for someone
  who means to go from where they stand.
- **Moving the intense way, a doorway is walked into.** F and a click use
  panels and buttons, never a door.
- **One rule decides every press: `pressOf(way, hit)`** in `@nswp/core`.
  A page casts its own ray and hands over what it met (a panel, a thing
  given a meaning, the held thing, someone, a door and how far it is, a
  shut gate, the floor). The answer says what the press does, in one order
  for every world and engine: a panel, a meant thing (by a click or a
  touch), the held thing's first press, a meant thing (by a headset's
  trigger: the hand holding something that fires fires at it, the other
  hand means it; within reach at once, beyond it a jump to just inside
  reach and then meant), someone, a door within `PRESS.doorReach`, a shut gate within
  reach, a door beyond reach (towards it), the floor. Measure distances
  with `floorFar` (over the floor, head to the door's foot) and light a door
  only where `doorLit(far)`. A thing you don't name is nothing: a door is
  never guessed, so a page that forgets to mark one fails shut. An engine
  asks the same through `NSWP.press` ([other-engines.md](other-engines.md)).

**How a door is opened, with an item in hand or not:**

| How they press | Nothing in hand | Something in hand that fires (the dart blaster) |
|---|---|---|
| A quick click (casual, at a desk) | Within reach: through the door. Beyond: a few steps towards it | It fires, near door or far. Hold the press to go through a near door |
| A held click (past `PRESS.tapMs`, 320 ms) | As a quick click | As with nothing in hand |
| A tap on a touch screen | Within reach: through the door. Beyond: a few steps towards it | As with nothing in hand: a touch never fires. Fire is the thumb's button |
| F, or a click, moving the intense way | Never a door: walk into the doorway | The same: walk into the doorway |
| A headset's trigger | Within reach: through the door. Beyond: a jump towards it, landing just inside reach | The holding hand's trigger fires. The other hand's trigger is as with nothing in hand |

### Running and jumping, however they move

A visitor can run and jump in every way of moving, and it is the same run
(`RUN`, 1.75 times a walk) and the same jump (`JUMP_HEIGHT`, 0.45 m) in all
of them.

| Moving | Run | Jump |
|---|---|---|
| Casual, at a desk | Shift with the keys, or two clicks on the floor | Space |
| Intense, at a desk | Shift | Space |
| A touch screen | Two taps on the floor | The Jump control, with the ones always at hand |
| Intense, in a headset | Press the moving stick in; it lasts until the stick is let go | A or X |
| Casual, in a headset | Nothing to speed up: they move a step at a time, at the pace of a run | A or X |

### A brisk world

A world can ask for a livelier way of moving at a desk. It is one name, and
every number behind it is in one table (`BRISK`, `packages/sdk/src/brisk.ts`).
On the kit's world page:

```ts
return {
  feel: () => "brisk",       // asked every frame: "brisk" here, undefined there
  // Only for a world with floors and ceilings of its own (heights from the floor they last stood on):
  ground: { floor: (feet) => …, fits: (feet, tall) => …, land: (feet) => … },
  shortcuts: () => building, // Ctrl shortcuts of your own: Ctrl waits 0.35 s before it crouches, W/A/S/D or not
  leftFree: () => !pressed,  // false where the left button's press meant something of yours
};
```

| At a desk, casual or intense | Usual | Brisk |
|---|---|---|
| Walk | 2.4 m a second | 3.6 |
| Run or sprint (Shift) | 4.2 | 6.5 |
| Slow walk (Alt held) | none | 2.4 |
| Crouched | half a walk | 1.2 |
| Crouch (Ctrl or C) | where a world means it: the eye 0.45 m down | always: the eye 0.75 m over the feet, 0.4 s down, 0.2 s up |
| Jump | 0.45 m | 0.75 m, 0.63 s in the air |
| Crouch in the air | nothing | the feet come up 0.65 m more: onto things up to 1.4 m |
| Look closer (right mouse button or Z, held) | none | 3.5 times, the mouse slowed with it |
| Start and stop | at once | about a tenth of a second |
| Use, moving the intense way | F or a click | E, F or a click; a click held on nothing looks closer |

- E gives every meaning F gives (`use`, `interact`, `take`, `throw`), so a
  world that means one of them hears both keys.
- A thing in hand with a flashlight has F, and its laser has T, in a brisk
  world and in any other. E does all that F did then, also where E does nothing
  otherwise. Its keys rest while `editingCanvas` is true, and when your own
  listener took the press (`preventDefault`). While a lamp is in hand, a plain
  `keydown` listener of your own on the window isn't told of F: the lamp has
  the key first. Use a meaning (`use`) for what F does in your world, and E
  gives it then.
- It is never on in a headset or on a phone, whatever is asked. There, and in
  every world that doesn't ask, moving is as the tables above say.
- Under something low they stay crouched until there is room to stand up, also
  when they come back there from a map, and when brisk goes off there.
  Landing counts from the feet, and they fall off an edge.
- A step is made in parts of 0.1 m, so a sprint on a slow machine doesn't go
  through a thin wall; a jump is as high and as long at any frame rate.
- The closer look ends with the menu, a lost window or pointer, a headset and
  `editingCanvas`. While what they hold uses the right button, it is the
  item's sight. It changes only the camera's `fov`, never the visitor's
  preference.
- Water is your world's own. While `swims: () => true` you move them up and
  down: brisk jumps, falls, lands and crouches nobody then, and they go 2.4 m a
  second with or without Shift and Alt. `kit.briskBody().speed` says how fast
  they came down, and `kit.crouchDives()` that C or Ctrl was pressed in the
  water to go down. `ground.lowest()` keeps the eye of somebody who wades
  crouched over the water: the least height over the feet.
- Before you put a visitor somewhere else, call `kit.plantBody()`: a jump is
  over, and `ground.land` has told you the height. `kit.briskBody()` says how
  they are held, or null while it isn't on.
- Outside full screen no page can refuse Ctrl+W, so W pressed while crouched
  on Ctrl closes the tab. C crouches as well, everywhere. The kit's world page
  says so in one line, the first time somebody crouches on Ctrl outside full
  screen, once on a device (`tellOfCtrlW`).
- The room is told only where a head is. `createPresence({ floor })` says how
  high the floor is that everyone stands on, and the figure of somebody
  crouched keeps its feet there instead of sinking in. To others they look as
  if they stood.

### Nobody outruns a run

`TOP_SPEED` is the fastest anyone goes on foot at the kit's own pace: a run,
4.2 m a second. A world may set a faster pace of its own for a flat screen: in
a brisk world, above, someone at a desk sprints at 6.5. Every other
way of moving the kit gives keeps to it, so nobody in a room has an edge
from what they hold or wear ([NSWP-06](../protocol/06-rooms.md), "What a
client owes the people in a room"). Two things in your own boot code keep it
true:

- **A press on the floor is always a walk on a flat screen:**
  `stroll.tap(x, z)`, on a phone as at a desk, whether Motion is on or off.
  (`stroll.to` is for a walk the page starts itself, up to a door, say.)
  Never move a visitor there at once outside a headset. A phone that
  asks for less motion used to get an instant step of up to six metres for
  every tap, and tapping fast was many times a run.
- **A step in a headset is paced:**

```js
const pace = createStepPace();
// a step is asked for, by a press on the floor or a stick let go:
if (renderer.xr.isPresenting) {
  if (!pace.take(distance)) return;   // too soon: the last step is still being paid for
  moveTowards(spot.x, spot.z);
}
// each frame: dim the ring on the floor while a press would do nothing
reticle.material.opacity = pace.ready ? 0.8 : 0.22;
// and give it to the kit's input layer, so a step backwards with a stick is paced too
createXrInput({ ..., pace });
```

A short step is ready again almost at once; the longest waits a little over
a second. It is your visitors' own pages that keep to this, so it is a
courtesy every honest world extends, not a guard against someone who has
changed their own page.

```js
import { addJump, RUN } from "nswp-sdk/three";

const jump = addJump(controls, { presenting: () => renderer.xr.isPresenting, sounds, hud });
createXrInput({ ..., onJump: () => jump.jump() });
// each frame:
rig.position.y = floorY + jump.update(dt);
if (!jump.airborne) sounds.moved(metresWalked);
// in your own key walking:  pace = WALK_SPEED * (shiftHeld ? RUN : 1)
```

- `createStroll` runs by itself: `stroll.tap(x, z)` twice within
  `DOUBLE_TAP` milliseconds is a run, and each tap after, while they are
  still running, adds to the path at a run. `stroll.to(x, z, true)`, for a
  walk the page starts itself, runs at once.
- A jump changes nothing about where a visitor may stand. They come down
  where the floor is.
- Space stands down while the menu is open, while the visitor is typing, and
  while a world has claimed the keys (`controls.claimInput`).

## Signs

A sign is a size in a visitor's view, not in the world.

A door's sign says where it leads, and what kind of place that is when the
door was told: `createPortalGate(destination, { label: "The Arcade",
category: "game" })` reads "The Arcade" over "A game at example.com". The
category is the destination's own word, from its announcement
([NSWP-01](../protocol/01-worlds.md), "What kind of place it is"): copy it
when you place the door, as you copy its picture.

**The door to the visitor's main place** is drawn as no other
([the design](plans/the-cyberspace-door.md)): 1.25 times as tall
(`MAIN_DOOR_SCALE`), a warm neon art-deco frame with a lower arch either
side and three spires on its crown, and hyperspace inside, drawn as depth
behind the opening, so walking round it turns the tunnel and in a headset
each eye sees its own. Its sign is warm too. Which door that is goes by
address alone: the main place the Travel tab offers first
(`arrival.mainPlace()`, the visitor's client's, or `configure({ defaultMain })`
for someone no client brought). `createPortalGate` does it by itself, for
the Room's doors, a hall's and a world's own; `{ main: false }` keeps a door
plain, `{ main: true }` makes one the main place's door. Its light keeps its
own colours, never its picture's; on a phone its tunnel draws fewer streaks,
and where the visitor wants things still its streaks stand still. It is two
draws, as it stands in every world: the frame, its neon and the hyperspace in
one (`mainDoorGeometry`, `mainDoorMaterial`), and its light with its sign in
the other; its frame is 2,136 triangles (2,952 before 2026-12-15). The engine
script asks the same (`NSWP.mainDoor`), so a Godot `NswpGate` draws the same
door.

**Every world has that door, placed by the kit** where the world placed none
([the backlog](backlog/the-cyberspace-door.md), State 2026-12-15): a visitor
whose client names a main place (Cyberspace, under BitPortal) finds its door
near where they arrive, in sight. `mainDoorSpot({ at, yaw, canStand, doors })`
says where: the first of the spots in `MAIN_DOOR_SPOTS`, within 45° of
the way they face as they arrive so it is in view at a desk and in a headset
(to one side first, the right before the left since the welcome sign is a
little to the left; then further out; then up to 60° round, a small turn
away), where the whole
door with its wings, room in front to walk up to it and the floor back to
them are all somewhere a visitor can stand (`canStand`), at least 3.5 m from
the world's own doors, and hiding no more than a quarter of any of them as
seen from where they arrive (`MAIN_DOOR_ROOM`). Nothing a visitor can't
stand in stands between them and its opening: lines from where they arrive
to its middle, the opening's sides and halfway are clear floor every quarter
metre, so it is never behind a plinth, a lamp or a table that is a solid
(`kit.solid`, the footprint `addPlinth`, `addLamp`, `addTable` and the like
return; a line of sight may pass close by one, `canSee`), nor behind a
world's sign hanging low enough to cover it (`kit.sign`), and never in front
of the world's welcome sign as they arrive (`keepSeen`; "hides the welcome"). Its own floor is
clear across its whole width, from just behind its face to the room in front,
with no sign hanging over it. **It keeps off the line straight ahead** as they
arrive ("covers the middle"): what a world is about stands there, and it need
not be a solid for the kit to know (the Observatory's orrery had the door in
front of it, 2026-12-21). Only where no spot to either side is clear and
straight ahead is, as in a narrow hall, does it stand there.
It
faces them. `mainDoorTries` says why each spot before it was passed over ("no
floor", "in the way", "near a door", "hides a door"). Where no spot is clear,
the door still stands: on the least blocked spot (the fewest of its points
not clear, the earlier spot of those as few; one near or hiding a world's
door only where every spot is), and the page's console says once, as a
warning, where it stood and why ("[nswp] The main door: no spot near where
visitors arrive is clear…"; `leastBlocked` on that try). Leave some clear
floor in sight of the arrival, or say `mainDoor: false`. It is walked
into, pointed at ("Cyberspace, at portal.example") and pressed as any door,
and it goes as that first row does (`portal.main`).

- **Our worlds and the template** do it in their page: no change of a world's
  own. A world that wants none says `mainDoor: false` (our worlds' config;
  the template's `world.json` after its next release). One whose own doors
  already lead to the main place gets no second.
- **A world that wants it somewhere exact** says where:
  `mainDoor: { at: [x, z] }`, and `facing` in degrees where it shouldn't face
  the arrival (`mainDoorSetting` reads it; `exact` on `mainDoorSpot`). It
  stands there whatever the kit thinks of the place; the console says once
  what is wrong with it, if anything is.
- **The one item a link names** (`Arrival.item`; protocol 02, "A door to one
  thing") stands near the arrival too, off the way straight ahead:
  `itemInReach` in `nswp-sdk/home` looks it up, checks it and gives its plinth,
  the item and its card, or one quiet line. Drawing it takes nothing: a press
  on it is the world's to answer, as for any thing it offers. Taking it signs
  the visitor's bag, so on an intense desk it waits for a click that isn't the
  one taking the mouse (`takingMouse()`).
- **A world that is about one thing** names it: `centrepiece: { at: [x, z], half }`,
  `half` being half its width in metres as those arriving see it (1 where left
  out; `centrepieceSetting` reads it). The door never stands in front of any
  part of it, nor in it ("hides the centrepiece"), unless every spot does.
  Named or not, the line straight ahead is kept clear.
- **Nothing where nobody named one:** a visitor who came straight in (no
  client), or whose client names none, or names one on another site than its
  Airlock (dropped whole), has no such door.
- **Another engine** asks the engine script (`NSWP.mainDoorPlaces`): the same
  spots, each with the floor points it needs, to test with its own rays.
  Godot's `NswpVisitor` does it by itself (`main_door`, on unless set off; `centrepiece`
  and `centrepiece_half` for what the world is about).

- **On a flat screen,** say what is pointed at beside the controls:
  `controls.setTarget("The Tour, at tour.example", ["Five stops that teach
  looking and moving.", "Click to visit"])`. It is a small card, always the
  same size, and never in front of the thing.
- **In the world,** keep a sign the same size in the view, every frame:
  `sign.scale.copy(natural).multiplyScalar(viewScale(distance, { at: 6 }))`,
  where `at` is the distance it was made to be read from. It stops shrinking
  and growing at `least` and `most`.

### Labels share one atlas

Every label the kit writes is drawn from one shared atlas (`label-atlas.ts`):
`textSprite` and `speechSprite`, so door names, the starter worlds' boards, the welcome
sign, people's name cards and speech bubbles, and the soft glows of `createHalo` and
`kit.halo` (added light comes out the same in any order, so all of a world's halos are
one draw together). Each was a draw of its own (a
sprite with its own texture); now every label on a page of the atlas is one
draw, a page for each eye in a headset. Six of the eight starter worlds had
their labels as their biggest cost (9 to 19 draws an eye).

- **What a world maker does: nothing.** A label is still a `THREE.Sprite`, put
  where you put it and following whatever it hangs from (a name card follows
  its head). Move it, hide it (`visible`, or its material's), fade it
  (`material.opacity`), turn off its depth test, give it a `renderOrder`, aim a
  ray at it, and give it back with `material.map.dispose(); material.dispose()`
  as before. It is drawn at the same canvas size, so it is as sharp as it was.
- **New words on a label you keep:** `setLabelText(label, words)` from
  `nswp-sdk/three` draws it again in place. Only its own rectangle is sent to
  the graphics card; a label that grows past its rectangle moves to a new one.
  It works on a label of its own too. Making a new label each time also works,
  as long as you give the old one back.
- **How it is drawn:** pages of 2064 × 2064 (two columns of labels, since
  `textSprite` paints each 1024 wide, with a 4-pixel edge round each), labels packed in shelves with
  their edges drawn again round them (so the page's smaller pictures never
  bleed one label into the next), a new page when one is full. Each page is
  one InstancedMesh of quads, turned to face the eye in the shader exactly as
  three's sprite is (same middle, same size, rotation and size attenuation),
  with each eye's own view in a headset. Labels in a different state (depth
  test off, another `renderOrder`, other layers) are a mesh of their own on
  that page. A page's labels are drawn farthest first, as three sorts sprites;
  the page itself is sorted against other things seen through by the middle
  of its labels.
- **The way out:** `textSprite(text, color, width, { atlas: false })` and
  `speechSprite(text, width, { atlas: false })` give a sprite of its own,
  exactly as before. Use it for a label that must be sorted on its own against
  something see-through right beside it. A label bigger than a page draws
  itself the same way, by itself.
- **What it costs a frame:** the atlas reads each label once a frame, when
  three draws its scene (`scene.onBeforeRender`; a world's own is kept, set
  before or after). Only labels drawn are written, nothing is made new, and a
  page's figures are sent only when something on it changed.

### Every door's offer tiles in one draw

The columns of tiles beside the doors (`createDoorOffers`, door-offers.ts) are drawn together: every tile of every
door in a scene is one draw (a draw for each eye in a headset), however many doors are in view. Each tile was a draw
of its own once (eight draws an eye a door), then each door's column one: a hall of thirteen doors drew thirteen
draws an eye for its tiles (BitPortal's Cyberspace, 2026-12-16), and draws one.

- **What a world maker does: nothing.** A door's tiles stand where they did, for rays (`targets`, `offerOf`), drawn
  by nothing, and so does its column (`offer-tiles`, a mesh that draws nothing). Pointing, the words in front of the
  door, hiding a door (`visible`, its or anything over it) and `dispose` work as they did. A client that adds a
  door's offers itself needs no `update`: the scene a column stands in is found on its own.
- **How it is drawn:** an instanced mesh a scene and a page, `nswp offer tiles`, a quad an instance. Each time the
  scene is drawn (its `onBeforeRender`, through `scene-frame.ts`, as the doorways and the label atlas are), each
  tile three would draw is written in: where its column puts it, and its cell on the page. It is culled and sorted
  round every tile drawn. Its program is made between frames before it is first shown (`holdUntilWarm`).
- **The tile sheet:** every tile picture (its icon, lit or dark, pointed at or not, in the door's colour) has a
  128-pixel cell on a shared 1024 × 1024 page; every door of a colour shows the same cells, so a page is nearly
  always the only one. A page is made empty on the graphics card and never sent whole: each cell is sent on its own
  the first time a scene showing it is drawn, as the label atlas sends its rectangles.
- `offerTilesOf(scene)` gives a scene's meshes of tiles, for tests and the draw-budget trial.

### Every window drawn together

A doorway's window (`showThrough`, `createPortalWindow`), its colour or its soft picture, was a
draw of its own, a draw for each eye in a headset: thirteen draws an eye facing a hall of thirteen doors (BitPortal's
Cyberspace, 2026-12-16). Now every window in a scene that shows only its colour, or its soft picture, glass or water
(each window's own `surface`, carried with it), is one draw (`window-batch.ts`), a draw for each arch shape it is cut out with (a doorway's, nearly always the only one).

- **What a world maker does: nothing.** A window is still the mesh `showThrough` gave, where it was, with its own
  material: `setPortalPicture`, `ripplePortal`, hiding it (`visible`, its own, its material's or anything's over it)
  and `dispose` work as they did.
- **Which windows are drawn together:** those showing their colour alone or a soft picture of `HALL_SOFT_SIZE` (256 ×
  128, a hall's). A window showing its full picture (or fading one in or out), one a ripple is spreading on, one
  whose soft picture is another size, one that isn't a plane, or one its owner has hidden draws itself, as before,
  and joins again once it doesn't. The water is the same either way: both draw from one shader body
  (`windowFragment`), the window's own uniforms in one, its instance's in the other.
- **How it is drawn:** an instanced mesh a scene and arch, `nswp portal windows`, a quad an instance, sized to each
  window. A window is listed the first time it draws itself, with its scene; from then on, each time the scene is
  drawn (its `onBeforeRender`, through `scene-frame.ts`), every listed window three would draw is written in (where it
  stands, its water's time and stillness, its field colour, its soft picture's layer and how far it has faded up), and
  its own material is left out of that drawing, put back as the drawing ends (`onSceneFrameEnd`). Its program is made
  between frames before it is first shown (`holdUntilWarm`, `WARM.doorsWithinMs`); until then each window draws
  itself.
- **Soft pictures:** one texture array of 256 × 128 layers (`WINDOW_SOFT_LAYER`), 16 to start, twice as many when
  every layer is shown at once, at most 256. Each picture is copied into its layer on the graphics card from the
  copy three already holds, once, the first time the shared draw shows it; a picture no window shows gives up its
  layer when another is needed, and one disposed gives it up at once.
- `windowBatchesOf(scene)` gives a scene's shared draws, for tests and the draw-budget trial.

### Every doorway's veil, light and frame drawn together

Each doorway's opening (its veil, the honeycomb field that fills it) and its light (the glow round its arch and the
pool on the floor) were two draws of its own, a draw for each eye in a headset. Now every doorway's veil in a scene is
one draw, and every doorway's light another (`door-batch.ts`): two draws however many doorways are in view, a door
hall's whole row included. With three doorways in view that is two draws an eye where it was six. Their frames too:
every polished arch in a scene is one draw, and every neon one (a hall's `look: "neon"`, `frame: "wire"`) another,
each in its doorway's colour, its lights answering its aim as its own material's did.

- **What a world maker does: nothing.** A doorway's `target` is still the opening a ray meets, where it was, and its
  light and frame still stand where they did; all three draw nothing themselves. `setGlow`, being aimed at, `showThrough`'s windows, hiding a doorway (`visible`, its or anything over it) and `dispose` work as they did.
- **A picture is seen from both sides.** While a window fills the doorway its veil isn't drawn, seen from the front or
  from behind. From behind the window shows the other half of the same place, what lies the way they look, never the
  front mirrored. A window with a flat picture (`picture: "flat"`) shows it from the front only, and the veil from
  behind. Going through a door from behind is as it was.
- **One thing it asks:** a doorway's `update(t, dt)` each frame, as the kit's own places, door halls and worlds
  already do. That is how its scene comes to draw it.
- **How it is drawn:** instanced meshes a scene, `nswp door veils` (solid), `nswp door lights` (added light, at
  `DOOR_GLOW_STRENGTH`), `nswp door frames` (alloy at a doorway's gloss) and `nswp door neon` (unlit, untouched by
  tone mapping), the doorway's own shaders with its colour and aim read from its instance. Each time the
  scene is drawn, after three has worked out where everything is, each doorway three would draw is written in: where
  it stands, its colours and its aim. They are culled and sorted round the doorways drawn. The main place's door is
  not among them: its frame, hyperspace, light and sign are its own two draws.
- **Shared with the label atlas:** both gather what they draw from the scene's `onBeforeRender`, through one hook a
  scene (`scene-frame.ts`), so neither takes the other's place, and a world's own `scene.onBeforeRender`, set before
  or after, is kept and called first. A world may chain onto it the usual way (keep `scene.onBeforeRender` as its
  previous, set a wrapper that calls it): each function set there is kept, newest last, and each call back into the
  hook from within one goes on to the next older, so every wrapper and the kit's work run once a drawing. A plain
  overwrite keeps the kit's work and drops what it overwrote; setting the previous back undoes the newest. (0.166.0
  recursed when a world chained after the kit had hooked its scene: the stack ran out in an XR frame and the XR loop
  stopped, COMBATRIG's staticScene.)
