class_name NswpDocent
extends RefCounted
## The Docent, the figure other people are drawn as (docs/plans/godot-docent.md), for `NswpPeople`.
##
## The kit poses it, as in every Three.js world: where each person's Docent stands, each of its
## bones' turns, its paint, what its eye and chest show. This only draws what it is handed:
##
## - the file, once (`Nswp.docent()`): the artist's robot, read here with `GLTFDocument`, from the
##   world's own site, as a Three.js world serves it (`docent/kit/`, which the add-on carries in
##   `web/`);
## - for each person, a copy of it, its skeleton set to their pose each frame it changed, its
##   body painted in their look (`docent/docent_paint.gdshader`), and its eye and chest as panels
##   of lit dots (`docent/docent_screen.gdshader`).
##
## Nothing about how a Docent stands, walks, sits or holds things is worked out here.

const PAINT := preload("res://addons/nswp/docent/docent_paint.gdshader")
const SCREEN := preload("res://addons/nswp/docent/docent_screen.gdshader")
## How a shell takes the light, for each of a look's finishes. Godot's Compatibility renderer has
## no clearcoat: "gloss" is a low roughness and a stronger specular in its place.
const FINISHES := {
	"matte": {"roughness": 0.78, "specular": 0.5, "sheen": 0.0},
	"gloss": {"roughness": 0.16, "specular": 0.9, "sheen": 0.0},
	"sheen": {"roughness": 0.5, "specular": 0.5, "sheen": 1.0},
}

## True once the file is read, false while it is on its way; `failed` where it can't be had.
var ready: bool = false
var failed: bool = false
## The file, read, to copy for each person.
var _scene: Node3D
var _bones: PackedStringArray = PackedStringArray()
var _fitted: PackedStringArray = PackedStringArray()
var _pose_floats: int = 232
var _screens: Dictionary = {}
var _seat: Dictionary = {}
var _faces: ImageTexture
## The model's own pictures for the body: metal and roughness, bumps, and how shut in each place is.
var _body_maps: Dictionary = {}


## Ask the kit for the file. Call each frame until `ready` or `failed`: the kit answers
## "waiting" until it has fetched it.
func poll() -> void:
	if ready or failed:
		return
	var got := Nswp.docent()
	if not bool(got.get("ok", false)):
		failed = str(got.get("why", "")) != "" and not bool(got.get("waiting", false))
		return
	var bytes := Marshalls.base64_to_raw(str(got.get("file", "")))
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	if bytes.is_empty() or doc.append_from_buffer(bytes, "", state) != OK:
		failed = true
		return
	var scene := doc.generate_scene(state) as Node3D
	if scene == null:
		failed = true
		return
	_scene = scene
	_bones = PackedStringArray(got.get("bones", []))
	_fitted = PackedStringArray(got.get("fitted", []))
	_pose_floats = int(got.get("poseFloats", 232))
	_screens = got.get("screens", {})
	_seat = got.get("seat", {})
	var faces: Dictionary = got.get("faces", {})
	var atlas := Image.new()
	if atlas.load_png_from_buffer(Marshalls.base64_to_raw(str(faces.get("png", "")))) == OK:
		_faces = ImageTexture.create_from_image(atlas)
	# The body's own pictures, from the material the file gave it, for every copy's paint.
	for mesh: MeshInstance3D in _meshes(_scene):
		for i in mesh.get_surface_override_material_count():
			var m := mesh.mesh.surface_get_material(i) as StandardMaterial3D
			if m != null and m.resource_name == "body" and _body_maps.is_empty():
				_body_maps = {"metal_rough": m.roughness_texture, "normal": m.normal_texture if m.normal_enabled else null, "ao": m.ao_texture if m.ao_enabled else null}
	ready = true


