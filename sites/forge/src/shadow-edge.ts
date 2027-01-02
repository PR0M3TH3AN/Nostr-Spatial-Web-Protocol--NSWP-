import * as T from "three";
import { quality } from "./quality-trials.js";
import { onComputer } from "./computer.js";
import { questBudget } from "./quest-budget.js";

/** Half the width the sun's shadow covers, and how many metres before its edge it begins to thin out. */
export const shadowReach = 47, shadowFade = 9;
/** From where to where the sun's camera sees, in metres. */
export const sunDepth = [0.2, 195] as const;

// xy: center in far UV, z: near width in pixels, w: lamp width in pixels.
// Three clones vectors for each material but shares typed array values. Set
// this one vec4 before the scene, also for materials created between frames.
export const sunRegion = new Float32Array(4);
for (const lib of Object.values(T.ShaderLib)) {
  if (lib.uniforms.directionalLightShadows) lib.uniforms.sunRegion = { value: sunRegion };
}
const region = `
uniform vec4 sunRegion;
float sunBlend(vec2 uv) {
  vec2 d = abs(uv - sunRegion.xy) * ${(2*shadowReach).toFixed(1)};
  return smoothstep(0., 2., sunRegion.z * .01 - max(d.x,d.y));
}
`;
T.ShaderChunk.shadowmap_pars_vertex = region + T.ShaderChunk.shadowmap_pars_vertex;
const sunWithin = region + `
float sunFar( vec2 uv ) { vec2 inside = min( uv, 1.0 - uv ); return smoothstep( 0.0, ${(shadowFade / (2 * shadowReach)).toFixed(4)}, min( inside.x, inside.y ) ); }
float sunWithin( vec4 at ) { return mix(sunFar(at.xy),1.,sunBlend(at.xy)); }
#if defined( SHADOWMAP_TYPE_PCF )
vec2 sunPixel(vec2 p, float size, float start, vec2 whole) {
  return (vec2(start,0.) + clamp(p,vec2(.5),vec2(size-.5))) / whole;
}
float sunTent(sampler2DShadow map, vec2 whole, float size, float start, vec2 uv, float depth) {
  vec2 at = uv * size + .5, from = floor(at), s = at - from;
  vec2 a = 3. - 2. * s, b = 1. + 2. * s;
  vec2 p0 = sunPixel(from - 1.5 + (2. - s) / a, size, start, whole);
  vec2 p1 = sunPixel(from + .5 + s / b, size, start, whole);
  return (a.x*a.y*texture(map,vec3(p0,depth)) + b.x*a.y*texture(map,vec3(p1.x,p0.y,depth))
       + a.x*b.y*texture(map,vec3(p0.x,p1.y,depth)) + b.x*b.y*texture(map,vec3(p1,depth))) / 16.;
}
float sunSmooth(sampler2DShadow map, float size, float strength, float bias, vec3 at) {
  if (strength <= 0. || at.z > 1.) return 1.;
  vec2 whole = vec2(textureSize(map,0));
  float blend = whole.x > size ? sunBlend(at.xy) : 0.;
  float lit = 1.;
  if (blend < 1. && sunFar(at.xy) > 0.)
    lit = mix(1.,sunTent(map,whole,size,0.,at.xy,at.z+bias),sunFar(at.xy));
  if (blend > 0.) {
    float scale = ${2*shadowReach}. / (.02*sunRegion.z);
    vec2 uv = .5 + (at.xy-sunRegion.xy)*scale;
    lit = mix(lit,sunTent(map,whole,sunRegion.z,size,uv,at.z+bias*size*.02/${2*shadowReach}.),blend);
  }
  return mix(1.,lit,strength);
}
#endif
`;

/**
 * The sun on something solid. A flat face lies at another depth at each of the map's points, so nine of them are asked one by one, each for the depth the
 * face has there (`slope`: how the depth changes along the map). Then the face never shades itself, whatever its angle, and a beam that stands
 * out by three centimetres still throws its shadow. Together they weigh as a smooth hill three points wide, so an edge has no steps.
 * Where the sun only grazes a face, a point of the map is drawn out long on it. There a computer reads five by five, a hill five points wide.
 */
