import { setWaterGlass, waterGlassOn } from "./water-glass-options.js";
import { bedLightBuild } from "./bed-light.js";
import {hasChosenSky,skyFor} from "./open-sky.js";
import { newKinds, waveSettings } from "./new-kinds.js";
import { changeWater, ownIndex, waterName, waterPaint, type ChosenWater } from "./water-choice.js";
import { maxOwnWaters } from "./own-waters.js";
import { sliderStep } from "./slider-steps.js";
import { sliderText } from "./slider-steps.js";
import { packGlobe } from "./celestial.js";
import { brightness, daySliders, setBrightness } from "./sky-controls.js";
import { castShadows, castsShadows } from "./solar.js";
import { calm } from "./wind-settings.js";
import { applyMaterial, decodeMaterial, encodeMaterial, shelf, saveShelf, type Material } from "./material-library.js";
import { starterMaterials } from "./finish-presets.js";
import { layerTools } from "./layer-tools.js";
import { sampleBall } from "./sample-ball.js";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import type { Studio } from "./voxel/studio.js";
import { cliffAngle, original, waters, waterChoices, regionPaint, maxRegions, type GroundRegion, type Paint } from "./catalog.js";
import {
  fronts,
  skyBodies,
  orbitLimits,
  type Climate,
  banks,
  slots,
  textures,
  rollingSea,
  clarityFor,
  fadeDepth,
  fades,
  waves,
  noon,
  type Slot,
  type Waves,
  type Day,
  type FinishLayer,
} from "./environment.js";
import { mineralColors, deposits, highland, stones, covers } from "./geology.js";

type Add = (a: UiAction) => void;
type Change = (fn: (s: Studio) => void) => Promise<void>;
const cycle = <T>(all: readonly T[], value: T) => all[(all.indexOf(value) + 1) % all.length]!;
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");
const percent = (n: number) => n + "%";
const time = (n: number) => String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
import {lines,pavements,streets,type Pavement} from "./road-data.js";
import {materialLink,materialUsers,resetFinish,type MaterialBack,type MaterialEditor} from "./material-links.js";
import {roadPatterns,roadPreview,roadRepeat,textureRepeat} from "./road-pattern.js";
import {groundBands,groundChart} from "./ground-layers.js";
import {hasLayers} from "./terrain-rules.js";
export const names: Record<Slot, string> = {
  grass: "Grass & cover",
  rock: "Rock",
  soil: "Soil",
  sand: "Sand",
  shore: "Shore",
  bed: "Underwater",
  gray: "Gray brush",
  orange: "Orange brush",
  water: "Surface water",
  deep: "Deep water",
  accent: "Mineral paint",
  asphalt:"Road · Asphalt",dirt:"Road · Dirt",gravel:"Road · Gravel",cobble:"Road · Cobblestone",sidewalk:"Sidewalk",
};
export function baseColor(p: Paint, slot: Slot) {
  const g = p.geology ?? highland,
    style = p.water ?? "Lagoon";
  const f = p.finishes?.[slot];
  if (f?.color !== undefined) return f.color;
  if (slot === "shore" || slot === "bed") return mineralColors[p.waterFX?.[slot] ?? banks(style)[slot]];
  if (slot === "water" || slot === "deep" || slot === "sand")
    return waters[style][slot === "water" ? 0 : slot === "deep" ? 1 : 2];
  if (slot === "gray" || slot === "orange") return p[slot];
  if(slot!=="grass"&&slot!=="soil"&&slot!=="rock"&&slot!=="accent")return pavements[slot];
  if (slot === "accent") return mineralColors[g.accent];
  if (p.geology) return mineralColors[slot === "rock" ? g.stone : slot === "grass" ? g.cover : g.soil];
  const linear = p[slot] ?? p.rock.map((v, i) => v * [0.64, 0.44, 0.3][i]!);
  return linear.reduce(
    (rgb, x) => rgb * 256 + Math.round(255 * (x <= 3.1308 ? 0.01292 * x : 1.055 * (x / 1000) ** (1 / 2.4) - 0.055)),
    0,
  );
}

// Decode a bounded PNG locally. The recipe carries a mipmapped relief stamp,
// never the original file, URL, metadata, script or third-party shader code.
export async function readStamp(file: Blob,size:number) {
  if (file.type !== "image/png" || file.size < 33 || file.size > 2097152) throw Error("Choose a PNG up to 2 MB.");
  const header = new DataView(await file.slice(0, 24).arrayBuffer());
  if (
    header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(4) !== 0x0d0a1a0a ||
    header.getUint32(12) !== 0x49484452 ||
    header.getUint32(16) > 2048 ||
    header.getUint32(20) > 2048
  )
    throw Error("Choose a PNG up to 2048 × 2048.");
  const bitmap = await createImageBitmap(file, { resizeWidth: size, resizeHeight: size, resizeQuality: "high" });
  try {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d")!;
    g.drawImage(bitmap, 0, 0);
    return g.getImageData(0,0,size,size).data;
  }finally{bitmap.close();}
}
export async function stamp(file: Blob) {
    const pixels=await readStamp(file,16);
    let out = "";
    for (let i = 0; i < pixels.length; i += 4)
      out += Math.round((0.2126 * pixels[i]! + 0.7152 * pixels[i + 1]! + 0.0722 * pixels[i + 2]!) / 17).toString(16);
    return out;
}

