import "../place-switches.js";
import {expect,it} from "vitest";
import {levelRecipe} from "../place-levels.js";
import {chunkField,fieldReader} from "../src/voxel/field.js";
import {meshChunk} from "../src/voxel/mc.js";

it("puts a stepped portal and rain gutter outside the sliding gate",async()=>{
  const r=await levelRecipe("guard"),s=r.studio!,field=fieldReader(r);
  const counts=[];
  for(const cz of [0,1])for(const cx of [-1,0,1]){
    counts.push(meshChunk(chunkField(r,{cx,cy:0,cz}),250).indices.length/3);
  }
  console.log("counts",counts);
  for(let y=2700;y<=4400;y+=100){
    const fronts=[];
    for(let x=-3250;x<=8250;x+=500){
      let z=8000;
      while(z<=10000&&field(x,y,z)<0)z+=50;
      fronts.push(z/10);
    }
    console.log(y,fronts.join(" "));
  }
  const front=s.blocks.filter(b=>b.type==="wall"&&b.z>=8000&&b.z<9000&&b.x>=-3500&&b.x+b.w<=8500);
  expect(front.some(b=>b.x<0&&b.x+b.w>0&&b.y>=2300&&b.d>=400)).toBe(true);
});