const sunSolid = `#if defined( FG_SOLID ) && defined( SHADOWMAP_TYPE_PCF )
const float sunWide = ${onComputer() ? "1.0" : "0.0"};
// By the face's own place before the eye, not by its places on the map: where the sun grazes a face those lie so close together that the
// map's numbers can't tell them apart, and the slope jumped from pixel to pixel. The map's two sides are the shadow camera's (lookAt, up is up).
vec2 sunSlope( vec3 toSun ) {
	vec3 face = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ), across = cross( viewMatrix[ 1 ].xyz, toSun );
	across = dot( across, across ) < 1e-8 ? viewMatrix[ 0 ].xyz : normalize( across );
	float turned = dot( face, toSun );
	if ( abs( turned ) < 1e-20 ) return vec2( 0.0 );
	vec2 slope = vec2( dot( face, across ), dot( face, cross( toSun, across ) ) ) * ${(2 * shadowReach / (sunDepth[1] - sunDepth[0])).toFixed(6)} / turned;
	return slope * min( 1.0, 5.0 / max( length( slope ), 1e-6 ) );
}
float sunFilter( sampler2DShadow map, vec2 whole, float size, float start, float bias, vec3 at, vec2 slope${quality.sun ? ", bool compactSun" : ""} ) {
	if ( at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0 ) return 1.0;
	vec2 on = at.xy * size - 0.5, middle = floor( on + 0.5 ), off = on - middle;${questBudget ? `
	#ifdef FG_ROOM_RESIDUAL
	// At most 0.8% direct sun survives here. Take the centre of this same
	// kernel, at the receiver's depth there. Keep both cascades and fades.
	if ( fgRoomResidual ) {
		vec2 point = ( middle + 0.5 ) / size;
		return textureLod( map, vec3( sunPixel(point*size,size,start,whole), at.z + 0.3 * bias + dot( slope, point - at.xy ) ), 0.0 );
	}
	#endif` : ""}
	vec2 less = 0.5 - off, more = 0.5 + off, weigh[ 5 ];
	weigh[ 1 ] = 0.5 * less * less; weigh[ 2 ] = 0.75 - off * off; weigh[ 3 ] = 0.5 * more * more; weigh[ 0 ] = weigh[ 4 ] = vec2( 0.0 );${quality.sun ? `
	// Split the centre weight between its neighbours. Each pair has
	// positive mass, even at a texel boundary. Sample the plane at its
	// weighted centre, preserving the original nine weights on flat faces.
	if ( compactSun ) {
		vec2 a = weigh[1] + .5 * weigh[2], b = weigh[3] + .5 * weigh[2];
		vec2 lo = middle + .5 - weigh[1] / a, hi = middle + .5 + weigh[3] / b;
		float sum = 0.;
		for ( int y = 0; y < 2; ++y ) for ( int x = 0; x < 2; ++x ) {
			vec2 q = vec2(x == 0 ? lo.x : hi.x, y == 0 ? lo.y : hi.y);
			float w = (x == 0 ? a.x : b.x) * (y == 0 ? a.y : b.y);
			sum += w * textureLod(map, vec3(sunPixel(q,size,start,whole), at.z + .3*bias + dot(slope,q/size-at.xy)), 0.);
		}
		return sum;
	}` : ""}
	float wide = sunWide * smoothstep( 0.5, 1.5, length( slope ) );
	if ( wide > 0.0 ) {
		vec2 a = 1.0 + off, b = 1.0 - off, two = off * off;
		weigh[ 0 ] = wide * less * less * less * less / 24.0; weigh[ 4 ] = wide * more * more * more * more / 24.0;
		weigh[ 1 ] = mix( weigh[ 1 ], ( 55.0 + a * ( 20.0 + a * ( a * ( 80.0 - 16.0 * a ) - 120.0 ) ) ) / 96.0, wide );
		weigh[ 3 ] = mix( weigh[ 3 ], ( 55.0 + b * ( 20.0 + b * ( b * ( 80.0 - 16.0 * b ) - 120.0 ) ) ) / 96.0, wide );
		weigh[ 2 ] = mix( weigh[ 2 ], 115.0 / 192.0 - 0.625 * two + 0.25 * two * two, wide );
	}
	int first = wide > 0.0 ? 0 : 1, last = 4 - first;
	float sun = 0.0;
	for ( int y = first; y <= last; y ++ ) for ( int x = first; x <= last; x ++ ) {
		vec2 point = ( middle + vec2( x, y ) - 1.5 ) / size;
		sun += weigh[ x ].x * weigh[ y ].y * texture( map, vec3( sunPixel(point*size,size,start,whole), at.z + 0.3 * bias + dot( slope, point - at.xy ) ) );
	}
	return sun;
}
float sunSolid( sampler2DShadow map, vec2 size, float intensity, float bias, vec3 at, vec2 slope ) {
  if (intensity <= 0. || at.z > 1.) return 1.;
  vec2 whole = vec2(textureSize(map,0));
  float blend = whole.x > size.x ? sunBlend(at.xy) : 0.;${quality.sun ? `
  // Test the original slope for BOTH cascades. The near map scales
  // slope down, which would otherwise admit steep surfaces at the seam.
  bool compactSun = dot(vViewPosition,vViewPosition) > ${quality.sun===1 ? "64." : "16."} && dot(slope,slope) < .0025;` : ""}
  float lit = 1.;
  if (blend < 1. && sunFar(at.xy) > 0.)
    lit = mix(1.,sunFilter(map,whole,size.x,0.,bias,at,slope${quality.sun ? ",compactSun" : ""}),sunFar(at.xy));
  if (blend > 0.) {
    float scale = ${2*shadowReach}. / (.02*sunRegion.z);
    vec3 local = vec3(.5 + (at.xy-sunRegion.xy)*scale,at.z);
    lit = mix(lit,sunFilter(map,whole,sunRegion.z,size.x,bias*size.x*.02/${2*shadowReach}.,local,slope/scale${quality.sun ? ",compactSun" : ""}),blend);
  }
  return mix(1.,lit,intensity);
}
#endif
`;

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
  const divide = "shadowCoord.xyz /= shadowCoord.w;";
  if (!own.slice(0, five).includes(divide)) throw Error("Three's PCF shadow has changed.");
  const once = sunWithin + sunSolid + own.replace(divide, `if ( abs( shadowCoord.w - 1.0 ) < 1e-4 )
        return sunSmooth(shadowMap,shadowMapSize.x,shadowIntensity,shadowBias,shadowCoord.xyz);
      ${divide}`);
  return once.replaceAll(end, `float thin = abs( shadowCoord.w - 1.0 ) < 1e-4 ? sunWithin( shadowCoord ) : 1.0;
			return mix( 1.0, shadow, shadowIntensity * thin );`) + (at < 0 ? "" : chunk.slice(at));
}
T.ShaderChunk.shadowmap_pars_fragment = fadedShadow(T.ShaderChunk.shadowmap_pars_fragment);

/**
 * What keeps the sun from a place hides much of the sky as well: under trees the shade is dark, not only without sun. How
 * much of the sky's light is left there travels in the sun's `shadow.radius`, which these reads of the map have no use for. It
 * is 1 by itself, and then nothing changes.
 *
 * What is solid (`FG_SOLID`: walls, roofs and the ground) lies in its own shade where it is turned away from the sun. It never asks the
 * shadow map there: the map holds that very face, and the answer was a pattern of scales as wide as the map's points. Where the
 * sun only grazes it, the shade comes in evenly. A leaf lets light through, and a pane of glass has two sides, so those ask as before.
 */
export function shadedSky(chunk: string) {
  const ask = "directLight.color *= ( directLight.visible && receiveShadow ) ? ";
  const from = chunk.indexOf(ask + "getShadow( directionalShadowMap"), to = chunk.indexOf(";", from) + 1;
  const loop = "#if NUM_LIGHT_PROBE_GRIDS > 0", sky = chunk.indexOf(loop, to), read = chunk.slice(from + ask.length, to).replace(/ : 1\.0;$/, "");
  if (from < 0 || sky < 0 || !read.endsWith(")")) throw Error("Three's light shader has changed.");
  return "float sunHere = 1.0, skyHere = 1.0;\n" + chunk.slice(0, from) + `{
			float sunFaces = 1.0, sunShade = 1.0;
			#if defined( FG_SOLID ) && defined( SHADOWMAP_TYPE_PCF )
				vec2 slope = sunSlope( directLight.direction );
				sunFaces = smoothstep( 0.0, 0.12, dot( nonPerturbedNormal, directLight.direction ) );
			#endif
			sunHere = 1.0;
			if ( directLight.visible && receiveShadow ) {
				sunShade = 1.0 - directionalLightShadow.shadowIntensity * sunWithin( vDirectionalShadowCoord[ i ] );
				sunHere = sunShade;
				#if defined( FG_SOLID ) && defined( SHADOWMAP_TYPE_PCF )
					if ( sunFaces > 0.0 ) sunHere = sunSolid( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, vDirectionalShadowCoord[ i ].xyz, slope );
				#else
					sunHere = ${read};
				#endif
				sunShade = mix( sunShade, 1.0, sunFaces );
			}
		directLight.color *= sunHere; skyHere *= mix( directionalLightShadow.shadowRadius, 1.0, min( sunHere, sunShade ) );
		}` + chunk.slice(to, sky) + "irradiance *= skyHere;\n\t" + chunk.slice(sky);
}
/** Three's lights with that change. Who copies them takes this: by it the copy comes after the change, however the page is cut into files. */
export const sunLighting = shadedSky(T.ShaderChunk.lights_fragment_begin);
T.ShaderChunk.lights_fragment_begin = sunLighting;

/** What is solid reads each point of the map for its own depth, so it is hardly moved off its face: moved by more, a wall would step out of the shadow of a flat beam on it. */
export function solidOffset(chunk: string) {
  const three = "directionalLightShadows[ i ].shadowNormalBias";
  if (!chunk.includes(three)) throw Error("Three's shadow shader has changed.");
  return chunk.replace(three, three + " * SUN_OFFSET * mix(1., directionalLightShadows[ i ].shadowMapSize.x * .02 / 94., sunBlend((directionalShadowMatrix[ i ] * worldPosition).xy))").replace("#if defined( USE_SHADOWMAP )", `#ifdef FG_SOLID
	#define SUN_OFFSET 0.15
