// What the Studio's things show from within arm's reach: painted steel, rust, steel, iron and old brass, oak and walnut, and cloth.
//
// The walls' own sheets are used again (surface-tiles.ts, close-tiles.ts), so there is no new picture. The paint of a locker comes from a
// tile of 64 points for 95 cm, and where it ends in rust is a smear there. That tile's two spare channels carry how far each of its
// points is from the edge, out of the same recipe, and near by the edge is drawn anew from that: in the same place, as sharp as the screen.
//
// Light: paint is glossy and metal shines, rust does neither. What they mirror is worked out from the light that was finished ahead of
// time for the room (place-light.ts): where the mirrored ray meets the room's wall, and how much light falls there. That picture is
// bound already. Nothing is taken from the screen, and nothing is drawn a second time.
//
// "Fine detail on things" switches it (things-choice.ts). While it is off, a thing's program is the very one it would have without this file.
import * as T from "three";
import type { FineWalls } from "./surface-detail.js";
import { carries } from "./light-programs.js";
import { nearFade } from "./near-reach.js";
import { closeSlice, closeSpan } from "./close-tiles.js";
import { gradient, sampler } from "./material-bake.js";
import type { FinishLayer } from "./environment.js";

const f = (n: number) => n.toFixed(5);
/** Metres across the tile of a Studio finish (studio-mesh.ts, `project`), and of its points. */
const tileMetres = .95, tilePoints = 64;

type Metal = {
  /** The sheet with the finest grain, and the metres it spans along and across the piece. */ sheet: Parameters<typeof closeSlice>[0]; span: readonly [number, number];
  /** How deep its relief is, and that of the scratches. */ grain: number; score: number;
  /** How much lighter and darker, and the larger streaks' share of it. */ tone: number; streaks: number;
  /** Close by: how rough, by how much that changes with the wear, how much of a metal. */ rough: number; swing: number; metal: number;
  /** Where hands and other things have rubbed it: colour, and how much. */ worn: number; bright: number;
};
/** By the finish's name. Painted steel has a program of its own; the others share one, and these numbers tell them apart. */
export const metals: Readonly<Record<string, Metal>> = {
  // Grains, flakes and pits. No shine at all.
  Rust: { sheet: "mineral", span: [.09, .09], grain: .85, score: .35, tone: .95, streaks: .5, rough: .97, swing: .02, metal: 0, worn: 0xa5653c, bright: .10 },
  // Drawn along its length.
  Steel: { sheet: "metal", span: [.7, .035], grain: .20, score: .07, tone: .16, streaks: .10, rough: .36, swing: .26, metal: .55, worn: 0xc9cdcf, bright: .45 },
  // Cast: a skin of sand, and bright where it is rubbed.
  Iron: { sheet: "mineral", span: [.075, .075], grain: .42, score: .20, tone: .42, streaks: .20, rough: .50, swing: .22, metal: .35, worn: 0x8d8a86, bright: .60 },
  // Fine scratches every way, dark in what nobody touches.
  "Old brass": { sheet: "metal", span: [.11, .11], grain: .22, score: .20, tone: .55, streaks: .45, rough: .32, swing: .34, metal: .62, worn: 0xd9a75a, bright: .65 },
};
/** Wood under a satin varnish. `span`: of the pores, along the grain and across it; the boards' figure and the rings of a cut end go by it. */
export const woods: Readonly<Record<string, Metal>> = {
  // Coarse, open pores.
  Oak: { sheet: "wood", span: [.20, .128], grain: .34, score: .16, tone: .62, streaks: .75, rough: .43, swing: .16, metal: 0, worn: 0xa88657, bright: .70 },
  // Darker, finer and calmer.
  Walnut: { sheet: "wood", span: [.17, .088], grain: .20, score: .09, tone: .46, streaks: .55, rough: .38, swing: .12, metal: 0, worn: 0x75533b, bright: .62 },
};
/** `span`: its threads are as wide as those of the finish's own tile, which stays where these are too small to see. `worn`: its colour without that tile. */
export const cloths: Readonly<Record<string, Metal>> = {
  Cloth: { sheet: "cloth", span: [.108, .108], grain: .60, score: .10, tone: .62, streaks: .10, rough: 1, swing: 0, metal: 0, worn: 0x687a74, bright: 1.3 },
};
const paint = "Painted steel";
const isWood = (finish: string) => Object.hasOwn(woods, finish);
export const isFineThing = (finish: string) => finish === paint || [metals, woods, cloths].some((all) => Object.hasOwn(all, finish));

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

