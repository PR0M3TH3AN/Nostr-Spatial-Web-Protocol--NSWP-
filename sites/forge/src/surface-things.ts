// What the Studio's metals show from within arm's reach: painted steel, rust, steel, iron and old brass.
//
// The walls' own sheets are used again (surface-tiles.ts, close-tiles.ts), so there is no new picture. The paint of a locker comes from a
// tile of 64 points for 95 cm, and where it ends in rust is a smear there. That tile's two spare channels carry how far each of its
// points is from the edge, out of the same recipe, and near by the edge is drawn anew from that: in the same place, as sharp as the screen.
//
// Light: paint is glossy and metal shines, rust does neither. What they mirror is worked out from the light that was finished ahead of
// time for the room (place-light.ts): where the mirrored ray meets the room's wall, and how much light falls there. That picture is
// bound already. Nothing is taken from the screen, and nothing is drawn a second time.
import * as T from "three";
import type { FineWalls } from "./surface-detail.js";
import { closeSlice, closeSpan } from "./close-tiles.js";
import { gradient, sampler } from "./material-bake.js";
import type { FinishLayer } from "./environment.js";

/** `--fine-things`. Without it none of this is in the build. */
declare const __fineThings: boolean;
export const fineThings = typeof __fineThings !== "undefined" && __fineThings;

const f = (n: number) => n.toFixed(5);
/** Metres across the tile of a Studio finish (studio-mesh.ts, `project`), and of its points. */
const tileMetres = .95, tilePoints = 64;

type Metal = {
  /** The sheet with the finest grain, and the metres it spans along and across the piece. */ sheet: Parameters<typeof closeSlice>[0]; span: readonly [number, number];
  /** How deep its relief is, and that of the scratches. */ grain: number; score: number;
  /** How much lighter and darker. */ tone: number;
  /** Close by: how rough, by how much that changes with the wear, how much of a metal. */ rough: number; swing: number; metal: number;
  /** Where hands and other things have rubbed it: colour, and how much. */ worn: number; bright: number;
};
/** By the finish's name. Painted steel has a program of its own; the others share one, and these numbers tell them apart. */
export const metals: Readonly<Record<string, Metal>> = {
  // Grains, flakes and pits. No shine at all.
  Rust: { sheet: "mineral", span: [.09, .09], grain: .85, score: .35, tone: .95, rough: .97, swing: .02, metal: 0, worn: 0xa5653c, bright: .10 },
  // Drawn along its length.
  Steel: { sheet: "metal", span: [.9, .06], grain: .20, score: .22, tone: .30, rough: .36, swing: .30, metal: .55, worn: 0xc9cdcf, bright: .45 },
  // Cast: a skin of sand, and bright where it is rubbed.
  Iron: { sheet: "mineral", span: [.075, .075], grain: .42, score: .20, tone: .42, rough: .50, swing: .22, metal: .35, worn: 0x8d8a86, bright: .60 },
  // Fine scratches every way, dark in what nobody touches.
  "Old brass": { sheet: "metal", span: [.11, .11], grain: .22, score: .20, tone: .55, rough: .32, swing: .34, metal: .62, worn: 0xd9a75a, bright: .65 },
};
const paint = "Painted steel";
export const isFineThing = (finish: string) => finish === paint || Object.hasOwn(metals, finish);

// ---- the tile's spare channels

