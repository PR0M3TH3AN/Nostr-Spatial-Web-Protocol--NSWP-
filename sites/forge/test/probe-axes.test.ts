import {afterEach,expect,it} from "vitest";
import {probeProgram,probePars,selectProbeAxes,slabs} from "../src/probe-field.js";
import {shaderFunction} from "./run-glsl.js";

afterEach(()=>selectProbeAxes(false));

it("only changes the two directional sums when selected at startup",()=>{
  const original=probeProgram(false);
  expect(probePars).toBe(original);
  selectProbeAxes(true);
  const guards=/\(axes\.([xyz])>0\.\?(fgProbe(?:At|Smooth)\(\w+,side\.\1\)\*axes\.\1):vec4\(0\.\)\)/g;
  expect(probePars.match(guards)).toHaveLength(6);
  expect(probePars.replace(guards,"$2")).toBe(original);
});

it("reads exactly the nonzero lobes in both grids for open cells and all eight corners",()=>{
  for(const smooth of [true,false]){
    const reads:number[]=[];
    const sample=(p:number[],side:number)=>{
      reads.push(side);
      return [p[0]!/16,(side*17%255)/255,p[2]!/16,.732];
    };
    function evaluate(exact:boolean){
      const text=probeProgram(exact);
      const expr=(smooth?/sum=(.*);\n    share=1\.;/:/sum\+=weight\*\((.*)\);/).exec(text)![1];
      return shaderFunction(`vec4 trial(vec3 axes,vec3 side,vec3 g,vec3 site){return ${expr};}`,
        "trial",{fgProbeSmooth:sample,fgProbeAt:sample});
    }
    const before=evaluate(false),after=evaluate(true);
    for(const n of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],
      [.8,0,-.6],[-.8,.6,0],[.6,.8,1e-8],[.3,-.4,Math.sqrt(.75)]]){
      const axes=n.map(x=>x*x);
      for(const page of [0,1]){
        const side=n.map((x,i)=>page*slabs+2*i+Number(x<0));
        for(let i=0;i<(smooth?1:8);i++){
          const p=[i&1,(i>>1)&1,i>>2];
          const reference=before(axes,side,p,p);
          reads.length=0;
          expect(after(axes,side,p,p)).toEqual(reference);
          expect(reads).toEqual(side.filter((_,k)=>axes[k]!==0));
        }
      }
    }
  }
});
