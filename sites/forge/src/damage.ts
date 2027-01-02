// Damage on the walls of a room, drawn: see damage-shapes.ts for what it is made of. One mesh for all broken places, one lid
// for them, one thin film for dust and dirt round about, and one flat version of all of it for afar. Four draws at most, however
// many there are, and each draws only the places that are near enough, or far enough, and can be seen (`frame`).
//
// It takes the room's light just as the wall beside it does, so that no seam shows, and shades itself from each lamp by how
// high its own edges stand in that direction. Within three metres the depth is let go smoothly, and past that it is flat paint in the wall's own light.
import * as T from "three";
import { quality } from "./quality-trials.js";
import { DamageWindow } from "./damage-window.js";
declare const __guardCull: boolean;
import { BEFORE_GROUND } from "./before-ground.js";
import type { CoatingShader } from "./coating-shader.js";
import { closeSlice, closeSpan, type CloseSheet } from "./close-tiles.js";
import { damageShape, looks, sectors, type Damage, type Shape } from "./damage-shapes.js";
import { carries } from "./light-programs.js";
import { reflectionGLSL } from "./local-reflection.js";
import { roomShares, roomWay } from "./room-light.js";
import { CloseUp } from "./surface-close.js";

const V = T.Vector3;
/** The face's own axes in the world: to the right, up and out, as seen by somebody in front of it. */
export function faceAxes(normal: readonly [number, number, number], turn = 0) {
  const out = new V(...normal).normalize(), up = Math.abs(out.y) > .9 ? new V(0, 0, -out.y) : new V(0, 1, 0), right = new V().crossVectors(up, out).normalize();
  up.crossVectors(out, right);
  const c = Math.cos(turn), s = Math.sin(turn);
  return { right: right.clone().multiplyScalar(c).addScaledVector(up, s), up: up.clone().multiplyScalar(c).addScaledVector(right, -s), out };
}

