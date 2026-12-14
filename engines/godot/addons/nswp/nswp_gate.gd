class_name NswpGate
extends NswpPortal
## The standard doorway: an arched frame standing on the floor, a field of light in it, and a
## sign above saying where it leads. It is the same shape wherever a visitor meets one, in any
## world and any engine, so a way out is always recognisable.
##
## Put one where a door is and set `url` and `label`. It makes its own shape to walk into,
## lists itself in the menu, and lights up when a visitor points at it.
##
## The frame is the reference kit's own model (`gate/frame.obj`, made from its modelling code)
## and the three surfaces are its own shaders, written for Godot (`gate/*.gdshader`). To draw a
## door your own way, use `NswpPortal` and draw what you like: this is only the default.
##
## A door to the visitor's main place (their client's, as the kit's Travel tab offers first) is
## drawn as no other: 1.25 times as tall, a warm neon art-deco frame with wings and spires
## (`gate/main-frame.obj`), and hyperspace inside, drawn as depth that turns as you walk round it
## (`gate/hyperspace.gdshader`). The kit says which door that is (`Nswp.main_door`), so it is the
## same door from home and from any world that links there, as the kit's own doors draw it.

## The door's colour: its light, and the seams in its frame.
@export var accent: Color = Color("4cc9f0"):
	set(value):
		accent = value
		_colour()
## The colour of the words on its sign.
@export var ink: Color = Color("f2f3f6")
## Whether it is drawn as the door to the visitor's main place: as the kit says by its address
## (the default), always, or never.
@export_enum("By its address", "Always", "Never") var main_place: int = 0
## The colour of the ground it stands on, which its metal reflects and fades into with distance.
@export var ground: Color = Color("04070b"):
	set(value):
		ground = value
		_colour()

## What kind of place it leads to, as that place's own announcement says: `game`, `experience`,
## `social`, `app` or `site`. The sign then reads "A game at example.com". Left empty, or
## anything else, and the sign says only the address.
@export var category: String = ""

## The kit's words for each kind of place. They are the core's (`categoryWords`); a test checks.
const CATEGORY_WORDS := {
	"game": "A game",
	"experience": "An experience",
	"social": "A place to meet",
	"app": "An app",
	"site": "A site",
}

## The 360° picture of where it leads, as this world serves it (its small soft copy,
## `pano-soft`, or the full one), and its hash. Given both, the door's light takes the colour of
## the far room in it, as the kit's own doors do; the kit's script fetches and checks it and hands
## back only the colour. Its frame, veil and sign keep `accent`.
@export var picture_url: String = ""
@export var picture_sha256: String = ""

## Set to true while a visitor is pointing at this door; its light answers. `NswpVisitor` does this.
var aimed: bool = false
## The colour its light is in now: `accent`, until its picture's colour comes (`set_glow`).
var glow_colour: Color = Color("4cc9f0")

const FRAME := preload("res://addons/nswp/gate/frame.obj")
const ALLOY := preload("res://addons/nswp/gate/alloy.gdshader")
const VEIL := preload("res://addons/nswp/gate/veil.gdshader")
const GLOW := preload("res://addons/nswp/gate/glow.gdshader")
const MAIN_FRAME := preload("res://addons/nswp/gate/main-frame.obj")
const HYPERSPACE := preload("res://addons/nswp/gate/hyperspace.gdshader")
## The main place's door's sign: warm, as its neon is.
const MAIN_INK := Color("ffd9a6")
## The sign is drawn 1024 pixels wide and hung 2.2 metres wide, as the kit's is.
const SIGN_PIXELS := 1024
const SIGN_METRES := 2.2

var _alloy: ShaderMaterial
var _veil: ShaderMaterial
var _glows: Array[ShaderMaterial] = []
var _aim: float = 0.0
var _sign: Sprite3D
## Its light's own colour, once told one (`set_glow`); until then it follows `accent`.
var _glow_own: bool = false
## Easing its light to a new colour: from, to, how long, and how long is left.
var _glow_from: Color
var _glow_to: Color
var _glow_s: float = 0.0
var _glow_left: float = 0.0
## Whether this is the door to the visitor's main place (`main_place`), decided when it is made.
var main: bool = false
var _pool: ShaderMaterial
## The hyperspace's own clock, held while the visitor wants things still, and when that was last asked.
var _clock: float = 0.0
var _asked: float = 1.0
var _still: bool = false


