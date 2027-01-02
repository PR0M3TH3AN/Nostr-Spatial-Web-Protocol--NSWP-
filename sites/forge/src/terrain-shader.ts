import type * as T from "three";
import type { Paint } from "./catalog.js";
import { slots } from "./environment.js";
import { hasLayers, LAND_FLOATS, LAYER_FLOATS, maxGroundLayers, packLand } from "./terrain-rules.js";
import { cachedMasks, distantStack, type TerrainDistance } from "./terrain-distance.js";

// Ground materials by slope and height, as the terrain shader reads them (weathering.ts). The numbers live in a uniform
// block, not in uniforms: the ground already uses about 190 of the 224 a phone or a headset has to offer. The block holds
// every area at once. A slider writes 3 KB. The lean trial only changes programs
// when the set of active tests changes, such as reaching full coverage.
const row = LAYER_FLOATS / 4;
const slopeRule=1, heightRule=2, partialCoverage=4, wearRule=8;

/** One buffer for each renderer. Everything that draws natural ground in it shares the same world. */
const buffers = new WeakMap<WebGL2RenderingContext, { buffer: WebGLBuffer; holds?: Float32Array }>();
/** Nothing else in the Forge uses uniform blocks, and a block without a binding of its own reads the first. */
const BINDING = 0;

export class LandLayers {
  constructor(private readonly distant?:TerrainDistance){}
  readonly on = { value: false };
  private data = new Float32Array(LAND_FLOATS);
  get worldLayers(){return this.on.value?this.data[0]:0;}
  // One digit per world layer. Only the presence of each test affects
  // the program, never slider values, colours or the order of operations.
  get ruleShape(){
    let shape="";
    for(let i=0;i<this.worldLayers;i++){
      const d=this.data,j=4+i*LAYER_FLOATS;
      const bits=(d[j]>-1e4 || d[j+1]<1e4 ? slopeRule:0) |
        (d[j+4]>-1e4 || d[j+5]<1e4 ? heightRule:0) |
        (d[j+3]<1 ? partialCoverage:0) | (d[j+7]>0 ? wearRule:0);
      shape+=bits.toString(16);
    }
    // Ripples are the last component of the second grain row. Empty
    // slots (including disabled layers) were zeroed by packLand. Check
    // every region, since the second stack selects its area per pixel.
    if(!shape)return "";
    for(let i=4+19;i<this.data.length;i+=LAYER_FLOATS)if(this.data[i]!==0)return shape;
    return shape+"-paint";
  }
  // Up to four independent slope bands, a height gate on the top band,
  // and an unconditional base. Only inspect the active world rows.
  get simpleMasks(){
    const n=this.worldLayers;
    if(n<3||n>5)return false;
    for(let i=0;i<n-1;i++){
      const j=4+i*LAYER_FLOATS;
      if(this.data[j+7]>0 || (i>0&&(this.data[j+4]>-1e4||this.data[j+5]<1e4)))return false;
    }
    return true;
  }
  private gl?: WebGL2RenderingContext;
  /** Called as the material's program is made, and again after a lost context. */
  bind(renderer?: Pick<T.WebGLRenderer, "getContext">) {
    const gl = renderer?.getContext?.() as WebGL2RenderingContext | undefined;
    if (!gl?.bindBufferBase) return;
    this.gl = gl;
    this.send();
  }
  set(p: Paint) {
    this.on.value = hasLayers(p);
    if (!this.on.value) {this.distant?.set();return;}
    packLand(p, (slot) => slots.indexOf(slot), this.data);
    this.distant?.set(this.data);
    this.send();
  }
  private send() {
    const { gl } = this;
    if (!gl || gl.isContextLost()) return;
    let own = buffers.get(gl);
    if (!own || !gl.isBuffer(own.buffer)) {
      own = { buffer: gl.createBuffer()! };
      buffers.set(gl, own);
      gl.bindBuffer(gl.UNIFORM_BUFFER, own.buffer);
      gl.bufferData(gl.UNIFORM_BUFFER, LAND_FLOATS * 4, gl.DYNAMIC_DRAW);
    } else if (!this.on.value || own.holds?.every((v, i) => v === this.data[i])) return;
    else gl.bindBuffer(gl.UNIFORM_BUFFER, own.buffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.data);
    own.holds = this.data.slice();
    gl.bindBufferBase(gl.UNIFORM_BUFFER, BINDING, own.buffer);
  }
}