type Lists = { position: number[]; normal: number[]; wall: number[]; lift: number[]; tone: number[]; look: number[]; rimA: number[]; rimB: number[]; index: number[]; lid: number[]; lidIndex: number[]; stain: number[]; stainTone: number[]; stainIndex: number[]; item: number[]; far: Pick<Lists, "position" | "normal" | "wall" | "lift" | "tone" | "look" | "index" | "item">; places: Place[] };
/** Which triangles are one place's, as a first number and a count in each list, and the disc on the wall that holds it. */
export type Place = { middle: T.Vector3; out: T.Vector3; radius: number; index: Run; lid: Run; stain: Run; far: Run };
type Run = readonly [from: number, count: number];
export function damageLists(list: readonly Damage[], shapes: readonly Shape[] = list.map(damageShape)): Lists {
  const out: Lists = { position: [], normal: [], wall: [], lift: [], tone: [], look: [], rimA: [], rimB: [], index: [], lid: [], lidIndex: [], stain: [], stainTone: [], stainIndex: [], item: [], far: { position: [], normal: [], wall: [], lift: [], tone: [], look: [], index: [], item: [] }, places: [] };
  const p = new V(), a = new V(), b = new V(), c = new V(), n = new V();
  for (const [k, d] of list.entries()) {
    const s = shapes[k]!, x = faceAxes(d.normal, d.turn), base = out.lift.length, lids = out.lid.length / 3, stains = out.stain.length / 3, first = [out.index.length, out.lidIndex.length, out.stainIndex.length, out.far.index.length] as const;
    const place = (u: number, v: number, off = 0) => p.set(...d.at).addScaledVector(x.right, u).addScaledVector(x.up, v).addScaledVector(x.out, off);
    for (let i = 0; i < s.lift.length; i++) {
      const u = s.flat[2 * i]!, v = s.flat[2 * i + 1]!, [e, f, g] = s.normal.slice(3 * i, 3 * i + 3) as [number, number, number];
      out.position.push(...place(u, v).toArray());
      out.normal.push(...n.set(0, 0, 0).addScaledVector(x.right, e).addScaledVector(x.up, f).addScaledVector(x.out, g).normalize().toArray());
      out.wall.push(...x.out.toArray());
      out.lift.push(s.lift[i]!); out.item.push(k);
      out.tone.push(...s.tone.slice(4 * i, 4 * i + 4));
      out.look.push(u, v, s.look[2 * i]!, s.look[2 * i + 1]!);
      out.rimA.push(...s.rim.slice(sectors * i, sectors * i + 4)); out.rimB.push(...s.rim.slice(sectors * i + 4, sectors * i + 8));
    }
    const at = (i: number, q: T.Vector3) => q.set(s.flat[2 * i]!, s.flat[2 * i + 1]!, s.lift[i]!);
    for (let i = 0; i < s.index.length; i += 3) {
      const [j, k, l] = s.index.slice(i, i + 3) as [number, number, number];
      at(j, a); at(k, b); at(l, c);
      n.crossVectors(b.sub(a), c.sub(a));
      if (n.length() < 1e-12) continue;
      // Whichever way it was put together, its front looks out of the wall. One that stands straight up looks where its light says.
      const facing = Math.abs(n.z) > .03 * n.length() ? n.z : [j, k, l].reduce((sum, m) => sum + n.x * s.normal[3 * m]! + n.y * s.normal[3 * m + 1]! + n.z * s.normal[3 * m + 2]!, 0);
      out.index.push(base + j, base + (facing < 0 ? l : k), base + (facing < 0 ? k : l));
    }
    for (let i = 0; i < s.lid.length; i += 2) out.lid.push(...place(s.lid[i]!, s.lid[i + 1]!).toArray());
    for (const i of s.lidIndex) out.lidIndex.push(lids + i);
    for (let i = 0; i < s.stain.length; i += 2) out.stain.push(...place(s.stain[i]!, s.stain[i + 1]!, .0004).toArray());
    out.stainTone.push(...s.stainTone);
    for (const i of s.stainIndex) out.stainIndex.push(stains + i);
    const f = out.far, corner = (u: number, v: number, lift: number, tone: readonly number[], look: number, gloss: number) => {
      f.position.push(...place(u, v).toArray()); f.normal.push(...x.out.toArray()); f.wall.push(...x.out.toArray());
      f.lift.push(lift); f.tone.push(...tone); f.look.push(u, v, look, gloss); f.item.push(k);
    };
    const flats = f.lift.length;
    s.far.lift.forEach((lift, i) => corner(s.far.flat[2 * i]!, s.far.flat[2 * i + 1]!, lift, s.far.tone.slice(4 * i, 4 * i + 4), s.far.look[2 * i]!, s.far.look[2 * i + 1]!));
    for (const i of s.far.index) f.index.push(flats + i);
    for (const area of s.far.areas) {
      const at0 = f.lift.length, all = [area.outline, ...area.holes].map((ring) => ring.map(([u, v]) => new T.Vector2(u, v)));
      for (const q of all.flat()) corner(q.x, q.y, 0, area.tone, area.look, 0);
      for (const [j, l, m] of T.ShapeUtils.triangulateShape(all[0]!, all.slice(1)) as [number, number, number][]) f.index.push(at0 + j, at0 + l, at0 + m);
    }
    const run = (which: number, now: number): Run => [first[which]!, now - first[which]!];
    let radius = 0;
    for (let i = 0; i < s.lift.length; i++) radius = Math.max(radius, Math.hypot(s.flat[2 * i]!, s.flat[2 * i + 1]!));
    out.places.push({ middle: new V(...d.at), out: x.out, radius, index: run(0, out.index.length), lid: run(1, out.lidIndex.length), stain: run(2, out.stainIndex.length), far: run(3, f.index.length) });
  }
  return out;
}

const slices: Record<keyof typeof looks, CloseSheet> = { broken: "broken", brick: "brick", mortar: "mineral", steel: "metal", tile: "metal", dark: "mineral" };
const sliceOf = `float[${Object.keys(looks).length}](${(Object.keys(looks) as (keyof typeof looks)[]).map((k) => closeSlice(slices[k]) + ".").join(",")})`;

