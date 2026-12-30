// What a pixel does with the flashlight on a held thing (flashlight.ts). It comes in as one of three's own spotlights, marked by a
// `decay` below 0: so it is in every lit material's program while it shines and in none while it doesn't. Its depths stand in a tile
// beside the sun's own depth picture and are read by the sun's sampler: a wall already uses as many pictures as it may.
import * as T from "three";
// First its change to the lights and their shadows, then ours.
import { sunLighting } from "./shadow-edge.js";
import { onComputer } from "./computer.js";

/** Metres and radians. `half`: the cone's half angle. `margin`: how much wider its depth picture is than the light. */
export const torch = { half: 34 * Math.PI / 180, margin: 1.07, near: .1, far: 20, /** The light begins this far ahead of the lens, so that what it is mounted on stays out of it. */ starts: [.2, .34] as const, tile: { computer: 1024, headset: 512 } };
/** What `decay` says: with the shadows of the tile, or without any. */
export const OWN = -1, OTHERS = -2;
const fine = onComputer(), wide = Math.tan(torch.half), f = (n: number) => n.toFixed(6);
/** A shadow's edge: how many points of the tile lie between two looks, and how far the farthest of them reaches, in points: at a slant a
 *  point has to be held that far off its surface, or the surface throws ripples on itself. */
const taps = fine ? { step: 2.3, off: 3.8 } : { step: 1.9, off: 1.9 };
/** Right before the lens it would burn out everything: a lens isn't a point. Square metres. */
const near2 = "1.2";
const looks = (map: string) => fine
  ? `for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)seen+=texture(${map},vec3(q+vec2(i,j)*r,deep));\n  return seen/9.;`
  : `for(int i=0;i<2;i++)for(int j=0;j<2;j++)seen+=texture(${map},vec3(q+(vec2(i,j)-.5)*r,deep));\n  return seen*.25;`;

/** The sun's part of a depth picture that has the tile beside it: across only. 1 where there is none. */
const share = `
#if NUM_SPOT_LIGHTS > 0
float fgSunShare(sampler2DShadow map){ivec2 size=textureSize(map,0);return float(size.y)/float(size.x);}
#endif
`;

