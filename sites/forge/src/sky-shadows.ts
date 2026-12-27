import * as T from "three";
import { SkyAir, airVertex, airAtPoint, airFragment, airBlend } from "./sky-air.js";

// The weather tile's four broad hills in each direction. Average the neighbourhood
// of each knot once, so the grain that colours the clouds can't flicker on a leaf.
// Columns run along x. The same 16 numbers fit in one mat4 even on a bare roof.
function knots(tile: T.DataTexture) {
  const { data, width } = tile.image, step = width / 4, r = step / 4;
  const values = new T.Matrix4();
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    let sum = 0;
    for (let y = -r; y < r; y++) for (let x = -r; x < r; x++) {
      const u = (i * step + x + width) % width, v = (j * step + y + width) % width;
      sum += data![4 * (v * width + u)]!;
    }
    // Use the dome's base weight. The two much finer channels average
    // to mid-grey over a penumbra. A contrast boost here darkens clear gaps.
    values.elements[i * 4 + j] = .65 * sum / (4 * r * r * 255) + .35 * .5;
  }
  return values;
}

// Smooth interpolation across the wrap as well as between knots. In the
// shader, four triangle weights in parallel avoid indexing a uniform array.
function patch(k: number[], x: number, y: number) {
  const i = Math.floor(x * 4), j = Math.floor(y * 4);
  const a = T.MathUtils.smoothstep(x * 4 - i, 0, 1), b = T.MathUtils.smoothstep(y * 4 - j, 0, 1);
  const u = (i & 3) * 4, v = ((i + 1) & 3) * 4, s = j & 3, t = (j + 1) & 3;
  return (1 - a) * ((1 - b) * k[u + s]! + b * k[u + t]!) + a * ((1 - b) * k[v + s]! + b * k[v + t]!);
}

const field = `
uniform mat4 cloudKnots;
uniform vec2 cloudWind;
uniform vec4 cloudMask; // edge, shadow depth, reciprocal local sun, storm active
vec4 cloudWeights(float p) {
  vec4 w = max(1. - 4. * abs(fract(p + vec4(.5,.25,0.,-.25)) - .5), 0.);
  return w*w*(3.-2.*w);
}
float cloudPatch(vec2 p) {
  return dot(cloudWeights(p.y), cloudKnots * cloudWeights(p.x));
}
float cloudBody(vec2 q) {
  return cloudPatch(q-cloudWind);
}
`;
const info = "getDirectionalLightInfo( directionalLight, directLight );";
const project = "#include <project_vertex>";
// A knot-to-knot fade takes at least 83 horizontal metres even at maximum
// stretch. Map cover to opacity BEFORE interpolation to preserve that width.
export function cloudHeight(scale: number, stretch: number) {
  return Math.max(160, 332 * scale * Math.max(1, stretch));
}

export class CloudShadows {
  readonly air:SkyAir;
  private readonly density: number[];
  private x = new T.Vector4();
  private z = new T.Vector4();
  private inverse = new T.Matrix4();
  private uniforms = {
    cloudKnots: { value: new T.Matrix4() }, cloudWind: { value: new T.Vector2() },
    cloudMask: { value: new T.Vector4(0, 0, 1, 0) }, cloudEye: { value: new T.Vector2() },
    cloudX: { value: new T.Vector4() }, cloudZ: { value: new T.Vector4() },
  };
  private installed = new WeakSet<T.Material>();
  constructor(private model: T.Group, dome: T.ShaderMaterial, tile: T.DataTexture) {
    this.density = knots(tile).elements;
    Object.assign(dome.uniforms, this.uniforms);
    dome.fragmentShader = "#define FORGE_CLOUD_SHADE\nuniform vec2 cloudEye; uniform vec4 cloudMask;\n" + dome.fragmentShader;
    this.air=new SkyAir(dome);
    dome.needsUpdate = true;

    // The preview owns no other session's materials. Attach once to the Forge
    // group's existing and future batches, including newly grown trees and cards.
    const add = (o: T.Object3D) => {
      if (o instanceof T.Mesh && o.receiveShadow && !Array.isArray(o.material)) this.receive(o.material);
    };
    for (const child of model.children) add(child);
    model.addEventListener("childadded", ({ child }) => add(child));
  }

  receive(m: T.Material) {
    if (this.installed.has(m) || !(m instanceof T.MeshLambertMaterial || m instanceof T.MeshStandardMaterial)) return;
    // The worn grid is already at the fragment limit with both shadows.
    // Keep its ordinary directional light, which carries the gain at the eye.
    if (m.customProgramCacheKey().startsWith("weather-grid-")) return;
    this.installed.add(m);
    const prepare = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.customProgramCacheKey = () => (key === T.Material.prototype.customProgramCacheKey ? prepare.toString() : key.call(m)) + "/sky-shade";
    m.onBeforeCompile = (shader, renderer) => {
      prepare.call(m, shader, renderer);
      this.bind(shader);
    };
    m.needsUpdate = true;
  }