#else
	#define SUN_OFFSET 1.0
#endif
#if defined( USE_SHADOWMAP )`);
}
T.ShaderChunk.shadowmap_vertex = solidOffset(T.ShaderChunk.shadowmap_vertex);

/**
 * Three draws only the far side of a solid thing into the shadow map. Where that side touches the ground or a wall there is nothing between
 * the two, and the sun came through in a row of teeth: along the foot of a wall, and under beams, eaves and window frames. These things cast with both sides.
 * Not for a flashlight (`farSide` on its camera, flashlight.ts): it lights a wall at a slant from close by, and that wall's own near side would lay ripples on it.
 */
export const wholeShadow: T.Mesh["onBeforeShadow"] = (_renderer, _object, _camera, from, _geometry, depth) => { if (!from.userData.farSide) depth.side = T.DoubleSide; };
export function castsWhole(mesh: T.Mesh) {
  mesh.castShadow = true;
  mesh.onBeforeShadow = wholeShadow;
}

/** What is there for the sun's map alone. No eye has this layer, so a picture spends nothing on it. */
export const shadeLayer = 13;
const unseen = new T.MeshBasicMaterial({ name: "forge-shade", side: T.DoubleSide, colorWrite: false });
/** One thing for the sun's map in place of a thing of several finishes: all its solid pieces as one, by their shape alone. Undefined where nothing is solid. */
export function shadeOf(pieces: readonly T.Mesh[], capacity: number) {
  const solid = pieces.filter((m) => ![m.material].flat().some((f) => f.transparent));
  if (!solid.length) return;
  const at: number[] = [], index: number[] = [], v = new T.Vector3();
  for (const { geometry: g } of solid) {
    const from = at.length / 3, pos = g.attributes.position!;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); at.push(v.x, v.y, v.z); }
    for (let i = 0; i < (g.index?.count ?? pos.count); i++) index.push(from + (g.index ? g.index.getX(i) : i));
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(at, 3)); g.setIndex(index);
  const mesh = new T.InstancedMesh(g, unseen, capacity);
  mesh.layers.set(shadeLayer); mesh.castShadow = true; mesh.count = 0; mesh.raycast = () => {};
  return mesh;
}
/**
 * Whether something throws a shadow worth drawing: `away` metres from the middle of the map, `radius` from its own. What is no larger than the map's points
 * would be a flicker, and the soft dark spot under it does as well.
 */
