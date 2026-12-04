class_name NswpPeople
extends Node3D
## Other people, in a world made with Godot (spec §9.4).
##
## A visitor may join the room of the place they are in, and then sees and hears whoever else is
## there. This node is everything Godot has to do for that, and it is little, because everything
## about a room that isn't drawing is the kit's own script on the page, the same code a Three.js
## world runs: joining and leaving, who is here and where, their voices from where they stand,
## chat, the list of people and a card for each, muting and blocking. Their figures, their names
## and what they write are made there too, so people look the same here as in any other world.
##
## What is done here is to draw what the kit hands over:
## - for each person, the Docent, posed by the kit (`NswpDocent`; docs/plans/godot-docent.md), or
##   while its file is on its way, the shapes of a stand-in; with `docent` off, the simple figure:
##   a head, a body and two hands, in the kit's metal;
## - boards: flat pictures that face the viewer (a name, a picture, a few written words).
##
##     var people := NswpPeople.new()
##     people.visitor = $Visitor          # an NswpVisitor, or any node that stands on the floor
##     add_child(people)
##
## Nobody is joined to anything until they ask, in the menu, having been told what it shows of
## them. Voices and chat are the page's own: there is nothing of sound to do here.

## Who is looking: the node that stands where the visitor stands. Its height is the floor under them.
@export var visitor: Node3D
## False for a place that wants none of its visitors' music shared: a concert, a library.
@export var shared_music: bool = true
## This world's `NswpItems`, where it has one: then what other people hold is drawn in their
## hands, in the colours they chose. Left out, nothing anyone else carries is drawn.
@export var items: NswpItems
## Draw people as the Docent, as every Three.js world does: the kit poses it, this draws it. Off,
## the simple figure of three shapes.
@export var docent: bool = true

const ALLOY := preload("res://addons/nswp/gate/alloy.gdshader")

var _started: bool = false
## Everyone being drawn, by their key: the nodes for each.
var _people: Dictionary = {}
## The last `NswpItems.files_at` seen, so a box drawn for a failed model is drawn again once.
var _files_at: int = 0
## Figures that have been read, by the name the kit gave: three meshes and the metal's colours.
var _figures: Dictionary = {}
## Boards' pictures that have been read, by key.
var _pictures: Dictionary = {}
## For tests: what the kit said last.
var last: Dictionary = {}
## The Docent's file, read once, to copy for each person drawn as it.
var _docent := NswpDocent.new()
## For tests of what the Docent costs here (`crowd`): copies of a Docent drawn, the last frame of one
## that came with a pose, and what the crowd's work took each frame, in microseconds.
var _crowd: Array[Dictionary] = []
var _crowd_from: Dictionary = {}
var _crowd_us: Array[int] = []


func _ready() -> void:
	# Nobody who happens to be here is in the world's 360° picture.
	add_to_group(Nswp.NOT_IN_PREVIEW_GROUP)


func _process(delta: float) -> void:
	if not Nswp.is_live():
		return
	if not _started:
		# The menu comes first: the room's controls are part of it.
		var asked := {} if shared_music else {"sharedMusic": false}
		if docent:
			asked["docent"] = true
		var began := Nswp.people(asked)
		_started = bool(began.get("ok", false))
		if not _started:
			return
	var camera := get_viewport().get_camera_3d()
	if camera == null:
		return
	var now := Nswp.frame(Nswp.view_of(camera, visitor, delta))
	last = now
	if docent:
		_docent.poll()
	_draw(now.get("people", []))
	if not _crowd.is_empty():
		_crowd_frame()
	# An animation of what someone else holds began: a blaster's slide, as they fire.
	for clip: Variant in now.get("clips", []):
		if typeof(clip) != TYPE_DICTIONARY or not _people.has(str(clip.get("who", ""))):
			continue
		var player: Variant = _people[str(clip.get("who", ""))].get("held_player")
		if player is AnimationPlayer:
			NswpItems.play_clip(player as AnimationPlayer, str(clip.get("name", "")))


