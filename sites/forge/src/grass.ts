import * as T from "three";
import type { Detail } from "./detail.js";
import type { Growth } from "./growth.js";
import { shape, stream } from "./plant-recipe.js";
import type { Paint } from "./catalog.js";

// One review switch for the built-in kind, independent of tree quality and of saved data.
export const grassByDefault = false;
const maxSlope = .9;
const stereo = {near: 3.5, middle: 7, end: 14}, desk = {near: 4.5, middle: 10, end: 20};
export const grassRange = (xr: boolean) => xr ? stereo : desk;

/** Prefixes of the same bunch. A blade has already folded into its root when its tier leaves the batch.
 * The spare 35 cm covers the shared eye's 20 cm resampling step. Never move surviving roots to fill gaps. */
export function grassBlades(form: Growth | undefined, detail: Detail, xr: boolean) {
  const roll = stream(form?.seed ?? 359), { put, index, done } = shape();
  const { near, middle, end } = grassRange(xr);
  const density = form?.density ?? 4, thin = xr ? 3 : 4;
  const clumps = density + 2, mid = clumps * (xr ? 2 : 3);
  const count = detail === 0 ? thin : detail === 1 ? mid : clumps * (xr ? 4 : 8);
  const spread = (form?.spread ?? 100) / 100, high = (form?.height ?? 100) / 100;
  const lean = (form?.lean ?? 0) / 100;
  const bunches = Array.from({length: clumps}, (_, j) => {
    const a = j * 2.4 + roll() * .55, r = j ? .21 + .24 * roll() : .04;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: .22 + .17 * roll(), turn: roll() * 6.28 };
  });
  const foot: number[] = [], p = new T.Vector3(), n = new T.Vector3();
  let radiusSq = 0;
  for (let i = 0; i < count; i++) {
    const group = bunches[i % clumps], age = Math.floor(i / clumps);
    const a = group.turn + age * 2.4 + roll() * .55, dx = Math.cos(a), dz = Math.sin(a);
    const outward = .015 + roll() * .074;
    const x = spread * (group.x + dx * outward), z = spread * (group.z + dz * outward);
    // Retain some old bent stems even in the shorter headset prefix.
    const old = i === 2*clumps || i === 3*clumps+1;
    const length = group.h * (.70 + .36 * roll()), curl = Math.max(old ? .99 : 0, roll() ** 2);
    const arc = length * (.18 + .74 * curl), twist = roll() * 1.2 - .6;
    const width = (.006 + roll() * .005) * (i < thin ? 1.23 : 1);
    const dry = roll() < .12 || old, tone = .85 + .22 * roll();
    const c = dry ? new T.Color(1.82, .97, .61) : new T.Color(.78 + roll() * .20, 1, .67 + roll() * .20);
    if (!dry && form?.hue) c.offsetHSL(form.hue / 360, 0, 0);
    const stop = (i < thin ? end : i < mid ? middle : near) - .35;
    const start = stop * (.52 + roll() * .23);
    const steps = xr || i < mid ? 2 : 4;
    const rise = maxSlope * Math.hypot(x,z);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, bend = arc * t * (.18 + .82 * t);
      // Old blades arch down in their last quarter. Keep a fine, finite tip across both edges.
      const y = high * (length * (t - .73 * curl * t ** 4) - .065 * (1 - t));
      const w = spread * width * (1 - .92 * t ** 2.7), turn = a + t * twist;
      for (const side of [-1, 1]) {
        const u = -Math.sin(turn) * w * side, v = Math.cos(turn) * w * side;
        p.set(x + spread * dx * bend + u + lean * Math.max(0,y), y, z + spread * dz * bend + v);
        // Bound the hill offset and the widest ribbon. ViewInstances adds wind separately.
        const farX = p.x + 1.25*u, farZ = p.z + 1.25*v;
        radiusSq = Math.max(radiusSq, Math.max(farX*farX+farZ*farZ,p.x*p.x+p.z*p.z)+(Math.abs(y)+rise)**2);
        n.set(-dx * .24 - dz * side * .12, 1, -dz * .24 + dx * side * .12).normalize();
        const at = put(p, n, c, tone * (.36 + .76 * t + side * .045), u, v,
          y > 0 ? .13 * t * t * length / .35 * high : 0, -1);
        foot.push(x, z, start, stop);
        if (k && side === 1) index.push(at-3, at-2, at, at-3, at, at-1);
      }
    }
  }
  const g = done();
  g.setAttribute("grassFoot", new T.Float32BufferAttribute(foot, 4));
  g.boundingSphere = new T.Sphere(new T.Vector3(), Math.sqrt(radiusSq));
  return g;
}

type Root = { kind: string; matrix: T.Matrix4; form?: Growth };
/** The field is tied to planted ground, never to the eye. R is cover, GB height premultiplied
 * by R (so a filtered edge has the right height even at a cave mouth), A the shade at the foot. */
