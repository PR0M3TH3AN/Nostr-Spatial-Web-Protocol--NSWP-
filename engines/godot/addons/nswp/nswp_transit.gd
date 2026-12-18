extends MeshInstance3D
## A single, normally hidden draw for all fixed gates standing beside a visitor.
## The scene opts in with watch(). The browser still owns destination checks and permission prompts.

const TRANSIT := preload("res://addons/nswp/gate/transit.gdshader")
const FRONT := 1.0
const DEFAULT_PROFILE := Vector3(0.75, 2.1, 1.35)
var mode := "world"
var _paint := ShaderMaterial.new()
var _visitor: NswpVisitor
var _gates: Array[NswpGate] = []
var _camera: Camera3D
var _previous := Vector3.ZERO
var _foot := Vector3.ZERO
var _start := Vector3.ZERO
var _rest := 0.0
var _clock := 0.0
var _guard: NswpGate
var _side := FRONT
var _leaving := false
var _submitted := false
var _disarmed: NswpGate
var _opening := 1.0
var _still := false


func watch(visitor: NswpVisitor) -> void:
	_visitor = visitor
	mesh = QuadMesh.new()
	_paint.shader = TRANSIT
	_paint.render_priority = Material.RENDER_PRIORITY_MAX
	_paint.set_shader_parameter("blue", Color(str(Nswp.kit.mainDoor.hyperspace)))
	material_override = _paint
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	ignore_occlusion_culling = true
	extra_cull_margin = 128.0
	visible = false
	# Run after physics, before items or people can submit a new position for this frame.
	process_priority = -1
	Nswp.travel_guard = _leave
	Nswp.crossing_changed.connect(_state)
	Nswp.console_changed.connect(_motion)
	_motion()
	visitor.get_parent().child_entered_tree.connect(_register)
	for child in visitor.get_parent().get_children():
		_register(child)


func _exit_tree() -> void:
	if Nswp.travel_guard == _leave:
		Nswp.travel_guard = Callable()
		Nswp.transit_hidden = false


func _motion() -> void:
	_still = Nswp.still()


func _register(child: Node) -> void:
	if child is NswpGate and child.on_enter and (child.visitor_group == "" or _visitor.is_in_group(child.visitor_group)):
		# Keep the collision shape for pointing. The capsule enters long before the head.
		child.on_enter = false
		_gates.append(child)


func _state(state: String) -> void:
	if _submitted and (state == "none" or state == "failed"):
		_release()


func _release() -> void:
	_visitor.set_physics_process(true)
	_visitor.set_process_unhandled_input(true)
	_leaving = false
	_submitted = false
	_camera = null
	_guard = null
	_hide()


func _leave(action: Callable, door: Node3D) -> void:
	if _leaving:
		return
	_leaving = true
	_disarmed = door as NswpGate
	_visitor.set_physics_process(false)
	_visitor.set_process_unhandled_input(false)
	var camera := get_viewport().get_camera_3d()
	var gate := door as NswpGate
	if gate != null and gate.is_inside_tree() and camera != null and gate.to_local(camera.global_position).length() < 3.0:
		var side := _side if gate == _guard else _sign_z(gate.to_local(camera.global_position).z)
		_show(gate, side, true)
	else:
		_face(camera)
	mode = "leaving"
	# The HTML overlay cannot draw inside an engine-owned XR frame. Submit a protected
	# scene frame before ending that session. The regular engine path carries the state.
	await RenderingServer.frame_post_draw
	await get_tree().process_frame
	_submitted = true
	if not action.is_valid() or not action.call():
		_release()


func _sign_z(z: float) -> float:
	return -1.0 if z < 0.0 else FRONT


func _profile(gate: NswpGate) -> Vector3:
	var kit := Nswp.kit
	var size: Dictionary = kit.mainDoor
	return Vector3(float(kit.gateWidth) * 0.5, float(size.height if gate.main else kit.gateHeight), float(size.spring if gate.main else kit.gateSpring))


func _hide() -> void:
	mode = "world"
	Nswp.transit_hidden = false
	visible = false


func _face(camera: Camera3D) -> void:
	var head := camera.global_transform if camera != null else _visitor.global_transform
	var basis_at := Basis(Vector3.UP, head.basis.get_euler().y)
	global_transform = Transform3D(basis_at, head.origin - Vector3.UP * DEFAULT_PROFILE.y * 0.5)
	_draw(DEFAULT_PROFILE, FRONT, true, 1.0)


func _show(gate: NswpGate, side: float, full: bool, blend: float = 1.0) -> void:
	global_transform = gate.global_transform
	if gate.main and mode != "covered":
		_clock = gate._clock
	_draw(_profile(gate), side, full, blend)


func _draw(profile: Vector3, side: float, full: bool, blend: float) -> void:
	mode = "covered" if full else "pane"
	Nswp.transit_hidden = full
	visible = true
	_paint.set_shader_parameter("profile", profile)
	_paint.set_shader_parameter("side", side)
	_paint.set_shader_parameter("full", full)
	_paint.set_shader_parameter("blend", blend)
	_paint.set_shader_parameter("opening", 0.0)
	_paint.set_shader_parameter("clock", _clock)


