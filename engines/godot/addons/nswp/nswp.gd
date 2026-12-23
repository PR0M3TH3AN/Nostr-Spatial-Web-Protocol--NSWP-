extends Node
## The NSWP kit for Godot: how a visitor arrived, the doors out, and the menu and sounds
## every world shares.
##
## A world is a website, and a Godot project exported for the Web is one. What makes it a
## world is small: reading how the visitor arrived from the page's address, and sending them
## on through their own Airlock. This autoload does both, by calling the engine-neutral
## script (`web/nswp-engine.js`) that the exported page loads. See the README beside this file
## for what to set in the export.
##
## It is registered as the autoload `Nswp` when the plugin is enabled:
##
##     func _ready() -> void:
##         Nswp.place($Player)                        # stand them at the entry they asked for
##         # (someone who left a headset to come here is offered the way back in by the page)
##
##     Nswp.go("https://gallery.example/")            # through a door
##     Nswp.home()                                    # back to their own start
##
## It also brings the kit's own menu and sounds, the same ones every other world has:
##
##     Nswp.menu("My world", Color("3df5a0"))         # the menu, over the canvas, and the sounds
##     Nswp.play("cross")                             # a cue by name
##
## The defaults for the rest are beside this file: `NswpGate` is the standard doorway, and
## `NswpVisitor` moves a visitor the way every world's visitors move. Use them, or your own.
##
## Outside a browser (in the editor, or a desktop build) there is no Airlock and nobody
## arrived: `arrival` has its plain values, and the doors only say where they would lead.

## How the visitor arrived was read. Emitted once, at start, in a browser or not.
signal arrived(arrival: Dictionary)
## A door could not be gone through: `reason` is one word (`url_not_https`, `no_destination`, ...).
signal refused(reason: String)
## The visitor chose how to move, in the menu: "casual" or "intense". `moving` is already set.
signal moving_changed(moving: String)
## The menu was opened or closed. While it is open, leave the visitor where they are and let the pointer go.
signal menu_toggled(open: bool)
## The visitor pressed Enter VR (true) or Leave VR (false) in the menu. A browser starts a
## headset session only on a press, and this is one: start it now.
signal vr_pressed(enter: bool)
## Something in the visitor's console changed: a volume, the words on a control. If you
## draw any of it yourself (`console_view`), read it again.
signal console_changed
## The visitor pressed Jump in the menu: the way to ask where there is no keyboard.
signal jump_pressed
## The visitor chose a door from the menu's list (`add_door`). It has been gone through already
## if it has an `enter()` of its own.
signal door_chosen(id: String)
## A row of the world's own menu was pressed (`world_menu`), by the `id` it was given.
signal world_row_pressed(id: String)
## The world's own tile was pressed, where it is a press of the world's (`world_menu` with
## {"press": true}): open the world's own menu, drawn by the world.
signal world_menu_pressed
## The crossing's room changed: "arriving" (its doors shut, the world loading), "opening",
## "none" (gone: the world is the visitor's), "leaving", "shut" or "failed". The room is drawn
## by the page, over the canvas, from before the engine loaded: see `ready()`.
signal crossing_changed(state: String)
## Who the visitor is here changed: they signed in or out, in the menu. `who` has `guest`, and
## for someone signed in `name`, `pubkey`, `picture` and `about`. A name is theirs only while
## they are signed in here.
signal who_changed(who: Dictionary)
## A paid world's gate changed: it opened, shut, or has something new to say. `gate` is what
## `gate()` gives: act on `open`, and show `why` if you draw your own words.
signal gate_changed(gate: Dictionary)
## What was asked for with `load()` has come: `found` is false when nothing was kept in that slot.
## `from` is "account" or "device".
signal loaded(slot: String, found: bool, data: String, from: String)
## What was handed to `save()` has been kept: `kept` is "account", "device" or "nowhere", and `said`
## is words for the visitor ("Saved to your account").
signal saved(slot: String, kept: String, said: String)
## The kit moved the visitor a little along the floor: they arrived on top of someone. An
## `NswpVisitor` moves itself; a visitor of your own adds `by` to where it stands.
signal nudged(by: Vector3)
## A value of the world's own, said by someone in the room, for a name you hear (`room_hear`):
## `who` is their session key, `value` what they said (from its JSON: a Dictionary, an Array, a
## number, a String or a bool), or null once they stopped saying it, left or dropped.
signal room_heard(name: String, who: String, value: Variant)

## The project setting that names the Airlock to send a visitor through when they arrived
## without one of their own. A visitor who came through an Airlock always goes back through theirs.
const AIRLOCK_SETTING := "nswp/airlock"
const DEFAULT_AIRLOCK := "https://portal.bitblocks.network/go/"
## The project setting that names where a visitor signs in when no client brought them: they opened
## your world's address themselves. A visitor a client brought signs in where that client says.
## Set it to "" to offer none.
const SIGNER_SETTING := "nswp/signer"
const DEFAULT_SIGNER := "https://bitlogin.network/"
## Nodes in this group are places a visitor can arrive: each is named for its entry point.
const ENTRY_GROUP := "nswp_entry"
const MAIN_ENTRANCE := "main-entrance"

## How the visitor arrived. Read it after `_ready`, or on `arrived`.
##
## - `arrived`: false for someone who came by an ordinary link.
## - `entry`: the entry point the door named, or "".
## - `immersive`: they left a headset session to come here. The page offers the way back in, once you call `headset(true, false)`: a press anywhere reaches you as `vr_pressed(true)`.
## - `home`: this world is where they start, and their own client brought them. Offer the way
##   to their doors (`doors()`) and leave the way home out.
## - `joined`, `mic`: they were among people where they came from, and heard.
## - `moving`: "casual" or "intense", how they were moving, on the device they are on.
## - `form`: "touch" or "desk": how to lay things out for them on a flat screen. It is how
##   they were where they came from, where this device can do the same.
## - `blocked`: keys of people they have blocked everywhere. Connect them to nobody on it.
## - `look`: how they chose to be seen, or "" if they came plain.
## - `guest`, `name`, `pubkey`: who they chose to be. A name is filled only when their pass
##   checked out for this site.
## - `canGoHome`: whether `home()` would lead anywhere.
var arrival: Dictionary = {
	"arrived": false,
	"entry": "",
	"immersive": false,
	"home": false,
	"joined": false,
	"mic": false,
	"moving": "casual",
	"form": "desk",
	"blocked": [],
	"look": "",
	"guest": true,
	"name": "",
	"pubkey": "",
	"canGoHome": false,
	"warnings": [],
}

## How the visitor is moving now: "casual" or "intense". It starts as they arrived, the menu
## changes it (`moving_changed`), and it goes with them through a door.
var moving: String = "casual"
## Whether they are in this world's open room with other people, and whether their microphone
## is on. Set these if the world has rooms of its own; they go with the visitor through a door.
var joined: bool = false
var mic: bool = false
## Identity keys of people they blocked here during this visit, for their own client to ask about.
var blocked_here: PackedStringArray = PackedStringArray()
## Whether the kit's menu is open over the canvas.
var menu_open: bool = false
## How a paid world's gate stands, as `gate()` last gave it and `gate_changed` last said. A
## world with no gate is "free", and open.
var gate_now: Dictionary = {"state": "free", "open": true, "reason": "", "why": "", "offers": [], "until": null}
## Whether there is a mouse to move the intense way with. False on a phone.
var hand_pointers: bool = false
var has_mouse: bool = true

