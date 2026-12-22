extends Node3D
## A small world made in Godot, to show the NSWP addon at work.
##
## It has everything a world owes a visitor and nothing else, and everything in it that a
## visitor has met before is the kit's own: the doorway (`NswpGate`), the way they move
## (`NswpVisitor`), and the menu and sounds (`Nswp.menu`). Only the place itself is drawn
## here: a floor, a sky and two places to arrive. It is built in code, so that the whole of
## the layout can be read in one file.
##
## What to look at in `_ready`:
## - `Nswp.menu(...)`: the menu every world has, over the canvas, with its sounds.
## - `NswpVisitor.new()`: a visitor, moving the casual way or the intense way as they choose.
## - `Nswp.place(visitor)`: they are stood where they arrived.
## - `_add_door`: an `NswpGate`, which needs only to be told where it leads.

const GALLERY := "https://gallery.bitblocks.network/"
## The Gallery's small soft 360° picture (its `pano-soft`), served here under its hash: its door's
## light takes the colour of the far room in it, as the kit's own doors do. The build copies it from
## sites/previews/ and stops if the Gallery's picture has changed since (scripts/build-godot-example.mjs).
const GALLERY_PICTURE := "bc851d420e8670c9057b243188dd0a35e158d5d29f05df0448209abd5ac4ca69"
const WORKSHOP := "https://workshop.bitblocks.network/"
## What this place is called: on the crossing's room as they arrive, over the menu, and in its announcement.
const TITLE := "The Foundry"
const ACCENT := Color("3df5a0")
const GROUND := Color("141b24")

## Whether this world needs a gate: whether its own `world.json` names what it is entered by
## (`access`), whose lists count (`keepers`), or that its rooms show only named people
## (`named_only`). It names none of them, so there is no gate here: nothing is read and nobody
## is asked. The build stops if this and `world.json` disagree.
const NEEDS_GATE := false
## Where a gate would stand if it were: across the way, between where a visitor arrives and
## the doors. Everything before it is free.
const GATE_Z := 0.0

var _visitor: NswpVisitor
var _veil: StaticBody3D
var _items: NswpItems
var _people: NswpPeople
var _gate: NswpGate
var _transit := preload("res://addons/nswp/nswp_transit.gd").new()
var _said: String = ""
## What each member of the room says of `foundry:note`, by their session key (`Nswp.room_heard`).
var _notes: Dictionary = {}
## What a test last asked this world to say to the room (`window.nswpRoomSay`), and what saying it gave.
var _room_asked: String = ""
var _room_said: Variant = null


func _ready() -> void:
	_build_place()
	# The kit's menu and sounds. The way home, how to move, fullscreen and the volumes are in it.
	Nswp.menu(TITLE, ACCENT, {"help": "A small world made in Godot with the NSWP addon. Drag to look around. Walk with W, A, S, D, or click the floor to step there: twice to run. Shift runs and Space jumps. Walk into the doorway to go to the Gallery: your own Airlock shows where it really leads, and asks, before you go."})

	# Opened with `#pixels` in its address, this world measures what the console's picture costs
	# to bring across on the device it is opened on, and says so (below, "for tests"). Nothing
	# an ordinary visitor meets: the mark is not in any door or link.
	# Read through the page's own objects, never `JavaScriptBridge.eval`, which its rules refuse.
	if OS.has_feature("web") and str(JavaScriptBridge.get_interface("location").hash).contains("pixels"):
		get_tree().create_timer(4.0).timeout.connect(_measure_console)
		Nswp.menu_toggled.connect(func(open: bool) -> void:
			if open and _console_cost != "":
				_say(_console_cost))

	_visitor = NswpVisitor.new()
	_visitor.name = "Visitor"
	_visitor.accent = ACCENT
	_visitor.headset_failed.connect(func(why: String) -> void: _say("A headset session couldn't start: %s" % why))
	add_child(_visitor)
	# Where they asked to arrive, or the main entrance: the first clear place of it. This world has
	# rooms, so each entry point has the rooms' least number of places.
	Nswp.place(_visitor, int(Nswp.kit.get("entryPlacesRooms", 8)))
	# What visitors carry (NSWP-17): the Bag tab in the menu, the thing in their hand, and what it
	# sends out. A world has items unless its announcement says "none"; one that says so
	# leaves this node out. Everything but the drawing is the kit's own script.
	_items = NswpItems.new()
	_items.name = "Items"
	_items.visitor = _visitor
	_items.rule = "allowed"
	add_child(_items)
	# Other people (spec §9.4): the room's part of the menu, and whoever else has joined, drawn as
	# they are in every world. Nobody is joined to anything until they ask.
	_people = NswpPeople.new()
	_people.name = "People"
	_people.visitor = _visitor
	_people.items = _items
	add_child(_people)
	# A value of this world's own, said to its room (protocol/06-rooms.md, "A world's own values"):
	# each member's `foundry:note`, the latest of each, heard from now on, through leaving and
	# joining again. Null when they stop saying it, or leave.
	Nswp.room_heard.connect(func(name: String, who: String, value: Variant) -> void:
		if name != "foundry:note":
			return
		if value == null:
			_notes.erase(who)
		else:
			_notes[who] = value)
	Nswp.room_hear("foundry:note")

	# A paid world's gate (NSWP-10, "The front room"). The kit's script asks what the visitor
	# holds and puts the one control that asks to buy in the menu; this world draws the gate
	# and stops them at it. This world is free and keeps no lists, so `gate(false)` makes nothing
	# and says "free".
	_build_veil()
	Nswp.gate_changed.connect(func(_stands: Dictionary) -> void: _tend_gate())
	Nswp.gate(NEEDS_GATE)
	_tend_gate()

	add_child(_transit)
	_transit.watch(_visitor)
	_gate = _add_door("The Gallery", GALLERY, "experience", Vector3(-2.2, 0.0, -5.0), GALLERY_PICTURE)
	_add_door("The Workshop", WORKSHOP, "experience", Vector3(2.2, 0.0, -5.0))
	Nswp.refused.connect(func(reason: String) -> void: _say("That door can't be gone through: %s." % reason))
	_say(_arrival_words())
	# The sound of arriving is played by the crossing's room as its doors open.
	_report()


