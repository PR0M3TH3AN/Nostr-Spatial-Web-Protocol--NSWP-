import {afterAll,expect,it,vi} from "vitest";
import {made} from "./workshop-page.js";
import {madeOf,placedOf,stateOf} from "../src/drafts.js";
import {clearVans,FORMAT_WAITING} from "../src/van-placement.js";
import {recipeText} from "../src/voxel/recipe.js";

vi.hoisted(()=>{
  vi.stubGlobal("__readSurveyVan",true);
  vi.stubGlobal("__surveyVan",true);
});
afterAll(()=>vi.unstubAllGlobals());

async function reopened(){
  const t=made();
  t.page.ground=()=>0;
  expect(await t.run("van",{id:"first",do:"place",x:0,z:0,yaw:45})).toMatchObject({ok:true});
  t.open(JSON.parse(recipeText(t.page.recipe())));
  return t;
}

it("reports the turned van under a small ground query on reopening",async()=>{
  const t=await reopened();
  for(const [x,z,free] of [[0,0,false],[1.3,1.3,false],[1.3,-1.3,true]] as const){
    expect(clearVans(t.state().vans,x,0,z,1.7)).toBe(free);
    expect.soft(await t.run("ground",{x,z,w:.2,d:.2})).toMatchObject({
      ok:true,free,inTheWay:free?[]:[{kind:"van",number:1}]
    });
  }
});

it("checks both axes of a turned query and returns current van numbers",async()=>{
  const t=await reopened(),strip={x:1.3,z:-1.3,w:2,d:.2};
  expect(await t.run("ground",{...strip,turn:45})).toMatchObject({free:true,inTheWay:[]});
  expect(await t.run("ground",{...strip,turn:-45})).toMatchObject({free:false,inTheWay:[{kind:"van",number:1}]});
  expect(await t.run("van",{id:"next",do:"place",x:8,z:0})).toMatchObject({ok:true});
  const query={x:4,z:0,w:10,d:.1};
  expect(await t.run("ground",query)).toMatchObject({free:false,inTheWay:[{kind:"van",number:1},{kind:"van",number:2}]});
  expect(await t.run("look",{x:8,z:0,kinds:["van"],skip:1})).toMatchObject({pieces:[{kind:"van",number:1}]});
  expect(await t.run("look",{x:8,z:0,kinds:["wall"]})).toMatchObject({pieces:[]});
  t.undo();
  expect(await t.run("ground",{x:8,z:0,w:.1,d:.1})).toMatchObject({free:true,inTheWay:[]});
});

it("finds the same numbered van by its footprint in look and counts it in world",async()=>{
  const t=await reopened();
  expect.soft(await t.run("look",{x:1.3,z:1.3,within:0})).toMatchObject({pieces:[{kind:"van",number:1,away:0,yaw:45}]});
  expect(await t.run("look",{x:1.3,z:-1.3,within:0})).toMatchObject({pieces:[]});
  expect(await t.run("world")).toMatchObject({holds:{vans:1}});
});

it("counts the van in both a draft and a saved drawing, including the plural",async()=>{
  const t=await reopened();
  for(const label of ["1 thing placed","2 things placed"]){
    const r=t.page.recipe(),s=stateOf("root",recipeText(r),FORMAT_WAITING)!;
    expect.soft([madeOf(s.strokes,s.placed),madeOf(r.edits.length,placedOf(r))]).toEqual([[label],[label]]);
    if(s.lists.vans.n===1)expect(await t.run("van",{id:"second",do:"place",x:8,z:0})).toMatchObject({ok:true});
  }
});
