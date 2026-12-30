/**
 * The holes that bullets leave: each lies on the very shape it struck, round an edge or a pipe as well, and has real depth.
 *
 * - **Its ground** is cut from the triangles of what was struck, as it is drawn (`cutGround`): those within its reach that
 *   face the shot and hang together with the one that was hit. So it goes on round a slat's edge, and never into the air.
 * - **Its depth** is worked out in the shader: what is broken out is a shape of its own in the space round the hit, and
 *   the look goes on from the surface till it meets the end of that. No picture is needed. From 1.8 m on the depth goes,
 *   and past 3 m it is flat paint of the same colors.
 * - **Its light** is that of the place. It is a lit material like any other of the world's, so whatever lights those
 *   lights it: the world's own lamps, or a world that lights its materials its own way.
 *
 * All of them are one draw. Nothing is saved or sent: everybody cuts their own from the same hit.
 */
import * as THREE from "three";
import { trianglesNearInTurns } from "./first-shape.js";

/** At most this many, the oldest going first. Of one of them: corners and triangles. And ms a picture for cutting them. */
export const HOLES = { most: 32, corners: 192, triangles: 128, ms: 0.5 } as const;
/** What a hole is broken into. The numbers are the shader's. */
export const HOLE_KINDS = { concrete: 0, metal: 1, wood: 2, ground: 3 } as const;
export type HoleKind = keyof typeof HOLE_KINDS;
/** How wide each is, in meters from its middle to its rim, and how far the dust round it reaches, times that. */
export const HOLE_SIZE: Record<HoleKind, { rim: number; dust: number }> = {
  concrete: { rim: 0.035, dust: 2.4 },
  metal: { rim: 0.017, dust: 2.6 },
  wood: { rim: 0.02, dust: 2.2 },
  ground: { rim: 0.05, dust: 2 },
};

/** The ground of one hole, in the space of its hit: x and y along the face, z out of it, in meters. */
export interface HoleGround {
  /** Three numbers a corner. */
  at: number[];
  normal: number[];
  index: number[];
  /** How far from the hit it is all there, in meters: what is painted on it runs out before that. */
  whole: number;
}

const cutA = new THREE.Vector3();
const cutB = new THREE.Vector3();
const cutC = new THREE.Vector3();
const cutFace = new THREE.Vector3();
const cutBack = new THREE.Matrix4();
/** Two pieces hang together that come this near each other, meters. */
const TOUCH = 0.001;
/** Of how many triangles about a hit its ground is made, at most. Two in three of them lie outside: they are looked for in a larger box. */
const MOST_NEAR = 600;

/** A flat piece cut to the part within `reach` of the middle, along each of the three ways. */
function clipToReach(points: number[], reach: number): number[] {
  let from = points;
  // Nearly every piece of a fine shape lies in it whole.
  let whole = true;
  for (let k = 0; k < points.length && whole; k++) whole = Math.abs(points[k]!) <= reach;
  if (whole) return points;
  for (let axis = 0; axis < 3 && from.length; axis++) for (const side of [1, -1]) {
    const to: number[] = [];
    const n = from.length / 3;
    for (let i = 0; i < n; i++) {
      const a = i * 3;
      const b = ((i + 1) % n) * 3;
      const da = reach - side * from[a + axis]!;
      const db = reach - side * from[b + axis]!;
      if (da >= 0) to.push(from[a]!, from[a + 1]!, from[a + 2]!);
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db);
        for (let k = 0; k < 3; k++) to.push(from[a + k]! + (from[b + k]! - from[a + k]!) * t);
      }
    }
    from = to;
    if (from.length < 9) return [];
  }
  return from;
}

/** How far a place is from a flat piece, squared. */
function awayFrom(x: number, y: number, z: number, piece: number[], face: readonly [number, number, number]): number {
  const n = piece.length / 3;
  const off = (x - piece[0]!) * face[0] + (y - piece[1]!) * face[1] + (z - piece[2]!) * face[2];
  let inside = true;
  let least = Infinity;
  for (let i = 0; i < n; i++) {
    const a = i * 3;
    const b = ((i + 1) % n) * 3;
    const [ex, ey, ez] = [piece[b]! - piece[a]!, piece[b + 1]! - piece[a + 1]!, piece[b + 2]! - piece[a + 2]!];
    const [px, py, pz] = [x - piece[a]!, y - piece[a + 1]!, z - piece[a + 2]!];
    if ((ey * pz - ez * py) * face[0] + (ez * px - ex * pz) * face[1] + (ex * py - ey * px) * face[2] < 0) inside = false;
    const long = ex * ex + ey * ey + ez * ez;
    const t = long ? Math.min(1, Math.max(0, (px * ex + py * ey + pz * ez) / long)) : 0;
    least = Math.min(least, (px - ex * t) ** 2 + (py - ey * t) ** 2 + (pz - ez * t) ** 2);
  }
  return inside ? off * off : least;
}

