import {quality} from "./quality-trials.js";
import type { ParticleLight } from "./particle-light.js";
import { ParticleContacts, contactVertex, contactFragment } from "./particle-contacts.js";
import type { Motion } from "./timeline.js";
import * as T from "three";
import { spriteFootprint } from "./sprite-footprint.js";
import { maxRate, type Burst, type Effects, type Response } from "./fx-data.js";
import { looks } from "./effect-fields.js";
import { flame as fireLook, fromBefore, inkOf, styleOf, type FullLayer } from "./effect-style.js";
import { looksGLSL } from "./effect-looks.js";
import type { WorldKit } from "../../shared/world.js";

export const capacity = 3072;
const styleRows = 256;
/** Whether the shader has to know which way each particle of this layer is turned. */
const turns = (f: FullLayer) => !!(f.tumble || f.spin || f.trail);
const up = new T.Vector3(0, 1, 0);
/**
 * Whether this layer looks like the ones the engine always had: a flame, or a soft round dot. Those are drawn by a smaller
 * shader. The one that can draw every look costs a close fire about two thirds more on a laptop chip.
 */
const plain = (f: FullLayer) => !turns(f) && (f.look === "Flame"
  ? f.ragged === 100 && (["glow", "wide", "tall", "sway", "heart", "heartTint"] as const).every((k) => f[k] === fireLook[k])
  : f.look === "Soft" && !f.glow && !f.heart && f.wide === 100 && f.tall === 100);

// Birth rate falls continuously, leaving a few tongues even on a small fire.
// Compensate the lost area, with a limit to protect the authored silhouette.
// Keep each sprite's scale for its whole lifetime so changing LOD never
// resizes an existing plume. The fill budget below sees the actual sizes.
export const particleRangeSq = 48 ** 2;
export function birthFraction(distanceSq: number, rate: number) {
  const minimum = Math.min(1, Math.max(.14, 5 / rate));
  return 1 - T.MathUtils.smoothstep(distanceSq, 8 ** 2, 30 ** 2) * (1 - minimum);
}
export function particleFade(distanceSq: number) {
  return 1 - T.MathUtils.smoothstep(distanceSq, 32 ** 2, particleRangeSq);
}
export function particleScale(fraction: number) {
  return Math.min(2.5, 1 / Math.sqrt(fraction));
}

/** How far a sprite reaches past its size, and how much of the view it covers, against a round one. */
type Bulk = { reach: number; cover: number; trail?: number; wide?: number; simple?: boolean; before?: boolean };
const bulks = new WeakMap<FullLayer, Bulk>();
export function bulkOf(f: FullLayer): Bulk {
  let bulk = bulks.get(f);
  if (!bulk) {
    const wide = f.wide / 100, tall = f.tall / 100;
    // Flame shear does not change area. Include maximum vertical sway,
    // even on a short, wide custom flame. The octagon covers 82.85%.
    const sway = f.sway / 100;
    bulk = f.look === "Flame"
      ? { reach: Math.hypot(.5*wide+.38*sway, .82*tall+.35*sway), cover: Math.max(3.9 * (wide / 1.51) * (tall / 2.16), .829*wide*(tall+.7*sway)) }
      : { reach: 0.72 * Math.max(wide, tall, 1), cover: wide * tall, trail: f.trail / 1000, wide };
    // An older world's thick smoke or crowded fire is thinned as it always was, and by nothing more.
    if (plain(f)) {
      bulk.simple = true;
      if (fromBefore(f)) bulk.before = true;
    }
    bulks.set(f, bulk);
  }
  return bulk;
}

// Tileable procedural turbulence, shared across all emitters and eyes.
let wisps: T.DataTexture | undefined;
function turbulence() {
  if (wisps) return wisps;
  const n = 64,
    field = new Float32Array(n * n);
  let seed = 107;
  for (let step = 16; step >= 1; step /= 2) {
    const side = n / step;
    const grid = Float32Array.from(
      { length: side * side },
      () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5) * Math.sqrt(step),
    );
    const at = (x: number, y: number) => grid[(y % side) * side + (x % side)];
    for (let i = 0; i < field.length; i++) {
      const u = (i % n) / step,
        v = Math.floor(i / n) / step;
      const x = Math.floor(u),
        y = Math.floor(v);
      const a = T.MathUtils.lerp(at(x, y), at(x + 1, y), u - x);
      const b = T.MathUtils.lerp(at(x, y + 1), at(x + 1, y + 1), u - x);
      field[i] += T.MathUtils.lerp(a, b, v - y);
    }
  }
  wisps = new T.DataTexture(
    Uint8Array.from(field, (f) => T.MathUtils.clamp(128 + 41 * f, 0, 255)),
    n,
    n,
    T.RedFormat,
  );
  wisps.wrapS = wisps.wrapT = T.RepeatWrapping;
  wisps.magFilter = T.LinearFilter;
  wisps.minFilter = T.LinearMipmapLinearFilter;
  wisps.generateMipmaps = wisps.needsUpdate = true;
  return wisps;
}