export const worthShade = (radius: number, away: number, reach = shadowReach) => away - radius < 1.5 * reach && radius > Math.max(.1, .004 * away);

/** A box of a model for the lamps: where its middle lies, half its size, and the way from there into the model. */
export type LampBox = { at: T.Vector3; half: T.Vector3; matrix: T.Matrix4 };
/** How many boxes stand for a model where the lamps look for what is in their way. */
const lampBoxes = 12;
/**
 * A model as the lamps see it: its largest solid parts, each by a box that lies within it. One box around a whole bed would hold the bed's own
 * mattress in its shade. A round part gets the smaller box that still fits inside, or its own skin would lie in it. A ring lets light through.
 */
export function lampBoxesOf(parts: readonly T.Mesh[]): LampBox[] {
  const found: (LampBox & { size: number })[] = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), scale = new T.Vector3();
  for (const mesh of parts) {
    if ([mesh.material].flat().some((m) => m.transparent)) continue;
    const g = mesh.geometry, p = g.attributes.position!, box = new T.Box3().setFromBufferAttribute(p as T.BufferAttribute), at = box.getCenter(new T.Vector3()), half = box.getSize(new T.Vector3()).multiplyScalar(.5);
    let fits = 1;
    for (let i = 0, n = g.index?.count ?? p.count; i + 2 < n; i += 3) {
      const v = (k: number) => g.index ? g.index.getX(i + k) : i + k;
      a.fromBufferAttribute(p, v(0)); b.fromBufferAttribute(p, v(1)).sub(a); c.fromBufferAttribute(p, v(2)).sub(a); b.cross(c);
      const across = Math.abs(b.x) * half.x + Math.abs(b.y) * half.y + Math.abs(b.z) * half.z;
      if (b.lengthSq() > 1e-16 && across > 1e-12) fits = Math.min(fits, b.dot(a.sub(at)) / across);
    }
    // Hollow, or shaped inwards somewhere: most of it is still there, unless it is a ring.
    if (fits < .35) { if (fits <= 0 && g.type.includes("Torus")) continue; fits = .6; }
    half.multiplyScalar(fits);
    scale.setFromMatrixScale(mesh.matrixWorld);
    const [, middle, long] = [half.x * scale.x, half.y * scale.y, half.z * scale.z].sort((x, y) => x - y) as [number, number, number];
    if (middle > .015) found.push({ at, half, matrix: mesh.matrixWorld.clone(), size: middle * long });
  }
  return found.sort((x, y) => y.size - x.size).slice(0, lampBoxes);
}

const across = new T.Vector3(), along = new T.Vector3(), up = new T.Vector3(0, 1, 0);
/**
 * Moves a place by less than a shadow point, so that the points of the next shadow lie exactly on those of the last one.
 * Otherwise every edge in view shifts a little with each step. `aim` runs from the place to the sun.
 */
export function onShadowPoints(place: T.Vector3, aim: T.Vector3, points: number, reach = shadowReach) {
  const step = 2 * reach / points;
  across.crossVectors(up, aim); if (across.lengthSq() < 1e-6) across.set(1, 0, 0); across.normalize();
  along.crossVectors(aim, across).normalize();
  for (const axis of [across, along]) { const d = place.dot(axis); place.addScaledVector(axis, Math.round(d / step) * step - d); }
  return place;
}
