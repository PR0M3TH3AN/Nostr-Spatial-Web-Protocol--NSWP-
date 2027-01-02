import { allPatterns, WallPatterns, wallImage, wallOctave, wallStack, wallWarp } from "./wall-patterns.js";
import {mirrorThings} from "./mirror-light.js";
import {closeUp} from "./studio-limits.js";
import {Shade} from "./shade.js";
import {applyNormal,PackedMaps} from "./packed-maps.js";
import {LocalReflection,reflectionGLSL,roomGroundGLSL} from "./local-reflection.js";
import * as T from "three";
import { slots, textures, type Finishes } from "./environment.js";

import { FineWalls } from "./surface-detail.js";
import { CloseUp } from "./surface-close.js";
import { MaterialAtlas } from "./material-atlas.js";
import { pixelWork } from "./pixel-work.js";
import { without } from "./light-programs.js";


/** Where the tile's three sizes stand in the table with their neighbours: column and row. */
const tileRows = [[0, 21], [0, 37], [8, 37]] as const;
/** Ground mixes finishes within a face. A wall's face has one. */
const cornerRows = (receiver: string) => pixelWork.finishRows && receiver !== "ground";

// Only the dominant recipe at a point is
// sampled. Base paints still blend continuously under the detail layer.
export class CoatingShader {
  readonly fine = closeUp() ? new FineWalls() : undefined;
  readonly walls = new WallPatterns();
  // At .24 repeats per metre the cabin's 128 px grain has a 32.55 mm
  // pitch. Differentiating that bilinear height gives rectangular facets.
  // Retire this coarse grain up close, keeping all authored layer normals.
  get closeLayers() { return this.wallLayers(true); }
  wallLayers(fine: boolean, mask = allPatterns) {
    if (!fine) return layerSource("", mask);
    const bed = this.fine?.close.on ? `
    if(styleId<1.5 && closeMortar.x>=0. && closeSheets)
      forgeHeight-=.0016*closeMortar.x*closeParts.y*fineWeight*coatWeight${CloseUp.depthScale};
    ` : "";
    return layerSource("if(boards && k.x<.5)detail*=1.-fineClose;" + bed, mask);
  }
  wallNormal(fine:boolean,dressed:boolean) {
    // Keep the unpolished response through the fade, including imported
    // normals. The polished lobe takes only geometry, sheet and maps.
    if(!fine && !dressed)return "if(coatOn||fgPack.x>=0.){"+normalGLSL;
    const smooth=dressed ? `
      if(dressMix>0.){
        ${normalResult}
        ${applyNormal}
        coarseN=normal;
        normal=originalN;
        grad=vec3(0.);
      }
    ` : "";
    const full = normalBasis + smooth + (fine ? this.fine!.normal : "") + normalResult;
    return (fine ? "{" : "if(coatOn||fgPack.x>=0.){") + (fine && !dressed && this.fine!.oneFrame ? "\n" + without("noMaps",CloseUp.normal,full) : full);
  }
  /** For the trial that times each kind of saving (pixel-work.ts). */
  readonly work = pixelWork;
  shade=new Shade();
  readonly maps=new PackedMaps();
  private mirror?:LocalReflection;
  get reflection(){return this.mirror;}
  set reflection(probe:LocalReflection|undefined){
    this.mirror=probe;
    if(!probe)return;
    probe.carried=()=>!this.shade.programs.shown.noMirrors;
    probe.switched=()=>this.shade.programs.touch();
  }
  /** `lines`: whether a wall shows planning lines just now. */
  constructor(lines=()=>true) {
    this.shade.unused=()=>({
      noMirrors:pixelWork.mirrorsOut && !this.shade.rooms.mirrors && !this.mirror?.placed,
      noMaps:pixelWork.mapsOut && this.maps.uniforms.fgPack.value.x<0,
      noLines:pixelWork.linesOut && !lines(),
      cut:this.maps.cut,
      cheapClose:pixelWork.cheapOut && !!this.fine?.close.uniforms.closeCheap.value,
    });
  }
  atlas = new MaterialAtlas();
  private knobs = slots.map(() => new T.Vector4());
  private freq = slots.map(() => new T.Vector2());
  private pattern = slots.map(() => new T.Vector4());
  private tint = slots.map(() => new T.Vector4());
  private light = slots.map(() => new T.Vector4());
  private table = new T.DataTexture(new Float32Array(16 * 45 * 4), 16, 45, T.RGBAFormat, T.FloatType);
  /** The visitor's tile, 16 by 16, and the same at half and at a quarter of the size. */
  private readonly tile = new Uint8Array(256);
  private code?: string;
  private active = { value: false };
  // Land picks a ground, bank or road slot. Gray and orange belong to buildings.
  groundActive = false;
  private sky = { value: new T.Color() };
  apply(p: Finishes, horizon?: T.Color) {
    this.fine?.coats.clear();
    this.fine?.apply(p);
    this.atlas.apply(p);
    this.walls.apply(p, !!this.fine);
    this.sky.value = horizon ?? new T.Color(0xbbd7ef);
    this.active.value = false;
    this.groundActive = false;
    slots.forEach((slot, i) => {
      const f = p.finishes?.[slot];
      const on = !!f && Object.keys(f).some((k) => k !== "color" && k !== "layers");
      const stack = f?.layers?.some((l) => !l.off && l.opacity);
      if ((on || stack) && slot !== "water" && slot !== "deep") {
        this.active.value = true;
        if (slot !== "gray" && slot !== "orange") this.groundActive = true;
      }
      this.knobs[i]!.set(
        textures.indexOf(f?.pattern ?? "grain"),
        100 / (f?.scale ?? 100),
        on ? (f.mix ?? 50) / 100 : 0,
        on ? (f.bump ?? 20) * 0.00027 : 0,
      );
      this.freq[i]!.set((f?.contrast ?? 50) / 50, (f?.octave ?? 0) / 100);
      const a = ((f?.rotate ?? 0) * Math.PI) / 180;
      this.pattern[i]!.set(Math.cos(a), Math.sin(a), (f?.seed ?? 0) / 255, (f?.warp ?? 0) / 100);
      const tone = new T.Color(f?.tint ?? 0);
      this.tint[i]!.set(tone.r, tone.g, tone.b, f?.tint === undefined ? 0 : 1);
      this.light[i]!.set(
        (f?.rough ?? 68) / 100,
        on ? (f.shine ?? 12) / 100 : 0,
        on ? (f.reflect ?? 0) / 100 : 0,
        +(on || !!stack),
      );
    });
    if (p.tile && p.tile !== this.code) for (let i = 0; i < 256; i++) this.tile[i] = parseInt(p.tile[i]!, 16) * 17;
    this.code = p.tile;
    this.send();
  }
  /** The finishes' numbers as the shaders read them. Goes to the graphics chip only when one has changed. */
  private send() {
    const now = new Float32Array(this.table.image.data!.length);
    [this.knobs, this.light, this.pattern, this.tint, this.freq].forEach((list, row) => list.forEach((v, i) => v.toArray(now, 4 * (row * 16 + i))));
    let level = Float32Array.from(this.tile, (v) => v / 255);
    for (let k = 0, n = 16; k < 3; k++, n >>= 1) {
      level.forEach((v, i) => { now[4 * ((5 + Math.floor(i / n)) * 16 + i % n) + k] = v; });
      // Once more with its neighbours to the right, below and across, so that one read has all four.
      level.forEach((v, i) => { const x = i % n, y = Math.floor(i / n), r = (x + 1) % n, d = (y + 1) % n; now.set([v, level[y * n + r]!, level[d * n + x]!, level[d * n + r]!], 4 * ((tileRows[k]![1] + y) * 16 + tileRows[k]![0] + x)); });
      const half = n >> 1, finer = level;
      level = Float32Array.from({ length: half * half }, (_, i) => { const at = 2 * Math.floor(i / half) * n + 2 * (i % half); return (finer[at]! + finer[at + 1]! + finer[at + n]! + finer[at + n + 1]!) / 4; });
    }
    if (now.every((v, i) => v === this.table.image.data![i])) return;
    (this.table.image.data as unknown as Float32Array).set(now);
    this.table.needsUpdate = true;
  }
  // Gates use the orange paint slot. Respect its existing reflection
  // and roughness settings without changing the fixture's base paint.
  bindGate(shader:T.WebGLProgramParametersWithUniforms,fixture:T.Matrix4){
    this.shade.bind(shader,fixture);
    if(!this.reflection)return;
    Object.assign(shader.uniforms,this.reflection.uniforms,{gateFinish:{value:this.light[slots.indexOf("orange")]}});
    shader.fragmentShader=reflectionGLSL+"uniform vec4 gateFinish;\n"+shader.fragmentShader.replace(
      "#include <opaque_fragment>", `
        if(${mirrorThings?"(roomAuto||roomReady||bankOpen)":"roomAuto"} && gateFinish.z>0.){
          float rim=1.-abs(dot(normalize(vViewPosition),normal));
          vec3 env=localReflection(vViewPosition,normal,gateFinish.x,outgoingLight);
          float gain=gateFinish.z*openness*(.32+.56*rim*rim)*(1.-.78*gateFinish.x);
          outgoingLight=mix(outgoingLight,env,gain);
        }
        #include <opaque_fragment>`);
  }
  /** After all else is set for a wall's corner: the numbers of the finish that its face has. `slot` finds it by `surfaceKind`, as the pixels do. */
  rows(shader: T.WebGLProgramParametersWithUniforms, receiver: "building" | "traced", slot: string) {
    if (!cornerRows(receiver)) return;
    const at = "#include <project_vertex>";
    if (!shader.vertexShader.includes(at)) throw Error("A wall's corners can't be given their finish.");
    shader.vertexShader = "uniform highp sampler2D coatTable;\nflat varying vec4 coatKnobs,coatLight,coatPattern,coatTint;flat varying vec2 coatFreq;\n" + shader.vertexShader.replace(at, `{
        ${slot}
        coatKnobs=texelFetch(coatTable,ivec2(coatSlot,0),0);coatLight=texelFetch(coatTable,ivec2(coatSlot,1),0);
        coatPattern=texelFetch(coatTable,ivec2(coatSlot,2),0);coatTint=texelFetch(coatTable,ivec2(coatSlot,3),0);coatFreq=texelFetch(coatTable,ivec2(coatSlot,4),0).xy;
      }
      ${at}`);
  }
  bind(shader: T.WebGLProgramParametersWithUniforms, grain: T.Texture, receiver: "ground" | "building" | "traced" = "ground", laid = false, plainGround = false, mask = allPatterns) {
    this.shade.bind(shader, undefined, laid ? "laid" : receiver);
    Object.assign(shader.uniforms, this.reflection?.uniforms,this.maps.uniforms, {
      coatStack: this.atlas.texture,
      coatReady: { value: this.atlas.ready },
      coatNoise: { value: grain },
      coatOn: this.active,
      coatTable: { value: this.table },
      coatSky: this.sky,
    });
    // Only gridMaterial installs the preview uniforms before binding.
    const preview=!!this.fine && shader.uniforms.fineRange===this.fine.uniforms.fineRange;
    // Only the wall program with the close sheets reads the joint back. One
    // fragment's result, computed after the finish's rotation, warp and scale.
    const closest=preview && shader.fragmentShader.includes("uniform bool closeSheets;");
    // Micro detail may have added shine to a matte finish. Test the final
    // values here, keeping both powers inside the branches that consume them.
    const skip=preview && pixelWork.fades;
    const rim="pow(clamp(1.-abs(dot(v,normal)),0.,1.),3.)";
    const half="normalize(v+directionalLights[0].direction)";
    const shine=`pow(max(dot(${skip?half:"halfV"},normal),0.),mix(136.,6.,finishLight.x))`;
    const sky=this.reflection?"localReflection(vViewPosition,normal,finishLight.x,coatSky,outgoingLight)":"coatSky";
    const reflect=preview||mirrorThings ? "if(finishLight.z>0.)" : "";
    const specular=skip?"if(finishLight.y!=0.)":`vec3 halfV=${half};\n       float shine=${shine};\n       `;
    // Preserve the original descending comparisons for exactly the patterns
    // the table can select. Grain (0) takes the unmodified g.g below.
    let first = true;
    const pattern = (id: number, body: string) => {
      if (!(mask & (1 << id))) return "";
      const branch = first ? "if" : "else if";
      first = false;
      return `${branch}(k.x>${id === 1 ? ".5" : id - .5})${body}`;
    };
    shader.fragmentShader =
      `
     ${this.reflection?(receiver==="ground"?roomGroundGLSL:reflectionGLSL):""}
     uniform highp sampler2DArray fgMaps;
     ${without("noMaps","const vec4 fgPack=vec4(-1.,1.,0.,0.);","uniform vec4 fgPack;")}     // Each finish's numbers: knobs, light, pattern, tint, contrast. As uniforms they took 80 of the 224 vectors a headset has
     // for a whole fragment program, and the walls of a lit room no longer fitted there.
     // The tile a visitor drew is in the same picture, under them: a wall already uses as many pictures as it may.
     uniform highp sampler2D coatTable;
     ${mask & wallImage ? `float coatTileAt(vec2 uv,int level){
       int last=(16>>level)-1;
       vec2 q=uv*float(last+1)-.5,f=fract(q);
       ${pixelWork.tileReads ? `ivec2 a=(ivec2(floor(q))&last)+(level==0?ivec2(${tileRows[0]}):level==1?ivec2(${tileRows[1]}):ivec2(${tileRows[2]}));
       vec4 t=texelFetch(coatTable,a,0);` : `       ivec2 a=ivec2(floor(q))&last,b=(a+1)&last;
       vec4 t=vec4(texelFetch(coatTable,ivec2(a.x,5+a.y),0)[level],texelFetch(coatTable,ivec2(b.x,5+a.y),0)[level],texelFetch(coatTable,ivec2(a.x,5+b.y),0)[level],texelFetch(coatTable,ivec2(b.x,5+b.y),0)[level]);`}
       return mix(mix(t.x,t.y,f.x),mix(t.z,t.w,f.x),f.y);
     }
     float coatTile(vec2 uv,vec2 dx,vec2 dy){
       float level=clamp(log2(16.*max(max(length(dx),length(dy)),.0001)),0.,2.);
       int low=int(level);
       ${pixelWork.tileReads ? "if(level<=0.)return coatTileAt(uv,0);" : ""}
       return mix(coatTileAt(uv,low),coatTileAt(uv,min(low+1,2)),level-float(low));
     }` : ""}
     ${cornerRows(receiver) ? `flat varying vec4 coatKnobs,coatLight,coatPattern,coatTint;flat varying vec2 coatFreq;
     vec4 coatRow(int kind,int slotId){return kind==0?coatKnobs:kind==1?coatLight:kind==2?coatPattern:kind==3?coatTint:vec4(coatFreq,0.,0.);}` :
     "vec4 coatRow(int kind,int slotId){return texelFetch(coatTable,ivec2(max(slotId,0),kind),0);}"}
     uniform vec3 coatSky;
     uniform sampler2D coatNoise;
     ${plainGround ? "const bool coatOn=false;" : "uniform bool coatOn;"}
     ${mask & wallStack ? `uniform highp sampler2DArray coatStack;
     uniform float coatReady[${slots.length}];` : ""}
     ${closest ? "vec2 closeMortar=vec2(-1.,0.);" : ""}
     float coatDetail(vec2 uv, vec4 k,int slotId){
       vec4 m=coatRow(2,slotId);
       vec2 freq=coatRow(4,slotId).xy;
       uv=mat2(m.x,m.y,-m.y,m.x)*uv*k.y+vec2(17.,41.)*m.z;
       ${mask & wallWarp ? "if(m.w>0.)uv+=(texture2D(coatNoise,uv*.097).rg-.5)*m.w*2.;" : ""}
       vec2 dx=dFdx(uv),dy=dFdy(uv);
       float footprint=length(abs(dx)+abs(dy));
       if(footprint>=.32)return 0.;
       vec2 g=${preview && (mask & wallImage) ? "k.x>11.5 ? vec2(0.) : " : ""}textureGrad(coatNoise,uv*.24,dx*.24,dy*.24).rg;
       float f=g.g;
       ${pattern(12, "f=coatTile(uv,dx,dy);")}
       ${pattern(11, `{
         float board=fract(floor(uv.y*4.)*.618);
         vec2 cut=.5-abs(fract(vec2(uv.x+board,uv.y*4.))-.5);
         f=smoothstep(0.,.0625,min(cut.x*4.,cut.y))*(.5+.22*board+.19*sin(uv.y*76.+g.r*5.+20.*board)+.08*g.g);
       }`)}${pattern(10, `{
         vec2 cell=uv*vec2(2.,4.);
         cell.x+=floor(cell.y)*.5;
         vec2 joint=abs(fract(cell)-.5);
         ${closest ? `// The mortar bed and the rubbed clay lip share the same running bond.
         float seam=max(joint.x*2.-.5,joint.y)+.009*(g.g-.5)+.006*sin(uv.x*93.+uv.y*117.);
         closeMortar=vec2(smoothstep(.414,.47,seam),1.-smoothstep(0.,.023,abs(seam-.422)));` : ""}
         f=(1.-smoothstep(.414,.47,max(joint.x*2.-.5,joint.y)))*(.72+.23*fract(dot(floor(cell),vec2(.718,.419)))+.05*g.g);
       }`)}
       ${pattern(9, "f=1.-abs(g.r+g.g*.35-.67)*2.;")}
       ${pattern(8, "f=smoothstep(.05,.48,length(fract(uv*2.+g*.44)-.5));")}
       ${pattern(7, "f=.5+.46*sin(length(uv*vec2(1.,.22))*32.+g.r*6.);")}
       ${pattern(6, "f=.5+.48*sin(uv.x*8.+g.r*12.+g.g*2.);")}
       ${pattern(5, "f=abs(g.r-.5)*2.4+.23*g.g;")}
       ${pattern(4, "f=g.r;")}
       ${pattern(3, "f=1.-smoothstep(.35,.54,length(fract(uv*3.+g*.15)-.5));")}
       ${pattern(2, "f=.5+.42*sin(uv.y*29.+g.r*5.);")}
       ${pattern(1, "f=smoothstep(.005,.09,abs(g.r-.5+.06*(g.g-.5)))*.87;")}
       ${mask & wallOctave ? "if(freq.y>0.)f+=(textureGrad(coatNoise,uv*.93,dx*.93,dy*.93).r-.5)*freq.y;" : ""}
       return clamp((f-.5)*freq.x,-.5,.5)*(1.-smoothstep(.045,.32,footprint));
     }
   ` +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
     if(finishLight.w>.5){
       vec3 v=normalize(vViewPosition);
       ${skip?"":`float rim=${rim};\n       `}${reflect}outgoingLight=mix(outgoingLight,${sky},openness*finishLight.z*(.08+.75*${skip?rim:"rim"})*(1.-.78*finishLight.x));
       #if NUM_DIR_LIGHTS > 0
       ${specular}outgoingLight+=reflectedLight.directDiffuse*${skip?shine:"shine"}*finishLight.y*(2.-finishLight.x);
       #endif
     }
     #include <opaque_fragment>`,
      );
  }
}
function layerSource(near="", mask=allPatterns) { return `
  vec4 finishLight=vec4(0.);
  if(coatOn){
    vec4 k=coatRow(0,coatSlot);
    finishLight=coatRow(1,coatSlot);
    finishLight.yz*=coatWeight;
    float detail=(k.z>0.||k.w>0.)?coatDetail(coatUV,k,coatSlot)*coatWeight:0.;
    ${near}vec4 tint=coatRow(3,coatSlot);
    diffuseColor.rgb=mix(diffuseColor.rgb,tint.rgb,tint.w*coatWeight*clamp(.5+detail,0.,1.)*k.z);
    diffuseColor.rgb*=1.+detail*k.z;
    forgeHeight+=detail*k.w;
    ${mask & wallStack ? `vec2 uvStack=coatUV*.25*k.y;
    vec2 dxStack=dFdx(coatUV)*.25*k.y,dyStack=dFdy(coatUV)*.25*k.y;
    if(coatReady[coatSlot]>.5){
      float slice=float(2*coatSlot);
      vec4 pigment=textureGrad(coatStack,vec3(uvStack,slice),dxStack,dyStack);
      vec4 response=textureGrad(coatStack,vec3(uvStack,slice+1.),dxStack,dyStack);
      float coverage=coatWeight*stackWeight;
      diffuseColor.rgb=diffuseColor.rgb*(1.-pigment.a*coverage)+pigment.rgb*coverage*coatShade;
      forgeHeight+=((response.r-.5)*.027-detail*k.w*pigment.a)*coverage;
      finishLight.xyz=mix(finishLight.xyz,response.gba*vec3(1.,coatWeight,coatWeight),stackWeight);
    }` : ""}
  }
`;
}
export const layerGLSL=layerSource();
const normalBasis = `
  vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
  vec3 rx=cross(sy,normal),ry=cross(normal,sx);
  float det=dot(sx,rx);
  vec3 grad=sign(det)*(dFdx(forgeHeight)*rx+dFdy(forgeHeight)*ry);
`;
const normalResult = "  normal=normalize(normal-grad/max(abs(det),1.e-10));";
export const normalGLSL = normalBasis + normalResult + `
`;