// One reusable pair of local-space frusta. The brush table can be scaled,
// moved or tilted. Project its local centers using the transform of each eye.
class Eye {
  private clip = new T.Matrix4();
  private transform = new T.Matrix4();
  private volume = new T.Frustum();
  private readonly different: T.Plane[] = [];
  private magnification = 1;
  set(camera: T.Camera, model: T.Matrix4, first?: Eye) {
    this.transform.multiplyMatrices(camera.matrixWorldInverse, model);
    this.clip.multiplyMatrices(camera.projectionMatrix, this.transform);
    this.volume.setFromProjectionMatrix(this.clip, camera.coordinateSystem, camera.reversedDepth);
    // Recheck every plane unless it passed for this very sphere in the
    // other eye. Off-axis projections can differ on all six planes.
    this.different.length = 0;
    if (first) for (let i = 0; i < 6; i++) {
      const plane = this.volume.planes[i];
      if (!plane.equals(first.volume.planes[i])) this.different.push(plane);
    }
    const projection = camera.projectionMatrix.elements;
    this.magnification = Math.abs(projection[0] * projection[5]);
  }
  // Conservative billboard bounds and a little head-turn margin. Return
  // projected area in NDC (four units for a whole screen), or -1 offscreen.
  area(p: T.Vector3, width: number, bulk: Bulk, v: T.Vector3, passed: boolean) {
    const m = this.transform.elements;
    // Same eye-space motion used by the vertex shader. The trail extends
    // past the diameter cap and can cross the frustum with its center outside.
    const extra = bulk.trail ? bulk.trail * Math.hypot(
      m[0]*v.x + m[4]*v.y + m[8]*v.z, m[1]*v.x + m[5]*v.y + m[9]*v.z) : 0;
    const radius = width * bulk.reach + (extra ? .5*extra/this.scale : 0) + 0.15;
    // Each eye sees a trail at its own length, so its sphere isn't the one that passed.
    const planes = passed && !extra ? this.different : this.volume.planes;
    for (let i = 0; i < planes.length; i++) if (planes[i].distanceToPoint(p) < -radius) return -1;
    const depth = -(m[2]*p.x + m[6]*p.y + m[10]*p.z + m[14]);
    if (depth <= 0) return -1;
    const size = Math.min(0.24, width * this.scale / depth);
    return size * this.magnification * (size * bulk.cover + (extra ? extra * bulk.wide! / depth : 0));
  }
  scale = 1;
}

function particle() {
  return {
    p: new T.Vector3(),
    core: new T.Vector3(),
    v: new T.Vector3(),
    floor: 0,
    age: 0,
    ttl: 0,
    style: undefined as unknown as FullLayer & { instant?: boolean },
    simple: true,
    hard: 0,
    priority: 0,
    width: 0, cost: 0,
    scale: 1,
    fade: 1,
  };
}

