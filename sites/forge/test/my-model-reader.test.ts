import {it,expect,vi} from "vitest";
import {memory} from "./device-memory.js";
import {account,signer} from "./worlds-page.js";
vi.hoisted(()=>{vi.stubGlobal("__myModels",false);vi.stubGlobal("__forgeLibrary",true);vi.stubGlobal("__roomFittings",false);});
const {ModelShelf,modelBatch,readModels}=await import("../src/my-models.js");
const {assetId}=await import("../src/studio-assets.js");
const {blank}=await import("../src/studio-tree.js");
const {FORMAT_WAITING}=await import("../src/far-switch.js");
const {commands}=await import("../src/workshop.js");

it("a reader can open larger drafts from a wider editor without rewriting them or losing the others",async()=>{
  const model=blank();model.parts[0].width=820;
  const card={name:"Wide top",model,rev:"a".repeat(24),hash:assetId(model),at:1};
  const saved=JSON.stringify({format:FORMAT_WAITING,cards:[card],gone:[],pending:[]});
  expect(readModels(saved).cards).toEqual([card]);
});
it("reads the account and the device with the writer off and signs nothing",async()=>{
  const model=blank(),hash=assetId(model);
  const card={name:"Box",model,rev:"b".repeat(24),hash,at:1};
  const {raw,store}=memory();vi.stubGlobal("localStorage",store);
  account.reset();signer.state="unlocked";
  const key="forge:user:"+signer.pubkey+":models:library";
  const original=JSON.stringify({format:FORMAT_WAITING,cards:[card],gone:[],pending:[]});
  raw.set(key,original);
  const other={...card,rev:"c".repeat(24),name:"A second box"};
  for(const b of await modelBatch({cards:[other],gone:[]}))account.write(b.slot,b.data);
  const s=new ModelShelf(signer.pubkey);
  await s.open();await s.refresh();
  expect(s.cards).toEqual([card,other]);
  await expect(s.change(card,undefined)).rejects.toThrow();
  expect(raw.get(key)).toBe(original);
  expect(account.signed).toHaveLength(0);
  expect(commands.some(c=>c.name==="add_model")).toBe(false);
});
