import { afterEach, expect, it, vi } from "vitest";
import { ArrayCamera, PerspectiveCamera, Vector3 } from "three";
import { difference, applyEdit } from "../src/collaboration.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { wrist } from "./library-wrist.js";
import { buildMode } from "../src/build-mode.js";
import { defaults } from "../src/signs.js";
import { site } from "../src/fx-data.js";
import { showLogic } from "../src/logic-view.js";
import { readFileSync } from "node:fs";
import { tools } from "../../../scripts/forge-left-out.mjs";
import ledger from "../pieces.json";

vi.hoisted(()=>{for(const k of ["__buildMode","__forgeLibrary","__forgeCast","__freeShapes"])vi.stubGlobal(k,true);});
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();});

it("the ledger detects each missing way into Logic separately",()=>{
  const src=new Map(["workspace","tools","tool-icons","wrist","toolbar","effect-list","character-level-edit","character-level",
    "voxel/studio","blockout","studio-layout","studio-bench","studio-model","studio-shell","studio-select-commands",
    "mesh-panel","mesh-hands","mesh-bench","transform-handles","transform-toolbar","workshop"].map(k=>
      [k+".ts",readFileSync(new URL("../src/"+k+".ts",import.meta.url),"utf8")]));
  const missing=()=>tools(src,new Set(ledger.options)).get("world:Logic");
  expect(missing()).toBeUndefined();
  for(const [file,token,gaps] of [["toolbar.ts",'button("Logic"',['mouse','touch']],["wrist.ts",'name==="Logic"',['headset']],["workshop.ts",'name:"logic"',['agent']]] as const){
    const was=src.get(file)!.replaceAll('name === "Logic"','name==="Logic"');
    src.set(file,was.replaceAll(token,"removed"));
    expect(missing()).toEqual(gaps);
    src.set(file,was);
  }
});
it.each(["World","Build"] as const)("pressing Logic on the %s wrist opens its sheet and follows the real sign without firing it",async mode=>{
  const {f,changes,select,run,targets}=wrist();
  const b=f.blockout;
  b.building=mode==="Build";
  buildMode(f).place=mode;
  buildMode(f).folded.clear();
  b.state={...b.state,signs:[{...defaults,id:"000000000001",text:"Hall",action:"toggle",channel:2,x:0,y:1300,z:-1200}],
    effects:[{...site("Gate"),x:1500,y:1100,z:-1300,channel:2}]};
  await select("Logic");
  expect(b.tool).toBe("logic");
  const o=new Vector3(0,1.3,0),dir=new Vector3(0,0,-1);
  const at=f.hit(o,dir);
  expect(at).toBeTruthy();
  f.begin(at!,0);
  expect(f.logic?.message).toBe("Press Hall to open or close it.");
  expect(targets().some(a=>a.label==="Logic")).toBe(true);
  // The head looks right of the hand. The rig transform lives on the two eye matrices.
  const eyes=[-.032,.032].map(z=>{
    const eye=new PerspectiveCamera();
    eye.matrixWorld.makeRotationY(-Math.PI/2).setPosition(0,1.3,z);
    return eye;
  });
  Object.defineProperty(f,"editorCamera",{value:new ArrayCamera(eyes)});
  await run("fg-logic-ends");
  expect(f.logic!.ends).toContain("1.2 m to your left");
  expect(f.logic!.ends).toContain("2.0 m ahead on your left");
  await run("fg-logic-next");
  await run("fg-logic-back");
  expect(f.logic!.path).toHaveLength(0);
  f.hit(o,dir);f.begin(at!,0);
  await run("fg-logic-edit");
  expect(f.displays.selected).toBe("000000000001");
  expect(b.tool).toBe("sign");
  expect(f.logic).toBeUndefined();
  expect(f.displays.signals.trace).toEqual([]);
  expect(changes).not.toHaveBeenCalled();
});
it.each(["mouse","touch"])("opens the existing inspector for %s and never offers it to a visitor",device=>{
  const {f,changes}=wrist();
  Object.defineProperty(f,"inXR",{get:()=>false});
  vi.stubGlobal("matchMedia",()=>({matches:device==="mouse"}));
  f.openInspector=vi.fn();
  f.published=true;showLogic(f);
  expect(f.openInspector).not.toHaveBeenCalled();
  f.published=false;showLogic(f);
  expect(f.openInspector).toHaveBeenCalledTimes(1);
  expect(f.logic?.message).toContain("Signs → Button");
  expect(changes).not.toHaveBeenCalled();
});

it("keeps the selection and refreshes its words on co-op and after undo, then opens the right card, volume and door",async()=>{
  const {f,changes,run}=wrist(),b=f.blockout;
  const a={...b.state,zones:[{id:"000000000002",x:-2000,y:0,z:-2000,w:1000,d:1000,h:2400,yaw:0,kind:"trigger" as const,channel:4}],
    effects:[{...site("Gate"),x:1400,y:1200,z:-2000,channel:8}],
    rules:[{when:"enter" as const,area:4,channel:8,set:"off" as const}]};
  b.state=a;f.fx.apply(true);f.volumes.apply(a.zones);
  const changed={...a,rules:[{...a.rules[0],set:"on" as const}]};
  const pick=(x:number,y:number)=>{
    const at=f.hit(new Vector3(x,y,0),new Vector3(0,0,-1));
    f.begin(at!,0);
  };
  await run("arm-logic");
  pick(1.4,1.2);
  const r={...newRecipe(7),studio:a},edit=applyEdit(r,difference(a,changed));
  b.state=edit.studio!;f.note();
  expect(f.logic!.message).toContain("opens this door");
  expect(f.logic!.edit?.kind).toBe("effect");
  expect(f.logic!.graph.links.some(l=>l.text.includes("opens this door"))).toBe(true);
  pick(-2,1.2);
  b.state=applyEdit(edit,difference(changed,a)).studio!;f.note();
  expect(f.logic!.edit?.kind).toBe("zone");
  expect(f.logic!.graph.links.some(l=>l.text.includes("closes this door"))).toBe(true);
  await run("fg-logic-edit");
  expect([b.tool,b.zoneSelection]).toEqual(["zone",a.zones[0].id]);
  await run("arm-logic");pick(1.4,1.2);await run("fg-logic-edit");
  expect([b.tool,f.fx.selected]).toEqual(["effect",0]);
  await run("arm-logic");pick(1.14,1.52);await run("fg-logic-edit");
  expect(f.panel).toBe("hud");
  expect(f.logic).toBeUndefined();
  expect(changes).not.toHaveBeenCalled();
});
