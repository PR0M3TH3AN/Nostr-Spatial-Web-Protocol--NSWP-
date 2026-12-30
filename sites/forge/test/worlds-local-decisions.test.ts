import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {memory} from "./device-memory.js";
import {largeStore} from "./device-large.js";
import {account,open} from "./worlds-page.js";

const small=memory(),large=largeStore(new Map(),true);
vi.stubGlobal("localStorage",small.store);
vi.stubGlobal("indexedDB",large.indexedDB);
vi.stubGlobal("IDBKeyRange",large.IDBKeyRange);
const {newRecipe,recipeText,stateRoot}=await import("../src/voxel/recipe.js");
const {id,Library,living,readShelf,thumbnail}=await import("../src/library.js");
const key="forge:library";
const list=()=>readShelf((large.raw.get(key) as string|undefined)??small.store.getItem(key));

beforeEach(()=>{
  small.raw.clear();large.raw.clear();account.reset();
  vi.spyOn(console,"warn").mockImplementation(()=>{});
});
afterEach(()=>vi.restoreAllMocks());

async function local(){
  const recipe=newRecipe(12);
  const info={world:id(),seed:recipe.seed,root:await stateRoot(recipe),count:0,parent:null,
    date:Date.now()-60000,name:"Harbor",thumb:thumbnail([])};
  await new Library(small.store,null).put(info,recipe);
  const page=await open(newRecipe(1),true);
  await page.until(()=>page.label("fg-tile-0"),2500);
  expect(page.label("fg-tile-0")).toContain("Harbor");
  await page.press("fg-tile-0");
  return {info,page};
}

it("keeps the revision a second tab saved after Delete opened until a second confirmation",async()=>{
  const {info,page}=await local();
  await page.press("fg-delete");
  const next=newRecipe(13);
  const newer={...info,root:await stateRoot(next),seed:next.seed,parent:info.root,date:Date.now()-1};
  const {device}=await import("../src/device.js");
  await new Library(device,null).put(newer,next);
  await page.press("fg-delete-yes");
  expect(living(list().rows,list().marks).map(r=>r.root)).toContain(newer.root);
  expect(page.label("fg-delete-ask")).toMatch(/changed.*anyway/i);
  await page.press("fg-delete-yes");
  expect(living(list().rows,list().marks)).toHaveLength(0);
  await page.press("fg-undelete");
  expect(living(list().rows,list().marks)).toHaveLength(2);
  expect(await device.body("forge:"+newer.root)).toBe(recipeText(next));
});

it("a full device during Undo leaves a retry, not an unrecorded restoration",async()=>{
  const {page}=await local();
  await page.press("fg-delete");
  await page.press("fg-delete-yes");
  expect(page.label("fg-undelete")).toContain("Harbor");
  const fail=vi.spyOn(small.store,"setItem").mockImplementation(()=>{throw new DOMException("full","QuotaExceededError");});
  const reject=vi.spyOn(large,"refuse").mockReturnValue(true);
  await page.press("fg-undelete");
  expect(list().marks[0].name).toBe("Harbor");
  expect(page.label("fg-undelete")).toContain("Harbor");
  expect(page.warned.at(-1)).toMatch(/device|storage/i);
  fail.mockRestore();reject.mockRestore();
  await page.press("fg-undelete");
  expect(list().marks[0].name).toBeNull();
  expect(page.label("fg-tile-0")).toContain("Harbor");
});

it("Delete after Undo still takes effect when the clock moves back",async()=>{
  const {page}=await local();
  await page.press("fg-delete");
  await page.press("fg-delete-yes");
  await page.press("fg-undelete");
  const restored=list().marks[0].at;
  vi.spyOn(Date,"now").mockReturnValue(restored-5000);
  await page.press("fg-tile-0");
  await page.press("fg-delete");
  await page.press("fg-delete-yes");
  expect(page.label("fg-undelete")).toContain("Harbor");
  expect(list().marks[0]).toMatchObject({name:"Harbor",at:restored+1});
});

it("keeps the renamed tile identifiable through confirmation, deletion and Undo without changing its saved name",async()=>{
  const {page}=await local();
  await page.press("fg-rename","Island");
  expect(page.label("fg-details")).toBe("Island");
  await page.press("fg-delete");
  expect(page.label("fg-delete-ask")).toContain("Island");
  expect(page.label("fg-delete-yes")).toContain("Island");
  await page.press("fg-delete-yes");
  expect(page.label("fg-undelete")).toContain("Island");
  await page.press("fg-undelete");
  expect(page.label("fg-tile-0")).toContain("Island");
  expect(list().rows[0].name).toBe("Harbor");
});

it("Open as a copy starts a separate world and Save keeps the original on the device",async()=>{
  const {info,page}=await local();
  expect(page.label("fg-copy")).toBe("Open as a copy");
  await page.press("fg-copy");
  expect(await page.until(()=>page.root()===info.root && page.f.keeping.said()?.name==="Harbor copy")).toBe(true);
  await page.press("fg-save");
  expect(await page.until(()=>list().rows.some(r=>r.name==="Harbor copy" && r.world!==info.world))).toBe(true);
  expect(list().rows.find(r=>r.world===info.world)).toMatchObject({root:info.root,name:"Harbor"});
});