func _process(_delta: float) -> void:
	_report()


# ------------------------------------------------------------------------ the place

func _build_place() -> void:
	var sky := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("04070b")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("8fa3b8")
	environment.ambient_light_energy = 0.7
	sky.environment = environment
	add_child(sky)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-55.0, 30.0, 0.0)
	add_child(sun)

	var ground := StaticBody3D.new()
	ground.name = "Ground"
	var slab := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(60.0, 60.0)
	slab.mesh = plane
	# The ground every NSWP world stands on: dark, ruled with lines of the place's own light that fade with
	# distance (docs/grid-look.md). Drawn here by a few lines of shader, since Godot has no part of the kit's for it.
	var paint := ShaderMaterial.new()
	var ruled := Shader.new()
	ruled.code = """shader_type spatial;
render_mode unshaded;
uniform vec3 ground : source_color;
uniform vec3 light : source_color;
varying vec3 at;
void vertex() { at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	vec2 cell = at.xz / 2.0;
	vec2 edge = abs(fract(cell - 0.5) - 0.5) / fwidth(cell);
	float line = 1.0 - min(min(edge.x, edge.y), 1.0);
	float near = clamp(1.0 - length(at.xz - CAMERA_POSITION_WORLD.xz) / 46.0, 0.0, 1.0);
	ALBEDO = mix(ground, light, line * near * 0.85);
}"""
	paint.shader = ruled
	paint.set_shader_parameter("ground", GROUND)
	paint.set_shader_parameter("light", ACCENT)
	slab.material_override = paint
	ground.add_child(slab)
	var ground_shape := CollisionShape3D.new()
	var ground_box := BoxShape3D.new()
	ground_box.size = Vector3(60.0, 0.2, 60.0)
	ground_shape.shape = ground_box
	ground_shape.position.y = -0.1
	ground.add_child(ground_shape)
	add_child(ground)

	# Places a visitor can arrive. Each is named for its entry point and is in the addon's group.
	# Each is a set of places (protocol/01-worlds.md, "Places to arrive"): the marker's own spot and
	# seven more round it, a metre or more apart, so people arriving together land apart.
	_add_entry("main-entrance", Vector3(0.0, 0.0, 4.0))
	_add_entry("balcony", Vector3(6.0, 0.0, 4.0))


## Where the places round an entry point are, from its spot: either side, and a row behind.
const ENTRY_AROUND := [Vector3(-1.2, 0, 0), Vector3(1.2, 0, 0), Vector3(-2.4, 0, 0), Vector3(2.4, 0, 0), Vector3(0, 0, 1.2), Vector3(-1.2, 0, 1.2), Vector3(1.2, 0, 1.2)]


