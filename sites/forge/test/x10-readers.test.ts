import {afterEach,expect,it,vi} from "vitest";
import {tourReaders} from "../x10-door.mjs";

afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});

const ordinary={preview:false,runner:false,quest:false,speed:false,van:false};

it("ships both readers for every way to build a tour and keeps previews separate",()=>{
  for(const flag of ["runner","quest","speed"]){
    const flags={...ordinary,[flag]:true};
    expect(tourReaders(flags)).toEqual({tour:true,readSurveyVan:true});
    expect(tourReaders({...flags,preview:true})).toEqual({tour:false,readSurveyVan:false});
  }
  expect(tourReaders({...ordinary,van:true})).toEqual({tour:false,readSurveyVan:true});
});

async function page(quest:boolean){
  const {tour,readSurveyVan}=tourReaders({...ordinary,quest});
  vi.resetModules();
  for(const [key,value] of Object.entries({
    __questTour:tour,__forgeLibrary:false,__surveyVan:false,__readSurveyVan:readSurveyVan,__roomFittings:false,
    location:{pathname:"/",search:"?tour=guard",href:"https://forge.invalid/?tour=guard"},
  }))vi.stubGlobal(key,value);
  const {tourAt}=await import("../src/quest-tour.js");
  return tourAt(location);
}

it("has no Guard stop without the tour or Library",async()=>{
  expect(await page(false)).toBeUndefined();
  expect((await import("../src/studio-limits.js")).readVersions).toBe(8);
  expect((await import("../src/van-placement.js")).readVan).toBe(false);
});

it("a tour without the Library or van editor reads the whole Guard drawing",async()=>{
  for(const key of ["__forgeLibrary","__surveyVan","__readSurveyVan","__roomFittings"])vi.stubGlobal(key,true);
  const drawing=await (await import("../place-levels.js")).levelRecipe("guard");
  expect(drawing.studio!.models!.length).toBeGreaterThan(8);
  expect(drawing.studio!.vans).toHaveLength(1);
  const stop=await page(true);
  if(!stop||typeof stop==="string")throw Error("Missing Guard door");
  vi.stubGlobal("fetch",async(path:string)=>{
    expect(path).toBe("/tour-guard.json");
    return Response.json(drawing);
  });
  const {recipe}=await stop.load();
  expect(recipe.studio!.models).toEqual(drawing.studio!.models);
  expect(recipe.studio!.vans).toEqual(drawing.studio!.vans);
  expect((await import("../src/library-switch.js")).libraryEnabled).toBe(false);
  expect((await import("../src/studio-limits.js")).writeVersions).toBe(8);
  expect((await import("../src/van-placement.js")).writeVan).toBe(false);
});