## The numbers every world shares, so that moving about feels the same in all of them and a
## doorway is the same size. In a browser they are read from the kit's script; these are the
## same numbers, for the editor. Lengths are metres, angles radians, speeds per second.
var kit: Dictionary = {
	"walkSpeed": 2.4,
	"topSpeed": 4.2,
	"tapReach": 6.0,
	"sprint": 1.75,
	"dragLook": 0.005,
	"lookSpeed": 0.0022,
	"fov": 0,
	"pitchLimit": 1.4835298641951802,
	"entryPlacesLeast": 4,
	"entryPlacesRooms": 8,
	"entryClear": 1,
	"tiltLimit": 1.0471975511965976,
	"levelRate": 1.6,
	"doubleTap": 400,
	"pathMost": 12,
	"faceRate": 2.8,
	"fadeSeconds": 0.12,
	"stepReach": 5.0,
	"backStep": 1.0,
	"jumpHeight": 0.45,
	"jumpGravity": 9.8,
	"gateWidth": 1.5,
	"gateHeight": 2.1,
	"gateSpring": 1.35,
	"gateSignHeight": 2.82,
	"mainDoor": {"height": 2.625, "spring": 1.875, "signHeight": 3.745, "neon": "#ffb45c", "hyperspace": "#5aa8ff"},
	"doorReach": 3.05,
	"doorSpacing": 2.5,
	"doorGlowStrength": 1.8,
	"doorGlowFade": 0.6,
	"cues": [],
}

var _js: JavaScriptObject = null
## The frame the page was last asked about, what it answered, and what is to be said with the next.
var _frame_at: int = -1
var _frame_now: Dictionary = {}
var _frame_said: Dictionary = {}
var _menu: bool = false
## Doors listed in the menu, by id: each a node with `enter()`, and what it is called.
var _doors: Dictionary = {}

## Optional scene hook. Draw a protected eye frame before an engine-owned WebXR session is ended.
var travel_guard: Callable
## A protected eye frame never supplies a new head position to the room.
var transit_hidden := false
## The names this world hears from the room (`room_hear`): while there are any, what is heard is
## asked for each frame.
var _hearing: Dictionary = {}


func _ready() -> void:
	if OS.has_feature("web"):
		_js = JavaScriptBridge.get_interface("NSWP")
		if _js == null:
			push_warning("NSWP: nswp-engine.js isn't on the page. Add it to the export's Head Include; see addons/nswp/README.md.")
		else:
			var options := {
				"airlock": str(ProjectSettings.get_setting(AIRLOCK_SETTING, DEFAULT_AIRLOCK)),
				"signer": str(ProjectSettings.get_setting(SIGNER_SETTING, DEFAULT_SIGNER)),
			}
			var read: Variant = JSON.parse_string(str(_js.start(JSON.stringify(options))))
			if typeof(read) == TYPE_DICTIONARY:
				arrival.merge(read, true)
			var numbers: Variant = JSON.parse_string(str(_js.kit()))
			if typeof(numbers) == TYPE_DICTIONARY:
				kit.merge(numbers, true)
	moving = "intense" if str(arrival.get("moving", "casual")) == "intense" else "casual"
	arrived.emit(arrival)


func _process(_delta: float) -> void:
	if _js == null:
		return
	if not _hearing.is_empty():
		_hear()
	# What the visitor did in the menu since the last frame.
	var happened: Variant = JSON.parse_string(str(_js.events()))
	if typeof(happened) != TYPE_ARRAY:
		return
	for event: Variant in happened:
		if typeof(event) != TYPE_DICTIONARY:
			continue
		match str(event.get("type", "")):
			"moving":
				moving = "intense" if str(event.get("moving", "")) == "intense" else "casual"
				moving_changed.emit(moving)
			"menu":
				menu_open = bool(event.get("open", false))
				menu_toggled.emit(menu_open)
			"vr":
				vr_pressed.emit(bool(event.get("enter", true)))
			"console":
				# The kit brought the console up itself, in a headset: its one-time question, or
				# something pressed that opens the controls on one of their sections.
				console_asked.emit(bool(event.get("open", true)))
			"preview":
				# Whoever makes this world asked for its 360° picture (`NSWP.capturePreview` on the page).
				_take_preview(int(event.get("size", 1024)))
			"changed":
				# The visitor may have changed how fast the view turns or how wide they see: the numbers are read again.
				var again: Variant = JSON.parse_string(str(_js.kit()))
				if typeof(again) == TYPE_DICTIONARY:
					kit.merge(again, true)
				console_changed.emit()
			"jump":
				jump_pressed.emit()
			"main":
				guarded_travel(go_main)
			"home":
				guarded_travel(home)
			"doors":
				guarded_travel(doors)
			"identity":
				guarded_travel(sign_in)
			"figure":
				guarded_travel(change_look)
			"agents":
				guarded_travel(agents)
			"crossing":
				crossing_changed.emit(str(event.get("state", "")))
			"gate":
				var stands: Dictionary = (event as Dictionary).duplicate()
				stands.erase("type")
				gate_now = stands
				gate_changed.emit(gate_now)
			"who":
				for field: String in ["guest", "name", "pubkey"]:
					arrival[field] = event.get(field, arrival.get(field))
				who_changed.emit(event)
			"loaded":
				loaded.emit(str(event.get("slot", "")), bool(event.get("found", false)), str(event.get("data", "")), str(event.get("from", "")))
			"saved":
				saved.emit(str(event.get("slot", "")), str(event.get("kept", "nowhere")), str(event.get("said", "")))
			"glow":
				# A door's light in its picture's colour, as `door_glow` asked: a colour, never a picture.
				var lit: Variant = _glowing.get(str(event.get("id", "")))
				if lit is Node and is_instance_valid(lit) and lit.has_method("set_glow"):
					lit.set_glow(Color.html(str(event.get("glow", "#ffffff"))), float(event.get("fade", 0.0)))
			"world-row":
				world_row_pressed.emit(str(event.get("id", "")))
			"world-menu":
				world_menu_pressed.emit()
			"door":
				var id := str(event.get("id", ""))
				door_chosen.emit(id)
				var listed: Variant = _doors.get(id)
				if typeof(listed) == TYPE_DICTIONARY and is_instance_valid(listed.door) and listed.door.has_method("enter"):
					listed.door.enter()


# ------------------------------------------------------------------------ things visitors carry
# The kit's own script does everything about an item that isn't drawing (NSWP-17). `NswpItems`
# is the node that draws: a world adds that, and has no need to call these itself.

## Begin: the Bag tab joins the menu, and what a visitor holds can be drawn. `rule` is what the
## world's announcement says of items: "allowed" (which is what saying nothing means) or "play". Call after `menu()`. Returns
## `{ "ok": true }` once it has begun.
func items(rule: String, options: Dictionary = {}) -> Dictionary:
	if _js == null or not _menu:
		return {"ok": false}
	var asked := options.duplicate()
	asked["rule"] = rule
	var began: Variant = JSON.parse_string(str(_js.items(JSON.stringify(asked))))
	return began if typeof(began) == TYPE_DICTIONARY else {"ok": false}