interface CutPiece {
  points: number[];
  face: [number, number, number];
  /** From where to where it goes, along each of the three ways. */
  box: number[];
  /** How far from the hit, squared. */
  near: number;
}
/** Whether two pieces hang together: a corner of one lies on the other. */
function touches(a: CutPiece, b: CutPiece): boolean {
  for (let k = 0; k < 3; k++) if (a.box[k]! > b.box[k + 3]! || b.box[k]! > a.box[k + 3]!) return false;
  // Most share a corner.
  const [p1, p2] = [a.points, b.points];
  for (let i = 0; i < p1.length; i += 3) for (let k = 0; k < p2.length; k += 3) {
    if (Math.abs(p1[i]! - p2[k]!) < TOUCH / 2 && Math.abs(p1[i + 1]! - p2[k + 1]!) < TOUCH / 2 && Math.abs(p1[i + 2]! - p2[k + 2]!) < TOUCH / 2) return true;
  }
  for (const [p, q] of [[a, b], [b, a]] as const) {
    for (let k = 0; k < p.points.length; k += 3) if (awayFrom(p.points[k]!, p.points[k + 1]!, p.points[k + 2]!, q.points, q.face) < TOUCH * TOUCH) return true;
  }
  return false;
}

/** One flat piece, as wide as a hole reaches. */
const levelGround = (reach: number): HoleGround => ({ at: [-reach, -reach, 0, reach, -reach, 0, reach, reach, 0, -reach, reach, 0], normal: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], index: [0, 1, 2, 0, 2, 3], whole: reach });
/** Whether these are level to half a millimeter, and leave nothing out as far as a hole reaches. */
function isLevel(pieces: readonly CutPiece[], reach: number): boolean {
  let covered = 0;
  for (const { points, box } of pieces) {
    if (box[5]! > 0.0005 || box[2]! < -0.0005 - TOUCH) return false;
    for (let a = 0, n = points.length, b = n - 3; a < n; b = a, a += 3) covered += (points[b]! * points[a + 1]! - points[a]! * points[b + 1]!) / 2;
  }
  return Math.abs(covered / (4 * reach * reach) - 1) < 0.01;
}

/**
 * What a hole lies on: the part of a shape within `reach` of where it was struck, cut from its triangles as they are
 * drawn. `frame` is the hit's own space in the world (x and y along the face, z out of it), `way` where the shot went.
 */
export function cutGround(mesh: THREE.Mesh, matrixWorld: THREE.Matrix4, frame: THREE.Matrix4, reach: number, way: THREE.Vector3): HoleGround {
  const work = cutInTurns(mesh, matrixWorld, frame, reach, way, () => Infinity);
  let part = work.next();
  while (!part.done) part = work.next();
  return part.value;
}

