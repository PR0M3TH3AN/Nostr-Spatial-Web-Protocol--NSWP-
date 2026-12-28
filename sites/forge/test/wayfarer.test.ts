import {beforeAll,afterAll,it,expect,vi} from "vitest";
import {Group,InstancedMesh,Matrix4,Scene,Vector3} from "three";
import {DialogueRunner,memoryStore} from "nswp-sdk/dialogue";
import {Circuits} from "../src/circuits.js";
import {stationTalk,stationHost,trailChoice} from "../src/ranger-talk.js";
import {wayfarer} from "../wayfarer.mjs";
import {innViews} from "../../../trials/forge-inn-views.mjs";
import {roomFittings,faceCuts} from "../src/new-kinds.js";
import {formatNeeded,recipeText,type Recipe} from "../src/voxel/recipe.js";
import {fieldReader} from "../src/voxel/field.js";
import {previewLevel,start} from "../src/preview-levels.js";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {PlacedModels} from "../src/studio-instances.js";
import {Forge} from "../src/forge.js";
import {stairPlan} from "../src/voxel/storeys.js";

vi.hoisted(()=>{
  vi.stubGlobal("__roomFittings",true);
  vi.stubGlobal("__faceCuts",true);
});
let r:Recipe;
beforeAll(async()=>{
  roomFittings.open=faceCuts.open=true;
  const bytes=recipeText(await wayfarer());
  vi.stubGlobal("fetch",async(path:string)=>{
    expect(path).toBe("./wayfarer.json");
    return new Response(bytes);
  });
  r=await previewLevel("lantern");
  expect(recipeText(r)).toBe(bytes);
});
afterAll(()=>{roomFittings.open=faceCuts.open=false;vi.unstubAllGlobals();});

it("keeps the room reader requirement when a terrain patch is added",()=>{
  expect(r.format).toBeGreaterThanOrEqual(34);
  expect(formatNeeded(r.studio,[{id:1,op:"smooth",strength:3,radiusMm:2500,
    pointsMm:[[0,12800,0]],skin:{patches:[]}}])).toBe(r.format);
});

it("rebuilds the same local inn, with each repeated model on its own support",async()=>{
  expect(recipeText(await wayfarer())===recipeText(r)).toBe(true);
  const s=r.studio!,group=new Group(),b=new Blockout(new Scene(),group,groundMaterial());
  const sample=fieldReader(r);
  b.soil=b.terrain=sample.top;
  b.apply(s);
  const f=Object.assign(Object.create(Forge.prototype),{blockout:b,reader:()=>sample,fx:{platform:(_x:number,_z:number,_limit:number,y:number)=>y},tops:new WeakMap()});
  const models=new PlacedModels(group);
  models.apply(s.models,(x,z,y)=>f.groundBelow(r,x,z,y));
  expect(s.models!.map(a=>a.poses.length)).toEqual([1,3,1,11,1,1,12,1]);
  const matrix=new Matrix4();
  for(const a of s.models!){
    const batch=group.getObjectByName("forge-object-"+a.hash) as InstancedMesh;
    expect(batch.count).toBe(a.poses.length);
    for(const [i,p] of a.poses.entries()){
      batch.getMatrixAt(i,matrix);
      expect(matrix.elements[13],[p.x,p.z].join(",")).toBeCloseTo((p.y+(p.liftMm??0))/1000);
    }
  }
});

it("keeps the keeper, the beacon and the reward connected after loading",()=>{
  const s=r.studio!,actor=s.ranger!.actor!;
  expect(s.signs!.find(p=>p.id===actor.station)?.channel).toBe(s.dive);
  const c=new Circuits();
  c.configure(s.signs!);
  c.startRules(s.rules);
  const host=stationHost(actor,()=>true,()=>false,trailChoice(()=>true,()=>false,()=>{}),
    ch=>c.active(ch),cue=>c.rules!.reply(cue));
  const talk=new DialogueRunner(stationTalk(actor,s.ranger!.greeting),{
    ...host,world:"lantern",visitor:"traveller",store:memoryStore(),say(){}
  });
  talk.open();
  talk.choose(0);talk.choose(0);
  expect(c.active(1)).toBe(true);
  c.press(s.signs!.find(p=>p.text==="Light the beacon")!);
  expect(c.active(2)).toBe(true);
  talk.open();talk.choose(0);talk.choose(1);talk.choose(0);
  expect(c.active(s.effects!.find(e=>e.kind==="Lamp")!.channel!)).toBe(true);
});

it("walks from the gate through the door to both stairs and back",()=>{
  const s=r.studio!,sample=fieldReader(r),b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.soil=b.terrain=sample.top;
  b.apply(s);
  b.refreshPlants(true);
  const free={clear:()=>true},eye=new Vector3();
  const f=Object.assign(Object.create(Forge.prototype),{blockout:b,recipe:()=>r,reader:()=>sample,view:{},volumes:free,displays:free,
    tops:new WeakMap(),fx:{...free,platform:(_x:number,_z:number,_limit:number,y:number)=>y},group:new Group(),placeSigns(){},built:true});
  const reset=(groundOffset:number)=>Object.assign(f,{lastHead:null,lastFoot:null,walkingTarget:null,groundOffset});
  const step=(x:number,z:number)=>{
    b.viewer(eye.set(x,f.groundOffset+1.6,z),false,false,1/72);
    if(!f.canStand(x,z))throw Error("Blocked at "+[x,f.groundOffset,z]);
    f.follow(eye.set(x,1.6,z),1/72);
  };
  for(const {x,y,z} of innViews){
    reset(y);step(x,z);
    expect(f.groundOffset).toBeCloseTo(y,1);
  }
  let {x,z}=start.lantern;
  reset(0);
  const to=(a:number,c:number)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(a-x,c-z)/.035));
    for(let i=1;i<=n;i++)step(x+(a-x)*i/n,z+(c-z)*i/n);
    x=a;z=c;
    for(let i=0;i<36;i++)step(x,z);
  };
  to(0,0);to(4.78,0);
  for(const dir of ["above","below"] as const){
    const {start,run,lane,box,base,rise}=stairPlan(s.blocks[1],dir);
    const foot=box(start-520,lane+500,0,0,0,0),head=box(start+run+520,lane+500,0,0,0,0);
    const [from,end]=dir==="above"?[foot,head]:[head,foot];
    if(dir==="below"){to(4.78,-1.42);to(from.x/1000,-1.42);}
    to(from.x/1000,from.z/1000);
    to(end.x/1000,end.z/1000);
    expect(f.groundOffset).toBeCloseTo((dir==="above"?base+rise:base)/1000);
    to(from.x/1000,from.z/1000);
    expect(f.groundOffset).toBeCloseTo(.12);
    if(dir==="above")to(4.78,0);
  }
});
