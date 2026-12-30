// One sharp shadow from the lamp that matters most where somebody stands: a cube of depths drawn by the graphics chip from
// the shapes themselves, whatever stands or moves. The rest is baked (room-mask.ts), and further off this lamp is too.
//
// A face is drawn again only when something in it has moved. At rest nothing is. The shader looks into the cube only where
// the baked picture has an edge or something moving is about: fully lit or fully dark in a soft picture of the real shapes
// is lit or dark in a sharp one. When another lamp takes over, the sharp shadow first fades into the baked one, the cube is
// drawn anew over six frames, and it fades back in. Nothing waits in the dark.
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import type { RoomMask } from "./room-mask.js";

const casterLayer = 11;
/** Metres from the eye. `sharp`: whole up to the first, baked only from the second. `moving`: the same for the soft shadow of what moves. */
export const nearTune = { size: 768, sharp: [3, 5] as [number, number], moving: [5, 8] as [number, number], fadeMs: 250 };
const near = .3;

export const roomNearPars = `
uniform highp samplerCubeShadow fgNearMap;
uniform highp vec4 fgNear;
uniform int fgNearLane;
uniform highp vec3 fgNearDepth;
uniform vec4 fgNearFade;
uniform vec3 fgNearEye;
float fgNearW=0.,fgNearBody=1.;
void fgNearWeigh(vec3 p){
  float far=distance(p,fgNearEye);
  fgNearBody=1.-smoothstep(fgNearFade.z,fgNearFade.w,far);
  if(fgNearLane>=0)fgNearW=fgNear.w*(1.-smoothstep(fgNearFade.x,fgNearFade.y,far));
}
float fgNearSeen(vec3 p,vec3 n){
  vec3 d=p-fgNear.xyz,a=abs(d);
  float texel=fgNearDepth.z*max(a.x,max(a.y,a.z));
  // Off the surface by what four taps can reach along a slope.
  d+=n*(.002+1.6*texel);
  a=abs(d);
  vec3 u,v;
  float m;
  if(a.x>=max(a.y,a.z)){m=a.x;u=vec3(0.,1.,0.);v=vec3(0.,0.,1.);}
  else if(a.y>=a.z){m=a.y;u=vec3(1.,0.,0.);v=vec3(0.,0.,1.);}
  else{m=a.z;u=vec3(1.,0.,0.);v=vec3(0.,1.,0.);}
  // Along the face's plane the depth to compare with stays the same.
  float z=fgNearDepth.x+fgNearDepth.y/m;
  u*=.6*texel;v*=.6*texel;
  return .25*(texture(fgNearMap,vec4(d+u+v,z))+texture(fgNearMap,vec4(d+u-v,z))+texture(fgNearMap,vec4(d-u+v,z))+texture(fgNearMap,vec4(d-u-v,z)));
}
`;

const ways = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(w => new T.Vector3(...w));
const ups = [[0, -1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, -1, 0]].map(w => new T.Vector3(...w));
type Mover = { at: Float64Array; round: number };

/** The faces of a cube round the lamp that a ball can show in, one bit each. */
export function ballFaces(x: number, y: number, z: number, r: number) {
  const c = [x, y, z];
  let bits = 0;
  for (let f = 0; f < 6; f++) {
    const a = f >> 1, ahead = c[a]! * (f & 1 ? -1 : 1), side = Math.max(Math.abs(c[(a + 1) % 3]!), Math.abs(c[(a + 2) % 3]!));
    if (ahead > -r && (ahead - side) * Math.SQRT1_2 > -r) bits |= 1 << f;
  }
  return bits;
}