function* cutInTurns(mesh: THREE.Mesh, matrixWorld: THREE.Matrix4, frame: THREE.Matrix4, reach: number, way: THREE.Vector3, until: () => number): Generator<void, HoleGround> {
  // Only these two scratch values survive a yield. Other shots can cut between turns.
  const cutTo = new THREE.Matrix4(), cutAt = new THREE.Vector3();
  const out: HoleGround = { at: [], normal: [], index: [], whole: reach };
  const { geometry } = mesh;
  const position = geometry.attributes.position;
  if (!position) return out;
  cutTo.copy(frame).invert();
  const along = cutAt.copy(way).transformDirection(cutTo).clone();
  cutTo.multiply(matrixWorld);
  cutBack.copy(cutTo).invert();
  cutAt.setFromMatrixPosition(cutBack);
  // How far that is in the shape's own space, which may be stretched.
  const e = cutBack.elements;
  const stretch = Math.sqrt(3) * Math.sqrt(Math.max(e[0]! ** 2 + e[1]! ** 2 + e[2]! ** 2, e[4]! ** 2 + e[5]! ** 2 + e[6]! ** 2, e[8]! ** 2 + e[9]! ** 2 + e[10]! ** 2));
  const turned = cutTo.determinant() < 0;
  const { index } = geometry;
  let pieces: CutPiece[] = [];
  const near: number[] = [];
  yield* trianglesNearInTurns(geometry, cutAt, reach * stretch, (first) => near.push(first), until);
  // So fine that looking at all of it would take too long: only what is nearer.
  for (let i = 0; near.length > MOST_NEAR && i < 4; i++) {
    reach *= Math.sqrt(MOST_NEAR / near.length) * 0.95;
    near.length = 0;
    yield* trianglesNearInTurns(geometry, cutAt, reach * stretch, (first) => near.push(first), until);
  }
  out.whole = reach;
  let examined = 0;
  for (const first of near) {
    if (++examined % 8 === 0 && performance.now() >= until()) yield;
    const corner = (k: number, to: THREE.Vector3) => to.fromBufferAttribute(position, index ? index.getX(first + k) : first + k).applyMatrix4(cutTo);
    corner(0, cutA);
    corner(turned ? 2 : 1, cutB);
    corner(turned ? 1 : 2, cutC);
    cutFace.crossVectors(cutB.sub(cutA), cutC.sub(cutA));
    const size = cutFace.length();
    if (size < 1e-12) continue;
    cutFace.divideScalar(size);
    // What looks away from the shot is the back of a thin thing, and keeps clean.
    if (cutFace.dot(along) > 0.2) continue;
    const points = clipToReach([cutA.x, cutA.y, cutA.z, cutA.x + cutB.x, cutA.y + cutB.y, cutA.z + cutB.z, cutA.x + cutC.x, cutA.y + cutC.y, cutA.z + cutC.z], reach);
    if (!points.length) continue;
    const face: [number, number, number] = [cutFace.x, cutFace.y, cutFace.z];
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let k = 0; k < points.length; k++) {
      const a = k % 3;
      box[a] = Math.min(box[a]!, points[k]! - TOUCH);
      box[a + 3] = Math.max(box[a + 3]!, points[k]!);
    }
    pieces.push({ points, face, box, near: awayFrom(0, 0, 0, points, face) });
  }
  // Many small pieces that are one flat face on every side: that face.
  if (pieces.length > 32 && isLevel(pieces, reach)) return levelGround(reach);
  pieces.sort((a, b) => a.near - b.near);
  // A shape finer than there is room for: no farther than what there may be of it.
  const most = HOLES.triangles * 2;
  if (pieces.length > most) {
    out.whole = Math.min(reach, Math.sqrt(pieces[most]!.near));
    pieces = pieces.slice(0, most);
  }
  const first = pieces.shift();
  if (!first || first.near > TOUCH * TOUCH * 4) return out;
  // From the one that was struck on to what touches it, and so on: the next slat behind the gap has nothing to do with it.
  const open = [first];
  while (open.length) {
    // The nearest of them next, so that what is left out for want of room is the farthest.
    let next = 0;
    for (let i = 1; i < open.length; i++) if (open[i]!.near < open[next]!.near) next = i;
    const [piece] = open.splice(next, 1) as [CutPiece];
    const { points, face } = piece;
    const base = out.at.length / 3;
    const n = points.length / 3;
    if (base + n > HOLES.corners || out.index.length / 3 + n - 2 > HOLES.triangles) {
      out.whole = Math.min(out.whole, Math.sqrt(piece.near));
      break;
    }
    for (let k = 0; k < points.length; k += 3) {
      out.at.push(points[k]!, points[k + 1]!, points[k + 2]!);
      out.normal.push(...face);
    }
    for (let k = 2; k < n; k++) out.index.push(base, base + k - 1, base + k);
    let kept = 0;
    for (let j = 0; j < pieces.length; j++) {
      if (++examined % 64 === 0 && performance.now() >= until()) yield;
      const other = pieces[j]!;
      if (touches(piece, other)) open.push(other);
      else pieces[kept++] = other;
    }
    pieces.length = kept;
  }
  return out;
}