func _ready() -> void:
	super()
	main = main_place == 1 or (main_place == 0 and Nswp.main_door(url))
	var width := float(Nswp.kit.gateWidth)
	var height := float(Nswp.kit.gateHeight)
	var spring := float(Nswp.kit.gateSpring)
	var sheet_height := height + 1.7
	if main:
		var m: Dictionary = Nswp.kit.mainDoor
		height = float(m.height)
		spring = float(m.spring)

	# The shape a visitor walks into, if the scene gave it none.
	if not _has_shape():
		var shape := CollisionShape3D.new()
		var box := BoxShape3D.new()
		box.size = Vector3(width - 0.1, height, 0.3)
		shape.shape = box
		shape.position.y = height / 2.0
		add_child(shape)

	# The frame, in the kit's metal.
	_alloy = ShaderMaterial.new()
	_alloy.shader = ALLOY
	_alloy.set_shader_parameter("gloss", 0.9 if main else 0.75)
	var frame := MeshInstance3D.new()
	frame.name = "Frame"
	frame.mesh = MAIN_FRAME if main else FRAME
	frame.material_override = _alloy
	add_child(frame)

	# The field of light that fills it.
	_veil = ShaderMaterial.new()
	if main:
		_veil.shader = HYPERSPACE
		_veil.set_shader_parameter("height", height)
		_veil.set_shader_parameter("spring", spring)
		_veil.set_shader_parameter("half_width", width / 2.0)
		_veil.set_shader_parameter("blue", Color(str(Nswp.kit.mainDoor.hyperspace)))
	else:
		_veil.shader = VEIL
		_veil.set_shader_parameter("size", Vector2(width, height))
		_veil.set_shader_parameter("spring", spring)
	var veil := MeshInstance3D.new()
	veil.name = "Veil"
	var opening := QuadMesh.new()
	opening.size = Vector2(width, height)
	veil.mesh = opening
	veil.position.y = height / 2.0
	veil.material_override = _veil
	add_child(veil)

	# The light it gives off: a sheet either side of it, and a pool on the floor.
	var sheet_size := Vector2(width + 2.6, sheet_height)
	for z: float in [0.125, -0.125]:
		var sheet := QuadMesh.new()
		sheet.size = sheet_size
		sheet.center_offset = Vector3(0.0, sheet_size.y / 2.0 - 0.2, z)
		add_child(_glow_mesh(sheet, false, spring, width / 2.0 + 0.09))
	var pool := QuadMesh.new()
	pool.size = Vector2(3.4, 4.8)
	var on_floor := _glow_mesh(pool, true, spring, width / 2.0 + 0.09)
	_pool = on_floor.material_override
	# Its corners are laid on the floor by its shader, so say where it really is.
	on_floor.custom_aabb = AABB(Vector3(-1.7, 0.0, -2.4), Vector3(3.4, 0.05, 4.8))
	add_child(on_floor)

	_colour()
	_hang_sign()
	Nswp.add_door(self, label if label != "" else "A door")
	# The main place's door keeps its own light: hyperspace needs no picture's colour.
	if not main and picture_url != "" and picture_sha256 != "":
		Nswp.door_glow(self, picture_url, picture_sha256)


## Ease its light to `colour` over `fade` seconds (0: at once), as the kit's doors do
## (`DOOR_GLOW_FADE_S`, 0.6 s, where the visitor's Motion is on). Its frame, veil and sign keep
## `accent`. `Nswp.door_glow` calls this with its picture's colour.
func set_glow(colour: Color, fade: float = 0.6) -> void:
	if main:
		return
	_glow_own = true
	_glow_from = glow_colour
	_glow_to = colour
	_glow_s = maxf(0.0, fade)
	_glow_left = _glow_s
	if _glow_s == 0.0:
		_light(colour)


func _process(delta: float) -> void:
	if main:
		_hyperspace(delta)
	if _glow_left > 0.0:
		_glow_left = maxf(0.0, _glow_left - delta)
		var k := 1.0 - _glow_left / _glow_s
		_light(_glow_from.lerp(_glow_to, k * k * (3.0 - 2.0 * k)))
	var want := 1.0 if aimed else 0.0
	if is_equal_approx(_aim, want):
		return
	_aim = lerpf(_aim, want, minf(1.0, delta * 12.0))
	if absf(_aim - want) < 0.002:
		_aim = want
	_alloy.set_shader_parameter("aim", _aim)
	_veil.set_shader_parameter("aim", _aim)
	for glow in _glows:
		glow.set_shader_parameter("aim", _aim)


## What its sign says of where it leads: whose site it is, never a name alone.
func address_line() -> String:
	var kind := str(CATEGORY_WORDS.get(category, ""))
	if url == "":
		if naddr == "":
			return "Nowhere yet"
		return "%s on Nostr" % kind if kind != "" else "A world on Nostr"
	var read := Nswp.read_address(url)
	if not bool(read.ok):
		return "invalid address"
	return "%s at %s" % [kind, str(read.domain)] if kind != "" else str(read.domain)


