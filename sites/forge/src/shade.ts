import { LightingProbes,probeUniforms,probeLight } from "./lighting-probes.js";
import {addCanopy,canopyPlaces} from "./canopy-shade.js";
import { forgeLighting } from "./light-lod.js";
import { RoomLight, roomLightChunk, roomLightPars } from "./room-light.js";
import { Contacts } from "./contact.js";
import { inWood, WoodShade, woodPars, woodVertex } from "./wood-shade.js";
import * as T from "three";
import {contains,type Point} from "./voxel/sketch.js";

// R and G encode floor and ceiling in recipe metres. B is roof coverage and
// A is soft canopy density. Cap spacing at 1.25 m on larger maps, up
// to 1 MiB for ordinary maps, 2 MiB if a roof is outside the old band.
// Half floats are filterable in WebGL2. Heights are metres, premultiplied
// by coverage. Both paths still use a single sample per fragment.
const half=T.DataUtils.toHalfFloat;
const opacity=Uint16Array.from({length:256},(_,i)=>half(i/255));
const encode = (h: number) => Math.max(0, Math.min(255, Math.round(((h + 8) * 255) / 32)));
export class Shade {
  readonly probes=new LightingProbes();
  readonly rooms = new RoomLight();
  readonly contacts = new Contacts();
  readonly wood = new WoodShade();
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
    this.wood.amount(s?.trees);
  }
  private width={value:64};
  private tall={value:false};
  private expanded?:Uint16Array;
  clear(width=64, canopy?:Uint8Array,tall=false) {
    this.width.value=width;
    const side=width>320?512:256;
    if(side!==this.side||this.tall.value!==tall){
      this.tall.value=tall;
      this.side=side;
      this.data=new Uint8Array(side*side*4);
      this.field.value.dispose();
      this.expanded=tall?new Uint16Array(this.data.length):undefined;
      this.field.value=new T.DataTexture(this.expanded??this.data,side,side,T.RGBAFormat,tall?T.HalfFloatType:T.UnsignedByteType);
      this.field.value.magFilter=this.field.value.minFilter=T.LinearFilter;
      this.field.value.needsUpdate=true;
    }else if(!canopy)this.data.fill(0);
    if(canopy)this.data.set(canopy);
    this.expanded?.fill(0);
    this.any.value = !!canopy;
  }
  canopy(x: number, z: number, r: number) {
    if(addCanopy(this.data,this.side,this.width.value,x,z,r))this.any.value=true;
  }
  /** The canopy again where these crowns went or came. `trees`: all that stand, in order. Roofs stay as they are. */
  recanopy(changed: readonly [number, number, number][], trees: Iterable<readonly [number, number, number]>) {
    const places=new Set<number>();
    for(const [x,z,r] of changed)canopyPlaces(this.side,this.width.value,x,z,r,places);
    if(!places.size)return;
    for(const k of places)this.data[k]=0;
    for(const [x,z,r] of trees)
      if(changed.some(([u,v])=>Math.abs(x-u)<20&&Math.abs(z-v)<20)&&addCanopy(this.data,this.side,this.width.value,x,z,r,places))this.any.value=true;
    this.finish();
  }
  cover(bounds: T.Box3, inverse: T.Matrix4, b: { x: number; z: number; w: number; d: number; y: number; h: number },rim?:Point[]) {
    const N=this.side,size=this.width.value/N,cell=(v:number)=>Math.max(0,Math.min(N-1,Math.floor(v/size+N/2)));
    const p = new T.Vector3(),
      low = encode(b.y / 1000),
      high = encode((b.y + b.h) / 1000);
    for (let j = cell(bounds.min.z); j <= cell(bounds.max.z); j++)
      for (let i = cell(bounds.min.x); i <= cell(bounds.max.x); i++) {
        p.set((i+.5-N/2)*size, 0, (j+.5-N/2)*size).applyMatrix4(inverse);
        if (p.x * 1000 < b.x || p.z * 1000 < b.z || p.x * 1000 > b.x + b.w || p.z * 1000 > b.z + b.d) continue;
        if(rim&&!contains(rim,p.x*1000,p.z*1000))continue;
        const k = (j * N + i) * 4;
        if(this.expanded){
          const field=this.expanded;
          const floor=b.y/1000,ceiling=(b.y+b.h)/1000;
          field[k]=half(field[k+2]?Math.min(floor,T.DataUtils.fromHalfFloat(field[k])):floor);
          field[k+1]=half(field[k+2]?Math.max(ceiling,T.DataUtils.fromHalfFloat(field[k+1])):ceiling);
          field[k+2]=opacity[255];
          continue;
        }
        this.data[k] = this.data[k + 2] ? Math.min(low, this.data[k]) : low;
        this.data[k + 1] = Math.max(high, this.data[k + 1]);
        this.data[k + 2] = 255;
      }
    this.any.value = true;
  }
  finish() {
    if(!this.any.value)return;
    if(this.expanded)for(let i=3;i<this.data.length;i+=4)this.expanded[i]=opacity[this.data[i]];
    this.field.value.needsUpdate = true;
  }
  // The plain cap shares a material with the roof peaks. Only the
  // underside receives the interior fill. The outside keeps its own sky.
  ceiling(shader:T.WebGLProgramParametersWithUniforms) {
    Object.assign(shader.uniforms,this.rooms.uniforms,{roomShade:{value:this.amount}});
    const vary = "varying vec3 fgRoomP; varying float fgCeiling;\n";
    shader.vertexShader = vary + shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
      fgRoomP=(instanceMatrix*vec4(position,1.)).xyz;
      fgCeiling=step(normal.y,-.99);`);
    shader.fragmentShader = vary + roomLightPars + "uniform vec2 roomShade;\n" + shader.fragmentShader
      .replace("#include <lights_fragment_begin>",roomLightChunk(forgeLighting))
      .replace("#include <aomap_fragment>",`
        if(fgRoomOn && fgCeiling>.5){
          float sky=1.-roomShade.x;
          reflectedLight.indirectDiffuse*=mix(.041,1.,sky*sky);
        }
        #include <aomap_fragment>`);
  }
  bind(shader: T.WebGLProgramParametersWithUniforms, fixture?: T.Matrix4, receiver: "building" | "ground" | "traced" = "building") {
    const rooms = receiver !== "ground";
    if (rooms) Object.assign(shader.uniforms, this.rooms.uniforms);
    if (fixture) shader.uniforms.fixtureMatrix = { value: fixture };
    this.probes.bind(shader);
    Object.assign(shader.uniforms, this.wood.uniforms);
    shader.uniforms.roomTall=this.tall;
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
       uniform sampler2D woodField; uniform float woodWidth; varying float vForgeOpen;
       ${woodVertex}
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
     #endif
     vForgeOpen=1.;
     if(woodWidth>0.){
       vec4 wood=texture2D(woodField,roomP.xz/woodWidth+.5);
       vForgeOpen=forgeOpen(wood.r,wood.g,roomP.y-wood.b);
     }`,
      );
    const lighting = inWood(rooms ? roomLightChunk(forgeLighting) : forgeLighting, "roomInside").replace(
      "getDirectionalLightInfo( directionalLight, directLight );",
      "getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= daylight;",
    );
    shader.fragmentShader = probeUniforms + woodPars + (rooms ? roomLightPars : "") +
      "varying vec3 roomP,contactP;uniform highp sampler3D contactMap;uniform vec3 contactOrigin,contactSize;uniform float contactAmount;uniform float roomWidth;uniform sampler2D roomField;uniform vec2 roomShade;uniform bool roomOn,roomTall;\n" +
      shader.fragmentShader
        .replace(
          "#include <lights_fragment_begin>",
          `
       float daylight=1., bounce=1., openness=1., roomInside=0.;
       if(contactAmount>0.){
         vec3 uvw=(contactP-contactOrigin)/contactSize;
         if(all(greaterThanEqual(uvw,vec3(0.))) && all(lessThanEqual(uvw,vec3(1.)))){
           float density=texture(contactMap,uvw).r;
           // One wall alone gives .38. A corner keeps over half its light, and the fade is widest far from it, so no band shows.
           openness=1.-contactAmount*.52*clamp((density-.39)*1.6,0.,1.);
         }
       }
       ${rooms ? "float fgRoomCanopy=1.;" : ""}
       if(roomOn){
         vec4 field=texture2D(roomField,roomP.xz/roomWidth+.5);
         vec2 story;
         // Blend premultiplied heights only among covered texels. Empty
         // neighbours must not pull ceilings down to -8m at room edges.
         story=field.rg/max(.001,field.b);
         if(!roomTall)story=story*32.-8.;
         float inside=smoothstep(.12,.87,field.b)*smoothstep(story.x-.19,story.x-.03,roomP.y)*(1.-smoothstep(story.y-.08,story.y+.06,roomP.y));
         roomInside=inside;
         float skyAccess=1.-inside*roomShade.x;
         ${rooms ? "fgRoomCanopy=1.-field.a*roomShade.y;" : ""}
         daylight=skyAccess*skyAccess*(1.-field.a*roomShade.y);
         bounce=mix(.041,1.,daylight)*(1.-field.a*roomShade.y*.15);
       }
       ${rooms ? `
       // Undo the two normal offsets on a box. A traced wall already
       // supplies its unshifted surface in roomP.
       vec3 fgRoomP=${receiver==="traced" ? "roomP" : "2.*roomP-contactP"};
       if(fgRoomDay && fgRoomOn && roomInside>0. && roomShade.x>0.){
         float seen=fgRoomSun(fgRoomP);
         float shade=roomInside*roomShade.x;
         daylight=mix(daylight,fgRoomCanopy,seen);
         bounce*=1.-.22*shade;
       }
       ` : ""}
     ` + lighting,
        )
        .replace(
          "#include <aomap_fragment>",
          "reflectedLight.indirectDiffuse *= bounce*openness; reflectedLight.directDiffuse *= mix(1.,openness,.35); reflectedLight.directSpecular *= mix(1.,openness,.35);"+probeLight+"\n#include <aomap_fragment>",
        );
  }
}
