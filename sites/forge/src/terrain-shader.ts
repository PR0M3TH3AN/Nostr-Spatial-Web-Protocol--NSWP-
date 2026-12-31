import type * as T from "three";
import type { Paint } from "./catalog.js";
import { slots } from "./environment.js";
import { hasLayers, LAND_FLOATS, LAYER_FLOATS, maxGroundLayers, packLand } from "./terrain-rules.js";
import { cachedMasks, distantStack, type TerrainDistance } from "./terrain-distance.js";

// Ground materials by slope and height, as the terrain shader reads them (weathering.ts). The numbers live in a uniform
// block, not in uniforms: the ground already uses about 190 of the 224 a phone or a headset has to offer. The block holds
// every area at once, so moving a slider writes 3 KB and compiles nothing.
const row = LAYER_FLOATS / 4;

/** One buffer for each renderer. Everything that draws natural ground in it shares the same world. */
const buffers = new WeakMap<WebGL2RenderingContext, { buffer: WebGLBuffer; holds?: Float32Array }>();
/** Nothing else in the Forge uses uniform blocks, and a block without a binding of its own reads the first. */
const BINDING = 0;

export class LandLayers {
  constructor(private readonly distant?:TerrainDistance){}
  readonly on = { value: false };
  private data = new Float32Array(LAND_FLOATS);
  get worldLayers(){return this.on.value?this.data[0]:0;}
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

export const landHeadGLSL = `
      uniform bool forgeLandOn;
      layout(std140) uniform ForgeLand{vec4 forgeLand[${LAND_FLOATS / 4}];};
      // Degrees from flat, for the up part of a normal: within a tenth of a degree, without the slow function.
      float forgeDegrees(float up){
        float x=min(abs(up),1.);
        float d=sqrt(1.-x)*(89.9962+x*(-12.1533+x*(4.2548-1.0731*x)));
        return up<0.?180.-d:d;
      }
`;
// The default and fixed-offset paths use exactly the same arithmetic,
// order and early-out thresholds. Only the world count is specialized.
// Artist edits still replace the data in the same uniform block.
const accumulate=`
          if(w>.002){
            left-=w;
            w*=share;
            vec4 f=forgeLand[at+5];
            oGround+=w*c.rgb*(f.x+dot(noiseA,forgeLand[at+3])+dot(noiseB,forgeLand[at+4])+f.w*bed.r);
            bump+=w*f.y;
            rippled+=w*forgeLand[at+4].w;
            if(w>most){most=w;mostSlot=f.z;}
          }`;
const shadeLayer=`
          // packLand gives the base all remaining coverage. Open bounds
          // (+/-1e4) saturate even at maximum breakup and fade.
          vec4 c=forgeLand[at+2];
          float w=left;
          if(i+1<layers){
            vec4 a=forgeLand[at],b=forgeLand[at+1];
            float ragged=edgeNoise*c.w;
            vec2 k=vec2(1.);
            if(b.x>-1e4||b.y<1e4)
              k.y=clamp(min(p.y+ragged*(8.+2./b.z)-b.x,b.y-p.y-ragged*(8.+2./b.z))*b.z+.5,0.,1.);
            if(k.y>0.&&(a.x>-1e4||a.y<1e4)){
              float deg=forgeDegrees(clamp(vUp+ragged,-1.,1.));
              k.x=clamp(min(deg-a.x,a.y-deg)*a.z+.5,0.,1.);
            }
            k*=k*(3.-2.*k);
            w=k.x*k.y;
            if(a.w<1.)w*=clamp((a.w-patches)*5.+a.w,0.,1.);
            // Wear can still expose rock outside either band.
            if(b.w>0.)w=max(w,smoothstep(b.w-.23,b.w+.24,exposure));
            w*=left;
          }
${accumulate}`;
const dynamicArea=`
        int layers=int(forgeLand[0][area]);
        int at=1+area*${maxGroundLayers * row};
        float left=1.;
        for(int i=0;i<${maxGroundLayers};i++){
          if(i>=layers||left<.004)break;
          ${shadeLayer}
          at+=${row};
        }`;

// A cached slope mask replaces only the selection rule. The same
// thresholds and grain, relief and ripple contributions apply at every
// distance. Baking borrows the sampler, so keep the live world loop.
function layerStack(n:number, cached=false){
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
        if(left>=.004){
          const int i=${i},at=${1+i*row};
          ${cached ? `
          vec4 c=forgeLand[at+2];
          float w=left;
          ${i+1<n ? "w*=masks["+i+"];" : ""}
          ${accumulate}` : shadeLayer}
        }`).join("");
  const world=`
      if(1.-landW>=.004){
        float share=1.-landW;
        const int layers=${n};
        float left=1.;
        ${cached ? cachedMasks : ""}
        ${steps}
      }`;
  const base=cached ? `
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

/**
 * One area's layers, from the top down until the pixel is covered. Two or three of eight are usually worked out, and
 * none of it reads a texture. Uses the noise and pattern names weathering.ts has at that place.
 */
export function landSource(worldLayers:number,distant=false, cached=false, sparse=false){
  const stack=layerStack(worldLayers,cached);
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
      float crest=abs(fract(ripplePhase)-.5);
      float wave=(.22*smoothstep(.04,.43,crest)-.11)*smoothstep(.17,.72,turf.r+.18*seam.r)*(1.-smoothstep(.12,.48,fwidth(ripplePhase)));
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
      ${distant&&!cached?distantStack(stack):stack}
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
