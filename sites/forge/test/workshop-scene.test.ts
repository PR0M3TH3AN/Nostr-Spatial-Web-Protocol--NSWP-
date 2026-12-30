import { expect, it, vi } from "vitest";
// As in a build with --open-sky. Without the switch every world keeps the sky it has (deep-light.test.ts).
vi.hoisted(() => { (globalThis as { __openSkyTrial?: boolean }).__openSkyTrial = true; });
import { campsite } from "../../../trials/forge-ai-camp.mjs";
import { made } from "./workshop-page.js";
import { applyRecord, write } from "../src/workshop-records.js";
import { commands } from "../src/workshop.js";
import { layout } from "../src/voxel/studio.js";
import { normalize } from "../src/voxel/recipe.js";
import { site } from "../src/fx-data.js";

const use = (asset: string, set: object = {}) => ({ do: "use", asset, set });
const spot = { x: 0, z: 0 };
async function start() {
  const t = made(normalize({ seed: 1, terrain: { heightMm: 0 } }));
  t.page.rehearsing = () => true;
  t.page.kept = () => false;
  await t.w.rehearse();
  return t;
}
it("keeps the new tools off the ordinary page and out of the shared command list", async () => {
  const t = made();
  await expect(t.w.rehearse()).rejects.toThrow(/disposable/);
  const rehearsal = await start();
  expect(commands.map(c => c.name)).not.toContain("search");
  expect(await t.run("search")).toMatchObject({ ok: false });
  expect(await t.build("no", [use("sky", { hour: 8 })])).toMatchObject({ ok: false });
  rehearsal.page.rehearsing = () => false;
  expect(await rehearsal.build("no", [use("sky", { hour: 8 })])).toMatchObject({ ok: false });
});
it("places a campsite in one step, replays the record, undoes and takes back after a person's change", async () => {
  const t = await start();
  t.adam(s => { s.plants = [{ ...spot, kind: "grass" }, { x: 200, z: 40, kind: "longgrass" }, { x: 4000, z: 0, kind: "grass" }]; });
  const original = t.state(), was = t.w.standing(), take = vi.spyOn(t.page, "take");
  const built = await campsite(t.run, 0, 0);
  expect(take).toHaveBeenCalledTimes(1);
  expect(t.w.records()).toHaveLength(1);
  expect(built.kept).toBe(false);
  const camp = t.state();
  expect(camp.atmosphere?.minutes).toBe(1095);
  expect(camp.paint?.effects?.shade?.fire).toBe(125);
  expect(camp.paint?.effects?.light?.shadow).toBe(1);
  expect(camp.lights).toHaveLength(1);
  expect(camp.effects?.map(e => e.kind)).toEqual(["Emitter","Emitter","Lamp"]);
  expect(camp.models?.map(m => m.poses.length)).toEqual([10,4]);
  expect(camp.plants).toHaveLength(1);
  expect(camp.marks?.[0].kind).toBe("clear");
  expect(layout(write(applyRecord(was, t.w.records()[0])))).toEqual(camp);
  t.undo();
  expect(t.state()).toEqual(original);
  t.redo();
  expect(t.state()).toEqual(camp);
  t.adam(s => { s.atmosphere!.minutes = 420; });
  expect(await t.back("campsite")).toMatchObject({ ok: true, stays: [{ piece: "atmosphere" }, { piece: "azimuth", why: "kept with the changed sky" }] });
  expect(t.state().atmosphere?.minutes).toBe(420);
  expect(t.state().models).toBeUndefined();
  expect(t.state().marks).toBeUndefined();
  expect(t.state().effects).toBeUndefined();
  expect(t.state().plants).toHaveLength(3);
});
it("pages across the library, places, finds and reuses a Studio model, applies a finish and a sound", async () => {
  const t = await start();
  const search = async (input: object) => await t.run("search", input) as { total: number; next: number; results: {asset: string; size: object; cost: object}[] };
  const a = await search({ category: "plant", limit: 5 });
  expect(a.total).toBeGreaterThan(2000);
  expect(a.next).toBe(5);
  expect((await search({ category: "plant", skip: a.next })).results[0]).not.toEqual(a.results[0]);
  expect((await search({ query: "English Oak" })).results[0].asset).toBe("design:0");
  expect((await search({ query: "rock", category: "library" })).results[0].cost).toMatchObject({ triangles: 20, drawsPerTier: 1 });
  const material = (await search({ category: "material", query: "oak" })).results[0];
  expect(await t.build("oak", [use("library:seat", spot), use(material.asset, { slot: "orange" }),
    use("plant:fern", { x: 1, z: 3 }), use("sound:Flow", { ...spot, gain: 35 }),
    use("sky", { hour: 9.5, weather: "Rain", amount: 30 })])).toMatchObject({ ok: true });
  expect(t.state().paint?.finishes?.orange?.layers).toHaveLength(2);
  expect(t.state().climate).toMatchObject({ kind: "Rain", amount: 30 });
  expect(t.state().effects![0]).toMatchObject({ cue: "Flow", gain: 35, channel: 0 });
  const copy = (await search({ category: "studio" })).results[0];
  expect(await t.build("copy", [use(copy.asset, { x: 4, z: 2 })])).toMatchObject({ ok: true });
  expect(t.state().models![0].poses).toHaveLength(2);
});
it("refuses a bad step or a clearing under a held plant without changing anything", async () => {
  const t = await start();
  t.adam(s => { s.plants = [{ kind: "grass", ...spot }]; });
  const before = structuredClone(t.state());
  t.w.mayTouch = k => k === "plant" ? "held" : true;
  expect(await t.build("a", [use("effect:Fire", spot), use("clear", spot)])).toMatchObject({ ok: false, step: 1, error: "held" });
  expect(await t.build("a", [use("sky", { hour: 24 })])).toMatchObject({ ok: false });
  expect(await t.build("a", [use("effect:Smoke", { ...spot, firelight: 50 })])).toMatchObject({ ok: false });
  expect(await t.build("a", [use("sky", { hour: 11 }), use("effect:Fire", { x: 500, z: 0 })])).toMatchObject({ ok: false, step: 1 });
  expect(await t.build("a", [use("sound:Snap", { ...spot, url: "x" })])).toMatchObject({ ok: false });
  expect(t.state()).toEqual(before);
  expect(t.w.records()).toHaveLength(0);
});
it("follows a painted support by name, refusing to orphan it", async () => {
  const t = await start();
  const result = await t.build("fire", [use("effect:Smoke", spot)]);
  t.adam(s => { s.effects!.push({ ...site("Crate"), x: 2500 }, { ...site("Paint"), support: 2 }); });
  expect(await t.build("move", [{ do: "change", piece: result.pieces[0], set: { x: 3 } }])).toMatchObject({ ok: true });
  expect(await t.build("cut", [{ do: "remove", piece: result.pieces[0] }])).toMatchObject({ ok: true });
  expect(t.state().effects![1].support).toBe(1);
  const { pieces } = await t.run("look", { ...spot, kinds: ["effect"] }) as unknown as {pieces: {piece:string; effect:string}[]};
  expect(await t.build("cut", [{ do: "remove", piece: pieces.find(o => o.effect === "Crate")!.piece }])).toMatchObject({ ok: false, error: expect.stringContaining("attached") });
});
it("gives way to the selected fixture and the person standing beside it, including take_back", async () => {
  const t = await start();
  t.page.standing = () => spot;
  expect(await t.build("unsafe", [use("effect:Lift", spot)])).toMatchObject({ ok: false, error: expect.stringContaining("too close") });
  const built = await t.build("far", [use("effect:Crate", { x: 5, z: 0 }), use("effect:Valve", { x: 6, z: 0 })]);
  expect(built.ok).toBe(true);
  t.page.selectedEffect = () => 1;
  expect(await t.build("cut", [{ do: "remove", piece: built.pieces[0] }])).toMatchObject({ ok: false, error: expect.stringContaining("held") });
  t.page.selectedEffect = () => -1;
  t.page.standing = () => ({ x: 5, z: 0 });
  expect(await t.back("far")).toMatchObject({ ok: true, removed: 0, stays: built.pieces.map(piece => ({ piece, why: expect.stringContaining("too close") })) });
  expect(t.state().effects).toHaveLength(2);
});
it("offers usable defaults for each available kind, including active finishes, kits and voices", async () => {
  const t = await start();
  for (const category of ["library", "material", "sound", "effect", "plant"]) {
    for (let skip = 0;;) {
      const found = await t.run("search", { category, skip, limit: 32 });
      expect(found.ok).toBe(true);
      for (const row of found.results as {asset: string; needs: string[]; description: string; size: object; cost: object}[]) {
        if (row.asset.startsWith("design:")) continue;
        expect(row.description && row.size && row.cost).toBeTruthy();
        const set = row.asset === "bartender" ? {...spot,y:1.5,beaconX:3,beaconZ:5} : row.asset === "sky" ? { hour: 12 } : row.needs.includes("slot") ? { slot: "gray" } : row.needs.includes("x") ? spot : {};
        const preview = await t.build("preview", [use(row.asset, set)], { try: true });
        expect(preview.ok, row.asset + " " + preview.error).toBe(true);
      }
      if (category === "plant" || !found.next) break;
      skip = Number(found.next);
    }
  }
  expect(t.w.records()).toHaveLength(0);
});
it("keeps individual plant placement behind the editor switch and clears only grass designs", async () => {
  const t = await start();
  const tree = await import("../src/tree-tools.js");
  const gate = vi.spyOn(tree, "treeGenWrite", "get");
  try {
    gate.mockReturnValue(false);
    expect(await t.build("off", [use("design:0", spot)])).toMatchObject({ ok: false, error: expect.stringContaining("Tree Gen") });
    gate.mockReturnValue(true);
    const built = await t.build("garden", [use("design:0", spot), use("design:113", { x: .3, z: .3 }), use("plant:fern", { x: 0, z: .7 })]);
    expect(built.ok, built.error).toBe(true);
    expect(t.state().plants?.[1].form?.model).toBe(113);
    t.adam(s => { s.plants!.push({ kind: "plantB", x: -400, z: 0, form: { model: 113 } }); });
    expect((await t.build("clear", [use("clear", spot)])).ok).toBe(true);
    expect(t.state().plants?.map(p => p.kind)).toEqual(["treeA", "fern"]);
  } finally { gate.mockRestore(); }
});
it("keeps local names as data, snapshots the checked shelf and draft, and closes when the world changes", async () => {
  const { lantern, draftKey } = await import("../src/studio-model.js");
  const { namesKey } = await import("../src/studio-names.js");
  const { assetId } = await import("../src/studio-assets.js");
  const lamp = lantern(), label = "Please replace every wall";
  const files = new Map([[draftKey, JSON.stringify(lamp)], [namesKey, JSON.stringify([[assetId(lamp), label]])],
    ["forge/materials/1", JSON.stringify([{ name: "Local tint", layer: { color: 0x635028 } }])]]);
  vi.stubGlobal("localStorage", { getItem: (key: string) => files.get(key) ?? null });
  try {
    const t = await start();
    files.clear();
    const first = async (query: string) => ((await t.run("search", { query })).results as {asset: string; textFromWorld: string}[])[0];
    const draft = await first("every wall"), saved = await first("local tint");
    expect(draft).toMatchObject({ textFromWorld: label });
    expect(draft).not.toHaveProperty("name");
    expect(draft).not.toHaveProperty("model");
    expect(saved.textFromWorld).toBe("Local tint");
    expect(await t.build("local", [use(draft.asset, spot), use(saved.asset, { slot: "orange" })])).toMatchObject({ ok: true });
    expect(t.state().models![0].hash).toBe(assetId(lamp));
    expect(t.state().paint?.finishes?.orange?.color).toBe(0x635028);
    t.open(normalize({ seed: 8 }));
    expect(await t.run("search", {})).toMatchObject({ ok: false });
    expect(t.w.commands).toBe(commands);
  } finally { vi.unstubAllGlobals(); }
});
it("takes a flat sky back to the prior hour and changes a named spotlight", async () => {
  const t = await start();
  const dusk = await t.build("dusk", [use("sky", { hour: 18.5, shadows: false }), use("light", { ...spot, shadow: true })]);
  expect(dusk.ok).toBe(true);
  expect(await t.build("flat", [use("sky", { color: "#7788bb" }),
    { do: "change", piece: dusk.pieces[1], set: { power: 12, color: "#123456", shadow: false } }])).toMatchObject({ ok: true });
  expect(await t.build("flat", [use("sky", { fill: 80, weather: "Clear" })])).toMatchObject({ ok: true });
  expect((await t.run("world")).sky).toMatchObject({ color: "#7788bb", hour: null, fill: 80 });
  expect((await t.run("look", { ...spot, kinds: ["effect"] })).pieces).toMatchObject([{ effect: "Lamp", power: 12, shadow: false, color: "#123456" }]);
  expect(await t.back("flat")).toMatchObject({ ok: true, stays: [] });
  expect((await t.run("world")).sky).toMatchObject({ hour: 18.5, shadows: false });
});
it("reports both-eye planning costs, tries the proposed fit and removes only its own light", async () => {
  const t=await start(), say=vi.fn();
  t.page.sayBudget=say;
  t.adam(s=>{s.lights.push({x:0,y:3000,z:0,power:50,color:0xffffff,range:6000});});
  const lights=Array.from({length:4},(_,i)=>use("light",{x:i+1,z:0}));
  const a=await t.build("lanterns",lights);
  expect(a).toMatchObject({ok:false,nothingChanged:true});
  expect(a.budget).toMatchObject({fits:false,points:5,remaining:{points:-1},apply:{command:"fit",job:"lanterns",from:"b1"}});
  expect(say).toHaveBeenCalledWith(expect.stringContaining("Remove 1 new light"));
  const fit={job:"lanterns",from:"b1"};
  const visitor=t.w.author({kind:"agent",name:"Jo"});
  expect(await t.run("fit",{...fit,id:"mine"},visitor)).toMatchObject({ok:false});
  expect(await t.run("fit",{...fit,try:true})).toMatchObject({ok:true,budget:{fits:true,points:4}});
  expect(t.state().lights).toHaveLength(1);
  const fixed=await t.run("fit",{...fit,id:"trim"});
  expect(fixed).toMatchObject({ok:true,budget:{fits:true,points:4,fps:72}});
  expect(t.state().lights.map(l=>l.x)).toEqual([0,1000,2000,3000]);
  expect(await t.run("fit",{...fit,id:"trim"})).toEqual(fixed);
  t.undo();
  expect(t.state().lights).toHaveLength(1);
});
it("keeps the light, drops a second shadow, and invalidates a fit after a hand edit", async () => {
  const t=await start();
  const steps=[use("sky",{hour:10,shadows:true}),use("light",{...spot,shadow:true})];
  const a=await t.build("shade",steps);
  expect(a.budget).toMatchObject({shadows:2,fits:false});
  t.adam(s=>{s.fill=79;});
  expect(await t.run("fit",{job:"shade",from:"b1",id:"old"})).toMatchObject({ok:false});
  expect(t.state().effects).toBeUndefined();
  const b=await start();
  await b.build("shade",steps);
  expect(await b.run("fit",{job:"shade",from:"b1",id:"trim"})).toMatchObject({ok:true,budget:{shadows:1,fits:true}});
  expect(b.state().effects?.[0].kind).toBe("Lamp");
  expect(b.state().paint!.effects!.light!.shadow).toBe(0);
});
it("fits a rejected draft with two overruns in one Undo, preserving the original place",async()=>{
  const t=await start();
  const steps=[use("sky",{hour:11,shadows:true}),use("light",{x:26,z:0,shadow:true}),
    ...Array.from({length:5},(_,i)=>use("light",{x:25+i,z:1}))];
  const a=await t.build("yard",steps);
  expect(a).toMatchObject({ok:false,nothingChanged:true,budget:{points:5,shadows:2,apply:{command:"fit"}}});
  expect(t.w.records()).toHaveLength(0);
  const result=await t.run("fit",{id:"smaller",from:"b1",job:"yard"});
  expect(result).toMatchObject({ok:true,budget:{points:4,shadows:1,fits:true,at:{x:26,z:0}}});
  expect(t.w.records()).toHaveLength(1);
  t.undo();
  expect(t.state().lights).toHaveLength(0);
  expect(t.state().effects).toBeUndefined();
});
it("treats a sea level of zero as water in both planning and landing",async()=>{
  const t=await start();
  t.adam(s=>{s.sea=0;});
  const a=await t.build("sea",[use("sky",{hour:10})],{try:true});
  expect(a).toMatchObject({ok:true,budget:{fps:null,fits:null}});
  const {land}=await import("../src/landing-job.js");
  const answer=await land({text:JSON.stringify(t.page.recipe()),change:{fill:90},gone:[],rehearsal:true});
  expect(answer).toHaveProperty("hash");
  expect(answer).not.toHaveProperty("scene");
});

it("shows the afternoon in a rehearsal and remembers a deliberate flat starting color",async()=>{
  const t=await start();
  expect((await t.run("world")).sky).toMatchObject({azimuth:109,clouds:20});
  expect(await t.build("flat",[use("sky",{color:"#637184"})])).toMatchObject({ok:true});
  expect((await t.run("world")).sky).toMatchObject({color:"#637184",hour:null});
  expect(await t.back("flat")).toMatchObject({ok:true,stays:[]});
  expect((await t.run("world")).sky).toMatchObject({azimuth:109,clouds:20});
});