/** How much of the mask's scale the channel holds, from end to end. */
const held = .8;
type Edge = { sample: (x: number, y: number) => number; at: number; band: number; cover: number };
const edgesOf = new WeakMap<FinishLayer, readonly [Edge, Edge]>();
/** The recipe's two layers that stop at an edge: bare steel, and rust over it. */
function edges(layer: FinishLayer) {
  let two = edgesOf.get(layer);
  if (!two) {
    const [steel, rust] = (layer.layers ?? []).filter((l) => !l.off && l.mask && !l.mask[3]);
    if (!steel?.mask || !rust?.mask) throw Error("Painted steel has lost one of its two edges.");
    two = [steel, rust].map((l): Edge => ({ sample: sampler(l.mask![0]), at: l.mask![1] / 100, band: l.mask![2] / 100, cover: l.opacity / 100 })) as unknown as [Edge, Edge];
    edgesOf.set(layer, two);
  }
  return two;
}
/** Rows of the tile: into the colour's alpha how far a point is inside the bare steel, into the other's how far inside the rust. 128 is the edge. */
export function edgeRows(layer: FinishLayer, albedo: Uint8Array, properties: Uint8Array, start: number, rows: number, n = tilePoints) {
  edges(layer).forEach(({ sample, at }, which) => {
    const into = which ? properties : albedo;
    for (let y = start; y < start + rows; y++) for (let x = 0; x < n; x++)
      into[4 * (y * n + x) + 3] = Math.max(0, Math.min(255, Math.round(255 * (.5 + (sample((x + .5) / n, (y + .5) / n) - at) / held))));
  });
}
/** A colour of the recipe as the eye takes it from afar, linear. */
const middle = (layer: FinishLayer, i: number) => [0, 1, 2].map((c) => [.3, .4, .5, .6, .7].reduce((sum, t) => sum + gradient(layer.layers![i]!.ramp, t, c) / 5, 0));
/** Metres to the edge for one step of the mask: how steep the recipe's mask is where it crosses its edge, as a rule. */
function steep({ sample, at }: Edge) {
  const n = 48, h = 1 / tilePoints;
  let sum = 0, count = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + .5) / n * .8, v = (y + .5) / n * .8, here = sample(u, v);
    if (Math.abs(here - at) > .05) continue;
    sum += Math.hypot(sample(u + h, v) - here, sample(u, v + h) - here) / (h * tileMetres); count++;
  }
  return count ? count / sum : .1;
}

// ---- where the finest grain lies

type Shaped = { id: number; finish: string; width: number; height: number; depth: number; edits?: readonly (readonly [string, ...unknown[]])[] };
/**
 * Metres along a part's faces, and 1 on a bevel, for positions before the part's size is laid on them. The paint's own coordinates stay
 * as they are. For paint and rust the second runs upwards on what stands; bare metal has the first along its length. A round side
 * changes from one plane to another, and its corners there become two, added at the end.
 */
export function thingCoordinates(g: T.BufferGeometry, p: Shaped) {
  const at = g.attributes.position!, count = at.count, size = [p.width, p.height, p.depth].map((v) => v / 1000), long = p.finish !== paint && p.finish !== "Rust";
  const cut = !!p.edits?.some(([what]) => what === "Chamfer"), index = g.index ? Array.from(g.index.array) : Array.from({ length: count }, (_, i) => i);
  const out: number[] = new Array(3 * count).fill(0), lies = new Int8Array(count).fill(-1), twin = new Map<number, number>(), from: number[] = [];
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), shift = [(p.id * .3819) % 1, (p.id * .2361) % 1];
  const corner = (v: T.Vector3, i: number) => v.set(at.getX(i) * size[0]!, at.getY(i) * size[1]!, at.getZ(i) * size[2]!);
  for (let i = 0; i < index.length; i += 3) {
    corner(a, index[i]!); corner(b, index[i + 1]!); corner(c, index[i + 2]!);
    const way = b.sub(a).cross(c.sub(a)).normalize().toArray().map(Math.abs);
    // Of two equal ones always the same, or half a face would turn.
    const axis = [0, 1, 2].reduce((best, k) => (way[k]! > way[best]! + 1e-4 ? k : best), 0);
    let u = (axis + 1) % 3, v = (axis + 2) % 3;
    if (long ? size[u]! < size[v]! : u === 1 || v === 0) [u, v] = [v, u];
    const bevel = cut && way[axis]! < .94 && way[axis]! > .5 ? 1 : 0;
    for (let k = i; k < i + 3; k++) {
      const old = index[k]!, kind = 2 * axis + bevel;
      let to = old;
      if (lies[old] >= 0 && lies[old] !== kind) {
        const key = 8 * old + kind;
        to = twin.get(key) ?? -1;
        if (to < 0) { to = count + from.length; from.push(old); twin.set(key, to); }
      } else lies[old] = kind;
      index[k] = to;
      corner(a, old);
      out[3 * to] = a.getComponent(u) + shift[0]!; out[3 * to + 1] = a.getComponent(v) + shift[1]!; out[3 * to + 2] = bevel;
    }
  }
  if (from.length) {
    for (const [name, had] of Object.entries(g.attributes) as [string, T.BufferAttribute][]) {
      const n = had.itemSize, more = new Float32Array(n * (count + from.length));
      more.set(had.array.subarray(0, n * count) as Float32Array);
      from.forEach((old, i) => { for (let k = 0; k < n; k++) more[n * (count + i) + k] = had.array[n * old + k]!; });
      g.setAttribute(name, new T.BufferAttribute(more, n, had.normalized));
    }
    g.setIndex(index);
  }
  return g.setAttribute("fineUV", new T.BufferAttribute(new Float32Array(out), 3));
}

