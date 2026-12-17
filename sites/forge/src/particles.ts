import type { Motion } from "./timeline.js";
import * as T from "three";
import { preset, type Burst, type Effects, type Response } from "./fx-data.js";
import type { WorldKit } from "../../shared/world.js";

export const capacity = 256;
const up = new T.Vector3(0, 1, 0);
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

export class Particles {
  private slots = Array.from({ length: capacity }, () => ({
    p: new T.Vector3(),
    core: new T.Vector3(),
    v: new T.Vector3(),
    from: new T.Color(),
    to: new T.Color(),
    age: 0,
    ttl: 0,
    style: base.Fire as Pick<typeof base.Fire, "drag" | "gravity" | "wind" | "opacity" | "start" | "end">,
    hard: 0,
  }));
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
    for (const s of this.slots) s.ttl = 0;
    this.count = this.cursor = this.time = 0;
    this.mesh.visible = false;
  }
  constructor() {
    const quad = new T.PlaneGeometry();
    const g = this.geometry;
    g.setIndex(quad.index);
    g.setAttribute("position", quad.attributes.position);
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
        p.x+=size*(position.x*1.51+.38*sin(phase+position.y*2.6)*(position.y+.5));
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
      float mask=1.-smoothstep(max(0.,sprite.z),.99,r);
      if(sprite.z<0.){
       float h=sprite.y*.5+.5;
       float billow=texture2D(wisps,sprite.xy*vec2(.34,.54)+sprite.z*vec2(.021,.16)).r-.5;
       float x=sprite.x+.4*billow+.17*h*sin(8.*h+sprite.z);
       float heat=1.-x*x*(1.1+1.9*h)-sprite.y*sprite.y+billow*.76;
       float alpha=smoothstep(-.22,.96,heat)*col.a*(1.-smoothstep(.49,1.,r));
       float core=smoothstep(.28,1.2,heat)*col.a;
       gl_FragColor=vec4(col.rgb*(.63+.68*core)+vec3(.5,.66,.095)*core*core,alpha*.59);
      }else
      gl_FragColor=vec4(col.rgb,mask*col.a);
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
  emit(kit: Effects, key: Burst, origin: T.Vector3, normal = up, amount = 1, seed = 1, core = origin) {
    const f = kit.recipes?.[key] ?? base[key];
    this.q.setFromUnitVectors(up, normal);
    this.seed = Math.imul(f.seed + seed, 2654435761) >>> 0;
    for (let j = 0; j < Math.min(amount, 72); j++) {
      const slot = this.slots[this.cursor++ % capacity];
      slot.style = f;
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
    let n = 0;
    for (const s of this.slots) {
      if (!s.ttl) continue;
      if ((s.age += dt) >= s.ttl) {
        s.ttl = 0;
        continue;
      }
      const t = s.age / s.ttl,
        f = s.style;
      s.v.multiplyScalar(Math.max(0, 1 - f.drag * dt * 0.03));
      s.v.y += f.gravity * dt;
      s.p.addScaledVector(s.v, dt);
      if (s.hard < 0) {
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
              angle = (m.site.yaw * Math.PI) / 180;
            s.p.x += strength * Math.cos(angle);
            s.p.z += strength * Math.sin(angle);
          }
      if (accept && !accept(s.p)) {
        s.ttl = 0;
        continue;
      }
      this.pos.setXYZ(n, s.p.x, s.p.y, s.p.z);
      this.rgba.setXYZW(
        n,
        s.from.r * (1 - t) + s.to.r * t,
        s.from.g * (1 - t) + s.to.g * t,
        s.from.b * (1 - t) + s.to.b * t,
        f.opacity * 0.01 * (1 - t * t),
      );
      this.radius.setXY(n, (f.start + (f.end - f.start) * t) * 0.001, s.hard);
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