## A copy of the Docent for one person: its nodes, its skeleton, which bone each of the pose's
## places is, and its own materials. Null until `ready`.
func make() -> Dictionary:
	if not ready:
		return {}
	var root := _scene.duplicate() as Node3D
	root.top_level = true
	var skeletons := root.find_children("*", "Skeleton3D", true, false)
	var sk: Skeleton3D = null
	if skeletons.size() > 0:
		sk = skeletons[0] as Skeleton3D
	var order := PackedInt32Array()
	var fitted := PackedInt32Array()
	for name in _bones:
		order.append(sk.find_bone(name) if sk != null else -1)
	for name in _fitted:
		fitted.append(sk.find_bone(name) if sk != null else -1)
	var body := ShaderMaterial.new()
	body.shader = PAINT
	if _body_maps.get("metal_rough") != null:
		body.set_shader_parameter("metal_rough_map", _body_maps.metal_rough)
	if _body_maps.get("normal") != null:
		body.set_shader_parameter("normal_map", _body_maps.normal)
		body.set_shader_parameter("normal_strength", 1.0)
	if _body_maps.get("ao") != null:
		body.set_shader_parameter("ao_map", _body_maps.ao)
	var eye := _screen_material(str(_screens.get("eye", {}).get("material", "eye")))
	var chest := _screen_material(str(_screens.get("chest", {}).get("material", "screen")))
	var screens := {"eye": eye, "screen": chest}
	for mesh: MeshInstance3D in _meshes(root):
		mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for i in mesh.mesh.get_surface_count():
			var m := mesh.mesh.surface_get_material(i)
			var named := m.resource_name if m != null else ""
			if named == "body":
				mesh.set_surface_override_material(i, body)
			elif screens.has(named):
				mesh.set_surface_override_material(i, screens[named])
	# The seat a seated Docent sits on: a plain pedestal in its glow, scaled to fit as each frame says.
	var seat := MeshInstance3D.new()
	var pedestal := CylinderMesh.new()
	pedestal.top_radius = float(_seat.get("top", 0.17))
	pedestal.bottom_radius = float(_seat.get("bottom", 0.2))
	pedestal.height = float(_seat.get("height", 1.0))
	pedestal.radial_segments = 24
	seat.mesh = pedestal
	var seat_paint := StandardMaterial3D.new()
	seat_paint.roughness = 0.6
	seat_paint.emission_enabled = true
	seat_paint.emission_energy_multiplier = 0.25
	seat.material_override = seat_paint
	seat.top_level = true
	seat.visible = false
	root.add_child(seat)
	return {
		"root": root, "skeleton": sk, "order": order, "fitted": fitted, "body": body, "eye": eye, "chest": chest,
		"seat": seat, "seat_paint": seat_paint, "lods": [root.find_child("LOD0", true, false), root.find_child("LOD1", true, false), root.find_child("LOD2", true, false)],
		"paint": "", "accessory": "", "level": -1, "eye_key": "", "chest_key": "",
	}


## Draw one person's Docent as a frame says: where it stands, its pose where one came, its paint,
## what it shows on its head, its screens, its level and its seat. `picture` gives a board's
## picture by its key, as `NswpPeople` reads them.
func place(d: Dictionary, p: Dictionary, opacity: float, picture: Callable) -> void:
	var root: Node3D = d.root
	var at: Variant = p.get("root")
	if typeof(at) == TYPE_DICTIONARY:
		var where := _vec(at.get("p"))
		var turn := _quat(at.get("q"))
		var s := float(at.get("s", 1.0))
		root.global_transform = Transform3D(Basis(turn).scaled(Vector3(s, s, s)), where)
		var seated: Variant = at.get("seat")
		var seat: MeshInstance3D = d.seat
		seat.visible = typeof(seated) == TYPE_DICTIONARY
		if seat.visible:
			var size: Variant = seated.get("size", [1, 1, 1])
			seat.global_transform = Transform3D(Basis(_quat(seated.get("q"))).scaled(_vec(size)), _vec(seated.get("p")))
	# Its pose, only in a frame where it changed: the last one stands until another comes.
	var pose := str(p.get("pose", ""))
	d.frames = int(d.get("frames", 0)) + 1
	if pose != "":
		d.poses = int(d.get("poses", 0)) + 1
		d.longest = maxi(int(d.get("longest", 0)), pose.length())
	if pose != "" and d.skeleton != null:
		_pose(d, Marshalls.base64_to_raw(pose).to_float32_array())
	var paint: Variant = p.get("paint")
	if typeof(paint) == TYPE_DICTIONARY:
		var said := JSON.stringify(paint)
		if said != str(d.paint):
			d.paint = said
			_paint(d, paint)
	# Which level of detail: the nearest finest, the far plainest, as the kit steps them.
	var level := clampi(int(p.get("level", 0)), 0, 2)
	if level != int(d.level):
		d.level = level
		for i in 3:
			var lod: Node3D = d.lods[i]
			if lod != null:
				lod.visible = i == level
	var screens: Variant = p.get("screens")
	if typeof(screens) == TYPE_DICTIONARY:
		_screen(d.eye, screens.get("eye"), picture)
		_screen(d.chest, screens.get("chest"), picture)
	for m: ShaderMaterial in [d.body, d.eye, d.chest]:
		m.set_shader_parameter("opacity", opacity)


