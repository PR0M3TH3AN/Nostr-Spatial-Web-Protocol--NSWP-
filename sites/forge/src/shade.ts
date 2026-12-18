import { Contacts } from "./contact.js";
import * as T from "three";

// R and G encode floor and ceiling in recipe metres. B is roof coverage and
// A is soft canopy density. Cap spacing at 1.25 m on larger maps, up
// to one 1 MiB texture shared by both eyes. Keep legacy masks unchanged.
const encode = (h: number) => Math.max(0, Math.min(255, Math.round(((h + 8) * 255) / 32)));
export class Shade {
  readonly contacts = new Contacts();
  private side=256;
  private data = new Uint8Array(this.side * this.side * 4);
  private field = {value:new T.DataTexture(this.data, this.side, this.side)};
  private amount = new T.Vector2(0.92, 0.68);
  private any = { value: false };
  constructor() {
    this.field.value.magFilter = this.field.value.minFilter = T.LinearFilter;
    this.field.value.needsUpdate = true;
  }
  set(s?: { indoor: number; trees: number; contact?: number }) {
    this.contacts.set((s?.contact ?? 85) / 100);
    this.amount.set((s?.indoor ?? 92) / 100, (s?.trees ?? 68) / 100);
  }
  private width={value:64};
  clear(width=64) {
    this.width.value=width;
    const side=width>320?512:256;
    if(side!==this.side){
      this.side=side;
      this.data=new Uint8Array(side*side*4);
      this.field.value.dispose();
      this.field.value=new T.DataTexture(this.data,side,side);
      this.field.value.magFilter=this.field.value.minFilter=T.LinearFilter;
      this.field.value.needsUpdate=true;
    }else this.data.fill(0);
    this.any.value = false;
  }
  canopy(x: number, z: number, r: number) {
    if (!Number.isFinite(r) || r < 0.4) return;
    r = Math.min(8, r);
    const N=this.side,size=this.width.value/N,cell=(v:number)=>Math.max(0,Math.min(N-1,Math.floor(v/size+N/2)));
    for (let j = cell(z - r); j <= cell(z + r); j++)
      for (let i = cell(x - r); i <= cell(x + r); i++) {
        const d = (((i+.5-N/2)*size - x) ** 2 + ((j+.5-N/2)*size - z) ** 2) / (r * r);
        if (d >= 1) continue;
        const k = (j * N + i) * 4 + 3;
        this.data[k] += Math.round((255 - this.data[k]) * (1 - d) ** 2 * 0.94);
      }
    this.any.value = true;
  }
  cover(bounds: T.Box3, inverse: T.Matrix4, b: { x: number; z: number; w: number; d: number; y: number; h: number }) {
    const N=this.side,size=this.width.value/N,cell=(v:number)=>Math.max(0,Math.min(N-1,Math.floor(v/size+N/2)));
    const p = new T.Vector3(),
      low = encode(b.y / 1000),
      high = encode((b.y + b.h) / 1000);
    for (let j = cell(bounds.min.z); j <= cell(bounds.max.z); j++)
      for (let i = cell(bounds.min.x); i <= cell(bounds.max.x); i++) {
        p.set((i+.5-N/2)*size, 0, (j+.5-N/2)*size).applyMatrix4(inverse);
        if (p.x * 1000 < b.x || p.z * 1000 < b.z || p.x * 1000 > b.x + b.w || p.z * 1000 > b.z + b.d) continue;
        const k = (j * N + i) * 4;
        this.data[k] = this.data[k + 2] ? Math.min(low, this.data[k]) : low;
        this.data[k + 1] = Math.max(high, this.data[k + 1]);
        this.data[k + 2] = 255;
      }
    this.any.value = true;
  }
  finish() {
    if (this.any.value) this.field.value.needsUpdate = true;
  }
  bind(shader: T.WebGLProgramParametersWithUniforms, fixture?: T.Matrix4) {
    if (fixture) shader.uniforms.fixtureMatrix = { value: fixture };
    shader.uniforms.roomWidth=this.width;
    shader.uniforms.roomField = this.field;
    shader.uniforms.roomShade = { value: this.amount };
    shader.uniforms.roomOn = this.any;
    shader.uniforms.contactMap = { value: this.contacts.map };
    shader.uniforms.contactOrigin = { value: this.contacts.origin };
    shader.uniforms.contactSize = { value: this.contacts.size };
    shader.uniforms.contactAmount = this.contacts.amount;
    shader.vertexShader =
      (fixture ? "#define FIXTURE\nuniform mat4 fixtureMatrix;\n" : "") +
      `varying vec3 roomP, contactP;
       // Non-uniform scale on a round rim needs the inverse transpose.
       vec3 forgeSurfaceNormal(mat3 axes, vec3 n) {
         vec3 d=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
         return normalize(axes*(n/max(d,vec3(.00000001))));
       }
      ` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
     #ifdef USE_INSTANCING
       vec3 surfaceP=(instanceMatrix*vec4(position,1.)).xyz;
       vec3 faceN=forgeSurfaceNormal(mat3(instanceMatrix),normal);
       roomP=surfaceP+faceN*.16;
       contactP=surfaceP+faceN*.32;
     #elif defined(FIXTURE)
       vec3 surfaceP=(fixtureMatrix*vec4(position,1.)).xyz;
       vec3 faceN=forgeSurfaceNormal(mat3(fixtureMatrix),normal);
       roomP=surfaceP+faceN*.16;
       contactP=surfaceP+faceN*.32;
     #else
       roomP=position;
       contactP=position+normal*.32;
     #endif`,
      );
    const lighting = T.ShaderChunk.lights_fragment_begin.replace(
      "getDirectionalLightInfo( directionalLight, directLight );",
      "getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= daylight;",
    );
    shader.fragmentShader =
      "varying vec3 roomP,contactP;uniform highp sampler3D contactMap;uniform vec3 contactOrigin,contactSize;uniform float contactAmount;uniform float roomWidth;uniform sampler2D roomField;uniform vec2 roomShade;uniform bool roomOn;\n" +
      shader.fragmentShader
        .replace(
          "#include <lights_fragment_begin>",
          `
       float daylight=1., bounce=1., openness=1.;
       if(contactAmount>0.){
         vec3 uvw=(contactP-contactOrigin)/contactSize;
         if(all(greaterThanEqual(uvw,vec3(0.))) && all(lessThanEqual(uvw,vec3(1.)))){
           float density=texture(contactMap,uvw).r;
           openness=1.-contactAmount*smoothstep(.40,.98,density);
         }
       }
       if(roomOn){
         vec4 field=texture2D(roomField,roomP.xz/roomWidth+.5);
         vec2 story;
         // Blend premultiplied heights only among covered texels. Empty
         // neighbours must not pull ceilings down to -8m at room edges.
         story=field.rg*(32./max(.001,field.b))-8.;
         float inside=smoothstep(.12,.87,field.b)*smoothstep(story.x-.19,story.x-.03,roomP.y)*(1.-smoothstep(story.y-.08,story.y+.06,roomP.y));
         float skyAccess=1.-inside*roomShade.x;
         daylight=skyAccess*skyAccess*(1.-field.a*roomShade.y);
         bounce=mix(.041,1.,daylight)*(1.-field.a*roomShade.y*.15);
       }
     ` + lighting,
        )
        .replace(
          "#include <aomap_fragment>",
          "reflectedLight.indirectDiffuse *= bounce*openness; reflectedLight.directDiffuse *= mix(.18,1.,openness); reflectedLight.directSpecular *= openness;\n#include <aomap_fragment>",
        );
  }
}