export class RoomNear {
  readonly uniforms = {
    fgNearMap: { value: null as T.CubeDepthTexture | null },
    fgNear: { value: new T.Vector4() },
    fgNearLane: { value: -1 },
    fgNearDepth: { value: new T.Vector3() },
    fgNearFade: { value: new T.Vector4(...nearTune.sharp, ...nearTune.moving) },
    fgNearEye: { value: new T.Vector3() },
  };
  /** Asked for. It needs the baked picture of the real shapes under it. */
  wanted = false;
  /** For a trial: which lamp the cube holds, how much of it shows, and how many faces were drawn so far. */
  owner = -1;
  strength = 0;
  drawn = 0;
  changes = 0;
  /** The distances above. Change them here and the next frame has them. */
  readonly fade = nearTune;
  /** A trial's switch: draw all six faces with every frame. */
  always = false;
  private target?: T.WebGLCubeRenderTarget;
  private map?: T.CubeDepthTexture;
  private readonly camera = new T.PerspectiveCamera(90, 1, near, 10);
  private readonly depth = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
  private dirty = 0;
  private fresh = false;
  private revision = -1;
  private last = 0;
  private beat = 0;
  private movers = new Map<object, Mover>();
  private round = 0;
  private readonly look = new T.Vector3();
  private readonly place = new T.Matrix4();
  private readonly turn = new T.Matrix4();
  get ready() { return this.strength === 1; }

  release() {
    this.target?.dispose();
    this.target = undefined;
    this.uniforms.fgNearMap.value = null;
    this.uniforms.fgNearLane.value = -1;
    this.owner = -1; this.strength = 0; this.dirty = 0;
    this.movers.clear();
  }

  /** The lamp that gives most light at the chest of whoever stands here. Another has to give a quarter more to take over. A long bulb's shadows are soft along it, so it gets this only where no other lamp does much. */
  private choose(b: Blockout, mask: RoomMask, eye: T.Vector3) {
    let best = -1, most = 0;
    for (let i = 0; i < b.roomLamps.length; i++) {
      const owner = b.roomOwners[i]!, l = b.roomLamps[i]!, fixture = b.roomFixtures[owner];
      if (owner < 0 || !l.visible || !l.intensity || !fixture || !b.roomPoints[owner]!.visible) continue;
      const p = l.position, range = fixture.range / 1000, y = eye.y - .35, t = Math.hypot(p.x - eye.x, p.y - y, p.z - eye.z);
      if (t >= range) continue;
      const seen = mask.seenAt(owner, eye.x, y, eye.z);
      const score = fixture.power * (1 - (t / range) ** 4) ** 2 / Math.max(.5, t * t) * (.05 + .95 * seen) * (owner === this.owner ? 1.25 : 1) * (mask.tube(owner) ? .15 : 1);
      if (score > most) { most = score; best = owner; }
    }
    return best;
  }

  /** The faces that hold what has moved since the last look, by where it was and where it is. */
  private moved(b: Blockout, fx: Workshop, gates: readonly number[]) {
    const lamp = this.uniforms.fgNear.value;
    let faces = 0;
    this.round++;
    const see = (key: object, values: ArrayLike<number>, x: number, y: number, z: number, r: number) => {
      let old = this.movers.get(key);
      const n = values.length;
      if (!old) this.movers.set(key, old = { at: new Float64Array(n + 4).fill(NaN), round: 0 });
      old.round = this.round;
      let same = true;
      for (let i = 0; i < n; i++) if (Math.abs(old.at[i]! - values[i]!) > 1e-4 || Number.isNaN(old.at[i]!)) { same = false; break; }
      if (same) return;
      if (!Number.isNaN(old.at[0]!)) faces |= ballFaces(old.at[n]! - lamp.x, old.at[n + 1]! - lamp.y, old.at[n + 2]! - lamp.z, old.at[n + 3]!);
      faces |= ballFaces(x - lamp.x, y - lamp.y, z - lamp.z, r);
      old.at.set(values); old.at[n] = x; old.at[n + 1] = y; old.at[n + 2] = z; old.at[n + 3] = r;
    };
    for (const m of fx.fixtures.values()) {
      if (!m.visible) continue;
      const p = m.position;
      m.updateMatrix();
      see(m, m.matrix.elements, p.x, p.y, p.z, .87 * Math.max(m.scale.x, m.scale.y, m.scale.z));
    }
    fx.models?.roomMovers((key, matrix, centre, r) => see(key, matrix.elements, centre.x, centre.y, centre.z, r));
    // Sliding parts of the building have no object of their own. The live path samples them.
    if (gates !== this.gates) {
      this.gates = gates;
      for (let i = 0; i < gates.length; i += 8) {
        const row = gates.slice(i, i + 8), key = this.rows[i >> 3] ??= {};
        see(key, row, row[0]!, row[1]!, row[2]!, Math.hypot(row[3]!, row[4]!, row[5]!));
      }
    } else for (const key of this.rows) { const old = this.movers.get(key); if (old) old.round = this.round; }
    // Gone, or hidden.
    for (const [key, old] of this.movers) if (old.round !== this.round) {
      const n = old.at.length - 4;
      faces |= ballFaces(old.at[n]! - lamp.x, old.at[n + 1]! - lamp.y, old.at[n + 2]! - lamp.z, old.at[n + 3]!);
      this.movers.delete(key);
    }
    return faces;
  }
  private gates?: readonly number[];
  private rows: object[] = [];

