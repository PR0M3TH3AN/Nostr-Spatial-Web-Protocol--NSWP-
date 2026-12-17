import * as T from "three";

// R and G encode floor and ceiling in recipe metres. B is roof coverage and
// A is soft canopy density. One 256 KiB map per scene, shared by both eyes.
const N = 256;
const cell = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v + 32) * 4)));
const encode = (h: number) => Math.max(0, Math.min(255, Math.round(((h + 8) * 255) / 32)));
export class Shade {
  private data = new Uint8Array(N * N * 4);
  private texture = new T.DataTexture(this.data, N, N);
  private amount = new T.Vector2(0.92, 0.68);
  private any = { value: false };
  constructor() {
    this.texture.magFilter = this.texture.minFilter = T.LinearFilter;
    this.texture.needsUpdate = true;
  }
  set(s?: { indoor: number; trees: number }) {
    this.amount.set((s?.indoor ?? 92) / 100, (s?.trees ?? 68) / 100);
  }
  clear() {
    this.data.fill(0);
    this.any.value = false;
  }
  canopy(x: number, z: number, r: number) {
    if (!Number.isFinite(r) || r < 0.4) return;
    r = Math.min(8, r);
    for (let j = cell(z - r); j <= cell(z + r); j++)
      for (let i = cell(x - r); i <= cell(x + r); i++) {
        const d = ((i / 4 - 31.875 - x) ** 2 + (j / 4 - 31.875 - z) ** 2) / (r * r);
        if (d >= 1) continue;
        const k = (j * N + i) * 4 + 3;
        this.data[k] += Math.round((255 - this.data[k]) * (1 - d) ** 2 * 0.94);
      }
    this.any.value = true;
  }
  cover(bounds: T.Box3, inverse: T.Matrix4, b: { x: number; z: number; w: number; d: number; y: number; h: number }) {
    const p = new T.Vector3(),
      low = encode(b.y / 1000),
      high = encode((b.y + b.h) / 1000);
    for (let j = cell(bounds.min.z); j <= cell(bounds.max.z); j++)
      for (let i = cell(bounds.min.x); i <= cell(bounds.max.x); i++) {
        p.set(i / 4 - 31.875, 0, j / 4 - 31.875).applyMatrix4(inverse);
        if (p.x * 1000 < b.x || p.z * 1000 < b.z || p.x * 1000 > b.x + b.w || p.z * 1000 > b.z + b.d) continue;
        const k = (j * N + i) * 4;
        this.data[k] = this.data[k + 2] ? Math.min(low, this.data[k]) : low;
        this.data[k + 1] = Math.max(high, this.data[k + 1]);
        this.data[k + 2] = 255;
      }
    this.any.value = true;
  }
  finish() {
    if (this.any.value) this.texture.needsUpdate = true;
  }
  bind(shader: T.WebGLProgramParametersWithUniforms) {
    shader.uniforms.roomField = { value: this.texture };
    shader.uniforms.roomShade = { value: this.amount };
    shader.uniforms.roomOn = this.any;
    shader.vertexShader =
      "varying vec3 roomP;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
     #ifdef USE_INSTANCING
       roomP=(instanceMatrix*vec4(position,1.)).xyz+normalize(mat3(instanceMatrix)*normal)*.075;
     #else
       roomP=position;
     #endif`,
      );
    const lighting = T.ShaderChunk.lights_fragment_begin.replace(
      "getDirectionalLightInfo( directionalLight, directLight );",
      "getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= daylight;",
    );
    shader.fragmentShader =
      "varying vec3 roomP;uniform sampler2D roomField;uniform vec2 roomShade;uniform bool roomOn;\n" +
      shader.fragmentShader
        .replace(
          "#include <lights_fragment_begin>",
          `
       float daylight=1., bounce=1.;
       if(roomOn){
         vec4 field=texture2D(roomField,roomP.xz/64.+.5);
         vec2 story=field.rg*32.-8.;
         float inside=field.b*smoothstep(story.x-.24,story.x-.08,roomP.y)*(1.-smoothstep(story.y-.04,story.y+.08,roomP.y));
         daylight=(1.-inside*roomShade.x)*(1.-field.a*roomShade.y);
         bounce=(1.-inside*roomShade.x*.96)*(1.-field.a*roomShade.y*.78);
       }
     ` + lighting,
        )
        .replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= bounce;\n#include <aomap_fragment>");
  }
}