const degrees=`sqrt(1.-x)*(89.9962+x*(-12.1533+x*(4.2548-1.0731*x)))`;
export const landHeadGLSL = `
      uniform bool forgeLandOn;
      layout(std140) uniform ForgeLand{vec4 forgeLand[${LAND_FLOATS / 4}];};
      // Degrees from flat, for the up part of a normal: within a tenth of a degree, without the slow function.
      float forgeDegrees(float up){
        float x=min(abs(up),1.);
        float d=${degrees};
        return up<0.?180.-d:d;
      }
`;
// The default and fixed-offset paths use exactly the same arithmetic,
// order and early-out thresholds. The world count and rule shape are specialized.
// Artist edits still replace the data in the same uniform block.
const accumulate=(masked=false)=>`
          if(${masked?"left>=.004&&":""}w>.002){
            left-=w;
            w*=share;
            vec4 f=forgeLand[at+5];
            oGround+=w*c.rgb*(f.x+dot(noiseA,forgeLand[at+3])+dot(noiseB,forgeLand[at+4])+f.w*bed.r);
            bump+=w*f.y;
            rippled+=w*forgeLand[at+4].w;
            if(w>most){most=w;mostSlot=f.z;}
          }`;
// Regional stacks keep their uniform tests. For a fixed world row the
// same predicates were evaluated on the packed floats by ruleShape.
function shadeRow(flags?:number){
  const live=flags===undefined, bits=flags??(slopeRule|heightRule|partialCoverage|wearRule);
  const slope=bits & slopeRule, height=bits & heightRule;
  const coverage=bits & partialCoverage, wear=bits & wearRule;
  if(!live && !bits)return `
          vec4 c=forgeLand[at+2];
          float w=left;
          ${accumulate()}`;
  return `
          vec4 c=forgeLand[at+2];
          float w=left;
          ${live?"if(i+1<layers)":""}{
            vec4 a=forgeLand[at],b=forgeLand[at+1];
            float ragged=edgeNoise*c.w;
            vec2 k=vec2(1.);
            ${height?`${live?"if(b.x>-1e4||b.y<1e4)":""}
              k.y=clamp(min(p.y+ragged*(8.+2./b.z)-b.x,b.y-p.y-ragged*(8.+2./b.z))*b.z+.5,0.,1.);`:""}
            ${slope?`if(k.y>0.${live?"&&(a.x>-1e4||a.y<1e4)":""}){
              float deg=forgeDegrees(clamp(vUp+ragged,-1.,1.));
              k.x=clamp(min(deg-a.x,a.y-deg)*a.z+.5,0.,1.);
            }`:""}
            k*=k*(3.-2.*k);
            w=k.x*k.y;
            ${coverage?`${live?"if(a.w<1.)":""}w*=clamp((a.w-patches)*5.+a.w,0.,1.);`:""}
            ${wear?`${live?"if(b.w>0.)":""}w=max(w,smoothstep(b.w-.23,b.w+.24,exposure));`:""}
            w*=left;
          }
${accumulate()}`;
}
const shadeLayer=shadeRow();
const dynamicArea=`
        int layers=int(forgeLand[0][area]);
        int at=1+area*${maxGroundLayers * row};
        float left=1.;
        for(int i=0;i<${maxGroundLayers};i++){
          if(i>=layers||left<.004)break;
          ${shadeLayer}
          at+=${row};
        }`;

// Evaluate the independent slope rules together, before the sequential
// coverage test. Keep scalar operation order, including height before
// coverage. The open slope bounds saturate to one for all legal fades.
function liveMasks(n:number){
  const v="vec"+(n-1);
  const column=(offset:number,channel:string)=>v+"("+Array.from({length:n-1},(_,i)=>
    "forgeLand["+(1+i*row+offset)+"]."+channel).join(",")+")";
  return `
        ${v} ragged=edgeNoise*${column(2,"w")};
        ${v} up=clamp(vUp+ragged,-1.,1.),x=min(abs(up),1.);
        ${v} d=${degrees};
        ${v} deg=mix(d,180.-d,lessThan(up,${v}(0.)));
        ${v} k=clamp(min(deg-${column(0,"x")},${column(0,"y")}-deg)*${column(0,"z")}+.5,0.,1.);
        k*=k*(3.-2.*k);
        vec4 b=forgeLand[2];
        if(b.x>-1e4||b.y<1e4){
          float h=clamp(min(p.y+ragged.x*(8.+2./b.z)-b.x,b.y-p.y-ragged.x*(8.+2./b.z))*b.z+.5,0.,1.);
          k.x*=h*(h*(3.-2.*h));
        }
        ${v} coverage=${column(0,"w")};
        k*=clamp((coverage-patches)*5.+coverage,0.,1.);
        masks.${"xyzw".slice(0,n-1)}=k;`;
}

