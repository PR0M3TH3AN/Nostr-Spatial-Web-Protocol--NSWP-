// The field from packages/sdk/src/main-door.ts. One clock and palette for the pane and the protected eye frame.
float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
vec3 hyperspace(vec3 D, vec2 o, float axial, bool surrounding){
	float into = abs(D.z) + 1e-4;
	vec2 dxy = D.xy;
	vec3 c = blue * 0.05;
	float a = dot(dxy, dxy) + 1e-6;
	for (int i = 0; i < 3; i++) {
		if (float(i) >= layers) break;
		float fi = float(i);
		float R = 1.5 + fi * 0.75;
		float b = dot(o, dxy);
		float cc = dot(o, o) - R * R;
		float t = (-b + sqrt(max(b * b - a * cc, 0.0))) / a;
		vec2 q = o + dxy * t;
		// Signed distance keeps the same particles continuous through the side view.
		float w = surrounding ? axial + t * D.z : t * into;
		float ang = atan(q.y, q.x) / 6.2831853 + 0.5;
		float N = 70.0 + fi * 40.0;
		float cell = floor(ang * N);
		float h = hash(cell + fi * 101.0);
		float across = abs(fract(ang * N) - 0.5);
		float line = 1.0 - smoothstep(0.0, 0.18, across);
		float seg = fract(w * (0.07 + 0.05 * h) + clock * (0.55 + 0.6 * h) + h * 9.0);
		float streak = (1.0 - smoothstep(0.0, 0.42, seg)) * smoothstep(0.0, 0.03, seg) * step(0.35, h);
		float fade = exp(-abs(w) * 0.045);
		if (!surrounding) fade *= smoothstep(0.0, 1.2, w);
		vec3 tint = mix(blue * 1.25, vec3(0.85, 0.94, 1.0), streak * streak * 0.6 + 0.1 * h);
		c += tint * line * streak * fade * (1.1 - fi * 0.22);
		// Diffuse blue light only. No opaque surface at the particle radii.
		c += blue * 0.05 * fade * (1.0 - fi * 0.3);
	}
	// Far away, down the axis: a dark heart with a few still stars.
	float far = 1.0 - smoothstep(0.0, 0.35, length(dxy) / into);
	vec2 sp = D.xy / into * 45.0;
	vec2 sc = floor(sp);
	float star = step(0.9, hash(sc.x + sc.y * 57.0)) * (1.0 - smoothstep(0.0, 0.12, length(fract(sp) - 0.5)));
	c = mix(c, vec3(0.0, 0.005, 0.02) + star * vec3(0.55, 0.7, 1.0) * 0.5, far * 0.85);
	return c;
}
