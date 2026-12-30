import {pumpCollection} from "./catalog.js";
import {streets} from "./road-data.js";
import {oakStyle,oakStyles} from "./growth.js";
import {flora,species} from "./flora.js";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import {woodlandSounds,voices} from "./wind-settings.js";
import {mineralColors,highland} from "./geology.js";
import { particleEditor } from "./particle-switch.js";
import { editedEffects } from "./fx-data.js";
import { withOwn } from "./effect-editor.js";
import {cliffAngle, collections, decodeKit, encodeKit, original, type Collection } from "./catalog.js";
import { connected } from "./voxel/frame.js";
import type { Studio } from "./voxel/studio.js";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
const linear = (rgb: number[]) => "color(srgb-linear " + rgb.map(v => v / 1000).join(" ") + ")";

// A reusable swatch, drawn once, even in stereo. No scene, remote images or GPU readback.
function sample({ paint: p, profile }: Collection) {
  if(p.geology){
    const rgb=(color:number)=>[16,8,0].map(n=>Math.round(1000*((color>>n&255)/255)**2.2));
    p={...p,rock:rgb(mineralColors[p.geology.stone]),grass:rgb(mineralColors[p.geology.cover])};
  }
  const layer=p.finishes;
  const tint=(k:"rock"|"grass"|"soil")=>layer?.[k]?.color!==undefined?hex(layer[k]!.color!):linear(p[k]!);
  p={...p,gray:layer?.gray?.color??p.gray,orange:layer?.orange?.color??p.orange};
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#dae8e8";
  c.fillRect(0, 0, 128, 128);
  function shape(color: string, ...points: number[]) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  shape(tint("rock"), 0, 60, 30, 19, 52, 44, 96, 12, 128, 50, 128, 100, 0, 100);
  if (p.soil||layer?.soil?.color!==undefined) shape(tint("soil"), 0, 49, 26, 42, 55, 53, 94, 45, 128, 63, 128, 86, 0, 74);
  shape(tint("grass"), 0, 54, 128, 74, 128, 128, 0, 128);
  shape(hex(p.gray), 23, 76, 64, 60, 105, 76, 66, 97);
  shape(hex(p.orange), 23, 76, 23, 47, 64, 31, 64, 60);
  shape(hex(p.gray), 64, 31, 105, 47, 105, 76, 64, 60);
  shape("#172f3444", 64, 31, 105, 47, 105, 76, 64, 60);
  shape(hex(p.orange), 23, 47, 53, 61, 53, 90, 23, 76);
  shape(hex(p.orange), 73, 62, 105, 47, 105, 76, 73, 92);
  shape("#172f3444", 23, 47, 53, 61, 53, 90, 23, 76);
  shape(hex(p.gray), 54, 91, 68, 97, 35, 128, 13, 128);
  if(p.garden?.oak?.style){
    const style=p.garden.oak.style;
    c.strokeStyle="#643e27"; c.lineWidth=6;
    c.beginPath();c.moveTo(65,98);c.lineTo(64,65);c.lineTo(48,48);
    c.moveTo(64,70);c.lineTo(83,44);c.stroke();
    for(let i=0;i<style*7;i++){
      const a=i*2.4, r=Math.sqrt(i/(style*7))*31, x=64+r*Math.cos(a), y=45+r*.63*Math.sin(a);
      c.fillStyle=["#335426","#568335","#87ad4b"][i%3];
      c.beginPath(); c.ellipse(x,y,20/style+4,16/style+4,a,0,Math.PI*2); c.fill();
    }
  }
  if (profile) {
    const peak = profile === "timber" ? 17 : profile === "hull" ? 7 : 0;
    shape(hex(p.gray), 20,46, 64,28, 108,46, 64,65);
    shape(hex(p.orange),20,46,64,28-peak,108,46,64,65);
    shape("#172f3455",20,46,64,28-peak,64,65);
    const wide = profile === "tower" ? 12 : profile === "civic" ? 9 : 5;
    shape("#233939",38-wide,65-wide*0.45,38+wide,65+wide*0.45,38+wide,74+wide*0.45,38-wide,74-wide*0.45);
  }
  return canvas;
}