// Baking borrows the sampler. With live masks, share one fixed-offset
// color stack between the cached and exact decisions, even while baking.
function layerStack(n:number, cached=false, vector=false, shape=""){
  if(!n)return `
      for(int pass=0;pass<2;pass++){
        float share=pass==0?1.-landW:landW;
        if(share<.004)continue;
        int area=pass==0?0:landSet;
        ${dynamicArea}
      }`;
  // The first pass always uses area zero. Unroll it so the GPU can
  // address each row directly, including the unconditional bottom.
  const steps=Array.from({length:n},(_,i)=>`
        ${vector?"":"if(left>=.004)"}{
          const int i=${i},at=${1+i*row};
          ${cached||vector ? `
          vec4 c=forgeLand[at+2];
          float w=left;
          ${i+1<n ? "w*=masks["+i+"];" : ""}
          ${accumulate(vector)}` : shape ? shadeRow(parseInt(shape[i],16)) : shadeLayer}
        }`).join("");
  const masks=vector ? `
        vec4 masks;
        ${cached ? `if(forgeDistant){
          ${cachedMasks.replace("vec4 masks=","masks=")}
        }else` : ""}{
          ${liveMasks(n)}
        }` : cached ? cachedMasks : "";
  const world=`
      if(1.-landW>=.004){
        float share=1.-landW;
        const int layers=${n};
        float left=1.;
        ${masks}
        ${steps}
      }`;
  const base=cached&&!vector ? `
      if(forgeDistant){
        ${world}
      }else if(1.-landW>=.004){
        float share=1.-landW;
        int area=0;
        ${dynamicArea}
      }` : world;
  return `
      ${base}
      if(landW>=.004){
        float share=landW;
        int area=landSet;
        ${dynamicArea}
      }`;
}

// Keep derivatives outside the paint branch. A dry stack can still be
// painted with sand or a rippled accent on the same triangle.
const waveAt=(phase:string,width:string)=>`
      float crest=abs(fract(${phase})-.5);
      float wave=(.22*smoothstep(.04,.43,crest)-.11)*smoothstep(.17,.72,turf.r+.18*seam.r)*(1.-smoothstep(.12,.48,${width}));`;
export const paintWave=`${waveAt("paintPhase","paintWidth")}
        ripples=1.+wave;
        sand*=ripples;`;

/**
 * One area's layers, from the top down until the pixel is covered. Two or three of eight are usually worked out, and
 * none of it reads a texture. Uses the noise and pattern names weathering.ts has at that place.
 */