## Every frame: say where the visitor is, and be told what to draw. It is asked of the page once
## a frame however many nodes call it: the first call asks, and the rest are given the same answer.
## `view` is what `view_of()` makes. What a node has found out since the last frame goes with it
## (`frame_say`).
func frame(view: Dictionary) -> Dictionary:
	if _js == null:
		return {}
	if transit_hidden:
		_frame_said.clear()
		return _frame_now
	var n := Engine.get_process_frames()
	if n == _frame_at:
		return _frame_now
	_frame_at = n
	var said := view.duplicate()
	said.merge(_frame_said, true)
	_frame_said = {}
	var now: Variant = JSON.parse_string(str(_js.frame(JSON.stringify(said))))
	_frame_now = now if typeof(now) == TYPE_DICTIONARY else {}
	# Two people who arrive in the same spot step apart: the kit says how far to move this one.
	var nudge: Variant = _frame_now.get("nudge")
	if typeof(nudge) == TYPE_ARRAY and nudge.size() == 2:
		nudged.emit(Vector3(float(nudge[0]), 0.0, float(nudge[1])))
	return _frame_now


## Something to say with the next frame: what the kit asked a node to find out (for items, what
## each thing ran into), or a number of the view a node knows better than the camera does.
func frame_say(key: String, value: Variant) -> void:
	_frame_said[key] = value


## Where the visitor is, for `frame()`: their view and which way it faces, the floor under them,
## and how wide they see. `visitor` is the node that stands where they stand.
func view_of(camera: Camera3D, visitor: Node3D, delta: float) -> Dictionary:
	var size := camera.get_viewport().get_visible_rect().size
	var turn := camera.global_transform.basis.get_rotation_quaternion()
	var at := camera.global_position
	return {
		"dt": delta,
		"head": [at.x, at.y, at.z],
		"turn": [turn.x, turn.y, turn.z, turn.w],
		"floor": visitor.global_position.y if visitor != null else at.y - 1.6,
		"fov": camera.fov,
		"aspect": size.x / maxf(1.0, size.y),
		"presenting": in_headset(),
	}


## Begin: the room's part of the menu is added (Join, the microphone, chat, who is here), and
## other people can be drawn. Call after `menu()`. Nobody is joined to anything until they ask.
## Returns `{ "ok": true }` once it has begun.
func people(options: Dictionary = {}) -> Dictionary:
	if _js == null or not _menu:
		return {"ok": false}
	var began: Variant = JSON.parse_string(str(_js.people(JSON.stringify(options))))
	return began if typeof(began) == TYPE_DICTIONARY else {"ok": false}


## What to draw a person's figure with, by the name a frame gave: three shapes and the colours of
## the kit's metal. Empty for a name no longer in use.
func figure(figure_name: String) -> Dictionary:
	if _js == null:
		return {}
	var got: Variant = JSON.parse_string(str(_js.figure(figure_name)))
	return got if typeof(got) == TYPE_DICTIONARY else {}


## The Docent, for an add-on that draws it (`people({"docent": true})`), once: its file and faces in
## base64, the order of its bones in a person's `pose`, the bones a size moves, and its screens.
## `{ "ok": false, "waiting": true }` while the kit fetches it from this world's own site.
func docent() -> Dictionary:
	if _js == null:
		return {"ok": false, "why": "no-page"}
	var got: Variant = JSON.parse_string(str(_js.docent()))
	return got if typeof(got) == TYPE_DICTIONARY else {"ok": false, "why": "unreadable"}


## A board's picture, as a PNG in base64, by the key a frame gave. "" for a key no longer in use.
func board(key: String) -> String:
	return "" if _js == null else str(_js.board(key))


## What this visitor sees of each person: for tests.
func people_info() -> Variant:
	return null if _js == null else JSON.parse_string(str(_js.peopleInfo()))


## A model's bytes, as base64, by the hash its file is named by: fetched, checked against that
## hash and counted by the kit. "" while they are on their way; "!" where the file failed.
func model(sha: String) -> String:
	return "" if _js == null else str(_js.model(sha))


## The view was pressed. True if that was the first press of the thing in the visitor's hand,
## sent the way they pressed: then do nothing else with it.
func item_tap(from: Vector3, dir: Vector3, held_ms: int) -> bool:
	if _js == null:
		return false
	return bool(_js.itemTap(JSON.stringify({"from": [from.x, from.y, from.z], "dir": [dir.x, dir.y, dir.z], "heldMs": held_ms})))


## What a press does, by the kit's one rule (`NSWP.press`): the same order as every world's, so
## this engine keeps none of its own. `way` is "click", "touch", "trigger" or "use"; `hit` is what
## the ray met (`door` as {"door": n, "at": [x, y, z]}, the door's foot; `person`, `panel`,
## `floor` as true); `from` is where their head is. Answers {"does": ...}, with "door" where it is
## about one. Without the kit (outside a browser) nothing is a door's press.
func press(way: String, hit: Dictionary, from: Vector3) -> Dictionary:
	if _js == null:
		return {"does": "floor" if bool(hit.get("floor", false)) else "nothing"}
	var said: Variant = JSON.parse_string(str(_js.press(JSON.stringify({"way": way, "hit": hit, "from": [from.x, from.y, from.z]}))))
	return said if typeof(said) == TYPE_DICTIONARY else {"does": "nothing"}


## The first press of the thing in the visitor's hand, and its second, from a control of the
## world's own. False if nothing in their hand does anything.
func item_use() -> bool:
	return false if _js == null else bool(_js.itemUse())


func item_second() -> bool:
	return false if _js == null else bool(_js.itemSecond())


## Open the doors of the crossing's room: the world is ready to be stepped into.
##
## A visitor arrives standing in the crossing's room, the same one they left the last world
## from, with its doors shut. The page draws it from its first moment, while the engine is
## still arriving. Asking for the menu (`menu()`) opens the doors by itself, so most worlds
## never call this. Call it when you asked for the menu with `{"hold": true}`, because your
## world has more to load before it should be seen.
func ready() -> void:
	if _js != null:
		_js.ready()


## The world is still loading, though the visitor is in it (after `ready()`, or once the menu
## has opened the doors): a line in the visitor's menu says so, in your words (plain text, at
## most 80 characters, "Loading the arena") and with how far along it is, from 0 to 1, or -1
## where you can't say. The menu, the way home and everything else work throughout. So open
## the doors as soon as there is something to see, and say this while the rest arrives.
## `loading(1.0)` ends it. (The engine script's own `loaded()` does too; here `loaded` is
## already the signal that answers `load()`.) Before the doors open it fills the line over them.
func loading(fraction: float, words: String = "") -> void:
	if _js != null:
		_js.loading(fraction, words)


## Where the crossing's room is: "arriving", "opening", "none", "leaving", "shut" or "failed".
## While it isn't "none", the visitor can't see the world: don't start anything they would miss.
func crossing() -> String:
	return "none" if _js == null else str(_js.crossing())


## Who the visitor is here, now: `guest` true, or `name`, `pubkey`, `picture` and `about`.
# What of the view the kit's menu covers just now, in CSS pixels from each edge of the page: keep an
# interface of your own clear of it. The world's own menu, or its client's where a client has it.
func cover() -> Dictionary:
	if _js == null:
		return {"top": 0, "bottom": 0, "left": 0, "right": 0}
	var now: Variant = JSON.parse_string(str(_js.cover()))
	return now if typeof(now) == TYPE_DICTIONARY else {"top": 0, "bottom": 0, "left": 0, "right": 0}


# The boxes the menu draws over the view just now: each a Dictionary of x, y, width and height.
func bounds() -> Array:
	if _js == null:
		return []
	var now: Variant = JSON.parse_string(str(_js.bounds()))
	return now if typeof(now) == TYPE_ARRAY else []


