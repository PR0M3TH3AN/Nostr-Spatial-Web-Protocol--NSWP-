import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import { waters, type WaterStyle } from "./catalog.js";
import { Landscape, N, DRY } from "./landscape.js";
import type { Wind } from "./wind.js";
import { weatherTile } from "./weathering.js";

// One mesh, no scene refraction, depth copy, screen-space pass or simulation.
// Coalesce horizontal runs. Tall steps along a channel make a foamy spill.
export function waterGeometry(plan: Landscape) {
  const positions: number[] = [],
    currents: number[] = [],
    indices: number[] = [];
  const h = plan.levels,
    v = plan.flow,
    grade = plan.grade;
  // Still water has a single height right out to the edge. Nearby channel
  // samples share corners along gradients. A drop gets its own vertical face.
  const moving = (i: number) => v[2 * i] !== 0 || v[2 * i + 1] !== 0;
  function corner(x: number, z: number, i: number) {
    if (!moving(i)) return h[i] / 1000;
    let sum = 0,
      n = 0;
    for (let j = Math.max(0, z - 1); j <= Math.min(N - 1, z); j++)
      for (let k = Math.max(0, x - 1); k <= Math.min(N - 1, x); k++) {
        const a = k + j * N;
        if (h[a] === DRY || Math.abs(h[i] - h[a]) > 420) continue;
        if (!moving(a)) return h[a] / 1000;
        sum += h[a];
        n++;
      }
    return sum / n / 1000;
  }
  function emit(i: number, wall: boolean) {
    const k = positions.length / 3 - 4;
    for (let n = 0; n < 4; n++) currents.push(v[i * 2] / 100, v[i * 2 + 1] / 100, wall ? 1 : (grade[i] / 255) * 0.94, wall ? 1 : 0);
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N;) {
      const a = i + j * N;
      if (h[a] === DRY) {
        i++;
        continue;
      }
      let end = i + 1;
      if (!moving(a)) while (end < N && h[j * N + end] === h[a] && !moving(j * N + end)) end++;
      const left = i * 0.25 - 32,
        right = end * 0.25 - 32,
        top = j * 0.25 - 32,
        bottom = top + 0.25;
      positions.push(
        left,
        corner(i, j, a),
        top,
        left,
        corner(i, j + 1, a),
        bottom,
        right,
        corner(end, j + 1, a),
        bottom,
        right,
        corner(end, j, a),
        top,
      );
      emit(a, false);
      for (let x = i; x < end; x++) {
        const p = x + j * N;
        for (let side = 0; side < 4; side++) {
          const b = side === 0 ? p - 1 : side === 1 ? p + 1 : side === 2 ? p - N : p + N;
          if ((side === 0 && x === 0) || (side === 1 && x === N - 1) || b < 0 || b >= N * N || h[b] === DRY || h[p] - h[b] <= 420)
            continue;
          if (!moving(p) && !moving(b)) continue;
          const l = x + Number(side === 1),
            t = j + Number(side === 3),
            u = l + Number(side >= 2),
            w = t + Number(side < 2);
          const x0 = l * 0.25 - 32,
            z0 = t * 0.25 - 32,
            x1 = u * 0.25 - 32,
            z1 = w * 0.25 - 32;
          positions.push(x0, corner(l, t, p), z0, x1, corner(u, w, p), z1, x1, corner(u, w, b), z1, x0, corner(l, t, b), z0);
          emit(p, true);
        }
      }
      i = end;
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("current", new T.Float32BufferAttribute(currents, 4));
  g.setIndex(indices);
  return g;
}

export class Water {
  private time = { value: 0 };
  private tint = new T.Color();
  private deep = new T.Color();
  private haze = new T.FogExp2(0, 0);
  private prior?: T.Scene["fog"];
  private underwater = false;

  private release?: () => void;
  private plan?: Landscape;
  private style?: WaterStyle;
  private mesh = new T.Mesh(
    new T.BufferGeometry(),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      uniforms: {
        submerged: { value: false },
        clockS: this.time,
        waterColor: { value: this.tint },
        depthColor: { value: this.deep },
        grain: { value: weatherTile() },
      },
      vertexShader: `
      attribute vec4 current;
      varying vec3 p,eye; varying vec4 flow;
      void main(){
        p=position;flow=current;
        vec4 world=modelMatrix*vec4(position,1.);
        eye=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
      fragmentShader: `
      varying vec3 p,eye; varying vec4 flow;
      uniform sampler2D grain;
      uniform bool submerged;
      uniform float clockS;
      uniform vec2 forgeDrift;
      uniform vec3 waterColor, depthColor;
      void main(){
        bool wall=flow.w>.5;
        float rush=smoothstep(.01,.86,flow.z);
        float speed=mix(.057,.59,rush);
        vec2 uv=wall?vec2((p.x+p.z)*.74,p.y*.15+clockS*.83):p.xz*.16-flow.xy*clockS*speed;
        if(!wall)uv-=forgeDrift*(1.-min(1.,length(flow.xy)));
        vec4 a=texture2D(grain,uv+vec2(.023,.011)*clockS);
        vec4 b=texture2D(grain,uv.yx*1.72-vec2(.014,.026)*clockS);
        float rim=pow(1.-abs(normalize(eye).y),3.);
        float shine=smoothstep(.58,.73,a.r*.55+b.r*.45);
        float crest=smoothstep(.72,.94,1.-abs(a.r+b.g-1.)*4.);
        shine+=crest*(.12+.25*length(flow.xy));
        vec3 c=mix(depthColor,waterColor,.33+.5*a.r+.15*b.g);
        float streak=smoothstep(.32,.77,a.r*.6+b.g*.4);
        float foam=rush*(.29+.57*streak+.14*crest);
        float spec=smoothstep(.82,.97,a.g*.5+b.g*.5+rim*.15);
        c+=vec3(.21,.30,.35)*spec;

        c=mix(c,vec3(.51,.83,.91),min(1.,.36*rim+.45*shine));
        c=mix(c,vec3(.91,.99,1.),foam);
        if(submerged)c=mix(c,depthColor,1.-exp(-.11*length(eye)));
        gl_FragColor=vec4(c, min(.98,.58+.22*rim+.12*shine+.32*foam));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  get submerged() {
    return this.underwater;
  }
  constructor(group: T.Group, wind: Wind) {
    this.mesh.material.uniforms.forgeDrift = wind.drift;
    this.mesh.name = "forge-water";
    this.mesh.visible = false;
    group.add(this.mesh);
  }
  rebuild(plan: Landscape | undefined, style: WaterStyle) {
    this.plan = plan;
    this.mesh.visible = !!plan?.wet;
    this.mesh.geometry.dispose();
    this.mesh.geometry = this.mesh.visible ? waterGeometry(plan!) : new T.BufferGeometry();
    this.style = style;
    const [shallow, deep] = waters[style];
    this.tint.setHex(shallow);
    this.deep.setHex(deep);
    this.haze.color.copy(this.deep);
  }
  private sound(kit: WorldKit, on: boolean) {
    const { context: ctx, effects } = kit.audio,
      t = ctx.currentTime;
    if (on) {
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain();
      filter.type = "lowpass";
      filter.frequency.value = 135;
      filter.Q.value = 4;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(0.27, t, 0.16);
      source.loop = true;
      source.buffer = buffer;
      source.connect(filter).connect(gain).connect(effects);
      source.start();

      const lift = kit.holdMusicBack("forge-water");
      this.release = () => {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.07);
        source.stop(ctx.currentTime + 0.35);
        lift();
      };
    } else {
      this.release?.();
      this.release = undefined;
    }
    // Air bubbles at the crossing, through the kit effects bus and limiter.
    for (let i = 0; i < 4; i++) {
      const a = t + i * 0.062,
        osc = ctx.createOscillator(),
        g = ctx.createGain();
      osc.frequency.setValueAtTime(155 + i * 50, a);
      osc.frequency.exponentialRampToValueAtTime(345 + i * 90, a + 0.09);
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(0.028, a + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, a + 0.1);
      osc.connect(g).connect(effects);
      osc.start(a);
      osc.stop(a + 0.11);
    }
  }
  update(kit: WorldKit, dt: number, offset: number, overview: boolean, sky: number) {
    if (!this.mesh.visible && !this.underwater) return;
    if (kit.controls.theme.motion) this.time.value += dt;
    const head = kit.head;
    const depth = overview || !this.mesh.visible ? -100 : this.plan!.level(head.x * 1000, head.z * 1000) / 1000 - head.y - offset;
    const wet = depth > (this.underwater ? -0.035 : 0.015);
    if (wet !== this.underwater) {
      this.underwater = wet;
      this.mesh.material.uniforms.submerged.value = wet;
      if (wet) {
        this.prior = kit.scene.fog;
        kit.scene.fog = this.haze;
      } else {
        kit.scene.fog = this.prior ?? null;
        kit.scene.background = new T.Color(sky);
      }
      this.sound(kit, wet);
      kit.note("forge-submerged", wet);
    }
    if (wet) {
      kit.scene.background = this.haze.color;
      this.haze.density = (this.style === "Marsh" ? 0.19 : 0.105) + Math.min(0.15, Math.max(0, depth) * 0.023);
    }
  }
}
