import { expect, it } from "vitest";
import { Group, PerspectiveCamera, Ray, Vector3 } from "three";
import { LogicView } from "../src/logic-view.js";
import { defaults } from "../src/signs.js";
import { site } from "../src/fx-data.js";
import { studio } from "../src/voxel/studio.js";
import { made } from "./workshop-page.js";

const hall={...defaults,id:"000000000001",text:"Hall",action:"toggle" as const,channel:2,y:1300,z:-2000};
const twin={...hall,id:"000000000002",x:5000};
const door={...site("Gate"),channel:2,x:-3500,y:-900,z:0};
const camera=new PerspectiveCamera();
camera.position.y=1.3;
camera.updateMatrixWorld();
const press=new Ray(new Vector3(0,1.3,0),new Vector3(0,0,-1));

function read(v:LogicView){
  expect(v.pick(press)).toBe(true);
  v.showEnds(camera);
  expect(v.current).toMatchObject({from:"sign:0",to:"effect:0"});
  expect(v.ends).not.toBe("");
}

it("uses the eye at the press, in drawing meters even on a turned and scaled table",()=>{
  const table=new Group(),v=new LogicView(table),eye=new PerspectiveCamera();
  table.rotation.y=Math.PI/2;
  table.position.set(12,1,4);
  table.scale.setScalar(.1);
  table.add(eye);
  eye.position.y=1.3;
  table.updateMatrixWorld();
  v.sync({...studio(),signs:[hall],effects:[door]});
  v.pick(press);
  v.showEnds(eye);
  expect(v.ends).toContain("2.0 m straight ahead");
  expect(v.ends).toContain("4 m to your left, one floor down");
  const first=v.ends;
  eye.rotation.y=Math.PI;
  table.updateMatrixWorld();
  expect(v.ends).toBe(first);
  v.showEnds(eye);
  expect(v.ends).toBe("");
  v.showEnds(eye);
  expect(v.ends).toContain("2.0 m right behind you");
  expect(v.ends).toContain("4 m to your right, one floor down");
});

it("counts a floor from 2.2 m and rounds from 3 m",()=>{
  const v=new LogicView(new Group());
  v.sync({...studio(),signs:[{...hall,z:-3050}],effects:[{...door,x:1000,y:3499}]});
  read(v);
  expect(v.ends).toContain("3 m straight ahead");
  expect(v.ends).toContain("2.4 m to your right");
  expect(v.ends).not.toContain("floor");
  v.sync({...studio(),signs:[hall],effects:[{...door,x:1000,y:3500}]});
  expect(v.ends).toContain("one floor up");
});

it("an agent moving a crate leaves the next link and both enlarged ends in place",async()=>{
  const t=made(),v=new LogicView(new Group());
  t.page.rehearsing=()=>true;
  t.page.kept=()=>false;
  await t.w.rehearse("tour");
  t.adam(s=>{s.signs=[hall];s.effects=[door,{...door,x:7000}];});
  const crate=await t.build("box",[{do:"use",asset:"effect:Crate",set:{x:5,z:2}}]);
  expect(crate.ok).toBe(true);
  v.sync(t.state());
  read(v);
  v.next();v.showEnds(camera);
  const link=v.current,ends=v.ends;
  expect(link.to).toBe("effect:1");
  expect(await t.build("box",[{do:"change",piece:crate.pieces[0],set:{x:7}}])).toMatchObject({ok:true});
  expect(t.state().effects!.at(-1)?.x).toBe(7000);
  v.sync(t.state());
  expect(v.current).toEqual(link);
  expect(v.ends).toBe(ends);
});