const HOLE_COMMON = /* glsl */ `
varying vec3 vHoleAt;flat varying vec4 vHoleHow,vHoleTurn;
`;
/** From the space of the hit to the world. */
const HOLE_TURN = /* glsl */ `
vec3 holeTurned(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
`;
const linear = (hex: number): string => `vec3(${new THREE.Color(hex).toArray().map((n) => n.toFixed(4)).join(",")})`;
const holeShape = /* glsl */ `
float holeHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
/** Smooth and random, from -1 to 1. */
float holeNoise(vec2 p){
  vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);
  return 2.*mix(mix(holeHash(i),holeHash(i+vec2(1.,0.)),f.x),mix(holeHash(i+vec2(0.,1.)),holeHash(i+1.),f.x),f.y)-1.;
}
// vHoleHow: how wide to its rim in meters, its own number, what it is broken into, and how far from the hit its ground is all there.
/** Its own number once more, for its fine grain. */
float holeFine(){return vHoleHow.y*7.31+3.;}
float holeWide(vec2 p){
  float r=length(p);vec2 d=p/max(r,1e-6);
  int kind=int(vHoleHow.z+.5);
  float jag=kind==${HOLE_KINDS.metal}?.03:kind==${HOLE_KINDS.wood}?.2:.10;
  return vHoleHow.x*(1.+(kind==${HOLE_KINDS.metal}?.08:.20)*holeNoise(d*1.6+vHoleHow.y)+jag*holeNoise(d*(kind==${HOLE_KINDS.wood}?5.:3.4)+vHoleHow.y+19.));
}
/** Wood breaks out along its grain. */
vec2 holeAlong(vec2 p){return int(vHoleHow.z+.5)==${HOLE_KINDS.wood}?vec2(p.x*1.5,p.y*.62):p;}
/** How deep the dish is at its deepest, without the bore, and how wide the bore is. */
vec2 holeDeep(){
  int kind=int(vHoleHow.z+.5);
  return kind==${HOLE_KINDS.metal}?vec2(.0045,.0050):kind==${HOLE_KINDS.wood}?vec2(.0065,.0046):kind==${HOLE_KINDS.ground}?vec2(.02,0.):vec2(.009+.10*vHoleHow.x,.0052);
}
/** What is broken out there: how deep, in meters. q: 0 in the middle, 1 at the rim. */
float holeDish(vec2 at,out float q){
  vec2 p=holeAlong(at);
  q=length(p)/holeWide(p);
  if(q>=1.)return 0.;
  int kind=int(vHoleHow.z+.5);
  float deep=holeDeep().x,up=1.-q;
  if(kind==${HOLE_KINDS.metal})return .0004+(deep-.0004)*pow(up,1.4);
  if(kind==${HOLE_KINDS.wood})return .0012+(deep-.0012)*pow(up,.8)+.0016*holeNoise(vec2(at.x*420.,at.y*38.)+holeFine())*(1.-smoothstep(.8,1.,q));
  if(kind==${HOLE_KINDS.ground})return deep*up*up*(3.-2.*up)+.002*holeNoise(at*110.+holeFine())*(1.-smoothstep(.7,1.,q));
  return .0022+(deep-.0022)*pow(up,.75)+.0032*holeNoise(at*95.+holeFine())*(1.-smoothstep(.75,1.,q));
}
`;
const holeSurface = /* glsl */ `
vec3 holeNormal=vec3(0.),holePaint;float cover;
{
  float far=length(vViewPosition),amount=1.-smoothstep(1.8,3.,far),q;
  int kind=int(vHoleHow.z+.5);
  vec3 at=vHoleAt;
  vec2 deep=holeDeep();
  float dish=holeDish(at.xy,q),soft=clamp(fwidth(q),.02,.6),grain=1.-smoothstep(1.2,3.,far);
  // On a side of the thing, or on what stands beside it, it counts from the hit straight there.
  float round1=length(vec3(at.xy,at.z*1.2))/vHoleHow.x;
  if(at.z>.0015)q=max(q,round1);
  bool gone=q<1.&&at.z>-dish;
  float inside=1.-smoothstep(1.-soft,1.,q);
  if(at.z<-.0015)inside*=1.-smoothstep(.75,1.05,round1);
  float shut=0.,bore=0.;
  if(gone&&amount>0.){
    // On from the surface till the end of what is broken out.
    vec3 way=normalize(holeTurned(vec4(-vHoleTurn.xyz,vHoleTurn.w),(vec4(-vViewPosition,0.)*viewMatrix).xyz));
    float span=min((deep.x+.003)*amount/max(-way.z,.12),vHoleHow.x*1.6),t=0.,before=0.,u;
    for(int i=0;i<HOLE_STEPS;i++){
      before=t;t+=span/float(HOLE_STEPS);
      vec3 p=at+way*t;
      if(p.z<-holeDish(p.xy,u)*amount)break;
    }
    for(int i=0;i<3;i++){float half1=.5*(before+t);vec3 p=at+way*half1;if(p.z<-holeDish(p.xy,u)*amount)t=half1;else before=half1;}
    at+=way*t;
    dish=holeDish(at.xy,u);
    q=min(u,1.);
  }
  float r=length(at.xy);
  if(gone){
    const float e=.0012;float u;
    vec2 slope=vec2(holeDish(at.xy+vec2(e,0.),u)-holeDish(at.xy-vec2(e,0.),u),holeDish(at.xy+vec2(0.,e),u)-holeDish(at.xy-vec2(0.,e),u))/(2.*e);
    holeNormal=normalize(vec3(clamp(slope,-2.2,2.2)*mix(.35,1.,amount),1.));
    shut=clamp(dish/deep.x,0.,1.)*(kind==${HOLE_KINDS.metal}?.25:.42);
    bore=deep.y>0.?1.-smoothstep(deep.y*.92,deep.y*1.08+fwidth(r),r):0.;
  }
  vec3 stone=mix(mix(${linear(0x938c7e)},${linear(0xa19a8c)},.35+.35*holeNoise(at.xy*60.+holeFine())),${linear(0x6f675a)},.3+.3*holeNoise(at.xy*24.+vHoleHow.y));
  vec3 steel=mix(${linear(0xa7a9a8)},${linear(0x6a4128)},.45*smoothstep(.35,1.,q)*(.5+.5*holeNoise(at.xy*150.+holeFine())));
  vec3 timber=mix(${linear(0xc79f6b)},${linear(0x8d6438)},.4+.4*holeNoise(vec2(at.x*700.,at.y*45.)+holeFine()));
  vec3 soil=mix(${linear(0x4a3a2a)},${linear(0x6a553d)},.5+.5*holeNoise(at.xy*70.+holeFine()));
  holePaint=kind==${HOLE_KINDS.metal}?steel:kind==${HOLE_KINDS.wood}?timber:kind==${HOLE_KINDS.ground}?soil:stone;
  if(kind==${HOLE_KINDS.concrete})holePaint*=1.12-.12*(1.-smoothstep(.94,1.,q));
  if(grain>0.&&kind!=${HOLE_KINDS.metal})holePaint*=1.+grain*(.22*holeNoise(at.xy*420.+holeFine())+.16*holeNoise(at.xy*1100.+vHoleHow.y));
  holePaint*=(1.-.72*shut);
  holePaint=mix(holePaint,${linear(0x0b0a09)}*.3,bore);
  // Round about it: dust that settled, or paint that is scorched and gone dull.
  float dust=kind==${HOLE_KINDS.metal}?2.6:kind==${HOLE_KINDS.wood}?2.2:2.4,out1=round1*(1.+.18*holeNoise(vHoleAt.xy*40.+vHoleHow.y));
  float lies=(1.-smoothstep(.8,dust,out1))*(kind==${HOLE_KINDS.metal}?.34:kind==${HOLE_KINDS.wood}?.22:.30);
  vec3 powder=kind==${HOLE_KINDS.metal}?${linear(0x2b2521)}:kind==${HOLE_KINDS.wood}?${linear(0x3a2c1d)}:kind==${HOLE_KINDS.ground}?${linear(0x33281c)}:${linear(0xa19a8c)};
  // It runs out before its ground does, or the end of that would be seen.
  float ends=1.-smoothstep(.72,.98,length(vHoleAt)/vHoleHow.w);
  lies*=ends;inside*=ends;
  cover=inside+lies*(1.-inside);
  holePaint=mix(powder,holePaint,inside/max(cover,1e-4));
  diffuseColor.a=cover;
  if(cover<.004)discard;
  // Lit as if it were the wall, and its own color laid on afterwards: else a strong lamp bleaches it.
  diffuseColor.rgb=vec3(.36);
  holePaint/=.36;
}
`;

