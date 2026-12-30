import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { roomFittings } from "../src/new-kinds.js";
import { previewLevel } from "../src/preview-levels.js";
import { packGuard } from "../src/speed-pack.js";
import { displayCages, readDisplay } from "../src/speed-exhibit.js";
import { furnitureTitle } from "../src/furniture-labels.js";

it("pins the guard furniture and rifle outside the editor recipe, preserving every original model", async()=>{
  const file=readFileSync(new URL("../rifle-trial/rifle.forge-model.json", import.meta.url),"utf8");
  const before=roomFittings.open;
  try {
    roomFittings.open=true;
    const source=await previewLevel("bunker");
    const original=JSON.stringify(source);
    const packed=packGuard(source,file);
    expect(JSON.stringify(source)).toBe(original);
    const bytes=new TextEncoder().encode(JSON.stringify(packed));
    const pin=createHash("sha256").update(bytes).digest("hex");
    await expect(readDisplay(bytes.buffer,"f".repeat(64))).rejects.toThrow("changed");
    const {recipe,assets}=await readDisplay(bytes.buffer,pin);
    expect(recipe.studio?.models).toBeUndefined();
    expect(assets.slice(0,-1)).toEqual(source.studio!.models);
    expect(assets.at(-1)?.poses[0]).toMatchObject({x:6500,z:6210});
    expect(assets.filter(a=>furnitureTitle(a.hash))).toHaveLength(5);
    expect(packed.cages.length).toBeGreaterThan(0);
    for(const [i,j,cage] of packed.cages) expect(displayCages.get(assets[i].model.parts[j])).toEqual(cage);
    vi.stubGlobal("__roomFittings",false);
    vi.stubGlobal("__speedTests",true);
    vi.resetModules();
    const {furniture,maxSide}=await import("../src/studio-limits.js");
    expect(furniture).toBe(false); expect(maxSide).toBe(600);
    const editor=await import("../src/speed-exhibit.js");
    const copy=await editor.readDisplay(bytes.buffer,pin);
    expect(copy.assets).toEqual(assets);
    expect(copy.recipe).toEqual(recipe);
    const {checked}=await import("../src/library.js");
    expect(()=>checked(source)).toThrow();
  } finally { roomFittings.open=before; vi.unstubAllGlobals(); vi.resetModules(); }
});
