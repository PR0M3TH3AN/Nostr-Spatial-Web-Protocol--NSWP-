import {expect,it,vi} from "vitest";
import * as T from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {Landscape} from "../src/landscape.js";
import {waterGeometry} from "../src/water.js";
import {applyEdit,difference} from "../src/collaboration.js";
import {normalize,recipeText} from "../src/voxel/recipe.js";
import {studio,layout,type Mark} from "../src/voxel/studio.js";
import {changedChannels,channels} from "../src/voxel/basins.js";
import {fieldReader} from "../src/voxel/field.js";

const river:Mark={kind:"river",points:[[-4500,-5600,9700],[-500,-1400,4250],[500,300,4220],[1430,4500,4080]],radius:2580,natural:true};
it("never stretches the river bank or flow onto a long triangle in open sea",()=>{
  const l=new Landscape();
  l.compile({...studio(),sea:4100,marks:[river]},[],()=>true);
  for(const swell of [false,true]){
    const g=waterGeometry(l,swell);
    const {position:p,current,shore,impact}=g.attributes;
    let calm=0,bad=0;
    const indices=g.index!.array;
    for(let i=0;i<indices.length;i+=6){
      if(p.getX(indices[i+2])-p.getX(indices[i])<=.25)continue;
      calm++;
      for(let k=i;k<i+6;k++){
        const j=indices[k];
        if(shore.getX(j)||current.getX(j)||current.getY(j)||impact.getX(j))bad++;
      }
    }
    expect(calm).toBeGreaterThan(120);
    expect(bad).toBe(0);
    expect(shore.array.every(v=>v===0)).toBe(true);
    g.dispose();
  }
});

it("blends competing waterfalls into the bank without fins, separated faces or drowned outlets",()=>{
  const routes:Mark["points"][]=[
    [[-4300,-10500,13200],[-1500,-7700,10900],[350,-7600,10500],[100,-6200,7930],[560,-5750,7050],[-300,-4800,4400],[0,-1900,4070]],
    [[-380,-8230,11520],[560,-7030,9670],[3000,-6200,7380],[2800,-5420,5200],[3840,-4220,4020]],
    [[-1540,-8600,11800],[-100,-7600,10650],[-1530,-6400,6930],[-2040,-6050,6350],[-3230,-5250,4770],[-4040,-4540,4050]],
    [[1200,-6880,9850],[650,-6300,7980],[-1360,-5950,6600],[-800,-5750,4080],[-1600,-3100,3910]]
  ];
  const rivers:Mark[]=routes.map((points,i)=>({kind:"river",natural:true,radius:[1330,1170,1190,780][i],depth:460,points}));
  const r=normalize({seed:88,terrain:{heightMm:0},studio:{...studio(),sea:4100,marks:rivers}});
  const plan=new Landscape();
  plan.compile(r.studio!,[],()=>true);
  const g=waterGeometry(plan),p=g.attributes.position;
  const corners=new Map<string,number>();
  let seams=0,spike=0,blocked=0;
  for(let i=0;i<p.count;i++){
    const key=p.getX(i)+","+p.getZ(i);
    if(corners.has(key)&&corners.get(key)!==p.getY(i))seams++;
    corners.set(key,p.getY(i));
  }
  expect(seams).toBe(0);
  // These two corners straddle a diagonal channel meeting the ocean.
  // They must descend through the transition instead of jumping to sea level.
  expect(corners.get("-0.75,-5.75")).toBeGreaterThan(4.6);
  expect(corners.get("-0.75,-5.5")).toBeCloseTo(4.1);
  expect(corners.get("-0.75,-6")).toBeGreaterThan(corners.get("-0.75,-5.75")!);
  g.dispose();
  const read=fieldReader(r);
  for(let x=-7000;x<=7000;x+=250)for(let z=-12000;z<0;z+=250){
    const i=128+x/250+256*(128+z/250);
    if(plan.bank[i]<125 && (plan.flow[2*i]||plan.flow[2*i+1]) &&
       read.top(x+125,z+125)>=plan.levels[i])blocked++;
    const y=read.top(x,z);
    spike=Math.max(spike,y-(read.top(x-250,z)+read.top(x+250,z))/2,
      y-(read.top(x,z-250)+read.top(x,z+250))/2);
  }
  expect(blocked).toBe(0);
  expect(spike).toBeLessThan(500);
  expect(read.top(-4250,-10500)).toBeGreaterThan(12000);
  expect(plan.level(0,-1750)).toBe(4100);
  expect(read.top(0,-1750)).toBeLessThan(4100);
});

