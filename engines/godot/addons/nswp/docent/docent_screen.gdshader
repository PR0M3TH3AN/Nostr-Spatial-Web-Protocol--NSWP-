// The Docent's eye and chest: a panel of lit dots (the kit's `ledPanel`, packages/sdk/src/docent-screens.ts, written
// for Godot). `grid` dots across and down, the picture filling u 0 to `face_u` and the rest a ring that glows `rim`
// where there is one. The picture is one tile of an atlas of `cols` square columns: a face of the set, or a picture
// whole (`cols` 1, `tile` 0), a dot to a pixel.
shader_type spatial;

uniform sampler2D atlas : source_color, filter_nearest;
uniform bool has_picture = false;
uniform vec2 grid = vec2(24.0, 24.0);
uniform float cols = 1.0;
uniform float tile = 0.0;
uniform float face_u = 1.0;
uniform vec3 rim : source_color = vec3(0.0);
uniform float rim_on = 0.0;
uniform float opacity = 1.0;

void fragment() {
	if (opacity < 0.999 && fract(52.9829189 * fract(dot(FRAGCOORD.xy, vec2(0.06711056, 0.00583715)))) > opacity) {
		discard;
	}
	ROUGHNESS = 0.4;
	vec2 fuv = vec2(UV.x / face_u, UV.y);
	if (fuv.x <= 1.0) {
		vec2 p = fuv * grid;
		vec2 cell = floor(p);
		vec2 t = vec2(mod(tile, cols), floor(tile / cols));
		vec2 at = (t + (cell + 0.5) / grid) / vec2(cols);
		vec4 c = has_picture ? texture(atlas, at) : vec4(0.0);
		float dot_ = 1.0 - smoothstep(0.36, 0.48, length(fract(p) - 0.5));
		vec3 led = c.rgb * c.a * (0.25 + 0.75 * dot_);
		ALBEDO = led * 0.35;
		EMISSION = led * dot_ * 1.6;
	} else {
		ALBEDO = mix(vec3(0.05), rim, rim_on);
		EMISSION = rim * rim_on * 1.2;
	}
}