func who() -> Dictionary:
	if _js == null:
		return {"guest": true, "name": "", "pubkey": "", "picture": "", "about": ""}
	var now: Variant = JSON.parse_string(str(_js.who()))
	return now if typeof(now) == TYPE_DICTIONARY else {"guest": true}


# ------------------------------------------------------------------------ a paid world's gate
# The gate is the kit's own script's (NSWP-10, "The front room"): what a visitor holds, what is for
# sale, and the one control that asks to buy, in the kit's menu. A world draws the gate and stops
# the visitor where it stands. Everything before it is free, and where it stands is yours to choose.

## Begin the gate. Call it once in `_ready`, in a world that is paid or keeps lists: its own
## site says what it is entered by (`access` in `/.well-known/nswp.json`), whose lists count
## (`keepers`), or that its rooms show only named people (`named_only`). `paid` false says your
## world's own settings ask for none of that: then nothing is made, read or asked, and the
## answer is "free". Such a world has no need to call this at all.
##
## Returns how the gate stands, and `gate_changed` says whenever that changes: `open` is whether
## a visitor may go past it now, and it is false until the gate knows. `why` is why it is shut,
## in plain words; `offers` what can be bought (`name`, `sats`, `term`, `words`); `until` when
## a pass ends, in seconds, or null.
##
## It opens on a receipt and on nothing else, and your world never takes the money or draws
## the question: the visitor's own sign-in address does, at the press of `gate-buy` in the menu.
func gate(paid: bool = true) -> Dictionary:
	if _js == null:
		# Not on the web there is nobody to ask what a visitor holds. In the editor that is the
		# world's maker, walking their own world: open. In anything exported it is shut.
		var making := OS.has_feature("editor")
		gate_now = {
			"state": "free" if not paid else ("open" if making else "shut"),
			"open": not paid or making,
			"reason": "" if not paid or making else "no-signer",
			"why": "" if not paid or making else "This gate opens only in a browser, where a visitor's sign-in address can be asked what they hold.",
			"offers": [],
			"until": null,
		}
		return gate_now
	var stands: Variant = JSON.parse_string(str(_js.gate(JSON.stringify({"paid": paid}))))
	if typeof(stands) == TYPE_DICTIONARY:
		gate_now = stands
	elif paid:
		# An answer that can't be read is not a yes.
		gate_now = {"state": "shut", "open": false, "reason": "", "why": "", "offers": [], "until": null}
	return gate_now


## Whether a visitor may go past the gate now. False while anything about it is unknown.
func gate_open() -> bool:
	return gate_now.get("open", false) == true


## Press the gate's control, as pressing it in the menu would: for a gate that is pressed in
## the world. It asks their sign-in address to sell them the first thing on offer, or signs
## them in first. Returns false if there is nothing to press just now.
func gate_press() -> bool:
	return run("gate-buy")


## Keep this for the visitor: text, your world's own (JSON is the usual choice), 32 KB at most, in
## a slot ("main" unless you name another: lower-case letters, digits and hyphens). It is kept on
## their device at once, and with their account if they are signed in here, encrypted so only
## they can read it; then it is there on their next device. `saved` says where it was kept.
## Your world can read its own saves and nobody else's.
func save(data: String, slot: String = "main") -> void:
	if _js == null:
		saved.emit(slot, "nowhere", "Saves need a browser.")
		return
	_js.save(data, slot)


## Ask for what was kept in a slot: the newer of their device's and their account's. The answer
## comes as `loaded`. Ask once the menu is up, and again on `who_changed` if a save matters to you:
## someone who signs in may have one from another device.
func load_save(slot: String = "main") -> void:
	if _js == null:
		loaded.emit(slot, false, "", "")
		return
	_js.load(slot)


# ------------------------------------------------------------------------ values said to the room
# A world's own values, the latest of each, said to everyone in its room and to anyone who joins
# later (protocol/06-rooms.md, "A world's own values"): who is in which hall, a door's state. The
# kit's own room carries them, never a relay, and nothing is kept once the room ends.

## Say a value of this world's own to the room. `name` is "<world>:<word>" (a to z, 0 to 9 and -,
## 32 at most); `value` anything JSON holds, 4096 bytes at most as JSON; null holds it no more.
## The latest of each, at most one a second. Kept for the next room and said there by itself.
## False, and nothing said, outside the limits or with no room joined.
func room_say(name: String, value: Variant) -> bool:
	if _js == null:
		return false
	return bool(_js.roomSay(name, JSON.stringify(value)))


## Hear `name` from the room from now on: `room_heard` for each member's value, at once for each
## held now, then each new one, and null when they stop, leave or drop. Stays through leaving and
## joining again. False for a name that isn't one.
func room_hear(name: String) -> bool:
	if _js == null or not bool(_js.roomHear(name)):
		return false
	_hearing[name] = true
	return true


## Hear `name` no more.
func room_unhear(name: String) -> void:
	_hearing.erase(name)
	if _js != null:
		_js.roomUnhear(name)


func _hear() -> void:
	var heard: Variant = JSON.parse_string(str(_js.roomHeard()))
	if typeof(heard) != TYPE_ARRAY:
		return
	for one: Variant in heard:
		if typeof(one) == TYPE_ARRAY and one.size() == 3:
			room_heard.emit(str(one[0]), str(one[1]), one[2])


## Whether this is running in a browser with the kit's script on the page: whether doors lead anywhere.
func is_live() -> bool:
	return _js != null


# ------------------------------------------------------------------------ the menu and the sounds

## Put the kit's menu over the canvas and start its sounds: the same menu, in the same corner,
## with the same sounds at the volumes the visitor set, as in every other world. Call it once.
##
## `accent` is the world's colour. `options` may have `sounds` (the world's own sounds, as in a
## world's settings: see docs/controls-kit.md, "Sound"), `kit` (where the page serves the kit's
## sound files, "sounds/kit/" unless you say) and `help` (a few lines for the Help section).
##
## The menu has the way home, how to move at a desk, fullscreen, the way into a headset when
## there is one (`headset()`), the sound volumes and the visitor's own music. What it can't do
## for you it tells you: `moving_changed`, `menu_toggled`, `vr_pressed`, `door_chosen`.
func menu(title: String, accent: Color = Color("4cc9f0"), options: Dictionary = {}) -> void:
	if _js == null or _menu:
		return
	var o := {"title": title, "accent": "#" + accent.to_html(false), "kit": "sounds/kit/"}
	o.merge(options, true)
	var began: Variant = JSON.parse_string(str(_js.menu(JSON.stringify(o))))
	_menu = true
	for id: String in _doors:
		_js.door(JSON.stringify({"id": id, "label": str(_doors[id].label)}))
	if typeof(began) == TYPE_DICTIONARY:
		has_mouse = bool(began.get("mouse", true))
		hand_pointers = bool(began.get("handPointers", false))
		var starts := "intense" if str(began.get("moving", "")) == "intense" else "casual"
		if starts != moving:
			moving = starts
			moving_changed.emit(moving)


## Play one of the kit's cues by name: "cross", "arrive", "hover", "press", "notice" and the
## rest (`kit.cues`). It is the world's own sound for it if it has one, or the default.
func play(cue: String) -> void:
	if _menu:
		_js.play(cue)


## The visitor jumped: the kit's own sound for it, as in every world (two footsteps back to
## back, a little louder than a step). `NswpVisitor` calls it; a visitor of your own should too.
func jumped() -> void:
	if _js != null:
		_js.jumped()


