// Where a beam lands. The walls' own shader can't take one more texture (it is at the limit of 16) and would pay for every
// light on every wall. So the surfaces that a beam falls on are drawn once more, those only, with a small shader of their
// own that brightens or masks what is there. Any number of lights can have a picture in front of them this way, and
// switching one on builds no shader anew. The surface's own look stays, because its colour is what gets multiplied.
//
// It has no shadow of its own: a surface behind another one in the beam is lit too.
import * as T from "three";
import { beamPars, LIGHT_LAYER, type BeamLight } from "./beam.js";
import { questBudget } from "./quest-budget.js";

export type Triangles = (add: (a: T.Vector3, b: T.Vector3, c: T.Vector3) => void) => void;
/** `brighten`: a light of its own. `mask`: holds a picture in front of a light that is there already, and takes light away. */
export type PoolKind = "brighten" | "mask";

/** The triangles that a beam can reach: turned towards it, and not wholly to one side. */
export function lit(light: BeamLight, all: Triangles, crop=false) {
  const out: number[] = [], normals: number[] = [], q = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const ab = new T.Vector3(), ac = new T.Vector3(), n = new T.Vector3(), origin = new T.Vector3().setFromMatrixPosition(light.outOf), along = new T.Vector3().setFromMatrixColumn(light.outOf, 2);
  all((a, b, c) => {
    n.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a));
    const size = n.length();
    if (size < 1e-9) return;
    n.divideScalar(size);
    if (light.spread || light.shape.kind === "tube" ? ab.subVectors(origin, a).dot(n) <= .001 : along.dot(n) >= -.001) return;
    [a, b, c].forEach((p, i) => q[i]!.copy(p).applyMatrix4(light.into));
    // Outside of one side of the beam with all three corners. A cone counts as a pyramid here.
    const w = light.wide, reach = (p: T.Vector3, k: "x" | "y") => (light.spread ? p.z * light.spread : k === "x" ? w.x + p.z * w.y : w.z + p.z * w.w);
    if (q.every((p) => p.z < light.start) || q.every((p) => p.z > light.end)) return;
    for (const k of ["x", "y"] as const) if (q.every((p) => p[k] > reach(p, k)) || q.every((p) => -p[k] > reach(p, k))) return;
    const emit = (p:T.Vector3) => { out.push(p.x, p.y, p.z); normals.push(n.x, n.y, n.z); };
    if (!crop) { emit(a); emit(b); emit(c); return; }
    // One narrow shaft may otherwise shade a whole floor twice. Intersect
    // in beam space but interpolate the original surface, keeping its
    // normal. A generous guard keeps the new edges in zero-strength air.
    // The pool shader has a near plane but no far cut within a receiver.
    let polygon = [{ p:a, at:q[0]! }, { p:b, at:q[1]! }, { p:c, at:q[2]! }];
    const clip = (side:(v:T.Vector3)=>number) => {
      if (!polygon.length) return;
      const next:typeof polygon = [];
      let prev=polygon[polygon.length-1]!, before=side(prev.at);
      for (const point of polygon) {
        const after=side(point.at);
        if ((before<0)!==(after<0)) {
          const t=before/(before-after);
          next.push({ p:prev.p.clone().lerp(point.p,t), at:prev.at.clone().lerp(point.at,t) });
        }
        if (after>=0) next.push(point);
        prev=point;before=after;
      }
      polygon=next;
    };
    clip(v=>v.z-light.start+.01);
    for (const k of ["x","y"] as const) for (const sign of [-1,1])
      clip(v=>reach(v,k)+.01+sign*v[k]);
    for (let i=2;i<polygon.length;i++) {
      emit(polygon[0]!.p); emit(polygon[i-1]!.p); emit(polygon[i]!.p);
    }
  });
  return { positions: out, normals };
}

export class LightPool {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  constructor(readonly light: BeamLight, readonly kind: PoolKind, /** How strong. For a mask, how much light it takes. */ power: number, all: Triangles) {
    const { positions, normals } = lit(light, all, questBudget), g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
    // One pass can make a wall twice as bright at most. A light that asks for more goes over it twice, half the way each time.
    const twice = kind === "brighten" && power > 1;
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: T.CustomBlending, blendEquation: T.AddEquation,
      // What is there, times (1 + this) or times this.
      blendSrc: T.DstColorFactor, blendDst: kind === "brighten" ? T.OneFactor : T.ZeroFactor,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
      uniforms: { ...light.uniforms, poolPower: { value: power }, poolFrom: { value: light.spread || light.shape.kind === "tube" ? new T.Vector4().setW(1).setFromMatrixPosition(light.outOf) : new T.Vector4(...new T.Vector3().setFromMatrixColumn(light.outOf, 2).negate().toArray(), 0) } },
      vertexShader: `varying vec3 place;varying float facing;uniform vec4 poolFrom;uniform mat4 beamInto;
void main(){
  place=(beamInto*vec4(position,1.)).xyz;
  // The corners of a wall are far apart: only the angle's direction may be blended between them, so it is worked out for a window's even light only.
  facing=poolFrom.w>0.?-1.:max(0.,dot(normal,normalize(poolFrom.xyz)));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
      fragmentShader: beamPars + `
varying vec3 place;varying float facing;
uniform float poolPower;
void main(){
  vec3 q=beamPlace(place);
  float on=beamEdge(q)*step(beamSpan.x,place.z);
  // A long lamp blurs what hangs in front of it more with every metre.
  float seen=beamMasked(q,beamThin>0.?1.5+1.4*place.z:0.);
  ${kind === "brighten" ? `
  float reach=beamSpan.z>0.?pow(beamSpan.x/max(place.z,beamSpan.x),.35):beamThin>0.?1.3/(1.+place.z*.5):1.;
  vec3 more=beamColor*(poolPower*beamGain*on*seen*reach*(facing<0.?1.:.35+.65*facing));
  gl_FragColor=vec4(min(vec3(1.),${twice ? "sqrt(1.+more)-1." : "more"}),1.);` : `
  gl_FragColor=vec4(vec3(1.-poolPower*on*(1.-seen)),1.);`}
}`,
    });
    this.mesh = new T.Mesh(g, m);
    if (twice) { g.addGroup(0, Infinity, 0); g.addGroup(0, Infinity, 1); (this.mesh as T.Mesh).material = [m, m]; }
    this.mesh.name = "forge-light-pool";
    this.mesh.layers.set(LIGHT_LAYER);
    this.mesh.renderOrder = 4;
    this.mesh.raycast = () => {};
    this.mesh.userData.nswpNoHit = true;
    g.computeBoundingSphere();
    this.mesh.visible = positions.length > 0;
  }
  /** How strong it is. Not above 1 for a light that was made with less: that takes a second pass. */
  set power(n: number) { ([this.mesh.material].flat()[0] as T.ShaderMaterial).uniforms.poolPower!.value = n; }
  get triangles() { return this.mesh.geometry.getAttribute("position").count / 3; }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    for (const m of new Set([this.mesh.material].flat())) m.dispose();
  }
}

/** The boxes of a building as triangles, from their half sizes and turned about Y. */
export function boxTriangles(add: Parameters<Triangles>[0], box: T.Box3, place: T.Matrix4) {
  const p = Array.from({ length: 8 }, (_, i) => new T.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(place));
  for (const [a, b, c, d] of [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]] as const) { add(p[a]!, p[b]!, p[c]!); add(p[a]!, p[c]!, p[d]!); }
}