func _add_entry(entry_name: String, at: Vector3) -> void:
	var marker := Node3D.new()
	marker.name = entry_name
	marker.position = at
	marker.add_to_group(Nswp.ENTRY_GROUP)
	add_child(marker)
	for i in ENTRY_AROUND.size():
		var place := Node3D.new()
		place.name = "place-%d" % (i + 2)
		place.position = ENTRY_AROUND[i]
		marker.add_child(place)


## The gate itself, while it is shut: a sheet of light across the way with a bright line where
## it meets the floor, and something solid behind it so nobody walks through.
func _build_veil() -> void:
	_veil = StaticBody3D.new()
	_veil.name = "PaidGate"
	_veil.position = Vector3(0.0, 0.0, GATE_Z)
	var shape := CollisionShape3D.new()
	shape.name = "Shape"
	var box := BoxShape3D.new()
	box.size = Vector3(60.0, 6.0, 0.3)
	shape.shape = box
	shape.position.y = 3.0
	_veil.add_child(shape)
	var sheet := MeshInstance3D.new()
	var quad := QuadMesh.new()
	quad.size = Vector2(60.0, 3.2)
	sheet.mesh = quad
	sheet.position.y = 1.6
	var light := StandardMaterial3D.new()
	light.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	light.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	light.cull_mode = BaseMaterial3D.CULL_DISABLED
	light.albedo_color = Color(ACCENT, 0.16)
	sheet.material_override = light
	_veil.add_child(sheet)
	var line := MeshInstance3D.new()
	var strip := BoxMesh.new()
	strip.size = Vector3(60.0, 0.02, 0.07)
	line.mesh = strip
	line.position.y = 0.012
	var bright := StandardMaterial3D.new()
	bright.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	bright.albedo_color = ACCENT
	line.material_override = bright
	_veil.add_child(line)
	add_child(_veil)


## The gate follows what the kit says of it: there and solid while shut, gone while open.
func _tend_gate() -> void:
	var shut := not Nswp.gate_open()
	_veil.visible = shut
	(_veil.get_node("Shape") as CollisionShape3D).set_deferred("disabled", not shut)
	# Shut with them past it (their time ran out): they are stood where they arrived again.
	# Nothing is loaded again under them.
	if _visitor != null and str(Nswp.gate_now.get("state", "")) == "shut" and _visitor.global_position.z < GATE_Z:
		Nswp.place(_visitor)


## A door: the standard doorway, told where it leads and what colour this place is, and, given the
## hash of the picture of where it leads as served here, a light in that picture's colour.
func _add_door(label: String, url: String, category: String, at: Vector3, picture: String = "") -> NswpGate:
	var gate := NswpGate.new()
	gate.name = label
	gate.url = url
	if picture != "":
		gate.picture_url = "/previews/%s.webp" % picture
		gate.picture_sha256 = picture
	gate.label = label
	gate.category = category
	gate.accent = ACCENT
	gate.ground = GROUND
	gate.visitor_group = "visitor"
	gate.position = at
	gate.leaving.connect(func(_p: NswpPortal) -> void: _say("Leaving for %s." % label))
	add_child(gate)
	return gate


# ------------------------------------------------------------------------ words

func _say(words: String) -> void:
	_said = words
	Nswp.say(words)


func _arrival_words() -> String:
	var a := Nswp.arrival
	if not bool(a.get("arrived", false)):
		return "You came by an ordinary link. This place is made in Godot. Walk into a door to go on." if Nswp.is_live() else "Not in a browser: doors lead somewhere only on the web."
	var who := "a guest" if bool(a.get("guest", true)) else str(a.get("name", ""))
	var where := str(a.get("entry", ""))
	return "You arrived as %s%s." % [who, "" if where == "" else " at %s" % where]


# ------------------------------------------------------------------------ for tests

## Says where things stand on the page itself, so that a test in a browser can read it.
## The door to the main place the kit stood by itself (`NswpVisitor.main_door`), if any: where it
## is, and where its middle is on the screen. For the trials, as `_report`.
func _main_door_report(eyes: Camera3D) -> Variant:
	var door := get_node_or_null("NswpMainDoor") as NswpGate
	if door == null:
		return null
	var mid := door.global_position + Vector3(0.0, 1.3, 0.0)
	var on := eyes.unproject_position(mid)
	# The floor a metre and a half in front of it, where a press walks them up to it.
	var front := door.global_position + door.global_transform.basis.z * 1.5
	var floor_on := eyes.unproject_position(front)
	return {
		"at": [snappedf(door.global_position.x, 0.01), snappedf(door.global_position.z, 0.01)],
		"url": door.url,
		"main": door.main,
		"screen": [roundi(on.x), roundi(on.y)],
		"front": [roundi(floor_on.x), roundi(floor_on.y)],
		"ahead": not eyes.is_position_behind(mid),
	}