func _draw(people: Variant) -> void:
	# Models that failed may come now (`NswpItems.files_at`): what is drawn as a box is drawn again.
	if items != null and items.files_at != _files_at:
		_files_at = items.files_at
		for person: Dictionary in _people.values():
			if person.get("held_marker", false):
				person.held_id = ""
			if person.get("hat_marker", false):
				person.hat_id = ""
	var seen := {}
	var figures_seen := {}
	var pictures_seen := {}
	if typeof(people) == TYPE_ARRAY:
		for p: Variant in people:
			if typeof(p) != TYPE_DICTIONARY:
				continue
			var key := str(p.get("key", ""))
			if key == "":
				continue
			seen[key] = true
			figures_seen[str(p.get("figure", ""))] = true
			if not _people.has(key):
				_people[key] = _person()
			_place(_people[key], p, pictures_seen)
			for screen_key in NswpDocent.screen_keys(p):
				pictures_seen[screen_key] = true
	for key: String in _people.keys():
		if not seen.has(key):
			(_people[key].root as Node3D).queue_free()
			_people.erase(key)
	# What nobody is drawn with any more is let go of.
	for name_was: String in _figures.keys():
		if not figures_seen.has(name_was):
			_figures.erase(name_was)
	for key: String in _pictures.keys():
		if not pictures_seen.has(key):
			_pictures.erase(key)


## The nodes one person is drawn with: nothing in them yet.
func _person() -> Dictionary:
	var root := Node3D.new()
	root.top_level = true
	add_child(root)
	var metal := ShaderMaterial.new()
	metal.shader = ALLOY
	# These shapes are made here, corner by corner, and not read from a file.
	metal.set_shader_parameter("flow_flipped", false)
	var parts: Array[MeshInstance3D] = []
	for i in 4:
		var part := MeshInstance3D.new()
		part.top_level = true
		part.material_override = metal
		# A person is never something a thing sticks to as a shape of this world: the kit knows where they are.
		part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(part)
		parts.append(part)
	return {"root": root, "metal": metal, "head": parts[0], "body": parts[1], "hands": [parts[2], parts[3]], "figure": "", "boards": {}, "held": null, "held_id": "", "held_tints": "", "held_player": null, "held_marker": false, "docent": {}, "hat": null, "hat_id": "", "hat_tints": "", "hat_marker": false}


