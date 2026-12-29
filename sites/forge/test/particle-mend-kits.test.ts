import {expect,it,vi} from "vitest";
vi.hoisted(()=>{vi.stubGlobal("__particles",false);});
import {forge} from "./particle-fixture.js";
import {opening} from "../src/opening.js";
import {library} from "../src/kits.js";
import {collections,encodeKit,original} from "../src/catalog.js";
import {particleEditor} from "../src/particle-switch.js";
import {studio} from "../src/voxel/studio.js";
import {site} from "../src/fx-data.js";
import {empty} from "../src/effect-editor.js";
import {styleOf} from "../src/effect-style.js";
const blue={...empty,name:"Blue",id:1,tint:255},red={...empty,name:"Red",id:2,tint:0xff0000};
const myEffect={...empty,name:"Mine",id:1,tint:0xff00};
const fx={...site("Emitter"),burst:"Smoke" as const,own:1};
async function kitPage(withMine=true){
  const {f}=await forge();
  if(withMine)await f.change({...studio(),paint:{...original,effects:{own:[myEffect]}},effects:[fx]});
  const controls=new Map<string,any>(), says:string[]=[];
  library(f,{add(){},say(s:string){says.push(s)}} as any,a=>controls.set(a.id,a),async apply=>{
    const s=structuredClone(f.blockout.state); apply(s);await f.change(s);
  });
  const press=(id:string,v?:string)=>controls.get("fg-kit-"+id).act(v);
  const load=async(action="effects")=>{
    const code=await encodeKit({...collections[0],name:"Shared",paint:{...original,effects:{own:[blue,red],stamp:fx}}});
    await press("more");await press("import",code);
    expect(controls.get("fg-kit-effects").label()).toContain("Shared");
    await press(action);
  };
  return {f,press,load,says};
}
async function reopen(){
  const next=await opening(new URL("https://forge.test/?resume=1"));
  expect(next.from).toBe("last");return next.recipe;
}
it("X. Restore studio paint must not delete the world's own particle designs",async()=>{
  const {f,press}=await kitPage();
  const before=f.recipe();
  expect(before.format).toBe(48);
  await press("reset");
  const saved=await reopen();
  expect(saved.studio!.effects![0].own).toBe(1);
  expect.soft(saved.studio!.paint?.effects?.own).toEqual(before.studio!.paint!.effects!.own);
  expect.soft(styleOf(saved.studio!.paint?.effects,saved.studio!.effects![0]).layers[0].tint).toBe(myEffect.tint);
  await f.undo();expect(f.recipe()).toEqual(before);
  await f.redo();expect(f.recipe()).toEqual(saved);
});
it("Y. Import a real kit code over a local effect and reopen the stamp",async()=>{
  const {load}=await kitPage();
  await load();
  const k=(await reopen()).studio!.paint!.effects!;
  expect(k.own?.map(e=>e.name)).toEqual(["Mine","Blue","Red"]);
  expect(styleOf(k,k.stamp!).layers[0].tint).toBe(blue.tint);
});
it("Z. Closed build cannot introduce format 48 by using a kit in a blank world",async()=>{
  const {f,load}=await kitPage(false);
  expect(particleEditor.open).toBe(false);
  const before=f.recipe();
  expect(before.format).not.toBe(48);
  await load();
  expect(f.recipe()).toBe(before);
  expect(await reopen()).toEqual(before);
});
it.each(["apply","effects"])("closed %s explains a skipped stamp and keeps the old format",async(action)=>{
  const {load,says}=await kitPage(false);
  await load(action);
  expect((await reopen()).format).not.toBe(48);
  expect(says.at(-1)).toMatch(/effects.*left out/);
});
