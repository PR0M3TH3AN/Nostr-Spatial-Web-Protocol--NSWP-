import {expect,it} from "vitest";
import {effectLines,effectOrder} from "../src/x10-effects-test.js";

it("compares lighting to the same flame and honors reduced motion",()=>{
  expect(effectOrder(false).flat()).not.toContain("flash");
  expect(effectOrder(false).flat()).not.toContain("flame");
  expect(effectOrder(true)[0]).toEqual(expect.arrayContaining(["normal","dry","steam","hard","unlit","flash","flame"]));
  expect(effectOrder(true)[1]).toEqual(["pane","flat","pane","openings","pane","broken","pane"]);
  const turns=effectOrder(true).flat().map(name=>{
    const ms=({dry:9,flame:15,flash:25,broken:28,pane:20} as Record<string,number>)[name]??10;
    return {name,seconds:ms/10,frames:100,longestMs:ms*2,gpuMs:null,MHz:null,readings:0,cpuMs:null,draws:null,triangles:null,programs:null};
  });
  expect(effectLines(turns)).toHaveLength(9);
  expect(effectLines(turns)).toContain("Wet floor · +1.0 ms · worst 20 vs 18 ms");
  expect(effectLines(turns)).toContain("Light + shadows · +10.0 ms · worst 50 vs 30 ms");
  expect(effectLines(turns)).toContain("Breaking glass · +8.0 ms · worst 56 vs 40 ms");
  expect(effectLines(turns.filter(t=>t.name==="flash"))).toEqual([]);
});