func _has_shape() -> bool:
	for child in get_children():
		if child is CollisionShape3D or child is CollisionPolygon3D:
			return true
	return false


func _glow_mesh(mesh: Mesh, on_floor: bool, spring: float, radius: float) -> MeshInstance3D:
	var material := ShaderMaterial.new()
	material.shader = GLOW
	material.set_shader_parameter("on_floor", on_floor)
	material.set_shader_parameter("spring", spring)
	material.set_shader_parameter("radius", radius)
	material.set_shader_parameter("strength", float(Nswp.kit.get("doorGlowStrength", 1.8)))
	_glows.append(material)
	var instance := MeshInstance3D.new()
	instance.name = "Pool" if on_floor else "Glow"
	instance.mesh = mesh
	instance.material_override = material
	instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return instance


## The hyperspace's streaks move on unless the visitor wants things still, and draw lighter on a
## phone outside a headset, as the kit's do.
func _hyperspace(delta: float) -> void:
	_asked += delta
	if _asked >= 1.0:
		_asked = 0.0
		_still = Nswp.still()
		var phone := OS.has_feature("web_android") or OS.has_feature("web_ios") or OS.has_feature("mobile")
		_veil.set_shader_parameter("layers", 2.0 if phone and not get_viewport().use_xr else 3.0)
	if not _still:
		_clock = fmod(_clock + delta, 3600.0)
		_veil.set_shader_parameter("clock", _clock)


## The colour of its edges: `accent`, or the main place's door's own warm neon.
func edge() -> Color:
	return Color(str(Nswp.kit.mainDoor.neon)) if main else accent


func _colour() -> void:
	if _alloy == null:
		return
	_alloy.set_shader_parameter("accent", edge())
	_alloy.set_shader_parameter("ground", ground)
	if not main:
		_veil.set_shader_parameter("accent", accent)
	# Its light follows `accent` until it has a colour of its own.
	_light(glow_colour if _glow_own else edge())


func _light(colour: Color) -> void:
	glow_colour = colour
	for glow in _glows:
		glow.set_shader_parameter("accent", colour)
	# The main place's door's pool on the floor is the hyperspace's blue, spilling out of it.
	if main and _pool != null:
		_pool.set_shader_parameter("accent", Color(str(Nswp.kit.mainDoor.hyperspace)))


## The sign: a dark panel with the door's name and, under it, where it leads. Drawn once, as
## a picture, and hung above the door facing whoever looks at it.
func _hang_sign() -> void:
	var lines := 2
	var size := Vector2i(SIGN_PIXELS, 64 + lines * 72)
	var view := SubViewport.new()
	view.name = "SignPicture"
	view.size = size
	view.transparent_bg = true
	view.disable_3d = true
	view.render_target_update_mode = SubViewport.UPDATE_ONCE

	var panel := Panel.new()
	panel.size = Vector2(size)
	var back := StyleBoxFlat.new()
	back.bg_color = Color(10.0 / 255.0, 12.0 / 255.0, 18.0 / 255.0, 0.72)
	back.set_corner_radius_all(32)
	panel.add_theme_stylebox_override("panel", back)
	view.add_child(panel)

	var name_line := Label.new()
	name_line.text = label if label != "" else "Portal"
	name_line.position = Vector2(40.0, 24.0)
	name_line.size = Vector2(size.x - 80.0, 72.0)
	name_line.clip_text = true
	name_line.add_theme_font_size_override("font_size", 56)
	name_line.add_theme_color_override("font_color", MAIN_INK if main else ink)
	# A heavier cut of the font a web export carries, since a browser gives a game no fonts of its own.
	var bold := FontVariation.new()
	bold.base_font = ThemeDB.fallback_font
	bold.variation_embolden = 0.7
	name_line.add_theme_font_override("font", bold)
	panel.add_child(name_line)

	var where_line := Label.new()
	where_line.text = address_line()
	where_line.position = Vector2(40.0, 24.0 + 72.0)
	where_line.size = Vector2(size.x - 80.0, 72.0)
	where_line.clip_text = true
	where_line.add_theme_font_size_override("font_size", 44)
	where_line.add_theme_color_override("font_color", MAIN_INK if main else ink)
	panel.add_child(where_line)
	add_child(view)

	_sign = Sprite3D.new()
	_sign.name = "Sign"
	_sign.texture = view.get_texture()
	_sign.pixel_size = SIGN_METRES / float(SIGN_PIXELS)
	_sign.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_sign.shaded = false
	_sign.no_depth_test = false
	_sign.position.y = float(Nswp.kit.mainDoor.signHeight) if main else float(Nswp.kit.gateSignHeight)
	add_child(_sign)
