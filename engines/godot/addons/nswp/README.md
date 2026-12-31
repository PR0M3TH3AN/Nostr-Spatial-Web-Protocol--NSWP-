# NSWP for Godot

**Games** follow the game interface standard in NSWP `docs/world-owned-interface.md`. Direct and door visits share one UI and sign-in service. The desk summons and two-finger hold open game pause first. Only the Arch opens visitor UI. Restore the game on dismissal. Generic console examples below describe the default renderer. Report adapter gaps explicitly.

Makes a Godot 4 project, exported for the Web, a world on the open spatial
web: it reads how a visitor arrived, and sends them on through their own
Airlock.

It also brings what a visitor already knows from every other world, so that
yours needn't remake it: the menu, the sounds, the standard doorway and the
way a visitor moves. Each is the reference kit's own, not a look-alike, and
each can be replaced with your own.

**Status (2026-11-18): run in Godot 4.7.2, exported for the Web, in Chrome
on a flat screen with a mouse and keyboard.** With the example beside this
addon:

- an ordinary link and an arrival both stand the visitor at the right entry
  point, and the arrival is taken out of the address;
- the kit's menu is over the canvas, with the way home, the sound volumes,
  how to move and fullscreen, and the kit's sound files are loaded;
- the standard doorway lights when pointed at, and a card says where it
  leads;
- moving the casual way and the intense way both work at the kit's speeds,
  with running and jumping in each;
- walking into a door leads to the visitor's Airlock with where they are
  going, and the way home leads home.

**Not tried:** a real headset (see "A headset" below), a real phone (a tap
on an emulated touch screen walks as it should), Firefox or Safari, and
Godot before 4.7. Nobody has listened to it
in Godot: a test can say the sounds are loaded, not how they sound.

## Set up

1. Copy `addons/nswp/` into your project and enable **NSWP** in Project
   Settings, Plugins. That adds the `Nswp` autoload and a setting,
   `nswp/airlock`: the Airlock to use for a visitor who arrived without one.
2. In your Web export preset, set **HTML, Custom HTML Shell** to
   `res://addons/nswp/web/shell.html`, and **HTML, Head Include** to your
   world's name and colour:

   ```html
   <meta name="nswp:title" content="My world">
   <meta name="nswp:accent" content="#4cc9f0">
   ```

   The shell is the page your world is exported with. It has no loading
   screen of Godot's: from its first moment it shows the crossing's room,
   blue-white particles on navy with that name and accent.
   The progress line fills as the engine arrives, and the
   doors open when your world asks for its menu (`Nswp.menu`). It also runs
   nothing written into the page itself, so it can be served under a content
   policy with no inline script. (Godot's engine still needs
   `'wasm-unsafe-eval'` there.) Never `'unsafe-eval'`: the add-on runs no
   string as code, so neither should your scripts. Reach the page through
   `JavaScriptBridge.get_interface`, not `JavaScriptBridge.eval`, which such
   a page refuses (the add-on's own console was blank in a headset until it
   stopped using it). The console's picture is copied across with
   `JavaScriptBridge.js_buffer_to_packed_byte_array`, which is Godot 4.3's
   and later's: in an older Godot the add-on still runs, but the console
   isn't shown in a headset (`console_pixels()` is empty).
3. In Project Settings, Application, Boot Splash: turn **Show Image** off
   and set **BG Color** to something dark. Nobody sees it, since the room is
   in front of it, but it is what the canvas holds for a moment.
4. After each export, copy everything in `addons/nswp/web/` but `shell.html`
   beside the exported `index.html`: the kit's script (`nswp-engine.js`),
   the script that starts the engine (`nswp-godot.js`) and the kit's sounds
   (`sounds/`). An export can't do this for you: files it adds go inside the
   game's package, and the page has to load these itself.
5. Serve the export over https, with the file that says who may announce it
   (`/.well-known/nswp.json`) and an announcement, as for any world. See
   [`docs/add-your-site.md`](../../../../docs/add-your-site.md). Neither has
   anything to do with Godot.

## Use

A whole world's worth:

```gdscript
func _ready() -> void:
	Nswp.menu("My world", Color("3df5a0"))     # the menu and the sounds

	var visitor := NswpVisitor.new()             # someone to walk about
	add_child(visitor)
	Nswp.place(visitor)                          # stood where they arrived

	var gate := NswpGate.new()                   # the standard doorway
	gate.url = "https://gallery.bitblocks.network/"
	gate.label = "The Gallery"
	gate.accent = Color("3df5a0")
	gate.visitor_group = "visitor"
	add_child(gate)
```

- **Where they arrive.** Add a `Node3D` named for each entry point
  (`main-entrance` at least) to the group `nswp_entry`. `Nswp.place(node)`
  stands the visitor there.
- **The menu and the sounds.** `Nswp.menu(title, accent)` puts the kit's
  menu over the canvas and starts its sounds. The menu has the way home, how
  to move at a desk, fullscreen, the way into a headset when there is one,
  the sound volumes and the visitor's own music. `Nswp.play("cross")` plays
  a cue by name; `Nswp.say("...")` shows a few words.
- **Doors.** An `NswpGate` is the standard doorway: set its `url`, `label`
  and `accent`. The one whose `url` is the visitor's main place (the kit
  says, `Nswp.main_door`) draws itself as that door, as the kit's own worlds
  do: 1.25 times as tall, a warm neon art-deco frame, and hyperspace inside
  that turns as you walk round it. `main_place` makes it always or never
  that door instead. **The door is there without placing it:** where the
  visitor's client names a main place (Cyberspace, under BitPortal) and none
  of the world's doors leads there, `NswpVisitor` stands an `NswpGate` to it
  near where they arrive, in sight, on the first spot the kit names whose
  floor its rays find and whose way back to them is clear
  (`Nswp.place_main_door`; the kit's rule, `NSWP.mainDoorPlaces`). Going
  through it is `Nswp.go_main()`. Set the visitor's `main_door` off for none.
  Set its `centrepiece` to the thing your world is about, and
  `centrepiece_half` to half its width: the door never stands in front of it.
  A door makes its own shape to walk into, lists itself in the menu, and
  lights when a visitor points at it from within ten feet. Moving the casual
  way, a press then goes through; moving the intense way, it is
  walked into. Walking in always goes through. From further off a door
  does nothing, so nobody leaves by a stray click.
  Its light is the colour of where it leads, as the kit's own doors are:
  set `picture_url` and `picture_sha256` to the soft 360° picture of the far
  world, served by your own world (the example serves the Gallery's from
  `previews/`). The script fetches and checks it and hands back only the
  colour; the door eases to it over the kit's 0.6 s, at once where the
  visitor turned Motion off. Without them, or where the picture can't be
  had, the door keeps its `accent`. `set_glow(colour, fade)` sets it
  yourself. The door keeps its colour in `glow_colour`: the script answers
  each door once, by its instance, and never again.
- **Protected travel.** The Foundry adds one `nswp_transit.gd` node and calls
  its `watch(visitor)` for fixed gates that stand beside that visitor. It covers
  both ordinary gates and the Cyberspace gate placed after arrival. The original
  picture colour stays visible until close. One mesh then shows the same
  blue-white field as the main door. At contact it covers both eyes. A lean
  can be withdrawn. A deliberate walk must cross the actual arch. The guard
  holds artificial movement for the submitted frame, with head tracking left
  alone. The engine then ends its session as before, and the page and Airlock
  handle navigation and consent. A refused move releases the hold.
  During cover the room receives no fresh head position. A headset uses
  two still particle layers during transit. Motion off also holds the field
  still outside the headset.
  The headless scene trial (`trials/godot-transit.gd`) covers lean, retreat,
  swept contact and refusal. The exported Chrome trial
  (`trials/godot-main-door.mjs`) checks the handoff on a flat screen.
  The emulated headset lacks the WebXR Layers support this engine needs.
  Stereo rendering, handoff and frame timing still need a physical headset.
- **Moving.** An `NswpVisitor` moves the casual way (click or tap the floor
  to walk there, with a ring where a press would lead and a dotted line the
  way there, drawn for them alone; drag to look) or the intense way (the mouse looks round,
  W, A, S, D walk, F uses, Escape is the menu), as the visitor chooses in
  the menu. Either way Shift runs and Space jumps; where there is no
  keyboard, two taps run and the menu's Jump control jumps. It is in the
  group `visitor`.
- **What they prefer, in every world.** A filled screen, the intense way at
  a desk, how fast the view turns and how wide they see are the visitor's
  own, set once and brought with them. An `NswpVisitor` starts from them and
  follows them as they change (`Nswp.kit.lookSpeed`, `Nswp.kit.fov`, read
  again on `console_changed`). A visitor of your own reads the same numbers.
- **The way home.** The menu offers it. `Nswp.home()` does it from your own
  code. If `Nswp.arrival.home` is true, this world is their home, and the
  menu offers their doors instead.
- **Signing in.** The menu offers it under "You": "You are a guest here.
  Sign in". It leaves for the visitor's own client, which asks them on its
  own page and brings them back here; `Nswp.arrival.name` and `pubkey` are
  then filled if they chose to come by name. `Nswp.sign_in()` does it from a
  button of your own. Never draw a sign-in yourself, and never ask for a
  password or a key: that is the one thing about signing in a world must not
  do ([NSWP-10](../../../../protocol/10-identity.md)). They sign in once, in
  their own client, and arrive at every world signed in: there is nothing
  for your world to keep in step.
- **Their look.** "Change how you look" is beside it and works the same way:
  `Nswp.change_look()`. They come back wearing it (`Nswp.arrival.look`).
- **Their agents.** The menu's BitAgents row, under Travel, opens their own
  client's BitAgents over your world where the browser can (BitBrowser), with
  nothing for your world to do. Elsewhere it leaves for their client's room
  with that panel open, and back through the door, at the place they arrive
  by: `Nswp.agents()` from a button of your own.
  Your world never sees their agents.
- **A headset.** An `NswpVisitor` starts a session when the visitor presses
  Enter VR in the menu, and a visitor who left a headset to come here is
  told where that is. Leaving through a door ends the session for you.

  Godot needs the browser's WebXR Layers to start a session. A Quest's
  browser has them. One that doesn't needs the polyfill Godot's manual names,
  as a file of your own beside the page. A session that can't start is said
  in the menu, and `NswpVisitor.headset_failed` says why.

  **In a session they move as in every other world,** by their own settings,
  which are theirs to change in the menu's Moving tab. The casual way: a stick
  held forward shows a ring on the floor where that hand points, and letting
  go steps there with a short fade; a stick pulled back steps back a metre;
  the other stick turns a notch at a time. The intense way: one stick walks,
  the other turns, smoothly. What a stick means is the kit's to say
  (`Nswp.hands`), so it is the same here as anywhere. Your world's own floors
  and walls say where a visitor may stand: a step lands only on something
  they could stand on, with room for them, and a walk stops at a wall.
  Pointing a hand at a door within reach lights it, and the trigger goes
  through.

  **The menu is on the arm, as in every world.** A hand turned palm up, or
  a wrist turned to the eyes as to read a watch, near and in view, held a
  moment, shows BitPortal's arch flat on that forearm, and the world's own
  tile beside it where the world has one (`Nswp.world_menu`). The other
  hand's trigger on the arch opens the kit's own console lying flat beside
  the forearm in its plane, at 0.3 of its size, turning with the arm and
  never toward the eyes, where the kit says (`armPlace`, engine script 30,
  from each grip's `along`). On the side toward the hand that presses it
  opens slid toward the arm's own hand, so that it isn't before the arch
  (engine script 33). On the
  world's tile, the world's own tabs, or the world's press
  (`world_menu_pressed`). The arch again, or Close, puts it away, and so does
  turning the palm back down. A hand that reaches for the other's wrist finds
  the arch there however that arm is turned (engine script 34): the visitor
  node gives `Nswp.hands` each hand's `ray` for it. Where your world puts
  something of its own in a hand, say `holds: true` on that hand's pad, so that
  two hands on one thing don't bring the arch. No controller button opens it: B, Y and every
  other button are your world's. Home is in it, under Travel, and so is the
  way out of the headset. The kit decides which forearm is up, by the same
  test as its own worlds (`Nswp.hands`, given each grip and the head, answers
  `arm`), and paints the two tiles (`Nswp.arm_tiles`,
  `Nswp.arm_tiles_pixels`): the visitor node places and presses them. With an
  engine script older than version 29 there is no `arm`, and the console
  comes up on B or Y as it did, floating about a metre in front of them.

  The kit draws the console's picture and says where each row is and how it
  is lit (`Nswp.console`, `Nswp.console_pixels`): the visitor node shows what
  it is told and chooses nothing, so when the kit's console changes, yours
  does. The picture is brought across only when what it shows changes (a
  press, a tab, a page), never for pointing: the row pointed at is lit by a
  box the node draws over it, in the colours and corners the kit gives.

  **The first-time note is shown in it.** A visitor's first headset session
  starts them walking and turning smoothly, as in every other world, and the
  console comes up with a note saying so, with a press for steps instead. It
  goes by itself after 15 seconds.

  **Not tried in a real headset.** It is tried on a flat page with made-up
  hands, which shows everything but a real controller: its names for its
  stick and buttons, and which way its stick reads as forward
  (`STICK_FORWARD` in `nswp_visitor.gd`, the one number to flip if a visitor
  steps back when they push forward).
- **The form they are in.** `Nswp.arrival.form` is `"touch"` or `"desk"`:
  how they were using the last world, where this device can do the same.
  Lay your own interface out by it. It goes on with them through a door.
- **Who they were with.** Set `Nswp.joined` and `Nswp.mic` as they change,
  if your world has rooms of its own, and they go with the visitor to the
  next world. `Nswp.arrival` has the same as they arrived.

## Things visitors carry

A visitor has a bag, and may take one thing from it in hand. Some things do
something: a toy blaster sends out darts ([NSWP-17](../../../../protocol/17-items.md)).
To have that in your world:

```gdscript
var items := NswpItems.new()
items.visitor = $Visitor       # an NswpVisitor, or the node that stands where they stand
items.rule = "allowed"         # what your world's announcement says of items
add_child(items)
```

Where your `world.json` names the items it takes (`items_only`, `items_refused`; NSWP-17, "A world's
lists"), hand the node the same lists, `items.items_only = PackedStringArray([...])` and
`items.items_refused`, as your announcement says them. An item they refuse is then drawn on
nobody and does nothing, and its holder's Bag says "Not allowed here".

That is all of it. The Bag tab joins the menu; what a visitor holds is
drawn in their hand; what it sends out flies, sticks to anything of yours
with a collision shape, lets go and is gone. A tap or a click on the view
is the item's first press, and a press held still walks. Nothing of your
world has to be an item.

Almost none of it is this addon's: the kit's own script on the page does
everything that isn't drawing, and it is the same code a Three.js world
runs. So an item behaves the same in your world as in any other.

Three things to do beside the code:

1. **Nothing, in your announcement:** a world has items unless it says
   otherwise. A world that leaves `NswpItems` out can't draw them, and
   says so: `"items": "none"` in its `world.json`, signed and published,
   so that doors to it tell the truth.
2. **Serve the locked box.** An item's own logic runs in a page of its own
   that can reach nothing: `item-box.html`, beside your `index.html`. Its
   text is `ITEM_BOX_HTML` in the kit's core, and your host must send it
   with exactly `ITEM_BOX_CSP` as its Content-Security-Policy (or
   `itemBoxCsp(client)`, if your world lets its visitors' client show it in
   a frame: the box must let that client be above it too) and none of
   your site's other content rules. `scripts/build-godot-example.mjs` in
   the kit's repository does both for the example. Where it isn't served
   that way, items are shapes in your world and do nothing of their own;
   set `items.scripts = false` to say so.
3. **Let your page fetch models:** `connect-src` with `https:` and
   `blob:`. An item's files are wherever its maker keeps them, and the kit
   reads each model's own pictures out of its file through `blob:`
   addresses (in Chromium, by fetching them).

**Making an item in Godot.** Build it as a scene: one unit is one metre, it
stands on its base, and it faces -Z. Then:

```
godot --headless --path . --script addons/nswp/nswp_item_model.gd -- res://mallet.tscn mallet.glb
nswp make-item mallet.glb --title "Mallet" --host https://your.site/items/
```

The first writes the scene out as the one file an item's model is. The
second measures it, names it by its hash and writes its description, ready
to sign. A material named `tint_accent` (Godot won't keep a colon in a
name) is a colour whoever holds it may choose. The item then works in
every world that draws items, whatever each is made with.

With `NswpPeople` beside it (below), what a visitor holds is seen by
everyone in the room, and what it sends out reaches them: a hit, how
someone is, and muting one person's items all work as in every world.

**Not here yet:** anything of this in a headset.

## The picture a door shows

A world must have one: a 360° picture taken from where a visitor arrives,
which a door to your world shows before anyone comes through
([NSWP-04](../../../../protocol/04-previews.md)). The addon takes it for
you. With your world open in a browser, in the page's console:

```js
const shot = await NSWP.capturePreview(2048); // { base64, width, height, bytes }: a WebP file
```

The addon takes six square views from your `main-entrance`, at eye height,
and the kit paints them into one picture: the same painting every other
world's picture is made with. Keep the file under its SHA-256, serve it
from your site, and name it in your `world.json`:

```json
"previews": [{ "url": "https://your.site/previews/<sha256>.webp", "type": "pano", "sha256": "<sha256>", "width": 2048, "height": 1024 }]
```

Then sign and publish your announcement again: the picture's hash is part
of it.

- **Left out of it:** other people, and whatever anyone carries. Put any
  node of your own that is about one visitor, or changes from moment to
  moment, in the group `nswp_not_in_preview` (`Nswp.NOT_IN_PREVIEW_GROUP`),
  or hide it when `Nswp.preview_taking(true)` is emitted.
- **Taken without fog or glow:** they differ from one view to the next and
  would leave seams.

## Other people

A visitor may join the room of your world, and then sees and hears whoever
else is there:

```gdscript
var people := NswpPeople.new()
people.visitor = $Visitor      # an NswpVisitor, or the node that stands where they stand
people.items = $Items          # your NswpItems, if you have one: what people hold is drawn
add_child(people)
```

The room's part of the menu is added (Join, the microphone, chat, who is
here), and whoever has joined is drawn: the same figures, names and
written words as in every other world, because the kit's script makes them
and this node only draws what it is handed. Voices and chat are the page's
own; there is nothing of sound to set up.

**People are the Docent**, the artist's robot every Three.js world draws
them as: in their look's colours and finish, with what their eye and chest
show, walking, at their size, sitting, with what they hold and their hat.
The kit poses it, as everywhere; `NswpDocent` only draws it
([docs/plans/godot-docent.md](../../../../docs/plans/godot-docent.md)). Its
file goes beside your exported page with the kit's script (`web/docent/kit/`,
about 1.2 MB), so it comes from your own site and nowhere else: copy all of
`web/` beside your export, as for the script. Until the file has come, a
plain stand-in holds each person's place. Set `people.docent = false` for
the old figure of three shapes.

Godot's Compatibility renderer has no clearcoat, so a "gloss" finish is a
low roughness and a stronger specular in its place
(`docent/docent_paint.gdshader`).

Nobody is joined to anything until they ask, having been told what joining
shows of them. Set `people.shared_music = false` for a place that wants
none of its visitors' music shared.

Two people who arrive in the same spot step apart. An `NswpVisitor` moves
itself; for a visitor of your own, connect `Nswp.nudged` and add what it
gives to where they stand.

**Values of your world's own**, said to everyone in the room and to anyone
who joins later: who is in which hall, a door's state. The latest of each
goes, at most one a second, over the room's own connections, never a relay:

```gdscript
Nswp.room_heard.connect(func(name: String, who: String, value: Variant) -> void:
	if name == "mygame:hall":
		if value == null:
			left_hall(who)      # they let it go, left or dropped
		else:
			show_in_hall(who, value))
Nswp.room_hear("mygame:hall")              # from now on, through leaving and joining again
Nswp.room_say("mygame:hall", {"hall": 3})  # false outside the limits or with no room joined
```

A name is `<your world>:<word>` (a to z, 0 to 9 and `-`, 32 at most), and a
value anything JSON holds, 4096 bytes at most. `who` is the member's session
key, as `Nswp.people_info()` gives it. Your own values are not told back to
you. The example hears `foundry:note`
([controls-kit.md](../../../../docs/controls-kit.md), "Values of your own, said to the room").

**Not here yet:** a screen someone shares, pressing a person's picture (the
People tab has everyone), and anything of this in a headset.