export function landSource(worldLayers:number,distant=false, cached=false, sparse=false, vector=false, shape="", maskTrial=0){
  const stack=layerStack(worldLayers,cached,vector,shape);
  return `
      float grain=bed.g+seam.g-1.;
      float chip=smoothstep(.05,.22,abs(bed.r-seam.r));
      float ridges=smoothstep(.25,.85,seam.a);
      float cracks=mix(seam.a,bed.a,smoothstep(.13,.78,seam.r));
      float band=fract(level*4.+.6*seam.r+.21*bed.b);
      float beds=smoothstep(.05,.16,band)*(1.-smoothstep(.78,.99,band));
      vec2 fineUV=vec2(.83*p.x+.67*p.z,.79*p.z-.48*p.x+.94*p.y);
      float closeUp=(1.-smoothstep(6.,22.-9.*terrainPressure,length(vViewPosition)))*(1.-smoothstep(.015,.12,length(fwidth(fineUV))));
      vec2 gritDx=dFdx(fineUV),gritDy=dFdy(fineUV);
      float grainHeight=0.;
      if(closeUp>0.)grainHeight=textureGrad(coatNoise,fineUV,gritDx,gritDy).g-.5;
      float ripplePhase=dot(p.xz,forgeClimate.zw)*3.1+turf.r*1.35+bed.r*.2;
      ${shape.endsWith("-paint")?`
      paintPhase=ripplePhase;
      paintWidth=fwidth(ripplePhase);
      const float wave=0.;`:waveAt("ripplePhase","fwidth(ripplePhase)")}
      vec4 noiseA=vec4(turf.r,turf.g,chip,grain),noiseB=vec4(ridges,beds,cracks,wave);
      // The noise repeats every few metres, which shows as a pattern in the edges from high above. Seen from there the
      // edges take the same noise much wider, from two directions.
      float edgeNoise=fleck;
      vec2 wideA=p.xz*.0173+.31,wideB=vec2(dot(p.xz,vec2(.0049,.0037)),dot(p.xz,vec2(-.0037,.0049)));
      vec2 wideAX=dFdx(wideA),wideAY=dFdy(wideA),wideBX=dFdx(wideB),wideBY=dFdy(wideB);
      float fromAbove=smoothstep(.0014,.0052,length(wideAX)+length(wideAY));
      if(fromAbove>0.){
        vec2 wide=textureGrad(coatNoise,wideA,wideAX,wideAY).rg*.6+textureGrad(coatNoise,wideB,wideBX,wideBY).rg*.6-.6;
        edgeNoise=mix(fleck,wide.r+.4*wide.g,fromAbove);
      }
      float patches=smoothstep(-.24,.05,edgeNoise);
      oShade=(1.-.40*vLayers.z)*(1.+.34*grainHeight*closeUp);
      // A painted area takes over from the world by its weight. Where it holds alone, only its own layers are worked out.
      int landSet=0;
      float landW=0.;
      if(forgeRegionOn${sparse?" && forgeInside(p.xz,forgeRegionBox)":""}){
        vec2 regionUV=(p.xz+vec2(turf.r-.5,bed.g-.5)*1.6)/forgeRegionWidth+.5;
        vec3 sets=${sparse?"textureLod(forgeRegions,regionUV,0.)":"texture2D(forgeRegions,regionUV)"}.rgb;
        landW=min(1.,sets.r+sets.g+sets.b)*step(max(abs(p.x),abs(p.z)),forgeRegionWidth*.5);
        landSet=sets.g>sets.r?(sets.b>sets.g?3:2):(sets.b>sets.r?3:1);
      }
      oGround=vec3(0.);
      float bump=0.,rippled=0.,most=0.,mostSlot=-1.;
      ${distant&&!cached?distantStack(stack,maskTrial):stack}
      oGround*=1.-.19*exposure;
      oHeight=closeUp*(grainHeight*.005+(seam.r-.5)*.009+(bed.b-.5)*.018*bump+wave*rippled*.022)*terrainCoverage;
      oSlope=1.-smoothstep(forgeSlopes.x,forgeSlopes.y,vUp+fleck*forgeEdges);
      oRipples=1.+wave;
      // A material of the world's own brings its texture along. The library's own ones have none.
      oSlot=mostSlot<0.?0:int(mostSlot);
      oStack=mostSlot<0.?0.:smoothstep(.5,.88,most);
      // Turf, soil and stone painted by hand, needles under trees and banks keep the world's own materials.
      oCover=forgeGrass*(.57+.48*turf.r+.4*turf.g);
      oEarth=forgeSoil*(.44+.65*turf.g+.38*bed.r);
      oStrata=forgeRock*(.42+.3*cracks+.24*beds+.25*bed.r+.3*grain);
      oSand=forgeSand*(.70+.4*turf.g+.17*turf.r)*oRipples;
      if(forgeKinds.x>=0.){
        oCover=mix(forgeGrass,forgeCarpet,forgeKinds.z<.5?.36:1.)*(.44+.67*turf.r+.38*turf.g+.15*fleck);
        oEarth=mix(forgeSediment,forgeSoil,.15)*(.73+.36*turf.r+.2*grain);
        oStrata=mix(forgeBedrock,forgeRock,.19)*(.6+.3*chip+.3*grain+.2*ridges);
      }
`;
}
export const landGLSL=landSource(0);