it("a namesake returns before the selected button and the agent moves the original",async()=>{
  const t=made(),v=new LogicView(new Group());
  t.adam(s=>{s.signs=[twin,hall];s.effects=[door];});
  const {pieces}=await t.run("look",{x:0,z:0,kinds:["sign"]}) as unknown as {pieces:{piece:string;x:number}[]};
  const remove=(x:number)=>({do:"remove",piece:pieces.find(p=>p.x===x)!.piece});
  expect(await t.build("clear",[remove(5)])).toMatchObject({ok:true});
  v.sync(t.state());
  read(v);
  const ends=v.ends;
  t.undo(); // Restore the agent’s cut at the front of the list.
  expect(t.state().signs!.map(p=>p.id)).toEqual([twin.id,hall.id]);
  v.sync(t.state());
  expect(v.edit?.key).toBe("sign:1");
  expect(v.current?.from).toBe("sign:1");
  expect(v.ends).toBe(ends);
  expect(await t.build("move",[{do:"change",piece:remove(0).piece,set:{z:-6}}])).toMatchObject({ok:true});
  v.sync(t.state());
  expect(v.edit?.key).toBe("sign:1");
  expect(v.ends).toContain("6 m straight ahead");
});

it("never hands the selection to a replacement at the same place and index",()=>{
  const v=new LogicView(new Group());
  v.sync({...studio(),signs:[hall],effects:[door]});
  read(v);
  v.sync({...studio(),signs:[{...twin,x:0}],effects:[door]});
  expect(v.message).toBe("That button was just removed.");
  expect(v.edit).toBeUndefined();
});

it("tracks the nearest matching door across a move and reorder, then recognizes its removal",()=>{
  const v=new LogicView(new Group()),far={...door,x:-9000},other={...door,channel:4};
  v.sync({...studio(),signs:[hall],effects:[door,far]});
  v.pick(new Ray(new Vector3(-3.5,-.9,2),press.direction));
  v.showEnds(camera);
  const after=[other,far,{...door,x:-5000}];
  v.sync({...studio(),signs:[hall],effects:after});
  expect(v.edit?.key).toBe("effect:2");
  expect(v.ends).toContain("5 m to your left");
  v.sync({...studio(),signs:[hall],effects:[other,far]});
  expect(v.edit).toBeUndefined();
  expect(v.message).toBe("That door was just removed.");
});

it("Undo restores the agent's deleted button without picking it again",async()=>{
  const t=made(),v=new LogicView(new Group());
  t.adam(s=>{s.signs=[hall,twin];s.effects=[door];});
  const {pieces}=await t.run("look",{x:0,z:0,kinds:["sign"]}) as unknown as {pieces:{piece:string}[]};
  v.sync(t.state());
  read(v);
  expect(await t.build("delete",[{do:"remove",piece:pieces[0].piece}])).toMatchObject({ok:true});
  v.sync(t.state());
  const notice=v.message;
  t.undo();v.sync(t.state());
  expect(t.state().signs![0].id).toBe(hall.id);
  expect(v.current).toBeUndefined();
  expect(v.ends).toBe("");
  expect(v.message).not.toContain("removed");
  expect(notice).toBe("That button was just removed.");
});

it("keeps a moved area and its rule when both shift, even if the old slot is another trigger",()=>{
  const v=new LogicView(new Group());
  const area={id:hall.id,x:0,y:0,z:-2000,w:1000,h:2600,d:1000,yaw:0,kind:"trigger" as const,channel:4};
  const rule={when:"enter" as const,area:4,channel:2,set:"on" as const};
  v.sync({...studio(),zones:[area],rules:[rule],effects:[door]});
  v.pick(press);
  v.showEnds(camera);
  const zones=[{...area,id:twin.id,channel:5},{...area,z:-4500}];
  const rules=[{...rule,area:5},rule];
  v.sync({...studio(),zones,rules,effects:[door]});
  expect(v.current).toMatchObject({from:"zone:1",to:"rule:1"});
  expect(v.ends).toContain("5 m straight ahead");
  v.sync({...studio(),zones});
  expect(v.edit?.key).toBe("zone:1");
  expect(v.message).toBe("Not shown here yet");
  expect(v.ends).toBe("");
});