const shape = `
// A bright middle of some 30 degrees that falls off without an edge, a weak spill round it that runs out to nothing, and a hint of the ring
// a real reflector throws between them. Warmer towards the edge.
vec3 fgTorchShape(float r){
  float ring=(r-.46)*13.,out2=max(0.,1.-r*r);
  float light=(.17+.02*exp(-ring*ring))*out2*out2+.92*exp(-9.4*r*r)*min(1.,out2*4.);
  return light*mix(vec3(.93,.97,1.),vec3(1.,.95,.86),smoothstep(.3,.9,r));
}
// By the square of the distance, and none is left at the end of its reach. Another's may end sooner, at a wall.
float fgTorchLeft(float far2,float reach){float t=far2*${f(1 / torch.far ** 2)};t=max(0.,1.-t*t);return t*t*(1.-smoothstep(.72,1.,far2/(reach*reach)));}
`;
/** All that reads the tile. `map`: the depth picture's name. `up`, `aside`: the world's, in the space that is reckoned in. */
const rays = (map: string, up: string, aside: string) => `
// Across and up in the tile, from the lamp's direction alone: flashlight.ts turns its camera by the same rule.
void fgTorchAxes(vec3 way,out vec3 side,out vec3 top){
  vec3 up=${up};
  if(abs(dot(way,up))>.92)up=${aside};
  side=normalize(cross(way,up));top=cross(side,way);
}
vec3 fgTorchPlace(vec3 p,vec3 way,vec3 side,vec3 top,float z){
  vec2 whole=vec2(textureSize(${map},0)),q=vec2(dot(p,side),dot(p,top))/(z*${f(wide * torch.margin)})*.5+.5;
  return vec3((vec2(whole.y,0.)+q*vec2(whole.x-whole.y,min(whole.y,whole.x-whole.y)))/whole,${f(torch.far / (torch.far - torch.near))}-${f(torch.far * torch.near / (torch.far - torch.near))}/z);
}
// p: from the lens. face: the surface's own, without its relief.
float fgTorchSeen(vec3 p,vec3 way,vec3 face){
  vec3 side,top;
  fgTorchAxes(way,side,top);
  ivec2 size=textureSize(${map},0);
  float z=dot(p,way),points=float(size.x-size.y);
  // Off the surface by what the looks reach along a slope: next to nothing where it is lit from straight ahead.
  float straight=dot(face,normalize(p)),slope=sqrt(max(0.,1.-straight*straight));
  p+=face*(.002+${f(taps.off)}*min(1.,slope+.15)*2.*z*${f(wide * torch.margin)}/points);
  z=dot(p,way);
  vec3 at=fgTorchPlace(p,way,side,top,z);
  vec2 q=at.xy,r=${f(taps.step)}/vec2(size);
  float deep=at.z,seen=0.;
  ${looks(map)}
}
// How much light the air throws back between the eye and \`end\`. \`o\`: the eye, from the lens. The looks lie closer together near the
// lamp, where most of the light is.
vec3 fgTorchAir(vec3 o,vec3 way,vec3 color,float reach,bool shaded,float thick,vec3 end,float grain){
  if(thick<=0.||color.g<=0.)return vec3(0.);
  float far=length(end);
  vec3 ray=end/far;
  float a=dot(ray,way),b=dot(o,way),k=${f(Math.cos(torch.half) ** 2)};
  float A=a*a-k,B=a*b-k*dot(ray,o),C=b*b-k*dot(o,o),D=B*B-A*C,from=0.,to=min(far,reach);
  if(D<=0.){if(C<=0.||b<=0.)return vec3(0.);}
  else{
    if(abs(A)<1e-5)A=A<0.?-1e-5:1e-5;
    float s=sqrt(D),r0=(-B-s)/A,r1=(-B+s)/A,first=min(r0,r1),last=max(r0,r1);
    // Along the cone the ray stays in it for good, across it it comes in and goes out. A cone has a second half behind the lamp.
    if(A>0.){if(a>0.)from=max(from,last);else to=min(to,first);}
    else{if(a*.5*(first+last)+b<=0.)return vec3(0.);from=max(from,first);to=min(to,last);}
  }
  if(to<=from)return vec3(0.);
  // In clear air a beam is a breath that no shaft of shade shows in: a wood full of leaves, one behind the other, isn't to pay for that.
  bool thin=${fine ? "thick<.003" : "false"};
  int looks=${fine ? "thin?3:5" : "3"};
  float mid=-dot(o,ray),off=max(.06,length(o+ray*mid)),t0=atan((from-mid)/off),t1=atan((to-mid)/off),part=(t1-t0)/float(looks);
  vec3 side,top,sum=vec3(0.);
  fgTorchAxes(way,side,top);
  for(int i=0;i<looks;i++){
    vec3 p=o+ray*(mid+off*tan(t0+(float(i)+grain)*part));
    float z=dot(p,way),far2=dot(p,p);
    if(z<.03)continue;
    float seen=shaded&&!thin?texture(${map},fgTorchPlace(p,way,side,top,z)):1.;
    // The part of 1/d² that the spacing doesn't have, less of it within a hand of the lens: a beam that is brightest there draws the eye away from what it lights.
    // This visitor's own, which on a computer starts beside the eye: seen from about where the lens is held.
    if(shaded)seen*=${fine ? "smoothstep(.45,1.3,z)" : "1."};
    sum+=fgTorchShape(sqrt(max(0.,far2-z*z))/(z*${f(wide)}))*(seen*fgTorchLeft(far2,reach)*far2/(far2+.06));
  }
  return color*sum*(part/off*thick);
}
float fgTorchGrain(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));}
// Laid on in the numbers of the screen: the brighter what is behind, the less is added. Never all of it, or thick fog would be a white hole.
vec3 fgTorchOver(vec3 shown,vec3 air,float grain){
  return shown+max(vec3(0.),1.-shown)*max(vec3(0.),.7-.7*exp(-air/.7)+(grain-.5)/255.);
}
`;

