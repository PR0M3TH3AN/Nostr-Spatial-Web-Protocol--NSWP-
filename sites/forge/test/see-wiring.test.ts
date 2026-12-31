import "../place-switches.js";
import { expect, it } from "vitest";
import { Group, PerspectiveCamera, Ray, Vector3 } from "three";
import { guardQuarters } from "../guard-quarters.js";
import { faceCuts, roomFittings } from "../src/new-kinds.js";
import { Circuits } from "../src/circuits.js";
import { receivers } from "../src/play-rules.js";
import { studio } from "../src/voxel/studio.js";
import { rack } from "../src/build-tools.js";
import { railGroups } from "../src/workspace.js";
import { made } from "./workshop-page.js";
import { commands } from "../src/workshop.js";
import { chain, wiring } from "../src/wiring.js";
import { LogicView, logicRows, maySeeLogic } from "../src/logic-view.js";

faceCuts.open=roomFittings.open=true;
const s=(await guardQuarters()).studio!;
function play(){
  const c=new Circuits();
  c.configure(s.signs!);
  c.startRules(s.rules);
  return c;
}
it("explains exactly the steady inputs and enter events that cause all six X10 outputs",()=>{
  const {links}=wiring(s);
  expect(s.rules).toHaveLength(6);
  for(const [i,r] of s.rules!.entries()){
    const id="rule:"+i;
    const into=links.filter(l=>l.to===id);
    const out=links.filter(l=>l.from===id);
    expect([...new Set(out.map(l=>l.channel))]).toEqual([r.channel]);
    if(r.when==="objective"){
      // Drop one steady input at a time, including prior completions.
      const needed=[];
      for(let ch=1;ch<=16;ch++){
        const c=play(), mask=65535 & ~(1<<(r.channel-1)) & ~(1<<(ch-1));
        c.startRules([r]);
        c.reconcile(mask,65535);
        c.rules!.updateRoom();
        if(!c.steady(r.channel))needed.push(ch);
      }
      expect([...new Set(into.map(l=>l.channel))].sort((a,b)=>a-b)).toEqual(needed);
      expect(into.every(l=>l.kind==="condition")).toBe(true);
    }else{
      const actual:string[]=[];
      for(const [j,z] of s.zones!.entries()){
        if(z.kind==="boundary")continue;
        const c=play();
        c.send(r.channel,true);
        c.volume(z,"enter");
        if(c.trace.some(t=>t.source.startsWith("Rule "+(i+1)+" ")&&!t.on))actual.push("zone:"+j);
      }
      expect(into.map(l=>l.from)).toEqual(actual);
      expect(into.every(l=>l.kind==="enter")).toBe(true);
    }
  }
});
it("follows real switches, sound areas, movement and locks across all 16 signals",()=>{
  const {links}=wiring(s);
  for(const [i,p] of s.signs!.entries()){
    const c=play();c.press(p);
    expect([...new Set(links.filter(l=>l.from==="sign:"+i).map(l=>l.channel))]).toEqual(c.trace.map(t=>t.channel));
  }
  for(let ch=1;ch<=16;ch++){
    const to=links.filter(l=>l.channel===ch && l.kind!=="enter");
    const found=receivers(s,ch);
    for(const [i,e] of s.effects!.entries()){
      const hits=to.filter(l=>l.to==="effect:"+i);
      expect(hits.some(l=>l.kind==="unlock")).toBe(e.unlock===ch && found.includes("Gate lock"));
      expect(hits.some(l=>l.kind==="drive")).toBe(e.channel===ch && found.includes(e.kind));
    }
    for(const [i,z] of s.zones!.entries())
      expect(to.some(l=>l.to==="zone:"+i)).toBe(z.channel===ch&&z.kind==="sound"&&found.includes("Sound zone"));
  }
  expect(links.some(l=>l.text==="Turn the valve and start the motor. That unlocks this door.")).toBe(true);
  expect(links.every(l=>!(/signal \d/i.test(l.text)))).toBe(true);
});
it("visits each link once, including cycles and both rotor switches",()=>{
  const g=wiring(s), vault=s.effects!.findIndex(e=>e.kind==="Gate"&&e.channel===13);
  const path=chain(g.links,"effect:"+vault);
  expect(new Set(path).size).toBe(path.length);
  expect(path.filter(l=>l.channel===6&&l.to==="rule:1")).toHaveLength(2);
  expect(path.some(l=>l.channel===3)).toBe(false);
  const cycle=[{...path[0],from:"a",to:"b"},{...path[0],from:"b",to:"a"}];
  expect(chain(cycle,"b")).toHaveLength(2);
});
it("shares Logic on both racks, all three devices and the last, read-only workshop command",async()=>{
  for(const groups of [railGroups,rack])expect(groups.some(([,keys])=>keys.some(k=>k==="Logic"))).toBe(true);
  expect(commands.at(-1)?.name).toBe("logic");
  const t=made(), before=t.page.recipe();
  expect(await t.run("logic")).toMatchObject({ok:true,links:[],message:"Nothing is wired here yet. Signs → Button."});
  expect(t.page.recipe()).toBe(before);
  for(const [inXR,touch] of [[false,false],[false,true],[true,false]]){
    const f={inXR,touch,blockout:{tool:"logic",state:s},logic:new LogicView(new Group())};
    f.logic.sync(s);
    const rows=logicRows(f as never);
    expect(rows.map(r=>r.label)).toEqual(expect.arrayContaining(["Next link","Show both ends","Edit","Back"]));
    expect(maySeeLogic({...f,playing:true} as never)).toBe(false);
    expect(maySeeLogic({...f,team:{outside:true}} as never)).toBe(false);
  }
});
it("disposes both batches and replaces selected paths after another builder changes a rule and Undo restores it",async()=>{
  const t=made(), group=new Group(), view=new LogicView(group);
  expect(group.children).toHaveLength(0);
  t.adam(a=>{a.signs=s.signs;a.rules=s.rules;a.effects=s.effects;a.zones=s.zones;});
  view.sync(t.state());
  expect(group.children).toHaveLength(2);
  expect(view.graph.links.map(({text,...l})=>({...l,textFromWorld:text}))).toEqual((await t.run("logic")).links);
  const p=s.signs!.find(x=>x.text==="Lower level")!;
  const at=new Vector3(p.x,p.y,p.z).multiplyScalar(.001);
  view.pick(new Ray(at.clone().add(new Vector3(-2,0,0)),new Vector3(1,0,0)));
  expect(view.path.length).toBeGreaterThan(1);
  const first=view.graph,link=view.current;
  t.adam(a=>{a.rules!.splice(3,1);});
  view.sync(t.state());
  expect(view.current).toEqual(link);
  expect(view.current).not.toBe(link);
  expect(view.graph.links).not.toEqual(first.links);
  expect(view.graph.links.map(({text,...l})=>({...l,textFromWorld:text}))).toEqual((await t.run("logic")).links);
  t.undo();view.sync(t.state());
  expect(view.graph.links).toEqual(first.links);
  view.dispose();
  expect(group.children).toHaveLength(0);
  view.sync(studio());
  expect(view.message).toContain("Nothing is wired here yet");
  expect(group.children).toHaveLength(0);
});

