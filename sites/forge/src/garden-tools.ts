import { landscapeWriter } from "./landscape-writer.js";
import {transformPlant} from "./transform-selection.js";
import {treeGenWrite} from "./tree-tools.js";
import {transformPad} from "./transform-pad.js";
import type { Plant } from "./voxel/studio.js";
import {specimenKey} from "./voxel/studio.js";
import { isSlot, type Extra } from "./tree-slots.js";
import { isGrown, isLow } from "./flora.js";
import { oakStyle, oakStyles, growthRanges, type Growth } from "./growth.js";
import { pavements, streets, lines } from "./road-data.js";
import { original } from "./catalog.js";
import type { appearance } from "./appearance-tools.js";
import type { Forge } from "./forge.js";
import type { Studio } from "./voxel/studio.js";
import type { UiAction } from "nswp-sdk/ui";

type Add = (a: UiAction) => void;
type Slider = ReturnType<typeof appearance>["slider"];
type Change = (fn: (s: Studio) => void) => Promise<void>;

export function plantTools(f: Forge, add: Add, slider: Slider, change: Change, group=()=>false) {
  const b = f.blockout;
  const species = () => (b.seed === "erase" ? "oak" : b.seed);
  const disabled = () => b.tool !== "plant" || b.seed === "erase";
  const current = () => (group()?undefined:b.selectedPlant?.form) ?? b.state.paint?.garden?.[species()] ?? {};
  const write = (patch: Growth) =>
    change((s) => {
      const p = s.plants?.find((q) => q.form && specimenKey(q) === b.specimen);
      const next = { ...current(), ...(species() === "oak" ? { style: oakStyle(current()) } : {}), ...patch };
      if (p) p.form = next;
      if(!p||group())s.paint = { ...(s.paint ?? original), garden: { ...s.paint?.garden, [species()]: next } };
    });
  const pose=(apply:(p:Plant,plants:Plant[])=>void)=>change(s=>{
    const p=s.plants?.find(q=>q.form && specimenKey(q)===b.specimen);
    if(!p)throw Error("Select a plant first.");
    apply(p,s.plants!);
  });
  let posing=false;
  const noPose=()=>!treeGenWrite||disabled()||!b.selectedPlant||b.pickPlant;
  add({id:"fg-plant-pose",hidden:noPose,label:()=>(landscapeWriter.open?"Move · ":"Size · ")+(b.selectedPlant?.scale??100)+"%",on:()=>posing,
    act(){posing=!posing;f.note();}});
  transformPad(add,"plant",()=>noPose()||!posing,()=>f.note(),{
    allow:op=>landscapeWriter.open||op==="scale",
    move:(axis,mm)=>pose((p,list)=>transformPlant(list,p,axis,mm)),
    rotate:deg=>pose((p,list)=>transformPlant(list,p,"turn",deg)),
    scale:factor=>pose((p,list)=>transformPlant(list,p,"size",factor))
  });
  add({id:"fg-plant-ground",hidden:()=>!landscapeWriter.open||noPose()||!posing||!b.selectedPlant?.lift,
    label:"Settle on ground",act:()=>pose(p=>{delete p.lift;})});
  let expanded = false;
  add({
    id: "fg-plant-pick",
    hidden: disabled,
    label: () => (b.pickPlant ? "Tap base · Cancel" : b.selectedPlant ? "Choose another" : "Edit one plant"),
    on: () => b.pickPlant,
    act() {
      b.singlePlant = false;b.copyPlant=undefined;
      b.pickPlant = !b.pickPlant;
      b.specimen = undefined;
      expanded = b.pickPlant;
      f.note();
    },
  });
  add({
    id: "fg-plant-design",
    hidden: () => disabled() || b.pickPlant || isSlot(species()),
    label: () => (b.selectedPlant ? "Edit species instead" : (expanded ? "Close" : "Design") + " · All " + species()),
    on: () => expanded || !!b.selectedPlant,
    act() {
      if (b.selectedPlant) {
        b.specimen = undefined;
        expanded = true;
      } else expanded = !expanded;
      f.note();
    },
  });
  const closed = () => disabled() || b.pickPlant || (!treeGenWrite&&!expanded && !b.selectedPlant);
  for (const [style, label] of oakStyles.entries())
    add({
      id: "fg-plant-style-" + style,
      label: "Oak · " + label,
      hidden: () => disabled() || b.pickPlant || species() !== "oak",
      on: () => oakStyle(current()) === style,
      act: () => write({ style, classic: style === 0 ? 1 : 0 }),
    });
  const customOak = () => species() === "oak" && !!oakStyle(current());
  add({
    id: "fg-plant-fixed",
    label: "Match seed exactly",
    hidden: () => closed() || !customOak(),
    on: () => !!current().fixed,
    act: () => write({ fixed: current().fixed ? 0 : 1 }),
  });
  add({
    id: "fg-plant-promote",
    label: "Apply this look to all oaks",
    hidden: () => disabled() || !b.selectedPlant || !customOak(),
    act: () =>
      change((s) => {
        const paint = s.paint ?? original;
        s.paint = { ...paint, garden: { ...paint.garden, oak: { ...current() } } };
      }),
  });
  const names: Record<Exclude<keyof typeof growthRanges, Extra | "style" | "fixed" | "classic">, string> = {
    forks: "Main limbs",
    droop: "Branch droop",
    crown: "Leaf cover",
    seed: "Seed",
    height: "Height",
    spread: "Spread",
    lean: "Lean",
    hue: "Leaf hue",
    density: "Density",
    roots: "Root spread",
    twist: "Twist",
    root: "Root number",
    reach: "Root length",
    bend: "Root angle",
  };
  for (const k of Object.keys(names) as (keyof typeof names)[]) {
    const [min, max, base] = growthRanges[k];
    const hidden = () =>
      closed() || isSlot(species()) ||
      (["forks", "droop", "crown"].includes(k) && !customOak()) ||
      (k === "twist" && (b.seed === "grass" || isGrown(species()))) ||
      (["roots", "root", "reach", "bend"].includes(k) && b.seed !== "erase" && (isLow(b.seed) || isGrown(b.seed))) ||
      (["root", "reach", "bend"].includes(k) && !current().roots);
    slider(
      "fg-plant-shape-" + k,
      names[k],
      hidden,
      () => current()[k] ?? base,
      (n) => write({ [k]: n }),
      max,
      min,
      (n) =>
        String(n) +
        (["twist", "hue", "bend"].includes(k) ? "°" : ["seed", "root", "density", "forks"].includes(k) ? "" : "%"),
    );
  }
  add({
    id: "fg-plant-rejoin",
    label: () => (b.selectedPlant?.detached ? "Return to forest" : "Use the group shape"),
    hidden: () => !b.selectedPlant || disabled(),
    act: () =>
      change((s) => {
        const p = s.plants?.find((q) => q.form && specimenKey(q) === b.specimen);
        if (p?.detached) s.plants = s.plants!.filter((q) => q !== p);
        else if (p) {
          delete p.form;
          delete p.origin;
          delete p.turn;
          delete p.lift;
          if (p.scale && p.scale < 20) p.scale = 20;
        }
        b.specimen = undefined;
        expanded = false;
      }),
  });
  add({
    id: "fg-plant-reset",
    label: "Reset species",
    hidden: () => isSlot(species()) || closed() || !!b.selectedPlant || !b.state.paint?.garden?.[species()],
    act: () =>
      change((s) => {
        const g = s.paint!.garden!;
        delete g[species()];
        if (!Object.keys(g).length) delete s.paint!.garden;
      }),
  });
}
export function roadTools(f: Forge, add: Add, slider: Slider, refresh: () => void, change: Change) {
  const b = f.blockout;
  const hidden = () => b.tool !== "land" || b.layer !== "road";
  add({
    id:"fg-road-pick", hidden,
    label:()=>b.pickingRoad ? "Tap a road · Cancel pick" : "Pick existing road",
    on:()=>b.pickingRoad,
    act(){ b.pickingRoad=!b.pickingRoad; refresh(); },
  });
  add({
    id:"fg-road-apply", hidden:()=>hidden() || !b.selectedRoad || b.pickingRoad,
    label:()=>{
      const p=b.selectedRoad?.points[0];
      return p ? "Apply to road at "+Math.round(p[0]/1000)+", "+Math.round(p[1]/1000)+" m" : "Apply to road";
    },
    act(){
      const m=b.selectedRoad;
      if (!m) return;
      const index=b.state.marks!.indexOf(m);
      return change(s=>{
        const target=s.marks![index];
        target.radius=b.roadRadius;
        target.road={...b.road};
      });
    },
  });
  const width = (n: number) => n / 10 + " m";
  slider(
    "fg-road-width",
    "Road width",
    () => hidden() && !(b.tool === "land" && b.layer === "unroad"),
    () => Math.round(b.roadRadius / 50),
    async (n) => {
      b.roadRadius = n * 50;
      f.resize(0);
    },
    240,
    5,
    width,
  );
  for (const surface of streets)
    add({
      id: "fg-road-" + surface,
      kind: "swatch",
      hidden,
      label: surface === "cobble" ? "Cobblestone" : surface[0].toUpperCase() + surface.slice(1),
      color: () =>
        "#" + (b.state.paint?.finishes?.[surface]?.color ?? pavements[surface]).toString(16).padStart(6, "0"),
      on: () => b.road.surface === surface,
      act() {
        if (b.road.surface !== surface && (surface==="dirt" || surface==="cobble")) b.road.line="None";
        b.road.surface = surface;
        refresh();
      },
    });
  slider(
    "fg-road-walk",
    "Sidewalk each side",
    hidden,
    () => Math.round(b.road.walk / 100),
    async (n) => {
      b.road.walk = n * 100;
      refresh();
    },
    30,
    0,
    width,
  );
  for (const line of lines)
    add({
      id: "fg-road-line-" + line.toLowerCase(),
      label: "Line · " + line,
      on: () => b.road.line === line,
      hidden,
      act() {
        b.road.line = line;
        refresh();
      },
    });
}