## Nothing a world needs: take it out of your own.
func _report() -> void:
	if not OS.has_feature("web"):
		return
	var window := JavaScriptBridge.get_interface("window")
	if window == null:
		return
	var eyes := _visitor.flat_camera
	var door_on_screen := eyes.unproject_position(_gate.global_position + Vector3(0.0, 1.0, 0.0))
	var floor_on_screen := eyes.unproject_position(_visitor.global_position + _visitor.global_transform.basis * Vector3(1.5, 0.0, -4.0))
	window.nswpExample = JSON.stringify({
		"ready": true,
		"live": Nswp.is_live(),
		"at": [snappedf(_visitor.global_position.x, 0.01), snappedf(_visitor.global_position.z, 0.01)],
		"height": snappedf(_visitor.global_position.y, 0.001),
		"yaw": snappedf(_visitor.rotation.y, 0.001),
		"pitch": snappedf(eyes.rotation.x, 0.001),
		"said": _said,
		"entry": str(Nswp.arrival.get("entry", "")),
		"moving": Nswp.moving,
		"marks": _visitor.marks(),
		"form": str(Nswp.arrival.get("form", "")),
		"menu_open": Nswp.menu_open,
		"looking": _visitor.looking(),
		"aimed": _gate.aimed,
		"door_cover": _transit.mode,
		"door_glow": _gate.glow_colour.to_html(false),
		"in_headset": Nswp.in_headset(),
		"kit": Nswp.kit,
		"door_at": [roundi(door_on_screen.x), roundi(door_on_screen.y)],
		"floor_at": [roundi(floor_on_screen.x), roundi(floor_on_screen.y)],
		"frame_corners": (_gate.get_node("Frame") as MeshInstance3D).mesh.get_faces().size(),
		"sign": _gate.address_line(),
		"items": _items.report(),
		"people": _people.report(),
		"info": Nswp.people_info(),
		"gate": Nswp.gate_now,
		"veil": _veil.visible,
		"gate_at": [snappedf(_gate.global_position.x, 0.01), snappedf(_gate.global_position.y, 0.01), snappedf(_gate.global_position.z, 0.01)],
		"hands": _visitor.hands_report(),
		"notes": _notes,
		"room_said": _room_said,
		"main_door": _main_door_report(eyes),
		"main_door_tried": Nswp.main_door_tried,
	})
	# A value a test says to the room for this world: `window.nswpRoomSay`, as JSON [name, value,
	# n] (n only makes a repeat a change). Taken only when it changes; what `room_say` gave is
	# `room_said` above.
	var room_ask := _hook(window.nswpRoomSay)
	if room_ask != _room_asked:
		_room_asked = room_ask
		var asked: Variant = _hook_json(room_ask)
		if typeof(asked) == TYPE_ARRAY and asked.size() >= 2:
			_room_said = Nswp.room_say(str(asked[0]), asked[1])
	# Hands a test makes up, in place of a headset's controllers, so that moving in a headset can be
	# tried on a flat page: `window.nswpPretendHands`, as JSON, each as `Nswp.hands` takes it and
	# saying where it is and the way it points. "[]" ends it. Taken only when it changes.
	var pretend := _hook(window.nswpPretendHands)
	if pretend != _pretended:
		_pretended = pretend
		var hands: Variant = _hook_json(pretend)
		_visitor.pretend_hands(hands if typeof(hands) == TYPE_ARRAY else [])
	# Where a test stands the visitor and which way they face: `window.nswpStandAt`, as JSON
	# {"x", "z", "yaw"} (yaw in radians, 0 facing -Z). Taken only when it changes.
	var stand := _hook(window.nswpStandAt)
	if stand != _stood:
		_stood = stand
		var at: Variant = _hook_json(stand)
		if typeof(at) == TYPE_DICTIONARY:
			_visitor.global_position = Vector3(float(at.get("x", 0.0)), _visitor.global_position.y, float(at.get("z", 0.0)))
			_visitor.rotation.y = float(at.get("yaw", 0.0))
	# How many more Docents a test draws, to measure what they cost: `window.nswpDocentCrowd`, a number.
	var crowd := _hook(window.nswpDocentCrowd)
	if crowd != _crowded:
		_crowded = crowd
		_people.crowd(int(crowd) if crowd.is_valid_int() else 0)
	_measure_pixels(window)


