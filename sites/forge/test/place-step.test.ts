import {readFileSync} from "node:fs";
import {expect,it,vi,afterEach} from "vitest";
import {readPlace} from "../src/place-file.js";
import {placeLow,placeSpan} from "../src/place-bake.js";
import {walkAndLook} from "../../../trials/forge-place-page.mjs";

const read = (name:string) => readPlace(readFileSync(new URL("../places/"+name+"-built.light",import.meta.url)));
const open = (v:number) => (2**(placeSpan*v/255)-1)*placeLow;
afterEach(()=>vi.unstubAllGlobals());

it.each([["lantern",0,4.44],["cabin",-2,-.06]] as const)("the outer face of the recessed front door in %s takes only the light outside",async(id,x,z)=>{
  const outside=(await read(id)).rooms.find(r=>r.around)!;
  let start=0;
  const panel=outside.sheets.find(s=>{
    if(s.dir===4 && s.offsets.some(o=>Math.abs(o-z)<.001)){
      const [a,b]=s.turned?[1.2,x]:[x,1.2];
      if(a/outside.pitch-s.u0>.4 && a/outside.pitch-s.u0<s.w-.4 && b/outside.pitch-s.v0>.4 && b/outside.pitch-s.v0<s.h-.4)return true;
    }
    start+=s.w*s.h;
    return false;
  });
  expect(panel,"the leaf needs its own outdoor samples").toBeDefined();
  const g=(dx:number,y:number)=>{
    const s=panel!, [a,b]=s.turned?[y,x+dx]:[x+dx,y];
    return open(outside.light[4*(start+Math.floor(a/outside.pitch-s.u0)+s.w*Math.floor(b/outside.pitch-s.v0))+1]!);
  };
  // The inn's lamp is to the left, above the visitor. The cabin has no lamp in front.
  if(id==="lantern"){
    expect(g(-.35,1.6)).toBeGreaterThan(.8);
    expect(g(-.35,1.6)).toBeGreaterThan(2*g(.35,1.6));
  }else for(const dx of [-.4,0,.4])expect(g(dx,1.6)).toBeLessThan(.01);
});

// A steady light at a sharp change of slope between three real wall samples. Even extrapolating from
// the next pixel fails if those two pixels straddle a sample centre. Moving the lamp must still fail.
it("reads the same spot in the guard quarters across a texel boundary and catches a real fade",async()=>{
  const room=(await read("guard")).rooms[1]!;
  const pitch=room.pitch;
  let row=0,edge=[0,0,0],bend=0;
  for(const s of room.sheets){
    for(let k=1;k<s.w*s.h-1;k++){
      if(k%s.w<1 || k%s.w===s.w-1)continue;
      const g=(i:number)=>room.light[4*(row+k+i)+1]!;
      const b=Math.abs(g(1)-2*g(0)+g(-1));
      if(b>bend && Math.min(g(-1),g(0),g(1))>15){bend=b;edge=[g(-1),g(0),g(1)];if(Math.abs(edge[2]!-edge[1]!)>Math.abs(edge[0]!-edge[1]!))edge.reverse();}
    }
    row+=s.w*s.h;
  }
  const at=(x:number)=>open(edge[1]!+Math.abs(x)/pitch*(edge[x<0?0:2]!-edge[1]!));
  const x=0, raw=at(-.0011), slope=raw+(at(.004-.0011)-raw)*.0011/.004;
  expect(Math.abs(slope-at(x))/(at(x)+.02)).toBeGreaterThan(.05);
  const run=(fade:boolean)=>{
    let frame=0;
    vi.stubGlobal("__placeWorld",{
      stand(f:number){frame=f;return {w:1,h:1,project:()=>[0,0]};},
      read(mode:number,targets?:Float32Array){
        const p=frame%2?-.0011:x;
        if(mode===1)return [p,1,1,4];
        if(mode===3)return [0,0,1,1];
        return [at(p),at(targets?.[0]??p)*(fade&&frame===2?.65:1),0,1];
      }
    });
    return walkAndLook({path:[0,1,2,3].map(i=>[i,0,0,1]),tries:1});
  };
  expect(await run(false)).toMatchObject({places:1,looks:4,unsteady:0});
  expect(await run(true)).toMatchObject({places:1,looks:4,unsteady:1});
});

it("reports the nearest pixel and its slope beside the point reading without discarding a crossing",async()=>{
  let frame=0;
  // A seam at the centre pixel, 4 mm between samples in the captured frame.
  vi.stubGlobal("__placeWorld",{
    stand(f:number){frame=f;return {w:3,h:3,project:()=>[1,1]};},
    read(mode:number,targets?:Float32Array){
      return Array.from({length:9},(_,i)=>{
        const x=(i%3-1)*.004-(frame%2)*.001, y=Math.floor(i/3)*.004;
        if(mode===1)return [x,y,0,i===4||frame?4:-1];
        if(mode===3)return [0,0,1,1];
        const direct=(p:number)=>1+100*Math.min(0,p);
        return [direct(x),direct(targets![4*i]!),0,1];
      }).flat();
    }
  });
  const result=await walkAndLook({path:[0,1,2,3,4].map(i=>[i,0,0,1]),tries:9});
  expect(result.looks).toBe(5);
  expect(result.nearby).toHaveLength(1);
  expect(result.nearby[0].slope).toBeGreaterThan(5);
  expect(result.nearby[0].pixel).toBeGreaterThan(result.nearby[0].slope);
  expect(result.spread[2]).toBe(0);
});