/** What they are drawn with. Not marked as see-through, or a world that lights solid things its own way would leave it out. */
export function holeMaterial(steps = 12): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  m.name = "nswp-bullet-holes";
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = "attribute vec3 holeAt;attribute vec4 holeHow,holeTurn;" + HOLE_COMMON + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvHoleAt=holeAt;vHoleHow=holeHow;vHoleTurn=holeTurn;");
    shader.fragmentShader = `#define HOLE_STEPS ${steps}\n` + HOLE_COMMON + HOLE_TURN + holeShape + shader.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + holeSurface)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif(holeNormal.z>0.)normal=normalize((viewMatrix*vec4(holeTurned(vHoleTurn,holeNormal),0.)).xyz);")
      .replace("#include <opaque_fragment>", "outgoingLight*=holePaint;\n#include <opaque_fragment>\n// Preserve the rim even when the room capture writes face depth here.\ngl_FragColor.a=cover;");
  };
  m.customProgramCacheKey = () => "nswp-bullet-holes-" + steps;
  return m;
}

/** What a hole is on, as it was when it was cut. Another shape there now, or none: it is cut again, or goes. */
interface HoleOn {
  mesh: THREE.Mesh;
  /** The copy of it, of many that are drawn together. */
  copy: THREE.Matrix4 | null;
  instance?: { index: number };
  shape: ReturnType<typeof shapeAt>;
  matrix: THREE.Matrix4;
  geometry: THREE.BufferGeometry;
}
interface Hole {
  on: HoleOn;
  /** The hit's own space, in the space of what was struck. */
  frame: THREE.Matrix4;
  way: THREE.Vector3;
  kind: HoleKind;
  size: number;
  seed: number;
  /** Which of them it is, from the first on: the later one lies on top. */
  nth: number;
  radius: number;
  work?: Generator<void, HoleGround>;
  retry?: number;
  missed?: ReturnType<typeof shapeAt>;
  /** As it was cut: three numbers a corner in the hit's own space, and which way the face looks. */
  ground: HoleGround | null;
  shown: boolean;
}