function editor(){
  const group=new T.Group(),b=new Blockout(new T.Scene(),group,groundMaterial());
  b.bed=()=>4000;
  b.soil=()=>4000;
  b.tool="land";b.layer="river";
  b.fallsRocks=100;
  b.begin(new T.Vector3(0,8,-2));
  b.move(new T.Vector3(0,4,0));
  b.apply(b.finishDrag());
  b.refreshPlants(true);
  return {b,group};
}
it("paints a second layer above the old water, changes style and saves without changing the terrain",()=>{
  const {b,group}=editor();
  const r=normalize({seed:8,studio:b.state});
  const before=b.plan!.levels.slice();
  const mesh=vi.spyOn(b.water,"rebuild"), plants=vi.spyOn(b.plan!,"compile");
  b.riverMode="layer";b.fallsStyle="silk";b.fallsRocks=0;
  b.begin(new T.Vector3(0,6,-2));
  b.move(new T.Vector3(0,4,0));
  b.apply(b.finishDrag());
  b.refreshPlants(false,true);
  expect(b.state.marks![1].points[0][2]).toBeGreaterThan(7800);
  expect(b.state.marks![1].radius).toEqual(500);
  expect(mesh).not.toHaveBeenCalled();
  expect(plants).not.toHaveBeenCalled();
  expect(group.getObjectByName("forge-ribbons")!.visible).toBe(true);
  expect(b.plan!.levels.every((v,i)=>v===before[i])).toBe(true);
  b.fallsStyle="torrent";b.fallsRate=165;b.ribbonRadius=290;
  const change=b.updateRiver();
  expect(change.marks![1].radius).toBe(290);
  b.apply(change);
  b.ribbonRadius=400;b.fallsSeed=6;b.fallsRate=75;
  b.sampleRiver();
  expect([b.ribbonRadius,b.fallsRate,b.fallsSeed]).toEqual([290,165,1]);
  expect(b.removeLayer().marks).toEqual(r.studio!.marks);
  const after=applyEdit(r,difference(r.studio!,change));
  expect(after.studio!.marks![1].falls).toMatchObject({style:"torrent",rate:165});
  expect(normalize(JSON.parse(recipeText(after)))).toEqual(after);
  expect(channels(after)).toHaveLength(1);
  expect(changedChannels(r,after)).toHaveLength(0);
  expect(fieldReader(after).top(0,-1100)).toEqual(fieldReader(r).top(0,-1100));
});

it("selects a rock through the editor, moves only that rock and allows scale, reset and removal",()=>{
  const {b,group}=editor();
  b.riverMode="rock";
  const pos=(group.getObjectByName("forge-crags") as T.Mesh).geometry.attributes.position;
  const origin=new T.Vector3(pos.getX(0),24,pos.getZ(0));
  const dir=new T.Vector3(0,-1,0);
  const hit=b.aim(origin,dir,null,false)!;
  expect(b.begin(hit)).toBe(true);
  const picked=b.pickedRock!;
  b.move(hit.clone().add(new T.Vector3(2,0,1)));
  const moved=b.finishDrag();
  const mesh=vi.spyOn(b.water,"rebuild"), plants=vi.spyOn(b.plan!,"compile");
  b.apply(moved);
  b.refreshPlants(false,true);
  expect(mesh).not.toHaveBeenCalled();
  expect(plants).not.toHaveBeenCalled();
  const scaled=b.editRock(135);
  expect(scaled.marks![0].falls!.edits).toEqual([{id:picked.id,x:picked.x+2000,z:picked.z+1000,scale:135}]);
  b.apply(scaled);
  expect(b.editRock("reset").marks![0].falls!.edits).toBeUndefined();
  b.pickedRock=picked;
  expect(b.editRock("remove").marks![0].falls!.edits).toEqual([{id:picked.id,hide:true}]);
});
it("rejects invalid river metadata, duplicate overrides and malformed placement",()=>{
  for(const falls of [{style:"code"},{rate:900},{rocks:-1},{edits:[{id:9,x:88}]},{edits:[{id:1},{id:1}]}])
    expect(()=>layout({...studio(),marks:[{...river,falls}]})).toThrow();
  expect(()=>layout({...studio(),marks:[{kind:"pond",radius:1000,points:[[0,0,4500]],falls:{layer:true}}]})).toThrow();
});
