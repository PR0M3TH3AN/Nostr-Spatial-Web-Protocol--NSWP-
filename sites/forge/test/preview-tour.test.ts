import {afterEach,expect,it,vi} from "vitest";
import {PerspectiveCamera,Scene,Sprite,Vector3} from "three";
import {createControls} from "nswp-sdk/three";
import type {WorldKit} from "../../shared/world.js";
import {Forge} from "../src/forge.js";
import {PreviewPass} from "../src/preview-opening.js";
import {previewLevel} from "../src/preview-levels.js";
import {localControls} from "../src/preview-offline.js";
import {previewMenu,type BuildingTour} from "../src/preview-menu.js";
import {prepareStroke} from "../src/voxel/stroke-job.js";
import {recipeText} from "../src/voxel/recipe.js";
import {wayfarer} from "../wayfarer.mjs";
import {memory} from "./device-memory.js";

const previewFlags=vi.hoisted(()=>{
  const enable=()=>{
    vi.stubGlobal("__forgePreview",true);
    vi.stubGlobal("__roomFittings",true);
    vi.stubGlobal("__faceCuts",true);
  };
  enable();
  return enable;
});
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();});

async function fixture(){
  previewFlags();
  const inn=recipeText(await wayfarer());
  const fetch=vi.fn(async()=>new Response(inn));
  vi.stubGlobal("fetch",fetch);
  const stub=(o:object={}):any=>new Proxy(o,{get:(t:any,k)=>k in t?t[k]:k==="then"?undefined:()=>undefined});
  const el=():any=>stub({dataset:{},style:{},querySelector:el,attachShadow:el,getContext:()=>stub({createRadialGradient:()=>stub(),createLinearGradient:()=>stub(),measureText:()=>({width:10})})});
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("location",new URL("https://preview.invalid/"));
  vi.stubGlobal("window",stub());
  vi.stubGlobal("document",stub({baseURI:location.href,body:el(),createElement:el,querySelector:()=>({shadowRoot:el()})}));
  vi.stubGlobal("Worker",class {postMessage(){} terminate(){}});
  const controls=createControls({title:"Forge"});
  const editView=vi.fn((change:()=>void)=>change());
  const kit={controls,editView,scene:new Scene(),camera:new PerspectiveCamera(),head:new Vector3(0,1.6,0),
    sign:()=>new Sprite(),note(){},sound(){},audio:stub({context:stub()})} as unknown as WorldKit;
  localControls(kit);
  const f=new Forge(kit,await previewLevel("cabin"));
  // Keep the actual layout, load, placement checks and edit history. No GPU or mesh workers.
  vi.spyOn(f.blockout.planting.leaves,"prepare").mockResolvedValue(undefined);
  Object.assign((f as any).jobs,{run:async()=>[],prepare:prepareStroke,shore:async()=>undefined});
  Object.defineProperty(f,"inXR",{value:true});
  vi.spyOn(f,"roomLight").mockReturnValue(true);
  f.prefix="forge:preview:cabin:";
  expect(await f.build(false)).toBe(true);
  const back=vi.fn();
  const menu:BuildingTour=previewMenu(kit,f,back);
  const edit=async()=>{
    f.explore(false);
    const s=structuredClone(f.recipe().studio!);
    s.lights[0].power++;
    await f.change(s);
    return f.root;
  };
  return {f,menu,controls,edit,back,fetch,editView,kit,inn};
}

it("visits all three samples and returns by wrist with each edit and its Undo intact",async()=>{
  const {f,menu,controls,edit,back,fetch,editView}=await fixture();
  const original=f.root,house=await edit();
  expect(house).not.toBe(original);
  await expect(menu.openSample("../other" as never)).rejects.toThrow("Unknown");
  f.prefix="forge:";
  await expect(menu.openSample("lantern")).rejects.toThrow("standalone");
  f.prefix="forge:preview:cabin:";
  f.elevation.open=true;
  await expect(menu.openSample("lantern")).rejects.toThrow("Finish");
  f.elevation.open=false;
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockResolvedValueOnce(new Response("",{status:404}));
  await expect(menu.openSample("lantern")).rejects.toThrow("inn");
  expect(f.root).toBe(house);
  expect(editView).not.toHaveBeenCalled();
  const first=menu.openSample("lantern");
  await expect(menu.openSample("bunker")).rejects.toThrow("Wait");
  await first;
  expect(f.recipe().studio?.ranger?.actor?.name).toBe("Mara");
  expect(f.steps).toBe(0);
  const tavern=await edit();
  await menu.openSample("bunker");
  expect(menu.level).toBe("bunker");
  expect(controls.run("preview-tour")).toBe(true);
  await vi.waitFor(()=>expect(back).toHaveBeenCalledOnce(),{timeout:5000});
  expect(f.root).toBe(house);
  f.explore(false);
  await f.undo();
  expect(f.root).toBe(original);
  await menu.openSample("lantern");
  expect(f.root).toBe(tavern);
  expect(f.steps).toBe(1);
  await menu.returnToTour();
  f.explore(false);
  await f.redo();
  expect(f.root).toBe(house);
  vi.spyOn(f.displays,"apply").mockImplementationOnce(()=>{throw Error("Late display failure");});
  await expect(menu.openSample("lantern")).rejects.toThrow("Late display failure");
  expect(menu.level).toBe("lantern");
  expect(f.root).toBe(tavern);
  expect(f.steps).toBe(1);
  await menu.returnToTour();
  expect(f.root).toBe(house);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch).toHaveBeenCalledWith("./wayfarer.json",expect.objectContaining({mode:"same-origin",redirect:"error",credentials:"omit"}));
  expect(controls.run("fg-login")).toBe(false);
  expect(f.inXR).toBe(true);
},8000);