## Say how far the visitor was moved this frame, in metres, by what moves them (keys, a tap, a
## stick: not how their head swayed). Their steps are heard. `NswpVisitor` does this.
func moved(metres: float) -> void:
	if _menu and metres > 0.0:
		_js.moved(metres)


## They walked into something.
func bump() -> void:
	if _menu:
		_js.bump()


## A few words shown for a moment, where the menu shows them.
func say(words: String) -> void:
	if _menu:
		_js.say(words)
	else:
		print("NSWP: ", words)


## Say what the visitor is pointing at, or "" for nothing, with a few more lines about it. On
## a flat screen it is shown beside the controls, the same size wherever the thing is, so a
## world needn't hang a sign in front of it.
func target(name_of_it: String, detail: PackedStringArray = PackedStringArray()) -> void:
	if _menu:
		_js.target(name_of_it, JSON.stringify(Array(detail)))


## What the visitor's hands mean in a headset this frame, by their own settings (casual or
## intense, the turn, which hand moves them, the fade): the kit decides, the same as in every
## world, and an engine only does what comes back. `pads` is each controller as it was read:
## `{"index": 0, "hand": "left", "stick": [x, y], "trigger": 0.0, "squeeze": 0.0, "primary":
## false, "secondary": false, "press": false}`, the stick with x to the right and y forward.
## `stepped` is how many metres a step that was just made covered, so the next is paced.
## Comes back with `turn` (degrees, positive to the left), `walk` ([right, ahead] in metres, as
## the head faces), `aiming` and `stepFrom` (which hands are choosing where to step, and which
## let go), `menu`, `summon`, `jump`, `narrow` (0 to 1), `fade`, `mayStep`, `stepping`,
## `intense`. Empty where there is no page (the editor).
##
## The menu on the arm: give each pad its `grip` (`{"at": [x, y, z], "palm": [x, y, z]}`, where the
## grip is in the room and the way its palm faces) and `head` (`{"at": [...], "facing": [...]}`),
## and the answer has `arm`: "left" or "right", the hand turned palm up whose forearm the arch and
## the world's tile go on, or "". `armDropped` is true the frame it went. `NswpVisitor` does all of
## it. Given no grips (an older engine script, too), there is no `arm` and `menu` opens the console.
func hands(pads: Array, dt: float, stepped: float = 0.0, head: Dictionary = {}) -> Dictionary:
	if _js == null:
		return {}
	var asked := {"dt": dt, "pads": pads, "stepped": stepped}
	if not head.is_empty():
		asked["head"] = head
	var said: Variant = JSON.parse_string(str(_js.hands(JSON.stringify(asked))))
	return said if typeof(said) == TYPE_DICTIONARY else {}


## Tell the menu about a headset: whether this browser can start a session (the way in is then
## offered) and whether one is running (the page's menu is put away, and the control is the way out).
##
## A visitor who left a headset to come here is offered the way back in by the page, as in every
## world: a press anywhere on it reaches you as `vr_pressed(true)`. Say `failed` when a session you
## asked for didn't start, so the next press is taken.
func headset(supported: bool, presenting: bool, failed: bool = false) -> void:
	if _menu:
		_js.headset(JSON.stringify({"supported": supported, "presenting": presenting, "failed": failed}))


## Everything in the visitor's console, for drawing some or all of it in an interface of
## your own: their home button on your pause menu, their volumes on your settings screen,
## wherever you like. `sections` is the whole menu and `hotbar` the few kept at hand; each
## item has an `id` to press it by (`run`), its `label` as it stands now, and `on`.
## The words change as things do; `console_changed` says when to ask again.
func console_view() -> Dictionary:
	if _menu:
		var read: Variant = JSON.parse_string(str(_js.view()))
		if typeof(read) == TYPE_DICTIONARY:
			return read
	return {"sections": [], "hotbar": [], "open": false}


## Press something in the visitor's console by its id, as pressing it there would: "home",
## "fullscreen", "sound-music", "jump". It is the same button, with the visitor's own
## settings and their own home. Returns false if there is no such thing just now.
func run(id: String) -> bool:
	return _menu and bool(_js.run(id))


## The console in a headset, where the page's own menu can't be seen: what it is now, after
## doing what is asked. `NswpVisitor` shows it on a panel and presses it with the hands, so a
## world has no need to call this.
##
## `ask` may hold `open` (true or false), `press` (the id of a row, from `rows`) and `have`
## (the `stamp` of the picture already held). The answer has `open`, `stamp` (take
## `console_pixels()` again when it changes), `w` and `h` (the picture's size, in its own
## units), where it floats in metres (`wide`, `reach`, `drop`, `least`, `away`), and `rows`:
## each thing that can be pressed, `{id, x, y, w, h, lit}`, where `lit` is how the kit wants
## it lit when pointed at, or null.
func console(ask: Dictionary = {}) -> Dictionary:
	if _js == null:
		return {}
	var said: Variant = JSON.parse_string(str(_js.console(JSON.stringify(ask))))
	return said if typeof(said) == TYPE_DICTIONARY else {}


## The console's picture as it now is: `w` by `h` pixels, four bytes each, from the top row
## down. Empty while it is put away. It is 2.6 MB: taken only when `stamp` has changed.
func console_pixels() -> PackedByteArray:
	if _js == null or not OS.has_feature("web"):
		return PackedByteArray()
	# Through the kit's own interface, never `JavaScriptBridge.eval`: a world's page lets no string be run as
	# code (`script-src` has no 'unsafe-eval'), and an eval refused there left the console blank in a headset.
	# `js_buffer_to_packed_byte_array` is Godot 4.3's and later's. Asked for by name, so an older Godot still loads
	# this add-on: there the console's picture can't be had, and the console isn't shown in a headset.
	var got: Variant = _js.consolePixels()
	if not (got is JavaScriptObject) or not JavaScriptBridge.has_method("js_buffer_to_packed_byte_array"):
		return PackedByteArray()
	return JavaScriptBridge.call("js_buffer_to_packed_byte_array", got)


## The arch and the world's tile on the forearm, where `hands` answers `arm`: what they are now,
## after doing what is asked. `ask` may hold `aimed` ("open", "world" or "", lit while a hand
## points at it), `press` ("open" or "world", at a trigger on it) and `have` (the `stamp` of the
## picture already held). The answer has `stamp` (take `arm_tiles_pixels()` again when it
## changes), `w` and `h` (the picture: the arch on its left half, the world's tile on its right),
## `world` (whether the world has a tile) and `open` (the console, after a press). `NswpVisitor`
## shows and presses them, so a world has no need to call this.
func arm_tiles(ask: Dictionary = {}) -> Dictionary:
	if _js == null:
		return {}
	var said: Variant = JSON.parse_string(str(_js.armTiles(JSON.stringify(ask))))
	return said if typeof(said) == TYPE_DICTIONARY else {}


## The two tiles' picture as it now is: `w` by `h` pixels, four bytes each, from the top row down.
func arm_tiles_pixels() -> PackedByteArray:
	if _js == null or not OS.has_feature("web"):
		return PackedByteArray()
	var got: Variant = _js.armTilesPixels()
	if not (got is JavaScriptObject) or not JavaScriptBridge.has_method("js_buffer_to_packed_byte_array"):
		return PackedByteArray()
	return JavaScriptBridge.call("js_buffer_to_packed_byte_array", got)


## Bring the visitor's console up, or put it away: for a button of your own that opens it.
func open_console(open: bool = true) -> void:
	if _menu:
		_js.open("1" if open else "0")


