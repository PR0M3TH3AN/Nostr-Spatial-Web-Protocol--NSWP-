import {expect,it} from "vitest";
import {encodePatch,readPatch,PATCH_CHARS} from "../src/voxel/skin-code.js";
import {pack} from "../src/voxel/skin.js";
import {newRecipe,normalize,recipeText,LIMITS,type Stroke} from "../src/voxel/recipe.js";

it("bounds even irregular contacts and validates clipped and non-alphabet text",()=>{
  let seed=711;
  const rand=(n:number)=>(seed=seed*16807%2147483647)%n;
  for(const face of [-3,-2,-1,1,2,3]){
    const data=[face];
    for(let i=0;i<81;i++){
      const active=(i%9-4)**2+(Math.floor(i/9)-4)**2<=16;
      data.push(active?pack(rand(12701)-6350,rand(841)-420,rand(8),rand(8)):0);
    }
    const code=encodePatch(data);
    expect(code.length).toBeLessThanOrEqual(PATCH_CHARS);
    const saved=readPatch([code],0);
    expect(saved[0]).toBe(face);
    for(let i=1;i<=81;i++)if(data[i]){
      expect(Math.abs((saved[i]>>>16)-(data[i]>>>16))).toBeLessThanOrEqual(112);
      expect(Math.abs((saved[i]&1023)-(data[i]&1023))).toBeLessThanOrEqual(14);
      for(const shift of [10,13])expect((saved[i]>>>shift)&7).toBeLessThanOrEqual((data[i]>>>shift)&7);
    }
    for(const bad of [code.slice(0,-1),code+"A",code.slice(0,22)+"?"+code.slice(23)])expect(()=>readPatch([bad],0)).toThrow();
  }
});

it("fits a full cave stroke within 150 bytes per contact including its path",()=>{
  const cave:Stroke={id:1,op:"dig",radiusMm:2000,pointsMm:[[-30000,8000,0],[30000,8000,0]]};
  const world=normalize({...newRecipe(7),terrain:{heightMm:0,baseMm:14000},edits:[cave]});
  const code=encodePatch([2,...Array.from({length:81},(_,i)=> (i%9-4)**2+(Math.floor(i/9)-4)**2<=16?pack(i*15,45,7,7):0)]);
  const s:Stroke={id:2,op:"smooth",strength:3,radiusMm:500,
    pointsMm:Array.from({length:LIMITS.points},(_,i)=>[-29000+i*110,6000,0]),skin:{patches:Array(LIMITS.points).fill(code)}};
  const text=recipeText({...world,edits:[cave,s]});
  expect(text.length-recipeText(world).length).toBeLessThanOrEqual(150*LIMITS.points);
  expect(normalize(JSON.parse(text)).edits[1]).toEqual(s);
});