it("keeps independent Redo branches in the inn, cabin and guard room, including a terrain stroke",async()=>{
  const {f,menu,edit}=await fixture();
  const undoLight=async()=>{
    const before=f.root,after=await edit();
    expect(after).not.toBe(before);
    await f.undo();
    expect(f.root).toBe(before);
    expect(f.canRedo).toBe(true);
    return async()=>{
      f.explore(false);
      expect(f.root).toBe(before);
      expect(f.canRedo).toBe(true);
      await f.redo();
      expect(f.root).toBe(after);
      expect(f.canRedo).toBe(false);
    };
  };
  const cabin=await undoLight();
  expect(f.strokes).toBeGreaterThan(0);
  const count=f.strokes;
  await f.undo();
  expect(f.strokes).toBe(count-1);
  await menu.openSample("lantern");
  const inn=await undoLight();
  await menu.openSample("bunker");
  const guard=await undoLight();
  await menu.returnToTour();
  f.explore(false);
  expect(f.strokes).toBe(count-1);
  await f.redo();
  expect(f.strokes).toBe(count);
  await cabin();
  await menu.openSample("bunker");
  await guard();
  await menu.openSample("lantern");
  await inn();
},15000);

it("keeps a cabin edit made while awaiting the inn, and its Redo after an interrupted install",async()=>{
  const {f,menu,edit,fetch,inn,editView}=await fixture();
  const response=Promise.withResolvers<Response>();
  fetch.mockReturnValueOnce(response.promise);
  const pending=menu.openSample("lantern");
  const house=await edit();
  response.resolve(new Response(inn));
  await expect(pending).rejects.toThrow("world changed");
  expect(f.root).toBe(house);
  expect(editView).not.toHaveBeenCalled();
  await f.undo();
  const before=f.root;
  // This call runs after Forge clears history and changes storage prefix,
  // before it has installed the destination drawing.
  vi.spyOn(f.blockout,"apply").mockImplementationOnce(()=>{throw Error("Room installation failed");});
  await expect(menu.openSample("bunker")).rejects.toThrow("Room installation failed");
  expect(menu.busy).toBe(false);
  expect(menu.level).toBe("cabin");
  expect(f.prefix).toBe("forge:preview:cabin:");
  expect(f.root).toBe(before);
  expect(f.canRedo).toBe(true);
  await f.redo();
  expect(f.root).toBe(house);
  await menu.openSample("bunker");
  expect(menu.level).toBe("bunker");
},12000);

it("uncovers the source after a slow preparation and refuses its late answer without losing Redo",async()=>{
  const {f,menu,kit,edit,editView,controls}=await fixture();
  const status=()=>controls.view().sections.find(s=>s.id==="my-worlds")?.note;
  const before=f.root,house=await edit();
  await f.undo();
  const preparing=Promise.withResolvers<void>(),answer=Promise.withResolvers<void>();
  vi.mocked(f.blockout.planting.leaves.prepare).mockImplementationOnce(()=>{
    preparing.resolve();
    return answer.promise;
  });
  const pass=new PreviewPass(kit.scene);
  f.previewPass=pass;
  vi.useFakeTimers({toFake:["setTimeout","clearTimeout"]});
  const pending=menu.openSample("bunker");
  await preparing.promise;
  expect(status()).toBe("Opening Bunker…");
  expect(pass.fade.covered).toBe(true);
  await vi.advanceTimersByTimeAsync(15000);
  expect(pass.fade.covered).toBe(true);
  await vi.advanceTimersByTimeAsync(1000);
  expect(pass.fade.open).toBe(true);
  expect(status()).toContain("Keeping Lake house");
  expect(f.root).toBe(before);
  await expect(menu.returnToTour()).rejects.toThrow("Wait");
  answer.resolve();
  await expect(pending).rejects.toThrow("Kept the previous landscape");
  vi.useRealTimers();
  expect(editView).not.toHaveBeenCalled();
  expect(status()).toContain("kept in this browser only");
  expect(menu.busy).toBe(false);
  expect(menu.level).toBe("cabin");
  expect(f.prefix).toBe("forge:preview:cabin:");
  expect(f.canRedo).toBe(true);
  await f.redo();
  expect(f.root).toBe(house);
},12000);