export function appearance(f: Forge, add: Add, change: Change, refresh: () => void) {
  const state = () => f.blockout.state;
  const palette = () => state().paint ?? original;
  const edit = (fn: (p: Paint) => void, natural = false) =>
    change((s) => {
      s.paint ??= structuredClone(original);
      fn(s.paint);
      if (natural) s.surface = "natural";
    });
  // The settings of the water that was chosen, or the whole world's.
  const entry = () => {
    const at = f.blockout.ownWater;
    return at && state().waters?.[ownIndex(state().waters, at)];
  };
  const surfacePaint = () => waterPaint(palette(), entry());
  const surfaceEdit = (fn: (p: Paint) => void): Promise<void> | void => {
    const at = f.blockout.ownWater;
    if (!at) return edit(fn);
    const { water } = f.blockout;
    // The color editor may still be open for it.
    if (!water.there(at)) return f.refuse("This water is no longer there.");
    if (!entry() && (state().waters?.length ?? 0) >= maxOwnWaters && !state().waters!.some(water.dry))
      return f.refuse(maxOwnWaters + " waters have settings of their own. Give one back to the world's settings first.");
    return change((s) => { changeWater(s, at, fn, water.seaEntry, water.dry); });
  };
  function slider(
    id: string,
    label: string,
    hide: () => boolean,
    get: () => number,
    put: (n: number) => Promise<void> | void,
    max: number | (() => number) = 100,
    min: number | (() => number) = 0,
    format = percent,
  ) {
    const read = (v: number | (() => number)) => (typeof v === "number" ? v : v());
    sliderText.set(id, (value) => format(value + read(min)));
    add({
      id,
      kind: "slider",
      hidden: hide,
      label,
      slider: { value: () => get() - read(min), max: () => read(max) - read(min), text: () => format(get()) },
      act: (value) => {
        if (!value) return;
        const n = Math.round(Number(value)) + read(min);
        if (n >= read(min) && n <= read(max) && n !== get()) return put(n);
      },
    });
  }
  let editor: MaterialEditor | undefined;
  // The water whose own colours the editor was opened for.
  let dyed: ChosenWater | undefined;
  // Open the shared editor on one slot from a tool or a selection, with a
  // way back to it. The editor rows live in the terrain panel.
  function openMaterial(slot: Slot, owner: string, view?: "ground", set = 0, own?: ChosenWater, back?: () => void) {
    const panel = f.panel, page = f.inXR ? f.wrist.at : undefined,
      tool = !!f.blockout.tool;
    editor?.focus(slot, {
      label: owner,
      go() {
        f.materialsOpen = false;
        if (back) return back();
        f.panel = panel;
        if (f.inXR) f.wrist.open(page);
        else f.openInspector?.(undefined, tool);
        refresh();
      },
    }, view, set);
    dyed = own;
    f.panel = "terrain";
    f.materialsOpen = true;
    if (f.inXR) f.wrist.open("materials");
    else f.openInspector?.("Materials");
    refresh();
  }
  function link(o: Omit<Parameters<typeof materialLink>[1], "name" | "color" | "open">) {
    materialLink(add, { ...o, name: (s) => names[s], color: (s) => hex(baseColor(palette(), s)), open: openMaterial });
  }
  const worldPaint = palette, worldEdit = edit;
  function materials() {
    const ofOne = () => (dyed && dyed === f.blockout.ownWater && water() ? dyed : undefined);
    const palette = () => (ofOne() ? surfacePaint() : worldPaint());
    const edit = (fn: (p: Paint) => void, natural = false): Promise<void> => (ofOne() ? Promise.resolve(surfaceEdit(fn)) : worldEdit(fn, natural));
    let choosing = false;
    let slot: Slot = "grass";
    let channel = "color";
    let back: MaterialBack | undefined;
    let groundSet = 0;
    const closed = () => !f.materialsOpen && !f.inXR;
    const hide = () => closed() || choosing;
    const street = () => (streets as readonly string[]).includes(slot);
    add({
      id: "fg-mat-back",
      hidden: () => {
        // Opened another way (the toolbar's Materials): nothing to go back to.
        if (closed()) back = undefined;
        return !back;
      },
      label: () => "‹ Back to " + back?.label,
      act() {
        const to = back;
        back = undefined;
        to?.go();
      },
    });
    add({
      id: "fg-mat-users",
      kind: "line",
      hidden: () => closed() || choosing,
      label: () => (ofOne() ? "The color of one water · " + waterName(ofOne()!) : materialUsers(state(), slot)),
      act() {},
    });
    const finish = () => palette().finishes?.[slot] ?? {};
    const water = () => slot === "water" || slot === "deep";
    const tune = (patch: FinishLayer, tile?: string) =>
      edit(
        (p) => {
          if (tile) p.tile = tile;
          p.finishes = { ...p.finishes, [slot]: { ...p.finishes?.[slot], ...patch } };
        },
        !water() && slot !== "gray" && slot !== "orange",
      );
    add({
      id: "fg-mat-open",
      hidden: () => f.inXR,
      label: () => (f.materialsOpen ? "Close materials" : "Edit materials ›"),
      act: () => {
        choosing = false;
        layers.close();
        f.materialsOpen = !f.materialsOpen;
      },
    });
    add({
      id: "fg-mat-slot",
      hidden: closed,
      label: () => (choosing ? "‹ " + names[slot] : (slot==="gray" || slot==="orange" ? "Shared finish · " : "Material · ") + names[slot] + " ›"),
      act() {
        choosing = !choosing;
      },
    });
    for (const choice of slots)
      add({
        id: "fg-mat-pick-" + choice,
        hidden: () => closed() || !choosing,
        label: names[choice],
        kind: "swatch",
        color: () => hex(baseColor(palette(), choice)),
        on: () => choice === slot,
        act() {
          layers.close();
          library = false;channel = (streets as readonly string[]).includes(choice) ? "road" : "color";
          slot = choice;
          choosing = false;
        },
      });
    let right = false,
      library = false,
      selected: Material | undefined,
      code = "";
    const saved = shelf();
    const remember = (m: Material) => {
      if (saved.some((v) => v.name === m.name)) throw Error("That name is taken. Use a new name.");
      saveShelf([...saved, m]);
      saved.push(m);
    };
    const pick = async (m?: Material) => {
      selected = m;
      code = "";
      if (m) {
        const result = await encodeMaterial(m);
        if (selected === m) code = result;
      }
      f.resize(0);
    };
    const outside = () => hide() || water() || !library;
    const noSample = () => outside() || !selected;
    const sample = sampleBall(104, f.blockout.materialAtlas, refresh);
    add({
      id: "fg-mat-library",
      hidden: () => hide() || water(),
      label: () => (library ? "Close material library" : "Save & share material ›"),
      async act() {
        layers.close();library = !library;
        if (library) await pick(saved[0]);
      },
    });
    add({
      id: "fg-mat-save",
      kind: "field",
      hidden: outside,
      label: "Save current material on device",
      async act(name) {
        try {
          const m = await decodeMaterial(
            await encodeMaterial({
              name: name?.trim() ?? "",
              layer: { ...finish(), color: baseColor(palette(), slot) },
              tile: palette().tile,
            }),
          );
          remember(m);
          await pick(m);
        } catch (e) {
          f.refuse((e as Error).message);
        }
      },
    });
    add({
      id: "fg-mat-import",
      kind: "field",
      fits: "plain",
      hidden: outside,
      label: "Preview material code",
      async act(input) {
        try {
          await pick();
          await pick(await decodeMaterial(input?.trim() ?? ""));
        } catch (e) {
          f.refuse((e as Error).message);
        }
      },
    });
    add({
      id: "fg-mat-saved",
      hidden: noSample,
      kind: "tile",
      label: () => "Preview · " + selected?.name,
      picture: () => (selected ? sample(selected.layer.color!, selected.layer, selected.tile, right, false) : null),
      act() {
        right = !right;
        f.note();
      },
    });
    add({
      id: "fg-mat-next",
      hidden: () => outside() || !saved.length,
      label: () => "Browse saved (" + saved.length + ")",
      act: () => pick(saved[(saved.indexOf(selected!) + 1) % saved.length]),
    });
    add({
      id: "fg-mat-keep",
      hidden: () => noSample() || saved.includes(selected!),
      label: "Save preview on device",
      act() {
        try {
          remember(selected!);
          f.resize(0);
        } catch (e) {
          f.refuse((e as Error).message);
        }
      },
    });
    add({
      id: "fg-mat-use",
      hidden: noSample,
      label: () => "Apply to " + names[slot],
      act: () => edit((p) => applyMaterial(p, slot, selected!), !water() && slot !== "gray" && slot !== "orange"),
    });
    add({
      id: "fg-mat-share",
      kind: "copy",
      hidden: () => noSample() || !code,
      label: "Copy material code",
      copy: () => code,
      act() {},
    });
    add({
      id: "fg-mat-forget",
      hidden: () => noSample() || !saved.includes(selected!),
      label: () => "Remove " + selected?.name + " from device",
      async act() {
        try {
          saveShelf(saved.filter((m) => m !== selected));
          saved.splice(saved.indexOf(selected!), 1);
          await pick(saved[0]);
        } catch (e) {
          f.refuse((e as Error).message);
        }
      },
    });
    const ball = sampleBall(104, f.blockout.materialAtlas, refresh);
    add({
      id: "fg-mat-preview",
      kind: "tile",
      hidden: closed,
      label: () => (right ? "Light from right" : "Light from left"),
      picture: () => ball(baseColor(palette(), slot), finish(), palette().tile, right, water()),
      act() {
        right = !right;
        f.note();
      },
    });
    const layers = layerTools(
      add,
      () => hide() || water(),
      () => f.inXR,
      () => baseColor(palette(), slot),
      () => finish().layers ?? [],
      (list) =>
        edit(
          (p) => {
            const layer = { ...finish(), color: baseColor(p, slot) };
            if (list.length) layer.layers = list;
            else delete layer.layers;
            p.finishes = { ...p.finishes, [slot]: layer };
          },
          slot !== "gray" && slot !== "orange",
        ),
      (why) => f.refuse(why),
      () => {library=false;},
    );
    const basics = () => hide() || layers.visible() || (library && !water());
    const active = (key:string) => !basics() && channel === key;
    const ground = () => slot === "grass" || slot === "soil" || slot === "rock";
    for (const [id,label] of [["color","Color"],["road","Road pattern"],["ground","Ground layers"],["pattern","Texture"],["noise","Noise"],["bump","Bump"],
      ["reflect","Reflectance"],["preset","Presets"]] as const) {
      add({id:"fg-mat-channel-"+id,label,
        hidden:()=>closed()||(id==="road"&&!street())||(id==="ground"&&!ground())||
          (water()&&id!=="color"&&(!!ofOne()||slot==="deep"||!["bump","reflect"].includes(id))),
        on:()=>active(id),
        act(){
          // The ground's materials by slope and height have an editor of their own.
          if(id==="ground"&&f.openTerrain)return f.openTerrain();
          choosing=false;layers.close();library=false;channel=id;
        }
      });
    }
    for(const [i,m] of starterMaterials().entries()){
      add({id:"fg-mat-starter-"+i,hidden:()=>!active("preset"),label:m.name,kind:"swatch",
        color:()=>hex(m.layer.color!),
        act:async()=>{
          await edit(p=>applyMaterial(p,slot,m),slot!=="gray"&&slot!=="orange");
          channel="color";
          if(m.layer.layers)layers.open();
          refresh();
        }});
    }
    add({id:"fg-mat-starter-note",kind:"line",hidden:()=>!active("preset"),
      label:"Replace this finish with an editable recipe. Undo restores the previous finish.",act(){}});

    add({
      id: "fg-mat-color",
      kind: "field",
      holds: () => hex(baseColor(palette(), slot)),
      fits: "color",
      hidden: () => !active("color"),
      label: () => "Base color · " + hex(baseColor(palette(), slot)),
      act: (value) => {
        if (!value || !/^#?[0-9a-f]{6}$/i.test(value.trim())) return f.refuse("Enter #RRGGBB.");
        return tune({ color: parseInt(value.trim().replace("#", ""), 16) });
      },
    });
    for (const [i, name] of ["Red", "Green", "Blue"].entries()) {
      const shift = (2 - i) * 8;
      slider(
        "fg-mat-" + name.toLowerCase(),
        name,
        () => !active("color") || !f.inXR,
        () => (baseColor(palette(), slot) >> shift) & 255,
        (n) => tune({ color: (baseColor(palette(), slot) & ~(255 << shift)) | (n << shift) }),
        255,
        0,
        String,
      );
    }
    const solid = () => !active("pattern") || water();
    let picker = true;
    add({
      id: "fg-mat-choose",
      hidden: solid,
      label: () => (picker ? "Hide patterns" : "Browse patterns ›"),
      act() {
        picker = !picker;
      },
    });
    // Cache the small grayscale thumbnails independently of the live finish.
    for (const pattern of textures) {
      if (pattern === "image") continue;
      const preview = sampleBall(40);
      add({
        id: "fg-mat-type-" + pattern,
        kind: "tile",
        hidden: () => solid() || !picker,
        label: pattern[0].toUpperCase() + pattern.slice(1),
        on: () => (finish().pattern ?? "grain") === pattern,
        picture: () => preview(0xc6c6c6, { pattern, mix: 92, bump: 32, tint: 0x434343 }, undefined, false, false),
        act() {
          picker = false;
          return tune({ pattern });
        },
      });
    }
    let noise = true;
    add({
      id: "fg-mat-noise",
      hidden: () => !active("noise"),
      label: () => (noise ? "Close noise settings" : "Noise & gradient ›"),
      act() {
        noise = !noise;
      },
    });
    const fold = () => !active("noise") || !noise;
    add({
      id: "fg-mat-tint",
      kind: "field",
      holds: () => { const { tint } = finish(); return tint === undefined ? "" : hex(tint); },
      fits: "color",
      hidden: fold,
      label: () => "Second color · " + hex(finish().tint ?? 0xffffff),
      act(value) {
        if (!value || !/^#?[0-9a-f]{6}$/i.test(value.trim())) return f.refuse("Enter #RRGGBB.");
        return tune({ tint: parseInt(value.trim().replace("#", ""), 16) });
      },
    });
    add({
      id: "fg-mat-untint",
      hidden: () => fold() || finish().tint === undefined,
      label: "Remove second color",
      act: () =>
        edit((p) => {
          delete p.finishes?.[slot]?.tint;
        }),
    });
    for (const [key, label, start, max] of [
      ["seed", "Noise seed", 0, 255],
      ["contrast", "Contrast", 50, 100],
      ["warp", "Distortion", 0, 100],
      ["octave", "Fine noise", 0, 100],
      ["rotate", "Rotation", 0, 359],
    ] as const)
      slider(
        "fg-mat-" + key,
        label,
        fold,
        () => finish()[key] ?? start,
        (n) => tune({ [key]: n }),
        max,
        0,
        (n) => n + (key === "rotate" ? "°" : key === "seed" ? "" : "%"),
      );
    add({
      id: "fg-mat-pattern",
      hidden: solid,
      label: () => "Pattern · " + (finish().pattern ?? "grain"),
      act: () => tune({ pattern: cycle(palette().tile ? textures : textures.slice(0, -1), finish().pattern ?? "grain") }),
    });
    add({
      id: "fg-mat-image",
      hidden: () => solid() || f.inXR,
      kind: "file",
      accept: ["image"],
      label: () => (palette().tile ? "Replace shared stamp · PNG" : "Import relief stamp · PNG"),
      async act(_, file) {
        if (!file) return;
        const before = state(),
          target = slot;
        try {
          const tile = await stamp(file);
          if (before !== state() || target !== slot) return f.refuse("Material changed. Choose the file again.");
          await tune({ pattern: "image" }, tile);
        } catch {
          f.refuse("Choose a valid PNG up to 2 MB and 2048 × 2048.");
        }
      },
    });
    for (const [key, label, start] of [
      ["scale", "Pattern size", 100],
      ["mix", "Pattern mix", 50],
      ["bump", "Bump", 20],
      ["rough", "Roughness", 68],
      ["shine", "Specular", 12],
      ["reflect", "Sky reflection", 0],
    ] as const) {
      const defaults = { scale: 100, mix: 50, bump: 25, rough: 46, shine: 50, reflect: 36 };
      slider(
        "fg-mat-" + key,
        label,
        () => !(active(key==="bump"?"bump":key==="scale"||key==="mix"?"pattern":"reflect") ||
          (active("color") && (key==="scale" || key==="mix"))) ||
          slot === "deep" || (water() && (key === "scale" || key === "mix")),
        () => finish()[key] ?? (water() ? defaults[key] : start),
        (n) => tune({ [key]: n }),
        key === "scale" ? 400 : 100,
        key === "scale" ? 1 : 0,
      );
    }
    // Road pattern: everything that repeats on a road, shown from above,
    // with the controls that change it next to the picture.
    const noRoad = () => !active("road") || !street();
    const pave = () => slot as Pavement;
    const roadPicture = roadPreview(208);
    add({
      id: "fg-mat-road-preview",
      kind: "tile",
      hidden: noRoad,
      label: () => names[slot] + " from above · 7 m",
      picture: () =>
        roadPicture(pave(), baseColor(palette(), slot), finish(), f.blockout.road, f.blockout.roadRadius / 1000),
      act() {},
    });
    add({
      id: "fg-mat-road-repeat",
      kind: "line",
      hidden: noRoad,
      label: () => roadRepeat(pave(), finish(), f.blockout.road.line),
      act() {},
    });
    add({
      id: "fg-mat-road-plain",
      hidden: noRoad,
      label: "Plain",
      on: () => !textureRepeat(finish()),
      act: () => tune({ mix: 0 }),
    });
    for (const pattern of roadPatterns)
      add({
        id: "fg-mat-road-type-" + pattern,
        hidden: noRoad,
        label: pattern[0].toUpperCase() + pattern.slice(1),
        on: () => !!textureRepeat(finish()) && (finish().pattern ?? "grain") === pattern,
        act: () => tune({ pattern, mix: finish().mix || 50 }),
      });
    slider(
      "fg-mat-road-size",
      "Repeat size",
      () => noRoad() || !textureRepeat(finish()),
      () => finish().scale ?? 100,
      (n) => tune({ scale: n }),
      400,
      10,
      (n) => {
        const r = textureRepeat({ ...finish(), scale: n });
        return r ? Math.round(r.w * 100) + " × " + Math.round(r.h * 100) + " cm" : n + "%";
      },
    );
    slider(
      "fg-mat-road-mix",
      "Pattern strength",
      () => noRoad() || !textureRepeat(finish()),
      () => finish().mix ?? 50,
      (n) => tune({ mix: n }),
    );
    for (const turn of [0, 45, 90] as const)
      add({
        id: "fg-mat-road-turn-" + turn,
        hidden: () => noRoad() || !textureRepeat(finish()),
        label: "Turn " + turn + "°",
        on: () => (finish().rotate ?? 0) === turn,
        act: () => tune({ rotate: turn }),
      });
    add({
      id: "fg-mat-road-turn-note",
      kind: "line",
      hidden: () => noRoad() || !textureRepeat(finish()),
      label: "Turns follow the map, not each road's direction.",
      act() {},
    });
    const noLane = () => noRoad() || slot === "sidewalk";
    for (const line of lines)
      add({
        id: "fg-mat-road-line-" + line.toLowerCase(),
        hidden: noLane,
        label: "Lane paint · " + line,
        on: () => f.blockout.road.line === line,
        act() {
          f.blockout.road.line = line;
          refresh();
        },
      });
    add({
      id: "fg-mat-road-line-note",
      kind: "line",
      hidden: noLane,
      label: "Draw a road or use Pick existing road and Apply in Paint.",
      act() {},
    });

    // Ground layers: which material the natural ground takes at each slope
    // and height, with the rules that move the edges beside the chart. Set 0
    // is the world's own rules; sets 1–3 are painted on with the region
    // brush and keep whatever they leave out from the world.
    const noGround = () => !active("ground") || !ground();
    const rules = () => regionPaint(palette(), groundSet);
    const regionsList = () => palette().regions ?? [];
    const setName = (i: number) => (i ? regionsList()[i - 1]?.name ?? "Set " + i : "World");
    const setRule = (patch: Partial<GroundRegion>) =>
      edit((p) => {
        if (!groundSet) Object.assign(p, patch);
        else {
          p.regions = structuredClone(p.regions ?? []);
          p.regions[groundSet - 1] = { ...p.regions[groundSet - 1], ...patch };
        }
      }, true);
    for (const i of [0, 1, 2, 3])
      add({
        id: "fg-mat-ground-set-" + i,
        hidden: () => noGround() || (i > 0 && !regionsList()[i - 1]),
        label: () => setName(i),
        on: () => groundSet === i,
        act() {
          groundSet = i;
        },
      });
    add({
      id: "fg-mat-ground-new",
      hidden: () => noGround() || regionsList().length >= maxRegions,
      label: "+ New set",
      act: () =>
        edit((p) => {
          const list = (p.regions = structuredClone(p.regions ?? []));
          list.push({ name: "Set " + (list.length + 1) });
          groundSet = list.length;
        }, true),
    });
    const chart = groundChart(208);
    add({
      id: "fg-mat-ground-chart",
      kind: "tile",
      hidden: noGround,
      label: () => setName(groundSet) + " · slope across · height up",
      picture: () =>
        chart(rules(), {
          cover: baseColor(rules(), "grass"),
          earth: baseColor(rules(), "soil"),
          rock: baseColor(rules(), "rock"),
        }),
      act() {},
    });
    add({
      id: "fg-mat-ground-off",
      kind: "line",
      hidden: () => noGround() || state().surface === "natural",
      label: "Turn on Natural ground below to see these layers in the world.",
      act() {},
    });
    for (const i of [0, 1, 2, 3]) {
      const band = () => groundBands(rules())[i];
      add({
        id: "fg-mat-ground-band-" + i,
        hidden: () => noGround() || !band(),
        kind: "swatch",
        color: () => (band()?.slot === "snow" ? "#dbe6f8" : hex(baseColor(rules(), band()!.slot as Slot))),
        on: () => !groundSet && band()?.slot === slot,
        label: () => band()?.text ?? "",
        act() {
          // The world's layers open their shared material; a set's colours are its own, below.
          const b = band();
          if (!b || b.slot === "snow" || groundSet) return;
          slot = b.slot;
        },
      });
    }
    const degrees = (n: number) => n + "°";
    for (const [key, label, get, max] of [
      ["angle", "Rock starts", () => cliffAngle(rules()), 90],
      ["earthAngle", "Earth starts", () => rules().earthAngle ?? Math.max(0, cliffAngle(rules()) - 8), 90],
      ["blend", "Edge fade", () => rules().blend ?? 12, 45],
    ] as const)
      slider("fg-mat-ground-" + key, label, noGround, get, (n) => setRule({ [key]: n }), max, 0, degrees);
    slider(
      "fg-mat-ground-snow",
      "Snow line",
      () => noGround() || !rules().geology,
      () => Math.round((rules().geology?.snow ?? 25000) / 500),
      (n) => setRule({ geology: { ...(rules().geology ?? highland), snow: n * 500 } }),
      50,
      -16,
      (n) => (n >= 50 ? "Off" : n / 2 + " m"),
    );
    add({
      id: "fg-mat-ground-stone",
      hidden: () => noGround() || !groundSet,
      label: () => "Stone · " + (rules().geology?.stone ?? "from the world's colors"),
      act: () => {
        const g = rules().geology ?? highland;
        return setRule({ geology: { ...g, stone: rules().geology ? cycle(stones, g.stone) : g.stone } });
      },
    });
    add({
      id: "fg-mat-ground-cover-kind",
      hidden: () => noGround() || !groundSet || !rules().geology,
      label: () => "Ground · " + rules().geology!.cover,
      act: () => setRule({ geology: { ...rules().geology!, cover: cycle(covers, rules().geology!.cover) } }),
    });
    for (const [key, label, from] of [["cover", "Cover color", "grass"], ["earth", "Earth color", "soil"], ["rock", "Rock color", "rock"]] as const) {
      add({
        id: "fg-mat-ground-" + key,
        kind: "field",
        holds: () => hex(baseColor(rules(), from)),
        fits: "color",
        hidden: () => noGround() || !groundSet,
        label: () => label + " · " + hex(baseColor(rules(), from)),
        act(value) {
          if (!value || !/^#?[0-9a-f]{6}$/i.test(value.trim())) return f.refuse("Enter #RRGGBB.");
          return setRule({ [key]: parseInt(value.trim().replace("#", ""), 16) });
        },
      });
    }
    add({
      id: "fg-mat-ground-name",
      kind: "field",
      holds: () => regionsList()[groundSet - 1]?.name ?? "",
      hidden: () => noGround() || !groundSet,
      label: () => "Name · " + setName(groundSet),
      act(value) {
        const name = value?.trim() ?? "";
        if (!/^[A-Za-z0-9][A-Za-z0-9 '_-]{0,23}$/.test(name)) return f.refuse("Use 1–24 letters, numbers or spaces.");
        return setRule({ name });
      },
    });
    add({
      id: "fg-mat-ground-paint",
      hidden: () => noGround() || !groundSet,
      label: () => "Paint " + setName(groundSet) + " onto the land ›",
      act() {
        const b = f.blockout;
        f.materialsOpen = false;
        f.panel = "nature";
        f.setMode("off", "land");
        b.layer = "region";
        b.regionSet = groundSet;
        if (f.inXR) f.wrist.open();
        else f.openInspector?.("Paint");
        refresh();
      },
    });
    add({
      id: "fg-mat-ground-remove",
      tone: "warn",
      hidden: () => noGround() || !groundSet,
      label: () => "Remove " + setName(groundSet),
      act: () => {
        const gone = groundSet;
        groundSet = 0;
        return change((s) => {
          if (!s.paint?.regions) return;
          s.paint.regions.splice(gone - 1, 1);
          if (!s.paint.regions.length) delete s.paint.regions;
          // Strokes of the removed set restore the world's rules; later sets move down one.
          for (const m of s.marks ?? [])
            if (m.kind === "region" && m.set) m.set = m.set === gone ? 0 : m.set > gone ? m.set - 1 : m.set;
        });
      },
    });
    add({
      id: "fg-mat-ground-snow-note",
      kind: "line",
      hidden: () => noGround() || !!rules().geology,
      label: () => groundSet ? "Snow needs a stone: choose one above." : "Snow needs geological materials: choose a stone under Terrain rules.",
      act() {},
    });
    add({
      id: "fg-mat-ground-note",
      kind: "line",
      hidden: noGround,
      label: () => groundSet
        ? "Painted rock, soil and turf take this set's colors where it holds."
        : "Erosion, moisture and painted strokes can still change the ground in places.",
      act() {},
    });
    add({
      id: "fg-mat-clear",
      hidden: () => basics() || !palette().finishes?.[slot],
      label: () => "Reset " + names[slot],
      act: () => edit((p) => resetFinish(p, slot)),
    });
    return {
      focus(next: Slot, from?: MaterialBack, view?: "ground", set = 0) {
        dyed = undefined;
        choosing = false;
        layers.close();
        library = false;
        slot = next;
        channel = view ?? ((streets as readonly string[]).includes(next) ? "road" : "color");
        groundSet = set;
        back = from;
      },
    } satisfies MaterialEditor;
  }
  function water() {
    let open = false,
      which: "still" | "current" = "still";
    const b = f.blockout, one = () => b.ownWater, palette = surfacePaint, edit = surfaceEdit;
    const side = () => (one() ? (one()!.kind === "river" ? "current" : "still") : which);
    const hide = () => !open && !f.inXR;
    const chosen = () => b.isWet && !!b.chosenWater;
    // A lake at the sea's level lies still, or goes with the sea's waves.
    const goes = () => one()?.kind === "pool" && entry()?.kind === "sea";
    add({ id: "fg-wave-one", hidden: () => !chosen(), label: () => waterName(b.chosenWater!), on: () => b.oneWater, act() { b.oneWater = true; } });
    add({ id: "fg-wave-all", hidden: () => !chosen(), label: "The whole world", on: () => !b.oneWater, act() { b.oneWater = false; } });
    add({
      id: "fg-wave-which",
      kind: "line",
      hidden: () => !chosen(),
      label: () => (!one() ? "For every water without settings of its own." : goes() ? "It goes with the sea and looks like it. Its own settings wait." : entry() ? "It has settings of its own." : "It looks like the world's water until you change something here."),
      act() {},
    });
    add({
      id: "fg-wave-back",
      hidden: () => !entry(),
      label: "Back to the world's settings",
      act: () => change((s) => {
        const i = ownIndex(s.waters, one()!);
        if (i >= 0) s.waters!.splice(i, 1);
        if (!s.waters?.length) delete s.waters;
      }),
    });
    add({
      id: "fg-wave-pick",
      hidden: () => !b.isWet,
      label: () => (b.tool === "water" ? "Point at a water" : b.chosenWater ? "Choose another water" : "Choose one water by pointing"),
      act: () => f.setMode("off", b.tool === "water" ? null : "water"),
    });
    const wave = () =>
      palette().waterFX?.[side()] ?? (side() === "still" ? waves.Lake : { ...waves.River, height: 0, size: 5, speed: 100, foam: 0 });
    const set = (patch: Partial<Waves>) =>
      edit((p) => {
        p.waterFX = { ...p.waterFX, [side()]: { ...wave(), ...patch } };
      });
    add({
      id: "fg-wave-kind",
      hidden: () => !!one(),
      label: () => (which === "still" ? "Settings of lakes & sea · switch to rivers" : "Settings of rivers & streams · switch to lakes"),
      act() {
        which = which === "still" ? "current" : "still";
      },
    });
    // Only a world with a water level has a sea. Its rivers and lakes keep their own water.
    const wide = () => newKinds.open && side() === "still" && f.blockout.isSea() && (!one() || one()!.kind === "sea");
    const rolls = () => palette().waterFX?.surf !== undefined;
    for (const [id, label, on] of [["fg-wave-sea", "Rolling sea", true], ["fg-wave-calm", "Lake water", false]] as const)
      add({
        id,
        hidden: () => !wide(),
        label,
        on: () => rolls() === on,
        act() {
          if (rolls() === on) return;
          // The sea is one: at rest for itself, it is at rest for the world too.
          if (one() && !on) return change((s) => {
            delete s.paint?.waterFX?.surf;
            delete s.waters?.[ownIndex(s.waters, one()!)]?.fx?.surf;
          });
          return edit((p) => { p.waterFX = rollingSea(p.waterFX); });
        },
      });
    add({
      id: "fg-wave-look",
      hidden: () => !one(),
      label: () => "Look · " + (palette().water ?? "Lagoon"),
      act: () => edit((p) => { p.water = cycle(waterChoices(), p.water ?? "Lagoon"); }),
    });
    add({
      id: "fg-wave-goes",
      hidden: () => one()?.kind !== "pool" || (worldPaint().waterFX?.surf ?? b.water.seaEntry?.fx?.surf) === undefined,
      label: () => "Rolls with the sea · " + (goes() ? "On" : "Off"),
      on: goes,
      act: () => {
        const at = one()!, on = goes();
        return change((s) => {
          const w = changeWater(s, at, () => {}, b.water.seaEntry, b.water.dry);
          if (on) delete w.kind;
          else w.kind = "sea";
        });
      },
    });
    add({
      id: "fg-wave-why",
      kind: "line",
      hidden: () => !newKinds.open || !!one() || which !== "still" || wide() || !rolls(),
      label: "The rolling sea needs a water level. Without one, this map shows lake water.",
      act() {},
    });
    slider(
      "fg-wave-height",
      "Wave height",
      () => false,
      () => wave().height,
      (n) => set({ height: n }),
      () => (side() === "still" ? 600 : 200),
      0,
      (n) => n / 10 + " cm",
    );
    slider(
      "fg-wave-size",
      "Wavelength",
      () => false,
      () => wave().size,
      (n) => set({ size: n }),
      20,
      () => (side() === "still" ? 4 : 1),
      (n) => n + " m",
    );
    for (const name of ["Lake", "Ocean", "River", "Stream"] as const)
      add({
        id: "fg-wave-" + name.toLowerCase(),
        hidden: () => (side() === "still") !== (name === "Lake" || name === "Ocean"),
        label: { Lake: "Set to still", Ocean: "Set to ocean waves", River: "Set to river waves", Stream: "Set to stream waves" }[name],
        act: () => set(waves[name]),
      });
    slider(
      "fg-wave-surf",
      "Shore waves",
      () => !wide() || !rolls(),
      () => palette().waterFX?.surf ?? 0,
      (n) => edit((p) => { p.waterFX = { ...p.waterFX, surf: n }; }),
    );
    for (const [id, slot, label] of [["fg-wave-shallow", "water", "Shallow color"], ["fg-wave-deep", "deep", "Deep color"]] as const)
      add({ id, kind: "swatch", label, color: () => hex(baseColor(palette(), slot)), act: () => openMaterial(slot, "Waves", undefined, 0, one()) });
    slider(
      "fg-wave-clarity",
      "Depth fade",
      () => false,
      () => fadeDepth(palette().waterFX?.clarity ?? 65),
      (n) => edit((p) => { p.waterFX = { ...p.waterFX, clarity: clarityFor(n) }; }),
      fades.most,
      fades.least,
      (n) => (n / 10).toFixed(1) + " m deep",
    );
    if (bedLightBuild) add({
      id: "fg-wave-caustics",
      label: () => "Shallow caustics · " + (waterGlassOn("caustics") ? "Enhanced" : "Standard") + " · This device",
      on: () => waterGlassOn("caustics"),
      act: () => setWaterGlass("caustics", !waterGlassOn("caustics")),
    });
    // The waves' own way, or the wind's.
    const own = () => (one() ? entry()?.fx?.heading : palette().waterFX?.heading), stream = () => one()?.kind === "river";
    add({
      id: "fg-wave-wind",
      hidden: () => !waveSettings.open || stream(),
      label: () => (one() ? "Waves go as the world's · " : "Follow the wind · ") + (own() === undefined ? "On" : "Off"),
      on: () => own() === undefined,
      act: () => edit((p) => {
        const { heading, ...rest } = p.waterFX ?? {};
        p.waterFX = own() === undefined ? { ...rest, heading: ((heading ?? state().wind?.heading ?? 90) + (one() ? 45 : 0)) % 360 } : rest;
      }),
    });
    const compass = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    slider(
      "fg-wave-heading",
      "Waves go toward",
      () => !waveSettings.open || own() === undefined || stream(),
      () => Math.round((own() ?? 0) / 45) % 8,
      (n) => edit((p) => { p.waterFX = { ...p.waterFX, heading: n * 45 }; }),
      7,
      0,
      (n) => compass[n] + " · " + n * 45 + "°",
    );
    sliderStep.set("fg-wave-heading", 1);
    add({
      id: "fg-wave-open",
      hidden: () => f.inXR,
      label: () => (open ? "Close water tuning" : "More water settings ›"),
      act() {
        open = !open;
      },
    });
    for (const [k, name] of [
      ["noise", "Chop"],
      ["speed", "Speed"],
      ["foam", "Foam"],
    ] as const)
      slider(
        "fg-wave-" + k,
        name,
        hide,
        () => wave()[k],
        (n) => set({ [k]: n }),
        k === "speed" ? 200 : 100,
      );
    slider(
      "fg-wave-steep",
      "Steep crests",
      () => hide() || !waveSettings.open || !wide() || !rolls(),
      () => palette().waterFX?.steep ?? 50,
      (n) => edit((p) => { p.waterFX = { ...p.waterFX, steep: n }; }),
    );
    for (const [key, label, start] of [
      ["edge", "Shore foam", 55],
      ["reach", "Surf width", 40],
      ["scatter", "Shore scatter", 0],
    ] as const)
      slider(
        "fg-wave-" + key,
        label,
        // The rolling sea has its own surf, as wide as its waves are far apart.
        () => hide() || (key === "reach" && wide() && rolls()) || (key === "scatter" && !!one()),
        () => palette().waterFX?.[key] ?? start,
        (n) =>
          edit((p) => {
            p.waterFX = { ...p.waterFX, [key]: n };
          }),
      );
    const sets = ["Pebbles", "Shells", "Driftwood", "Mixed"] as const;
    add({
      id: "fg-wave-debris",
      hidden: () => hide() || !!one() || !palette().waterFX?.scatter,
      label: () => "Scatter · " + (palette().waterFX?.debris ?? "Mixed"),
      act: () =>
        edit((p) => {
          p.waterFX = { ...p.waterFX, debris: cycle(sets, p.waterFX?.debris ?? "Mixed") };
        }),
    });
    for (const k of ["shore", "bed"] as const) {
      const current = () => palette().waterFX?.[k] ?? banks(palette().water ?? "Lagoon")[k];
      add({
        id: "fg-wave-" + k,
        hidden: () => hide() || !!one(),
        label: () => names[k] + " · " + current(),
        act: () =>
          edit((p) => {
            p.waterFX = { ...p.waterFX, [k]: cycle(deposits, current()) };
            if (p.finishes?.[k]) delete p.finishes[k].color;
          }),
      });
    }
    add({
      id: "fg-wave-reset",
      hidden: () => hide() || !!one() || !palette().waterFX,
      label: "Restore water defaults",
      act: () =>
        edit((p) => {
          delete p.waterFX;
        }),
    });
  }
  function sky() {
    const shown=()=>f.blockout.skyState??skyFor(state());
    const editSky:Change=apply=>change(s=>{
      const view=skyFor(s,f.blockout.skyMode);
      if(view!==s){s.azimuth=view.azimuth;s.atmosphere=view.atmosphere;}
      apply(s);
    });
    const d = () => shown().atmosphere;
    const current = (): Day => d() ?? noon;
    const always = () => false;
    const set = (patch: Partial<Day>) =>
      editSky((s) => {
        s.atmosphere = { ...noon, ...s.atmosphere, ...patch };
      });
    slider("fg-day-time", "Time of day", always, () => current().minutes, (minutes) => set({ minutes }), 1439, 0, time);
    for (const [name, minutes] of [["Dawn", 390], ["Noon", 720], ["Dusk", 1050], ["Night", 0]] as const)
      add({
        id: "fg-day-preset-" + name.toLowerCase(), label: name,
        on: () => d()?.minutes === minutes,
        act: () => set({ minutes }),
      });
    slider("fg-day-brightness", "Brightness", always, () => brightness(shown()), (n) =>
      editSky(s => {
        s.atmosphere ??= { ...noon };
        setBrightness(s, n);
      }), 300);
    // Soft is how every world was lit before the deep light (world format 19). Deep is what a world without a word on it has.
    for (const [id, label, soft] of [["deep", "Deep light", false], ["soft", "Soft light, as before", true]] as const)
      add({ id: "fg-day-light-" + id, label, hidden: () => !d() || !!d()?.space, on: () => (state().light === "soft") === soft,
        act: () => editSky(s => { if (soft) s.light = "soft"; else if (s.light === "soft") delete s.light; }) });
    slider("fg-day-bearing", "Sun path", () => !d(), () => shown().azimuth,
      (n) => editSky(s => { s.azimuth = n; }), 359, 0, n => n + "°");
    add({
      id: "fg-day-shadow", label: "Sun shadows",
      on: () => castsShadows(shown()),
      act: () => editSky(s => castShadows(s, !castsShadows(s))),
    });
    add({ id: "fg-day-info", kind: "line", act() {},
      label: () => d() ? "Time sets the light and sky. Shadows show when you walk." : "Flat sky active. Set a time or adjust clouds to switch to daylight." });
    const weather = () => state().climate;
    const space = () => !!d()?.space;
    const body = () => d()?.body ?? "Moon";
    const absent = () => body() === "None";
    const planet = () => body() === "Planet";
    add({ id: "fg-day-orbit-space", label: "Airless space", on: space, act: () => set({space: !space()}) });
    add({ id: "fg-day-orbit-info", kind: "line", act() {},
      label: () => space() ? "Clouds, haze and weather are paused." : "Choose Night to see the stars and moon." });
    for (const name of skyBodies)
      add({ id: "fg-day-orbit-body-" + name, label: name, on: () => body() === name, act: () => set({body:name}) });
    add({ id: "fg-day-orbit-rings", label: "Planetary rings", hidden: () => !planet(),
      on: () => !!d()?.rings, act: () => set({rings:!d()?.rings}) });
    const degree = (n: number) => n + "°";
    for (const [key, label, fallback, format] of [
      ["stars", "Starlight", () => 70, percent],
      ["diameter", "Apparent diameter", () => planet() ? 20 : 6, degree],
      ["bearing", "Direction", () => 0, degree],
      ["altitude", "Elevation", () => 22, degree],
      ["phase", "Starting phase", () => 50, (n: number) => percent(n)],
      ["cycle", "Phase cycle", () => 0, (n: number) => n + " min"],
    ] as const) {
      const [min,max] = orbitLimits[key];
      slider("fg-day-orbit-" + key, label, key === "stars" ? always : absent,
        () => d()?.[key] ?? fallback(), n => set({ [key]: n }), max, min, format);
    }
    add({ id: "fg-day-orbit-help", kind: "line", hidden: absent, act() {},
      label: "50% is full. Choose 0 min to hold the phase." });
    add({
      id: "fg-day-orbit-image", hidden: () => !planet() || f.inXR,
      kind: "file", accept: ["image"],
      label: () => d()?.globe ? "Replace planet map · PNG" : "Import planet map · PNG",
      async act(_,file) {
        if (!file) return;
        const before = state();
        try {
          const globe = packGlobe(await readStamp(file,64));
          if (before !== state()) return f.refuse("World changed. Choose the file again.");
          await set({ globe, body: "Planet" });
        } catch {
          f.refuse("Choose a valid PNG up to 2 MB and 2048 × 2048.");
        }
      },
    });
    add({ id: "fg-day-orbit-reset", label: "Restore procedural planet", hidden: () => !planet() || !d()?.globe,
      act: () => editSky(s => {if (s.atmosphere) delete s.atmosphere.globe;}) });
    const off = () => space() || !weather();
    const forecast = (patch: Partial<Climate>) =>
      editSky((s) => {
        s.atmosphere ??= { ...noon };
        s.climate = { kind: "Rain", amount: 55, sound: 35, channel: 0, ...s.climate, ...patch };
      });
    for(const kind of ["Clear",...fronts] as const) add({
      id:"fg-day-weather-"+kind, hidden:space, label:kind, on:()=>(weather()?.kind??"Clear")===kind,
      act:()=>kind==="Clear"?editSky(s=>{delete s.climate;}):forecast({kind})
    });
    slider(
      "fg-day-amount",
      "Intensity",
      off,
      () => weather()!.amount,
      (n) => forecast({ amount: n }),
    );
    slider("fg-day-fog","Fog density",off,
      ()=>weather()?.fog??Math.round((weather()?.amount??0)*({Rain:33,Snow:42,Ash:59,Dust:87,Fog:117}[weather()?.kind??"Fog"])/117),
      n=>forecast({fog:n}));
    add({id:"fg-day-fog-reset",label:"Use weather fog",hidden:()=>space()||weather()?.fog===undefined,
      act:()=>editSky(s=>{if(s.climate)delete s.climate.fog;})});
    slider(
      "fg-day-sound",
      "Weather sound",
      off,
      () => weather()!.sound,
      (n) => forecast({ sound: n }),
    );
    slider(
      "fg-day-signal",
      "Signal (0 always on)",
      off,
      () => weather()!.channel,
      (n) => forecast({ channel: n }),
      16,
      0,
      String,
    );
    add({ id: "fg-day-front-info", hidden: space, kind: "line", act() {}, label: "Rain and snow add cloud cover and dim the sun." });
    for (const [k, name] of daySliders)
      slider("fg-day-" + k, name, space, () => current()[k] ?? 0, n => set({ [k]: n }), 100, k === "scale" ? 1 : 0);
    for (const [key, label] of [["strength", "Wind strength"], ["heading", "Blow toward"], ["gust", "Gusts"]] as const)
      slider("fg-day-wind-" + key, label, space, () => (state().wind ?? calm)[key],
        n => change(s => { s.wind = { ...calm, ...s.wind, [key]: n }; }),
        key === "heading" ? 359 : 100, 0, key === "heading" ? n => n + "°" : percent);
    add({
      id: "fg-day-toggle",
      label: () => d() ? "Switch to flat sky" : "Use daylight",
      act: () => d() ? editSky(s => { delete s.atmosphere;
        // A flat sky with every legacy default would be treated as untouched.
        if(!hasChosenSky(s))s.azimuth=skyFor(s,1).azimuth; }) : set({}),
    });
  }
  function slopes() {
    const hide = () => state().surface !== "natural";
    const angle = (n: number) => n + "°";
    for (const [key, label, get, max, format] of [
      ["angle", "Rock starts", () => cliffAngle(palette()), 90, angle],
      ["earthAngle", "Earth starts", () => palette().earthAngle ?? Math.max(0, cliffAngle(palette()) - 8), 90, angle],
      ["blend", "Slope feather", () => palette().blend ?? 12, 45, angle],
      ["variation", "Edge breakup", () => palette().variation ?? 50, 100, percent],
      ["bedding", "Rock layers", () => palette().bedding ?? 65, 100, percent],
    ] as const)
      slider(
        "fg-slope-" + key,
        label,
        // A world with a list of materials has these in the list (terrain-panel.ts).
        () => hide() || (key !== "bedding" && hasLayers(palette())),
        get,
        (n) =>
          edit((p) => {
            p[key] = n;
          }),
        max,
        0,
        format,
      );
  }
  function radius(land: boolean) {
    const b = f.blockout;
    const forest = () => land && b.layer === "forest";
    const mm = () => (land ? b.radius : Math.round(f.radiusM * 1000));
    const active = () => (land ? b.tool === "land" && !b.roadActive && !(b.layer === "river" && b.riverMode === "rock") : f.mode !== "off");
    const set = (v: number) => {
      const n = Math.round(v / 250) * 250;
      if (!Number.isFinite(n) || n < (forest() ? 2000 : land ? 250 : 500) || n > 1000000)
        return f.refuse("Use a positive radius up to the recipe precision limit of 1 km.");
      if (land) {
        if (forest()) b.forestRadius = n;
        else if (b.layer === "river" && b.riverMode === "layer") b.ribbonRadius = n;
        else b.landRadius = n;
      } else f.radiusM = n / 1000;
      f.resize(0);
    };
    const id = land ? "fg-range-land" : "fg-range-sculpt";
    slider(
      id,
      "Radius",
      () => !active(),
      () => Math.round(mm() / 250),
      async (n) => set(n * 250),
      () => Math.max(!land && f.shapingGround ? f.mapSide*2 : 256, Math.ceil(mm() / 250)),
      () => (forest() ? 8 : land ? 1 : 2),
      (n) => n / 4 + " m",
    );
    add({
      id: id + "-entry",
      kind: "field",
      hidden: () => !active() || f.inXR,
      label: "Set radius in metres",
      act: (v) => {
        if (v) set(Number(v) * 1000);
      },
    });
  }
  return {
    materials: () => (editor = materials()),
    water, sky, slopes, radius, slider, link, openMaterial,
    /** Open Ground layers on one set (0 is the world's own rules). */
    openGround: (set: number, owner: string) => (f.openTerrain ? f.openTerrain(set) : openMaterial("rock", owner, "ground", set)),
    reset: (slot: Slot, natural = false) => edit((p) => resetFinish(p, slot), natural),
  };
}