const shining = "NUM_SPOT_LIGHTS > 0 && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )";
/**
 * What a program goes without while a flashlight shines. A wall at night, without the sun's depth picture, has sixteen others, and
 * the tile would be one too many. The mirror picture of the room somebody just left stays out: the new one then comes up by itself.
 */
export const beforeTorch = (part: string) => `
  #if !( ${shining} )
  ${part}
  #endif
`;
export const torchPars = `
#if ${shining}
#define FG_TORCH
${shape}${rays("directionalShadowMap[0]", "viewMatrix[1].xyz", "viewMatrix[0].xyz")}
// ahead: how many meters nearer the lamp it asks for shadows. A tree's card isn't to lie in its own.
void fgTorchLight(const in SpotLight lamp,vec3 at,vec3 face,float ahead,out IncidentLight light){
  light.color=vec3(0.);light.direction=lamp.direction;light.visible=false;
  vec3 way=-lamp.direction,p=at-lamp.position;
  float z=dot(p,way),far2=dot(p,p);
  if(z<${f(torch.starts[0])}||far2>lamp.distance*lamp.distance||lamp.color.g<=0.)return;
  float r=sqrt(max(0.,far2-z*z))/(z*${f(wide)});
  if(r>=1.)return;
  float seen=lamp.decay>-1.5?fgTorchSeen(p*max(.02,1.-ahead*inversesqrt(far2)),way,face):1.;
  if(seen<=0.)return;
  light.direction=-p*inversesqrt(far2);
  light.color=lamp.color*fgTorchShape(r)*(fgTorchLeft(far2,lamp.distance)/(far2+${near2})*smoothstep(${f(torch.starts[0])},${f(torch.starts[1])},z)*seen);
  light.visible=true;
}
// \`penumbraCos\` is free in a lamp of ours and says how thick the air is.
vec3 fgTorchAired(vec3 shown,vec3 end){
  float grain=fgTorchGrain();
  vec3 air=vec3(0.);
  for(int i=0;i<NUM_SPOT_LIGHTS;i++)if(spotLights[i].decay<0.)
    air+=fgTorchAir(-spotLights[i].position,-spotLights[i].direction,spotLights[i].color,spotLights[i].distance,spotLights[i].decay>-1.5,spotLights[i].penumbraCos,end,.25+.5*grain);
  return air.g<=0.?shown:fgTorchOver(shown,air,grain);
}
#endif
`;

/** This visitor's own flashlight for what three's lights don't reach: water, the sky, falling rain. In the world's metres; off, `torchAt.w` is 0. */
export const torchUniforms = { torchMap: { value: null as T.Texture | null }, torchAt: { value: new T.Vector4() }, torchWay: { value: new T.Vector4(0, 0, -1, 0) } };
/** For a point of a small body, in a vertex shader: how much of the light falls there, without shadows. */
export const torchPoint = `
uniform vec4 torchAt,torchWay;
${shape}
vec3 fgTorchPoint(vec3 world){
  if(torchAt.w<=0.)return vec3(0.);
  vec3 p=world-torchAt.xyz;
  float z=dot(p,torchWay.xyz),far2=dot(p,p);
  if(z<.15)return vec3(0.);
  float r=sqrt(max(0.,far2-z*z))/(z*${f(wide)});
  return r<1.?fgTorchShape(r)*(torchAt.w*fgTorchLeft(far2,${f(torch.far)})/(far2+${near2})):vec3(0.);
}
`;
/** And for a surface, or the air in front of it. */
export const torchBeside = `
uniform highp sampler2DShadow torchMap;
${torchPoint}${rays("torchMap", "vec3(0.,1.,0.)", "vec3(1.,0.,0.)")}
vec3 fgTorchOn(vec3 world,vec3 face){
  vec3 light=fgTorchPoint(world);
  return light.g>0.?light*fgTorchSeen(world-torchAt.xyz,torchWay.xyz,face):light;
}
// The finished color with the beam before it. \`end\`: from the eye.
vec3 fgTorchAired(vec3 shown,vec3 end){
  if(torchAt.w<=0.||torchWay.w<=0.)return shown;
  float grain=fgTorchGrain();
  return fgTorchOver(shown,fgTorchAir(cameraPosition-torchAt.xyz,torchWay.xyz,vec3(torchAt.w),${f(torch.far)},true,torchWay.w,end,.25+.5*grain),grain);
}
`;

