import * as T from "three";

/** Half the width the sun's shadow covers, and how many metres before its edge it begins to thin out. */
export const shadowReach = 47, shadowFade = 9;

/**
 * The sun's shadow ends 47 metres away. Without this it stops there at a line; now it thins out before it. Only a light
 * whose rays run side by side has w = 1 here, so lamps and spotlights keep their shadows whole.
 */
export function fadedShadow(chunk: string) {
  const at = chunk.indexOf("float getPointShadow"), end = "return mix( 1.0, shadow, shadowIntensity );";
  const own = at < 0 ? chunk : chunk.slice(0, at);
  if (!own.includes(end)) throw Error("Three's shadow shader has changed.");
  // The sun's points are nine centimetres wide. One read, smoothed between four of them, left a comb of small teeth wherever the sun
  // grazes a wall: under eaves, beams and window frames. Four reads, each at the place that weighs its own four points, are an even slope
  // over three points each way (a tent). A lamp's shadow keeps three's own five.
  const five = own.indexOf("shadow = (");
  if (five < 0 || !own.slice(five).includes(") * 0.2;")) throw Error("Three's shadow shader has changed.");
  const once = own.slice(0, five) + `if ( abs( shadowCoord.w - 1.0 ) < 1e-4 ) {
					vec2 at = shadowCoord.xy * shadowMapSize + 0.5, from = floor( at ), s = at - from;
					vec2 wide0 = 3.0 - 2.0 * s, wide1 = 1.0 + 2.0 * s;
					vec2 p0 = ( from - 1.5 + ( 2.0 - s ) / wide0 ) / shadowMapSize, p1 = ( from + 0.5 + s / wide1 ) / shadowMapSize;
					shadow = ( wide0.x * wide0.y * texture( shadowMap, vec3( p0, shadowCoord.z ) ) + wide1.x * wide0.y * texture( shadowMap, vec3( p1.x, p0.y, shadowCoord.z ) )
						+ wide0.x * wide1.y * texture( shadowMap, vec3( p0.x, p1.y, shadowCoord.z ) ) + wide1.x * wide1.y * texture( shadowMap, vec3( p1, shadowCoord.z ) ) ) / 16.0;
				} else ` + own.slice(five);
  return once.replaceAll(end, `vec2 inside = min( shadowCoord.xy, 1.0 - shadowCoord.xy );
			float thin = abs( shadowCoord.w - 1.0 ) < 1e-4 ? smoothstep( 0.0, ${(shadowFade / (2 * shadowReach)).toFixed(4)}, min( inside.x, inside.y ) ) : 1.0;
			return mix( 1.0, shadow, shadowIntensity * thin );`) + (at < 0 ? "" : chunk.slice(at));
}
T.ShaderChunk.shadowmap_pars_fragment = fadedShadow(T.ShaderChunk.shadowmap_pars_fragment);

/**
 * What keeps the sun from a place hides much of the sky as well: under trees the shade is dark, not only without sun. How
 * much of the sky's light is left there travels in the sun's `shadow.radius`, which these reads of the map have no use for. It
 * is 1 by itself, and then nothing changes.
 */
export function shadedSky(chunk: string) {
  const from = chunk.indexOf("directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap"), to = chunk.indexOf(";", from) + 1;
  const loop = "#if NUM_LIGHT_PROBE_GRIDS > 0", sky = chunk.indexOf(loop, to);
  if (from < 0 || sky < 0) throw Error("Three's light shader has changed.");
  return "float sunHere = 1.0, skyHere = 1.0;\n" + chunk.slice(0, from) + chunk.slice(from, to).replace("directLight.color *=", "sunHere =") + `
		directLight.color *= sunHere; skyHere *= mix( directionalLightShadow.shadowRadius, 1.0, sunHere );` + chunk.slice(to, sky) + "irradiance *= skyHere;\n\t" + chunk.slice(sky);
}
T.ShaderChunk.lights_fragment_begin = shadedSky(T.ShaderChunk.lights_fragment_begin);

const across = new T.Vector3(), along = new T.Vector3(), up = new T.Vector3(0, 1, 0);
/**
 * Moves a place by less than a shadow point, so that the points of the next shadow lie exactly on those of the last one.
 * Otherwise every edge in view shifts a little with each step. `aim` runs from the place to the sun.
 */
export function onShadowPoints(place: T.Vector3, aim: T.Vector3, points: number) {
  const step = 2 * shadowReach / points;
  across.crossVectors(up, aim); if (across.lengthSq() < 1e-6) across.set(1, 0, 0); across.normalize();
  along.crossVectors(aim, across).normalize();
  for (const axis of [across, along]) { const d = place.dot(axis); place.addScaledVector(axis, Math.round(d / step) * step - d); }
  return place;
}
