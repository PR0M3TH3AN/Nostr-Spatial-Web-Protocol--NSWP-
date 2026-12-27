import {it,expect} from "vitest";
import {landscapeWriter} from "../src/landscape-writer.js";
import {Landscape} from "../src/landscape.js";
import {Group,Scene,Vector3} from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {Crags} from "../src/crags.js";
import {normalize} from "../src/voxel/recipe.js";
import {studio,specimenKey,stoneTypes,type Plant,type Mark} from "../src/voxel/studio.js";
import {original,paint} from "../src/catalog.js";
import {prepareRoots} from "../src/prepared-roots.js";
import {readSow} from "../src/sown.js";
import {woods,woodDesigns} from "../src/tree-design.js";

const specimen:Plant={kind:"treeA",x:100,z:-340,form:{model:0},origin:[-210,110],lift:350,turn:30};
const dab:Mark={kind:"outcrop",points:[[0,0,500]],radius:3000,formation:{stone:"granite",seed:5,density:75,rise:100}};
it("keeps legacy worlds compatible and checks new landscape data",()=>{
  const save=(s:Partial<ReturnType<typeof studio>>)=>normalize({seed:8,studio:{...studio(),...s}});
  expect(save({plants:[{kind:"treeA",x:0,z:0}]}).format).toBe(25);
  expect(()=>normalize({seed:8,format:26})).toThrow(/format 26/);
  const rocks=save({marks:[dab]});
  expect(rocks.format).toBe(27);
  expect(normalize(JSON.parse(JSON.stringify(rocks)))).toEqual(rocks);
  for(const water of ["Alpine","Silt","Peat","Karst","Spring"] as const){
    const a=save({paint:{...original,water}});
    expect(a.format).toBe(28);
    expect(normalize(JSON.parse(JSON.stringify(a)))).toEqual(a);
  }
  const autumn=save({paint:{...original,season:287}});
  expect(autumn.format).toBe(29);
  expect(normalize(JSON.parse(JSON.stringify(autumn)))).toEqual(autumn);
  const a=save({plants:[specimen],marks:[dab],paint:{...original,season:287}});
  expect(a.format).toBe(30);
  expect(normalize(JSON.parse(JSON.stringify(a)))).toEqual(a);
  expect(()=>save({plants:[{...specimen,turn:360}]})).toThrow();
  expect(()=>save({plants:[{...specimen,form:undefined}]})).toThrow();
  expect(()=>save({marks:[{...dab,formation:undefined}]})).toThrow();
  expect(()=>paint({...original,season:366})).toThrow();
});
it("keeps the original seed and painting exclusion across translation and applies seasons only to derived designs",()=>{
  const sample=(p:Plant,season=287)=>prepareRoots([p],()=>1000,()=>true,{...original,season});
  const a=sample(specimen),b=sample({...specimen,x:-210,z:110,origin:undefined},190);
  expect(specimenKey(specimen)).toBe(-210*1048576+110);
  expect(a.rows[2]).toBeCloseTo(1.35);
  expect(a.rows[4]).toBe(b.rows[4]);
  expect(a.designs[0].form?.autumn).toBeGreaterThan(0);
  expect(b.designs[0].form?.autumn).toBeUndefined();
  expect(sample({...specimen,form:{autumn:12}}).designs[0].form?.autumn).toBe(12);
  expect(sample({...specimen,kind:"plantA",form:{model:279}}).designs[0].form?.day).toBe(287);
  expect(specimen.form).toEqual({model:0});
});
it("seats each outcrop deterministically, conforms after terrain edits and keeps a bounded shared mesh",()=>{
  const crags=new Crags(new Group()),shapes=new Set<string>();
  for(const stone of stoneTypes){
    const mark={...dab,formation:{...dab.formation!,stone}};
    const build=(y:number)=>crags.prepare([mark],undefined,()=>y);
    const a=build(300),b=build(800);
    expect(a.pieces.length).toBeGreaterThan(1);
    expect(a.full.length/3).toBeLessThanOrEqual(9792);
    expect(a.geometry!.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(a.pieces[0].stone).toEqual(b.pieces[0].stone);
    expect(b.pieces[0].box.max.y-a.pieces[0].box.max.y).toBeCloseTo(.5);
    shapes.add(JSON.stringify(a.pieces[0].box));
    a.geometry!.dispose();b.geometry!.dispose();
  }
  expect(shapes.size).toBe(stoneTypes.length);
});
it("sows grass-only mixes without spending canopy slots",()=>{
  for(const name of ["Reed bank","Woodland floor","High meadow"] as (keyof typeof woods)[]){
    const {mix}=woodDesigns(name,{});
    expect(readSow({v:1,seed:42,plants:mix}).plants.every(([k])=>k.startsWith("plant"))).toBe(true);
  }
});

it("paints rock geometry on dry terrain and can undo it without adding a sea",()=>{
  const root=new Group(),editor=new Blockout(new Scene(),root,groundMaterial());
  editor.soil=editor.bed=()=>4000;
  editor.tool="land";editor.layer="outcrop";
  const before=editor.state;
  editor.begin(new Vector3(0,4,0));
  editor.move(new Vector3(4,4,2));
  editor.apply(editor.finishDrag());
  editor.refreshPlants(false,true);
  expect(editor.state.marks?.[0].formation).toEqual(editor.formation);
  expect(editor.state.sea).toBeUndefined();
  expect(root.getObjectByName("forge-crags")?.visible).toBe(true);
  editor.tool="land";
  editor.layer="river";
  editor.riverMode="rock";
  const hit=editor.water.crags.pick;
  editor.water.crags.pick=()=>({mark:0,id:0,x:0,z:0,scale:100});
  expect(editor.begin(new Vector3(0,4,0))).toBe(false);
  expect(editor.pickedRock).toBeUndefined();
  editor.water.crags.pick=hit;
  editor.apply(before);
  editor.refreshPlants(false,true);
  expect(!!root.getObjectByName("forge-crags")?.visible).toBe(false);
});
it("makes a styled river without shifting the waterline or replacing hand-picked rocks",({onTestFinished})=>{
  const shipped=landscapeWriter.open;
  onTestFinished(()=>{landscapeWriter.open=shipped;});
  landscapeWriter.open=false;
  const editor=new Blockout(new Scene(),new Group(),groundMaterial());
  editor.soil=editor.bed=()=>4000;
  editor.tool="land";editor.layer="river";editor.fallsRocks=100;
  editor.begin(new Vector3(0,8,0));
  editor.move(new Vector3(3,4,2));
  editor.apply(editor.finishDrag());
  const before=editor.state.marks![0];
  editor.fallsStone="granite";
  expect(editor.updateRiver().marks![0]).toEqual(before);
  landscapeWriter.open=true;
  const after=editor.updateRiver();
  expect(after.marks![0]).toEqual({...before,falls:{...before.falls,stone:"granite"}});
  expect(normalize({seed:8,studio:after}).format).toBe(27);
  editor.apply(after);
  editor.fallsStone=undefined;
  landscapeWriter.open=false;
  expect(editor.updateRiver().marks![0]).toEqual(after.marks![0]);
  landscapeWriter.open=true;
  expect(editor.updateRiver().marks![0]).toEqual(before);
});

it("keeps a detached tree's old spot empty through a move and restores it on rejoin",()=>{
  const mark:Mark={kind:"forest",radius:15500,points:[[0,0,0]],sow:{v:1,seed:28,plants:[["treeA",100]]}};
  const landscape=new Landscape();
  const compile=(plants:Plant[])=>landscape.compile({...studio(),marks:[mark],plants},plants,()=>true);
  const first=compile([])[0]!;
  const oldSpot=(p:Plant)=>p.x===first.x&&p.z===first.z;
  const moved:Plant={...first,x:23000,z:0,origin:[first.x,first.z],detached:true,form:{model:0}};
  const edited=compile([moved]);
  expect(edited.some(oldSpot)).toBe(false);
  expect(edited.some(p=>p.x===moved.x&&p.z===moved.z)).toBe(true);
  expect(compile([]).some(oldSpot)).toBe(true);
});