  /** What casts: solid meshes of the world itself. */
  private mark(model: T.Object3D) {
    model.traverse(o => {
      const m = o as T.Mesh, material = m.material;
      if (!m.isMesh) return;
      const solid = (Array.isArray(material) ? material : [material]).some(x => !x.transparent && x.colorWrite && x.depthWrite && x.side !== T.BackSide);
      if (solid && !(m.geometry.boundingSphere && m.geometry.boundingSphere.radius > 200)) m.layers.enable(casterLayer);
      else m.layers.disable(casterLayer);
    });
  }

  /** Before a frame is drawn and before anything is left out of it as out of view. */
  frame(renderer: T.WebGLRenderer, scene: T.Scene, model: T.Object3D, b: Blockout, fx: Workshop, mask: RoomMask, eye: T.Vector3, gates: readonly number[]) {
    if (!this.widened) this.room(renderer);
    const u = this.uniforms, now = performance.now(), dt = Math.min(100, now - this.last);
    this.last = now;
    u.fgNearFade.value.set(...nearTune.sharp, ...nearTune.moving);
    u.fgNearEye.value.copy(eye);
    if (!this.wanted || !mask.ready || !mask.shaped) { u.fgNearLane.value = -1; this.strength = 0; this.fresh = false; return; }
    const chosen = this.choose(b, mask, eye), slot = () => (this.owner < 0 ? -1 : Array.prototype.indexOf.call(b.roomOwners, this.owner));
    if (chosen >= 0 && chosen !== this.owner) {
      this.strength = Math.max(0, this.strength - dt / nearTune.fadeMs);
      // Its light may be going out already, and with it the shadow.
      if (!this.strength || slot() < 0) {
        this.owner = chosen; this.strength = 0; this.changes++;
        const p = b.roomPoints[chosen]!.position;
        u.fgNear.value.set(p.x, p.y, p.z, 0);
        this.dirty = 63; this.fresh = true;
      }
    }
    const lane = slot();
    if (this.owner < 0) { u.fgNearLane.value = -1; return; }
    const p = b.roomPoints[this.owner]!.position, at = u.fgNear.value;
    // A lamp that is moved in the editor, or a changed building: all again, and without a pause.
    if (Math.abs(p.x - at.x) + Math.abs(p.y - at.y) + Math.abs(p.z - at.z) > .001 || this.revision !== b.structureRevision) {
      at.set(p.x, p.y, p.z, at.w); this.revision = b.structureRevision; this.dirty = 63; this.fresh = true; this.strength = 0;
    }
    if (this.beat++ % 60 === 0) this.mark(model);
    this.dirty |= this.moved(b, fx, gates);
    if (this.always) this.dirty = 63;
    if (this.dirty) this.draw(renderer, scene, model, b.roomFixtures[this.owner]!.range / 1000);
    if (!this.fresh && chosen === this.owner) this.strength = Math.min(1, this.strength + dt / nearTune.fadeMs);
    at.w = T.MathUtils.smoothstep(this.strength, 0, 1);
    // Kept while the cube changes hands: what moves still shades softly.
    u.fgNearLane.value = lane;
  }