## The board keys a Docent's screens show now, so their pictures are kept while in use.
static func screen_keys(p: Dictionary) -> PackedStringArray:
	var keys := PackedStringArray()
	var screens: Variant = p.get("screens")
	if typeof(screens) == TYPE_DICTIONARY:
		for which in ["eye", "chest"]:
			var s: Variant = screens.get(which)
			if typeof(s) == TYPE_DICTIONARY and s.has("key"):
				keys.append(str(s.key))
	return keys


func _pose(d: Dictionary, f: PackedFloat32Array) -> void:
	var sk: Skeleton3D = d.skeleton
	var order: PackedInt32Array = d.order
	for i in order.size():
		var bone := order[i]
		if bone < 0 or i * 4 + 3 >= 228 or i * 4 + 3 >= f.size():
			continue
		sk.set_bone_pose_rotation(bone, Quaternion(f[i * 4], f[i * 4 + 1], f[i * 4 + 2], f[i * 4 + 3]).normalized())
	var hips := sk.find_bone("hips")
	if hips >= 0 and f.size() >= 231:
		sk.set_bone_pose_position(hips, Vector3(f[228], f[229], f[230]))
	var fitted: PackedInt32Array = d.fitted
	for i in fitted.size():
		var at := _pose_floats + i * 3
		if fitted[i] >= 0 and at + 2 < f.size():
			sk.set_bone_pose_position(fitted[i], Vector3(f[at], f[at + 1], f[at + 2]))


func _paint(d: Dictionary, paint: Dictionary) -> void:
	var body: ShaderMaterial = d.body
	body.set_shader_parameter("shell", Color.html(str(paint.get("shell", "#4d5966"))))
	body.set_shader_parameter("trim", Color.html(str(paint.get("trim", "#999999"))))
	var glow := Color.html(str(paint.get("glow", "#4cc9f0")))
	body.set_shader_parameter("glow", glow)
	var finish: Dictionary = FINISHES.get(str(paint.get("finish", "gloss")), FINISHES.gloss)
	body.set_shader_parameter("shell_roughness", finish.roughness)
	body.set_shader_parameter("shell_specular", finish.specular)
	body.set_shader_parameter("sheen", finish.sheen)
	# The eye's ring glows the look's light.
	(d.eye as ShaderMaterial).set_shader_parameter("rim", glow)
	(d.eye as ShaderMaterial).set_shader_parameter("rim_on", 1.0)
	(d.seat_paint as StandardMaterial3D).albedo_color = glow
	(d.seat_paint as StandardMaterial3D).emission = glow
	# What is on its head: its look's own accessory, or none where a hat is worn (`NswpPeople` draws the hat).
	var top := str(paint.get("accessory", "none"))
	if top != str(d.accessory):
		d.accessory = top
		for node in (d.root as Node3D).find_children("accessory-*", "", true, false):
			(node as Node3D).visible = str(node.name) == "accessory-%s" % top


func _screen_material(named: String) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = SCREEN
	var said: Dictionary = _screens.get("eye" if named == "eye" else "chest", {})
	var dots: Variant = said.get("dots", [24, 24])
	m.set_shader_parameter("grid", Vector2(float(dots[0]), float(dots[1])))
	m.set_shader_parameter("face_u", float(said.get("faceU", 1.0)))
	return m


func _screen(m: ShaderMaterial, s: Variant, picture: Callable) -> void:
	if typeof(s) != TYPE_DICTIONARY:
		m.set_shader_parameter("has_picture", false)
		return
	if s.has("key"):
		var tex: Variant = picture.call(str(s.key))
		if tex is Texture2D:
			m.set_shader_parameter("atlas", tex)
			m.set_shader_parameter("cols", 1.0)
			m.set_shader_parameter("tile", 0.0)
			m.set_shader_parameter("has_picture", true)
	elif s.has("tile") and _faces != null:
		m.set_shader_parameter("atlas", _faces)
		m.set_shader_parameter("cols", float(s.get("columns", 16)))
		m.set_shader_parameter("tile", float(s.get("tile", 0)))
		m.set_shader_parameter("has_picture", true)


func _meshes(node: Node) -> Array[MeshInstance3D]:
	var out: Array[MeshInstance3D] = []
	for n in node.find_children("*", "MeshInstance3D", true, false):
		out.append(n as MeshInstance3D)
	return out


func _vec(v: Variant) -> Vector3:
	return Vector3(float(v[0]), float(v[1]), float(v[2])) if typeof(v) == TYPE_ARRAY and v.size() == 3 else Vector3.ZERO


func _quat(v: Variant) -> Quaternion:
	return Quaternion(float(v[0]), float(v[1]), float(v[2]), float(v[3])).normalized() if typeof(v) == TYPE_ARRAY and v.size() == 4 else Quaternion.IDENTITY
