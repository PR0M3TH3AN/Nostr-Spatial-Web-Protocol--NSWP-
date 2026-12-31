import { afterEach, expect, it, vi } from "vitest";
import { buildPage, rooms } from "./build-page.js";
import { defaults } from "../src/signs.js";
import { site } from "../src/fx-data.js";
import { showLogic } from "../src/logic-view.js";
import { wiring } from "../src/wiring.js";
import { newRecipe, recipeText } from "../src/voxel/recipe.js";
import { Circuits } from "../src/circuits.js";

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const hall={...defaults,id:"000000000001",text:"Hall",action:"toggle" as const,channel:1,x:2000,y:5500,z:2000,switch:"Right" as const};
const other={...hall,id:"000000000002",text:"Inside",x:4500};
const gate={...site("Gate"),x:4000,y:5400,z:1800,unlock:3};
it.each(["mouse","touch"])("a %s press explains movement before the other button's label, with no play or edit",async device=>{
  const {f,controls,look,send}=await buildPage({...newRecipe(7),studio:{...rooms(),signs:[hall,other],effects:[gate]}});
  f.openInspector=vi.fn();
  const before=recipeText(f.recipe());
  const labels=()=>controls.view().sections.find(s=>s.id==="forge")!.items.filter(r=>r.id.startsWith("fg-logic-")).map(i=>i.label);
  expect(labels()).toEqual([]);
  showLogic(f);
  const at=[2,5.5,2];
  look([2,5.5,3.5],at);
  send("pointerdown",at,device);send("pointerup",at,device);
  expect(labels()).toEqual(expect.arrayContaining(["Press Hall to open or close it.","Next link","Show both ends","Edit","Back"]));
  expect(f.openInspector).toHaveBeenCalledTimes(2);
  expect(controls.run("fg-logic-ends")).toBe(true);
  await vi.waitFor(()=>expect(f.logic?.ends).toBeTruthy());
  expect(labels().join(" ")).toContain("1.5 m straight ahead");
  expect(labels().join(" ")).toContain("2.6 m ahead on your right");
  expect(f.displays.signals.trace).toEqual([]);
  expect(recipeText(f.recipe())).toBe(before);
  f.setMode("off");
  expect(labels()).toEqual([]);
  expect(f.group.getObjectByName("Logic marks")).toBeUndefined();
});
it("a hold can satisfy a personal condition but never a shared objective",()=>{
  const p={...hall,hold:true as const};
  const s={...rooms(),signs:[p],rules:[{when:"objective" as const,input:1,channel:3,set:"on" as const,title:"Ready",once:true as const},
    {when:"refill" as const,require:1,channel:2,set:"on" as const}]};
  const c=new Circuits();c.configure([p]);c.startRules(s.rules);c.press(p);
  c.rules!.updateRoom();c.rules!.refill();
  expect([c.steady(3),c.steady(2)]).toEqual([false,true]);
  expect(wiring(s).links.filter(l=>l.from==="sign:0").map(l=>l.to)).toEqual(["rule:1"]);
});
