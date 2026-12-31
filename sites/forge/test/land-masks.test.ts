import { expect, it } from "vitest";
import * as T from "three";
import { original } from "../src/catalog.js";
import { LAYER_FLOATS, maxGroundLayers, packLand } from "../src/terrain-rules.js";
import { landGLSL } from "../src/terrain-shader.js";
import { weathered } from "../src/weathering.js";

it("keeps the base unconditional and tests height before slope without skipping wear",()=>{
  expect(landGLSL).toMatch(/float w=left;\s*if\(i\+1<layers\)/);
  const h=landGLSL.indexOf("if(b.x>-1e4||b.y<1e4)");
  const slope=landGLSL.indexOf("if(k.y>0.&&(a.x>-1e4||a.y<1e4))");
  expect(h).toBeGreaterThan(0);
  expect(slope).toBeGreaterThan(h);
  expect(landGLSL.indexOf("float deg=forgeDegrees")).toBeGreaterThan(slope);
  expect(landGLSL).toMatch(/k\*=k\*\(3\.-2\.\*k\);[^{}]+if\(b.w>0.\)w=max\(w,smoothstep/);
});

it("takes both height derivatives before skipping a zero normal correction on natural and worn terrain",()=>{
  for(const grid of [true,false]){
    const m=weathered(new T.MeshLambertMaterial(),grid);
    const shader={...T.ShaderLib.lambert,uniforms:{}};
    m.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
    const s=shader.fragmentShader;
    const guard=s.indexOf("if(dx!=0.||dy!=0.)");
    for(const input of ["dFdx(-vViewPosition)","dFdy(-vViewPosition)","dFdx(forgeHeight)","dFdy(forgeHeight)"]){
      expect(s.indexOf(input)).toBeGreaterThan(0);
      expect(s.indexOf(input)).toBeLessThan(guard);
    }
    expect(s.slice(guard)).toMatch(/cross\(sy,normal\)[^{}]+}\s*normal=normalize\(normal\);/);
  }
});

const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const smooth=(v:number)=>v*(v*(3-2*v));

it("matches the full weight rule across slope limits, fades, snow, exposed rock and edits",()=>{
  const d=packLand({...original,layers:[
    {material:"needles",slope:[40,55],height:[0,1],worn:23,coverage:1},
    {material:"straw",slope:[0,34],breakup:100,coverage:68,heightFade:50000},
    {material:"talus",slope:[23,90],slopeFade:45,off:true},
    {material:"slate",slope:[43,90],slopeFade:8,worn:62},
    {material:"snow",slope:[0,54],height:[23500,384000],heightFade:2600,breakup:64},
  ],regions:[{name:"Drift",layers:[{material:"humus"},{material:"leaves",coverage:84,breakup:57}]}]},()=>0);
  for(let area=0;area<4;area++)for(let i=0;i<d[area];i++){
    const start=4+(area*maxGroundLayers+i)*LAYER_FLOATS;
    const [lo,hi,f,c,min,max,g,worn]=d.slice(start,start+8);
    for(const deg of [0,10,43,54,90,180])for(const y of [-128,0,20.9,23.5,26.1,384])
      for(const ragged of [-2,0,2])for(const exposure of [0,.7,1]){
        const slope=clamp(Math.min(deg-lo,hi-deg)*f+.5);
        const h=clamp(Math.min(y+ragged*(8+2/g)-min,max-y-ragged*(8+2/g))*g+.5);
        const weight=(x:number,z:number)=>Math.max(smooth(x)*smooth(z)*clamp((c-.75)*5+c),
          worn>0?smooth(clamp((exposure-worn+.23)/.47)):0);
        const fastH=min>-1e4||max<1e4?h:1;
        const fastSlope=fastH>0&&(lo>-1e4||hi<1e4)?slope:1;
        const fast=i+1<d[area]?weight(fastSlope,fastH):1;
        expect(fast).toBe(weight(slope,h));
      }
  }
});