// Flat damage has a zero-height rim in every direction. Keep its shadow blend
// through the transition, without passing eight zeros or looking up the angle.
const varyings = (far: boolean) => `
varying vec4 vDmgTone,vDmgLook${far ? "" : ",vDmgRimA,vDmgRimB"};varying float vDmgAmount;flat varying float vDmgGone;flat varying int vDmgKind;flat varying vec3 vDmgFace;
`;
const vertexPars = (far: boolean, places: number) => varyings(far) + `
attribute vec3 dmgWall;attribute float dmgLift,dmgItem;attribute vec4 dmgTone,dmgLook${far ? "" : ",dmgRimA,dmgRimB"};
uniform vec4 dmgDepth;uniform float dmgGone[${places}];
`;
const fragmentPars = (far: boolean) => varyings(far) + `
uniform highp sampler2DArray fineSheet;
uniform float dmgJoints;
uniform vec4 dmgDepth;
vec2 dmgSlope=vec2(0.);
float dmgGloss=0.;
vec3 dmgPaint=vec3(1.);
// How much of a lamp gets past the edges round about. way: to the lamp, in view space. facing: its height over the wall.
float dmgSeen(vec3 way,float facing){
  ${far ? "float high=0.;" : `float rim[8]=float[8](vDmgRimA.x,vDmgRimA.y,vDmgRimA.z,vDmgRimA.w,vDmgRimB.x,vDmgRimB.y,vDmgRimB.z,vDmgRimB.w);
  float a=mod(atan(dot(way,closeB),dot(way,closeA))*${(4 / Math.PI).toFixed(6)}+8.,8.);
  int i=int(a)%8,j=(i+1)%8;
  float high=mix(rim[i],rim[j],fract(a));`}
  return mix(1.,smoothstep(high-.10,high+.10,facing),vDmgAmount);
}
`;

const close1 = (1 / closeSpan).toFixed(4);
const surface = `
  // On its way from the true shape to the flat one, a pixel shows one or the other, more and more of them the flat one.
  if(vDmgGone>0. && vDmgGone<1.){
    float dice=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
    if((dice<vDmgGone)!=FAR)discard;
  }
  vec3 dmgSx=dFdx(-vViewPosition),dmgSy=dFdy(-vViewPosition);
  vec2 dmgPx=dFdx(vDmgLook.xy),dmgPy=dFdy(vDmgLook.xy);
  float dmgFar=length(vViewPosition),dmgDot=max(length(dmgPx),length(dmgPy));
  closeFace=normalize(vDmgFace);
  {
    // The face's own axes. On a steep edge the slopes of the flat coordinates on the screen say nothing, so by the wall.
    vec3 rx=cross(dmgSy,closeFace),ry=cross(closeFace,dmgSx);
    float det=dot(dmgSx,rx);
    if(abs(det)>1e-14){closeA=(rx*dmgPx.x+ry*dmgPy.x)/det;closeB=(rx*dmgPx.y+ry*dmgPy.y)/det;}
    closeA-=closeFace*dot(closeA,closeFace);closeB-=closeFace*dot(closeB,closeFace);
    closeA/=max(length(closeA),1e-5);closeB/=max(length(closeB),1e-5);
  }
  closeLean=1.-smoothstep(dmgDepth.y,dmgDepth.z,dmgFar);
  diffuseColor.rgb=vDmgTone.rgb*vDmgTone.a;
  vec2 dmgAt=vDmgLook.xy;
  dmgGloss=vDmgLook.z;
  if(vDmgKind==${looks.brick}){
    vec3 v=vViewPosition/dmgFar;
    float up=max(dot(v,closeFace),.08);
    vec2 s=-vec2(dot(v,closeA),dot(v,closeB))/up;
    vec4 wall=closeBricks(dmgAt,s*dmgJoints*vDmgAmount*smoothstep(.08,.3,up),dmgSlope${quality.materials ? ",dmgFar,dmgPx,dmgPy" : ""});
    ${CloseUp.depthScale ? "dmgSlope*=1.+(closeParts.w-1.)*dmgJoints*vDmgAmount;" : ""}
    dmgAt=wall.xy;
    float joint=wall.z;
    vec4 id=closeHash(vec2(wall.w,floor(wall.w*.013)));
    vec3 fired=mix(mix(vec3(.175,.072,.047),vec3(.225,.112,.075),id.x),vec3(.085,.050,.042),smoothstep(.62,1.,id.y));
    // The side of a brick, down in the joint, lies in its own shade.
    float side=joint*(1.-joint)*4.;
    diffuseColor.rgb*=mix(fired*(.82+.4*id.z),vec3(.150,.132,.106),joint)*(1.-.45*side);
    // Render that stayed behind on some bricks and in the joints.
    float left=texture(fineSheet,vec3(dmgAt*1.7+id.xy,1.)).b+texture(fineSheet,vec3(dmgAt*4.1,1.)).b*.5;
    if(closeSheets)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.26,.215)*vDmgTone.a,.10+.62*smoothstep(.70,.93,left+.10*id.w));
    ${CloseUp.depthScale ? "if(dmgJoints>0. && closeParts.w>=2.)diffuseColor.rgb*=closeJointLight(.009*joint*dmgJoints*vDmgAmount);" : ""}
  }
  // The torn face between two depths stands so steeply that its place on the wall hardly changes from top to bottom, and a picture laid on
  // by that place would be drawn out in stripes. It is folded up flat instead, by how deep it is and which way it looks.
  if(vDmgKind==${looks.broken}){
    vec2 looksTo=vec2(dot(vNormal,closeA),dot(vNormal,closeB));
    float steep=length(looksTo)/max(length(vNormal),1e-4);
    dmgAt-=looksTo/max(length(looksTo),1e-4)*vDmgLook.w*smoothstep(.55,.8,steep);
    dmgPx=dFdx(dmgAt);dmgPy=dFdy(dmgAt);
    dmgDot=max(length(dmgPx),length(dmgPy));
  }
  if(closeSheets){
    float layer=${sliceOf}[vDmgKind];
    float fine=1.-smoothstep(1.6,3.,dmgFar),near=1.-smoothstep(.0008,.0024,dmgDot);
    if(vDmgKind==${looks.tile})fine=near=0.;
    if(fine>0.){
      vec4 m=(textureGrad(fineSheet,vec3(dmgAt*2.,vDmgKind==${looks.steel}?2.:1.),dmgPx*2.,dmgPy*2.)-128./255.)*(255./127.);
      diffuseColor.rgb*=max(.3,1.+m.b*.55*fine);dmgSlope+=m.rg*.6*fine;
    }
    if(near>0.){
      vec4 m=(textureGrad(fineSheet,vec3(dmgAt*${close1},layer),dmgPx*${close1},dmgPy*${close1})-128./255.)*(255./127.)*near;
      diffuseColor.rgb*=max(.25,1.+m.b*(vDmgKind==${looks.broken}?1.05:.75));dmgSlope+=m.rg*(vDmgKind==${looks.broken}?1.5:1.);
    }
  }
  // Lit as if it were the wall, and its own colour laid on afterwards. Else a strong lamp would bleach red brick to pink.
  dmgPaint=diffuseColor.rgb/.36;
  diffuseColor.rgb=vec3(.36);
`;

