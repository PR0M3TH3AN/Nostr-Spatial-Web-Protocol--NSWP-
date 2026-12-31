import { roomRadiancePars } from "./room-radiance.js";
import { LightingProbes } from "./lighting-probes.js";
import { probeChunk, probePars } from "./probe-field.js";
import { AirVolume, airPars } from "./air-volume.js";
import {addCanopy,canopyPlaces} from "./canopy-shade.js";
import { forgeLighting } from "./light-lod.js";
import { RoomLight, roomLightChunk, roomLightFirst,roomLightPars, roomShares, roomWay } from "./room-light.js";
import { Contacts } from "./contact.js";
import { inWood, WoodShade, woodPars, woodVertex } from "./wood-shade.js";
import { LightPrograms, carries, type LightPart } from "./light-programs.js";
import * as T from "three";
import {contains,type Point} from "./voxel/sketch.js";
import { pixelWork } from "./pixel-work.js";
import { questBudget } from "./quest-budget.js";

// R and G encode floor and ceiling in recipe metres. B is roof coverage and
// A is soft canopy density. Cap spacing at 1.25 m on larger maps, up
// to 1 MiB for ordinary maps, 2 MiB if a roof is outside the old band.
// Half floats are filterable in WebGL2. Heights are metres, premultiplied
// by coverage. Both paths still use a single sample per fragment.
const half=T.DataUtils.toHalfFloat;
const opacity=Uint16Array.from({length:256},(_,i)=>half(i/255));
const encode = (h: number) => Math.max(0, Math.min(255, Math.round(((h + 8) * 255) / 32)));
/** What a closed room keeps of the sky's light by itself, and what it gets while the light that was to fill it is missing. */
/** Walls, roofs and the ground: turned away from the sun, they lie in their own shade (shadow-edge.ts). */
const solid="#define FG_SOLID\n";
const dark=.041, plainly=.8;
export class Shade {
  readonly air=new AirVolume();
  readonly probes=new LightingProbes(this.air);
  readonly rooms = new RoomLight();
  readonly programs = new LightPrograms(()=>({
    // Open land without a single wall and without a lamp has nothing to light.
    rooms:this.rooms.needed && (this.rooms.testing || this.contacts.sources.length>0 || this.lamps()>0),
    probes:this.probes.asked && !this.rooms.compare, finished:this.rooms.place.ready || this.rooms.place.coming, oldShadows:this.rooms.compare,
    ...this.unused(),...(this.things() && {paint:true,metal:true,wood:true,cloth:true})}));
  /** Whether painted and metal things are to show their fine detail (things-choice.ts). */
  things:()=>boolean=()=>false;
  /** How many lamps the world has. Whoever hangs them says so (blockout.ts). */
  lamps:()=>number=()=>0;
  /** What the walls can go without just now. Whoever knows says so (coating-shader.ts). */
  unused:()=>Partial<Record<LightPart,boolean>>=()=>({});
  readonly contacts = new Contacts(this.air);
  readonly wood = new WoodShade();
  private side=256;
  private data = new Uint8Array(this.side * this.side * 4);
  private field = {value:new T.DataTexture(this.data, this.side, this.side)};
  /** Indoors, under trees, and how much of the sky's light a closed room keeps. */
  readonly amount = new T.Vector3(0.92, 0.68, dark);
  private any = { value: false };
  constructor() {
    this.field.value.magFilter = this.field.value.minFilter = T.LinearFilter;
    this.field.value.needsUpdate = true;
    // One bounce for everything. The room's own field stands in only where somebody has the probes off.
    this.rooms.spread = () => this.probes.asked && !this.rooms.compare;
    this.rooms.carried = () => this.programs.shown.rooms;
    this.rooms.plain = (share) => { this.amount.z = dark + (plainly - dark) * share; };
    this.rooms.switched = () => this.programs.touch();
    this.programs.may = () => this.rooms.turn();
  }
  set(s?: { indoor: number; trees: number; contact?: number }) {
    this.contacts.set((s?.contact ?? 85) / 100);
    this.amount.set((s?.indoor ?? 92) / 100, (s?.trees ?? 68) / 100, this.amount.z);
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
  /** Goes up whenever the crowns over the ground are others. */
  crowns=0;
  /** How much of the sun the crowns above keep from the ground here, before `leaves`: what the ground's own shader reads. In metres. */
  crownAt(x:number,z:number){
    const {data,side}=this,last=side-1,w=this.width.value;
    const u=Math.min(last,Math.max(0,(x/w+.5)*side-.5)),v=Math.min(last,Math.max(0,(z/w+.5)*side-.5));
    const i=Math.min(last-1,Math.floor(u)),j=Math.min(last-1,Math.floor(v)),a=u-i,b=v-j,at=4*(j*side+i)+3,below=at+4*side;
    return ((data[at]!*(1-a)+data[at+4]!*a)*(1-b)+(data[below]!*(1-a)+data[below+4]!*a)*b)/255;
  }
  /** The builder's amount of that shade. */
  get leaves(){return this.any.value?this.amount.y:0;}
  finish() {
    this.crowns++;
    if(!this.any.value)return;
    if(this.expanded)for(let i=3;i<this.data.length;i+=4)this.expanded[i]=opacity[this.data[i]];
    this.field.value.needsUpdate = true;
  }
  private captureDepth(shader:T.WebGLProgramParametersWithUniforms) {
    // Store face depth in the otherwise opaque alpha channel. A cube
    // camera has a 90 degree field of view, so clip W is the major axis.
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",
      `#include <opaque_fragment>
       if(fgRoomCapture)gl_FragColor.a=1./(1.+4.*gl_FragCoord.w);`);
  }
  // The plain cap shares a material with the roof peaks. Only the
  // underside receives the interior fill. The outside keeps its own sky.
  ceiling(shader:T.WebGLProgramParametersWithUniforms) {
    this.programs.compiled();
    this.hand(shader);
    shader.fragmentShader=solid+shader.fragmentShader; shader.vertexShader=solid+shader.vertexShader;
    const rooms=carries(shader,"rooms"),probes=carries(shader,"probes"),way=roomWay(shader),shares=roomShares(way);
    if(!rooms&&!probes)return;
    // Only the underside looks into a room. Above, the roof has the open sky it always had.
    const spill=probes ? (after:string)=>`if(fgCeiling>.5){float daylight=0.,openness=1.;${probeChunk("fgRoomP-vec3(0.,.16,0.)","vec3(0.,-1.,0.)",after, rooms && way==="finished" && pixelWork.lightSavings)}}` : ()=>"";
    if(!rooms){
      shader.vertexShader="varying vec3 fgRoomP; varying float fgCeiling;\n"+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
        fgRoomP=(instanceMatrix*vec4(position,1.)).xyz; fgCeiling=step(normal.y,-.99);`);
      shader.fragmentShader="varying vec3 fgRoomP; varying float fgCeiling;\n"+airPars+probePars+shader.fragmentShader
        .replace("#include <aomap_fragment>",spill("")+"\n#include <aomap_fragment>");
      return;
    }
    this.captureDepth(shader);
    const vary = "varying vec3 fgRoomP,fgRoomN; varying float fgCeiling;\n";
    const lamps = pixelWork.lampRows ? "\n#define FG_LAMPS\n" : "";
    shader.vertexShader = vary + lamps + shares + shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
      fgRoomP=(instanceMatrix*vec4(position,1.)).xyz;
      fgRoomN=normalize(mat3(instanceMatrix)*normal);
      fgCeiling=step(normal.y,-.99);${shares?"\n      fgSharePlane(fgRoomP,fgRoomN);":""}`);
    shader.fragmentShader = vary + (probes ? airPars + probePars : "") + lamps + roomLightPars(way) + "uniform vec3 roomShade;\n" + roomRadiancePars(way,probes) + roomLightFirst(way,shader.fragmentShader,"fgRoomP,fgRoomN")
      .replace("#include <lights_fragment_begin>",roomLightChunk(forgeLighting,way))
      .replace("#include <aomap_fragment>",`
        if((fgRoomOn||fgRoomIndirect) && fgCeiling>.5){
          float sky=1.-roomShade.x;
          reflectedLight.indirectDiffuse*=mix(1.,mix(.041,1.,sky*sky),fgRoomFade);
          ${spill("fgSpill=fgBack;")}
          fgRoomFill(reflectedLight.indirectDiffuse,reflectedLight.directDiffuse,diffuseColor.rgb,fgRoomP,vec3(0.,-1.,0.),1.,1.);
        }
        #include <aomap_fragment>`);
  }
  private receivers = new WeakSet<T.Material>();
  // Bind before the first draw, preserving the object's existing material
  // hooks, including the Docent's painted body and emissive displays.
  loose(material:T.Material) {
    if(this.receivers.has(material) || this.programs.has(material) || material.transparent ||
      !(material instanceof T.MeshStandardMaterial || material instanceof T.MeshLambertMaterial))return;
    this.receivers.add(material);
    const former=material.onBeforeCompile, own=material.customProgramCacheKey;
    // Three's own names a program by the words of the hook, which is another one from here on. A key of its own is asked each time: an item's changes (sdk item-light.ts).
    const plain=own===T.Material.prototype.customProgramCacheKey && own.call(material);
    material.customProgramCacheKey=()=>(plain===false ? own.call(material) : plain)+"-forge-loose";
    material.onBeforeCompile=(shader,renderer)=>{
      former.call(material,shader,renderer);
      this.programs.compiled();
      // Plants, rock and whatever else is lit in a way of its own keeps that.
      if(!["#include <lights_fragment_begin>","#include <aomap_fragment>"].every(c=>shader.fragmentShader.includes(c)) ||
        !shader.vertexShader.includes("#include <project_vertex>"))return;
      // With both off such a model is drawn as it came.
      if(carries(shader,"rooms")||carries(shader,"probes"))this.bind(shader,undefined,"loose"); else this.hand(shader);
    };
    this.programs.own(material,"rooms","probes");
  }

