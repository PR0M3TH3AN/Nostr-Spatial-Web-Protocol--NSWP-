// Loaded only for a rehearsal. Search returns instructions for one checked step, never model data or library codes.
import { farScenery } from "./far-switch.js";
import { sceneryTool } from "./far-workshop.js";
import { baseColor } from "./appearance-tools.js";
import { slots } from "./environment.js";
import { treeGenWrite } from "./tree-tools.js";
import { original, collections, pumpCollection, type Collection } from "./catalog.js";
import { starterMaterials } from "./finish-presets.js";
import { shelf, type Material } from "./material-library.js";
import { bursts, preset, site, sounds, types, type Site } from "./fx-data.js";
import { voices } from "./wind-settings.js";
import { flora, isLow, species, type Species } from "./flora.js";
import { designHeight, models, title, isSlot } from "./tree-design.js";
import { assetId, bodyBounds, modelTriangles } from "./studio-assets.js";
import { decodeDraft, draftKey, lantern, type Model } from "./studio-model.js";
import { nameOf } from "./studio-names.js";
import type { Studio } from "./voxel/studio.js";
import type { Content } from "./workshop-names.js";
import { counter, hearth, flue, table, eaves } from "./agent-tavern.js";
import { roomFittings } from "./new-kinds.js";
import { seat, stone } from "./agent-camp.js";

export const categories = ["library", "studio", "plant", "effect", "sound", "material"] as const;
type Category = typeof categories[number];
type Size = { w?: number; h?: number; d?: number; range?: number } | "world";
type Asset = {
  asset: string; category: Category; name: string; description: string; size: Size; cost: Content;
  needs: string[]; takes: string[]; local?: boolean; requires?: string;
};
type Source = { model: Model; hash: string } | { species: Species; design?: number } | { effect: Site } |
  { material: Material } | { kit: Collection } | { setting: "atmosphere" | "climate" | "sounds"; value: object } | { wind: keyof typeof voices; voice: string } |
  { tool: "bartender" | "light" | "clear" | "sky" | "far-scenery" };
export type Choice = { info: Asset; source: Source };
const length = (v: number) => v / 1000;
const size = ({ w, h, d }: { w: number; h: number; d: number }) => ({ w: length(w), h: length(h), d: length(d) });
const at = ["x", "z"], position = [...at, "y"], light = [...position, "power", "range", "color", "shadow"];
const bytes = (v: object) => new TextEncoder().encode(JSON.stringify(v)).length;
const fixture: Record<Site["kind"], string> = {
  Crate: "A movable wooden box.", Cable: "A hanging rope extending three metres to the right.",
  Gate: "A sliding door on a switch.", Lift: "A moving platform.", Sound: "Sound at this spot during play.",
  Lamp: "One downward spotlight with an optional cached shadow.", Mask: "Keep particles outside a box.",
  Probe: "A local reflection for polished surfaces.", Glass: "A pane using the world's glass.",
  Valve: "A wheel to turn.", Gust: "A moving gust of wind.",
  Emitter: "Particles from one spot.", Paint: "A patch of fire on the ground.",
};

