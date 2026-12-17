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
export class Particles {
  private slots = Array.from({ length: capacity }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    from: new T.Color(),
    to: new T.Color(),
    age: 0,
    ttl: 0,
    style:base.Fire as Pick<typeof base.Fire,'drag'|'gravity'|'wind'|'opacity'|'start'|'end'>,
    hard: 0,
  }));
  private pos = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
  private rgba = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
  private radius = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(T.DynamicDrawUsage);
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
    this.count = this.cursor = 0;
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
        float phase=dot(centerFX,vec3(13.,6.,17.));
        // Lift the billboard's core off the floor. Vary silhouettes in the
        // vertex stage so a dense patch doesn't repeat a single sprite.
        p.y+=size*(.52+position.y*(1.98+.43*sin(phase)));
        p.x+=size*(position.x+.24*sin(phase+position.y*2.6)*(position.y+.5));
      }else p.xy+=position.xy*size;
      col=vec4(pigment.rgb,pigment.a*smoothstep(.05,.35,-p.z));
      sprite=vec3(position.xy*2.,diameter.y);
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `
    varying vec4 col;
    varying vec3 sprite;
    void main(){
      float r=dot(sprite.xy,sprite.xy);
      float mask=1.-smoothstep(max(0.,sprite.z),.99,r);
      if(sprite.z<0.){
       vec2 flame=sprite.xy;
       flame.x+=sin(9.*flame.y+col.a*6.)*.085;
       flame.x*=1.46+.92*flame.y;
       float heat=1.-dot(flame,flame);
       float alpha=smoothstep(.0,.7,heat)*col.a*(1.-smoothstep(.64,1.,abs(sprite.x)));
       gl_FragColor=vec4(col.rgb*(.43+max(0.,heat)*.82)+vec3(.62,.31,.08)*smoothstep(.52,.98,heat),alpha*.72);
      }else
      gl_FragColor=vec4(col.rgb,mask*col.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new T.Mesh(g, mat);
    this.mesh.name = "forge-particles";
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  emit(kit: Effects, key: Burst, origin: T.Vector3, normal = up, amount = 1, seed = 1) {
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
      if (key === "Fire") slot.p.y += 0.06;
      slot.p.applyQuaternion(this.q).add(origin);
      const spread = f.spread * 0.01;
      slot.v
        .set(x * spread, f.shape === "Cone" ? 1 - r * spread * 0.7 : this.random(), z * spread)
        .multiplyScalar(f.speed * 0.001 * (0.45 + this.random()))
        .applyQuaternion(this.q);
      slot.from.set(f.tint);
      slot.to.set(f.fade);
      slot.hard = key === "Fire" ? -1 : key === "Chips" || key === "Shards" || key === "Sparks" ? 0.68 : 0;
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
