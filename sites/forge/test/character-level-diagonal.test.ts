import {expect,it,vi,afterEach} from "vitest";
import {Group,Vector3} from "three";
import {normalize} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
import {Motion} from "../src/timeline.js";
import {site} from "../src/fx-data.js";
import {chrLand} from "../src/character-level-route.js";
import {ChrLevelRender} from "../src/character-level-render.js";
import {ChrLevel} from "../src/character-level.js";
import {figure} from "../src/figure-index.js";
import {made} from "./workshop-page.js";
import type {Forge} from "../src/forge.js";
vi.hoisted(()=>vi.stubGlobal("__forgeCast",true));
afterEach(()=>vi.unstubAllGlobals());

it.each(["Gate","Lift"] as const)("D: a diagonal %s must not hide a dog 14 m away from its entire path",async kind=>{
  const obstacle={...site(kind),x:-12000,y:kind==="Gate"?1100:100,z:-12000};
  Object.assign(obstacle.track!,{dx:24000,dy:0,dz:24000});
  const dog={id:1,who:"dog" as const,mode:"stay" as const,x:-10000,y:0,z:10000,size:100,ring:3000,turn:0};
  const t=made(normalize({seed:7,terrain:{baseMm:0,heightMm:0},studio:{...studio(),cast:[dog],effects:[obstacle]}}));
  const saved=t.state().effects![0];
  const motion=new Motion(saved,new Vector3(-12,saved.y/1000,-12));
  let closest=Infinity;
  for(let n=0;n<=1000;n++){
    motion.update(0,true,n/1000);
    const p=motion.target;
    closest=Math.min(closest,Math.hypot(p.x+10,p.z-10));
    expect(motion.clear(-10,0,10,.9)).toBe(true);
  }
  expect(closest).toBeCloseTo(Math.sqrt(200),6);
  // The actual travel corridor is x=z. The off-axis point is clear for
  // the entire segment, even allowing a full diagonal of the solid.
  const clear={clear:()=>true};
  const f={recipe:t.page.recipe,gameSession:1,footing:()=>0,group:new Group(),view:{active:false},
    fx:motion,volumes:clear,displays:clear,blockout:{bodyClear:()=>true,planting:clear,
      water:{waterLevel:()=>-Infinity},terrain:()=>0}} as unknown as Forge;
  t.page.cast=new ChrLevel({controls:{add(){}}} as any,f);
  const land=chrLand(f,dog);
  expect(land.clear(-8,-8,0)).toBeNull(); // on the actual sweep
  expect(land.clear(-14,10,0)).toBe(0);   // outside box control
  vi.stubGlobal("Worker",class {
    onmessage?: (e:unknown)=>void;
    postMessage(who:string){this.onmessage?.({data:{result:figure(who)}});}
    terminate(){}
  });
  const view=new ChrLevelRender(f,()=>{},s=>{throw Error(s);});
  const tick=()=>view.update(1/72,new Vector3(-9,1.6,10),new Set(),undefined,false);
  tick();
  await vi.waitFor(()=>expect(view.ready("dog")).toBe(true),{timeout:5000});
  tick();
  const result=await t.run("cast",{id:"resize",steps:[{do:"change",character:1,size:105}]});
  const actual={floor:land.clear(-10,10,0),hidden:view.blocked(1),canResize:result.ok};
  view.clear();
  expect(actual).toEqual({floor:0,hidden:false,canResize:true});
},10000);

it.each([1,-1])("matches height and horizontal position at the same instant on a slanted lift (%i)",direction=>{
  const lift={...site("Lift"),x:-12000*direction,y:100,z:6000,yaw:35};
  Object.assign(lift.track!,{dx:24000*direction,dy:8000,dz:0});
  const dog={id:1,who:"dog" as const,mode:"stay" as const,x:10000*direction,y:0,z:6000,size:100,ring:3000,turn:0};
  const recipe=normalize({seed:7,terrain:{baseMm:0,heightMm:0},studio:{...studio(),cast:[dog],effects:[lift]}});
  const clear={clear:()=>true};
  const f={recipe:()=>recipe,footing:()=>0,volumes:clear,displays:clear,
    blockout:{bodyClear:()=>true,planting:clear,water:{waterLevel:()=>-Infinity}}} as unknown as Forge;
  const land=chrLand(f,dog);
  expect(land.clear(-11*direction,6,0)).toBeNull();
  expect(land.clear(10*direction,6,0)).toBe(0);
});
