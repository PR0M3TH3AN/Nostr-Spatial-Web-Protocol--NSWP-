# After the web export or a headless --import, from the repository root:
# godot --headless --path engines/godot --script ../../trials/godot-transit.gd
# Use the real Foundry, but drive the visitor and camera separately. No room, network or XR needed.
extends SceneTree

var failed := false
var count := 0


func _initialize() -> void:
	call_deferred("_test")


func _check(ok: bool, what: String) -> void:
	count += 1
	if not ok:
		failed = true
		push_error(what)


func _test() -> void:
	var world = load("res://example/main.tscn").instantiate()
	root.add_child(world)
	await process_frame
	var visitor = world._visitor
	var transit = world._transit
	var gate = world._gate
	var camera = visitor.flat_camera
	_check(transit._gates.size() == 2 and not gate.on_enter, "The two Foundry gates use the eye sweep, never the capsule")
	var first: Vector3 = gate.global_position + Vector3.BACK * 0.4
	visitor.global_position = first
	for i in 6:
		transit._process(0.1)
	_check(transit.mode == "pane", "Approach blends particles inside the ordinary door")
	camera.position.z = -0.41
	transit._process(0.016)
	_check(transit.mode == "covered" and not transit._leaving, "Lean across the pane protects the view without leaving")
	_check(root.get_node("Nswp").transit_hidden, "A hidden head pose is held back from the room")
	_check(visitor.global_position == first, "A physical lean never moves the visitor")
	camera.position.z = 0.0
	transit._process(0.016)
	_check(transit.mode == "pane" and not root.get_node("Nswp").transit_hidden, "Backing away releases both eyes and the room")
	visitor.global_position += Vector3.BACK * 0.7
	transit._process(0.016)
	_check(transit.mode == "world" and not transit.visible, "A distant door keeps its original picture and needs no extra draw")
	visitor.global_position = first + Vector3.RIGHT * 0.72
	camera.position.y = 2.02
	transit._process(0.016)
	visitor.global_position -= Vector3.BACK * 0.8
	transit._process(0.016)
	_check(not transit._leaving, "A crossing outside the round arch never commits")
	camera.position.y = 1.58
	visitor.global_position = first
	transit._process(0.016)
	visitor.global_position -= Vector3.BACK * 0.8
	transit._process(0.016)
	_check(transit.mode == "leaving" and transit.visible, "An intentional crossing between sampled poses covers immediately")
	_check(not visitor.is_physics_processing(), "Artificial locomotion holds for the submitted frame")
	# There is no draw loop on the dummy headless renderer. Simulate the completed draw,
	# then the real offline door refuses to navigate. The browser trial checks actual submission.
	RenderingServer.frame_post_draw.emit()
	await process_frame
	await process_frame
	_check(not transit._leaving and visitor.is_physics_processing(), "A refused departure returns control")
	print("Foundry transit: %d checks, %s" % [count, "FAILED" if failed else "passed"])
	quit(1 if failed else 0)
