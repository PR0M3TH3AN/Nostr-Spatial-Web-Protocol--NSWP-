import {it,expect,vi} from "vitest";
const command={do:"place",kind:"room",set:{x:0,z:0,y:5,w:6,d:5,thickness:.2,
  cuts:[{on:"-Z",points:[[1,1],[2,1],[2,2],[1,2]],depth:-.1}],
  surfaces:[{on:"-Z",side:"in",finish:"cobble",color:"#778899"}]}};

it("keeps the normal workshop read only for new outlines",async()=>{
  const {made}=await import("./workshop-page.js");
  const t=made();
  expect((await t.build("niche",[command])).ok).toBe(false);
  expect(t.state().blocks).toHaveLength(0);
});

it("places a tinted niche with one agent job on a trial build",async()=>{
  vi.resetModules();
  const {faceCuts}=await import("../src/new-kinds.js");
  faceCuts.open=true;
  try{
    const {made}=await import("./workshop-page.js");
    const t=made();
    const result=await t.build("niche",[command]);
    expect(result.ok,result.error).toBe(true);
    expect(t.state().blocks[0]).toMatchObject({cuts:[{depth:-100}],skins:[{tint:0x778899}]});
    expect((await t.run("look",{x:0,z:0})).pieces).toMatchObject([{cuts:command.set.cuts}]);
    t.undo();expect(t.state().blocks).toHaveLength(0);
  }finally{faceCuts.open=false;vi.resetModules();}
});