function effect(asset: string, name: string, e: Site, description: string, studio: Studio): Choice {
  const sound = e.kind === "Sound", lamp = e.kind === "Lamp", loop = e.kind === "Emitter" || e.kind === "Paint";
  const style = studio.paint?.effects?.recipes?.[e.burst] ?? preset(e.burst);
  const cost = { effects: 1, ...(sound ? { voices: Number(e.cue !== "Silent") } : {}),
    ...(loop ? { particlesPerSecond: style.rate, ...(e.burst === "Fire" ? { sharedFireLights: 1 } : {}) } : {}),
    ...(lamp ? { lights: 1, shadows: studio.paint?.effects?.light?.shadow ?? 1 } : {}),
    ...(e.kind === "Probe" ? { cubeFaces: 6 } : {}), ...(e.kind === "Crate" ? { bodies: 1 } : {}) };
  const takes = [...(lamp ? light : position), "channel", ...(sound ? ["gain", "mode"] : e.kind === "Emitter" ? ["mode"] : []),
    ...(loop && e.burst === "Fire" ? ["firelight"] : []), ...(!sound && !lamp ? ["turn", "w", "h", "d"] : [])];
  return { info: { asset, name, category: sound ? "sound" : "effect", description, size: size(e), cost, needs: at, takes }, source: { effect: e } };
}
function thing(asset: string, name: string, model: Model, description: string, local = false): Choice {
  return { info: { asset, category: local ? "studio" : "library", name, description, size: size(bodyBounds(model, 100)), local,
    cost: { triangles: modelTriangles(model), drawsPerTier: new Set(model.parts.map(p => p.finish)).size, copies: 1 },
    needs: at, takes: [...position, "turn", "size", "solid"] }, source: { model, hash: assetId(model) } };
}
function plant(asset: string, name: string, kind: Species, h: number, description: string, design?: number): Choice {
  return { info: { asset, category: "plant", name, description, size: { h },
    cost: { [isLow(kind) ? "lowPlants" : "trees"]: 1, ...(design === undefined ? {} : { individualDesigns: 1 }) },
    ...(design !== undefined && !treeGenWrite ? { requires: "--tree-gen" } : {}),
    needs: at, takes: [...at, "size"] }, source: { species: kind, design } };
}
function designAt(i: number) {
  const [name, family] = models[i], tree = family === "tree";
  return plant("design:" + i, name, tree ? "treeA" : "plantA", designHeight(i) / (tree ? 10 : 100),
    "Individual " + family + " from the plant library.", i);
}
const tools: Choice[] = [
  ...(farScenery ? [sceneryTool] : []),
  { info: { asset: "bartender", name: "Bartender", category: "library",
    description: "An innkeeper and a beacon quest. Set both plaques at height y. Light the beacon on 2 and grant the reward on 3. Reserve 1–4 and 16.",
    size: { w:1.18, h:1.9 }, cost: { actors:1, signs:2, rules:8 }, needs: [...at,"y","beaconX","beaconZ"],
    takes: [...position,"beaconX","beaconZ","speaker","text","task"] }, source: { tool: "bartender" } },
  { info: { asset: "light", name: "Light", category: "effect", description: "A local light. Ask for shadow to use the one spotlight if free.",
    size: { range: 8 }, cost: { lights: 1, shadows: 0 }, needs: at, takes: light }, source: { tool: "light" } },
  { info: { asset: "clear", name: "Clear grass", category: "plant", description: "Remove grass in a circle. A clear stroke also excludes painted woodland there.",
    size: { range: 1 }, cost: { marks: 1 }, needs: at, takes: [...at, "radius"] }, source: { tool: "clear" } },
  { info: { asset: "sky", name: "Sky and hour", category: "effect", description: "Set hour (dusk about 18), clouds, weather or sun. Use color alone for a flat sky.",
    size: "world", cost: { sky: 1 }, needs: [], takes: ["color", "hour", "clouds", "haze", "sun", "fill", "azimuth", "shadows", "weather", "amount"] }, source: { tool: "sky" } },
];