const once = (text: string, from: string, to: string) => {
  if (text.split(from).length !== 2) throw Error("Three's light shader has changed.");
  return text.replace(from, () => to);
};
/** One line more, or another one, in a program that may have a flashlight. */
const beside = (text: string, line: string, added: string, instead = false) => once(text, line, instead ? `
				#if NUM_SPOT_LIGHTS > 0
				${added}
				#else
				${line}
				#endif
				` : `${line}
				#if NUM_SPOT_LIGHTS > 0
				${added}
				#endif
				`);
/**
 * The sun reads its own part of the picture: every point it asks for lies that much further to the left. What is solid asks for nine or
 * twenty-five of them (shadow-edge.ts), and for none at night, when the picture is there for the tile alone.
 */
export function sharedPicture(chunk: string) {
  const smooth = "p1 = ( from + 0.5 + s / wide1 ) / shadowMapSize;", solid = "float sun = 0.0;";
  const read = "sun += weigh[ x ].x * weigh[ y ].y * texture( map, vec3( point, at.z + 0.3 * bias + dot( slope, point - at.xy ) ) );";
  const own = beside(beside(chunk, smooth, "p0.x *= fgSunShare( shadowMap ); p1.x *= fgSunShare( shadowMap );"), solid, "if ( intensity <= 0.0 ) return 1.0;\n\tfloat sunPart = fgSunShare( map );");
  return share + beside(own, read, read.replace("vec3( point,", "vec3( point.x * sunPart, point.y,"), true) + torchPars;
}
/** A spotlight marked as ours goes its own way, every other one three's. */
export function torchLoop(chunk: string) {
  const start = "getSpotLightInfo( spotLight, geometryPosition, directLight );", direct = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
  const from = chunk.indexOf(start), at = chunk.indexOf(direct, from), end = at + direct.length;
  if (from < 0 || at < 0) throw Error("Three's light shader has changed.");
  return chunk.slice(0, from) + `
		#ifdef FG_TORCH
		if ( spotLight.decay < 0.0 ) {
			// The face that is really there: a smooth thing's normals are bent, and so are a leaf's.
			vec3 torchFace = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
			if ( dot( torchFace, vViewPosition ) < 0.0 ) torchFace = - torchFace;
			#ifndef FG_TORCH_AHEAD
			#define FG_TORCH_AHEAD 0.
			#endif
			fgTorchLight( spotLight, geometryPosition, torchFace, FG_TORCH_AHEAD, directLight );
			if ( directLight.visible ) ${direct}
		} else {
		#endif
		` + chunk.slice(from, end) + `
		#ifdef FG_TORCH
		}
		#endif` + chunk.slice(end);
}
/** The beam, over the finished color of every lit thing, after its own fog. */
export const airedEnd = (chunk: string) => chunk + `
#ifdef FG_TORCH
#ifdef FG_TORCH_END
	gl_FragColor.rgb = fgTorchAired( gl_FragColor.rgb, FG_TORCH_END );
#endif
#endif
`;
T.ShaderChunk.shadowmap_pars_fragment = sharedPicture(T.ShaderChunk.shadowmap_pars_fragment);
/** Three's lights with the sun's change and this one. Who copies them takes this: by it the copy comes after both, however the page is cut into files. */
export const torchLighting = "\n#define FG_TORCH_END - vViewPosition\n" + torchLoop(sunLighting);
T.ShaderChunk.lights_fragment_begin = torchLighting;
T.ShaderChunk.dithering_fragment = airedEnd(T.ShaderChunk.dithering_fragment);