// What follows brings things nearer in depth alone; they stay where they are in the picture. Drawn at the share k of its distance, a point
// keeps its place, and only the constant part of its depth changes: it is divided by k. So that is added to every corner alike. A corner
// behind the eye mustn't be left out. Whoever stands at a wall has some of it behind them, and with one corner of a triangle where it was,
// all of the triangle has the wrong depth: the evening light on the tiles went out along straight lines as the head moved.
/**
 * Light that is laid over a room's walls afterwards (light-pool.ts) lies exactly on them, where the lid is too, and under tiles. This
 * puts it a centimetre nearer in depth alone, and by the same share of the distance as the tiles: it then falls on both, and stays where
 * it was in the picture. Without the share the tiles caught up with it three metres away, and it flickered on them.
 */
export function overDamage(m: T.ShaderMaterial) {
  const end = "gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);";
  if (!m.vertexShader.includes(end) || m.userData.overDamage) return;
  m.userData.overDamage = true;
  // The eye's distance from the piece's plane is the same at all of its corners. No nearer than half the way, for an eye that is all but in
  // the wall, and none of it from behind.
  const out = "vec3 up=mat3(modelViewMatrix)*normal;float eye=-dot(up,(modelViewMatrix*vec4(position,1.)).xyz);" +
    "float over=eye>0.?min(.5,.01*dot(up,up)/eye):0.;gl_Position.z+=projectionMatrix[3][2]*(1./((1.-over)*.9993)-1.);";
  m.vertexShader = m.vertexShader.replace(end, end + `{${out}}`);
  m.needsUpdate = true;
}

/**
 * Puts a vertex a hair nearer to the eye in depth alone, a share of its distance: a quarter of a millimetre at half a metre for .0005. An
 * offset of the polygon by itself can come to nothing for somebody who looks at a wall exactly straight on, and the wall then won over the lid.
 */
const nearer = (share: number, more = "") => `gl_Position.z+=projectionMatrix[3][2]*(1./(${(1 - share).toFixed(5)}${more})-1.);`;
/**
 * Three metres away all of a broken place lies flat in one plane, also a torn edge and the bricks it reaches over. So what lies deeper
 * comes a little less near, and the edge stays in front: .2 mm at three metres. All of it stays nearer than the wall, and under the dust.
 */
