import {expect,it,vi} from "vitest";
import {Group,MeshBasicMaterial,Scene,Vector3} from "three";
import {armFrame,fitThrough,openingFrame,separated} from "../src/build-openings.js";
import type {Forge} from "../src/forge.js";
import {lakeside} from "../src/lakeside.js";
import {framing} from "../src/build-view.js";
import {Blockout} from "../src/blockout.js";
import {newRecipe,normalize,recipeText} from "../src/voxel/recipe.js";
import {exactWords,type Host} from "../src/voxel/openings.js";
import {type Block,layout,type Studio,studio} from "../src/voxel/studio.js";
import {trace} from "../src/voxel/sketch.js";
import {made} from "./workshop-page.js";
vi.hoisted(()=>vi.stubGlobal("__buildMode",true));
const room=(x:number,z=0):Block=>({type:"room",x,y:4000,z,w:6000,d:8000,h:3200,thickness:200,finish:"gray",roof:true});
const pair=()=>({...studio(),blocks:[room(0),room(6000,1000)]});
const door={wall:"+X",width:1200,height:2200,sill:0,offset:-500} as const;
const windowCut={...door,sill:900,height:1200,offset:1800};
it("opens both skins for walking, keeps a solid sill and edits either side after reopening",()=>{
  const s=pair(),edit=fitThrough(s,0,door);
  expect(s.blocks[0].openings).toBeUndefined();
  expect(edit.blocks[1].openings).toEqual([{...door,wall:"-X",offset:-1500}]);
  const both=fitThrough({...s,blocks:edit.blocks},0,windowCut);
  const text=recipeText(normalize({...newRecipe(7),studio:{...s,blocks:both.blocks}}));
  const saved=normalize(JSON.parse(text));
  expect(recipeText(saved)).toBe(text);
  const loaded=saved.studio!,b=new Blockout(new Scene(),new Group(),new MeshBasicMaterial());
  b.apply(loaded);
  for(const x of [5.7,5.9,6,6.1,6.3])expect(b.bodyClear(x,4,3.5,1.8)).toBe(true);
  expect(b.bodyClear(6,4,5.8,1.8)).toBe(false);
  expect(framing(loaded,0)).toMatchObject({w:12000,d:9000});
  const changed=fitThrough(loaded,1,{...loaded.blocks[1].openings![1],width:1350,sill:800},1);
  expect(changed.blocks[0].openings![1]).toMatchObject({width:1350,sill:800});
  const removed=fitThrough({...s,blocks:changed.blocks},1,undefined,0);
  expect(removed.blocks.map(q=>q.openings?.length)).toEqual([1,1]);
  const move=structuredClone(loaded);
  move.blocks[1].x+=250;
  expect(separated(loaded,move,0)).toBe(true);
  expect(separated(loaded,loaded,1)).toBe(false);
  expect(fitThrough(move,0,undefined,0).changed).toEqual([0]);
});
it("matches reversed trace directions and rotated buildings by world coordinates",()=>{
  for(const reverse of [false,true]){
    const s=pair(),points:[number,number][]=[[6100,1100],[11900,1100],[11900,8900],[6100,8900]];
    s.blocks[1]=trace("room",reverse?points.reverse():points,3950,3200,200,"gray",0);
    for(const b of s.blocks)b.frame={x:3000,z:2000,angle:3700};
    const {blocks}=fitThrough(s,0,windowCut);
    const [a,c]=blocks.map(q=>openingFrame(q,q.openings![0]));
    expect(Math.hypot(a.x-c.x,a.z-c.z)).toBeLessThan(1);
    expect(typeof c.wall).toBe("number");
    expect(fitThrough({...s,blocks},1,undefined,0).blocks.every(b=>!b.openings)).toBe(true);
  }
});
it("leaves both rooms alone on bad second wall, ambiguity, partial span or uneven door floors",()=>{
  const s=pair();
  s.blocks[1].openings=[{...windowCut,wall:"-X",offset:-1500}];
  const before=JSON.stringify(s);
  expect(()=>fitThrough(s,0,door)).toThrow(/next room/);
  expect(JSON.stringify(s)).toBe(before);
  const a=pair();a.blocks.push(room(6000));
  expect(()=>fitThrough(a,0,door)).toThrow(/more than one/i);
  const b=pair();b.blocks[1].z=3500;
  expect(()=>fitThrough(b,0,door)).toThrow(/end/);
  const c=pair();c.blocks[1].y+=200;
  expect(()=>fitThrough(c,0,door)).toThrow(/level floors/);
  expect(fitThrough(c,0,windowCut).blocks[1].openings![0].sill).toBe(700);
  c.blocks[1].x+=200;
  expect(()=>fitThrough(c,0,door)).toThrow(/clear/);
  c.blocks[1].x+=800;
  expect(fitThrough(c,0,door).changed).toEqual([0]);
});
it("removes or changes this side alone where the other one no longer matches",()=>{
  const s=pair();
  s.blocks=fitThrough(s,0,door).blocks;
  s.blocks[1].y+=200;
  const other=JSON.stringify(s.blocks[1]);
  const wider=fitThrough(s,0,{...door,width:1500},0);
  expect(wider.blocks[0].openings).toEqual([{...door,width:1500}]);
  expect(JSON.stringify(wider.blocks[1])).toBe(other);
  const gone=fitThrough(s,0,undefined,0);
  expect(gone).toMatchObject({changed:[0],left:true});
  expect(gone.blocks[0].openings).toBeUndefined();
  expect(JSON.stringify(gone.blocks[1])).toBe(other);
  // The wall behind has ended, or two rooms stand there. This one goes all the same.
  for(const move of [(q:Studio)=>{q.blocks[1].z=3500;},(q:Studio)=>{q.blocks.push(room(6000));}]){
    const q=pair();q.blocks=fitThrough(q,0,door).blocks;move(q);
    expect(fitThrough(q,0,undefined,0).blocks[0].openings).toBeUndefined();
  }
  const both=pair();both.blocks=fitThrough(both,0,door).blocks;
  expect(fitThrough(both,0,undefined,0)).toMatchObject({changed:[0,1],left:false});
});
it("keeps an old one-sided window one-sided through every change",()=>{
  const s=pair();s.blocks[0].openings=[{...windowCut}];
  for(const change of [{width:1400},{offset:1500},{sill:1000},{height:1000}]){
    const {blocks,changed}=fitThrough(s,0,{...windowCut,...change},0);
    expect(changed).toEqual([0]);expect(blocks[1]).toBe(s.blocks[1]);
    expect(blocks[0].openings![0]).toMatchObject(change);
  }
  expect(fitThrough(s,0,undefined,0)).toMatchObject({changed:[0],left:false});
});
it("reuses a matching mandatory entrance and never moves or removes it",()=>{
  const s=pair();s.blocks[1].door="-X";
  const edit=fitThrough(s,0,{...door,width:1500,offset:1000});
  expect(edit.changed).toEqual([0]);
  expect(edit.blocks[1]).toBe(s.blocks[1]);
  expect(framing({...s,blocks:edit.blocks},1).w).toBe(12000);
  expect(()=>fitThrough({...s,blocks:edit.blocks},0,door,0)).toThrow(/entrance/);
  expect(fitThrough({...s,blocks:edit.blocks},0,undefined,0).blocks).toEqual(s.blocks);
});
it("uses a single workshop edit, Undo and Redo for both rooms",async()=>{
  const t=made();
  const placed=await t.build("rooms",[0,6].map(x=>({do:"place",kind:"room",set:{x,z:0,y:5,w:6,d:8,thickness:.2}})));
  expect(placed.ok,placed.error).toBe(true);
  const cut=(through:object)=>t.build("door",[{do:"change",piece:placed.pieces[0],set:{through}}]);
  const result=await cut({wall:"+X",offset:0,sill:0,w:1.2,h:2.2});
  expect(result.ok,result.error).toBe(true);
  const has=()=>t.state().blocks.map(q=>q.openings?.length??0);
  expect(has()).toEqual([1,1]);
  t.undo();expect(has()).toEqual([0,0]);
  t.redo();expect(has()).toEqual([1,1]);
  expect((await cut({replace:1})).ok).toBe(true);
  expect(has()).toEqual([0,0]);
});

