// What holds for the Library on the wrist and its keys holds with the Build tab as well.
import {vi} from "vitest";
vi.hoisted(()=>{vi.stubGlobal("__buildMode",true);});
import "./library-panel.test.js";
import "./library-keys.test.js";
import {afterEach,expect,it} from "vitest";
import {chooseMode} from "../src/build-mode.js";
import {wrist} from "./library-wrist.js";
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});

it("opens the Library from Build's tools on the arm, and the tool is still there afterwards",async()=>{
  const {f,select,targets}=wrist();
  Object.defineProperty(f.view,"active",{value:true,writable:true,configurable:true});
  chooseMode(f,"Build");f.setMode("off","wall");f.wrist.home();
  expect(f.blockout.building).toBe(true);
  await select("Library");
  await vi.waitFor(()=>expect(f.library?.active).toBe(true));
  expect(targets().some(b=>b.label==="Models")).toBe(true);
  await select("All tools");
  expect([f.library!.active,f.blockout.building,f.blockout.tool]).toEqual([false,true,"wall"]);
  expect(targets().some(b=>b.label==="Doors & windows")).toBe(true);
});