## How the kit's controls are drawn: "full"; "quiet", the same HUD with the keyboard yours
## (the bar's number keys and the menu's own keys off); or "hidden" (nothing at all), for a
## world with an interface of its own, which leads. Every world has the same HUD: for the
## length of a round, call `set_playing`. Whatever you choose, the visitor can still bring
## the controls up with the summons, which is theirs in every world: the key left of 1, or
## two fingers held still. Watch `menu_toggled`, and leave their input alone while the
## controls are up.
func set_presence(level: String) -> void:
	if _menu:
		_js.presence(level)


## A round is being played (true), or is over (false). While it is, the bar and your world's
## name step aside and one small mark in the corner opens everything else; they are back the
## moment it ends. On a phone the bar stays, and in a headset the wrist. For the length of a
## round only, never a whole visit.
func set_playing(on: bool) -> void:
	if _menu:
		_js.playing("1" if on else "0")


## Take every key for your own game, or give them back. The summons still works.
func claim_keys(claimed: bool) -> void:
	if _menu:
		_js.claim("1" if claimed else "0")


## The world's own tile beside BitPortal's arch, top right, in the world's colour, the same at a
## desk, on a phone and on a headset's forearm (docs/controls-kit.md, "The world's tile"). With
## `tabs`, the kit draws the world's menu in its own sheet: each tab a Dictionary of `id`, `label`,
## `icon` and `rows` (each row `id`, `label` and `icon`), and a press on a row is
## `world_row_pressed(id)`. With no tabs and {"press": true} in `options`, the tile is a press of
## the world's own (`world_menu_pressed`), for a menu it draws itself:
##
##     Nswp.world_menu("The Range", "trophy", [], {"press": true})
##
## With {"press": true, "toggle": true}, the arch is a toggle with the game's own interface (a
## game that draws its own): no tile beside the arch; while BitPortal's menu is open, the arch's own
## spot shows the tile, and its press puts that menu away (`menu_toggled(false)`, as Close), back
## to the game. The same at a desk, on a phone and on the forearm.
##
## The visitor's summons then opens the world's menu first, with the arch one step away. An empty
## `name` takes the tile away. Returns false where it is refused: a name that could pass for
## BitPortal's ("BitPortal", "Menu"), the arch's icon, or BitPortal's own tabs.
func world_menu(name_of_it: String, icon: String = "", tabs: Array = [], options: Dictionary = {}) -> bool:
	if not _menu:
		return false
	if name_of_it == "":
		return bool(_js.worldMenu("null"))
	var said := {"name": name_of_it, "tabs": tabs, "press": bool(options.get("press", false)), "toggle": bool(options.get("toggle", false))}
	if icon != "":
		said["icon"] = icon
	return bool(_js.worldMenu(JSON.stringify(said)))


## List a door in the menu, so it can be gone through from there as well as by walking in.
## `door` is anything with an `enter()` method; `NswpGate` lists itself.
func add_door(door: Node, label: String) -> void:
	var id := str(door.get_instance_id())
	_doors[id] = {"door": door, "label": label}
	if _menu:
		_js.door(JSON.stringify({"id": id, "label": label}))


## Doors waiting for their light in their picture's colour (`door_glow`), by id.
var _glowing: Dictionary = {}


## Have a door's light take its picture's colour (docs/plans/door-glow-from-its-picture.md): the
## far room's in the 360° picture of where it leads, as the kit's own doors do. `url` and
## `sha256` name that picture as this world serves it: its small soft copy (`pano-soft`), or the
## full one. The kit's script fetches it, checks it and hands back only a colour, once; the door's
## `set_glow(colour, fade)` is called with it. A door whose picture can't be had keeps its colour.
## `NswpGate` calls this itself when given `picture_url` and `picture_sha256`.
func door_glow(door: Node, url: String, sha256: String) -> void:
	if _js == null or url == "" or sha256 == "":
		return
	var id := str(door.get_instance_id())
	_glowing[id] = door
	_js.doorGlow(JSON.stringify({"id": id, "picture": {"url": url, "sha256": sha256}}))


## Whether a door to `url` is the door to the visitor's main place (their client's, or this world's
## own), to be drawn as that door and no other: taller, warm neon, hyperspace inside (`kit.mainDoor`).
## `NswpGate` asks this itself. False in the editor, where there is no visitor.
func main_door(url: String) -> bool:
	if _js == null or url == "":
		return false
	return bool(_js.mainDoor(url))


## The door to the visitor's main place (Cyberspace, under BitPortal), stood by the kit where the
## world placed none (docs/backlog/the-cyberspace-door.md): near where `visitor` arrives and in
## sight, on the first spot the kit names (`NSWP.mainDoorPlaces`) whose floor this world's own rays
## find, clear of its doors, facing them. The same rule as the Three.js kit's (`mainDoorSpot`).
## `NswpVisitor` asks for it itself unless its `main_door` is off. Where no spot is clear, it stands
## on the least blocked (fewest points not clear, the earlier of those as few; of the spots near or
## hiding a door only if every spot is), with a warning: a world always has its door. Nothing where
## the visitor's client names no main place or a door here already leads there. Returns the door.
func place_main_door(visitor: Node3D) -> Node3D:
	main_door_tried = []
	if _js == null or not visitor.is_inside_tree():
		main_door_tried.append("no kit script")
		return null
	var doors: Array = []
	for id: String in _doors:
		var d: Variant = _doors[id].door
		if d is NswpPortal and main_door(d.url):
			main_door_tried.append("a door here leads there")
			return null
		if d is Node3D:
			doors.append([d.global_position.x, d.global_position.z])
	var at := visitor.global_position
	var asked := {"at": [at.x, at.z], "yaw": visitor.global_rotation_degrees.y, "doors": doors}
	var about: Variant = visitor.get("centrepiece")
	if about is Node3D:
		asked["centrepiece"] = {"at": [about.global_position.x, about.global_position.z], "half": float(visitor.get("centrepiece_half"))}
	var got: Variant = JSON.parse_string(str(_js.mainDoorPlaces(JSON.stringify(asked))))
	if not got is Dictionary or not got.get("place") is Dictionary:
		main_door_tried.append("no main place")
		return null
	var space := visitor.get_world_3d().direct_space_state
	var mine: Array[RID] = []
	if visitor is CollisionObject3D:
		mine.append(visitor.get_rid())
	var least: Variant = null
	var fewest := 1 << 30
	for spot: Variant in got.get("spots", []):
		var why := _clear_for_door(space, spot, at, mine)
		if why != "":
			main_door_tried.append("%s, %s: %s" % [spot.x, spot.z, why])
			# Straight ahead, across what the world is about, only where it is clear.
			if spot.get("middle", false):
				continue
			var blocked := _blocked_for_door(space, spot, at, mine)
			if blocked < fewest:
				least = spot
				fewest = blocked
			continue
		main_door_tried.append("%s, %s: taken" % [spot.x, spot.z])
		return _stand_main_door(visitor, got.place, spot, at)
	if least == null:
		for spot: Variant in got.get("rest", []):
			var blocked := _blocked_for_door(space, spot, at, mine)
			if blocked < fewest:
				least = spot
				fewest = blocked
	if least == null:
		main_door_tried.append("no spot")
		return null
	var of: int = (least.get("points", []) as Array).size() + 1
	main_door_tried.append("%s, %s: taken, the least blocked (%d of %d)" % [least.x, least.z, fewest, of])
	push_warning("[nswp] The main door: no spot near where visitors arrive is clear, so it stands at (%s, %s), the least blocked (%d of its %d points). Leave it clear floor in sight of the arrival, or turn NswpVisitor's main_door off." % [least.x, least.z, fewest, of])
	return _stand_main_door(visitor, got.place, least, at)


