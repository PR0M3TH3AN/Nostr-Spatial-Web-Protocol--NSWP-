import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inventory, missingLines, review, switches, tools, models } from "../../../scripts/forge-left-out.mjs";
import ledger from "../pieces.json";

const src = () => new Map<string,string>([
  "workspace","tools","tool-icons","wrist","toolbar","effect-list","character-level-edit","character-level",
  "voxel/studio","blockout","studio-layout","studio-bench","studio-model","studio-shell","studio-select-commands",
  "mesh-panel","mesh-hands","mesh-bench","transform-handles","transform-toolbar","workshop",
  "store-shelf","library-models","library-list","character-level-data","figure-index",
  "furniture-models","furniture-market","furniture-village","furniture-tavern",
].map(name=>[name+".ts",readFileSync(new URL("../src/"+name+".ts",import.meta.url),"utf8")]));
const args = new Set(ledger.options);

describe("Forge release inventory",()=>{
  it("recognizes moved lines even in a different file and ignores removed lines",()=>{
    const patch = ["diff --git a/old b/new","--- a/old","+++ b/new","@@ -1 +1,3 @@",
      "-old();","+   joined();","+missing();","+","diff --git a/x b/x","+++ b/x","@@ -0,0 +1 @@","+another();"].join("\n");
    expect([...missingLines(patch,new Set(["joined();"]))]).toEqual([
      ["new",new Set(["missing();"])],["x",new Set(["another();"])]
    ]);
  });
  it("finds new switches, prerequisites and inverted defaults, ignoring commented examples",()=>{
    const build = `// process.argv.includes("--old")
      const a=process.argv.includes("--feature"), b=!process.argv.includes("--no-light"),
        c=process.argv.includes("--library-furniture");`;
    expect(switches(build,["--no-light","--library-furniture"])).toEqual(["--feature","--no-light","--library-furniture"]);
    expect(switches(build,["--feature"])).toEqual(["--library-furniture"]);
  });
  it("compares furniture sources to the independent card list and detects a missing card path",()=>{
    const files=src();
    files.set("furniture-models.ts",files.get("furniture-models.ts")!.replace("furnitureModels = {","furnitureModels = { missingChair,"));
    const gaps=models(files,args);
    expect(gaps).toContain("furniture:missingChair");
    expect(gaps).not.toContain("furniture:chair");
    files.set("library-list.ts","");
    expect(models(files,args)).toContain("furniture:chair");
  });
  it("checks both shared buttons, the arm dispatcher and the agent schema",()=>{
    const files=src();
    files.set("toolbar.ts",files.get("toolbar.ts")!.replace('button("Wall"', 'button("Unused"'));
    files.set("wrist.ts",files.get("wrist.ts")!.replace('name === "Light"', 'name === "Unused"'));
    files.set("workshop.ts",files.get("workshop.ts")!.replace('const kinds = ["room",','const kinds = ['));
    files.set("blockout.ts",files.get("blockout.ts")!.replace("type Tool = Brush",'type Tool = "unknown" | Brush'));
    const gaps=tools(files,args);
    expect(gaps.get("world:Wall")).toEqual(["mouse","touch"]);
    expect(gaps.get("world:Light")).toEqual(["headset"]);
    expect(gaps.get("world:Room")).toEqual(["agent"]);
    expect(gaps.get("world:Unknown")).toEqual(["mouse","touch","headset","agent"]);
  });
  it("rejects missing, expired, duplicate and stale rows and a newly missing way",()=>{
    const row={name:"Seat",gives:"Sit",who:"review",where:["tool:Seat"],missing:"agent",due:75};
    const found=new Map([["tool:Seat","agent"]]);
    expect(review([row],found,75)).toEqual([]);
    expect(review([],found,75)).toHaveLength(1);
    expect(review([row],found,76)).toHaveLength(1);
    expect(review([row,row],found,75)).toHaveLength(1);
    expect(review([row],new Map(),75)).toHaveLength(1);
    expect(review([row],new Map([["tool:Seat","touch, agent"]]),75)).toHaveLength(1);
    const branch={...row,where:["branch:x"]};
    expect(review([branch],new Map(),75,true)).toEqual([]);
    expect(review([branch],new Map(),76,true)).toHaveLength(1);
  });
  it("matches every release switch, model and tool in the ledger",async()=>{
    expect(review(ledger.pieces,await inventory(ledger.options),ledger.update,true)).toEqual([]);
  });
});