it("shows a snapped frame across both walls through automatic windows and repeats without another tool press",async()=>{
  const s=pair();
  for(const p of s.blocks)p.windows=true;
  const b=new Blockout(new Scene(),new Group(),new MeshBasicMaterial());
  b.apply(layout(s));b.tool="select";b.building=true;b.pick={index:0,light:false};
  const f={ready:true,blockout:b,refuse:(why:string)=>{throw Error(why)}} as Forge;
  const focus=vi.fn();
  armFrame(f,"passage",async edit=>{
    const draft=structuredClone(b.state);edit(draft);b.apply(layout(draft));
  },focus);
  const box=b["opening"],aim=(z:number)=>b.aim(new Vector3(2,5.5,z),new Vector3(1,0,0),null,false)!;
  let hit=aim(4.002);
  expect(hit.x).toBeCloseTo(5.8);
  expect(box.visible).toBe(true);expect(box.position.z).toBe(4);expect(box.scale.z).toBeCloseTo(.42);
  expect(b.fitOpening?.hint).toContain("both walls");
  expect(b.begin(hit)).toBe(false);await Promise.resolve();
  expect(focus).toHaveBeenCalledWith("+X",0);
  expect(b.state.blocks.map(r=>r.openings?.length)).toEqual([1,1]);
  hit=aim(4.005);
  expect(box.material.color.getHex()).toBe(0xff6548);
  hit=aim(6);
  expect(box.material.color.getHex()).toBe(0x91ffcf);
  b.begin(hit);await Promise.resolve();
  expect(b.state.blocks.map(r=>r.openings?.length)).toEqual([2,2]);
  b.cancel();expect(b.fitOpening).toBeUndefined();
});
it("says what is in the way in words for somebody who stands there",()=>{
  const b=new Blockout(new Scene(),new Group(),new MeshBasicMaterial());
  const hint=(s:Studio,wall:Host,along:number,kind:"passage"|"window"="passage",index=0)=>{
    b.apply(layout(s));b.tool="select";b.building=true;b.pick={index,light:false};b.fitOpening=undefined;
    armFrame({ready:true,blockout:b,refuse(){}} as unknown as Forge,kind,async()=>{},()=>{});
    const q=b.state.blocks[index],a=openingFrame(q,{...door,wall,offset:along});
    b.fitOpening!.preview!(wall,new Vector3(a.x,q.y+1500,a.z).multiplyScalar(.001),b["opening"]);
    expect(b["opening"].visible).toBe(true);
    return b.fitOpening!.hint;
  };
  const cut=(openings:Block["openings"])=>({...studio(),blocks:[{...room(0),openings}]});
  // The cabin's front wall near its corner, where the headset's ray came through.
  const cabin=lakeside().studio!;
  expect(hint(cabin,"+Z",-2400)).toBe("This doorway is too close to the corner of the room. Move it toward the middle of the wall.");
  expect(hint(cut([{...door,wall:"+X",offset:0,sill:900,height:1200}]),"+X",1500)).toBe("This doorway and the window beside it are too close together. Leave 45 cm between them.");
  expect(hint(cut([{...door,wall:"+X",offset:0}]),"+X",1300)).toBe("These two doorways are too close together. Leave 45 cm between them.");
  // Between the entrance and the corner a window gets as wide as there is room, and is red only below 0.6 m.
  const wide=()=>[b["opening"].scale.x,b["opening"].material.color.getHex()];
  for(const [along,width] of [[1850,1.2],[1700,1],[2050,1],[2100,.9],[1500,.6]]){
    expect(hint(cut(undefined),"+Z",along,"window")).toBe(width<1.2?width+" m fits here · Press to cut the window":"Press to cut the window");
    expect(wide()).toEqual([width,0x91ffcf]);
  }
  expect(hint(cut(undefined),"+Z",1450,"window")).toBe("This window is too close to the entrance. Leave 45 cm between them, or choose another wall.");
  expect(wide()).toEqual([1.2,0xff6548]);
  // The wall in front is clear, the one behind it isn't.
  const s=pair();s.blocks[1].openings=[{...windowCut,wall:"-X",offset:-1500}];
  expect(hint(s,"+X",-500)).toBe("In the next room: This doorway and the window beside it are too close together. Leave 45 cm between them.");
  // Agents still get the wall and the number.
  let said:unknown;
  try{fitThrough(cabin,0,{...door,wall:"+Z",offset:-2400});}catch(e){said=e;}
  expect(exactWords(said)).toMatch(/^Opening \d on wall \+Z needs more room/);
});
it("names the way in from the table, where the roof covers the walls",()=>{
  const b=new Blockout(new Scene(),new Group(),new MeshBasicMaterial());
  b.apply(layout(pair()));b.tool="select";b.building=true;b.pick={index:0,light:false};
  const view={active:true};
  armFrame({ready:true,blockout:b,view} as unknown as Forge,"passage",async()=>{},()=>{});
  const down=()=>b.aim(new Vector3(.1,20,3),new Vector3(0,-1,0),null,false);
  down();
  expect(b["opening"].visible).toBe(false);
  expect(b.fitOpening!.hint).toBe("Point at a wall to fit the doorway, or press Stand inside");
  view.active=false;down();
  expect(b.fitOpening!.hint).toBe("Point at a wall to fit the doorway");
});
it("says to change the wall when a room shrinks under its entrance",()=>{
  const small=(more:Partial<Block>)=>()=>layout({...studio(),blocks:[{...room(0),...more}]});
  expect(small({w:5000,doorWidth:4500})).toThrow("This wall is too short for the entrance. Make the wall longer.");
  expect(small({h:3000,doorHeight:3000})).toThrow("This wall is too low for the entrance. Make the wall higher.");
});
it("rejects an extra solid or a stair in the clear walking path",()=>{
  const s=pair();
  s.blocks.push({...room(6200,3200),type:"wall",w:200,d:800,roof:undefined});
  expect(()=>fitThrough(s,0,door)).toThrow(/clear/);
  expect(s.blocks.every(b=>!b.openings)).toBe(true);
});

it("keeps the cabin's east joint and cuts the trial door and window to the west",()=>{
  const s=lakeside().studio!;
  s.blocks[0].profile="tower";
  s.blocks.push({...room(-11000,-5600),y:100,d:6200,h:3000,windows:true});
  expect(()=>fitThrough(s,0,door)).toThrow();
  s.blocks=fitThrough(s,0,{...door,wall:"-X",offset:950}).blocks;
  s.blocks=fitThrough(s,0,{...windowCut,wall:"-X",offset:-950}).blocks;
  expect(layout(s).blocks.at(-1)?.openings?.length).toBe(2);
  expect(framing(s,0).w).toBe(16000);
});