export class GrassField {
  readonly data: Uint8Array;
  readonly side: number;
  constructor(readonly width: number) {
    this.side = Math.min(1024, Math.ceil(width * 3));
    this.data = new Uint8Array(this.side ** 2 * 4);
  }
  stamp(root: Root) {
    const {data, side, width} = this, m = root.matrix.elements;
    const scale = side / width, u = m[12] * scale + side / 2 - .5, v = m[14] * scale + side / 2 - .5;
    const r = Math.max(1.16, .84 * m[5] * (root.form?.spread ?? 100) / 100 * scale);
    const height = Math.max(0, m[13] + 128) * 127 / 255;
    for (let j = Math.max(0, Math.ceil(v-r)); j <= Math.min(side-1, v+r); j++) {
      for (let i = Math.max(0, Math.ceil(u-r)); i <= Math.min(side-1, u+r); i++) {
        const d = ((u-i)**2 + (v-j)**2) / (r*r), at = 4 * (i + side*j);
        const gain = Math.round((1-d) * 255);
        if (gain <= 0) continue;
        const contact = (1-d) * (1-d);
        data[at+3] = Math.max(data[at+3], Math.round(255 * contact * contact));
        if (gain <= data[at]) continue;
        const y = Math.round(height * gain);
        data[at] = gain;
        data[at+1] = y >> 8;
        data[at+2] = y & 255;
      }
    }
    return (2*r+1)**2;
  }
  // Approximate the lie of a meadow from neighbouring root heights. No extra soil probes during a stroke.
  private rise(i: number, j: number, y: number) {
    if (i < 0 || j < 0 || i >= this.side || j >= this.side) return 0;
    const k = 4 * (i + this.side*j), d = this.data;
    if (d[k] < 32) return 0;
    const h = (256 * d[k+1] + d[k+2]) * 255 / (127 * d[k]) - 128 - y;
    return Math.abs(h) > 1.4 ? 0 : h;
  }
  slope(m: number[], out: T.Color) {
    const scale = this.side / this.width, step = Math.max(1, Math.round(.85 * scale));
    const i = Math.floor(m[12] * scale + this.side / 2), j = Math.floor(m[14] * scale + this.side / 2);
    out.r = (this.rise(i+step,j,m[13]) - this.rise(i-step,j,m[13])) * scale / (2*step);
    out.g = (this.rise(i,j+step,m[13]) - this.rise(i,j-step,m[13])) * scale / (2*step);
    const d2 = out.r*out.r+out.g*out.g;
    if (d2>maxSlope*maxSlope) {
      const gain = maxSlope/Math.sqrt(d2);
      out.r *= gain;
      out.g *= gain;
    }
  }
}

const land = `
  vec4 tuft = texture2D(grassMap, vGrassLand.xz / grassWidth + .5);
  float grassY = dot(tuft.gb,vec2(256.,1.)) * (255./127.) / max(.001,tuft.r) - 128.;
  float grassMix = smoothstep(.01,.70,tuft.r) * smoothstep(.33,.75,vGrassLand.w)
    * (1.-smoothstep(.4,1.1,abs(grassY-vGrassLand.y)));
  vec2 grassP = vGrassLand.xz;
  float grassPatch = sin(dot(grassP,vec2(.87,.43))) * sin(dot(grassP,vec2(-.31,.68)));
  vec2 grassCell = mat2(11.,-3.,6.,5.) * grassP + vec2(3.,2.) * grassPatch;
  float grain = fract(52.982*fract(dot(floor(grassCell),vec2(.06711056,.00583715))))-.5;
  grain *= 1.-smoothstep(.45,1.5,max(fwidth(grassCell.x),fwidth(grassCell.y)));
  vec3 turfTint = grassTint * vec3(.88,1.,.79) * (.89 + .11*grassPatch + .23*grain);
  diffuseColor.rgb = mix(diffuseColor.rgb,turfTint,.62*grassMix) * (1.-.23*tuft.a*grassMix);
`;

export class Grass {
  private readonly grounds: T.Material[] = [];
  private readonly uniforms = {
    grassMap: {value: null as T.DataTexture | null}, grassWidth: {value: 1},
    grassTint: {value: new T.Color()},
  };
  private field?: GrassField;
  private work?: Generator<void, GrassField>;
  get pending() { return !!this.work; }
  private readonly packed = new T.Color();
  private blades?: T.MeshLambertMaterial;
  constructor(private readonly prepare: (shader: T.WebGLProgramParametersWithUniforms) => void) {}
  private readonly distances = {value: new T.Vector2()};
  xr = false;
  on = grassByDefault;

