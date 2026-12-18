import {it,expect} from "vitest";
import {normalize, newRecipe, stateRoot, strokeReach, touchesDistrict, type Stroke} from "../src/voxel/recipe.js";
import {BrushCache, chunkField, hillsHeight, valueNoise, fieldReader, profileColumn} from "../src/voxel/field.js";
import {meshChunk} from "../src/voxel/mc.js";
import {releaseOf} from "../src/release.js";
import {assemble, split} from "../src/release-codec.js";
import {checked, thumbnail} from "../src/library.js";
import {footprint} from "../src/spatial-pages.js";

const legacy=newRecipe(7,640);
const district=(x=0,z=0,edits:Stroke[]=[])=>checked({...legacy,district:[x,z],edits});
const max=2147483647,min=-2147483648;

it("keeps the original recipe bytes while distinguishing a signed district address",async()=>{
  expect(await stateRoot(legacy)).toBe("c60167d4525dd128c96b73af127e2df21b673348b49fe4fc40e8b620489fc5b1");
  expect(await stateRoot(district())).not.toBe(await stateRoot(legacy));
  expect(await stateRoot(district(min,max))).not.toBe(await stateRoot(district(max,min)));
  expect(hillsHeight(legacy,123,-4700)).toBe(hillsHeight(district(),123,-4700));
  expect(district(-0,0).district).toEqual([0,0]);
  for(const pair of [[min-1,0],[1,max+1],[1],[1,0,0],[false,8],[1,.5],null,"0,0"]){
    expect(()=>normalize({...legacy,district:pair})).toThrow();
  }
  for(const side of [64,320] as const)expect(()=>normalize({...newRecipe(7,side),district:[0,0]})).toThrow();
  const extent=(2**32)*16000;
  expect(valueNoise(7,0,0,16000,0)).not.toBe(valueNoise(7,extent,0,16000,0));
  expect(valueNoise(7,0,0,16000,0)).not.toBe(valueNoise(7,0,-extent,16000,0));
});

const profile:Stroke["profile"]={curve:"round",core:10,height:900,noise:60,scale:1700};
const fill:Stroke={id:1,op:"add",radiusMm:4100,pointsMm:[[318500,4200,2000],[323200,4600,2900]],profile:{...profile,form:"crag"}};
const gouge:Stroke={...fill,id:2,op:"erode",pattern:"gullies",strength:2,profile};
const strata:Stroke={...gouge,id:3,pattern:"strata",profile:undefined};
const gestures=[fill,gouge,strata];
const translated=gestures.map(s=>({...s,pointsMm:s.pointsMm.map(([x,y,z])=>[x-640000,y,z] as [number,number,number])}));

it("uses identical hills, profiled strokes, erosion and normal halos on translated X/Z seams",()=>{
  for(const x of [min,-1,0,max-1]){
    const a=district(x,min,gestures), b=district(x+1,min,translated), c=district(x,min+1);
    const first=fieldReader(a),next=fieldReader(b);
    for(let z=-4000;z<=8000;z+=250){
      expect(hillsHeight(a,z,320000)).toBe(hillsHeight(c,z,-320000));
      for(const dx of [-250,0,250]){
        expect(first.top(320000+dx,z)).toBe(next.top(-320000+dx,z));
        expect(profileColumn(a,a.edits[0],320000+dx,z)).toEqual(profileColumn(b,b.edits[0],-320000+dx,z));
      }
    }
    const left=chunkField(a,{cx:39,cy:0,cz:0}),right=chunkField(b,{cx:-40,cy:0,cz:0});
    const edge=(field:typeof left,x:number)=>{
      const mesh=meshChunk(field,250);
      const result:string[]=[];
      for(let i=0;i<mesh.positions.length;i+=3)if(mesh.positions[i]===x)
        result.push([mesh.positions[i+1],mesh.positions[i+2],...mesh.normals.slice(i,i+3)].join());
      expect(result.length).toBeGreaterThan(10);
      return result.sort();
    };
    expect(edge(left,320)).toEqual(edge(right,-320));
  }
});

it("constrains neighbouring gestures to a swept footprint with an unchanged local transport lattice",()=>{
  expect(()=>normalize({...legacy,edits:[fill]})).toThrow();
  const patch:Stroke={...gouge,pattern:"hydraulic",flow:Array(17**2).fill(0)};
  expect(()=>district(0,0,[patch])).toThrow();
  expect(()=>district(0,0,[{...patch,pointsMm:[[319000,2000,0]]}])).not.toThrow();
  expect(()=>district(0,0,[{...fill,pointsMm:[[-360000,4000,310000],[-310000,4000,360000]]}])).toThrow();
  expect(()=>district(0,0,[{...fill,pointsMm:[[960001,4000,0],[0,4000,0]]}])).toThrow();
  expect(()=>district(0,0,[{...fill,pointsMm:[[0,24001,0]]}])).toThrow();
  expect(touchesDistrict([[-321000,0,0],[-321000,0,420000]],1000)).toBe(true);
  expect(touchesDistrict([[-370000,0,-321000],[370000,0,-321000]],999)).toBe(false);
  expect(touchesDistrict([[-370000,0,320000],[370000,0,320000]],0)).toBe(true);
  expect(strokeReach(fill)).toBe(4100);
  const volume:Stroke={id:1,op:"add",radiusMm:1500,pointsMm:[[322500,4000,0]]};
  expect(strokeReach(volume)).toBe(2500);
  expect(district(0,0,[volume]).edits).toEqual([volume]);
  expect(()=>district(0,0,[{...volume,pointsMm:[[322501,4000,0]]}])).toThrow();
  const huge:Stroke={...volume,radiusMm:1000000,pointsMm:[[960000,2000,0]]};
  expect(footprint([["edits",1,huge]])).toEqual([-41000,-1001000,1400000,1001000]);
});

it("invalidates both worker checkpoints and height caches on a district switch",()=>{
  const cache=new BrushCache(), c={cx:39,cy:0,cz:0};
  const a=district(0,0,gestures),b=district(1,-1,gestures);
  const before=cache.prepare(a)(c);
  cache.prepare(a)(c);
  expect(cache.checkpointHits).toBe(1);
  const after=cache.prepare(b)(c);
  expect(cache.checkpointHits).toBe(1);
  expect(after.values.some((v,i)=>v!==before.values[i])).toBe(true);
  const exact=chunkField(b,c);
  expect(after.values.every((v,i)=>v===exact.values[i])).toBe(true);
});

it("round-trips a district and its neighbouring gesture points through regional release files",async()=>{
  const recipe=district(max,min,gestures);
  const info={name:"Far ridge",count:recipe.edits.length,seed:recipe.seed,date:0,
    world:"b".repeat(24),parent:null,thumb:thumbnail([],recipe),root:await stateRoot(recipe)};
  const doc={recipe,info};
  const parts=await split(doc,true);
  const release=releaseOf(doc,parts.map(({body,...p})=>({...p,url:"https://files.example.org/"+p.hash})));
  expect(parts.map(p=>p.slot)).toEqual(["scene","tile"]);
  expect((await assemble(release,parts.map(p=>p.body))).recipe).toEqual(recipe);
});