export function library(f: Forge, c: WorldKit["controls"], add: (row: UiAction) => void,
  change: (apply: (s: Studio) => void) => Promise<void>) {
  let chosen = collections[0], shared = "", custom: Collection | undefined;
  let image: HTMLCanvasElement | null = null, revision = 0;
  const b = f.blockout;
  let expanded = false;
  function choose(kit: Collection) {
    chosen = kit;
    shared = "";
    const token = ++revision;
    void encodeKit(kit).then(code => {
      if (token !== revision) return;
      shared = code;
      c.add();
    }).catch(() => f.refuse("Unable to prepare this kit."));
  }
  function kitEffects(s: Studio) {
    const kit = structuredClone(chosen.paint.effects);
    if (!particleEditor.open && kit && editedEffects(kit) &&
        !editedEffects(s.paint?.effects) && !s.effects?.some(e => e.own)) {
      delete kit.own;
      if (kit.stamp?.own) delete kit.stamp;
      if (kit.recipes) {
        for (const key of Object.keys(kit.recipes) as (keyof typeof kit.recipes)[])
          if (editedEffects({ recipes: { [key]: kit.recipes[key] } })) delete kit.recipes[key];
        if (!Object.keys(kit.recipes).length) delete kit.recipes;
      }
      c.say("The kit’s custom effects were left out so this world still opens in older versions of Forge.");
      if (!Object.keys(kit).length) return s.paint?.effects;
    }
    return withOwn(kit, s.paint?.effects, s.effects, words => c.say(words), f.fx.draft.own);
  }
  add({
    id: "fg-kit-apply", label: () => "Paint world · " + chosen.name, icon: "panel", tone: "primary",
    act: () => change(s => {
      const effects = kitEffects(s);
      if (chosen === collections[0] && !effects) delete s.paint;
      else { s.paint = structuredClone(chosen.paint); if (effects) s.paint.effects = effects; else delete s.paint.effects; }
      if(chosen.paint.geology||chosen.paint.finishes?.grass||chosen.paint.finishes?.soil||chosen.paint.finishes?.rock||
         (["sand","accent","shore","bed"] as const).some(k=>chosen.paint.finishes?.[k]?.layers))s.surface="natural";
      b.softness=undefined;
    }),
  });
  add({id:"fg-kit-effects",label:()=>"Use effects · "+chosen.name,
    act() {
      const effects = kitEffects(b.state);
      // A skipped kit must not create paint or an Undo entry.
      if (effects === b.state.paint?.effects) return;
      return change(s => { s.paint = { ...(s.paint ?? original), effects }; });
    }});
  add({id:"fg-kit-weather",hidden:()=>!chosen.climate,label:"Use weather",
    act:()=>change(s=>{s.climate=structuredClone(chosen.climate)})});
  add({
    id:"fg-kit-day",hidden:()=>!chosen.atmosphere,label:"Use sky & lighting",
    act:()=>change(s=>{s.atmosphere=structuredClone(chosen.atmosphere)}),
  });
  add({
    id: "fg-kit-build", label: "Use building settings", icon: "room",
    act() {
      b.profile = chosen.profile;
      Object.assign(b, chosen.build);
      f.panel = "build";
      f.setMode("off", "room");
    },
  });
  for (const building of [false,true]) add({
    id: building ? "fg-kit-building" : "fg-kit-room", icon: "room",
    hidden: () => b.selectedBlock?.type !== "room" ||
      (building && !b.state.joints?.some(pair => pair.includes(b.pick!.index))),
    label: () => (building ? "Restyle connected rooms · " : "Restyle room · ") + chosen.name,
    act: () => change(s => restyle(s,b.pick!.index,chosen.profile,building)),
  });
  // Lazy pictures keep Worlds and the editing hot path free of catalog work.
  for (const [i, kit] of [...collections,pumpCollection].entries()) {
    let tile: HTMLCanvasElement | undefined;
    add({
      id: "fg-kit-" + i, kind: "tile", label: kit.name, picture: () => tile ??= sample(kit),
      on: () => chosen === kit, act: () => choose(kit),
    });
  }
  add({
    id: "fg-kit-custom", kind: "tile", label: () => custom?.name ?? "Custom",
    picture: () => image, hidden: () => !custom, on: () => custom === chosen,
    act() { if (custom) choose(custom); },
  });
  add({
    id: "fg-kit-inspect", kind: "line",
    label: () => chosen.name + " · " + chosen.build.height / 1000 + " m walls · " + chosen.build.snap / 1000 + " m snap · Rock " + cliffAngle(chosen.paint) + "°",
    act() {},
  });
  add({id:"fg-kit-coating",hidden:()=>!chosen.coating,
    label:()=>"Use paint brush · "+chosen.coating?.layer,
    act:()=>{
      const brush=chosen.coating!;
      f.panel="nature";
      f.setMode("off","land");
      b.landRadius=brush.radius;b.layer=brush.layer;b.softness=brush.softness;
      f.note();
    }});
  add({id:"fg-kit-brush",hidden:()=>!chosen.brush,
    label:()=>"Use brush · "+(chosen.brush?.form??chosen.brush?.pattern??chosen.brush?.op),
    act:()=>{
      const brush=chosen.brush!;
      f.panel="terrain";
      f.setMode(brush.op);
      f.radiusM=brush.radius/1000;
      f.volume=brush.curve==="volume";f.form=brush.form;
      Object.assign(f.profile,{scale:brush.scale,height:brush.height,noise:brush.noise,core:brush.core,curve:f.volume?"round":brush.curve});
      if(brush.pattern)f.pattern=brush.pattern;
      if(brush.strength)f.strength=brush.strength;
      f.note();
    }});
  for (const op of ["raise", "dig"] as const) add({
    id: "fg-kit-" + op, icon: "raise",
    label: () => (op === "raise" ? "Raise" : "Dig") + " · " + chosen[op] / 1000 + " m radius",
    act() {
      f.panel = "terrain";
      if (op === "raise") { f.lowering = false; f.useShape(); } else f.useDig();
      f.radiusM = chosen[op] / 1000;
      f.note();
    },
  });
  add({
    id: "fg-kit-more", label: () => expanded ? "Hide mixing and sharing" : "Mix and share",
    on: () => expanded, act() { expanded = !expanded; },
  });
  add({
    id: "fg-kit-reset", label: "Restore studio paint", hidden: () => !b.state.paint,
    act: () => change(s => {
      const effects = withOwn(undefined, s.paint?.effects);
      if (effects) s.paint = { ...structuredClone(original), effects };
      else delete s.paint;
    }),
  });
  add({
    id:"fg-kit-sounds", label:()=>"Use sounds · "+chosen.name,
    act:()=>change(s=>{if(chosen.sounds)s.sounds={...chosen.sounds};else delete s.sounds;}),
  });
  for(const key of Object.keys(voices) as (keyof typeof voices)[])add({
    id:"fg-mix-"+key,hidden:()=>!expanded,
    label:()=>"Mix "+key+" · "+(chosen.sounds??woodlandSounds)[key],
    act:()=>change(s=>{s.sounds={...s.sounds??woodlandSounds,[key]:(chosen.sounds??woodlandSounds)[key]};}),
  });
  add({
    id:"fg-kit-oak",hidden:()=>!chosen.paint.garden?.oak?.style,
    label:()=>"Use oak only · "+oakStyles[oakStyle(chosen.paint.garden?.oak)],
    act:()=>change(s=>{
      const p=s.paint??original;
      s.paint={...p,garden:{...p.garden,oak:{...chosen.paint.garden!.oak!}}};
    }),
  });
  for(const kind of species)add({
    id:"fg-mix-plant-"+kind,hidden:()=>!expanded||!chosen.paint.garden?.[kind]||(kind==="oak"&&!!chosen.paint.garden.oak?.style),
    label:()=>"Mix "+flora[kind].name.toLowerCase()+" design · "+chosen.name,
    act:()=>change(s=>{
      const p=s.paint??original;
      s.paint={...p,garden:{...p.garden,[kind]:{...chosen.paint.garden![kind]}}};
    }),
  });
  for (const slot of ["gray", "orange", "grass", "rock", "soil", "water", "shore", "bed", "accent", "sand", "deep", ...streets] as const) {
    add({
      id: "fg-mix-" + slot, hidden: () => !expanded, label: () => "Mix " + slot + " · " + chosen.name,
      act() {
        const p = structuredClone(b.state.paint ?? original);
        if (slot === "gray" || slot === "orange") p[slot] = chosen.paint[slot];
        else if (slot === "water") {
          p.water = chosen.paint.water ?? "Lagoon";
          if(chosen.paint.waterFX)p.waterFX=structuredClone(chosen.paint.waterFX);
          else delete p.waterFX;
        }
        else if (slot === "soil") {
          if (chosen.paint.soil) p.soil = [...chosen.paint.soil];
          else delete p.soil;
        } else if(slot==="grass"||slot==="rock") p[slot] = [...chosen.paint[slot]];
        if(slot==="shore"||slot==="bed"){
          const id=chosen.paint.waterFX?.[slot];
          if(id)p.waterFX={...p.waterFX,[slot]:id};
          else if(p.waterFX)delete p.waterFX[slot];
        }
        const layer=chosen.paint.finishes?.[slot];
        if(layer){
          if(layer.pattern==="image"){
            if(p.tile&&p.tile!==chosen.paint.tile&&Object.entries(p.finishes??{}).some(([key,f])=>key!==slot&&f.pattern==="image")){
              f.refuse("One shared texture per world. Reset the other image layers first.");return;
            }
            p.tile=chosen.paint.tile;
          }
          p.finishes={...p.finishes,[slot]:structuredClone(layer)};
        }else if(p.finishes)delete p.finishes[slot];
        return change(s => { s.paint = p;if(layer?.layers&&slot!=="gray"&&slot!=="orange")s.surface="natural"; });
      },
    });
  }
  for(const slot of ["stone","soil","cover","accent","snow","damp","softness"] as const){
    add({id:"fg-geo-"+slot,hidden:()=>!expanded||!chosen.paint.geology,
      label:()=>"Mix "+slot+" · "+chosen.paint.geology?.[slot],
      act:()=>change(s=>{
        const p=s.paint??original;
        if(slot==="softness")b.softness=undefined;
        s.surface="natural";
        s.paint={...p,geology:{...p.geology??highland,[slot]:chosen.paint.geology![slot]}};
      })});
  }
  function preview(kit: Collection) {
    custom = kit;
    image = sample(kit);
    choose(kit);
    c.say("Preview · " + kit.name + ". Choose paint or tools to apply.");
  }
  add({
    id: "fg-kit-create", hidden: () => !expanded, kind: "field", label: "Capture current kit as",
    async act(value) {
      const { snap, height, thickness, finish } = b;
      const r = Math.round(f.radiusM * 1000);
      try {
        const code = await encodeKit({
          ...(b.state.climate?{climate:b.state.climate}:{}),
          ...(b.state.atmosphere?{atmosphere:b.state.atmosphere}:{}),
          coating:f.captureCoating(),brush:f.captureBrush()??chosen.brush, v: 1, name: value?.trim() ?? "", ...(b.profile ? { profile: b.profile } : {}), paint: b.state.paint ?? original,
          ...(b.state.sounds?{sounds:b.state.sounds}:{}),
          build: { snap, height, thickness, finish },
          raise: f.mode === "add" ? r : Math.round((f.radii.add ?? chosen.raise / 1000) * 1000),
          dig: f.mode === "dig" ? r : Math.round((f.radii.dig ?? chosen.dig / 1000) * 1000),
        });
        preview(await decodeKit(code));
      } catch (error) { f.refuse((error as Error).message); }
    },
  });
  add({
    id: "fg-kit-share", label: "Copy kit code", kind: "copy", copy: () => shared, hidden: () => !expanded || !shared, act() {},
  });
  add({
    id: "fg-kit-import", hidden: () => !expanded, label: "Preview kit code", kind: "field", fits: "plain",
    async act(value) {
      try { preview(await decodeKit(value?.trim() ?? "")); }
      catch (error) { f.refuse((error as Error).message); }
    },
  });
  choose(chosen);
}

// One transaction for the whole connected building. Dimensions of existing
// openings belong to the plan even when a kit changes its frame and trim.
export function restyle(s:Studio, index:number, profile:Collection["profile"], building:boolean) {
  for (const i of building ? connected(s,index) : [index]) {
    const p=s.blocks[i];
    if (p.type !== "room") continue;
    if (p.windows && p.profile !== profile) p.openingProfile ??= p.profile ?? "civic";
    if (profile) {
      if (!p.profile && p.sketch && !p.trim && !p.roof && !p.windows)
        Object.assign(p,{roof:true,trim:true,windows:true});
      p.profile=profile;
    } else delete p.profile;
  }
}
