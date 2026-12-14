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

float hash(float n) {
	return fract(sin(n * 12.9898) * 43758.5453);
}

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
	float into = abs(dir.z) + 1e-4;
	vec2 o = vec2(p.x, p.y - height * 0.5);
	vec2 dxy = dir.xy;
	vec3 c = blue * 0.05;
	float a = dot(dxy, dxy) + 1e-6;
	for (int i = 0; i < 3; i++) {
		if (float(i) >= layers) {
			break;
		}
		float fi = float(i);
		float r = 1.5 + fi * 0.75;
		float b = dot(o, dxy);
		float cc = dot(o, o) - r * r;
		float t = (-b + sqrt(max(b * b - a * cc, 0.0))) / a;
		vec2 q = o + dxy * t;
		float w = t * into;
		float ang = atan(q.y, q.x) / 6.2831853 + 0.5;
		float n = 70.0 + fi * 40.0;
		float cell = floor(ang * n);
		float h = hash(cell + fi * 101.0);
		float across = abs(fract(ang * n) - 0.5);
		float line = smoothstep(0.18, 0.0, across);
		float seg = fract(w * (0.07 + 0.05 * h) + clock * (0.55 + 0.6 * h) + h * 9.0);
		float streak = smoothstep(0.42, 0.0, seg) * smoothstep(0.0, 0.03, seg) * step(0.35, h);
		float fade = exp(-w * 0.045) * smoothstep(0.0, 1.2, w);
		vec3 tint = mix(blue * 1.25, vec3(0.85, 0.94, 1.0), streak * streak * 0.6 + 0.1 * h);
		c += tint * line * streak * fade * (1.1 - fi * 0.22);
		c += blue * 0.05 * fade * (1.0 - fi * 0.3);
	}
	// Far away, down the axis: a dark heart with a few still stars.
	float far = 1.0 - smoothstep(0.0, 0.35, length(dxy) / into);
	vec2 sp = dir.xy / into * 45.0;
	vec2 sc = floor(sp);
	float star = step(0.9, hash(sc.x + sc.y * 57.0)) * smoothstep(0.12, 0.0, length(fract(sp) - 0.5));
	c = mix(c, vec3(0.0, 0.005, 0.02) + star * vec3(0.55, 0.7, 1.0) * 0.5, far * 0.85);
	// Light along the rim of the opening, and the blue glow where it meets the floor.
	c += blue * (exp(-d * 22.0) * 0.45 + exp(-p.y * 7.0) * 0.6);
	c *= 1.0 + aim * 0.45;
	ALBEDO = c;
}