func _place(person: Dictionary, p: Dictionary, pictures_seen: Dictionary) -> void:
	var figure_name := str(p.get("figure", ""))
	# The Docent: a copy of the file for them, posed and painted as the kit says. Until the file is
	# read here, nothing of their figure is drawn (their name and what they hold still are).
	var as_docent := figure_name == "docent"
	for part: MeshInstance3D in [person.head, person.body, person.hands[0], person.hands[1]]:
		part.visible = not as_docent and part.visible
	if as_docent:
		person.figure = "docent"
		if p.has("pose"):
			_crowd_from = p
		var d: Dictionary = person.docent
		if d.is_empty() and _docent.ready:
			d = _docent.make()
			person.docent = d
			(person.root as Node3D).add_child(d.root)
		if not d.is_empty():
			(d.root as Node3D).visible = true
			_docent.place(d, p, clampf(float(p.get("opacity", 1.0)), 0.0, 1.0), _picture)
		_hat(person, p.get("hat"))
	else:
		if not (person.docent as Dictionary).is_empty():
			(person.docent.root as Node3D).visible = false
		_drop_hat(person)
		for part: MeshInstance3D in [person.head, person.body]:
			part.visible = true
	if not as_docent and figure_name != str(person.figure):
		var f := _figure(figure_name)
		if not f.is_empty():
			person.figure = figure_name
			(person.head as MeshInstance3D).mesh = f.head
			(person.body as MeshInstance3D).mesh = f.body
			for hand: MeshInstance3D in person.hands:
				hand.mesh = f.hand
			var metal: ShaderMaterial = person.metal
			metal.set_shader_parameter("accent", f.accent)
			metal.set_shader_parameter("gloss", f.gloss)
			metal.set_shader_parameter("sheen", f.sheen)
	(person.metal as ShaderMaterial).set_shader_parameter("opacity", clampf(float(p.get("opacity", 1.0)), 0.0, 1.0))
	_put(person.head, p.get("head"))
	_put(person.body, p.get("body"))
	var hands: Variant = p.get("hands", [])
	for i in 2:
		var hand: MeshInstance3D = person.hands[i]
		var where: Variant = hands[i] if typeof(hands) == TYPE_ARRAY and hands.size() > i else null
		hand.visible = typeof(where) == TYPE_DICTIONARY and not as_docent
		if typeof(where) == TYPE_DICTIONARY:
			_put(hand, where)
	# What they hold: the same model, checked the same way, as in their own hand.
	var held: Variant = p.get("held")
	if items != null and typeof(held) == TYPE_DICTIONARY:
		var held_id := "%s|%s" % [str(held.get("id", "")), str(held.get("model", ""))]
		if held_id != str(person.held_id):
			_drop_held(person)
			var made := items.instance_of(str(held.get("model", "")), held.get("size"))
			# Null while its bytes are on their way: asked for again next frame.
			if made != null:
				made.top_level = true
				(person.root as Node3D).add_child(made)
				person.held = made
				person.held_id = held_id
				person.held_marker = items.is_marker(str(held.get("model", "")))
				person.held_player = items.player_in(made)
		if person.held != null:
			_put(person.held, held)
			var colours := JSON.stringify(held.get("tints", {}))
			if colours != str(person.held_tints):
				items.tint(person.held, held.get("tints"))
				person.held_tints = colours
	else:
		_drop_held(person)
	# Boards: a name, a picture, a few written words, how they are. Each faces whoever is looking.
	var boards: Dictionary = person.boards
	var shown := {}
	var listed: Variant = p.get("boards", [])
	if typeof(listed) == TYPE_ARRAY:
		for b: Variant in listed:
			if typeof(b) != TYPE_DICTIONARY:
				continue
			var key := str(b.get("key", ""))
			var picture := _picture(key)
			if picture == null:
				continue
			pictures_seen[key] = true
			shown[key] = true
			if not boards.has(key):
				var sprite := Sprite3D.new()
				sprite.top_level = true
				sprite.billboard = BaseMaterial3D.BILLBOARD_ENABLED
				sprite.shaded = false
				sprite.double_sided = true
				sprite.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
				sprite.texture = picture
				(person.root as Node3D).add_child(sprite)
				boards[key] = sprite
			var board: Sprite3D = boards[key]
			var wide := float(picture.get_width())
			board.pixel_size = float(b.get("w", 0.5)) / maxf(1.0, wide)
			# Words stand on their own bottom edge, over a head; everything else is placed by its middle.
			board.offset = Vector2(0.0, float(picture.get_height()) * 0.5) if bool(b.get("foot", false)) else Vector2.ZERO
			board.global_position = _vec(b.get("at"))
			var colour := Color.html(str(b.get("tint"))) if b.has("tint") and Color.html_is_valid(str(b.get("tint"))) else Color.WHITE
			colour.a = clampf(float(b.get("opacity", 1.0)), 0.0, 1.0)
			board.modulate = colour
	for key: String in boards.keys():
		if not shown.has(key):
			(boards[key] as Node3D).queue_free()
			boards.erase(key)


## For tests of what the Docent costs in Godot (docs/plans/godot-docent.md, slice 3): `n` more
## Docents, copies of the first one drawn, in a ring from 2 m to 12 m round the visitor, each handed
## its whole pose every frame as the kit hands a near one's, through the same reading of a frame and
## the same drawing. 0 takes them away. What each frame of their work took is in `report()`.
func crowd(n: int) -> void:
	for d in _crowd:
		(d.root as Node3D).queue_free()
	_crowd.clear()
	_crowd_us.clear()
	if n <= 0 or not _docent.ready or _crowd_from.is_empty():
		return
	for i in n:
		var d := _docent.make()
		add_child(d.root)
		_crowd.append(d)


func _crowd_frame() -> void:
	var t0 := Time.get_ticks_usec()
	var at := visitor.global_position if visitor != null else Vector3.ZERO
	var people := []
	var n := _crowd.size()
	for i in n:
		var p: Dictionary = _crowd_from.duplicate(true)
		var far := 2.0 + 10.0 * float(i) / maxf(1.0, float(n - 1))
		var angle := TAU * float(i) / float(n) + 0.3
		var where := at + Vector3(sin(angle), 0.0, cos(angle)) * far
		# Facing the visitor, as people in a room turn to whoever they talk to.
		var turn := Quaternion(Vector3.UP, angle + PI)
		p["root"] = {"p": [where.x, where.y, where.z], "q": [turn.x, turn.y, turn.z, turn.w], "s": 1.0}
		p["level"] = 0 if far < 4.0 else 1
		people.append(p)
	# What reading a frame of this many people costs: it comes as text across the page's bridge.
	var read: Variant = JSON.parse_string(JSON.stringify({"people": people}))
	var listed: Array = read.get("people", []) if typeof(read) == TYPE_DICTIONARY else []
	for i in mini(n, listed.size()):
		_docent.place(_crowd[i], listed[i], 1.0, _picture)
	_crowd_us.append(Time.get_ticks_usec() - t0)
	if _crowd_us.size() > 240:
		_crowd_us.pop_front()


