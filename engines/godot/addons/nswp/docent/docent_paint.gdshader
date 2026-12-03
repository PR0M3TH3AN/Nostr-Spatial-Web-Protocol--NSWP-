// The Docent's `body`, painted in someone's look: the kit's own paint (packages/sdk/src/docent-paint.ts), written for
// Godot. The model's one body material sorts each part by the quarter of its picture: the shell (u < .5, v < .5) takes
// the look's colour, the trim (u > .5, v < .5) its accent, and everything that glows (v > .5) its light.
//
// Godot's Compatibility renderer has no clearcoat, so a "gloss" shell is a low roughness and a stronger specular, and
// a "sheen" shell a soft pale edge (docs/plans/godot-docent.md, question 2, answered: keep this renderer).
shader_type spatial;

uniform vec3 shell : source_color = vec3(0.3, 0.35, 0.4);
uniform vec3 trim : source_color = vec3(0.6, 0.6, 0.6);
uniform vec3 glow : source_color = vec3(0.3, 0.9, 1.0);
// How the shell takes the light, for its finish (matte, gloss, sheen).
uniform float shell_roughness = 0.28;
uniform float shell_specular = 0.5;
uniform float sheen = 0.0;
// The model's own pictures: where its trim is metal and how rough (glTF's metallic-roughness: green, blue), its bumps,
// and how shut in each place is.
uniform sampler2D metal_rough_map : hint_default_white;
uniform sampler2D normal_map : hint_normal;
uniform float normal_strength = 0.0;
uniform sampler2D ao_map : hint_default_white;
// Less than 1 as they come very close: drawn as a fine screen of dots, never a see-through pass that sorts wrongly.
uniform float opacity = 1.0;

void fragment() {
	if (opacity < 0.999 && fract(52.9829189 * fract(dot(FRAGCOORD.xy, vec2(0.06711056, 0.00583715)))) > opacity) {
		discard;
	}
	vec4 mr = texture(metal_rough_map, UV);
	int region = int(step(0.5, UV.x)) + 2 * int(step(0.5, UV.y));
	if (region == 0) {
		ALBEDO = shell;
		METALLIC = 0.0;
		ROUGHNESS = shell_roughness;
		SPECULAR = shell_specular;
		// A soft fabric-like sheen in a pale of the shell's own colour, strongest at its edges.
		float edge = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0);
		EMISSION = mix(shell, vec3(1.0), 0.5) * edge * 0.25 * sheen;
	} else if (region == 1) {
		ALBEDO = trim;
		METALLIC = mr.b;
		ROUGHNESS = mr.g;
	} else {
		// The colour of what glows comes mostly from its light.
		ALBEDO = glow * 0.3;
		METALLIC = 0.0;
		ROUGHNESS = 0.25;
		EMISSION = glow * 0.7;
	}
	if (normal_strength > 0.0) {
		NORMAL_MAP = texture(normal_map, UV).rgb;
		NORMAL_MAP_DEPTH = normal_strength;
	}
	AO = texture(ao_map, UV).r;
}