// ---- the shader

const pars = `
varying vec3 stockUV;
uniform highp sampler2DArray fineSheet;
uniform vec2 fineRange;
uniform float fineStrength;
uniform vec4 thingGrain,thingLight,thingWorn;
uniform vec2 thingMore;
float thingNear=0.,thingShine=0.;
`;

/** The room in what shines. `rough` blurs it: the corners between its walls first. */
const mirror = `
#ifdef FG_PLACE
vec3 thingRoom(vec3 p,vec3 way,float rough){
  if(fgPlaceRoom<0)return vec3(0.);
  vec3 low=fgPlaceRow(0,fgPlaceRoom).xyz,high=fgPlaceRow(1,fgPlaceRoom).xyz;
  vec4 cells=fgPlaceRow(2,fgPlaceRoom);
  vec3 first=fgPlaceRow(3,fgPlaceRoom).xyz,at=clamp(p,low+.01,high-.01);
  vec3 away=(mix(low,high,step(0.,way))-at)/(way+mix(vec3(-1e-4),vec3(1e-4),step(0.,way)));
  float lamp=fgPlaceLamp(fgPlaceRoom).w,least=min(away.x,min(away.y,away.z)),all0=0.;
  vec3 sum=vec3(0.);
  for(int k=0;k<3;k++){
    // Past a corner the next wall comes in, the wider the rougher.
    float share=1.-smoothstep(0.,.08+rough,(away[k]-least)/max(.3,least));
    if(share<.02)continue;
    vec3 hit=clamp((at+way*away[k]-low)/(high-low)*cells.xyz,vec3(.5),cells.xyz-.5)+first;
    // The light on that wall: the air just in front of it, as it falls on what faces this way.
    vec4 seen=textureLod(fgPlaceSky,(hit+vec3(0.,0.,(float(2*k)+step(0.,way[k]))*cells.z))/fgPlaceDeep,0.);
    sum+=fgPlaceOpen(seen.rgb)*mix(1.,lamp,seen.a)*share;all0+=share;
  }
  // As light as cast concrete, which is what stands round it.
  return sum/max(all0,.001)*vec3(.30,.285,.25);
}
#endif
`;

const start = `
  #include <normal_fragment_maps>
  vec2 thingDx=dFdx(stockUV.xy),thingDy=dFdy(stockUV.xy);
  vec3 thingSx=dFdx(-vViewPosition),thingSy=dFdy(-vViewPosition);
  float thingFar=length(vViewPosition),thingPixel=max(length(thingDx),length(thingDy));
  /*edge*/
  thingNear=(1.-smoothstep(.65,fineRange.x,thingFar))*fineRange.y*fineStrength*step(1e-9,thingPixel);
  if(thingNear>0.){
    float close=1.-smoothstep(.7,1.7,thingFar);
    vec4 worn=(textureGrad(fineSheet,vec3(stockUV.xy*2.,2.),thingDx*2.,thingDy*2.)-128./255.)*(255./127.),grain=vec4(0.);
    vec3 rx=cross(thingSy,normal),ry=cross(normal,thingSx),grad=vec3(0.);
    float det=dot(thingSx,rx);
    vec2 slope;
`;
const finish = `
    grad+=dot(slope,thingDx)*rx+dot(slope,thingDy)*ry;
    normal=normalize(normal-thingNear*sign(det)*grad/max(abs(det),1.e-10));
  }
`;
/** Bare metal and rust. */
const bare = start.replace("/*edge*/", "") + `
    if(close>0.){
      vec2 span=1./thingGrain.yz;
      grain=(textureGrad(fineSheet,vec3(stockUV.xy*span,thingGrain.x),thingDx*span,thingDy*span)-128./255.)*(255./127.)*close;
    }
    slope=grain.rg*thingGrain.w+worn.rg*thingMore.x;
    // Rubbed bright on its edges, and here and there on its faces.
    float rubbed=clamp(thingWorn.w*(smoothstep(-.25,.35,worn.b+grain.b*.5)*stockUV.z+.35*smoothstep(.12,.5,worn.b)),0.,1.);
    diffuseColor.rgb*=mix(1.,max(.2,1.+thingLight.x*(grain.b+worn.b*.55)),thingNear);
    diffuseColor.rgb=mix(diffuseColor.rgb,thingWorn.rgb,rubbed*thingNear);
    float dull=clamp(thingLight.y-thingLight.z*(worn.a*.5+grain.a*.35+rubbed*.4),.16,1.);
    roughnessFactor=mix(roughnessFactor,dull,thingNear);
    metalnessFactor=mix(metalnessFactor,mix(thingLight.w,min(1.,thingLight.w*1.4),rubbed),thingNear);
    thingShine=thingLight.w>0.?1.:0.;
` + finish;