## A Docent's hat: the item's model, checked as a held thing is, where the kit says its head is.
func _hat(person: Dictionary, hat: Variant) -> void:
	if items == null or typeof(hat) != TYPE_DICTIONARY:
		_drop_hat(person)
		return
	var hat_id := "%s|%s" % [str(hat.get("id", "")), str(hat.get("model", ""))]
	if hat_id != str(person.hat_id):
		_drop_hat(person)
		var made := items.instance_of(str(hat.get("model", "")), hat.get("size"))
		# Null while its bytes are on their way: asked for again next frame.
		if made == null:
			return
		made.top_level = true
		(person.root as Node3D).add_child(made)
		person.hat = made
		person.hat_id = hat_id
		person.hat_marker = items.is_marker(str(hat.get("model", "")))
	_put(person.hat, hat)
	var colours := JSON.stringify(hat.get("tints", {}))
	if colours != str(person.hat_tints):
		items.tint(person.hat, hat.get("tints"))
		person.hat_tints = colours


func _drop_hat(person: Dictionary) -> void:
	if person.hat != null:
		(person.hat as Node3D).queue_free()
	person.hat = null
	person.hat_id = ""
	person.hat_tints = ""


func _drop_held(person: Dictionary) -> void:
	if person.held != null:
		(person.held as Node3D).queue_free()
	person.held = null
	person.held_id = ""
	person.held_tints = ""
	person.held_player = null


func _put(node: Node3D, where: Variant) -> void:
	if typeof(where) != TYPE_DICTIONARY:
		return
	var q: Variant = where.get("q")
	var basis := Basis.IDENTITY
	if typeof(q) == TYPE_ARRAY and q.size() == 4:
		basis = Basis(Quaternion(float(q[0]), float(q[1]), float(q[2]), float(q[3])).normalized())
	node.global_transform = Transform3D(basis, _vec(where.get("p")))


## A figure's three meshes and its metal's colours, read once from the kit.
func _figure(figure_name: String) -> Dictionary:
	if figure_name == "":
		return {}
	if _figures.has(figure_name):
		return _figures[figure_name]
	var got := Nswp.figure(figure_name)
	if got.is_empty():
		return {}
	var accent := str(got.get("accent", "#4cc9f0"))
	var read := {
		"head": _mesh(got.get("head")),
		"body": _mesh(got.get("body")),
		"hand": _mesh(got.get("hand")),
		"accent": Color.html(accent) if Color.html_is_valid(accent) else Color(0.298, 0.788, 0.941),
		"gloss": float(got.get("gloss", 0.7)),
		"sheen": float(got.get("sheen", 0.0)),
	}
	_figures[figure_name] = read
	return read


## One shape of a figure, from its corners: where each is, which way it faces, its tone, and how
## much of a light it is. The kit's metal reads the last two from the colour and the texture place.
func _mesh(shape: Variant) -> ArrayMesh:
	var mesh := ArrayMesh.new()
	if typeof(shape) != TYPE_DICTIONARY:
		return mesh
	var count := int(shape.get("count", 0))
	var at := Marshalls.base64_to_raw(str(shape.get("position", ""))).to_float32_array()
	var facing := Marshalls.base64_to_raw(str(shape.get("normal", ""))).to_float32_array()
	var tone := Marshalls.base64_to_raw(str(shape.get("tone", ""))).to_float32_array()
	var glow := Marshalls.base64_to_raw(str(shape.get("glow", ""))).to_float32_array()
	var flow := Marshalls.base64_to_raw(str(shape.get("flow", ""))).to_float32_array()
	if count <= 0 or at.size() < count * 3 or facing.size() < count * 3 or tone.size() < count * 3 or glow.size() < count or flow.size() < count:
		return mesh
	var places := PackedVector3Array()
	var normals := PackedVector3Array()
	var colours := PackedColorArray()
	var uvs := PackedVector2Array()
	places.resize(count)
	normals.resize(count)
	colours.resize(count)
	uvs.resize(count)
	# The kit lists a triangle's corners the other way round from Godot: each is turned over as it is read.
	for t in count / 3:
		for c in 3:
			var from := t * 3 + c
			var to := t * 3 + (2 - c)
			places[to] = Vector3(at[from * 3], at[from * 3 + 1], at[from * 3 + 2])
			normals[to] = Vector3(facing[from * 3], facing[from * 3 + 1], facing[from * 3 + 2])
			colours[to] = Color(tone[from * 3], tone[from * 3 + 1], tone[from * 3 + 2])
			uvs[to] = Vector2(glow[from], flow[from])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = places
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_COLOR] = colours
	arrays[Mesh.ARRAY_TEX_UV] = uvs
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


