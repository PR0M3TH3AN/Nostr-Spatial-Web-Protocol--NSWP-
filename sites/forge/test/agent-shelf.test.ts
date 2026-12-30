import { expect,it } from "vitest";
import { roomFittings } from "../src/new-kinds.js";
import { setup } from "./agent-plan-page.js";

it("finds a shelf chair, previews its height, and places it only after approval",async()=>{
  const before=roomFittings.open;
  roomFittings.open=true;
  try{
    const {plans,f,network,root}=await setup();
    const shelf=await plans.run("search",{query:"chair",category:"library"});
    expect(shelf.results).toContainEqual(expect.objectContaining({asset:"store:chair",canPlan:true,takes:expect.arrayContaining(["y"])}));
    const steps=[{do:"use",asset:"store:chair",set:{x:0,y:5.4,z:0}}];
    const reply=await plans.run("propose",{steps});
    expect(reply,reply.error).toMatchObject({ok:true,approval:true});
    expect(f.root).toBe(root);
    await plans.build();
    expect(plans.phase,plans.line).toBe("done");
    const pose=f.recipe().studio!.models![0].poses[0];
    expect(pose.y+(pose.liftMm??0)).toBe(5400);
    expect(f.steps).toBe(1);
    await plans.takeBack();
    expect(f.root).toBe(root);
    expect(network).not.toHaveBeenCalled();
  }finally{roomFittings.open=before;}
});
it("mounts only for an offer or an available agent on desk, phone and wrist",async()=>{
  const {f,root}=await setup();
  const {planStrip,connectPlans,planRows}=await import("../src/agent-plan-controls.js");
  const {planCommand}=await import("../src/workshop.js");
  const registered=new Set<string>();
  let invites=0,created=0;
  connectPlans(f,{add(...rows){for(const r of rows)registered.add(r.id);},remove(id){registered.delete(id);}},()=>{invites++;});
  class Element {
    parent?:Element;
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
    dataset:Record<string,string>={};
    hidden=false;
    children:Element[]=[];
    title="";
    textContent="";
    setAttribute(){}
    append(...nodes:Element[]){for(const n of nodes)n.parent=this;this.children.push(...nodes);}
    replaceChildren(...nodes:Element[]){this.children=nodes;}
  }
  const host=new Element();
  const old=document.createElement;
  try{
    document.createElement=(()=>{created++;return new Element();}) as unknown as typeof old;
    const refresh=planStrip(f,host as unknown as ShadowRoot);
    refresh(false);
    expect([created,registered.size,planRows(f).length]).toEqual([0,0,0]);
    const order={steps:[{do:"use",asset:"light",set:{x:0,z:0}}]};
    expect(await planCommand(f,"check",order)).toMatchObject({ok:true});
    refresh(false);
    expect([host.children.length,registered.size]).toEqual([0,0]);
    const proposal=await planCommand(f,"propose",order);
    expect(proposal.ok).toBe(true);
    refresh(false);
    const [line,buttons]=host.children[1].children;
    expect(line.textContent).toEqual(proposal.summary);
    expect(line.textContent).not.toMatch(/Pip|camp/i);
    expect(buttons.children.map(b=>b.textContent)).toContain("Build it");
    expect(registered.size).toBeGreaterThan(0);
    await planRows(f).find(r=>r.label==="No")!.act();
    refresh(false);
    expect([host.children.length,registered.size]).toEqual([0,0]);
    f.guest={welcome:true} as typeof f.guest;
    refresh(false);
    expect(registered.size).toBe(1);
    await planRows(f).find(r=>r.label==="Ask an agent")!.act();
    expect(invites).toBe(1);
    f.guest=undefined;
    refresh(false);
    expect([host.children.length,registered.size]).toEqual([0,0]);
    expect(f.root).toBe(root);
  }finally{document.createElement=old;}
});