const inOrder = "-clamp(dmgLift,-.04,0.)*.01";
const lidMaterial = () => {
  const m = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n" + nearer(.0005)); };
  m.customProgramCacheKey = () => "forge-damage-lid";
  return m;
};

/** The shapes, worked out beside the page: a third of a second of work that nobody should have to stand still for. */
export function shapesBeside(list: readonly Damage[]) {
  return new Promise<Shape[]>((done, fail) => {
    const worker = new Worker(new URL("./material-worker.js", document.baseURI), { type: "module" });
    const end = () => worker.terminate();
    worker.onerror = (e) => { e.preventDefault(); end(); fail(Error("The damage could not be worked out.")); };
    worker.onmessage = ({ data }: MessageEvent<Shape[]>) => { end(); done(data); };
    worker.postMessage({ damage: list });
  });
}

/** Three ways to see the same damage: with its depth, painted flat, or not at all. */
export const damageModes = ["shapes", "flat", "off"] as const;
export type DamageMode = (typeof damageModes)[number];

export class RoomDamage {
  readonly group = new T.Group();
  readonly uniforms = {
    /** How much depth, then the metres from the eye at which it starts to go and is gone. */
    dmgDepth: { value: new T.Vector4(1, 1.8, 3, 0) },
    /** Depth of the joints between the bricks, worked out for each pixel. */
    dmgJoints: { value: 1 },
    dmgShine: { value: 1 },
    /** For each place: 0 is the true shape, 1 the flat one. */
    dmgGone: { value: [] as number[] },
  };
  /** All there are. What is drawn of them now: `drawn`. */
  readonly triangles: { broken: number; lid: number; stain: number; far: number };
  readonly places: readonly Place[];
  private how: DamageMode = "shapes";
  private readonly meshes: Record<"index" | "lid" | "stain" | "far", { mesh: T.Mesh; all: Uint32Array; window?: DamageWindow }>;
  /** Metres from a place's edge at which its depth is gone, and at which the flat version has wholly taken over. */
  range: [flat: number, far: number] = [3, 3.6];
  constructor(readonly list: readonly Damage[], coat: CoatingShader, shapes?: readonly Shape[]) {
    const all = damageLists(list, shapes), set = (g: T.BufferGeometry, name: string, values: number[], size: number) => g.setAttribute(name, new T.Float32BufferAttribute(values, size));
    const shape = (from: Lists["far"] | Lists) => {
      const g = new T.BufferGeometry();
      set(g, "position", from.position, 3); set(g, "normal", from.normal, 3); set(g, "dmgWall", from.wall, 3); set(g, "dmgLift", from.lift, 1); set(g, "dmgItem", from.item, 1);
      set(g, "dmgTone", from.tone, 4); set(g, "dmgLook", from.look, 4);
      if ("rimA" in from) { set(g, "dmgRimA", from.rimA, 4); set(g, "dmgRimB", from.rimB, 4); }
      return g;
    };
    const g = shape(all);
    const lidShape = new T.BufferGeometry();
    set(lidShape, "position", all.lid, 3);
    const film = new T.BufferGeometry();
    set(film, "position", all.stain, 3); set(film, "tone", all.stainTone, 3);
    this.triangles = { broken: all.index.length / 3, lid: all.lidIndex.length / 3, stain: all.stainIndex.length / 3, far: all.far.index.length / 3 };
    this.places = all.places;
    this.uniforms.dmgGone.value = all.places.map(() => 0);
    const broken = new T.Mesh(g, this.material(coat, false)), far = new T.Mesh(shape(all.far), this.material(coat, true)), lid = new T.Mesh(lidShape, lidMaterial());
    const stain = new T.Mesh(film, this.film(coat));
    // What is broken first, then the lid over it, and only then the wall, which finds the place taken.
    broken.renderOrder = far.renderOrder = BEFORE_GROUND - .2; lid.renderOrder = BEFORE_GROUND - .1; stain.renderOrder = 1;
    broken.receiveShadow = far.receiveShadow = true;
    broken.name = "forge-damage"; far.name = "forge-damage-far"; lid.name = "forge-damage-lid"; stain.name = "forge-damage-dust";
    const kept = (mesh: T.Mesh, index: number[], kind: keyof typeof this.meshes) => {
      const all = new Uint32Array(index), own = new T.BufferAttribute(all.slice(), 1).setUsage(T.DynamicDrawUsage);
      mesh.geometry.setIndex(own); mesh.geometry.setDrawRange(0, 0); mesh.geometry.computeBoundingSphere();
      mesh.raycast = () => {}; mesh.userData.nswpNoHit = true;
      // They lie in a wall, which throws its shadow for them.
      mesh.userData.nswpNoLampShadow = true;
      this.group.add(mesh);
      const window = kind === "index" || (typeof __guardCull !== "undefined" && __guardCull)
        ? new DamageWindow(mesh, this.places, kind, all, kind === "index") : undefined;
      return { mesh, all, window };
    };
    this.meshes = { index: kept(broken, all.index, "index"), lid: kept(lid, all.lidIndex, "lid"), stain: kept(stain, all.stainIndex, "stain"), far: kept(far, all.far.index, "far") };
    this.group.name = "forge-room-damage";
  }
  get mode() { return this.how; }
  set mode(how: DamageMode) { this.how = how; this.group.visible = how !== "off"; this.uniforms.dmgDepth.value.x = how === "shapes" ? 1 : 0; }

