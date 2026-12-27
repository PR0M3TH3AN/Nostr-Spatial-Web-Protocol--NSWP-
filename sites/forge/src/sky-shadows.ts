import * as T from "three";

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
    values.elements[i * 4 + j] = .5 + 1.65 * (sum / (4 * r * r * 255) - .4);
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
uniform vec4 cloudMask; // edge, shadow depth, reciprocal local sun, fine detail
vec4 cloudWeights(float p) {
  vec4 w = max(1. - 4. * abs(fract(p + vec4(.5,.25,0.,-.25)) - .5), 0.);
  return w*w*(3.-2.*w);
}
float cloudPatch(vec2 p) {
  return dot(cloudWeights(p.y), cloudKnots * cloudWeights(p.x));
}
float cloudBody(vec2 q) {
  float m = cloudPatch(q-cloudWind);
  if (cloudMask.w > 0.) m = mix(m,cloudPatch(q*2.52-cloudWind*1.43+.16*m),.35);
  return smoothstep(cloudMask.x-.06,cloudMask.x+.105,m);
}
`;
const info = "getDirectionalLightInfo( directionalLight, directLight );";
const project = "#include <project_vertex>";
// A 24 m projection scale leaves both open and shaded ground on a starter map.
const height = 24;

export class CloudShadows {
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
    this.uniforms.cloudKnots.value = knots(tile);
    Object.assign(dome.uniforms, this.uniforms);
    dome.fragmentShader = "#define FORGE_CLOUD_SHADE\n" + field + "uniform vec2 cloudEye;\n" + dome.fragmentShader;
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
    Object.assign(shader.uniforms, this.uniforms);
    // mvPosition already includes instancing, tree sway and the card's stance.
    shader.vertexShader = "uniform vec4 cloudX,cloudZ; varying vec2 vCloud;\n" +
      shader.vertexShader.replace(project, `${project}
        vec4 cloudP = vec4(cameraPosition + mvPosition.xyz * mat3(viewMatrix), 1.);
        vCloud = vec2(dot(cloudX,cloudP),dot(cloudZ,cloudP));`);
    // The light already carries the visitor's shade. Replace that factor with
    // the receiver's before the ordinary shadows, specular and leaf transmission.
    shader.fragmentShader = field + "varying vec2 vCloud;\n" + light.replace(info, `${info}
        if (cloudMask.y > 0.) directLight.color *= (1.-cloudMask.y*cloudBody(vCloud))*cloudMask.z;`);
  }

  /** Project parallel to the sun in recipe metres. Keep the dome's existing
   * horizon compression at the origin. At the sun its UV is exactly the
   * projection of the eye, even on a hill or a turned and scaled table. */
  update(eye: T.Vector3, sun: T.Vector3, scale: number, formation: T.Vector2, wind: T.Vector2, cover: number, fine: boolean) {
    const u = this.uniforms, mask = u.cloudMask.value;
    if (!cover || sun.y <= .008) {
      u.cloudEye.value.set(0, 0);
      mask.set(0, 0, 1, 0);
      return 1;
    }
    const sx = scale * formation.y, sz = scale, h = Math.max(.08, sun.y);
    this.x.set(sx/height, -sx*sun.x/(h*height), 0, formation.x + sx*sun.x/(sun.y+.12));
    this.z.set(0, -sz*sun.z/(h*height), sz/height, sz*sun.z/(sun.y+.12));
    const offset = u.cloudEye.value;
    offset.set(eye.x*this.x.x + eye.y*this.x.y, eye.z*this.z.z + eye.y*this.z.y);
    u.cloudWind.value.copy(wind);
    mask.set(.79-.6*cover, .72*T.MathUtils.smoothstep(sun.y,.008,.17), 1, +fine);
    const local = this.sunAt(eye);
    mask.z = 1 / local;
    return local;
  }

  reflect(drift: T.Vector2) { drift.sub(this.uniforms.cloudEye.value); }

  /** Called after Three updates matrixWorld, including while turning the table. */
  before() {
    if (!this.uniforms.cloudMask.value.y) return;
    this.inverse.copy(this.model.matrixWorld).invert().transpose();
    this.uniforms.cloudX.value.copy(this.x).applyMatrix4(this.inverse);
    this.uniforms.cloudZ.value.copy(this.z).applyMatrix4(this.inverse);
  }

  sunAt(p: T.Vector3) {
    const { cloudKnots, cloudWind, cloudMask } = this.uniforms;
    const k = cloudKnots.value.elements, wind = cloudWind.value, mask = cloudMask.value;
    if (!mask.y) return 1;
    const x = p.x*this.x.x + p.y*this.x.y + this.x.w, z = p.z*this.z.z + p.y*this.z.y + this.z.w;
    const m = patch(k, x-wind.x, z-wind.y);
    const body = mask.w ? .65*m + .35*patch(k, x*2.52-wind.x*1.43+.16*m, z*2.52-wind.y*1.43+.16*m) : m;
    return 1 - mask.y*T.MathUtils.smoothstep(body, mask.x-.06, mask.x+.105);
  }
}