/** The mean of each pattern, in their order: what is left of it where its lines are finer than the picture's points. */
const means = [.5, .22, .5, .56, .5, .36, .5, .5, .55, .5, .7, .55];
/**
 * Building programs of a world where a piece or a face has a pattern of its own (format 47): `ownLook` holds the color of its joints
 * and which pattern, plus one. The patterns are drawn by the same lines as the shared materials', only with a strength that shows both
 * colors as they were chosen. No picture is read that wasn't before.
 */
export function ownPattern(shader: T.WebGLProgramParametersWithUniforms) {
  let code = shader.fragmentShader;
  const put = (from: string, to: string) => {
    if (code.split(from).length !== 2) throw Error("The material shader changed: " + from);
    code = code.replace(from, () => to);
  };
  put("vec4 m=coatRow(2,slotId);", "vec4 m=ownLook.w>.5?vec4(1.,0.,0.,0.):coatRow(2,slotId);");
  put("vec2 freq=coatRow(4,slotId).xy;", "vec2 freq=ownLook.w>.5?vec2(1.,0.):coatRow(4,slotId).xy;");
  put("if(footprint>=.32)return 0.;", "ownNear=1.-smoothstep(.045,.32,footprint);\n       if(footprint>=.32)return 0.;");
  put("  if(coatOn){\n    vec4 k=coatRow(0,coatSlot);\n    finishLight=coatRow(1,coatSlot);", `  bool ownOne=ownLook.w>.5;
  if(coatOn||ownOne){
    vec4 k=ownOne?vec4(floor(ownLook.w-.5),1.,1.,.0054):coatRow(0,coatSlot);
    finishLight=ownOne?vec4(.68,.12,0.,1.):coatRow(1,coatSlot);
    if(ownOne)stackWeight=0.;`);
  put("diffuseColor.rgb=mix(diffuseColor.rgb,tint.rgb,tint.w*coatWeight*clamp(.5+detail,0.,1.)*k.z);\n    diffuseColor.rgb*=1.+detail*k.z;", `if(ownOne){
      float mean=ownMeans[int(k.x+.5)];
      diffuseColor.rgb=mix(ownLook.rgb,diffuseColor.rgb,min(1.,1.25*(.5+detail+(1.-ownNear)*(mean-.5))));
    }else{
      diffuseColor.rgb=mix(diffuseColor.rgb,tint.rgb,tint.w*coatWeight*clamp(.5+detail,0.,1.)*k.z);
      diffuseColor.rgb*=1.+detail*k.z;
    }`);
  put("if(coatReady[coatSlot]>.5){", "if(!ownOne&&coatReady[coatSlot]>.5){");
  put('if(styleId>6.5)coatSlot=-2;', "if(styleId>6.5||ownOne)coatSlot=-2;");
  code = code.replaceAll("if(coatOn||fgPack.x>=0.", "if(coatOn||ownLook.w>.5||fgPack.x>=0.").replaceAll("if(coatOn || fgPack.x>=0.", "if(coatOn || ownLook.w>.5 || fgPack.x>=0.");
  shader.fragmentShader = `varying vec4 ownLook;
float ownNear=0.;
const float ownMeans[${means.length}]=float[${means.length}](${means.map((v) => v.toFixed(2)).join(",")});
` + code;
}