  private readonly way = new V();
  private shown = "";
  /** How many triangles are drawn, of all kinds. */
  get drawn() { return this.group.visible ? Object.values(this.meshes).reduce((n, { mesh }) => n + mesh.geometry.drawRange.count / 3, 0) : 0; }
  /** Once a frame. `eye` in the metres of the world's model. `seen`: whether a ball there can be seen at all. */
  frame(eye: T.Vector3, seen: (middle: T.Vector3, radius: number) => boolean = () => true) {
    if (this.how === "off") return;
    const [flat, far] = this.range, gone = this.uniforms.dmgGone.value, want = { index: "", lid: "", stain: "", far: "" };
    this.places.forEach((p, k) => {
      const off = this.way.subVectors(eye, p.middle), up = off.dot(p.out), along = Math.sqrt(Math.max(0, off.lengthSq() - up * up));
      const away = Math.hypot(up, Math.max(0, along - p.radius)), t = Math.min(1, Math.max(0, (away - flat) / (far - flat)));
      gone[k] = t * t * (3 - 2 * t);
      const here = seen(p.middle, p.radius + .1);
      want.stain += +here; want.index += +(here && t < 1); want.far += +(here && t > 0);
      // Once all of a place is flat, nothing lies behind the wall that needs a hole in it.
      want.lid += +(here && t <= 0);
    });
    const now = Object.values(want).join();
    if (now === this.shown) return;
    this.shown = now;
    for (const kind of ["index", "lid", "stain", "far"] as const) {
      const { mesh, all, window } = this.meshes[kind], own = mesh.geometry.index!, to = own.array as Uint32Array;
      let n = 0;
      window?.reset();
      this.places.forEach((p, k) => {
        const [from, count] = p[kind];
        if (!count || want[kind][k] !== "1") return;
        window?.add(k,n);
        to.set(all.subarray(from, from + count), n);
        n += count;
      });
      mesh.geometry.setDrawRange(0, n);
      mesh.visible = n > 0;
      own.clearUpdateRanges(); own.addUpdateRange(0, n); own.needsUpdate = n > 0;
    }
  }