## Using your own instead

Everything above is a default.

| To change | Do this |
|---|---|
| The door's look | Use `NswpPortal` (an `Area3D` that goes through, with nothing drawn) and draw your own. Say on it where it leads: `Nswp.read_address(url).domain` is the part to show. |
| The sounds | Pass your own to `Nswp.menu(title, accent, {"sounds": {...}})`, as in any world's settings ([`docs/controls-kit.md`](../../../../docs/controls-kit.md), "Sound"). A cue you don't name stays the default. |
| How visitors move | Write your own. Put it in the group `visitor`, tell `Nswp.moved(metres)` how far it walked each frame so steps are heard, and read `Nswp.moving`, `Nswp.menu_open` and `Nswp.kit` so it agrees with the menu. |
| How much room the menu takes | Use `Nswp.set_playing(true)` in a round and `Nswp.set_presence("quiet")` for the game HUD. For a game register its own menu action. The desk key left of 1 and a two-finger hold summon that menu first. Keep the Arch available to open visitor UI explicitly and suppress gameplay input while it is visible. See [NSWP-11](../../../../protocol/11-the-visitors-console.md). |
| Where the visitor's things are | Draw any of them in your own interface: `Nswp.run("home")` from your pause menu, `Nswp.run("sound-music")` from your settings screen, `Nswp.open_console()` from a button on a wall. `Nswp.console_view()` has every one with its words as they stand, and `console_changed` says when to read it again. Each is the same thing the menu has, so it uses the visitor's own settings and their own home ([NSWP-11](../../../../protocol/11-the-visitors-console.md), "Drawing it yourself"). |
| The menu | Leave `Nswp.menu()` out and draw your own. You then owe the visitor the way home yourself (`Nswp.home()`), wherever they can reach it. |

