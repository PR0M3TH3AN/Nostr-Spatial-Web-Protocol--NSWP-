import { renderDefaults } from "./render-defaults.js";
import { quality } from "./quality-trials.js";
import { questBudget, questPace, reducedTerrain } from "./quest-budget.js";
import { terrainTrials } from "./terrain-trials.js";
import { TerrainDistance } from "./terrain-distance.js";
import type { MapBox } from "./terrain-footprint.js";
import { waterTurns } from "./landscape.js";
import {slots} from "./environment.js";
import {pavements,streets} from "./road-data.js";
import {CoatingShader,layerGLSL} from "./coating-shader.js";
import {banks} from "./environment.js";
import {highland,stones,soils,covers,mineralColors} from "./geology.js";
import {LandLayers,landGLSL,landHeadGLSL,landSource,paintWave} from "./terrain-shader.js";
import * as T from "three";
import { waters, cliffAngle, regionPaint, type Paint } from "./catalog.js";

declare const __bedLight:boolean;
// Where real light plays on the bottom (bed-light.ts), nothing is painted there.
const bedLit=typeof __bedLight!=="undefined"&&__bedLight;

// One shared, mipmapped data tile for turf, grit and bedding. Built on first
// use. Filtering wraps even at negative coordinates and across chunk edges.
let tile: T.DataTexture | undefined;
export function weatherTile() {
  if (tile) return tile;
  const n = 128;
  const bytes = new Uint8Array(n * n * 4);
  let state = 7329;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const values = Float32Array.from({ length: n * n }, random);
  const fade = (x: number) => x * x * (3 - 2 * x);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  function noise(x: number, y: number, period: number) {
    const i = Math.floor(x),
      j = Math.floor(y);
    const a = fade(x - i),
      b = fade(y - j),
      mask = period - 1;
    const v = (u: number, w: number) => values[(u & mask) + n * (w & mask)]!;
    return mix(mix(v(i, j), v(i + 1, j), a), mix(v(i, j + 1), v(i + 1, j + 1), a), b);
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i / n,
        y = j / n,
        p = (j * n + i) * 4;
      const patch = noise(4 * x, 4 * y, 4),
        mottling = noise(16 * x, 16 * y, 16);
      const grain = noise(64 * x, 64 * y, 64);
      const bed = 6 * y + 0.85 * patch + 0.23 * mottling + 0.09 * grain;
      const split = bed - Math.floor(bed);
      bytes[p] = Math.round(255 * (0.52 * patch + 0.32 * mottling + 0.16 * grain));
      bytes[p + 1] = Math.round(255 * (0.46 * grain + 0.32 * random() + 0.22 * mottling));
      bytes[p + 2] = Math.round(255 * (0.34 * patch + 0.36 * grain + 0.3 * split));
      bytes[p + 3] = split < 0.08 ? 57 : split < 0.16 ? 233 : Math.round(108 + 82 * mottling);
    }
  tile = new T.DataTexture(bytes, n, n);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.magFilter = T.LinearFilter;
  tile.needsUpdate = true;
  return tile;
}

// The camera may be beyond the bump fade but still looking at a road
// or a painted finish. Test the final gradient, with all derivatives
// taken before branching so a slope across a pixel quad stays intact.
const terrainNormalGLSL = `
  vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
  float dx=dFdx(forgeHeight),dy=dFdy(forgeHeight);
  if(dx!=0.||dy!=0.){
    vec3 rx=cross(sy,normal),ry=cross(normal,sx);
    float det=dot(sx,rx);
    vec3 grad=sign(det)*(dx*rx+dy*ry);
    normal-=grad/max(abs(det),1.e-10);
  }
  normal=normalize(normal);`;

// Use the same layer math in Natural and on exposed patches of a blockout.
// All coordinates are in recipe metres, even while the tabletop moves.
// Three base lookups. Geological palettes sample the same tile once more
// for near detail. No second pass, extra geometry or per-frame CPU work.
/** What the ground is painted from. */
export type Pigments={layers:{value:T.DataTexture|null};painted:{value:boolean};edges:{value:number};slopes:T.Vector4;kind:T.Vector4;climate:T.Vector4}&
  Record<"grass"|"rock"|"soil"|"bedrock"|"sediment"|"carpet"|"sand"|"shore",T.Color>;