## What a test left on the page, as words, or "" where there is nothing. `str()` of nothing is
## "<null>", which isn't JSON: read as if it were, it was four errors in the log at every opening.
func _hook(value: Variant) -> String:
	return "" if value == null else str(value)


func _hook_json(text: String) -> Variant:
	return null if text.is_empty() else JSON.parse_string(text)


var _crowded := ""
var _stood := ""
var _pretended := ""
var _measured := ""
var _pixels_shown: ImageTexture = null


## What it costs to bring a picture drawn by the page into the engine, for a test to read
## (`trials/godot-pixels.mjs`; docs/plans/godot-headset-controls.md, "The console in a headset").
## The page is asked for a picture of `w` by `h`, `times` over, by `window.nswpTrialPixels(i)`
## (its pixels as they are) or `window.nswpTrialPng(i)` (packed as a PNG, in base64), and each
## step is timed, in microseconds: getting it across, making an image of it, and putting the
## image on a texture. Nothing a world needs: take it out of your own.
func _measure_pixels(window: JavaScriptObject) -> void:
	var ask := _hook(window.nswpMeasurePixels)
	if ask == _measured:
		return
	_measured = ask
	var want: Variant = _hook_json(ask)
	if typeof(want) != TYPE_DICTIONARY:
		return
	var w := int(want.get("w", 1024))
	var h := int(want.get("h", 640))
	var how := str(want.get("how", "raw"))
	var rows: Array = []
	for i in int(want.get("times", 20)):
		var t0 := Time.get_ticks_usec()
		var image: Image = null
		var size := 0
		var t1 := t0
		if how == "png":
			var packed := Marshalls.base64_to_raw(str(JavaScriptBridge.get_interface("window").nswpTrialPng(i)))
			t1 = Time.get_ticks_usec()
			size = packed.size()
			image = Image.new()
			image.load_png_from_buffer(packed)
		else:
			var given: Variant = JavaScriptBridge.get_interface("window").nswpTrialPixels(i)
			var got: Variant = JavaScriptBridge.call("js_buffer_to_packed_byte_array", given) if given is JavaScriptObject and JavaScriptBridge.has_method("js_buffer_to_packed_byte_array") else null
			t1 = Time.get_ticks_usec()
			if typeof(got) != TYPE_PACKED_BYTE_ARRAY or (got as PackedByteArray).size() != w * h * 4:
				window.nswpPixelsCost = JSON.stringify({"failed": "the page gave %s, not %d bytes" % [type_string(typeof(got)), w * h * 4]})
				return
			size = (got as PackedByteArray).size()
			image = Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, got)
		var t2 := Time.get_ticks_usec()
		if _pixels_shown == null or _pixels_shown.get_width() != w or _pixels_shown.get_height() != h:
			_pixels_shown = ImageTexture.create_from_image(image)
		else:
			_pixels_shown.update(image)
		var t3 := Time.get_ticks_usec()
		rows.append([t1 - t0, t2 - t1, t3 - t2, size])
	window.nswpPixelsCost = JSON.stringify({"how": how, "w": w, "h": h, "rows": rows})


var _console_cost := ""


## What the console's own picture costs to bring into the engine on this device: the real
## thing, twenty times over, each time read back by the page, brought across and put on a
## texture, as it is whenever what the console shows changes in a headset. Said in the page's
## menu, and again whenever the menu is opened, so that it can be read out. The first is left
## out: it makes the canvas and the texture, which happens once.
func _measure_console() -> void:
	var now := Nswp.console({"open": true})
	var w := int(now.get("w", 0))
	var h := int(now.get("h", 0))
	var took: Array[float] = []
	var texture: ImageTexture = null
	for i in 21:
		var t0 := Time.get_ticks_usec()
		var pixels := Nswp.console_pixels()
		if w < 1 or pixels.size() != w * h * 4:
			break
		var image := Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, pixels)
		if texture == null:
			texture = ImageTexture.create_from_image(image)
		else:
			texture.update(image)
			took.append((Time.get_ticks_usec() - t0) / 1000.0)
	Nswp.console({"open": false})
	if took.is_empty():
		_console_cost = "The console's picture couldn't be measured here."
	else:
		took.sort()
		_console_cost = "The console's picture: %.1f ms to bring across, %.1f at most, %d times. Open the menu to read this again." % [took[took.size() / 2], took[-1], took.size()]
	_say(_console_cost)