/** Buffer replacement can leave the version and count unchanged. */
export function shapeAt(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  return { p, version: pointVersion(p), index:g.index, order:g.index?.version, count:p?.count, indices:g.index?.count, start:g.drawRange.start, length:g.drawRange.count };
}
const pointVersion = (p?: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => p && ("data" in p ? p.data.version : p.version);
export function sameShape(s: ReturnType<typeof shapeAt>, g: THREE.BufferGeometry) {
  return s.p === g.attributes.position && s.version === pointVersion(s.p) && s.index === g.index && s.order === g.index?.version &&
    s.count === s.p?.count && s.indices === g.index?.count && s.start === g.drawRange.start && s.length === g.drawRange.count;
}
export function instanceSlot(hit: THREE.Intersection) {
  const batch = hit.object as THREE.InstancedMesh & { nswpInstanceSlot?(index:number): {index:number} };
  const i = hit.instanceId;
  if (i !== undefined && batch.isInstancedMesh) return batch.nswpInstanceSlot?.(i) ?? { index:i };
}

export interface BulletHoles {
  readonly mesh: THREE.Mesh;
  /** Something struck this, going this way. It is seen from the next `update` on. */
  add(hit: THREE.Intersection, way: THREE.Vector3, kind: HoleKind, size?: number, slot?: number): void;
  forget(slot:number): void;
  /** Once a picture. */
  update(): void;
  readonly info: { holes: number; triangles: number; waiting: number; cutMs: number };
  dispose(): void;
}

/** `first`: the first thing on a ray, as a bullet meets it, to look again at what a hole is on once that has changed. */
export function createBulletHoles(scene: THREE.Scene, first?: (from: THREE.Vector3, to: THREE.Vector3) => THREE.Intersection | null | undefined): BulletHoles {
  const { most, corners, triangles } = HOLES;
  const geometry = new THREE.BufferGeometry();
  const list = (size: number) => new THREE.BufferAttribute(new Float32Array(most * corners * size), size).setUsage(THREE.DynamicDrawUsage);
  const [position, normal, at, how, turn] = [list(3), list(3), list(3), list(4), list(4)];
  for (const [name, a] of Object.entries({ position, normal, holeAt: at, holeHow: how, holeTurn: turn })) geometry.setAttribute(name, a);
  const index = new THREE.BufferAttribute(new Uint16Array(most * triangles * 3), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geometry, holeMaterial());
  mesh.name = "nswp-bullet-holes";
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.receiveShadow = true;
  // After what they lie on, and before what one sees through.
  mesh.renderOrder = 2;
  mesh.userData.nswpNoHit = mesh.userData.nswpNoLampShadow = true;
  mesh.raycast = () => {};
  scene.add(mesh);

  const slots: (Hole | null)[] = Array.from({ length: most }, () => null);
  const waiting: number[] = [];
  let nth = 0;
  let again = 0, picture = 0, until = 0;
  const deadline = () => until;
  let reorder = false;
  const info = { holes: 0, triangles: 0, waiting: 0, cutMs: 0 };
  const [world, frame, v, n, side, up, from, to] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const q = new THREE.Quaternion();
  const ones = new THREE.Vector3();

  const matrixOf = (on: HoleOn, into: THREE.Matrix4): THREE.Matrix4 => (on.copy ? into.multiplyMatrices(on.mesh.matrixWorld, on.copy) : into.copy(on.mesh.matrixWorld));
  const onOf = (hit: THREE.Intersection): HoleOn => {
    const mesh = hit.object as THREE.Mesh;
    mesh.updateWorldMatrix(true, false);
    let copy: THREE.Matrix4 | null = null;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh && hit.instanceId !== undefined) (mesh as THREE.InstancedMesh).getMatrixAt(hit.instanceId, (copy = new THREE.Matrix4()));
    const on: HoleOn = { mesh, copy, instance: instanceSlot(hit), matrix: new THREE.Matrix4(), geometry: mesh.geometry, shape: shapeAt(mesh.geometry) };
    matrixOf(on, on.matrix);
    return on;
  };
  /** The hit's own space in the world: z out of the face, and y as far up as it goes. */
  const frameOf = (hit: THREE.Intersection, on: HoleOn, way: THREE.Vector3): THREE.Matrix4 => {
    if (hit.face) n.copy(hit.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(on.matrix)); else n.copy(way).negate();
    n.normalize();
    if (n.dot(way) > 0) n.negate();
    up.set(0, 1, 0);
    if (Math.abs(n.y) > 0.9) up.set(0, 0, 1);
    side.crossVectors(up, n).normalize();
    up.crossVectors(n, side);
    return frame.makeBasis(side, up, n).setPosition(hit.point);
  };
  const normalMatrix = new THREE.Matrix3();

  /** The numbers of one of them, where it is now. */
  const write = (slot: number): void => {
    const hole = slots[slot]!;
    const { ground } = hole;
    const base = slot * corners;
    if (!ground) return;
    frame.multiplyMatrices(matrixOf(hole.on, world), hole.frame);
    // A thing that is stretched takes its holes along and doesn't stretch them.
    frame.decompose(v, q, ones);
    const count = ground.at.length / 3;
    for (let k = 0; k < count; k++) {
      const i = base + k;
      at.setXYZ(i, ground.at[k * 3]!, ground.at[k * 3 + 1]!, ground.at[k * 3 + 2]!);
      v.fromArray(ground.at, k * 3).applyMatrix4(frame);
      position.setXYZ(i, v.x, v.y, v.z);
      v.fromArray(ground.normal, k * 3).applyQuaternion(q);
      normal.setXYZ(i, v.x, v.y, v.z);
      how.setXYZW(i, hole.size, hole.seed, HOLE_KINDS[hole.kind], ground.whole);
      turn.setXYZW(i, q.x, q.y, q.z, q.w);
    }
    for (const a of [position, normal, at, how, turn]) {
      a.addUpdateRange(base * a.itemSize, count * a.itemSize);
      a.needsUpdate = true;
    }
  };
  /** The order they are drawn in: the later one over the earlier, and none that isn't there now. */
  const order = (): void => {
    let k = 0;
    const array = index.array as Uint16Array;
    const shown = slots.map((hole, slot) => ({ hole, slot })).filter((s): s is { hole: Hole; slot: number } => !!s.hole?.shown && !!s.hole.ground).sort((a, b) => a.hole.nth - b.hole.nth);
    for (const { hole, slot } of shown) for (const i of hole.ground!.index) array[k++] = slot * corners + i;
    geometry.setDrawRange(0, k);
    index.clearUpdateRanges();
    if (k) index.addUpdateRange(0, k);
    index.needsUpdate = k > 0;
    mesh.visible = k > 0;
    info.holes = shown.length;
    info.triangles = k / 3;
  };
  const resume = (slot:number) => {
    const hole = slots[slot]!, {on} = hole;
    if (!hole.work) {
      frame.multiplyMatrices(matrixOf(on, world), hole.frame);
      frame.decompose(v, q, ones);
      frame.compose(v, q, ones.set(1, 1, 1));
      hole.frame.copy(world).invert().multiply(frame);
      const reach = hole.radius * HOLE_SIZE[hole.kind].dust;
      const bends = (on.mesh as THREE.SkinnedMesh).isSkinnedMesh || !!on.mesh.morphTargetInfluences?.length;
      if (bends) hole.ground = levelGround(reach);
      else hole.work = cutInTurns(on.mesh, world, frame, reach, v.copy(hole.way).transformDirection(world), deadline);
    }
    if (hole.work) {
      const part = hole.work.next();
      if (!part.done) return false;
      hole.work = undefined;
      hole.ground = part.value;
    }
    const ground = hole.ground!;
    if (!ground.index.length || ground.whole <= 0) return true;
    hole.size = Math.min(hole.radius, ground.whole / 1.4);
    on.matrix.copy(matrixOf(on, world));
    hole.shown = true;
    write(slot);
    reorder = true;
    return true;
  };
  /** Whether a thing is there and to be seen. */
  const there = (o: THREE.Object3D): boolean => {
    let top = o;
    let seen = top.visible;
    while (top.parent) seen = (top = top.parent).visible && seen;
    return seen && top === scene;
  };
  /** Whether what it is on is the very same as when it was cut. */
  const same = ({ on }: Hole): boolean => on.mesh.geometry === on.geometry && sameShape(on.shape, on.geometry);
  /** Looks again where a hole is, once something about its ground is different. Whether it is there still. */
  const lookAgain = (slot: number): boolean => {
    const hole = slots[slot]!;
    frame.multiplyMatrices(matrixOf(hole.on, world), hole.frame);
    v.setFromMatrixPosition(frame);
    n.setFromMatrixColumn(frame, 2).normalize();
    const hit = first?.(from.copy(v).addScaledVector(n, 0.02), to.copy(v).addScaledVector(n, -0.01));
    const lies = !!hit?.face && hit.point.distanceTo(v) < 0.012;
    if (lies && there(hit.object)) {
      const on = onOf(hit);
      hole.way.transformDirection(world).transformDirection(up2.copy(on.matrix).invert());
      hole.frame.copy(up2).multiply(frame.setPosition(hit.point));
      hole.on = on;
      hole.ground = null;
      hole.retry = undefined;
      hole.missed = undefined;
      waiting.push(slot);
      return true;
    }
    return false;
  };
  const up2 = new THREE.Matrix4();

  const unqueue = (slot:number) => {
    const had = waiting.indexOf(slot);
    if (had >= 0) waiting.splice(had, 1);
  };
  const forget = (slot:number) => {
    if (slots[slot]?.shown) reorder = true;
    slots[slot] = null;
    unqueue(slot);
    info.waiting = waiting.length;
  };

  return {
    mesh, info, forget,
    add(hit, way, kind, size = HOLE_SIZE[kind].rim, slot = nth % most) {
      forget(slot);
      const on = onOf(hit);
      const inv = new THREE.Matrix4().copy(on.matrix).invert();
      const seed = Math.random() * 90 + 1, radius = size * (0.88 + Math.random() * 0.24);
      slots[slot] = { on, frame: inv.clone().multiply(frameOf(hit, on, way)), way: way.clone().normalize().transformDirection(inv), kind, size: radius, radius, seed, nth: nth++, ground: null, shown: false };
      waiting.push(slot);
      info.waiting = waiting.length;
    },
    update() {
      for (const a of [position, normal, at, how, turn]) a.clearUpdateRanges();
      picture++;
      let check = -1;
      // Hide every stale face immediately. A replacement may arrive later, including on Undo.
      for (let k = 0; k < most; k++) {
        const slot = (again + k) % most;
        const hole = slots[slot];
        if (!hole) continue;
        const { on } = hole;
        const many = on.mesh as THREE.InstancedMesh;
        const present = !on.instance || on.instance.index < many.count;
        if (present && on.instance) many.getMatrixAt(on.instance.index, on.copy!);
        if (!present || !there(on.mesh) || !same(hole)) {
          if (hole.shown) { hole.shown = false; reorder = true; }
          if (hole.retry === undefined) { unqueue(slot); hole.work = undefined; hole.retry = picture; }
          if (first && check < 0 && (hole.retry <= picture || (hole.missed && !sameShape(hole.missed,on.mesh.geometry)))) check = slot;
          continue;
        }
        if (hole.retry !== undefined) {
          hole.retry = undefined;
          hole.missed = undefined;
          if (!hole.ground) waiting.push(slot);
        }
        if (!hole.ground?.index.length || hole.ground.whole <= 0) continue;
        if (!hole.shown) { hole.shown = true; reorder = true; }
        matrixOf(on, world);
        if (!closeTo(world, on.matrix)) {
          on.matrix.copy(world);
          write(slot);
        }
      }
      const began = performance.now();
      // Leave the last tenth for finishing a small group and copying its corners.
      // A ray into a replaced world must not monopolize every turn of a burst.
      until = began + HOLES.ms - .1;
      if (check >= 0 && (!waiting.length || picture % 2 === 0)) {
        again = (check + 1) % most;
        if (!lookAgain(check)) {
          const h = slots[check]!;
          h.retry = picture + 30;
          h.missed = shapeAt(h.on.mesh.geometry);
        }
      }
      while (waiting.length && performance.now() < until) {
        const slot = waiting[0]!;
        if (!resume(slot)) break;
        waiting.shift();
      }
      info.cutMs = performance.now() - began;
      info.waiting = waiting.length;
      if (reorder) { order(); reorder = false; }
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
  };
}
const closeTo = (a: THREE.Matrix4, b: THREE.Matrix4): boolean => a.elements.every((x, i) => Math.abs(x - b.elements[i]!) < 1e-6);