## The main door, made and stood on `spot`, facing where the visitor arrived (`place_main_door`).
func _stand_main_door(visitor: Node3D, place: Dictionary, spot: Dictionary, at: Vector3) -> Node3D:
	var gate := NswpGate.new()
	gate.name = "NswpMainDoor"
	gate.url = str(place.url)
	gate.label = str(place.title)
	gate.main_place = 1
	gate.to_main = true
	# Walked into by the visitor alone (every `NswpVisitor` is in the group "visitor"): left as any body, the floor
	# it stands on walks through it the moment it is made, and the visitor goes to their main place on arriving.
	gate.visitor_group = "visitor"
	visitor.get_parent().add_child(gate)
	gate.global_position = Vector3(float(spot.x), at.y, float(spot.z))
	gate.global_rotation_degrees = Vector3(0.0, float(spot.facing), 0.0)
	return gate


## Why the main place's door is where it is, or isn't anywhere: each spot `place_main_door` tried,
## in order, and what it found. For the trials, and a world's maker wondering where it went.
var main_door_tried: Array = []


## How many of a spot's points aren't floor level with the arrival, and one more if something
## stands between there and the door: for the least blocked where none is clear.
func _blocked_for_door(space: PhysicsDirectSpaceState3D, spot: Dictionary, at: Vector3, mine: Array[RID]) -> int:
	var blocked := 0
	for p: Variant in spot.get("points", []):
		var down := PhysicsRayQueryParameters3D.create(Vector3(float(p[0]), at.y + 1.2, float(p[1])), Vector3(float(p[0]), at.y - 0.6, float(p[1])))
		down.exclude = mine
		var hit := space.intersect_ray(down)
		if hit.is_empty() or absf(hit.position.y - at.y) > 0.35 or hit.normal.y < 0.7:
			blocked += 1
	var across := PhysicsRayQueryParameters3D.create(at + Vector3(0, 1.0, 0), Vector3(float(spot.x), at.y + 1.0, float(spot.z)))
	across.exclude = mine
	if not space.intersect_ray(across).is_empty():
		blocked += 1
	return blocked


## Why a spot won't do, or "" where it will: every point it needs is floor a visitor could stand
## on, level with where they arrived, and nothing stands between there and the door.
func _clear_for_door(space: PhysicsDirectSpaceState3D, spot: Dictionary, at: Vector3, mine: Array[RID]) -> String:
	for p: Variant in spot.get("points", []):
		var x := float(p[0])
		var z := float(p[1])
		var down := PhysicsRayQueryParameters3D.create(Vector3(x, at.y + 1.2, z), Vector3(x, at.y - 0.6, z))
		down.exclude = mine
		var hit := space.intersect_ray(down)
		if hit.is_empty():
			return "no floor at %s, %s" % [x, z]
		if absf(hit.position.y - at.y) > 0.35 or hit.normal.y < 0.7:
			return "floor at %s, %s is %.2f m off or steep" % [x, z, hit.position.y - at.y]
	# Nothing in the way at a person's waist, from where they arrive to the door.
	var across := PhysicsRayQueryParameters3D.create(at + Vector3(0, 1.0, 0), Vector3(float(spot.x), at.y + 1.0, float(spot.z)))
	across.exclude = mine
	var between := space.intersect_ray(across)
	if not between.is_empty():
		return "%s in the way" % str(between.collider.name if between.collider else "something")
	return ""


## Whether the visitor wants things still: their look's Motion is off, or their system asks for
## less motion. What moves by itself holds still while this is true. Ask it a few times a second at most.
func still() -> bool:
	if _js == null:
		return false
	return bool(_js.still())


## How a door's address should be read on its sign: `domain` is the part that says whose site
## it is. A sign shows that, never a name alone. `ok` is false for an address no door can lead to.
func read_address(url: String) -> Dictionary:
	if _js != null:
		var read: Variant = JSON.parse_string(str(_js.check(url)))
		if typeof(read) == TYPE_DICTIONARY:
			return read
	var host := url.trim_prefix("https://").get_slice("/", 0)
	return {"ok": url.begins_with("https://"), "domain": host, "prefix": "", "host": host, "code": ""}


# ------------------------------------------------------------------------ arriving

## The place a visitor who arrived by `entry` should stand: the node in the group `nswp_entry`
## with that name, or the one named `main-entrance`, or null if the scene has neither.
func entry_marker(entry: String = "") -> Node3D:
	var wanted := entry if entry != "" else str(arrival.get("entry", ""))
	var main: Node3D = null
	for node in get_tree().get_nodes_in_group(ENTRY_GROUP):
		if not (node is Node3D):
			continue
		if wanted != "" and node.name == wanted:
			return node
		if node.name == MAIN_ENTRANCE:
			main = node
	return main


# ------------------------------------------------------------------------ the picture a door shows

## Nodes in this group are left out of the world's 360° picture: anything about one visitor.
## `NswpPeople` and `NswpItems` put themselves in it.
const NOT_IN_PREVIEW_GROUP := "nswp_not_in_preview"
## Emitted before the six views are taken, and after: hide and show anything else that is about
## one visitor, or changes from moment to moment.
signal preview_taking(taking: bool)

## The kit brought the console in a headset up, or put it away, without being asked to by
## this engine. `NswpVisitor` shows it: a world has no need to listen for this.
signal console_asked(open: bool)

var _taking_preview: bool = false


## Take the six views the world's 360° picture is made from, and hand them to the page, which
## paints them into one picture (the kit's own painting, the same a Three.js world uses). Taken
## from the main entrance, at eye height, without fog or glow: those differ from view to view
## and would leave seams.
##
## A world needn't call this. Whoever makes it asks the page: `await NSWP.capturePreview(2048)`.
func _take_preview(size: int) -> void:
	if _js == null or _taking_preview:
		return
	var marker := entry_marker(MAIN_ENTRANCE)
	if marker == null:
		_js.previewFaces("{}")
		return
	_taking_preview = true
	preview_taking.emit(true)
	var hidden: Array[Node3D] = []
	for node in get_tree().get_nodes_in_group(NOT_IN_PREVIEW_GROUP):
		if node is Node3D and node.visible:
			node.visible = false
			hidden.append(node)
	var views: Variant = JSON.parse_string(str(_js.previewViews()))
	var faces: Array[String] = []
	var viewport := SubViewport.new()
	viewport.size = Vector2i(clampi(size, 128, 2048), clampi(size, 128, 2048))
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	viewport.msaa_3d = Viewport.MSAA_4X
	var camera := Camera3D.new()
	camera.fov = 90.0
	camera.near = 0.05
	camera.far = 700.0
	# The world's own light and sky, without what changes with the way a camera faces.
	for found in get_tree().root.find_children("*", "WorldEnvironment", true, false):
		var world_environment := found as WorldEnvironment
		if world_environment != null and world_environment.environment != null:
			var plain := world_environment.environment.duplicate() as Environment
			plain.fog_enabled = false
			plain.volumetric_fog_enabled = false
			plain.glow_enabled = false
			plain.ssao_enabled = false
			plain.ssr_enabled = false
			camera.environment = plain
			break
	viewport.add_child(camera)
	add_child(viewport)
	viewport.world_3d = get_viewport().world_3d
	camera.current = true
	var eye := marker.global_position + Vector3(0.0, 1.6, 0.0)
	if typeof(views) == TYPE_ARRAY:
		for view: Variant in views:
			if typeof(view) != TYPE_DICTIONARY:
				continue
			var forward := _three(view.get("forward"))
			var up := _three(view.get("up"))
			camera.look_at_from_position(eye, eye + forward, up)
			# Two frames: one for the camera to be where it was put, one for the picture of it.
			await RenderingServer.frame_post_draw
			await RenderingServer.frame_post_draw
			var image := viewport.get_texture().get_image()
			faces.append(Marshalls.raw_to_base64(image.save_png_to_buffer()))
	viewport.queue_free()
	for node in hidden:
		if is_instance_valid(node):
			node.visible = true
	_taking_preview = false
	preview_taking.emit(false)
	_js.previewFaces(JSON.stringify({"faces": faces}))