The numbers a visitor's body knows are in `Nswp.kit`: walking pace, how far
a tap takes them, how far a mouse turns the view, the size of a doorway.
Changing them makes your world feel different from every other. That is
yours to decide, and worth deciding on purpose.

## What is in here

| File | What it is |
|---|---|
| `nswp.gd` | The `Nswp` autoload. It also keeps a visitor's progress with their account: `save()`, `load_save()` and the signals `saved` and `loaded` ([NSWP-12](../../../../protocol/12-saves.md)); and says values of your world's own to the room: `room_say()`, `room_hear()` and the signal `room_heard`. |
| `nswp_portal.gd` | `NswpPortal`: a door with nothing drawn. |
| `nswp_gate.gd` | `NswpGate`: the standard doorway. Set `category` and its sign says what kind of place it leads to. |
| `nswp_visitor.gd` | `NswpVisitor`: a visitor who moves the way every world's do. |
| `nswp_items.gd` | `NswpItems`: what a visitor holds, and what it sends out. |
| `nswp_people.gd` | `NswpPeople`: the room, and everyone else in it. |
| `nswp_docent.gd` | `NswpDocent`: the Docent's file, read once, and a copy of it for each person, posed and painted as the kit says. |
| `docent/*.gdshader` | The Docent's paint (`docent_paint`) and its eye and chest screens (`docent_screen`): the kit's own, written for Godot. |
| `nswp_item_model.gd` | Writes a scene out as an item's model. Run it from a terminal. |
| `gate/frame.obj` | The doorway's frame. Made from the reference kit's modelling code; don't edit it here. |
| `gate/main-frame.obj` | The frame of the door to the visitor's main place, likewise. |
| `gate/*.gdshader` | The kit's metal, the field of light in a doorway and its glow, and the hyperspace in the main place's door (`hyperspace`), written for Godot. |
| `web/` | What goes beside the exported page: the kit's script, its sounds and the Docent's files. Godot ignores this folder. |