## A board's picture, read once from the kit. Null while there is none to be had.
func _picture(key: String) -> ImageTexture:
	if key == "":
		return null
	if _pictures.has(key):
		return _pictures[key]
	var text := Nswp.board(key)
	if text == "":
		return null
	var image := Image.new()
	if image.load_png_from_buffer(Marshalls.base64_to_raw(text)) != OK:
		return null
	image.generate_mipmaps()
	var picture := ImageTexture.create_from_image(image)
	_pictures[key] = picture
	return picture


func _vec(v: Variant) -> Vector3:
	if typeof(v) == TYPE_ARRAY and v.size() == 3:
		return Vector3(float(v[0]), float(v[1]), float(v[2]))
	return Vector3.ZERO


## For tests: who is drawn, and with what.
func report() -> Dictionary:
	var drawn := []
	for key: String in _people.keys():
		var person: Dictionary = _people[key]
		var head: MeshInstance3D = person.head
		var body: MeshInstance3D = person.body
		drawn.append({
			"key": key,
			"figure": str(person.figure),
			"head_corners": head.mesh.get_faces().size() if head.mesh != null else 0,
			"body_corners": body.mesh.get_faces().size() if body.mesh != null else 0,
			"head": [snappedf(head.global_position.x, 0.01), snappedf(head.global_position.y, 0.01), snappedf(head.global_position.z, 0.01)],
			"hands": [(person.hands[0] as Node3D).visible, (person.hands[1] as Node3D).visible],
			"boards": (person.boards as Dictionary).size(),
			"held": str(person.held_id),
			"held_drawn": person.held != null,
			"docent": _docent_report(person),
			"hat": str(person.hat_id),
			"hat_drawn": person.hat != null,
		})
	var crowd_cost := {}
	if not _crowd_us.is_empty():
		var sorted := _crowd_us.duplicate()
		sorted.sort()
		var total := 0
		for us in sorted:
			total += us
		crowd_cost = {"frames": sorted.size(), "mean_us": total / sorted.size(), "p95_us": sorted[mini(sorted.size() - 1, int(sorted.size() * 0.95))]}
	return {"started": _started, "room": last.get("room", {}), "people": drawn, "docent_file": "ready" if _docent.ready else "failed" if _docent.failed else "waiting", "crowd": _crowd.size(), "crowd_cost": crowd_cost}


## For tests: a person's Docent as drawn, or null: where its root stands, its level, its paint, a bone's turn.
func _docent_report(person: Dictionary) -> Variant:
	var d: Dictionary = person.docent
	if d.is_empty() or not (d.root as Node3D).visible:
		return null
	var root: Node3D = d.root
	var sk: Skeleton3D = d.skeleton
	var hips := sk.find_bone("hips") if sk != null else -1
	var at := root.global_position
	# How its bones are turned, summed: a pose that changes changes this.
	var turned := 0.0
	if sk != null:
		for b in sk.get_bone_count():
			var r := sk.get_bone_pose_rotation(b)
			turned += absf(r.x) + absf(r.y) + absf(r.z)
	return {
		"at": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)],
		"level": int(d.level),
		"paint": JSON.parse_string(str(d.paint)) if str(d.paint) != "" else null,
		"bones": sk.get_bone_count() if sk != null else 0,
		"hips_y": snappedf(sk.get_bone_pose_position(hips).y, 0.001) if hips >= 0 else null,
		"seat": (d.seat as Node3D).visible,
		"pose_sum": snappedf(turned, 0.0001),
		"frames": int(d.get("frames", 0)),
		"poses": int(d.get("poses", 0)),
		"pose_longest": int(d.get("longest", 0)),
		"eye": bool((d.eye as ShaderMaterial).get_shader_parameter("has_picture")),
		"chest": bool((d.chest as ShaderMaterial).get_shader_parameter("has_picture")),
		"accessory": str(d.accessory),
		"facing": snappedf(root.global_transform.basis.get_euler().y, 0.01),
	}
