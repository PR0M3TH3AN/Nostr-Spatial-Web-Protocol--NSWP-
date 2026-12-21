// Hyperspace: what fills the door to a visitor's main place. Streaks of blue-white light rushing out
// of a dark centre, drawn as depth behind the opening: each pixel follows the eye's own line through
// it into a tunnel, so walking round the door turns the tunnel, and in a headset each eye sees its own.
// The same as hyperspaceMaterial in packages/sdk/src/main-door.ts, written for Godot. Change one,
// change the other.
//
// For a flat mesh the size of the main door's opening, standing on the floor, its middle at half its height.
shader_type spatial;
render_mode unshaded, cull_disabled;

uniform vec3 blue : source_color = vec3(0.353, 0.659, 1.0);
uniform float aim : hint_range(0.0, 1.0) = 0.0;
// The opening's height, where its round head begins, and half its width, in metres.
uniform float height = 2.625;
uniform float spring = 1.875;
uniform float half_width = 0.75;
// How many walls of streaks: 3, or 2 for a lighter drawing.
uniform float layers = 3.0;
// Seconds, moved on by the gate unless the visitor wants things still.
uniform float clock = 0.0;

varying vec3 at;
varying vec3 eye;

#include "hyperspace.gdshaderinc"

void vertex() {
	at = VERTEX;
	eye = (inverse(MODELVIEW_MATRIX) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
}

void fragment() {
	// The opening: straight sides, then the round head.
	vec2 p = vec2(at.x, at.y + height * 0.5);
	float d = p.y < spring ? half_width - abs(p.x) : half_width - length(p - vec2(0.0, spring));
	if (d < 0.0) {
		discard;
	}
	// The eye's line through this point, with the tunnel running away from the eye, whichever side it is on.
	vec3 dir = normalize(at - eye);
	vec3 c = hyperspace(dir, vec2(p.x, p.y - height * 0.5), 0.0, false);
	// Light along the rim of the opening, and the blue glow where it meets the floor.
	c += blue * (exp(-d * 22.0) * 0.45 + exp(-p.y * 7.0) * 0.6);
	c *= 1.0 + aim * 0.45;
	ALBEDO = c;
}
