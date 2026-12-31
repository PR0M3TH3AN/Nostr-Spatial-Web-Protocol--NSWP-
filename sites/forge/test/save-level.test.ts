import {expect,it,vi} from "vitest";
import {LevelMenu, levelId, levelRows} from "../src/save-level.js";
import {levelTarget} from "../src/level-link.js";
import type {Entry} from "../src/library.js";
import type {UiAction} from "nswp-sdk/ui";

const level={tag:"000001",name:"Bunker",note:"Your copy uses live light for now."};
const alice="a".repeat(64), bob="b".repeat(64);
function row(date=1,name="Bunker"):Entry {
  return {world:levelId(level.tag),root:"c".repeat(64),date,name,parent:null,seed:2,count:0,thumb:"A".repeat(192)};
}
function setup(){
  let owner:string|null=alice;
  const state:{rows:Entry[],online:boolean}={rows:[],online:true};
  const open=vi.fn(),login=vi.fn(),save=vi.fn(async()=>{
    const next=row();
    state.rows=[next];
    return {...next,event:"e".repeat(64)};
  });
  const menu=new LevelMenu(level,{who:()=>owner,login,redraw(){},read:async()=>({...state}),open,save});
  const actions:UiAction[]=menu.rows("my-worlds");
  const visible=()=>actions.filter(a=>!a.hidden?.());
  const press=async(id:string)=>visible().find(a=>a.id==="fg-level-"+id)!.act();
  const text=()=>visible().map(a=>typeof a.label==="function"?a.label():a.label).join(" ");
  return {menu,save,open,login,press,text,state,owner:(v:string|null)=>owner=v};
}
it("signs in in place, shows account and omissions before a separate confirmation",async()=>{
  const t=setup();t.owner(null);await t.menu.refresh();await t.press("save");
  expect(t.login).toHaveBeenCalledOnce();expect(t.save).not.toHaveBeenCalled();
  t.owner(alice);await t.menu.refresh();
  expect(t.text()).toContain("aaaaaa");expect(t.text()).toContain(level.note);
  await t.press("save");expect(t.save).not.toHaveBeenCalled();
  await t.press("confirm");expect(t.save).toHaveBeenCalledOnce();expect(t.text()).toContain("Saved");
});
it("double confirmation starts one save and changes to Edit",async()=>{
  const t=setup();await t.menu.refresh();await t.press("save");
  const confirm=t.menu.rows("my-worlds").find(a=>a.id==="fg-level-confirm")!;
  await Promise.all([confirm.act(),confirm.act()]);
  expect(t.save).toHaveBeenCalledOnce();expect(t.text()).toContain("Edit my Bunker");
});
it("second device resolves renamed copies by id and ignores unrelated titles, deleted worlds and other sources",()=>{
  const a=row(),b=row(),same={...row(),world:"a".repeat(24)},foreign={...row(),world:levelId("000002")};
  const newer={...a,name:"Renamed",date:5,root:"d".repeat(64)};
  expect(levelRows(level.tag,[same,b,foreign,a,newer],[{world:b.world,at:3,name:"Deleted"}])).toEqual([newer]);
  expect(levelTarget([newer],a)).toBeUndefined();
  expect(levelTarget([newer],newer)).toEqual(newer);
});
it("two offline devices show both with dates, requiring a choice",async()=>{
  const t=setup();t.state.rows=[row(86400000,"East"),row(1700000000000,"West")];
  await t.menu.refresh();expect(t.text()).toMatch(/East.*1970/);expect(t.text()).toMatch(/West.*2023/);
  expect(t.open).not.toHaveBeenCalled();await t.press("edit-1");
  expect(t.open).toHaveBeenCalledWith(alice,t.state.rows[1],true);
});
it("warns about stale local results and retains the original option",async()=>{
  const t=setup();t.state.online=false;t.state.rows=[row(1700000000000)];
  await t.menu.refresh();expect(t.text()).toMatch(/device.*2023/i);expect(t.text()).toContain("Open the original");
});
it("keeps a local-only save visibly distinct from a failed device write",async()=>{
  const t=setup();await t.menu.refresh();t.save.mockResolvedValueOnce(row() as never);
  await t.press("save");await t.press("confirm");expect(t.text()).toContain("Only on this device");
  await t.menu.refresh();t.save.mockRejectedValueOnce(Error("Storage full"));
  await t.press("save");await t.press("confirm");expect(t.text()).toMatch(/Not saved.*keep this page open/i);
});
it("old page rechecks for a copy created during review",async()=>{
  const t=setup();await t.menu.refresh();await t.press("save");t.state.rows=[row()];
  await t.press("confirm");expect(t.save).not.toHaveBeenCalled();expect(t.text()).toContain("Edit my Bunker");
});
it("a visitor and a different account never inherit a pending press",async()=>{
  const t=setup();await t.menu.refresh();await t.press("save");t.owner(bob);
  await t.press("confirm");expect(t.save).not.toHaveBeenCalled();
  t.state.rows=[row()];await t.menu.refresh();const stale=t.menu.rows("my-worlds").find(a=>a.id==="fg-level-edit-0")!;t.owner(null);await stale.act();
  expect(t.open).not.toHaveBeenCalled();expect(t.text()).not.toContain("Edit my");
});
it("requires a dated choice if a second copy appears after the door was drawn",()=>{
  const a=row(),b=row(5);
  const target={world:a.world,root:a.root,tag:level.tag,chosen:false};
  expect(levelTarget([a,b],target)).toBeUndefined();
  target.chosen=true;
  expect(levelTarget([a,b],target)).toBe(a);
});
