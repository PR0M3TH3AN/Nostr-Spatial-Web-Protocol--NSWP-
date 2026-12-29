import type { Motion } from "./timeline.js";
import * as T from "three";
import { spriteFootprint } from "./sprite-footprint.js";
import { maxRate, preset, type Burst, type Effects, type Response } from "./fx-data.js";
import type { WorldKit } from "../../shared/world.js";

export const capacity = 3072;
const up = new T.Vector3(0, 1, 0);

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
const base = Object.fromEntries(
  (["Fire", "Chips", "Dust", "Sparks", "Dirt", "Splash", "Smoke", "Embers", "Steam", "Shards"] as Burst[]).map((k) => [
    k,
    preset(k),
  ]),
);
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
  area(p: T.Vector3, width: number, fire: boolean, radius: number, passed: boolean) {
    const planes = passed ? this.different : this.volume.planes;
    for (let i = 0; i < planes.length; i++) if (planes[i].distanceToPoint(p) < -radius) return -1;
    const m = this.transform.elements;
    const depth = Math.max(0.001, -(m[2]*p.x + m[6]*p.y + m[10]*p.z + m[14]));
    const size = Math.min(0.24, width * this.scale / depth);
    return size * size * this.magnification * (fire ? 3.9 : 1);
  }
  scale = 1;
}

function particle() {
  return {
    p: new T.Vector3(),
    core: new T.Vector3(),
    v: new T.Vector3(),
    from: new T.Color(),
    to: new T.Color(),
    age: 0,
    ttl: 0,
    style: base.Fire as Pick<typeof base.Fire, "drag" | "gravity" | "wind" | "opacity" | "start" | "end">,
    hard: 0,
    priority: 0,
    width: 0,
    scale: 1,
    fade: 1,
  };
}