export class Particles {
  // Reserve only the compact GPU buffers up front. Grow the CPU pool to
  // peak use and recycle dead slots immediately, even for very short bursts.
  private slots: ReturnType<typeof particle>[] = [];
  private active = 0;
  private plumes=new Set<number>();
  private candidates = new Uint16Array(capacity);
  private eyes = [new Eye(), new Eye()];
  private eyeCount = 0;
  pressure = 0;
  configureView(camera?: T.Camera | null) {
    this.eyeCount = 0;
    if (!camera) return;
    this.mesh.updateWorldMatrix(true, false);
    const cameras = (camera as T.ArrayCamera).cameras;
    const scale = this.mesh.matrixWorld.getMaxScaleOnAxis();
    for (let i = 0; i < Math.min(2, cameras?.length ?? 1); i++) {
      const eye = this.eyes[this.eyeCount++];
      eye.scale = scale;
      eye.set(cameras?.[i] ?? camera, this.mesh.matrixWorld, i ? this.eyes[0] : undefined);
    }
  }
  get live() { return this.active; }
  // Shared by all layers, impact bursts and strokes until the next simulation step.
  private born = 0;
  get room() { return capacity - this.born; }
  private pos = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
  private rgba = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
  private radius = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(T.DynamicDrawUsage);
  // Its layer's row in the table of looks, and a random number of its own.
  private kin = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(T.DynamicDrawUsage);
  // Which way it flies, and how far it has turned. Sent only while something on screen turns or leaves a trail.
  private motion = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
  private styles = new T.DataTexture(new Float32Array(4 * 4 * styleRows), 4, styleRows, T.RGBAFormat, T.FloatType);
  private rows = new Map<FullLayer, number>();
  private nextRow = 0;
  /** The row that tells the shader how this layer looks. The oldest one makes room when all are taken. */
  private row(f: FullLayer) {
    const old = this.rows.get(f);
    if (old !== undefined) return old;
    const at = this.nextRow++ % styleRows;
    for (const [other, row] of this.rows) if (row === at) this.rows.delete(other);
    this.rows.set(f, at);
    const heart = f.heartTint, k = f.heart / 25500;
    (this.styles.image.data as Float32Array).set([
      looks.indexOf(f.look), (100 - f.glow) / 100, f.ragged / 100, Number(turns(f)),
      f.wide / 100, f.tall / 100, f.sway / 100, f.trail / 1000,
      (heart >> 16) * k, ((heart >> 8) & 255) * k, (heart & 255) * k, 0,
      0, 0, 0, 0,
    ], at * 16);
    this.styles.needsUpdate = true;
    return at;
  }
  /** How much of one eye's view its see-through layers would fill if none were left out: 1 is the whole view, once. */
  filling = 0;
  /** Projected fill of selected sprites (before depth rejection), and dynamic instance ranges for this tick. */
  submittedFill = 0;
  instanceBytes = 0;
  lighting?: ParticleLight;
  readonly contacts = new ParticleContacts();
  private readonly flows: { gust: Motion; x: number; z: number }[] = [];
  private time = 0;
  private cursor = 0;
  private seed = 1;
  private q = new T.Quaternion();
  private random() {
    return (this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0) / 4294967296;
  }
  private readonly geometry = new T.InstancedBufferGeometry();
  readonly mesh: T.Mesh;
  count = 0;
  // The original small shader used a rounded tint. Worlds with custom effects
  // have always used the style table's precise tint, even for ordinary fires.
  private readonly flameHeart = new T.Vector3(.5, .66, .095);
  private every = false;
  private looks?: T.ShaderMaterial;
  /** Says which layers are about to play, so a shader isn't made in the middle of a walk. */
  expect(layers: readonly FullLayer[]) {
    if (this.every || layers.every(plain)) return;
    this.every = true;
    this.looks ??= this.material(true);
    if (!this.count) this.mesh.material = this.looks;
    const tint = fireLook.heartTint;
    this.flameHeart.set(tint >> 16, (tint >> 8) & 255, tint & 255).multiplyScalar(fireLook.heart / 25500);
  }
  reset() {
    this.contacts.dispose();
    this.every = false;
    this.flameHeart.set(.5, .66, .095);
    this.flows.length = 0;
    this.filling = this.submittedFill = this.instanceBytes = 0;
    this.mesh.material = this.dots;
    this.geometry.instanceCount = this.active = this.born = this.count = this.cursor = this.time = 0;
    this.mesh.visible = false;
  }
  constructor() {
    const g = this.geometry;
    spriteFootprint(g);
    g.setAttribute("centerFX", this.pos);
    g.setAttribute("pigment", this.rgba);
    g.setAttribute("diameter", this.radius);
    g.setAttribute("kin", this.kin);
    g.setAttribute("motion", this.motion);
    g.instanceCount = 0;
    this.dots = this.material(false);
    this.mesh = new T.Mesh(g, this.dots);
    this.contacts.attach(this.mesh);
    this.mesh.name = "forge-particles";
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  private upload(a: T.InstancedBufferAttribute, n: number) {
    const components = n * a.itemSize;
    a.clearUpdateRanges();
    a.addUpdateRange(0, components);
    a.needsUpdate = true;
    this.instanceBytes += components * a.array.BYTES_PER_ELEMENT;
  }
  private readonly dots: T.ShaderMaterial;
  private softDots?: T.ShaderMaterial;
  private softLooks?: T.ShaderMaterial;
  private material(every: boolean, soft=false) {
    return new T.ShaderMaterial({
      ...(every ? { defines: { EVERY_LOOK: "" } } : {}),
      uniforms: { ...(soft ? this.contacts.uniforms() : {}), wisps: { value: turbulence() }, ...(every ? { styles: { value: this.styles } } : { flameHeart: { value: this.flameHeart } }) },
      premultipliedAlpha: true,
      vertexShader: `
    ${soft ? "flat varying vec2 fgSoft;" : ""}
    attribute vec3 centerFX;
    attribute vec4 pigment;
    attribute vec2 diameter;
    varying vec4 col;
    varying vec3 sprite;
    #ifdef EVERY_LOOK
    uniform highp sampler2D styles;
    attribute vec4 motion;
    attribute vec2 kin;
    flat varying vec4 look;
    flat varying vec3 heart;
    #endif
    void main(){
      vec4 p=modelViewMatrix*vec4(centerFX,1.);
      float scale=length(modelViewMatrix[0].xyz);
      float size=min(diameter.x*scale,max(0.,-p.z)*.24);
      #ifdef EVERY_LOOK
      int row=int(kin.x+.5);
      look=texelFetch(styles,ivec2(0,row),0);
      vec4 build=texelFetch(styles,ivec2(1,row),0);
      heart=texelFetch(styles,ivec2(2,row),0).rgb;
      #else
      // What a flame has where nobody changed it.
      const vec4 build=vec4(1.51,2.16,1.,0.);
      #endif
      if(diameter.y<0.){
        float phase=diameter.y*6.+centerFX.y*5.;
        // Lift the billboard's core off the floor. Vary silhouettes in the
        // vertex stage so a dense patch doesn't repeat a single sprite.
        p.y+=size*(.67*(build.y/2.16)+position.y*(build.y+.7*build.z*sin(phase)));
        // Apply the original top-edge shear linearly at every new vertex.
        p.x+=size*(position.x*build.x+.38*build.z*sin(phase+1.3)*(position.y+.5));
      }else{
        #ifdef EVERY_LOOK
        vec2 half_=position.xy*build.xy*size;
        if(look.w>.5){
          float c=cos(motion.w),s=sin(motion.w);
          // A leaf or a scrap of paper shows its edge as it tumbles.
          if(look.x>5.5&&look.x<7.5)half_.x*=mix(.2,1.,abs(cos(motion.w*1.7+kin.y*6.)));
          vec2 up=vec2(0.,1.);
          if(build.w>0.){
            vec2 way=(mat3(modelViewMatrix)*motion.xyz).xy;
            float speed=length(way);
            if(speed>.0001)up=way/speed;
            half_.y+=position.y*speed*build.w;
          }else up=vec2(-s,c);
          half_=vec2(up.y,-up.x)*half_.x+up*half_.y;
        }
        p.xy+=half_;
        #else
        p.xy+=position.xy*size;
        #endif
      }
      col=vec4(pigment.rgb,pigment.a*smoothstep(.05,.35,-p.z));
      sprite=vec3(position.xy*2.,diameter.y<0.?diameter.y*6.-centerFX.y*4.:diameter.y);
      #ifdef EVERY_LOOK
      look.w=kin.y;
      #endif
      ${soft ? contactVertex : ""}
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `
    ${soft ? "flat varying vec2 fgSoft; uniform highp sampler2D fgDepth; uniform vec2 fgProjection;" + (quality.smoke?" uniform vec2 fgDepthOrigin;":"") : ""}
    varying vec4 col;
    varying vec3 sprite;
    uniform sampler2D wisps;
    #ifdef EVERY_LOOK
    // Which look, how much it covers, how ragged it is, and its own random number.
    flat varying vec4 look;
    flat varying vec3 heart;
    ${every ? looksGLSL : ""}
    #else
    const vec4 look=vec4(0.,.72,1.,0.);
    uniform vec3 flameHeart;
    #define heart flameHeart
    #endif
    void main(){
      float r=dot(sprite.xy,sprite.xy);
      // Both masks are zero outside the unit disc. Return transparent
      // premultiplied black without discard, keeping depth rejection and
      // calculating texture gradients before neighbouring lanes can exit.
      vec2 uv=sprite.xy*vec2(.34,.54)+sprite.z*vec2(.021,.16);
      vec2 dx=dFdx(uv),dy=dFdy(uv);
      if(r>=1.){ gl_FragColor=vec4(0.); return; }
      if(sprite.z<0.){
       float h=sprite.y*.5+.5;
       float billow=(textureGrad(wisps,uv,dx,dy).r-.5)*look.z;
       float x=sprite.x+.4*billow+.17*h*sin(8.*h+sprite.z);
       float heat=1.-x*x*(1.1+1.9*h)-sprite.y*sprite.y+billow*.76;
       float alpha=smoothstep(-.22,.96,heat)*col.a*(1.-smoothstep(.49,1.,r));
       if(alpha==0.){ gl_FragColor=vec4(0.); return; }
       float core=smoothstep(.28,1.2,heat)*col.a;
       gl_FragColor=vec4(col.rgb*(.63+.68*core)+heart*core*core,alpha*.59);
      }else
      #ifdef EVERY_LOOK
      if(look.x<.5){
       float middle=(1.-r)*(1.-r);
       gl_FragColor=vec4(col.rgb+heart*middle,(1.-smoothstep(sprite.z,.99,r))*col.a);
      }else{
       vec4 drawn=drawLook(sprite.xy,r,sprite.z,dx,dy);
       if(drawn.a<=0.){ gl_FragColor=vec4(0.); return; }
       gl_FragColor=vec4(drawn.rgb+heart*(1.-r)*(1.-r),drawn.a*col.a);
      }
      #else
      gl_FragColor=vec4(col.rgb,(1.-smoothstep(sprite.z,.99,r))*col.a);
      #endif
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Hot gas emits more than it occludes. Light builds up where
      // tongues overlap. Other particles keep normal alpha blending.
      ${soft ? contactFragment : ""}
      gl_FragColor.rgb*=gl_FragColor.a;
      #ifndef EVERY_LOOK
      if(sprite.z<0.)
      #endif
      gl_FragColor.a*=look.y;
    }`,
      transparent: true,
      depthWrite: false,
    });
  }
  dispose() {
    this.contacts.dispose();
    this.softLooks?.dispose();
    this.softDots?.dispose();
    this.geometry.dispose();
    this.dots.dispose();
    this.looks?.dispose();
    this.styles.dispose();
  }
  emit(kit: Effects, key: Burst, origin: T.Vector3, normal = up, amount = 1, seed = 1, core = origin, scale = 1, fade = 1) {
    this.add(styleOf(kit, key).layers[0], origin, normal, amount, seed, core, scale, fade);
  }
  /** Brings `amount` particles of one layer into the world. Everything they do from here on is in the layer's settings. `turn`: about the upright line, in radians. */
  add(f: FullLayer, origin: T.Vector3, normal = up, amount = 1, seed = 1, core = origin, scale = 1, fade = 1, turn = 0) {
    const count = Math.min(Math.ceil(amount), maxRate, this.room);
    if (!(count > 0)) return;
    this.born += count;
    const simple = !!bulkOf(f).simple;
    if (!this.every && !simple) this.expect([f]);
    this.q.setFromUnitVectors(up, normal);
    if (turn) this.q.multiply(this.tilt.setFromAxisAngle(up, turn));
    this.seed = Math.imul(f.seed + seed, 2654435761) >>> 0;
    const flame = f.look === "Flame", area = f.area / 1000, lift = f.lift / 1000, high = f.high / 1000;
    // At 100% these are the spreads that every effect had before they could be set.
    const lives = f.varyLife / 100, speeds = f.varySpeed / 100, cool = f.cool / 100;
    for (let j = 0; j < count; j++) {
      const index = this.active < capacity ? this.active++ : this.cursor++ % capacity;
      const slot = this.slots[index] ??= particle();
      // Stable across frames and independent of simulation random numbers.
      slot.priority = (Math.imul(this.seed ^ (this.seed >>> 16), 2654435761) >>> 0) / 4294967296;
      slot.style = f;
      slot.simple = simple;
      slot.scale = f.varySize ? scale * (1 + (f.varySize / 100) * (((slot.priority * 7919) % 1) * 1.6 - 0.8)) : scale;
      slot.fade = fade;
      slot.age = -f.delay * 0.001;
      slot.ttl = f.life * 0.001 * (0.65 * lives + (1 - lives) + this.random() * 0.55 * lives);
      const a = this.random() * 6.283,
        r = f.shape === "Ring" ? 1 : Math.sqrt(this.random()),
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      slot.p.set(0, 0, 0);
      let rise = 0;
      if (f.shape === "Ball") {
        // Evenly in every direction.
        rise = this.random() * 2 - 1;
        const flat = Math.sqrt(1 - rise * rise);
        slot.p.set(Math.sin(a) * flat, rise, Math.cos(a) * flat);
        slot.v.copy(slot.p);
        slot.p.multiplyScalar(area * Math.cbrt(this.random()));
      } else if (f.shape === "Box") slot.p.set((this.random() - 0.5) * area, this.random() * high, (this.random() - 0.5) * area);
      else if (area) slot.p.set(x, 0, z).multiplyScalar(area);
      if (high && f.shape !== "Box" && f.shape !== "Ball") slot.p.y += ((slot.priority * 104729) % 1) * high;
      if (lift) slot.p.y += lift;
      slot.core.copy(core);
      slot.floor = origin.y;
      slot.p.applyQuaternion(this.q).add(origin);
      const spread = f.spread * 0.01;
      if (f.shape !== "Ball") slot.v.set(x * spread, f.shape === "Cone" ? 1 - r * spread * 0.7 : this.random(), z * spread);
      if (f.aim) slot.v.applyQuaternion(this.aim(f));
      slot.v.multiplyScalar(f.speed * 0.001 * (0.45 * speeds + (1 - speeds) + this.random() * speeds)).applyQuaternion(this.q);
      if (cool) {
        // Cooler edges burn out sooner than the buoyant centre.
        const edge = Math.min(1, slot.p.distanceTo(core) * 1.38);
        slot.v.multiplyScalar(1 + cool * (0.22 - 0.7 * edge));
        slot.ttl *= 1 + cool * (0.08 - 0.36 * edge);
      }
      slot.hard = flame ? -1 - this.random() : f.edge / 100;
    }
  }
  private tilt = new T.Quaternion();
  private bend = new T.Euler();
  private aim(f: FullLayer) {
    return this.tilt.setFromEuler(this.bend.set((f.aim * Math.PI) / 180, (f.bearing * Math.PI) / 180, 0, "YXZ"));
  }
  tick(
    elapsed: number,
    windX: number,
    windZ: number,
    accept?: (p: T.Vector3) => boolean,
    gusts?: Motion[],
    signal?: (c: number) => boolean,
  ) {
    this.born = 0;
    this.time += elapsed;
    // Channel and direction are shared for this step. Falloff still depends
    // on each sprite's position after applying the preceding gusts.
    let flows = 0;
    if (this.active && gusts) for (const gust of gusts) {
      if (gust.site.channel && !signal?.(gust.site.channel)) continue;
      const flow = this.flows[flows++] ??= { gust, x: 0, z: 0 };
      const angle = gust.yaw;
      flow.gust = gust;
      flow.x = Math.cos(angle);
      flow.z = Math.sin(angle);
    }
    this.flows.length = flows;
    let eligible = 0, area = 0, alive = 0, turning = false;
    for (let i = 0; i < this.active; i++) {
      const s = this.slots[i];
      // A trigger burst starts now. The elapsed time belongs to the previous
      // frame, which may have lasted longer than the entire burst.
      const dt = s.age === 0 && s.style.instant ? Math.min(.004, elapsed) : elapsed;
      if ((s.age += dt) >= s.ttl) {
        s.ttl = 0;
        continue;
      }
      const f = s.style;
      // Waiting for its turn, unseen and unmoved.
      if (s.age < 0) {
        if (alive !== i) {
          this.slots[i] = this.slots[alive];
          this.slots[alive] = s;
        }
        alive++;
        continue;
      }
      const t = s.age / s.ttl;
      s.v.multiplyScalar(Math.max(0, 1 - f.drag * dt * 0.03));
      s.v.y += f.gravity * dt;
      s.p.addScaledVector(s.v, dt);
      if (f.pull && dt > 0) {
        // Entrained flow across the plume, then apply external wind and masks.
        const wave = (this.time * f.weavePace) / 10 - s.p.y * 4 + s.core.x, weave = f.weave / 1000;
        const pull = Math.min(1, dt * (2.8 + 4 * t) * (f.pull / 100));
        s.p.x += (s.core.x + weave * Math.sin(wave) - s.p.x) * pull;
        s.p.z += (s.core.z + 0.55 * weave * Math.cos(wave * 1.27) - s.p.z) * pull;
      }
      if (f.swirl) {
        // Around the upright line through the middle of the effect.
        const angle = (f.swirl * dt * Math.PI) / 180, c = Math.cos(angle), n = Math.sin(angle);
        const dx = s.p.x - s.core.x, dz = s.p.z - s.core.z;
        s.p.x = s.core.x + dx * c + dz * n;
        s.p.z = s.core.z + dz * c - dx * n;
      }
      if (f.wander) {
        // Each its own way: three slow waves, out of step with every other particle's.
        const own = s.priority * 97, clock = this.time + own, k = (f.wander / 100) * dt;
        s.p.x += k * Math.sin(clock * 1.7 + own);
        s.p.y += k * 0.5 * Math.sin(clock * 2.3 + own * 1.9);
        s.p.z += k * Math.cos(clock * 1.3 + own * 2.7);
      }
      s.p.x += windX * f.wind * 0.01 * dt;
      s.p.z += windZ * f.wind * 0.01 * dt;
      for (let k = 0; k < flows; k++) {
        const flow = this.flows[k];
        const strength = flow.gust.weight(s.p) * dt * 12;
        s.p.x += strength * flow.x;
        s.p.z += strength * flow.z;
      }
      if (f.floor !== "None" && s.p.y < s.floor) {
        if (f.floor === "Vanish") {
          s.ttl = 0;
          continue;
        }
        s.p.y = s.floor;
        if (f.floor === "Stop") s.v.set(0, 0, 0);
        else s.v.set(s.v.x * 0.8, Math.abs(s.v.y) * (f.bounce / 100), s.v.z * 0.8);
      }
      if (accept && !accept(s.p)) {
        s.ttl = 0;
        continue;
      }
      if (alive !== i) {
        this.slots[i] = this.slots[alive];
        this.slots[alive] = s;
      }
      s.width = (f.start + (f.end - f.start) * t) * 0.001 * s.scale;
      if (f.swell) s.width *= 1 + (f.swell / 100) * Math.sin(Math.PI * t);
      const bulk = bulkOf(f);
      let cost = this.eyeCount ? -1 : 0;
      for (let j = 0; j < this.eyeCount; j++)
        cost = Math.max(cost, this.eyes[j].area(s.p, s.width, bulk, s.v, cost >= 0));
      if (cost >= 0) {
        s.cost = cost;
        area += cost;
        this.candidates[eligible++] = alive;
      }
      alive++;
    }
    this.active = alive;
    // Thin heavily overlapping quads before upload. One stable selection
    // for both eyes, aiming at one screen of transparent fill per eye.
    // Preserve sparse emitters. Under sustained pressure reduce the
    // close-fill ceiling and thin only dense batches. Feather the stable
    // selection boundary so individual sparks do not switch on en masse.
    this.filling = area / 4;
    const load = T.MathUtils.clamp(this.pressure,0,1);
    // Additional pressure relief applies only to clouds. Keep the existing
    // selection untouched in a mixed batch (e.g. muzzle sparks plus smoke).
    const dense=quality.smoke===2 && load>.5 && area>2.5 && eligible>=64 &&
      this.candidates.subarray(0,eligible).every(i=>{
        const f=this.slots[i].style;
        return !f.glow&&!f.trail&&f.edge<55&&(f.look==="Cloud"||f.look==="Soft");
      });
    if(dense)this.plumes.clear();
    const limit = 4 - 1.5 * load - (dense?load-.5:0);
    const fill = area > limit ? limit / area : 1;
    const fraction = Math.min(fill, 1 - .3 * load * T.MathUtils.smoothstep(eligible,128,600));
    const band = Math.min(.1, 1 - fraction);
    const compensation = 1 + .3 * Math.min(load, 1 - fraction);
    // A probability alone cannot cap fill. Many identical emitters can
    // have the same priority, so charge actual selected geometry as well.
    let n = 0, remaining = limit, extended = false;
    this.contacts.reset();
    for (let j = 0; j < eligible; j++) {
      const s = this.slots[this.candidates[j]];
      let keep=false;
      if(dense){
        // Birth centres persist as the sprites wander. Retain one visible
        // puff per source before applying the more restrictive screen cap.
        const p=s.core,k=p.x*73856093+p.y*19349663+p.z*83492791+s.style.seed;
        if(!this.plumes.has(k)){this.plumes.add(k);keep=true;}
      }
      if (!keep && (s.priority >= fraction * (1 + band) || s.cost > remaining && !bulkOf(s.style).before)) continue;
      remaining -= s.cost;
      const weight = !keep && band && s.priority > fraction * (1 - band) ?
        (fraction * (1 + band) - s.priority) / (2 * band * fraction) : 1;
      const t = s.age / s.ttl, f = s.style, { from, mid, to } = inkOf(f);
      // How far along its colors it is, and how far into fading away.
      const at = f.midAt / 100, first = mid && t < at ? from : mid ?? from, last = mid && t < at ? mid : to;
      const u = mid ? (t < at ? t / at : (t - at) / (1 - at)) : t;
      const out = f.fadeOut === 100 ? t : Math.max(0, (t - 1 + f.fadeOut / 100) / (f.fadeOut / 100));
      let shown = f.opacity * 0.01 * (1 - out * out) * s.fade * weight * compensation;
      if (f.fadeIn && t < f.fadeIn / 100) shown *= t / (f.fadeIn / 100);
      if (f.twinkle) shown *= 1 - (f.twinkle / 100) * (0.5 + 0.5 * Math.sin(this.time * (5 + 6 * s.priority) + s.priority * 97));
      this.pos.setXYZ(n, s.p.x, s.p.y, s.p.z);
      const lit = this.lighting && (f.look==="Soft" || f.look==="Cloud") && !f.trail && f.edge<55 && !f.glow
        ? this.lighting.at(s.p) : undefined;
      this.rgba.setXYZW(
        n,
        (first.r * (1 - u) + last.r * u) * (lit?.r ?? 1),
        (first.g * (1 - u) + last.g * u) * (lit?.g ?? 1),
        (first.b * (1 - u) + last.b * u) * (lit?.b ?? 1),
        Math.min(1, shown),
      );
      this.radius.setXY(n, s.width, s.hard);
      this.contacts.add(s.p, s.width, f);
      // Preserve blend order while compacting the indices in place (n <= j).
      this.candidates[n] = this.candidates[j];
      extended ||= !s.simple;
      if (!s.simple && turns(f)) {
        turning = true;
        this.motion.setXYZW(n, s.v.x, s.v.y, s.v.z,
          (f.tumble ? s.priority * 40 : 0) + ((f.spin * s.age * Math.PI) / 180) * (s.priority > 0.5 ? 1 : -1));
      }
      n++;
    }
    // A hidden, expired or budgeted-out custom emitter costs no table
    // fetches. If either eye needs a custom look, send rows for both.
    if (extended) for (let i = 0; i < n; i++) {
      const s = this.slots[this.candidates[i]];
      this.kin.setXY(i, this.row(s.style), s.priority);
    }
    if (this.contacts.finish()) {
      this.mesh.material = extended ? this.softLooks ??= this.material(true,true) : this.softDots ??= this.material(false,true);
    } else this.mesh.material = extended ? this.looks! : this.dots;
    this.submittedFill = (limit - remaining) / 4;
    this.instanceBytes = 0;
    this.mesh.visible = n > 0;
    this.count = this.geometry.instanceCount = n;
    if (n) {
      this.upload(this.pos, n);
      this.upload(this.rgba, n);
      this.upload(this.radius, n);
      if (extended) this.upload(this.kin, n);
      if (turning) this.upload(this.motion, n);
    }
  }
}
export function playTone(audio: WorldKit["audio"], tone: Response["tone"], level = 1) {
  const ctx = audio.context;
  if (tone === "Off" || ctx.state !== "running") return;
  const o = ctx.createOscillator(),
    g = ctx.createGain(),
    now = ctx.currentTime;
  const freq = { Knock: 134, Ring: 1270, Splash: 315, Crackle: 87 }[tone];
  const end = now + (tone === "Ring" ? 0.42 : tone === "Crackle" ? 0.04 : 0.15);
  o.type = tone === "Ring" ? "sine" : "triangle";
  o.frequency.setValueAtTime(freq, now);
  o.frequency.exponentialRampToValueAtTime(tone === "Splash" ? 800 : tone === "Ring" ? 1120 : 42, end);
  g.gain.setValueAtTime(0.05 * level, now);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  o.connect(g).connect(audio.effects);
  o.start(now);
  o.stop(end);
}
