// One unlit draw. An approaching pane and the stereo cover sample the same tube in gate-local metres.
shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;

uniform vec3 blue : source_color = vec3(0.353, 0.659, 1.0);
uniform float clock = 0.0;
uniform float layers = 2.0;
uniform bool full = false;
uniform float side = 1.0;
uniform float blend = 1.0;
uniform float opening = 0.0;
uniform vec3 profile = vec3(0.75, 2.1, 1.35);
varying vec3 eye;
varying vec3 ray;
varying vec2 pane;
#include "hyperspace.gdshaderinc"

void vertex() {
	mat4 view_to_gate = inverse(MODELVIEW_MATRIX);
	eye = view_to_gate[3].xyz;
	vec2 clip = VERTEX.xy * 2.0;
	pane = vec2(clip.x * profile.x, (VERTEX.y + 0.5) * profile.y);
	if (full) {
		// Godot 4.7 reverse Z. Reconstruct a world-locked ray from this eye's own asymmetric frustum.
		POSITION = vec4(clip, 1.0, 1.0);
		vec4 near_point = INV_PROJECTION_MATRIX * POSITION;
		ray = mat3(view_to_gate) * near_point.xyz;
	} else {
		vec3 point = vec3(pane, side * 0.009);
		POSITION = PROJECTION_MATRIX * MODELVIEW_MATRIX * vec4(point, 1.0);
		ray = point - eye;
	}
}

void fragment() {
	vec3 dir = normalize(ray) * vec3(side, 1.0, -side);
	float opacity = blend;
	if (!full) {
		vec2 tip = vec2(pane.x, max(0.0, pane.y - profile.z));
		if (dot(tip, tip) > profile.x * profile.x) discard;
	} else if (opening > 0.0) {
		float edge = 1.0 - dir.z - 2.16 * opening * opening;
		opacity = smoothstep(-min(0.16, 0.3 * opening), 0.0, edge);
		if (opacity <= 0.0) discard;
	}
	ALBEDO = hyperspace(dir, vec2(eye.x * side, eye.y - profile.y * 0.5), -eye.z * side, true);
	ALPHA = opacity;
}