## An enclosing sphere for both eyes and near rectangles, independent of which way the head points.
## Use the device's asymmetric projections when present and err toward covering on a missing pose.
func _radius(camera: Camera3D) -> float:
	var near := camera.near
	if not get_viewport().use_xr:
		var extent := camera.get_camera_projection().get_viewport_half_extents()
		return Vector3(extent.x, extent.y, near).length()
	var xr := XRServer.find_interface("WebXR")
	if xr == null or xr.get_view_count() < 2:
		return INF
	var radius := 0.0
	for i in 2:
		var eye := xr.get_transform_for_view(i, _visitor.headset_camera.get_parent().global_transform)
		var p := xr.get_projection_for_view(i, 1.0, near, camera.far)
		if not eye.is_finite() or is_zero_approx(p.x.x) or is_zero_approx(p.y.y):
			return INF
		var x := (1.0 + absf(p.z.x)) / absf(p.x.x)
		var y := (1.0 + absf(p.z.y)) / absf(p.y.y)
		radius = maxf(radius, eye.origin.distance_to(camera.global_position) + near * Vector3(x, y, 1.0).length())
	return radius if is_finite(radius) else INF


func _process(delta: float) -> void:
	if _leaving:
		return
	var camera := get_viewport().get_camera_3d()
	if camera == null or not camera.global_position.is_finite():
		return
	if not _still and not get_viewport().use_xr:
		_clock = fmod(_clock + minf(delta, 0.1), 3600.0)
	var head := camera.global_position
	var feet := _visitor.global_position
	# Neither a recenter nor a teleported rig is evidence of walking through a door.
	var fresh := camera != _camera or head.distance_squared_to(_previous) > 1.0
	if fresh:
		_camera = camera
		_previous = head
		_start = head
		_foot = feet
		_guard = null
		_opening = 0.0
		_face(camera)
	var moved := Vector2(head.x - _previous.x, head.z - _previous.z).length()
	_rest = 0.0 if moved > 0.08 * delta else _rest + delta
	if _rest > 0.25:
		_start = head
	var intent := Vector2(feet.x - _foot.x, feet.z - _foot.z).length_squared() > 0.0000001
	intent = intent or (get_viewport().use_xr and Vector2(head.x - _start.x, head.z - _start.z).length() >= 0.45)
	_sample(camera, head, intent and not fresh and not Nswp.menu_open, moved)
	_previous = head
	_foot = feet
	if not _leaving and _guard == null and _opening < 1.0:
		mode = "reveal"
		Nswp.transit_hidden = false
		_paint.set_shader_parameter("clock", _clock)
		_paint.set_shader_parameter("opening", _opening)
		if not fresh:
			_opening = 1.0 if _still else minf(1.0, _opening + delta / 0.28)


func _sample(camera: Camera3D, head: Vector3, armed: bool, moved: float) -> void:
	var radius := -1.0
	var nearest := 1.4
	var pane: NswpGate
	var closest_side := FRONT
	for gate in _gates:
		if not is_instance_valid(gate) or not gate.is_visible_in_tree():
			continue
		var b := gate.to_local(head)
		var a := gate.to_local(_previous)
		if gate == _disarmed and absf(b.z) > 0.35 and absf(a.z) > 0.35:
			_disarmed = null
		if absf(b.z) > nearest and a.z * b.z > 0.0 and gate != _guard:
			continue
		var profile := _profile(gate)
		var side := _side if _guard == gate else _sign_z(a.z)
		if radius < 0.0:
			radius = _radius(camera)
		if armed and is_finite(radius) and _disarmed == null and a.z * side > 0.0 and b.z * side <= 0.0:
			var p := a.lerp(b, a.z / (a.z - b.z))
			if p.y >= 0.0 and Vector2(p.x, maxf(0.0, p.y - profile.z)).length_squared() <= profile.x * profile.x:
				_guard = gate
				_side = side
				gate.enter()
				return
		var pad := radius + 0.02 + minf(0.2, moved) + (0.06 if _guard == gate else 0.0)
		var reach := pad if is_finite(pad) else 0.3
		if absf(b.x) > profile.x + reach or b.y < -reach or b.y > profile.y + reach:
			continue
		if b.z * side <= pad and gate != _disarmed:
			_guard = gate
			_side = side
			_opening = 1.0
			_show(gate, side, true)
			return
		if absf(b.z) < nearest:
			pane = gate
			nearest = absf(b.z)
			closest_side = side
	if _guard:
		_guard = null
		_opening = 1.0
	if _opening < 1.0:
		return
	var mix_amount := 1.0 - smoothstep(0.1, 1.4, nearest)
	if pane and not pane.main and mix_amount > 0.56:
		_show(pane, closest_side, false, smoothstep(0.56, 0.96, mix_amount))
	else:
		_hide()