  /** After the material's own lighting edits. Some tree materials call their base's hook first. */
  bind(shader: T.WebGLProgramParametersWithUniforms) {
    if (shader.uniforms.cloudMask || !shader.vertexShader.includes(project)) return;
    const light = shader.fragmentShader.replace("#include <lights_fragment_begin>", T.ShaderChunk.lights_fragment_begin);
    if (!light.includes(info)) return;
    Object.assign(shader.uniforms, this.uniforms, this.air.uniforms);
    // mvPosition already includes instancing, tree sway and the card's stance.
    shader.vertexShader = airVertex + "uniform vec4 cloudX,cloudZ; varying vec2 vCloud;\n" +
      shader.vertexShader.replace(project, `${project}
        vec4 cloudP = vec4(cameraPosition + mvPosition.xyz * mat3(viewMatrix), 1.);
        vCloud = vec2(dot(cloudX,cloudP),dot(cloudZ,cloudP));
        ${airAtPoint}`);
    // The light already carries the visitor's shade. Replace that factor with
    // the receiver's before the ordinary shadows, specular and leaf transmission.
    shader.fragmentShader = field + airFragment + "varying vec2 vCloud;\n" + light.replace(info, `${info}
        if (cloudMask.y > 0. || cloudMask.w > 0.)
          directLight.color *= (1.-cloudMask.y*cloudBody(vCloud))*(1.-.78*vWeather.y)*cloudMask.z;`)
      .replace("#include <fog_fragment>", "#include <fog_fragment>"+airBlend);
  }

  /** Project parallel to the sun in recipe metres. Keep the dome's existing
   * horizon compression at the origin. At the sun its UV is exactly the
   * projection of the eye, even on a hill or a turned and scaled table. */
  update(eye: T.Vector3, sun: T.Vector3, scale: number, formation: T.Vector2, wind: T.Vector2, cover: number, shade=true) {
    const u = this.uniforms, mask = u.cloudMask.value;
    const air=this.air.uniforms;
    air.cloudHead.value.copy(eye);
    const front=air.stormLine.value.w;
    const height = cloudHeight(scale, formation.y);
    air.cloudView.value.set(scale*formation.y,scale,height,eye.y);
    if (!cover || sun.y <= .008) {
      u.cloudEye.value.set(0, 0);
      const gain=1-.78*this.air.darkness(eye);
      mask.set(0, 0, 1/gain, front);
      return gain;
    }
    const sx = scale * formation.y, sz = scale, h = Math.max(.08, sun.y);
    this.x.set(sx/height, -sx*sun.x/(h*height), 0, formation.x + sx*sun.x/(sun.y+.12));
    this.z.set(0, -sz*sun.z/(h*height), sz/height, sz*sun.z/(sun.y+.12));
    const offset = u.cloudEye.value;
    offset.set(eye.x*this.x.x + eye.y*this.x.y, eye.z*this.z.z + eye.y*this.z.y);
    u.cloudWind.value.copy(wind);
    const edge = .79-.6*cover;
    if (mask.x !== edge) {
      for (let i = 0; i < 16; i++)
        u.cloudKnots.value.elements[i] = T.MathUtils.smoothstep(this.density[i]!, edge-.14, edge+.18);
    }
    mask.set(edge, shade ? .72*T.MathUtils.smoothstep(sun.y,.008,.17) : 0, 1, front);
    const local = this.sunAt(eye);
    mask.z = 1 / local;
    return local;
  }

  reflect(drift: T.Vector2) { drift.sub(this.uniforms.cloudEye.value); }

  /** Called after Three updates matrixWorld, including while turning the table. */
  before() {
    if (this.air.active) this.air.uniforms.skyFromWorld.value.copy(this.model.matrixWorld).invert();
    if (!this.uniforms.cloudMask.value.y) return;
    this.inverse.copy(this.model.matrixWorld).invert().transpose();
    this.uniforms.cloudX.value.copy(this.x).applyMatrix4(this.inverse);
    this.uniforms.cloudZ.value.copy(this.z).applyMatrix4(this.inverse);
  }

  sunAt(p: T.Vector3) {
    const { cloudKnots, cloudWind, cloudMask } = this.uniforms;
    const k = cloudKnots.value.elements, wind = cloudWind.value, mask = cloudMask.value;
    const front=1-.78*this.air.darkness(p);
    if (!mask.y) return front;
    const x = p.x*this.x.x + p.y*this.x.y + this.x.w, z = p.z*this.z.z + p.y*this.z.y + this.z.w;
    return front*(1 - mask.y*patch(k, x-wind.x, z-wind.y));
  }
}