export class Particles {
  // Reserve only the compact GPU buffers up front. Grow the CPU pool to
  // peak use and recycle dead slots immediately, even for very short bursts.
  private slots: ReturnType<typeof particle>[] = [];
  private active = 0;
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
  private pos = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
  private rgba = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
  private radius = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(T.DynamicDrawUsage);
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
  reset() {
    this.geometry.instanceCount = this.active = this.count = this.cursor = this.time = 0;
    this.mesh.visible = false;
  }
  constructor() {
    const g = this.geometry;
    spriteFootprint(g);
    g.setAttribute("centerFX", this.pos);
    g.setAttribute("pigment", this.rgba);
    g.setAttribute("diameter", this.radius);
    g.instanceCount = 0;
    const mat = new T.ShaderMaterial({
      uniforms: { wisps: { value: turbulence() } },
      premultipliedAlpha: true,
      vertexShader: `
    attribute vec3 centerFX;
    attribute vec4 pigment;
    attribute vec2 diameter;
    varying vec4 col;
    varying vec3 sprite;
    void main(){
      vec4 p=modelViewMatrix*vec4(centerFX,1.);
      float scale=length(modelViewMatrix[0].xyz);
      float size=min(diameter.x*scale,max(0.,-p.z)*.24);
      if(diameter.y<0.){
        float phase=diameter.y*6.+centerFX.y*5.;
        // Lift the billboard's core off the floor. Vary silhouettes in the
        // vertex stage so a dense patch doesn't repeat a single sprite.
        p.y+=size*(.67+position.y*(2.16+.7*sin(phase)));
        // Apply the original top-edge shear linearly at every new vertex.
        p.x+=size*(position.x*1.51+.38*sin(phase+1.3)*(position.y+.5));
      }else p.xy+=position.xy*size;
      col=vec4(pigment.rgb,pigment.a*smoothstep(.05,.35,-p.z));
      sprite=vec3(position.xy*2.,diameter.y<0.?diameter.y*6.-centerFX.y*4.:diameter.y);
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `
    varying vec4 col;
    varying vec3 sprite;
    uniform sampler2D wisps;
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
       float billow=textureGrad(wisps,uv,dx,dy).r-.5;
       float x=sprite.x+.4*billow+.17*h*sin(8.*h+sprite.z);
       float heat=1.-x*x*(1.1+1.9*h)-sprite.y*sprite.y+billow*.76;
       float alpha=smoothstep(-.22,.96,heat)*col.a*(1.-smoothstep(.49,1.,r));
       if(alpha==0.){ gl_FragColor=vec4(0.); return; }
       float core=smoothstep(.28,1.2,heat)*col.a;
       gl_FragColor=vec4(col.rgb*(.63+.68*core)+vec3(.5,.66,.095)*core*core,alpha*.59);
      }else
      gl_FragColor=vec4(col.rgb,(1.-smoothstep(sprite.z,.99,r))*col.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Hot gas emits more than it occludes. Light builds up where
      // tongues overlap. Other particles keep normal alpha blending.
      gl_FragColor.rgb*=gl_FragColor.a;
      if(sprite.z<0.)gl_FragColor.a*=.72;
    }`,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new T.Mesh(g, mat);
    this.mesh.name = "forge-particles";
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  emit(kit: Effects, key: Burst, origin: T.Vector3, normal = up, amount = 1, seed = 1, core = origin, scale = 1, fade = 1) {
    const f = kit.recipes?.[key] ?? base[key];
    this.q.setFromUnitVectors(up, normal);
    this.seed = Math.imul(f.seed + seed, 2654435761) >>> 0;
    for (let j = 0; j < Math.min(amount, maxRate); j++) {
      const index = this.active < capacity ? this.active++ : this.cursor++ % capacity;
      const slot = this.slots[index] ??= particle();
      // Stable across frames and independent of simulation random numbers.
      slot.priority = (Math.imul(this.seed ^ (this.seed >>> 16), 2654435761) >>> 0) / 4294967296;
      slot.style = f;
      slot.scale = scale;
      slot.fade = fade;
      slot.age = 0;
      slot.ttl = f.life * 0.001 * (0.65 + this.random() * 0.55);
      const a = this.random() * 6.283,
        r = Math.sqrt(this.random()),
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      slot.p.set(0, 0, 0);
      if (f.shape === "Disc") slot.p.set(x, 0, z).multiplyScalar(0.35);
      if (f.shape === "Box") slot.p.set(this.random() - 0.5, this.random() * 0.25, this.random() - 0.5);
      if (key === "Fire") {
        slot.core.copy(core);
        if (f.shape === "Cone") slot.p.set(x * 0.19, 0, z * 0.19);
        slot.p.y += 0.035;
      }
      slot.p.applyQuaternion(this.q).add(origin);
      const spread = f.spread * 0.01;
      slot.v
        .set(x * spread, f.shape === "Cone" ? 1 - r * spread * 0.7 : this.random(), z * spread)
        .multiplyScalar(f.speed * 0.001 * (0.45 + this.random()))
        .applyQuaternion(this.q);
      if (key === "Fire") {
        // Cooler edges burn out sooner than the buoyant centre.
        const edge = Math.min(1, slot.p.distanceTo(core) * 1.38);
        slot.v.multiplyScalar(1.22 - 0.7 * edge);
        slot.ttl *= 1.08 - 0.36 * edge;
      }
      slot.from.set(f.tint);
      slot.to.set(f.fade);
      slot.hard =
        key === "Fire" ? -1 - this.random() : key === "Chips" || key === "Shards" || key === "Sparks" ? 0.68 : 0;
    }
  }
  tick(
    dt: number,
    windX: number,
    windZ: number,
    accept?: (p: T.Vector3) => boolean,
    gusts?: Motion[],
    signal?: (c: number) => boolean,
  ) {
    this.time += dt;
    let eligible = 0, area = 0, alive = 0;
    for (let i = 0; i < this.active; i++) {
      const s = this.slots[i];
      if ((s.age += dt) >= s.ttl) {
        s.ttl = 0;
        continue;
      }
      const t = s.age / s.ttl,
        f = s.style;
      s.v.multiplyScalar(Math.max(0, 1 - f.drag * dt * 0.03));
      s.v.y += f.gravity * dt;
      s.p.addScaledVector(s.v, dt);
      if (s.hard < 0 && dt > 0) {
        // Entrained flow across the plume, then apply external wind and masks.
        const wave = this.time * 6 - s.p.y * 4 + s.core.x;
        const pull = Math.min(1, dt * (2.8 + 4 * t));
        s.p.x += (s.core.x + 0.2 * Math.sin(wave) - s.p.x) * pull;
        s.p.z += (s.core.z + 0.11 * Math.cos(wave * 1.27) - s.p.z) * pull;
      }
      s.p.x += windX * f.wind * 0.01 * dt;
      s.p.z += windZ * f.wind * 0.01 * dt;
      if (gusts)
        for (const m of gusts)
          if (!m.site.channel || signal?.(m.site.channel)) {
            const strength = m.weight(s.p) * dt * 12,
              angle = m.yaw;
            s.p.x += strength * Math.cos(angle);
            s.p.z += strength * Math.sin(angle);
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
      let cost = this.eyeCount ? -1 : 0;
      const fire = s.hard < 0, radius = s.width * (fire ? 2.5 : 0.72) + 0.15;
      for (let j = 0; j < this.eyeCount; j++)
        cost = Math.max(cost, this.eyes[j].area(s.p, s.width, fire, radius, cost >= 0));
      if (cost >= 0) {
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
    const load = T.MathUtils.clamp(this.pressure,0,1);
    const limit = 4 - 1.5 * load;
    const fill = area > limit ? limit / area : 1;
    const fraction = Math.min(fill, 1 - .3 * load * T.MathUtils.smoothstep(eligible,128,600));
    const band = Math.min(.1, 1 - fraction);
    const compensation = 1 + .3 * Math.min(load, 1 - fraction);
    let n = 0;
    for (let j = 0; j < eligible; j++) {
      const s = this.slots[this.candidates[j]];
      if (s.priority >= fraction * (1 + band)) continue;
      const weight = band && s.priority > fraction * (1 - band) ?
        (fraction * (1 + band) - s.priority) / (2 * band * fraction) : 1;
      const t = s.age / s.ttl, f = s.style;
      this.pos.setXYZ(n, s.p.x, s.p.y, s.p.z);
      this.rgba.setXYZW(
        n,
        s.from.r * (1 - t) + s.to.r * t,
        s.from.g * (1 - t) + s.to.g * t,
        s.from.b * (1 - t) + s.to.b * t,
        Math.min(1, f.opacity * 0.01 * (1 - t * t) * s.fade * weight * compensation),
      );
      this.radius.setXY(n, s.width, s.hard);
      n++;
    }
    this.mesh.visible = n > 0;
    this.count = this.geometry.instanceCount = n;
    if (n)
      for (const a of [this.pos, this.rgba, this.radius]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, a.itemSize * n);
        a.needsUpdate = true;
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