  // All a wall may ask for, also while its program carries neither light. Going back to a program it had before, a material keeps the
  // uniforms of the last one three.js built, and a light without its textures breaks the picture. What a program doesn't use costs nothing.
  private hand(shader: T.WebGLProgramParametersWithUniforms) {
    Object.assign(shader.uniforms, this.rooms.uniforms, this.wood.uniforms);
    this.probes.bind(shader);
    shader.uniforms.roomTall=this.tall;
    shader.uniforms.roomWidth=this.width;
    shader.uniforms.roomField = this.field;
    shader.uniforms.roomShade = { value: this.amount };
    shader.uniforms.roomOn = this.any;
    shader.uniforms.contactOrigin = { value: this.contacts.origin };
    shader.uniforms.contactSize = { value: this.contacts.size };
    shader.uniforms.contactAmount = this.contacts.amount;
  }

  bind(shader: T.WebGLProgramParametersWithUniforms, fixture?: T.Matrix4, receiver: "building" | "ground" | "traced" | "laid" | "loose" = "building") {
    this.programs.compiled();
    const rooms = receiver !== "ground" && carries(shader,"rooms"), probes = carries(shader,"probes"), way = roomWay(shader), shares = roomShares(way);
    // The completed interior picture supplies the sky and the sun. Never change
    // the filter on an exterior, an arriving bake or a restored shaft of sunlight.
    const residual = questBudget && rooms && way === "finished" && receiver !== "loose"
      && shader.fragmentShader.includes("#include <lights_lambert_pars_fragment>");
    if (rooms) this.captureDepth(shader);
    // Furniture has as many corners as pixels: there it is read as before.
    const lamps = receiver !== "loose" && pixelWork.lampRows ? "\n#define FG_LAMPS\n" : "";
    if (fixture) shader.uniforms.fixtureMatrix = { value: fixture };
    this.hand(shader);
    shader.vertexShader = (receiver === "loose" ? "" : solid) +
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
      (rooms ? lamps + shares : "") +
      (receiver==="loose" ? "uniform mat4 fgRoomInverse;\n" : "") +
      shader.vertexShader.replace(
        receiver==="loose" ? "#include <project_vertex>" : "#include <begin_vertex>",
        (receiver==="loose" ? `#include <project_vertex>
       vec3 worldP=cameraPosition+(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;
       vec3 surfaceP=(fgRoomInverse*vec4(worldP,1.)).xyz;
       vec3 faceN=normalize(mat3(fgRoomInverse)*(vec4(transformedNormal,0.)*viewMatrix).xyz);
       roomP=surfaceP+faceN*.16;
       contactP=surfaceP+faceN*.32;
       ${rooms && shares ? `
       #ifdef USE_INSTANCING
         fgSharePiece((fgRoomInverse*modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz,surfaceP,faceN);
       #else
         fgSharePiece(vec3(1e9),surfaceP,faceN);
       #endif` : ""}
        ` : `#include <begin_vertex>
     #ifdef USE_INSTANCING
       vec3 surfaceP=(instanceMatrix*vec4(position,1.)).xyz;
       vec3 faceN=forgeSurfaceNormal(mat3(instanceMatrix),normal);
       roomP=surfaceP+faceN*.16;
       contactP=surfaceP+faceN*.32;
       ${rooms && shares ? "fgSharePlane(surfaceP,faceN);" : ""}
     #elif defined(FIXTURE)
       vec3 surfaceP=(fixtureMatrix*vec4(position,1.)).xyz;
       vec3 faceN=forgeSurfaceNormal(mat3(fixtureMatrix),normal);
       roomP=surfaceP+faceN*.16;
       contactP=surfaceP+faceN*.32;
       ${rooms && shares ? "fgSharePiece(vec3(1e9),surfaceP,faceN);" : ""}
     #else
       ${rooms && shares ? way==="finished" ? "fgShareSlab(position,normal);" : "fgSharePiece(vec3(1e9),position,normal);" : ""}
       roomP=position${receiver==="laid" ? "+normal*(lay.w>.5?.16:0.)" : ""};
       contactP=position+normal*.32;
     #endif
`) + `
     vForgeOpen=1.;
     if(woodWidth>0.){
       vec4 wood=texture2D(woodField,roomP.xz/woodWidth+.5);
       vForgeOpen=forgeOpen(wood.r,wood.g,roomP.y-wood.b);
     }`,
      );
    let lighting = inWood(rooms ? roomLightChunk(forgeLighting,way) : forgeLighting, "roomInside").replace(
      "getDirectionalLightInfo( directionalLight, directLight );",
      "getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= daylight;",
    );
    // Use the near projection for the restored beam. Keep the outdoor
    // shadow for the original light and for the sky contribution.
    if (rooms) lighting = lighting
      .replace("directLight.color *= sunHere;", "directLight.color *= mix(sunHere,1.,fgRoomBeam);")
      .replace("directLight.color *= daylight;", "directLight.color *= daylight*fgRoomDye;");
    shader.fragmentShader = (receiver === "loose" ? "#define FG_LOOSE\n" : solid) +
      (residual ? "#define FG_ROOM_RESIDUAL\nbool fgRoomResidual=false;\n" : "") +
      airPars + (probes ? probePars : "") + woodPars + (rooms ? lamps + roomLightPars(way) : "") +
      "varying vec3 roomP,contactP;uniform vec3 contactOrigin,contactSize;uniform float contactAmount;uniform float roomWidth;uniform sampler2D roomField;uniform vec3 roomShade;uniform bool roomOn,roomTall;\n" +
      (rooms ? roomRadiancePars(way,probes) : "") + (rooms ? roomLightFirst(way,shader.fragmentShader,"contactP-normalize(contactP-roomP)*.32,normalize(contactP-roomP)") : shader.fragmentShader)
        .replace(
          "#include <lights_fragment_begin>",
          `
       float daylight=1., bounce=1., openness=1., roomInside=0.;
       if(contactAmount>0.){
         vec3 uvw=(contactP-contactOrigin)/contactSize;
         if(all(greaterThanEqual(uvw,vec3(0.))) && all(lessThanEqual(uvw,vec3(1.)))){
           float density=fgContact(uvw);
           // One wall alone gives .38. A corner keeps over half its light, and the fade is widest far from it, so no band shows.
           openness=1.-contactAmount*.52*clamp((density-.39)*1.6,0.,1.);
         }
       }
       ${rooms ? "float fgRoomCanopy=1.,fgRoomBeam=0.;" : ""}
       ${rooms && pixelWork.fieldSkip ? `#ifdef FG_PLACE
       // Finished ahead of time, a room says itself that it is one, and how much of the sun is left in it.
       bool fgAsk=!(fgRoomOn && fgPlaceK>=0 && fgPlaceK<8 && fgRoomFade>=1.);
       #else
       const bool fgAsk=true;
       #endif` : "const bool fgAsk=true;"}
       if(roomOn && fgAsk){
         vec4 field=texture2D(roomField,roomP.xz/roomWidth+.5);
         vec2 story;
         // Blend premultiplied heights only among covered texels. Empty
         // neighbours must not pull ceilings down to -8m at room edges.
         story=field.rg/max(.001,field.b);
         if(!roomTall)story=story*32.-8.;
         float roofFade=smoothstep(story.y-.08,story.y+.06,roomP.y);
         ${rooms ? "if(fgRoomOn||fgRoomIndirect)roofFade=mix(roofFade,smoothstep(story.y+.07,story.y+.15,roomP.y),fgRoomFade);" : ""}
         float inside=smoothstep(.12,.87,field.b)*smoothstep(story.x-.19,story.x-.03,roomP.y)*(1.-roofFade);
         ${rooms ? `#ifdef FG_PLACE
         // The field is a map from above, a metre or so to a sample, and spills over the walls it covers. The finished rooms know to the
         // millimetre what is indoors: outside of them a wall has all of the sun and the sky.
         if(fgRoomOn && (fgPlaceK==-1 || fgPlaceK>7))inside=0.;
         #endif` : ""}
         roomInside=inside;
         float skyAccess=1.-inside*roomShade.x;
         ${rooms ? "fgRoomCanopy=1.-field.a*roomShade.y;" : ""}
         daylight=skyAccess*skyAccess*(1.-field.a*roomShade.y);
         bounce=mix(roomShade.z,1.,daylight)*(1.-field.a*roomShade.y*.15);
       }
       ${rooms ? `
       // The surface itself, to the millimetre: from a point off it no lamp is known again, and then nothing shades it, so that skirtings and
       // cornices shone. contactP is 32 cm off every surface. roomP is 16 cm off a box and what is loose, and on the surface of any other mesh.
       vec3 fgOff=contactP-roomP;
       vec3 fgRoomP=${receiver==="traced" ? "roomP" : "dot(fgOff,fgOff)<.0576 ? roomP-fgOff : roomP"};
       vec3 fgRoomN=normalize(fgOff);
       /*faced*/
       if((fgRoomOn||fgRoomIndirect) && roomInside<1. && fgRoomUnder(roomP)){
         roomInside=mix(roomInside,1.,fgRoomFade);
         float covered=fgRoomCanopy*(1.-roomShade.x)*(1.-roomShade.x);
         daylight=mix(daylight,covered,fgRoomFade);
         bounce=mix(bounce,mix(.041,1.,covered),fgRoomFade);
       }
       vec3 fgRoomDye=vec3(1.);
       if(fgRoomDay && fgRoomOn && roomInside>0. && roomShade.x>0.){
         float seen=fgRoomSun(fgRoomP);
         float restored=(fgRoomCanopy-daylight)*seen*fgRoomFade;
         daylight+=restored;
         fgRoomBeam=restored/max(daylight,.0001);
         if(fgPaneCount>0 && fgRoomBeam>0.)
           fgRoomDye=mix(vec3(1.),fgTransmitted(fgRoomP,fgRoomAxis,128.),fgRoomBeam);
       }
       ` : ""}${residual ? "fgRoomResidual=fgRoomOn && fgRoomFade>=1. && fgPlaceK>=0 && fgPlaceK<8 && fgRoomBeam==0. && daylight<=.008;" : ""}
     ` + lighting,
        )
        .replace(
          "#include <aomap_fragment>",
          "reflectedLight.indirectDiffuse *= bounce*openness; reflectedLight.directDiffuse *= mix(1.,openness,.35); reflectedLight.directSpecular *= mix(1.,openness,.35);"+(probes?probeChunk("contactP-.16*fgAwayN","fgAwayN",rooms?"fgSpill=fgBack;":"",rooms && way==="finished" && pixelWork.lightSavings).replace("{","{ vec3 fgAwayN=normalize(contactP-roomP);"):"")+
          (rooms ? `
          fgRoomFill(reflectedLight.indirectDiffuse,reflectedLight.directDiffuse,diffuseColor.rgb,fgRoomP,
            fgRoomN,roomInside,openness);
          ` : "")+"\n#include <aomap_fragment>",
        );
  }
}