// Keep a small text index. Full rows for individual designs are made only for the page asked for.
const designs = models.map(([name, family], i) => ("design:" + i + " " + name + " " + family + " plant").toLowerCase());
const starters = starterMaterials();
export class AgentLibrary {
  private rows = new Map<string, Choice>();
  private world?: Studio;
  // Copy only the browser's checked Studio draft and material shelf for this disposable visit.
  private readonly materials: Material[];
  private readonly stock = [
    thing("library:eaves", "Slate eaves", eaves, "Sloped roof covering. At 400 percent it rises 1.68 m across 2.24 m, depth 2 m."),
    thing("library:chimney", "Chimney", flue, "A length of stone flue with coping. Stack above a hearth."),
    thing("library:table", "Trestle table", table, "A three-plank inn table. Place at 230 percent with benches either side."),
    thing("library:counter", "Oak counter", counter, "Panelled bar with a foot rail and a shelf. Use at 215 percent."),
    thing("library:hearth", "Stone fireplace", hearth, "Paired piers and a stone mantel. Use at 300 percent with a fire on the slab."),
    thing("library:rock", "River rock", stone, "A low, faceted stone for a fire ring."),
    thing("library:seat", "Oak seat", seat, "A wooden bench with a split seat and trestle legs."),
    thing("library:lantern", "Woodland lantern", lantern(), "A Studio lantern with an amber centre. Place a light beside it."),
  ];
  constructor(tour = false) {
    this.materials = tour ? [...starters] : [...starters, ...shelf()];
    if (tour) return; // Never read the visitor’s drafts or shelf for the guided example.
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = decodeDraft(raw);
        this.stock.push(thing("draft:" + assetId(draft), nameOf(draft) || "Studio draft", draft, "The local Studio draft at the start of this visit.", true));
      }
    } catch { /* A missing or damaged local draft cannot be placed. */ }
  }
  // The store and its extra Studio finishes arrive together in the fittings build.
  // Only a local module can supply these recipes. No URLs or draft ids from the caller.
  async furnish(breathe:()=>Promise<void>|undefined) {
    if (!roomFittings.open) return;
    let models: Record<string, () => Model>;
    try {
      models=(await import("./furniture-models.js" as string)).furnitureModels;
    } catch { return; } // A pre-join build has only the small local library.
    const names:Record<string,string>={table:"Oak table",chair:"Spindle chair",lamp:"Oil lamp",
      bookshelf:"Bookshelf",mug:"Mug and plate",firewood:"Firewood rack",bench:"Tavern bench",
      bar:"Oak bar",stool:"Bar stool",barrel:"Oak barrel",lantern:"Wall lantern",chandelier:"Iron chandelier",
      rug:"Woven rug",clock:"Clock",picture:"Picture",bunk:"Ship bunk",bed:"Bed",trunk:"Trunk",
      desk:"Workshop desk",crate:"Crate",stove:"Stove",coat:"Coat",bottles:"Bottles",tankard:"Tankard",sign:"Hanging sign",trestle:"Long trestle"};
    for(const [id,title] of Object.entries(names)){
      if(!Object.hasOwn(models,id))continue;
      await breathe();
      const model=models[id]();
      this.stock.push(thing("store:"+id,title,model,"Store furniture at full size. Place y at the foot."));
    }
  }
  // Draft, trial build and landing normally use the same two fixed sets.
  // Keep this tiny cache local to the rehearsal and the checked stock.
  private readonly sets=new Map<string,{model:Model;hash:string}>();
  // Keep repeated furniture movable. Fixed sets may share one Studio version
  // and a single box for collision and room light. Only stock recipes qualify.
  arrangement(items:{asset:string;x:number;y:number;z:number}[]){
    const key=JSON.stringify(items),known=this.sets.get(key);
    if(known)return known;
    const model:Model={version:1,next:1,parts:[]};
    for(const {asset,x,y,z} of items){
      const row=this.stock.find(p=>p.info.asset===asset);
      if(!asset.startsWith("store:")||!row||!("model" in row.source))throw Error("Choose a store piece from search.");
      const stock=row.source.model;
      if(stock.glaze){
        if(model.glaze&&JSON.stringify(model.glaze)!==JSON.stringify(stock.glaze))throw Error("Keep different glazes in separate models.");
        model.glaze=stock.glaze;
      }
      const base=model.next-1;
      for(const p of stock.parts){
        model.parts.push({...p,id:base+p.id,...(p.path?{path:p.path.map(v=>v+base)}:{}),
          x:p.x+Math.round(x*1000),y:p.y+Math.round(y*1000),z:p.z+Math.round(z*1000)});
      }
      model.next+=stock.next-1;
    }
    const checked=decodeDraft(JSON.stringify(model));
    const result={model:checked,hash:assetId(checked)};
    if(this.sets.size>=4)this.sets.clear();
    this.sets.set(key,result);
    return result;
  }
  get storeIds(){return this.stock.map(row=>row.info.asset).filter(key=>key.startsWith("store:"));}
  private refresh(s: Studio) {
    if (this.world === s) return;
    this.rows.clear();
    const add = (choice: Choice) => this.rows.set(choice.info.asset, choice);
    for (const a of [...this.stock, ...tools]) add(a);
    for (const { hash, model, poses } of s.models ?? []) {
      add(thing("studio:" + hash, nameOf(model) || model.parts[0].name, model, "Studio model here with " + poses.length + " copies.", true));
    }
    for (const kit of [...collections, pumpCollection]) {
      add({ info: { asset: "kit:" + kit.name, category: "library", name: kit.name,
        description: "Replace the world's paint with this kit, including its plant and effect styles.",
        size: "world", cost: { paintBytes: kit.paint === original ? 0 : bytes(kit.paint) }, needs: [], takes: [] }, source: { kit } });
      for (const setting of ["atmosphere", "climate", "sounds"] as const) {
        const value = kit[setting];
        if (!value) continue;
        const label = setting === "atmosphere" ? "sky" : setting === "sounds" ? "wind sounds" : kit.climate!.kind;
        add({ info: { asset: setting + ":" + kit.name, category: setting === "sounds" ? "sound" : "effect",
          name: kit.name + " " + label, description: "Use only this kit’s " + label + " for the whole world.",
          size: "world", cost: { bytes: bytes(value) }, needs: [], takes: [] }, source: { setting, value } });
      }
    }
    const swatch = (asset: string, material: Material, local = false) => {
      add({ info: { asset, category: "material", name: material.name, local,
        description: "Apply to one shared finish. Every surface using that slot changes.",
        size: "world", cost: { layers: material.layer.layers?.length ?? 1, bytes: bytes(material.layer) },
        needs: ["slot"], takes: ["slot"] }, source: { material } });
    }
    for (const [i, material] of this.materials.entries()) swatch("material:" + i, material, i >= starters.length);
    const p = s.paint ?? original;
    for (const slot of slots) {
      const layer = { ...p.finishes?.[slot], color: baseColor(p, slot) };
      swatch("finish:" + slot, { name: "Current " + slot, layer, tile: p.tile });
    }
    for (const k of species) {
      const f = flora[k], form = s.paint?.garden?.[k];
      if (isSlot(k) && !form) continue;
      add(plant("plant:" + k, isSlot(k) ? title(k, form) : f.name, k, f.height * f.real * (form?.height ?? 100) / 10000,
        (f.low ? "Low plant" : "Tree") + " using the world's " + k + " design."));
    }
    const stamp = p.effects?.stamp;
    if (stamp) add(effect("stamp", "Current " + stamp.kind, stamp, "The effect stamp in the current kit.", s));
    for (const k of types) {
      const e = site(k);
      if (k === "Paint") e.path = [[0,0,0]];
      add(effect("effect:" + k, k, e, fixture[k], s));
    }
    for (const burst of bursts) add(effect("effect:" + burst, burst, { ...site("Emitter"), burst },
      burst === "Fire" ? "Flames with embers, smoke and shared flickering firelight." : burst + " in a continuous loop.", s));
    for (const cue of sounds) add(effect("sound:" + cue, cue, { ...site("Sound"), cue, channel: 0 },
      cue === "Silent" ? "Silent sound marker." : cue + " at this spot during play.", s));
    for (const group of Object.keys(voices) as (keyof typeof voices)[]) for (const voice of voices[group]) {
      add({ info: { asset: "wind:" + group + ":" + voice, category: "sound", name: voice, description: "Wind sound for " + group + ".",
        size: "world", cost: { voices: Number(voice !== "Off") }, needs: [], takes: [] }, source: { wind: group, voice } });
    }
    this.world = s;
  }
  find(s: Studio, key: string) {
    this.refresh(s);
    const i = Number(key.slice(7));
    if (Number.isInteger(i) && i >= 0 && i < models.length && key === "design:" + i) return designAt(i);
    const row = this.rows.get(key);
    if (!row) throw Error("No such asset here. Use search again.");
    return row;
  }
  search(s: Studio, input: Content) {
    this.refresh(s);
    const query = String(input.query ?? "").trim().toLowerCase(), words = query.split(/\s+/).filter(Boolean);
    const skip = Number(input.skip ?? 0), limit = Number(input.limit ?? 16), results: Content[] = [];
    const matches = (line: string) => words.every(w => line.includes(w));
    // A named item beats a passing mention in a description. Preserve catalogue order within each group.
    const groups: (Choice | number)[][] = [[], [], []];
    for (const row of this.rows.values()) {
      const a = row.info;
      if (input.category && a.category !== input.category) continue;
      const name = a.name.toLowerCase(), key = a.asset.toLowerCase(), title = key + " " + name + " " + a.category;
      if (query === name || query === key) groups[0].push(row);
      else if (matches(title)) groups[1].push(row);
      else if (matches(title + " " + a.description.toLowerCase())) groups[2].push(row);
    }
    if (!input.category || input.category === "plant") for (let i = 0; i < designs.length; i++) {
      if (!matches(designs[i])) continue;
      const exact = query && (query === models[i][0].toLowerCase() || query === "design:" + i);
      groups[exact ? 0 : 1].push(i);
    }
    let total = 0;
    for (const group of groups) {
      for (let i = Math.max(0, skip - total); i < group.length && results.length < limit; i++) {
        const row = group[i];
        const { local, name, ...fields } = (typeof row === "number" ? designAt(row) : row).info;
        results.push({ ...fields, ...(local ? { textFromWorld: name } : { name }) });
      }
      total += group.length;
    }
    const next = skip + results.length;
    return { ok: true, results: structuredClone(results), total, ...(next < total ? { next } : {}) };
  }
}