type Shaped = { id: number; finish: string; shape?: string; width: number; height: number; depth: number; edits?: readonly (readonly [string, ...unknown[]])[] };
/** A plain board: a box, its edges cut, leaned or turned, but nothing carved. */
const isBoard = (p: Shaped) => p.shape === "Box" && !!(p.edits ?? []).every(([what, n]) => what === "Chamfer" || what === "Move" || (what === "Mesh" && n === 8));
/** Rings of a cut end lie round a middle that is near it, and in another place for each piece. */
const heart = (s: readonly number[]) => [(.5 - s[0]!) * .1, .04 + s[1]! * .08] as const;
/**
 * A board's faces in metres, the first along its own length also where it leans, and the third -1 on its two cut ends. `fineRim`: how
 * far each corner is from the four edges of its face. That changes evenly over a flat face, so every point between has it right.
 */
function board(g: T.BufferGeometry, size: readonly number[], cut: boolean, shift: readonly number[]) {
  const at = g.attributes.position!, index = g.index!.array, count = at.count, uv = new Float32Array(3 * count), rim = new Float32Array(4 * count);
  const corner = (i: number) => new T.Vector3(at.getX(i) * size[0]!, at.getY(i) * size[1]!, at.getZ(i) * size[2]!);
  // Two triangles that share a side are one face, its corners in their order round it.
  const faces: number[][] = [];
  for (let i = 0; i < index.length; i += 3) {
    const one = [index[i]!, index[i + 1]!, index[i + 2]!], two = i + 3 < index.length ? [index[i + 3]!, index[i + 4]!, index[i + 5]!] : [];
    const fourth = two.filter((k) => !one.includes(k)), alone = one.findIndex((k) => !two.includes(k));
    if (fourth.length !== 1) { faces.push(one); continue; }
    faces.push([one[alone]!, one[(alone + 1) % 3]!, fourth[0]!, one[(alone + 2) % 3]!]);
    i += 3;
  }
  const sides = faces.map((face) => face.map((k, j) => corner(face[(j + 1) % face.length]!).sub(corner(k))));
  const long = sides.flat().reduce((best, v) => (v.lengthSq() > best.lengthSq() * 1.0001 ? v : best)).clone().normalize();
  faces.forEach((face, f) => {
    const all = sides[f]!, way = all[0]!.clone().cross(all[1]!).normalize(), end = Math.abs(way.dot(long)) > .7;
    const u = end ? all.reduce((a, b) => (b.lengthSq() > a.lengthSq() * 1.0001 ? b : a)).clone().normalize() : long.clone().addScaledVector(way, -long.dot(way)).normalize(), v = way.clone().cross(u);
    const most = Math.max(...way.toArray().map(Math.abs)), bevel = cut && most < .94, [x, y] = end && !bevel ? heart(shift) : shift;
    for (const k of face) {
      const here = corner(k);
      uv.set([here.dot(u) + x!, here.dot(v) + y!, bevel ? 1 : end ? -1 : 0], 3 * k);
      if (!bevel && face.length === 4) face.forEach((from, j) => { rim[4 * k + j] = Math.max(0, here.clone().sub(corner(from)).cross(all[j]!).length() / Math.max(1e-6, all[j]!.length())); });
    }
  });
  g.setAttribute("fineRim", new T.BufferAttribute(rim, 4));
  return g.setAttribute("fineUV", new T.BufferAttribute(uv, 3));
}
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
  const wood = isWood(p.finish), length = size.indexOf(Math.max(...size));
  if (wood && g.index && isBoard(p)) return board(g, size, cut, shift);
  const corner = (v: T.Vector3, i: number) => v.set(at.getX(i) * size[0]!, at.getY(i) * size[1]!, at.getZ(i) * size[2]!);
  for (let i = 0; i < index.length; i += 3) {
    corner(a, index[i]!); corner(b, index[i + 1]!); corner(c, index[i + 2]!);
    const way = b.sub(a).cross(c.sub(a)).normalize().toArray().map(Math.abs);
    // Of two equal ones always the same, or half a face would turn.
    const axis = [0, 1, 2].reduce((best, k) => (way[k]! > way[best]! + 1e-4 ? k : best), 0);
    let u = (axis + 1) % 3, v = (axis + 2) % 3;
    if (long ? size[u]! < size[v]! : u === 1 || v === 0) [u, v] = [v, u];
    const bevel = cut && way[axis]! < .94 && way[axis]! > .5 ? 1 : 0, end = wood && !bevel && axis === length, [x, y] = end ? heart(shift) : shift;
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
      out[3 * to] = a.getComponent(u) + x!; out[3 * to + 1] = a.getComponent(v) + y!; out[3 * to + 2] = end ? -1 : bevel;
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
  // Something turned or carved has no edges that are known here.
  if (wood) g.setAttribute("fineRim", new T.BufferAttribute(new Float32Array(4 * (count + from.length)).fill(1), 4));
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
// The sheets' level comes from the largest step from one point of the picture to the next, as the chip takes it for them by itself.
vec4 thingSheet(vec2 at,float slice,float level){return (textureLod(fineSheet,vec3(at,slice),level)-128./255.)*(255./127.);}
`;

/** The room in what shines: the light on the wall that the mirrored ray meets. One read. Paint and metal are never so even that a corner between two walls shows as a line. */
const mirror = `
#ifdef FG_PLACE
vec3 thingRoom(vec3 p,vec3 way){
  if(fgPlaceRoom<0)return vec3(0.);
  vec3 low=fgPlaceRow(0,fgPlaceRoom).xyz,high=fgPlaceRow(1,fgPlaceRoom).xyz;
  vec4 cells=fgPlaceRow(2,fgPlaceRoom);
  vec3 at=clamp(p,low+.01,high-.01),up=step(0.,way),away=(mix(low,high,up)-at)/(way+mix(vec3(-1e-4),vec3(1e-4),up));
  float least=min(away.x,min(away.y,away.z)),side=least==away.x?up.x:least==away.y?2.+up.y:4.+up.z;
  vec3 hit=clamp((at+way*least-low)/(high-low)*cells.xyz,vec3(.5),cells.xyz-.5)+fgPlaceRow(3,fgPlaceRoom).xyz;
  // The air just in front of that wall, as light falls there on what faces this way.
  vec4 seen=textureLod(fgPlaceSky,(hit+vec3(0.,0.,side*cells.z))/fgPlaceDeep,0.);
  // As light as cast concrete, which is what stands round it.
  return fgPlaceOpen(seen.rgb)*mix(1.,fgPlaceLamp(fgPlaceRoom).w,seen.a)*vec3(.30,.285,.25);
}
#endif
`;

/** Metres to where the last of it is gone. A blur of the paint's tile is as small from there as the walls' own. */
const reach = 2.3;
const start = () => `
  #include <normal_fragment_maps>
  vec2 thingDx=dFdx(stockUV.xy),thingDy=dFdy(stockUV.xy);
  vec3 thingSx=dFdx(-vViewPosition),thingSy=dFdy(-vViewPosition);
  float thingFar=length(vViewPosition),thingPixel=max(length(thingDx),length(thingDy));
  /*edge*/
  thingNear=${nearFade("fineRange","thingFar",`min(fineRange.x,${reach.toFixed(1)})`)}*fineStrength*step(1e-9,thingPixel);
  if(thingNear>0.){
    // Only the edge is drawn from further off than two steps, without a read, and the finest grain only within one. What is read is read
    // in one go: the chip fetches it side by side then.
    float mid=1.-smoothstep(1.,1.7,thingFar),close=1.-smoothstep(.55,1.,thingFar),level=log2(max(thingPixel,1e-7)*256.);
    vec4 worn=vec4(0.),grain=vec4(0.),grit=vec4(0.);
    /*read*/
    vec3 rx=cross(thingSy,normal),ry=cross(normal,thingSx),grad=vec3(0.);
    float det=dot(thingSx,rx);
    vec2 slope;
`;
/** The sheets' reads by distance. */
const reads = (far: string, near: string) => `if(close>0.){${far}${near}worn*=mid;grit*=mid;grain*=close;}
    else if(mid>0.){${far}worn*=mid;grit*=mid;}`;
const wornRead = "worn=thingSheet(stockUV.xy*2.,2.,level+1.);";
const finish = `
    grad+=dot(slope,thingDx)*rx+dot(slope,thingDy)*ry;
    normal=normalize(normal-thingNear*sign(det)*grad/max(abs(det),1.e-10));
  }
`;
/** Bare metal and rust. */
const bare = () => start().replace("/*edge*/", "").replace("/*read*/", "vec2 span=1./thingGrain.yz;\n    " + reads(wornRead, "grain=thingSheet(stockUV.xy*span,thingGrain.x,log2(max(length(thingDx*span),length(thingDy*span))*256.));")) + `
    slope=grain.rg*thingGrain.w+worn.rg*thingMore.x;
    // Rubbed bright on its edges, and here and there on its faces.
    float rubbed=clamp(thingWorn.w*(smoothstep(-.25,.35,worn.b*.5+grain.b)*stockUV.z+thingMore.y*smoothstep(.12,.5,worn.b)),0.,1.);
    diffuseColor.rgb*=mix(1.,max(.2,1.+thingLight.x*(grain.b+worn.b*thingMore.y)),thingNear);
    diffuseColor.rgb=mix(diffuseColor.rgb,thingWorn.rgb,rubbed*thingNear);
    float dull=clamp(thingLight.y-thingLight.z*(worn.a*thingMore.y+grain.a*.5+rubbed*.4),.16,1.);
    roughnessFactor=mix(roughnessFactor,dull,thingNear);
    metalnessFactor=mix(metalnessFactor,mix(thingLight.w,min(1.,thingLight.w*1.4),rubbed),thingNear);
    thingShine=thingLight.w>0.?1.:0.;
` + finish;

const sheetAt = (into: string, slice: string, by: string) => `${into}=thingSheet(stockUV.xy*${by},${slice},log2(max(length(thingDx*${by}),length(thingDy*${by}))*256.));`;
/** Wood, for both kinds. Where hands and years have taken the varnish: long patches along the grain. And how far it is to an edge. */
const woodPars = `
varying vec4 thingRim;
float thingPatch(vec2 p){return sin(p.x*9.+2.*sin(p.y*31.))*sin(p.y*37.+1.7*sin(p.x*7.));}
// How far the varnish is gone from an edge: here a lot, there not at all, and torn along the grain. Where the grain is too small to see it ends softly.
float thingEdgeGone(float grit,float pixel,float sharp){
  float at=min(min(thingRim.x,thingRim.y),min(thingRim.z,thingRim.w)),wide=.0022+.0022*sin(stockUV.x*39.+3.*sin(stockUV.x*13.+stockUV.y*5.))+.009*grit,soft=max(mix(.0042,.0009,sharp),.7*pixel);
  return thingWorn.w*smoothstep(-soft,soft,wide-at);
}
// A cut end: rings, darker, for it drinks more of the varnish.
float thingEnd(float grit,float warp,float pixel){
  float every=thingGrain.z*.027,ring=.5+.5*cos(6.2832*(length(stockUV.xy)+warp)/every);
  return .74*(1.+thingLight.x*.6*grit)*(1.-.5*ring*ring*ring*(1.-smoothstep(.25,.5,pixel/every)));
}
`;
const wooden = () => start().replace("/*edge*/", "").replace("/*read*/", `bool ends=stockUV.z<-.5;
    vec2 board=ends?vec2(2.):vec2(.2,.3)/thingGrain.yz,pores=ends?vec2(9.):1./thingGrain.yz;
    ` + reads(sheetAt("worn", "ends?1.:0.", "board"), sheetAt("grain", `ends?${closeSlice("mineral")}.:thingGrain.x`, "pores"))) + `
    slope=grain.rg*thingGrain.w+worn.rg*thingMore.x;
    float tone=ends?thingEnd(grain.b,worn.b*.002,thingPixel):max(.2,1.+thingLight.x*(grain.b+worn.b*thingMore.y));
    // Its edges have lost the varnish and are lighter. So have places on its faces, but there the wood is only dull.
    float rubbed=thingEdgeGone(worn.b*.5+grain.b*.5,thingPixel,close),spot=ends?0.:smoothstep(.35,.85,thingPatch(stockUV.xy)+worn.b*.9);
    vec3 look=mix(diffuseColor.rgb*tone*(1.+.10*spot),thingWorn.rgb*(1.+.7*thingLight.x*grain.b),rubbed);
    diffuseColor.rgb=mix(diffuseColor.rgb,look,thingNear);
    float gone=ends?1.:max(spot,rubbed);
    roughnessFactor=mix(roughnessFactor,clamp(thingLight.y-thingLight.z*(grain.a+worn.a*.5)+.36*gone,.2,1.),thingNear);
    thingShine=1.-gone;
` + finish;

/** Cloth, for both kinds. Soft waves a hand wide: how they lean. And the fuzz, which takes light where one looks along it. */
const clothPars = `
vec2 thingFolds(vec2 p){
  vec2 k=vec2(47.,17.),l=vec2(-21.,58.),w=vec2(dot(p,k),dot(p,l));
  w+=1.3*sin(w.yx*.61+vec2(0.,2.));
  return cos(w.x)*k*.0014+cos(w.y)*l*.0010;
}
vec3 thingFuzz(vec3 look,vec3 n,vec3 eye,float thread,float much){
  float rim=1.-min(1.,abs(dot(n,normalize(eye))));
  return look+(look*.9+.035)*rim*rim*rim*max(0.,1.+thread)*much;
}
`;
/** Its own colour, as light or dark as this copy of the thing is. */
const yarn = `vec3 yarn=diffuse*thingWorn.rgb;
    float seen=1.-smoothstep(.0004,.0008,thingPixel);
    #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
      yarn*=vColor.rgb;
    #endif`;
const woven = () => start().replace("/*edge*/", "").replace("/*read*/", "vec2 threads=1./thingGrain.yz;\n    " + reads(sheetAt("worn", "1.", "2."), sheetAt("grain", "thingGrain.x", "threads"))) + `
    ${yarn}
    slope=grain.rg*thingGrain.w+thingFolds(stockUV.xy);
    // Darker between the threads, and a little faded here and there.
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,yarn,seen)*max(.2,1.+thingLight.x*grain.b+thingMore.y*worn.b),thingNear);
    roughnessFactor=mix(roughnessFactor,1.,thingNear);
` + finish.replace("\n  }\n", "\n    diffuseColor.rgb=thingFuzz(diffuseColor.rgb,normal,vViewPosition,grain.b,thingWorn.w*thingNear);\n  }\n");

function painted(layer: FinishLayer) {
  const [steel, rust] = edges(layer), masked = layer.layers!.flatMap((l, i) => (!l.off && l.mask && !l.mask[3] ? [i] : [])), ground = layer.layers!.findIndex((l) => !l.off && !l.mask);
  const v3 = (n: readonly number[]) => `vec3(${n.map(f).join(",")})`;
  return start().replace("/*edge*/", `
  // How far inside the bare steel and inside the rust, in steps of the recipe's own masks.
  vec2 gate=(vec2(diffuseColor.a,texelRoughness.a)-128./255.)*${f(held)},gx=dFdx(gate),gy=dFdy(gate);`).replace("/*read*/", "const mat2 turn=mat2(.8,.6,-.6,.8);\n    " + reads(`${wornRead}grit=thingSheet(stockUV.xy*6.1,${closeSlice("mineral")}.,level+2.61);`,
    `grain=thingSheet(turn*stockUV.xy*${f(1 / closeSpan)},${closeSlice("metal")}.,level+${f(Math.log2(1 / closeSpan))});grain.rg=grain.rg*turn;`)) + `
    vec3 look=diffuseColor.rgb;
    float film=1.,rusty=0.,open=0.;
    slope=grain.rg*.13+worn.rg*.07;
    const vec2 band=vec2(${f(steel.band)},${f(rust.band)});
    // Most of a door is whole paint, as far from any edge as the tile's own blur reaches. All that follows is left out there.
    if(any(greaterThan(gate,-.5*band-.02*mid)) || stockUV.z>0.){
      // The same in metres, and a ragged edge as flakes leave it.
      const vec2 metres=vec2(${f(steep(steel))},${f(steep(rust))});
      float ragged=max(grit.b,-.3)*.020+worn.a*.0015;
      vec2 inside=gate*metres+vec2(ragged,ragged*.85);
      // Knocked off on the bevels.
      inside.x=max(inside.x,stockUV.z*(grit.b+.03)*.012-(1.-stockUV.z));
      vec2 aa=max(vec2(.00025),.6*thingPixel+.6*(abs(gx)+abs(gy))*metres),cut=smoothstep(-aa,aa,inside);
      float ends=max(inside.x,inside.y);
      rusty=cut.y;open=cut.x*(1.-cut.y);film=1.-rusty-open;
      // Orange peel and hair scratches in the paint, grains and pits in the rust.
      slope=grain.rg*film*.13+grit.rg*(open*.25+rusty*.85)+worn.rg*(film*.07+open*.15+rusty*.25);
      // The paint stands out by its own thickness.
      float wide=max(.0004,thingPixel),lip=max(0.,1.-ends*ends/(3.*wide*wide));
      vec2 rise=inside.x>inside.y?vec2(gx.x,gy.x)*metres.x:vec2(gx.y,gy.y)*metres.y;
      grad-=.00016/wide*lip*lip*(rise.x*rx+rise.y*ry);
      // What the tile has here, taken out, and the same three colours put in again with a sharp edge: from afar it is the same.
      const vec2 cover=vec2(${f(steel.cover)},${f(rust.cover)});
      vec2 had=smoothstep(-.5*band,.5*band,gate)*cover,has=cut*cover;
      had.x*=1.-had.y;has.x*=1.-has.y;
      vec2 more=has-had;
      const vec3 ground=${v3(middle(layer, ground))};
      look=max(vec3(.004),look+(${v3(middle(layer, masked[0]!))}-ground)*more.x+(${v3(middle(layer, masked[1]!))}-ground)*more.y);
      // A light line of primer round what has come off.
      float skirt=.0003+.0022*clamp(.35+worn.a*.9+grit.a*1.6,0.,1.),primer=film*smoothstep(-skirt-aa.x,-skirt*.5,ends);
      look=mix(look,vec3(.19,.176,.145),primer*.5);
      // Fresh rust is lighter and more orange than old, and it is freshest where it still creeps on.
      look*=mix(vec3(1.),vec3(1.52,1.09,.71),rusty*max(smoothstep(-.12,.4,worn.b*.7+grit.b*.9),.8-smoothstep(.0005,.006,inside.y)));
    }
    // Below rust the wet has carried some of it down the paint.
    if(film*mid>.1){
      float above=textureLod(roughnessMap,vRoughnessMapUv+vec2(worn.g*.006,.03),0.).a-128./255.;
      if(above>-.02){
        float up=abs(dot(normal,viewMatrix[1].xyz));
        float run=film*smoothstep(-.02,.10,above)*smoothstep(-.30,.25,worn.b+grit.b*.4)*max(0.,1.-2.*up);
        look=mix(look,look*vec3(1.05,.62,.40),run*.7*mid);
      }
    }
    look*=.94*max(.2,1.+film*(grain.b*.2+worn.b*.07+grit.b*.05)+open*(grit.b*.5+worn.b*.25)+rusty*(grit.b*1.05+worn.b*.3));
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
  float thingGlow=thingShine*thingNear*(1.-smoothstep(1.,1.9,length(vViewPosition)));
  if(thingGlow>0.){
    float rim=1.-saturate(dot(geometryNormal,geometryViewDir)),r=material.roughness;
    // Paint mirrors at a slant only. Metal always does.
    vec3 part=mix(vec3(.03),diffuseColor.rgb*1.6+.04,metalnessFactor);
    part=(part+(1.-part)*rim*rim*rim*(1.-r)*(1.-.5*r))*thingGlow;
    float strong=max(part.r,max(part.g,part.b))-.045*thingGlow;
    if(strong>0.){
      vec3 way=mat3(fgRoomInverse)*(vec4(reflect(-geometryViewDir,geometryNormal),0.)*viewMatrix).xyz;
      // Grows from nothing, so that no line shows where it begins.
      reflectedLight.directSpecular+=thingRoom(fgRoomP,way)*part*min(1.,strong*14.);
    }
  }
  #endif
`;

// ---- the kind for a headset

/** Metres from one point of the picture to the next: the sheet is gone where half a millimetre is less than that shows, the paint's edge
 *  only where the tile's own blur is as small. By the picture, not by the distance, so that it holds for any headset and for a slant. */
const sheetPixel = [.0007, .001], edgePixel = [.0016, .0024];
const leanPars = `
varying vec3 stockUV;
uniform highp sampler2DArray fineSheet;
uniform vec2 fineRange;
uniform float fineStrength;
uniform vec4 thingGrain,thingLight,thingWorn;
vec4 thingSheet(vec2 at,float slice,float level){return (textureLod(fineSheet,vec3(at,slice),level)-128./255.)*(255./127.);}
`;
/** One read of a thing's tile where three.js makes five: how metallic it is lies in it as well, and its relief is told from its neighbours in the picture. */
const oneRead = `
float metalnessFactor=metalness;
#ifdef USE_METALNESSMAP
  metalnessFactor*=texelRoughness.b;
#endif
`;
const leanStart = `
  vec2 thingDx=dFdx(stockUV.xy),thingDy=dFdy(stockUV.xy),thingRise=vec2(0.),slope=vec2(0.);
  vec3 thingSx=dFdx(-vViewPosition),thingSy=dFdy(-vViewPosition);
  float thingPixel=max(length(thingDx),length(thingDy)),thingAll=fineRange.y*fineStrength*step(1e-9,thingPixel);
  float thingNear=(1.-smoothstep(${f(sheetPixel[0]!)},${f(sheetPixel[1]!)},thingPixel))*thingAll;
`;
/** One frame for the tile's relief, the sheet's and the edge's. */
const leanTilt = (gate = "thingNear") => `
  #ifdef USE_BUMPMAP
    thingRise+=bumpScale*vec2(dFdx(texelRoughness.r),dFdy(texelRoughness.r));
  #else
    if(${gate}>0.)
  #endif
  {
    float wide=inversesqrt(max(1e-14,dot(thingSx,thingSx))),tall=inversesqrt(max(1e-14,dot(thingSy,thingSy)));
    thingRise+=vec2(dot(slope,thingDx)*wide,dot(slope,thingDy)*tall);
    vec3 rx=cross(thingSy*tall,normal),ry=cross(normal,thingSx*wide);
    float det=dot(thingSx*wide,rx);
    normal=normalize(abs(det)*normal-sign(det)*(thingRise.x*rx+thingRise.y*ry));
  }
`;
const leanBare = () => leanStart + `
  if(thingNear>0.){
    vec2 span=1./thingGrain.yz;
    vec4 grain=thingSheet(stockUV.xy*span,thingGrain.x,log2(max(length(thingDx*span),length(thingDy*span))*256.));
    slope=grain.rg*thingGrain.w*thingNear;
    float rubbed=clamp(thingWorn.w*smoothstep(-.25,.35,grain.b)*stockUV.z,0.,1.);
    diffuseColor.rgb*=mix(1.,max(.2,1.+thingLight.x*grain.b),thingNear);
    diffuseColor.rgb=mix(diffuseColor.rgb,thingWorn.rgb,rubbed*thingNear);
    roughnessFactor=mix(roughnessFactor,clamp(thingLight.y-thingLight.z*(grain.a*.5+rubbed*.4),.16,1.),thingNear);
  }
` + leanTilt();
/** How much of what needs no sheet is there: edges, patches and folds are large, and stay further off. */
const leanEdge = (pixel = "sqrt(length(thingDx)*length(thingDy))") => `
  float thingEdge=(1.-smoothstep(${f(edgePixel[0]!)},${f(edgePixel[1]!)},${pixel}))*thingAll;
`;
const leanWooden = () => leanStart + leanEdge() + `
  if(thingEdge>0.){
    bool ends=stockUV.z<-.5;
    vec4 grain=vec4(0.);
    if(thingNear>0.){
      vec2 pores=ends?vec2(9.):1./thingGrain.yz;
      ${sheetAt("grain", `ends?${closeSlice("mineral")}.:thingGrain.x`, "pores")}
      grain*=thingNear;
    }
    slope=grain.rg*thingGrain.w;
    float tone=ends?thingEnd(grain.b,0.,thingPixel):max(.2,1.+thingLight.x*grain.b);
    float rubbed=thingEdgeGone(grain.b*.7,thingPixel,thingNear),spot=ends?0.:smoothstep(.35,.85,thingPatch(stockUV.xy)+grain.b*.4),gone=ends?1.:max(spot,rubbed);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*tone*(1.+.10*spot),thingWorn.rgb*(1.+.7*thingLight.x*grain.b),rubbed),thingEdge);
    roughnessFactor=mix(roughnessFactor,clamp(thingLight.y-thingLight.z*grain.a+.36*gone,.2,1.),thingEdge);
  }
` + leanTilt("thingEdge");
/** A blanket is made of flat pieces, each at a slant of its own: how far it is goes evenly over them, or they would show. */
const leanWoven = () => leanStart + leanEdge("length(dFdx(vViewPosition.xy/vViewPosition.z))*length(vViewPosition)") + `
  float thread=0.;
  if(thingEdge>0.){
    vec4 grain=vec4(0.);
    if(thingNear>0.){
      vec2 threads=1./thingGrain.yz;
      ${sheetAt("grain", "thingGrain.x", "threads")}
      grain*=thingNear;
    }
    thread=grain.b;
    ${yarn}
    slope=grain.rg*thingGrain.w+thingFolds(stockUV.xy)*thingEdge;
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,yarn,seen)*max(.2,1.+thingLight.x*thread),thingEdge);
    roughnessFactor=mix(roughnessFactor,1.,thingEdge);
  }
` + leanTilt("thingEdge") + `
  if(thingEdge>0.)diffuseColor.rgb=thingFuzz(diffuseColor.rgb,normal,vViewPosition,thread,thingWorn.w*thingEdge);
`;
function leanPainted(layer: FinishLayer) {
  const [steel, rust] = edges(layer), masked = layer.layers!.flatMap((l, i) => (!l.off && l.mask && !l.mask[3] ? [i] : [])), ground = layer.layers!.findIndex((l) => !l.off && !l.mask);
  const v3 = (n: readonly number[]) => `vec3(${n.map(f).join(",")})`;
  return leanStart + `
  vec2 gate=(vec2(diffuseColor.a,texelRoughness.a)-128./255.)*${f(held)},gx=dFdx(gate),gy=dFdy(gate);
  float thingEdge=(1.-smoothstep(${f(edgePixel[0]!)},${f(edgePixel[1]!)},sqrt(length(thingDx)*length(thingDy))))*thingAll;
  if(thingEdge>0.){
    const vec2 band=vec2(${f(steel.band)},${f(rust.band)});
    vec3 look=diffuseColor.rgb;
    float film=1.,rusty=0.,open=0.,deep=max(gate.x+.5*band.x,gate.y+.5*band.y)+.02;
    bool worn=deep>0.||stockUV.z>0.;
    // One read: pits and flakes along the edges and in the rust, hair scratches in whole paint. Where one takes over from the other, neither tilts.
    vec4 grit=vec4(0.);
    if(thingNear>0.){
      const mat2 turn=mat2(.8,.6,-.6,.8);
      grit=worn?thingSheet(stockUV.xy*6.1,${closeSlice("mineral")}.,log2(thingPixel*256.*6.1)):thingSheet(turn*stockUV.xy*${f(1 / closeSpan)},${closeSlice("metal")}.,log2(thingPixel*256.*${f(1 / closeSpan)}));
      grit*=thingNear;
      if(!worn)grit.rg=grit.rg*turn;
    }
    float whole=smoothstep(0.,.03,abs(deep));
    slope=grit.rg*.16*whole;
    if(worn){
      const vec2 metres=vec2(${f(steep(steel))},${f(steep(rust))});
      float ragged=max(grit.b,-.3)*.020;
      vec2 inside=gate*metres+vec2(ragged,ragged*.85);
      inside.x=max(inside.x,stockUV.z*(grit.b+.03)*.012-(1.-stockUV.z));
      vec2 aa=max(vec2(.00025),.6*thingPixel+.6*(abs(gx)+abs(gy))*metres),cut=smoothstep(-aa,aa,inside);
      float ends=max(inside.x,inside.y);
      rusty=cut.y;open=cut.x*(1.-cut.y);film=1.-rusty-open;
      slope=grit.rg*(film*whole*.13+open*.25+rusty*.85);
      float wide=max(.0004,thingPixel),lip=max(0.,1.-ends*ends/(3.*wide*wide));
      vec2 rise=inside.x>inside.y?vec2(gx.x,gy.x)*metres.x:vec2(gx.y,gy.y)*metres.y;
      thingRise-=.00016/wide*lip*lip*thingEdge*rise/vec2(max(1e-7,length(thingSx)),max(1e-7,length(thingSy)));
      const vec2 cover=vec2(${f(steel.cover)},${f(rust.cover)});
      vec2 had=smoothstep(-.5*band,.5*band,gate)*cover,has=cut*cover;
      had.x*=1.-had.y;has.x*=1.-has.y;
      vec2 more=has-had;
      const vec3 ground=${v3(middle(layer, ground))};
      look=max(vec3(.004),look+(${v3(middle(layer, masked[0]!))}-ground)*more.x+(${v3(middle(layer, masked[1]!))}-ground)*more.y);
      float skirt=.0003+.0022*clamp(.35+grit.a*1.6,0.,1.);
      look=mix(look,vec3(.19,.176,.145),.5*thingNear*film*smoothstep(-skirt-aa.x,-skirt*.5,ends));
      look*=mix(vec3(1.),vec3(1.52,1.09,.71),rusty*max(smoothstep(-.12,.4,grit.b*1.3),.8-smoothstep(.0005,.006,inside.y)));
    }
    look*=.94*max(.2,1.+grit.b*(film*whole*(worn?.05:.2)+open*.5+rusty*1.05));
    diffuseColor.rgb=mix(diffuseColor.rgb,look,thingEdge);
    roughnessFactor=mix(roughnessFactor,clamp(film*(.27-grit.a*whole*.12)+open*.46+rusty*.98,.14,1.),thingEdge);
    metalnessFactor=mix(metalnessFactor,open*.25,thingEdge);
  }
` + leanTilt();
}

/** For the finishes above, and nothing for any other: what the program of such a material carries beside its own, once it is asked to
 *  (light-programs.ts). Without that it is the very program it was. `kind`: the short one for a headset, or the full one. */
export function thingDetail(sheets: Pick<FineWalls["uniforms"], "fineSheet" | "fineStrength">, range: T.Vector2, material: T.MeshStandardMaterial, recipe: () => FinishLayer | undefined, kind: { thingsLean: boolean } = { thingsLean: false }) {
  const { name } = material;
  if (!isFineThing(name)) return;
  const layer = name === paint ? recipe() : undefined, wood = isWood(name), cloth = Object.hasOwn(cloths, name), m = metals[name] ?? woods[name] ?? cloths[name] ?? metals.Steel!, worn = new T.Color(m.worn);
  if (name === paint && (!layer || !material.map || !material.roughnessMap)) return;
  const part = layer ? "paint" as const : wood ? "wood" as const : cloth ? "cloth" as const : "metal" as const, more = wood ? woodPars : cloth ? clothPars : "", own = {
    fineSheet: sheets.fineSheet, fineStrength: sheets.fineStrength, fineRange: { value: range },
    thingGrain: { value: new T.Vector4(closeSlice(m.sheet), m.span[0], m.span[1], m.grain) },
    thingLight: { value: new T.Vector4(m.tone, m.rough, m.swing, m.metal) },
    thingWorn: { value: new T.Vector4(worn.r, worn.g, worn.b, m.bright) },
    thingMore: { value: new T.Vector2(m.score, m.streaks) },
  };
  const compile = material.onBeforeCompile;
  // By itself a material is named by its hook's text, which changes here.
  if (material.customProgramCacheKey === T.Material.prototype.customProgramCacheKey) { const name = material.customProgramCacheKey(); material.customProgramCacheKey = () => name; }
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    // Also to the program without it: three can hand the last list on after a switch.
    Object.assign(shader.uniforms, own);
    if (!carries(shader, part)) return;
    shader.vertexShader = "attribute vec3 fineUV;\nvarying vec3 stockUV;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nstockUV=fineUV;");
    if (wood) shader.vertexShader = "attribute vec4 fineRim;\nvarying vec4 thingRim;\n" + shader.vertexShader.replace("stockUV=fineUV;", "stockUV=fineUV;thingRim=fineRim;");
    if (kind.thingsLean) {
      shader.fragmentShader = leanPars + more + shader.fragmentShader
        .replace("#include <metalnessmap_fragment>", oneRead)
        .replace("#include <normal_fragment_maps>", layer ? leanPainted(layer) : wood ? leanWooden() : cloth ? leanWoven() : leanBare());
      return;
    }
    shader.fragmentShader = pars + more + shader.fragmentShader
      .replace("#include <normal_fragment_maps>", layer ? painted(layer) : wood ? wooden() : cloth ? woven() : bare());
    // Cloth mirrors nothing.
    if (!cloth) shader.fragmentShader = shader.fragmentShader.replace("void main() {", mirror + "void main() {").replace("#include <lights_fragment_end>", shine);
  };
  return part;
}