it("picks the actual lower door and vault from the trial poses, with the last refused press kept separate",()=>{
  const c=play(),group=new Group(),view=new LogicView(group);
  const f={logic:view,blockout:{state:s,tool:"logic"},displays:{signals:c}};
  const last=logicRows(f as never).find(r=>r.id==="fg-logic-last")!;
  view.sync(s);
  for(const [channel,x,unlock] of [[2,0,9],[13,7.5,16]]){
    const gate=s.effects!.find(e=>e.kind==="Gate"&&e.channel===channel)!;
    const eye=new Vector3(x,-1.4,-22.5);
    const direction=new Vector3(gate.x,gate.y,gate.z).multiplyScalar(.001).sub(eye).normalize();
    expect(view.pick(new Ray(eye,direction))).toBe(true);
    expect(view.current).toMatchObject({kind:"unlock",channel:unlock});
    expect(last.hidden!()).toBe(true);
    c.refused(channel,"Gate","LOCKED");
    expect(last.hidden!()).toBe(false);
    const camera=new PerspectiveCamera();
    camera.position.copy(eye);
    camera.lookAt(eye.clone().add(direction));
    camera.updateMatrixWorld();
    view.showEnds(camera);
    expect(view.ends).toContain(" m ");
    expect(view.batches).toHaveLength(2);
    for(const o of view.batches){
      expect(o.renderOrder).toBeLessThan(30);
      expect(o.material.map).toBeFalsy();
      expect(o.geometry.getAttribute("position").count).toBeGreaterThan(0);
    }
    view.back();
  }
  view.dispose();
});