## The example

[`../../example/`](../../example/) is a small world that uses all of the
above: two entry points, two doors and a floor. It is public as The Foundry,
at <https://foundry.bitblocks.network>, with a door to it in the Workshop. The project file beside it
(`engines/godot/project.godot`) opens in Godot 4.

To export it and try it in a browser, from the repository's root:

```
npm run build:godot
node scripts/serve-local.mjs
```

The first needs Godot 4 and its web export templates (`GODOT=/path/to/godot`
if it isn't on the PATH). The export is about 40 MB, nearly all of it Godot
itself, and isn't kept in the repository. The same command writes the
world's manifest and its site's headers beside the export, from
`engines/godot/world.json`: a Godot world of your own needs the same two
things ([`scripts/build-godot-example.mjs`](../../../../scripts/build-godot-example.mjs)
shows both, and `nswp check <address>` says whether a site has them right). On that server its door leads to
the copies of the other sites served there
([`docs/local-server.md`](../../../../docs/local-server.md)).

## What a world owes its visitors

The short list in
[`protocol/09-what-a-world-owes.md`](../../../../protocol/09-what-a-world-owes.md)
applies whatever the engine. The ones a Godot world is most likely to miss:

- Take the arrival out of the address (reading it does this) and don't keep
  it anywhere.
- Never ask a visitor for their key, and never show a sign-in of your own for
  their identity: who they are comes from `Nswp.arrival`, checked.
- Don't join anyone to other people, or turn a microphone on, on the word of
  the page's address. Only `Nswp.arrival` says so.
- Connect a visitor to nobody in `Nswp.arrival.blocked`.

## A paid world's gate

The kit's own script holds the gate of a paid world: what the visitor
holds, what is for sale, and the one control that asks to buy, in the menu
(`docs/other-engines.md`, "A paid world's gate"). Your world draws the gate
and stops the visitor where it stands.

```gdscript
func _ready() -> void:
	Nswp.menu(TITLE, ACCENT)
	Nswp.gate_changed.connect(func(_g: Dictionary) -> void: _tend_gate())
	Nswp.gate()          # in a world whose own site names what it is entered by
	_tend_gate()

func _tend_gate() -> void:
	var shut := not Nswp.gate_open()
	$Gate.visible = shut
	$Gate/Shape.set_deferred("disabled", not shut)
```

`Nswp.gate_now` is what it last said: `why`, `offers`, `until`. Outside a
browser there is nobody to ask: in the editor the gate is open for you to
walk your own world, and in anything else exported it is shut. The example
has a gate across its way and calls `Nswp.gate(false)`, because The Foundry
is free: nothing is made, read or asked.

**Tried (2026-11-21):** the example, exported with Godot 4.7, with its gate
switched on in a scripted browser and BitUnlock's sandbox on one machine
(`trials/front-room-godot.mjs`): a visitor stopped at the gate, a purchase
with pretend sats, the gate opening on the receipt, the kit as shipped
refusing that receipt, another visitor kept out, a pass running out with
the visitor inside. **Not tried:** a real headset, a real sign-in address's
screen, a real purchase.

**Wormhole cover.** The exported page uses the shared engine script.
`trials/engine-cover.mjs` runs the script in Chrome with a stand-in game,
checking download, readiness, refusal and failure. The new cover has not
been tested in a running Godot export or on a headset. BitBrowser owns
the immersive handoff. Set `data-crossing="chamber"` on the engine script
in the shell for the old sliding doors.

## Not here yet

- **A screen someone shares** in a room: it is watched on one of the kit's
  panels, and there are none of those here yet.
- **In a headset:** what is in a visitor's hand (`NswpItems`) is not held or
  used there yet. Where no hand is tracked at all (gaze and pinch), a
  Three.js world floats the arch low in front; here there is no arch then.
- **The view through a door** of where it leads: a doorway here shows its
  field of light.
- **A room of its own shape to cross in.** The crossing's room is there, at
  both ends of every trip, but it is the page's picture of it, seen from its
  middle facing the doors. A Three.js world's can be looked round in.
- **Posting from a world** ("My public feed"). Signing in is here; the feed
  is not yet.