function painted(layer: FinishLayer) {
  const [steel, rust] = edges(layer), masked = layer.layers!.flatMap((l, i) => (!l.off && l.mask && !l.mask[3] ? [i] : [])), ground = layer.layers!.findIndex((l) => !l.off && !l.mask);
  const v3 = (n: readonly number[]) => `vec3(${n.map(f).join(",")})`;
  return start.replace("/*edge*/", `
  // How far inside the bare steel and inside the rust, in steps of the recipe's own masks.
  vec2 gate=(vec2(diffuseColor.a,texelRoughness.a)-128./255.)*${f(held)},gx=dFdx(gate),gy=dFdy(gate);`) + `
    // The same in metres, and a ragged edge as flakes leave it.
    const vec2 metres=vec2(${f(steep(steel))},${f(steep(rust))});
    float ragged=worn.b*.0045+worn.a*.002;
    vec2 inside=gate*metres+vec2(ragged,ragged*.8);
    // Knocked off on the bevels.
    inside.x=max(inside.x,stockUV.z*(worn.b+.10)*.01-(1.-stockUV.z));
    vec2 aa=max(vec2(.00025),.35*thingPixel+.6*(abs(gx)+abs(gy))*metres);
    vec2 cut=smoothstep(-aa,aa,inside);
    float ends=max(inside.x,inside.y),rusty=cut.y,open=cut.x*(1.-cut.y),film=1.-rusty-open;
    if(close>0.){
      const mat2 turn=mat2(.8,.6,-.6,.8);
      float span=rusty>.5?${f(1 / .09)}:${f(1 / closeSpan)};
      grain=(textureGrad(fineSheet,vec3(turn*stockUV.xy*span,rusty>.5?${closeSlice("mineral")}.:${closeSlice("metal")}.),turn*thingDx*span,turn*thingDy*span)-128./255.)*(255./127.)*close;
      grain.rg=grain.rg*turn;
    }
    // Orange peel and hair scratches in the paint, grains and pits in the rust.
    slope=grain.rg*(film*.13+open*.25+rusty*.85)+worn.rg*(film*.07+open*.22+rusty*.35);
    // The paint stands out by its own thickness.
    float wide=max(.0004,thingPixel),lip=exp(-ends*ends/(wide*wide));
    vec2 rise=inside.x>inside.y?vec2(gx.x,gy.x)*metres.x:vec2(gx.y,gy.y)*metres.y;
    grad-=.00016/wide*lip*(rise.x*rx+rise.y*ry);
    // What the tile has here, taken out, and the same three colours put in again with a sharp edge: from afar it is the same.
    vec2 soft=clamp(.5+gate*vec2(${f(1 / steel.band)},${f(1 / rust.band)}),0.,1.);
    soft*=soft*(3.-2.*soft);
    const vec2 cover=vec2(${f(steel.cover)},${f(rust.cover)});
    vec2 had=soft*cover,has=cut*cover;
    had.x*=1.-had.y;has.x*=1.-has.y;
    vec2 more=has-had;
    vec3 ground=${v3(middle(layer, ground))};
    vec3 look=max(vec3(.004),diffuseColor.rgb+(${v3(middle(layer, masked[0]!))}-ground)*more.x+(${v3(middle(layer, masked[1]!))}-ground)*more.y);
    // A light line of primer round what has come off.
    float primer=film*smoothstep(-.0016-aa.x,-.0007,ends);
    look=mix(look,vec3(.23,.215,.18),primer*.55);
    // Below rust the wet has carried some of it down the paint.
    if(film>.1){
      float up=abs(dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz));
      if(up<.5){
        float above=textureGrad(roughnessMap,vRoughnessMapUv+vec2(worn.g*.006,.03),thingDx,thingDy).a-128./255.;
        float run=film*smoothstep(-.02,.10,above)*smoothstep(-.30,.25,worn.b+grain.b*.3)*(1.-2.*up);
        look=mix(look,look*vec3(1.05,.62,.40),run*.7);
      }
    }
    look*=max(.2,1.+film*(grain.b*.16+worn.b*.14)+open*(grain.b*.4+worn.b*.4)+rusty*(grain.b*1.05+worn.b*.45));
    // Fresh rust is lighter and more orange than old.
    look*=mix(vec3(1.),vec3(1.32,1.04,.80),rusty*smoothstep(-.1,.45,worn.b+grain.b*.4));
    diffuseColor.rgb=mix(diffuseColor.rgb,look,thingNear);
    float dull=clamp(film*(.27-worn.a*.16-grain.a*.10)+open*(.46-worn.a*.2)+rusty*.98,.14,1.);
    roughnessFactor=mix(roughnessFactor,dull,thingNear);
    metalnessFactor=mix(metalnessFactor,open*.5,thingNear);
    thingShine=1.-rusty;
` + finish;
}