  paint(p: Paint) {
    const cover = this.uniforms.grassTint.value, [r,g,b] = p.grass;
    if (p.finishes?.grass?.color !== undefined) cover.setHex(p.finishes.grass.color);
    else cover.setRGB(r/1000,g/1000,b/1000);
    const day = p.season ?? 0;
    const autumn = Math.max(0, 1 - Math.abs(day-288)/52);
    cover.r *= 1 + .38*autumn;
    cover.g *= 1 - .12*autumn;
    cover.b *= 1 - .19*autumn;
    for (const k of ["r","g","b"] as const) cover[k] = T.MathUtils.clamp(cover[k], .025, 1);
  }
  /** Attach only to the three terrain materials. While off, preserve their original programs. */
  ground(...materials: T.Material[]) {
    for (const m of materials) {
      this.grounds.push(m);
      const prepare = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => key + (this.field || this.work ? "-grass" : "");
      m.onBeforeCompile = (shader, renderer) => {
        prepare(shader, renderer);
        if (!this.field && !this.work) return;
        Object.assign(shader.uniforms, this.uniforms);
        const varying = "varying vec4 vGrassLand;\n";
        shader.vertexShader = varying + shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\nvGrassLand=vec4(position,normal.y);");
        shader.fragmentShader = varying + "uniform sampler2D grassMap; uniform float grassWidth; uniform vec3 grassTint;\n" +
          shader.fragmentShader.replace("#include <alphamap_fragment>", land + "\n#include <alphamap_fragment>");
      };
    }
  }
  private *build(roots: readonly Root[], width: number) {
    const field = new GrassField(width);
    // A hand-scaled patch can cover thousands of texels. Bound the work
    // between clock checks by both the root count and its footprint.
    let texels = 0;
    for (let i=0; i<roots.length; i++) {
      if (roots[i].kind==="grass") texels += field.stamp(roots[i]);
      if (texels >= 4096 || i%64===63) { texels = 0; yield; }
    }
    return field;
  }
  refresh(roots: readonly Root[], width: number) {
    const active = !!(this.field || this.work);
    this.work = this.on && roots.length && this.grounds.length ? this.build(roots,width) : undefined;
    // Compile the ground once, even while filling the first map. A null sampler reads zero cover.
    if (active !== !!this.work) for (const m of this.grounds) m.needsUpdate = true;
    if (!this.work || width !== this.field?.width) this.install();
  }
  advance() {
    if (!this.work) return false;
    const start = performance.now();
    do {
      const step = this.work.next();
      if (step.done) {
        this.install(step.value);
        this.work = undefined;
        return true;
      }
    } while (performance.now()-start < .75);
    return false;
  }
  private install(field?: GrassField) {
    this.field = field;
    const map = this.uniforms.grassMap;
    if (field && map.value?.image.width === field.side) {
      map.value.image.data = field.data;
      map.value.needsUpdate = true;
      return;
    }
    map.value?.dispose();
    map.value = null;
    if (!field) return;
    const t = new T.DataTexture(field.data, field.side, field.side);
    t.minFilter = t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    map.value = t;
    this.uniforms.grassWidth.value = field.width;
  }
  /** Visibility swaps instance colour along with the transform. Use its two spare channels for slope. */
  parameters(root: Root, tone: number) {
    this.packed.setRGB(0,0,tone);
    this.field?.slope(root.matrix.elements, this.packed);
    return this.packed;
  }
  material(base: T.MeshLambertMaterial) {
    const {near,middle} = grassRange(this.xr);
    this.distances.value.set(near,middle);
    if (this.blades) return this.blades;
    const mat = this.blades = base.clone();
    mat.flatShading = false;
    mat.customProgramCacheKey = () => "forge-grass-blades";
    mat.onBeforeCompile = shader => {
      this.prepare(shader);
      shader.uniforms.grassTint = this.uniforms.grassTint;
      shader.uniforms.grassRange = this.distances;
      shader.vertexShader = "attribute vec4 grassFoot; uniform vec3 grassTint; uniform vec2 grassRange;\n" +
        shader.vertexShader.replace("#include <color_vertex>", `
          vec2 meadow = instanceMatrix[3].xz;
          float patchTone = sin(dot(meadow,vec2(.87,.43))) * sin(dot(meadow,vec2(-.31,.68)));
          vColor = vec4(color * grassTint * (instanceColor.b * (1.+.12*patchTone)),1.);
          mat2 yaw = mat2(instanceMatrix[0].xz,instanceMatrix[2].xz) / instanceMatrix[1].y;
          vec2 slope = instanceColor.rg * yaw;
        `).replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
          objectNormal.xz -= slope * .84;
        `).replace("#include <project_vertex>", `
          float rangeM = distance(instanceMatrix[3].xyz,forgeEye);
          float keep = 1.-smoothstep(grassFoot.z,grassFoot.w,rangeM);
          vec2 broaden = smoothstep(.55*grassRange,grassRange,vec2(rangeM));
          transformed.xz = mix(grassFoot.xy,transformed.xz+uv*dot(broaden,vec2(.45,.8)),keep);
          transformed.y = mix(-.045,transformed.y,keep) + dot(grassFoot.xy,slope);
          #include <project_vertex>`);
      // Both sides share the hill's diffuse normal. Keep the kit's transmitted sunlight and wind.
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\nnormal *= faceDirection;");
    };
    return mat;
  }
}