// Unknown maps or writes outside the normal binding path keep the full
// shader work until the owner supplies the new footprint.
function bound<V>(map:T.IUniform<T.DataTexture|null>,fallback:V){
  let version=-1,current=fallback,source=map.value;
  return {
    get value(){return map.value===source && source?.version===version?current:fallback;},
    set(v?:V){source=map.value;version=source?.version??-1;current=v??fallback;}
  };
}
export function weathered<TMaterial extends T.Material>(mat: TMaterial, grid = false,coating=new CoatingShader()) {
  const roads={value:null as T.DataTexture|null},roadOn={value:false},streetColors=streets.map(k=>new T.Color(pavements[k]));
  const map = { value: null as T.DataTexture|null }, enabled={value:false};
  const kind=new T.Vector4(-1,0,0,0),climate=new T.Vector4(), geological=new T.Color(), sediment=new T.Color(), carpet=new T.Color(), accent=new T.Color();
  const paleSand=new T.Color(0xcdbd9c),shoreColor=new T.Color(),bedColor=new T.Color(),surfaceStyle=new T.Vector2();
  const beach=new T.Color(), lake=new T.Color();
  const grass = new T.Color(),
    rock = new T.Color(),
    soil = new T.Color();
  const terrainPressure={value:0};
  // At native size retain the exact slope rules. The filtered lookup can
  // change last-bit colours even on dry, distant, unpainted ground.
  const optimized=questBudget&&!grid;
  const maskTrial=grid?0:quality.terrainShade;
  const distance=maskTrial || (optimized && questPace!=="native") ? new TerrainDistance():undefined;
  if(distance)mat.addEventListener("dispose",()=>distance.dispose());
  const land=new LandLayers(distance);
  // Avoid unbounded program growth while artists rearrange layers. Once
  // four rule layouts have compiled, unfamiliar shapes use the normal
  // unrolled program. A previously seen shape can still be reused.
  const shapes=terrainTrials.leanRules&&!grid?new Set<string>():undefined;
  let selected="";
  let direct=renderDefaults.landFast || optimized || !!shapes || !!maskTrial;
  const layout=()=>direct?land.worldLayers:0;
  // Natural ground owns its finish table. A wall finish alone cannot
  // enable it on geological terrain. Legacy ground also uses coatOn for
  // its normals, so leave that uniform dynamic there and on the grid.
  let plain=false;
  // The independent trial always blends from live rules at distance. Do
  // not opt it into the older all-range cache on lower resolution layers.
  const cached=()=>!maskTrial && reducedTerrain && plain && !!layout() && !!distance?.active;
  // Live-only masks can round differently at native resolution. Keep the
  // existing native source. Trials can still compare both in a single pose.
  let masksEnabled:boolean|undefined;
  const vector=()=>(masksEnabled??cached()) && plain && direct && land.simpleMasks;
  const rules=()=>selected && direct && !vector() && !cached() ? selected : "";
  const setLand=(p:Paint)=>{
    const before=layout(), wasCached=cached(), wasPlain=plain, wasVector=vector();
    const previous=rules();
    land.set(p);
    if(shapes){
      const shape=land.ruleShape;
      if(shape && shapes.size<4)shapes.add(shape);
      selected=shapes.has(shape)?shape:"";
    }
    plain=!grid && kind.x>=0 && !coating.groundActive;
    if(layout()!==before || wasCached!==cached() || wasPlain!==plain || wasVector!==vector() || previous!==rules())mat.needsUpdate=true;
    noticed();
  };
  const limits = new T.Vector4(), edges = {value:1},  bedding = { value: 0.65 };
  const regions={value:null as T.DataTexture|null},regionOn={value:false},regionWidth={value:64};
  const everywhere:MapBox=[-1e6,-1e6,1e6,1e6];
  const footprint=optimized ? {
    forgeRegionBox:bound(regions,everywhere),forgeRoadBox:bound(roads,everywhere),forgeDryAbove:bound<number>(map,1e6),
  } : undefined;
  // Fold only absent texture sources on specialized ground. The compiler
  // can discard their samplers and the entire dynamic regional layer loop.
  // A stroke or palette edit within an existing map keeps the same program.
  // Natural ground of every world, at every pace: what its recipe lacks is left out of the program, not asked at each pixel.
  const specialize=()=>!grid;
  let facts=grid?"":"-land-0";
  const noticed=()=>{
    const now="-land-"+(+land.on.value+2*(+(kind.x>=0)));
    if(specialize()&&facts!==now){facts=now;mat.needsUpdate=true;}
  };
  // The optimized profile also has an explicit generic reference mode.
  // Keep all three live map inputs when the benchmark selects that mode.
  const foldMaps=()=>specialize()&&(!optimized||direct);
  const maps=()=>foldMaps()?"-maps-"+(+roadOn.value+2*(+enabled.value)+4*(+regionOn.value)):"";
  const mapFlag=(name:string,on:boolean)=>foldMaps()&&!on?"const bool "+name+"=false;":"uniform bool "+name+";";
  function setMap(map:{value:T.DataTexture|null},flag:{value:boolean},texture:T.DataTexture|null){
    if(foldMaps()&&flag.value!==!!texture)mat.needsUpdate=true;
    map.value=texture;
    flag.value=!!texture;
  }
  // Shared with GroundBaker, which fills the textures and flips the switches.
  // Bake pages require three live samplers even on a shader with a
  // false uniform. Select that program only while a baker owns the pages.
  // Its output switch still changes twice per page without recompiling.
  let baking=false;
  const bake={on:{
    get value(){return baking;},
    set value(on:boolean){
      if(!grid && on!==baking)mat.needsUpdate=true;
      baking=on;
    }
  },out:{value:false},slope:{value:Math.cos(55*Math.PI/180)},half:{value:32},pages:{value:2},
    index:{value:null as T.Texture|null},coarse:{value:null as T.Texture|null},fine:{value:null as T.Texture|null}};
  const sets=[0,1,2].map(()=>({kind:new T.Vector4(-1,0,0,0),climate:new T.Vector2(),bedrock:new T.Color(),sediment:new T.Color(),
    carpet:new T.Color(),grass:new T.Color(),rock:new T.Color(),soil:new T.Color(),slopes:new T.Vector4(),misc:new T.Vector2()}));
  const groundGLSL=`
      float slope=1.-smoothstep(forgeSlopes.x,forgeSlopes.y,vUp+fleck*forgeEdges);
      float earthMask=1.-smoothstep(forgeSlopes.z,forgeSlopes.w,vUp+fleck*forgeEdges);
      float worn=max(smoothstep(.04,.50,exposure),earthMask);
      float stone=max(slope,smoothstep(.48,.95,exposure+.13*slope));
      vec3 cover=forgeGrass*(.57+.48*turf.r+.4*turf.g);
      vec3 earth=forgeSoil*(.44+.65*turf.g+.38*bed.r);
      float cracks=mix(seam.a,bed.a,smoothstep(.13,.78,seam.r));
      float layered=.06+.51*bed.b+.45*seam.r+.52*cracks+.32*seam.g+.1*turf.g;
      float fractured=.36+.70*bed.g+.56*seam.g-.37*abs(bed.r-seam.r)+.13*turf.r;
      vec3 strata=forgeRock*mix(fractured,layered,forgeBedding);
      vec3 sand=forgeSand*(.70+.4*turf.g+.17*turf.r);
      float ripples=1.;
      float forgeHeight=0.;
      float forgeShade=1.;
      if(forgeKinds.x>=0.){
        float cavity=vLayers.z;
        // Keep detail at ground level and fade it before it sparkles in stereo.
        // Distance is in view space, accounting for the tabletop's scale via derivatives.
        vec2 fineUV=vec2(.83*p.x+.67*p.z,.79*p.z-.48*p.x+.94*p.y);
        float closeUp=(1.-smoothstep(6.,22.-9.*terrainPressure,length(vViewPosition)))*(1.-smoothstep(.015,.12,length(fwidth(fineUV))));
        vec2 gritDx=dFdx(fineUV),gritDy=dFdy(fineUV);
        float grainHeight=0.;
        if(closeUp>0.)grainHeight=textureGrad(coatNoise,fineUV,gritDx,gritDy).g-.5;
        forgeShade=(1.-.40*cavity)*(1.+.34*grainHeight*closeUp);
        forgeHeight=closeUp*(grainHeight*.005+(bed.b-.5)*.018*slope+(seam.r-.5)*.009);
        forgeHeight*=terrainCoverage;
        // Directional sand follows the authored wind. Materials switch by
        // uniform only, so a kit swap cannot invalidate the terrain program.
        float ripplePhase=dot(p.xz,forgeClimate.zw)*3.1+turf.r*1.35+bed.r*.2;
        float crest=abs(fract(ripplePhase)-.5);
        ripples=1.+(.22*smoothstep(.04,.43,crest)-.11)*smoothstep(.17,.72,turf.r+.18*seam.r);
        ripples=mix(ripples,1.,smoothstep(.12,.48,fwidth(ripplePhase)));
        sand*=ripples;
        if(forgeKinds.z==3.)forgeHeight+=closeUp*(ripples-1.)*.022*terrainCoverage;
        float ridges=smoothstep(.25,.85,seam.a);
        float chip=smoothstep(.05,.22,abs(bed.r-seam.r));
        float grain=bed.g+seam.g-1.;
        float band=fract(level*4.+.6*seam.r+.21*bed.b);
        float beds=smoothstep(.05,.16,band)*(1.-smoothstep(.78,.99,band));
        float style=forgeKinds.x;
        float relief=style<.5 ? .72+.3*chip+.33*grain+.19*ridges :
          style<1.5 ? .84+.24*beds+.14*grain+.19*bed.r :
          style<2.5 ? .64+.34*beds+.38*bed.b+.16*grain :
          style<3.5 ? .49+.65*cracks+.32*ridges+.2*grain :
          style<4.5 ? .58+.46*chip+.25*seam.a+.23*grain :
          .64+.55*smoothstep(.2,.76,turf.g)+.34*grain;
        strata=mix(forgeBedrock,forgeRock,.19)*mix(relief,layered,.45*forgeBedding);
        float wet=clamp(forgeClimate.y+fleck*1.6+.18*(1.-slope)-.2*exposure+.40*(vLayers.w-.24),0.,1.);
        float grit=forgeKinds.y<.5||forgeKinds.y>3.5 ? .72+.55*chip+.42*grain :
          forgeKinds.y<1.5 ? .76+.34*turf.r+.16*cracks :
          forgeKinds.y<2.5 ? .73+.36*turf.r : .7+.56*turf.g+.16*bed.b;
        earth=mix(forgeSediment,forgeSoil,.15)*grit*(1.-.34*wet);
        vec3 turfColor=forgeKinds.z<.5?mix(forgeGrass,forgeCarpet,.36):forgeCarpet;
        cover=turfColor*(.44+.67*turf.r+.38*turf.g+.15*fleck);
        if(forgeKinds.z==3.)cover=mix(sand,forgeCarpet*(.55+.85*turf.r)*ripples,.52);
        if(forgeKinds.z==4.)cover=mix(cover,vec3(.57,.75,.88),.44)*(.77+.32*cracks+.24*chip);
        if(forgeKinds.z==5.)cover*=.96+.16*grain;
        float growth=forgeKinds.z==1.||forgeKinds.z==2.?smoothstep(.48,.87,wet+.37*seam.r)*.65:0.;
        strata=mix(strata,cover,growth*(1.-exposure));
        worn=max(worn,smoothstep(.74,.96,wet)*.63);
      }
      int coatSlot=stone>.5?2:(worn>.5?1:0);
      // Fade to the continuous base at slot boundaries without sampling
      // an adjacent stack. Preserve snow, litter and hand-painted edges.
      float stackWeight=smoothstep(.0,.38,abs(stone-.5));
      if(stone<=.5)stackWeight*=smoothstep(.0,.38,abs(worn-.5));
      if(forgeKinds.x>=0.){
        float split=1.-smoothstep(.012,.055,abs(bed.r+.36*seam.g-.67));
        float shelf=smoothstep(.58,.87,bed.b+.24*seam.g-.18*turf.r);
        strata*=(1.-.35*split)*(.87+.24*shelf+.13*seam.a);
        strata=mix(strata,earth,.17*(1.-smoothstep(.13,.67,vUp))*split);
        float talus=smoothstep(.28,.83,earthMask)*(1.-stone);
        earth=mix(earth,strata,talus*smoothstep(.42,.73,bed.g+.21*seam.r));
        forgeHeight-=.009*stone*split*(1.-smoothstep(.02,.12,length(fwidth(side))));
      }
      vec3 groundColor=mix(mix(cover,earth,worn),strata,stone)*(1.-.19*exposure);
      if(forgeKinds.x>=0. && forgeClimate.x<25.){
        float snow=smoothstep(forgeClimate.x-1.,forgeClimate.x+.55,p.y+fleck*4.);
        snow*=smoothstep(.22,.74,vUp+fleck-.21*exposure);
        stackWeight*=1.-snow;
        groundColor=mix(groundColor,vec3(.86,.92,1.)*(.82+.32*turf.r),snow);
      }`;
  // A painted ground layer set (world format 1) is the same layering with
  // that set's uniforms, mixed over the world's by its painted weight. Only
  // the strongest set is evaluated, so at most two layerings run per pixel.
  const regionGLSL=`
      vec2 forgeWind=forgeClimate.zw;
      if(forgeRegionOn){
        vec2 regionUV=(p.xz+vec2(turf.r-.5,bed.g-.5)*1.6)/forgeRegionWidth+.5;
        vec3 sets=texture2D(forgeRegions,regionUV).rgb;
        float regionW=min(1.,sets.r+sets.g+sets.b)*step(max(abs(p.x),abs(p.z)),forgeRegionWidth*.5);
        if(regionW>.004){
          int regionSet=sets.g>sets.r?(sets.b>sets.g?2:1):(sets.b>sets.r?2:0);
          vec3 rGround,rCover,rEarth,rStrata;
          float rSlope,rHeight,rShade,rStack;
          int rCoat;
          {
            vec4 forgeSlopes=forgeSetSlopes[regionSet];
            vec4 forgeKinds=forgeSetKinds[regionSet];
            vec4 forgeClimate=vec4(forgeSetClimate[regionSet],forgeWind);
            vec3 forgeBedrock=forgeSetBedrock[regionSet],forgeSediment=forgeSetSediment[regionSet],forgeCarpet=forgeSetCarpet[regionSet];
            vec3 forgeGrass=forgeSetGrass[regionSet],forgeRock=forgeSetRock[regionSet],forgeSoil=forgeSetSoil[regionSet];
            float forgeBedding=forgeSetMisc[regionSet].x,forgeEdges=forgeSetMisc[regionSet].y;
            ${groundGLSL}
            rGround=groundColor;rCover=cover;rEarth=earth;rStrata=strata;
            rSlope=slope;rHeight=forgeHeight;rShade=forgeShade;rStack=stackWeight;rCoat=coatSlot;
          }
          groundColor=mix(groundColor,rGround,regionW);
          cover=mix(cover,rCover,regionW);earth=mix(earth,rEarth,regionW);strata=mix(strata,rStrata,regionW);
          slope=mix(slope,rSlope,regionW);forgeHeight=mix(forgeHeight,rHeight,regionW);forgeShade=mix(forgeShade,rShade,regionW);
          if(regionW>.5){coatSlot=rCoat;stackWeight=rStack;}
        }
      }`;
  const prepare = mat.onBeforeCompile.bind(mat);
  coating.shade.programs.own(mat,"probes");
  mat.customProgramCacheKey = () => (grid ? "weather-grid-v5" : "weather-natural-v5")+
    (layout()?"-layers-"+layout():"")+(rules()?"-rules-"+rules():"")+(optimized?"-bounded":"")+(distance?"-distance":"")+(maskTrial?"-maskTrial"+maskTrial:"")+(plain?"-plain":"")+(cached()?"-cached":"")+(vector()?"-vector":"")+(!grid&&baking?"-baking":"")+maps()+facts;
  mat.onBeforeCompile = (shader, renderer) => {
    const count=layout(),shape=rules(),paintOnly=shape.endsWith("-paint");
    // A nonzero count in the Quest program key guarantees a live layer
    // stack. setLand and landFast invalidate that key on any transition
    // to the legacy palette. Keep the uniform switch on the original path
    // because removing it can affect the last bit of color rounding.
    const layers=optimized||count ? landSource(count,!!distance,cached(),optimized,optimized&&vector(),shape,maskTrial) : landGLSL;
    const ground=optimized && count ? "{"+layers+"}" : `
      if(forgeLandOn){
        ${layers}
      }else{
        ${groundGLSL}
        ${regionGLSL}
        oGround=groundColor;oCover=cover;oEarth=earth;oStrata=strata;oSand=sand;
        oSlope=slope;oHeight=forgeHeight;oShade=forgeShade;oStack=stackWeight;oRipples=ripples;oSlot=coatSlot;
      }`;
    prepare(shader, renderer);
    // Share coatNoise so the probe volume costs no extra terrain sampler slot.
    coating.bind(shader,weatherTile(),"ground",false,plain);
    // On older ground without geology, coatOn also enables the normal calculation.
    // Keep that path and the shared building uniform intact across palette changes.
    const all = shader.uniforms.coatOn;
    shader.uniforms.coatOn = { get value() { return kind.x < 0 ? all.value : coating.groundActive; } };
    land.bind(renderer);
    Object.assign(shader.uniforms, {
      terrainPressure,forgeLandOn:land.on,
      forgeShore:{value:shoreColor},forgeBottom:{value:bedColor},forgeStyle:{value:surfaceStyle},
      forgeKinds:{value:kind},forgeClimate:{value:climate},forgeBedrock:{value:geological},forgeSediment:{value:sediment},forgeCarpet:{value:carpet},forgeAccent:{value:accent},
      forgeRoads:roads,forgeRoadOn:roadOn,forgeStreet: {value:streetColors},forgeLayers:map,forgeTurns:waterTurns, forgePainted:enabled, forgeSand:{value:beach}, forgeDeep:{value:lake},
      forgeGrass: { value: grass },
      forgeRock: { value: rock },
      forgeSoil: { value: soil },
      forgeSlopes: { value: limits }, forgeEdges:edges,
      forgeBedding: bedding,
      forgeRegions:regions,forgeRegionOn:regionOn,forgeRegionWidth:regionWidth,
      forgeBakeOn:bake.on,forgeBakeOut:bake.out,forgeBakeSlope:bake.slope,forgeBakeHalf:bake.half,forgeBakePages:bake.pages,
      forgeBakeIndex:bake.index,forgeBakeCoarse:bake.coarse,forgeBakeFine:bake.fine,
      forgeSetSlopes:{value:sets.map(v=>v.slopes)},forgeSetKinds:{value:sets.map(v=>v.kind)},
      forgeSetClimate:{value:sets.map(v=>v.climate)},forgeSetMisc:{value:sets.map(v=>v.misc)},
      forgeSetBedrock:{value:sets.map(v=>v.bedrock)},forgeSetSediment:{value:sets.map(v=>v.sediment)},
      forgeSetCarpet:{value:sets.map(v=>v.carpet)},forgeSetGrass:{value:sets.map(v=>v.grass)},
      forgeSetRock:{value:sets.map(v=>v.rock)},forgeSetSoil:{value:sets.map(v=>v.soil)},
    });
    // Only natural ground owns the bake samplers. Lend the page index
    // slot to the slope lookup while no bake is read or written.
    if(distance){
      const mask=()=>bake.on.value||bake.out.value||(maskTrial&&(!plain||!layout()))?undefined:distance.active;
      shader.uniforms.forgeDistant={get value(){return !!mask();}};
      shader.uniforms.forgeBakeIndex={get value(){return mask()??bake.index.value;}};
    }
    if(footprint)Object.assign(shader.uniforms,footprint);
    const varyings = `varying vec4 vLand;
      varying float vUp;
      varying vec4 vPaint, vLayers;
    `;
    shader.vertexShader =
      "attribute vec4 landWeights, landLayers; attribute float exposureMask;\n" +
      varyings +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vLand = vec4(position, exposureMask);
        vUp = normal.y;
        vPaint=landWeights; vLayers=landLayers;`,
      );
    // Append after the existing grid lines. The measured ground remains
    // untouched wherever the artist has not painted.
    shader.fragmentShader =
      varyings +
      `
      ${mapFlag("forgePainted",enabled.value)}
      uniform vec4 forgeKinds,forgeClimate;
      uniform vec3 forgeBedrock,forgeSediment,forgeCarpet,forgeAccent;
      uniform sampler2D forgeLayers,forgeRoads;
      uniform float forgeTurns;
      ${mapFlag("forgeRoadOn",roadOn.value)}
      uniform vec3 forgeStreet[5];
      uniform vec3 forgeSand,forgeDeep,forgeShore,forgeBottom;
      uniform vec2 forgeStyle;
      uniform vec3 forgeGrass, forgeRock, forgeSoil;
      uniform vec4 forgeSlopes;
      uniform float forgeEdges;
      uniform float forgeBedding, terrainPressure;
      uniform sampler2D forgeRegions;
      uniform bool forgeBakeOn,forgeBakeOut;
      uniform float forgeBakeSlope,forgeBakeHalf,forgeBakePages;
      uniform sampler2D forgeBakeIndex;${distance?"\n      uniform bool forgeDistant;":""}
      uniform highp sampler2DArray forgeBakeCoarse,forgeBakeFine;
      ${mapFlag("forgeRegionOn",regionOn.value)}
      ${footprint?`uniform vec4 forgeRegionBox,forgeRoadBox;
      uniform float forgeDryAbove;
      bool forgeInside(vec2 p,vec4 b){
        return all(greaterThanEqual(p,b.xy))&&all(lessThanEqual(p,b.zw));
      }`:""}
      uniform float forgeRegionWidth;
      uniform vec4 forgeSetSlopes[3],forgeSetKinds[3];
      uniform vec2 forgeSetClimate[3],forgeSetMisc[3];
      uniform vec3 forgeSetBedrock[3],forgeSetSediment[3],forgeSetCarpet[3],forgeSetGrass[3],forgeSetRock[3],forgeSetSoil[3];
      ${landHeadGLSL}
    ` +
      shader.fragmentShader.replace(
        "#include <alphamap_fragment>",
        `
      // Baked ground (a test switch, off by default): flat enough ground on a
      // baked page takes its colour from the bake and skips the layering.
      // Steep faces, caves and pages not baked yet stay live.
      vec4 finishLight=vec4(0.);
      float forgeBump=0.;
      bool forgeUseBaked=false;
      vec3 forgeBakedColor=vec3(0.);
      // Only the natural material owns a GroundBaker. Keep its three
      // unused samplers out of the worn grid, which also needs rain cover.
      #if ${grid || !baking ? 0 : 1}
      if(forgeBakeOn&&!forgeBakeOut&&vUp>forgeBakeSlope){
        vec2 pageCell=(vLand.xz+forgeBakeHalf)/32.;
        ivec2 page=ivec2(floor(pageCell));
        if(page.x>=0&&page.y>=0&&float(page.x)<forgeBakePages&&float(page.y)<forgeBakePages){
          vec4 slot=floor(texelFetch(forgeBakeIndex,page,0)*255.+.5);
          vec2 pageUV=vec2(fract(pageCell.x),1.-fract(pageCell.y));
          vec4 baked=vec4(0.);
          if(slot.a>0.)baked=vec4(0.);
          else if(slot.b>0.)baked=texture(forgeBakeFine,vec3(pageUV,slot.b-1.));
          else if(slot.r+slot.g>0.)baked=texture(forgeBakeCoarse,vec3(pageUV,slot.r*256.+slot.g-1.));
          if(baked.a>.5){forgeUseBaked=true;forgeBakedColor=baked.rgb;}
        }
      }
      #endif
      if(forgeUseBaked)diffuseColor.rgb=forgeBakedColor;
      else{
      vec3 p=vLand.xyz;
      vec4 turf=texture2D(coatNoise,p.xz*0.217);
      // Cross the two vertical projections so no cliff faces down a streak.
      vec2 side=vec2(dot(p.xz,vec2(.218,.147)),dot(p.xz,vec2(-.167,.265)));
      float level=p.y*.318+dot(p.xz,vec2(.021,-.018));
      vec4 seam=texture2D(coatNoise,vec2(side.y,level*.72));
      vec4 bed=texture2D(coatNoise,vec2(side.x,level+.12*seam.r));
      float fleck=(turf.r-.5)*.40+(bed.r-.5)*.27+(turf.g-.5)*.15+(seam.r-.5)*.23;
      float exposure=clamp(vLand.w*(1.+fleck),0.,1.);
      float terrainCoverage=${grid?"max(smoothstep(0.,.26,vLand.w),min(1.,dot(vPaint,vec4(1.))+vLayers.x))":"1."};
      vec3 oGround,oCover,oEarth,oStrata,oSand;
      float oSlope,oHeight,oShade,oStack,oRipples;
      ${paintOnly?"float paintPhase=0.,paintWidth=0.;":""}
      int oSlot;
      ${ground}
      vec3 groundColor=oGround,cover=oCover,earth=oEarth,strata=oStrata,sand=oSand;
      float slope=oSlope,forgeHeight=oHeight,forgeShade=oShade,stackWeight=oStack,ripples=oRipples;
      int coatSlot=oSlot;
      diffuseColor.rgb=${grid ? "mix(diffuseColor.rgb,groundColor,smoothstep(0.,.26,vLand.w))" : "groundColor"};
      vec4 painted=vPaint;
      if(forgePainted){
        ivec2 atlas=textureSize(forgeLayers,0);
        bool paged=atlas.x!=256;
        bool large=atlas.y%130==20;
        float worldWidth=paged?(large?640.:320.):64.;
        vec2 landUV=(p.xz+vec2(turf.r-.5,bed.g-.5)*.29)/worldWidth+.5;
        vec2 cell=clamp(landUV*(worldWidth*4.),vec2(.5),vec2(worldWidth*4.-.5));
        vec2 pigmentCell=cell+vec2(0.,256.);
        bool hasPaint=atlas.y>atlas.x;
        if(paged){
          ivec2 tile=ivec2(cell)/128;
          vec4 slots=floor(texelFetch(forgeLayers,large?tile:ivec2(tile.x+10*tile.y,0),0)*255.+.5);
          vec2 local=cell-vec2(tile)*128.+vec2(1.,large?21.:2.);
          cell=slots.rg*130.+local;
          pigmentCell=slots.ba*130.+local;
          hasPaint=slots.b+slots.a>0.;
        }
        vec4 mask=texture2D(forgeLayers,cell/vec2(atlas));
        // Beyond the editable patch, fade the last texel instead
        // of stretching an edge stroke or tree litter across distant tiles.
        float extent=1.-smoothstep(worldWidth*.5,worldWidth*.5+.25,max(abs(p.x),abs(p.z)));
        // Filter leaf litter but never interpolate a dry cell's height
        // into water. Only wet areas need the exact elevation lookup.
        float laid=1.;
        ${footprint?"bool shorePossible=!paged||forgeTurns!=0.||p.y<=forgeDryAbove;":""}
        if(mask.a>0.${footprint?" && shorePossible":""}){
          float soft=mask.a;
          mask.a=texelFetch(forgeLayers,ivec2(cell),0).a;
          // Beside the last of a lake's or river's cells, the level comes from them, and how many of them are near tells how
          // far the shore still goes: it ends in a line, not in the cells' own corners. Beyond them there is no level, or
          // the sea's, deep under the ground.
          if(abs(soft-mask.a)>.004){
            ivec2 at=ivec2(floor(cell-.5));
            vec4 around=vec4(texelFetch(forgeLayers,at,0).a,texelFetch(forgeLayers,at+ivec2(1,0),0).a,
              texelFetch(forgeLayers,at+ivec2(0,1),0).a,texelFetch(forgeLayers,at+ivec2(1,1),0).a);
            float top=max(max(around.x,around.y),max(around.z,around.w)),low=min(min(around.x,around.y),min(around.z,around.w));
            float lies=low*31.875-8.-p.y;
            lies-=forgeTurns*31.75*floor(lies/31.75+.5);
            float ends=1.-smoothstep(-.9,-.65,lies);
            if(ends>0.&&top>.006){
              laid=1.-ends*(1.-smoothstep(.12,.8,(soft-low)/(top-low)+.5*fleck));
              mask.a=top;
            }
          }
          if(mask.a<.006)laid=0.;
        }
        float needles=smoothstep(.0,1.,mask.b*(1.55+fleck*.72))*smoothstep(.18,.65,vUp)*extent;
        vec3 litter=mix(earth,vec3(.49,.245,.062),.34+.24*turf.g)*(.45+.7*turf.g);
        stackWeight*=1.-needles*.85;
        diffuseColor.rgb=mix(diffuseColor.rgb,litter,needles*.85);

        if(mask.a>0.${footprint?" && shorePossible":""}){
          float depth=mask.a*31.875-8.-p.y;
          depth-=forgeTurns*31.75*floor(depth/31.75+.5);
          // Both shore blends and the coat override vanish here. Keep the
          // wrapped depth test and the paint and litter paths outside.
          if(depth+fleck>-.64){
            vec2 grit=mix(vec2(.68+.56*turf.r+.15*bed.g),vec2(.44+.8*bed.g+.25*seam.r),forgeStyle);
            vec3 silt=mix(forgeBottom*grit.y,forgeDeep,.21+.28*smoothstep(.6,3.,depth));
            vec3 bank=mix(forgeShore*grit.x,strata,.48*slope);
            // The shore reaches further up the bank here than there, a few metres apart, and hardly at all where it is steep.
            float lap=sin(p.x*.47+1.7*sin(p.z*.29))*sin(p.z*.41+1.3*sin(p.x*.23));
            float reach=(.23+.36*lap)*smoothstep(.5,.93,vUp);
            laid*=max(smoothstep(-reach-.1,-reach+.08,depth+.6*fleck),smoothstep(-.05,.08,depth));
            stackWeight*=1.-smoothstep(-.64,-.4,depth+fleck)*laid;
            if(depth+fleck>-.4&&laid>.5){
              stackWeight=smoothstep(-.4,-.12,depth+fleck)*smoothstep(.0,.25,abs(depth+fleck-.15))*smoothstep(.5,.9,laid);
              terrainCoverage=1.;
              coatSlot=depth+fleck>.15?6:5;
            }
            float glint=smoothstep(.78,.97,1.-abs(turf.g+seam.r-1.)*2.);
            float fringe=depth+fleck+.12*(seam.r-.5);
            // Dry and pale at the top, dark where the water has just been.
            bank*=mix(1.08,.56,smoothstep(-.26,-.01,fringe));
            bank=mix(bank,strata*.82,.28*smoothstep(.62,.83,turf.g+.17*bed.r));
            vec3 shore=mix(bank,silt*(${bedLit?".92":".85+.32*glint"}),smoothstep(-.18,.48,fringe));
            diffuseColor.rgb=mix(diffuseColor.rgb,shore,smoothstep(-.64,-.17,depth+fleck)*laid);
          }
        }
        if(hasPaint){
          // Hardware-filter the four weights together. The second page
          // exists only for overhead paint and never bleeds into water.
          painted+=texture2D(forgeLayers,pigmentCell/vec2(atlas))*(1.-vLayers.y)*extent;
        }
      }
      float paintTotal=dot(painted,vec4(1.))+vLayers.x;
      if(paintTotal>0.){
        ${paintOnly?paintWave:""}
        terrainCoverage=max(terrainCoverage,min(1.,paintTotal));
        vec3 spot=forgeAccent*(forgeKinds.w>.5?ripples:1.)*(.67+.37*bed.r+.29*seam.g);
        vec3 hand=painted.r*cover+painted.g*earth+painted.b*strata+painted.a*sand+vLayers.x*spot;
        diffuseColor.rgb=diffuseColor.rgb*max(0.,1.-paintTotal)+hand/max(1.,paintTotal);
        // Sample one finish. Fade its noise, reflections and bump as well
        // as its layer stack before a different material takes over.
        float winner=max(max(painted.r,painted.g),max(painted.b,painted.a));
        winner=max(winner,vLayers.x)/max(1.,paintTotal);
        stackWeight*=1.-smoothstep(.12,.5,paintTotal);
        if(winner>.5){
          coatSlot=vLayers.x>.5?4:painted.a>.5?3:painted.b>.5?2:painted.g>.5?1:0;
          stackWeight=smoothstep(.5,.88,winner);
        }
      }
      diffuseColor.rgb*=mix(1.,forgeShade,terrainCoverage);
      vec2 coatUV=mix(p.xz,vec2(dot(p.xz,vec2(.67,.74)),p.y),smoothstep(.45,.7,1.-abs(vUp)));
      // The same fade applies to all procedural channels. Applying it
      // a second time inside the baked stack would thin the boundary.
      float coatWeight=terrainCoverage*stackWeight;
      stackWeight=1.;
      float coatShade=forgeShade;
      float stripe=0.;
      ${footprint?"vec2 roadDx=dFdx(p.xz),roadDy=dFdy(p.xz);":""}
      if(forgeRoadOn${footprint?" && forgeInside(p.xz,forgeRoadBox)":""}){
        // Filter lane markings and shoulder weights in hardware. Read
        // categorical finish indices from the same texel only on roads.
        ivec2 roadsSize=textureSize(forgeRoads,0);
        float streetWidth=roadsSize.y%130==20?640.:(roadsSize.x==512?64.:320.);
        vec2 roadUV;
        if(roadsSize.y%130==20){
          vec2 cell=clamp(p.xz*4.+1280.,vec2(.5),vec2(2559.5));
          ivec2 tile=ivec2(cell)/128;
          vec2 slot=floor(texelFetch(forgeRoads,tile,0).rg*255.+.5);
          roadUV=(slot*130.+cell-vec2(tile)*128.+vec2(1.,21.))/vec2(roadsSize);
        }else{
          roadUV=p.xz/streetWidth+.5;
        }
        vec4 route=${footprint?"textureLod(forgeRoads,roadUV,0.)":"texture2D(forgeRoads,roadUV)"};
        float coverage=route.g*smoothstep(.22,.58,vUp);
        ${footprint?"":"vec2 roadDx=dFdx(p.xz),roadDy=dFdy(p.xz);"}
        float fadeDetail=1.-smoothstep(.04,.32,length(abs(roadDx)+abs(roadDy)));
        if(coverage>0.){
          ivec2 last=textureSize(forgeRoads,0)-1;
          ivec2 pixel=clamp(ivec2(roadUV*vec2(last+1)),ivec2(0),last);
          ivec2 code=ivec2(texelFetch(forgeRoads,pixel,0).ra*255.+.5);
          int id=clamp(code.x-1,0,4);
          vec3 base=forgeStreet[id];
          float dominance=1.;
          if(code.y>0 && code.y!=255){
            int other=clamp((code.y>>5)-1,0,4);
            float blend=float(code.y & 31)/31.;
            base=mix(base,forgeStreet[other],blend);
            if(blend>.5)id=other;
            dominance=smoothstep(0.,.78,abs(2.*blend-1.));
          }
          // Break up loose shoulders with the ground's existing noise.
          // Both pure terrain and full pavement remain unchanged.
          float edgeNoise=(id==1||id==2?2.6:.52)*fleck*fadeDetail;
          coverage=code.x==0?0.:clamp(coverage+edgeNoise*coverage*(1.-coverage),0.,1.);
          coverage*=step(max(abs(p.x),abs(p.z)),streetWidth*.5);
          float relief=0.;
          if(fadeDetail>0.){
            float grain=textureGrad(coatNoise,p.xz*.91,roadDx*.91,roadDy*.91).g-.5;
            relief=id==2?grain*.9:id==1?fleck+grain*.25:grain*.14;
            if(id==3||id==4){
              vec2 cell=p.xz*(id==3?vec2(2.8,4.8):vec2(.83));
              if(id==3)cell.x+=mod(floor(cell.y),2.)*.5;
              vec2 edge=abs(fract(cell)-.5);
              float joint=smoothstep(id==3?.41:.47,.5,max(edge.x,edge.y));
              relief-=.45*joint;
            }
          }
          relief*=dominance;
          diffuseColor.rgb=mix(diffuseColor.rgb,base*(1.+relief*fadeDetail)*forgeShade,coverage);
          if(coverage>.5){
            coatSlot=id+${slots.indexOf("asphalt")};
            coatWeight=dominance*smoothstep(.5,.93,coverage);
            stackWeight=1.;
          }else{
            coatWeight*=1.-smoothstep(.06,.5,coverage);
          }
          forgeHeight=mix(forgeHeight,relief*.009*fadeDetail,coverage);
          stripe=route.b*coverage;
        }
      }
      ${layerGLSL.replace("vec4 finishLight=vec4(0.);","finishLight=vec4(0.);")}
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.9,.72)*forgeShade,stripe);
      forgeBump=forgeHeight;
      }
      vec3 forgeAlbedo=diffuseColor.rgb;
      #include <alphamap_fragment>`,
      ).replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      if(forgeKinds.x>=0.||coatOn){
        float forgeHeight=forgeBump;
        ${terrainNormalGLSL}
      }`).replace("#include <dithering_fragment>",`
      #include <dithering_fragment>
      // The bake reads the ground's own colour, before light and fog.
      if(forgeBakeOut)gl_FragColor=vec4(forgeAlbedo,1.);`);
    if(specialize()){
      shader.fragmentShader=shader.fragmentShader.replace("uniform bool forgeLandOn;",`const bool forgeLandOn=${land.on.value};`);
      // A painted region has a kind of its own by this name, so there the question stays.
      if(!regionOn.value)shader.fragmentShader=shader.fragmentShader.replaceAll("forgeKinds.x>=0.",String(kind.x>=0));
    }
  };
  const material=Object.assign(mat, {
    coating,terrainPressure,bake,
    /** The map and the pigments the ground is painted from, for the picture of it on the water. */
    pigments:<Pigments>{layers:map,painted:enabled,edges,slopes:limits,kind,climate,shore:shoreColor,grass,rock,soil,bedrock:geological,sediment,carpet,sand:beach},
    /** Ground materials by slope and height. Only structural changes may need a new program. */
    land:setLand,
    landFast(on:boolean){
      const before=layout(), folded=foldMaps();
      direct=on;
      if(layout()!==before||foldMaps()!==folded)mat.needsUpdate=true;
    },
    landMasks(on?:boolean){
      const before=vector();
      masksEnabled=on;
      if(vector()!==before)mat.needsUpdate=true;
    },
    roads(texture:T.DataTexture|null,box?:MapBox){
      if(texture)texture.magFilter=texture.minFilter=T.LinearFilter;
      setMap(roads,roadOn,texture);
      footprint?.forgeRoadBox.set(box);
    },
    layers(texture:T.DataTexture|null,high?:number){
      setMap(map,enabled,texture);
      // The highest wet texel plus .64 m of blending and .525 m of
      // fleck. Wrapped water can repeat higher, so remains fully live.
      footprint?.forgeDryAbove.set(high===undefined?undefined:high*.125-8+1.2);
    },
    /** Where the painted ground layer sets hold (`GroundRegions`), across a map `width` metres wide. */
    regions(texture:T.DataTexture|null,width=64,box?:MapBox){
      if(texture)texture.magFilter=texture.minFilter=T.LinearFilter;
      setMap(regions,regionOn,texture);regionWidth.value=width;
      footprint?.forgeRegionBox.set(box);
    },
    paint(p: Paint,heading=90,horizon?:T.Color,prepared=false) {
      if(!prepared)coating.apply(p,horizon);
      const f=p.finishes,w=p.waterFX,auto=banks(p.water??"Lagoon");
      streets.forEach((k,i)=>streetColors[i].setHex(f?.[k]?.color??pavements[k]));
      const shore=w?.shore??auto.shore,bottom=w?.bed??auto.bed;
      shoreColor.setHex(f?.shore?.color??mineralColors[shore]);
      // Sand nobody gave a colour of their own is pale. As ripples elsewhere it keeps its own.
      if(f?.shore?.color===undefined && shore==="ripples")shoreColor.lerp(paleSand,.62);
      bedColor.setHex(f?.bed?.color??mineralColors[bottom]);
      surfaceStyle.set(+stones.some(v=>v===shore),+stones.some(v=>v===bottom));
      const g=p.geology??highland,angle=heading*Math.PI/180;
      const world={kind,climate,bedrock:geological,sediment,carpet,grass,rock,soil,slopes:limits,misc:new T.Vector2()};
      groundSet(p,world);
      bedding.value=world.misc.x;edges.value=world.misc.y;
      climate.set(climate.x,climate.y,Math.sin(angle),-Math.cos(angle));
      accent.setHex(mineralColors[g.accent]);
      const [,deep,sand]=waters[p.water??"Lagoon"];
      beach.setHex(sand); lake.setHex(deep);
      if(f?.sand?.color!==undefined)beach.setHex(f.sand.color);
      if(f?.deep?.color!==undefined)lake.setHex(f.deep.color);
      if(f?.accent?.color!==undefined)accent.setHex(f.accent.color);
      // A set left undefined shades as the world, so a stray stroke changes nothing.
      sets.forEach((set,i)=>groundSet(regionPaint(p,i+1),set));
      setLand(p);
    },
  });
  return Object.defineProperty(material,"landFastEnabled",{get:()=>direct}) as typeof material & {readonly landFastEnabled:boolean};
}

// The uniforms of one ground layering: kinds, snow and moisture, colours,
// slope limits, rock layers and edge breakup. The world and each painted set.
type GroundSet={kind:T.Vector4;climate:{x:number;y:number;set(...n:number[]):unknown};bedrock:T.Color;sediment:T.Color;carpet:T.Color;
  grass:T.Color;rock:T.Color;soil:T.Color;slopes:T.Vector4;misc:T.Vector2};
function groundSet(p:Paint,o:GroundSet){
  const f=p.finishes,g=p.geology??highland;
  o.kind.set(p.geology?stones.indexOf(g.stone):-1,soils.indexOf(g.soil),covers.indexOf(g.cover),g.accent==="ripples"?1:0);
  o.climate.x=g.snow/1000;o.climate.y=g.damp/100;
  o.bedrock.setHex(mineralColors[g.stone]);
  o.carpet.setHex(mineralColors[g.cover]);
  o.sediment.setHex(mineralColors[g.soil]);
  const tint = (c: T.Color, rgb: number[]) => c.setRGB(rgb[0]! / 1000, rgb[1]! / 1000, rgb[2]! / 1000);
  tint(o.grass, p.grass);
  tint(o.rock, p.rock);
  if (p.soil) tint(o.soil, p.soil);
  else o.soil.setRGB(o.rock.r * 0.64, o.rock.g * 0.44, o.rock.b * 0.3);
  if(f?.grass?.color!==undefined){o.grass.setHex(f.grass.color);o.carpet.copy(o.grass);}
  if(f?.soil?.color!==undefined){o.soil.setHex(f.soil.color);o.sediment.copy(o.soil);}
  if(f?.rock?.color!==undefined){o.rock.setHex(f.rock.color);o.bedrock.copy(o.rock);}
  const a = cliffAngle(p);
  const width=Math.max(.25,p.blend??12), soilSlope=p.earthAngle??Math.max(0,a-8);
  const cos=(n:number)=>Math.cos(Math.max(0,Math.min(90,n))*Math.PI/180);
  o.slopes.set(cos(a+width),cos(a-width),cos(soilSlope+width),cos(soilSlope-width));
  o.misc.set((p.bedding ?? 65) / 100,(p.variation??50)/50);
}

export function groundMaterial() {
  return weathered(new T.MeshLambertMaterial());
}