func _three(value: Variant) -> Vector3:
	if typeof(value) == TYPE_ARRAY and value.size() == 3:
		return Vector3(float(value[0]), float(value[1]), float(value[2]))
	return Vector3.ZERO


## The places of an entry point (protocol/01-worlds.md, "Places to arrive"): the marker itself,
## then each `Node3D` child of it, in order. Put the children only where a visitor may stand, a
## metre or more apart: at least `kit.entryPlacesLeast` in all, `kit.entryPlacesRooms` for a world
## with rooms.
func entry_places(marker: Node3D) -> Array[Node3D]:
	var places: Array[Node3D] = [marker]
	for child in marker.get_children():
		if child is Node3D:
			places.append(child)
	return places


## Stand `visitor` where they arrived, facing the way that place faces: the first place of the
## entry point they came by that nobody in the room is standing within a metre of (the kit picks,
## `NSWP.entryPlace`). `least` is how many places the entry point must have, counting its own
## spot (fewer are filled with a ring round it): `kit.entryPlacesRooms` for a world with rooms,
## else the kit's least. Returns false if the scene has no entry for them, and leaves them where
## they are. If they join and find themselves inside someone, the kit steps them aside (`nudged`).
func place(visitor: Node3D, least: int = 0) -> bool:
	var marker := entry_marker()
	if marker == null:
		return false
	var places := entry_places(marker)
	var target := marker.global_transform
	if _js != null:
		var list := []
		for p in places:
			list.append({"position": [p.global_position.x, p.global_position.y, p.global_position.z], "yaw": rad_to_deg(p.global_rotation.y)})
		var want := least if least > 0 else int(kit.get("entryPlacesLeast", 4))
		var got: Variant = JSON.parse_string(str(_js.entryPlace(JSON.stringify({"places": list, "least": want}))))
		if typeof(got) == TYPE_DICTIONARY:
			var i := int(got.get("index", -1))
			if i >= 0 and i < places.size():
				target = places[i].global_transform
			elif i >= 0 and typeof(got.get("place")) == TYPE_DICTIONARY:
				# One of the ring the kit filled in round a marker with too few places.
				target.origin = _three(got["place"].get("position"))
	visitor.global_transform = target
	return true


# ------------------------------------------------------------------------ leaving

func guarded_travel(action: Callable, gate: Node3D = null) -> void:
	if travel_guard.is_valid():
		travel_guard.call(action, gate)
	else:
		action.call()


## Send the visitor through a door, to `url`. `naddr` is the world's announcement, if the door
## has it, and `entry_point` where in that world to arrive. Their own Airlock shows them the
## real address and asks before they go: a door here never needs to.
##
## A headset session is ended first, since the page is about to be left. Returns false, and
## emits `refused`, if the door can't be gone through.
func go(url: String, naddr: String = "", entry_point: String = "", title: String = "") -> bool:
	var destination := {"url": url}
	# What the door is called, for the sign in the crossing's room as it shuts round the visitor.
	if title != "":
		destination["title"] = title
	if naddr != "":
		destination["naddr"] = naddr
	if entry_point != "":
		destination["entryPoint"] = entry_point
	if _js == null:
		print("NSWP: a door to ", url, " (doors lead somewhere only in a browser)")
		return false
	var state := _state()
	_leave_headset()
	var reason := str(_js.go(JSON.stringify(destination), JSON.stringify(state)))
	if reason != "":
		refused.emit(reason)
		return false
	return true


## Take the visitor to their client's main place ("Go to Cyberspace"): the first row of the
## Travel tab, ahead of home. Returns false if there is none. The menu offers it for you.
func go_main() -> bool:
	if _js == null:
		return false
	var state := _state()
	_leave_headset()
	return bool(_js.main(JSON.stringify(state)))


## Take the visitor home: their own client's start. Offer it wherever they can reach it; it is
## the one exit that leads somewhere they already trust. Returns false if there is no way there.
## The menu offers it for you.
func home() -> bool:
	if _js == null or not bool(arrival.get("canGoHome", false)):
		return false
	var state := _state()
	_leave_headset()
	return bool(_js.home(JSON.stringify(state)))


## Take the visitor to their doors. For a world that is someone's home (`arrival.home`), which
## offers this where another world would offer the way home.
func doors() -> bool:
	if _js == null or not bool(arrival.get("canGoHome", false)):
		return false
	var state := _state()
	_leave_headset()
	return bool(_js.doors(JSON.stringify(state)))


## The visitor asked to say who they are: to sign in, switch to another profile, or go on as
## a guest. A world never asks that itself and never holds a key, so this leaves for their own
## client, which asks them in its own way and brings them back here: by name if they chose
## that (`arrival.name`, `arrival.pubkey`), as a guest if not. The menu offers it for you, under
## "You"; call this from a button of your own if you draw one. Returns false if they came
## through no client.
func sign_in() -> bool:
	if _js == null or not bool(arrival.get("canGoHome", false)):
		return false
	var state := _state()
	_leave_headset()
	return bool(_js.signIn(JSON.stringify(state)))


## The visitor asked to change how they look. Their look is kept by their own client and is
## the same in every world, so this leaves for it and brings them back here wearing it
## (`arrival.look`). The menu offers it for you, under "You". Never edit a look yourself or
## send one back: draw it your own way if your world has a style of its own, and leave what
## it is to them. Returns false if they came through no client.
func change_look() -> bool:
	if _js == null or not bool(arrival.get("canGoHome", false)):
		return false
	var state := _state()
	_leave_headset()
	return bool(_js.changeLook(JSON.stringify(state)))


## The visitor asked to see their agents. They are their own client's to show, in its room,
## and a world never sees them, so this leaves for it with the door back here. The menu offers
## it for you, under Travel ("BitAgents · opens in your room"), and opens it over this world by
## itself where the browser can, with no word to this one; call this from a button of your
## own if you draw one. They come back through the door, at the place they arrive by. Returns
## false if they came through no client.
func agents() -> bool:
	if _js == null or not bool(arrival.get("canGoHome", false)):
		return false
	var state := _state()
	_leave_headset()
	return bool(_js.agents(JSON.stringify(state)))


## Whether the visitor is in a headset session now.
func in_headset() -> bool:
	var xr := XRServer.find_interface("WebXR")
	return xr != null and xr.is_initialized() and get_viewport().use_xr


func _state() -> Dictionary:
	return {
		"immersive": in_headset(),
		"joined": joined,
		"mic": joined and mic,
		"moving": moving,
		"blocked": Array(blocked_here),
	}


func _leave_headset() -> void:
	var xr := XRServer.find_interface("WebXR")
	if xr != null and xr.is_initialized():
		get_viewport().use_xr = false
		xr.uninitialize()