  private material(coat: CoatingShader, far: boolean) {
    const m = new T.MeshLambertMaterial({ side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 }), fine = coat.fine!;
    m.customProgramCacheKey = () => "forge-damage" + (far ? "-far" : "") + this.places.length;
    m.onBeforeCompile = (shader) => {
      coat.shade.bind(shader, undefined, "traced");
      const probe = coat.reflection;
      Object.assign(shader.uniforms, fine.uniforms, fine.close.uniforms, probe?.uniforms, this.uniforms);
      const from = "roomP=position;\n       contactP=position+normal*.32;";
      if (!shader.vertexShader.includes(from)) throw Error("The shade's place on a surface has changed.");
      shader.vertexShader = vertexPars(far, this.places.length) + shader.vertexShader
        .replace("#include <project_vertex>", "#include <project_vertex>\n" + nearer(.0007, inOrder))
        .replace(from, `roomP=position+dmgWall*max(0.,dmgLift);contactP=roomP+dmgWall*.32;${roomShares(roomWay(shader)) && carries(shader, "rooms") ? "fgSharePlane(position,dmgWall);" : ""}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vDmgAmount=dmgDepth.x*(1.-smoothstep(dmgDepth.y,dmgDepth.z,distance((modelMatrix*vec4(position,1.)).xyz,cameraPosition)));
          transformed+=dmgWall*(dmgLift<0.?dmgLift*vDmgAmount:dmgLift);
          vDmgTone=dmgTone;${far ? "" : "vDmgRimA=dmgRimA;vDmgRimB=dmgRimB;"}vDmgLook=vec4(dmgLook.xyw,dmgLift*vDmgAmount);vDmgKind=int(dmgLook.z+.5);vDmgFace=normalMatrix*dmgWall;vDmgGone=dmgGone[int(dmgItem+.5)];`);
      shader.fragmentShader = `#define FG_DAMAGE\n#define FAR ${far}\n` + CloseUp.pars + fragmentPars(far) + (probe ? reflectionGLSL + "\nuniform float dmgShine;\n" : "") + shader.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\n" + surface)
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal=normalize(normal-dmgSlope.x*closeA-dmgSlope.y*closeB);");
      fine.close.lean(shader);
      if (probe) shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
        if(dmgGloss>0.){
          vec3 v=normalize(vViewPosition);
          float edge=1.-clamp(dot(v,normal),0.,1.),mirror=dmgGloss*dmgShine*(.10+.90*edge*edge*edge*edge);
          vec3 seen=localReflection(vViewPosition,normal,.06,outgoingLight,outgoingLight);
          outgoingLight=mix(outgoingLight,seen,mirror);
          #ifdef FG_PLACE
          // With the light finished ahead of time: the room's main lamp, where it reaches the wall.
          if(fgPlaceHit){
            vec4 lamp=fgPlaceLamp(fgPlaceRoom);
            vec3 way=normalize(mat3(viewMatrix)*transpose(mat3(fgRoomInverse))*(lamp.xyz-fgRoomP));
            float shine=pow(max(0.,dot(normal,normalize(way+v))),2600.)*smoothstep(.05,.3,fgPlacePart);
            outgoingLight+=(1.-min(outgoingLight,vec3(1.)))*(1.-exp(-shine*lamp.w*2.))*dmgGloss*dmgShine;
          }
          #elif NUM_POINT_LIGHTS > 0
          // Only where the wall itself gets light: a lamp round the corner makes no glint.
          vec3 glint=vec3(0.);
          float lit=smoothstep(.01,.09,dot(reflectedLight.directDiffuse,vec3(.333)));
          for(int i=0;i<NUM_POINT_LIGHTS;i++){
            vec3 way=pointLights[i].position-geometryPosition;
            float away=length(way);
            vec3 half1=normalize(way/away+v);
            float shine=pow(max(0.,dot(normal,half1)),2600.);
            glint+=pointLights[i].color*(getDistanceAttenuation(away,pointLights[i].distance,pointLights[i].decay)*shine);
          }
          // Light on light runs up to white instead of being cut off there.
          outgoingLight+=(1.-min(outgoingLight,vec3(1.)))*(1.-exp(-glint*.35))*lit*dmgGloss*dmgShine;
          #endif
        }
        #include <opaque_fragment>`);
    };
    // It carries the light in rooms whenever the wall round it does.
    return coat.shade.programs.own(m, "rooms", "probes", "noMirrors", "cheapClose");
  }

  /** Dust and dirt round about: twice what is there, times this. Half is nothing. In the picture's own numbers, not in light. */
  private film(coat: CoatingShader) {
    const fine = coat.fine!;
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.SrcColorFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      uniforms: { fineSheet: fine.uniforms.fineSheet, closeSheets: fine.close.uniforms.closeSheets },
      vertexShader: "attribute vec3 tone;varying vec3 vTone,vAt;void main(){vTone=tone;vAt=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);" + nearer(.001) + "}",
      fragmentShader: `uniform highp sampler2DArray fineSheet;uniform bool closeSheets;varying vec3 vTone,vAt;
void main(){
  vec3 tone=vTone-.5;
  if(closeSheets)tone*=1.+5.*(texture(fineSheet,vec3(vAt.xy+vAt.zy*vec2(1.,.3),1.)*vec3(2.3,2.3,1.)).b-.5);
  gl_FragColor=vec4(.5+tone,1.);
}`,
    });
  }
  dispose() { this.group.removeFromParent(); for (const { mesh: m } of Object.values(this.meshes)) { m.geometry.dispose(); (m.material as T.Material).dispose(); } }
}