  // A wall reads 17 pictures now, 15 of them in the fragment stage, where 16 is what every graphics chip has. three counts
  // both stages against that 16 and would complain with every draw. Together there may be at least 32.
  private room(renderer: T.WebGLRenderer) {
    const gl = renderer.getContext(), all = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
    (renderer.capabilities as { maxTextures: number }).maxTextures = Math.max(renderer.capabilities.maxTextures, Math.min(all, 32));
    this.widened = true;
  }
  private widened = false;

  private draw(renderer: T.WebGLRenderer, scene: T.Scene, model: T.Object3D, far: number) {
    const { size } = nearTune, u = this.uniforms;
    if (this.target?.width !== size) {
      this.target?.dispose();
      const target = this.target = new T.WebGLCubeRenderTarget(size, { format: T.RedFormat, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      const depth = new T.CubeDepthTexture(size, T.UnsignedShortType);
      depth.format = T.DepthFormat;
      depth.compareFunction = T.LessEqualCompare;
      depth.minFilter = depth.magFilter = T.LinearFilter;
      target.depthTexture = depth as unknown as T.DepthTexture;
      this.map = depth;
      this.dirty = 63; this.fresh = true;
    }
    const target = this.target!, camera = this.camera;
    if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); }
    // In [0,1]: what a point at distance z along a face's axis has.
    u.fgNearDepth.value.set(far / (far - near), -far * near / (far - near), 2 / size);
    const xr = renderer.xr.enabled, auto = renderer.shadowMap.autoUpdate, before = renderer.getRenderTarget(), clear = renderer.autoClear;
    const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const { overrideMaterial, background, environment, matrixWorldAutoUpdate } = scene, own = [Object.hasOwn(scene, "onBeforeRender"), Object.hasOwn(scene, "onAfterRender")], hooks = [scene.onBeforeRender, scene.onAfterRender];
    scene.overrideMaterial = this.depth; scene.background = null; scene.environment = null; scene.matrixWorldAutoUpdate = false;
    scene.onBeforeRender = scene.onAfterRender = () => {};
    renderer.xr.enabled = renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
    camera.layers.set(casterLayer);
    camera.matrixAutoUpdate = false;
    try {
      const at = u.fgNear.value;
      for (let f = 0; f < 6; f++) {
        if (!(this.dirty & 1 << f)) continue;
        this.dirty &= ~(1 << f);
        this.place.lookAt(this.look.set(0, 0, 0), ways[f]!, ups[f]!).setPosition(at.x, at.y, at.z);
        camera.matrix.copy(model.matrixWorld).multiply(this.place);
        camera.matrix.decompose(camera.position, camera.quaternion, camera.scale);
        camera.updateMatrixWorld(true);
        renderer.setRenderTarget(target, f);
        renderer.render(scene, camera);
        this.drawn++;
        // Nobody sees a cube that is new. One face a frame keeps that out of any single one.
        if (this.fresh) break;
      }
      if (!this.dirty) this.fresh = false;
      u.fgNearMap.value = this.map!;
    } finally {
      renderer.setRenderTarget(before, face, level);
      Object.assign(scene, { overrideMaterial, background, environment, matrixWorldAutoUpdate });
      if (own[0]) scene.onBeforeRender = hooks[0]!; else delete (scene as Partial<T.Scene>).onBeforeRender;
      if (own[1]) scene.onAfterRender = hooks[1]!; else delete (scene as Partial<T.Scene>).onAfterRender;
      renderer.xr.enabled = xr; renderer.shadowMap.autoUpdate = auto; renderer.autoClear = clear;
    }
  }
}