const shine = `
  #include <lights_fragment_end>
  #ifdef FG_PLACE
  if(thingNear>0. && thingShine>0.){
    float rim=1.-saturate(dot(geometryNormal,geometryViewDir)),r=material.roughness;
    vec3 way=mat3(fgRoomInverse)*(vec4(reflect(-geometryViewDir,geometryNormal),0.)*viewMatrix).xyz;
    // More than paint gives from straight ahead, which is a twenty-fifth: in a dim room nobody would see that.
    vec3 part=mix(vec3(.10),diffuseColor.rgb*1.6+.04,metalnessFactor);
    part+=(1.-part)*pow(rim,4.)*(1.-r)*(1.-r);
    reflectedLight.directSpecular+=thingRoom(fgRoomP,way,r)*part*(1.-.5*r)*thingShine*thingNear;
  }
  #endif
`;

/** As `studioDetail` (surface-model.ts), for the finishes above. Nothing for any other. */
export function thingDetail(owner: FineWalls, material: T.MeshStandardMaterial, name: string, recipe: () => FinishLayer | undefined) {
  if (!isFineThing(name)) return;
  const layer = name === paint ? recipe() : undefined, m = metals[name] ?? metals.Steel!, worn = new T.Color(m.worn);
  if (name === paint && (!layer || !material.map || !material.roughnessMap)) return;
  const own = {
    thingGrain: { value: new T.Vector4(closeSlice(m.sheet), m.span[0], m.span[1], m.grain) },
    thingLight: { value: new T.Vector4(m.tone, m.rough, m.swing, m.metal) },
    thingWorn: { value: new T.Vector4(worn.r, worn.g, worn.b, m.bright) },
    thingMore: { value: new T.Vector2(m.score, 0) },
  };
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey, base = key.call(material);
  const shown = (of: T.Material) => owner.things && owner.active(of);
  material.customProgramCacheKey = function () {
    return (key === T.Material.prototype.customProgramCacheKey ? base : key.call(this)) + (shown(this) ? (layer ? "-things-paint" : "-things") : "");
  };
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    const { fineSheet, fineRange, fineStrength } = owner.uniforms;
    // Also to the program without it: three can hand the last list on after a switch.
    Object.assign(shader.uniforms, { fineSheet, fineRange, fineStrength }, own);
    if (!shown(this)) return;
    shader.vertexShader = "attribute vec3 fineUV;\nvarying vec3 stockUV;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nstockUV=fineUV;");
    shader.fragmentShader = pars + shader.fragmentShader
      .replace("void main() {", mirror + "void main() {")
      .replace("#include <normal_fragment_maps>", layer ? painted(layer) : bare)
      .replace("#include <lights_fragment_end>", shine);
  };
  return () => {
    material.onBeforeCompile = compile;
    material.customProgramCacheKey = key;
  };
}
