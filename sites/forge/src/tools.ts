import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { library } from "./kits.js";
import {calm,voices,woodlandSounds,type WindSettings} from "./wind-settings.js";
import { waters, type WaterStyle, choices, cliffAngle, cliffAngles, construction, original } from "./catalog.js";
import type { Tool } from "./blockout.js";
import { distance, fitTrail, knots, reshape } from "./voxel/sketch.js";
import { rotate, translate } from "./voxel/frame.js";
import { connection, toggleConnection } from "./voxel/architecture.js";
import { removeBrush, resize } from "./voxel/joints.js";
import { faces, MAX_BLOCKS, MAX_LIGHTS, type Layer, type Studio } from "./voxel/studio.js";

function cycle<T>(options: readonly T[], v: T) {
  return options[(options.indexOf(v) + 1) % options.length];
}
const skies = [0x637184, 0xbad7f4, 0x303238, 0x101628, 0xdb976b];
const tones = [0xffdda0, 0xffffff, 0x9bcfff, 0xff8855, 0x86ffbc, 0xbb88ff];
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0").toUpperCase();
const metres = (n: number) => n / 1000 + " m";

export function authoring(kit: WorldKit, f: Forge) {
  const b = f.blockout,
    c = kit.controls;
  const change = async (apply: (s: Studio) => void) => {
    try {
      const s = structuredClone(b.state);
      apply(s);
      await f.change(s);
    } catch (e) {
      f.refuse((e as Error).message);
    }
  };
  c.addSection({
    id: "forge",
    label: "Editor",
    icon: "raise",
    note: () =>
      f.panel==="nature" ? "Paint a pond or drag a river downhill. A steep drop makes a waterfall. Grow or shrink plants with a stroke." :
      f.panel === "kits" ? "Select a sample, then apply paint or tools. Undo restores previous paint." :
      f.panel === "build"
        ? b.tool === "select" && b.selectedBlock
          ? b.selectedBlock.sketch ? "Drag gold points to reshape. Mint lifts · Violet rotates." : "Drag the selection to move it. Gold resizes · Mint lifts · Violet rotates."
          : b.sketching ? b.tool==="room" || b.tool==="floor" ? "Trace the perimeter. Release to close." : "Trace a line and release. Select to reshape." : b.state.blocks.length + " / " + MAX_BLOCKS + " brushes · Drag to draw. Mint marks the opening. Grid lines every 25 cm, 1 m and 4 m."
        : f.panel === "lighting"
          ? b.state.lights.length + " / " + MAX_LIGHTS + " lights · Select a bulb to adjust it. Tap a surface to place a light."
          : f.mode==="erode" ? "Drag to weather the ground. Repeat for deeper cuts. Natural ground shows the kit across the landscape."
          : b.tool==="plant" ? "Tap or drag on open ground. Switch plants or erase a patch. Undo restores the whole stroke."
          : "Hold trigger or drag to sculpt. Grip or drag in God’s eye to move. Spread grips, pinch or scroll to zoom.",
  });
  const actions: UiAction[] = [];
  for (const panel of ["build", "terrain", "nature", "lighting", "kits"] as const)
    actions.push({
      id: "fg-tab-" + panel,
      section: "forge",
      label: panel[0].toUpperCase() + panel.slice(1),
      icon: panel === "terrain" ? "raise" : panel === "build" ? "room" : "look",
      on: () => f.panel === panel,
      act() {
        if (panel !== f.panel && b.tool !== "select") f.setMode("off");
        f.panel = panel;
      },
    });
  actions.push(
    { id: "fg-release", section: "forge", icon: "close", label: "Put tool away", hidden: () => !f.editing && !f.view.landing, act: () => f.setMode("off") },
    { id: "fg-explore", section: "forge", hidden: () => f.panel === "kits", icon: "step", label: () => f.exploring ? "Edit world" : "Explore on foot", act: () => f.explore(!f.exploring) },
  );
  let section = "build";
  const add = (row: UiAction) => {
    const panel = section;
    actions.push({ ...row, section: "forge", hidden: () => f.panel !== panel || !!row.hidden?.() });
  };
  function sectionFor(id: Tool) {
    return id === "light" ? "lighting" : id === "select" ? f.panel : "build";
  }
  function tool(id: Tool, label: string, icon: UiAction["icon"]) {
    add({
      id: "fg-" + section + "-" + id,
      label,
      icon,
      on: () => b.tool === id,
      act: () => {
        f.panel = sectionFor(id);
        f.setMode("off", b.tool === id ? null : id);
      },
    });
  }
  const noBlock = () => !b.selectedBlock;
  function transform(isLight: boolean) {
    const tab = section;
    const hidden = () => (isLight ? !b.selectedLight : !b.selectedBlock);
    for (const [axis, name] of [
      ["x", "X"],
      ["z", "Z"],
      ["y", "Y"],
    ] as const) {
      for (const d of [-1, 1]) {
        add({
          id: "fg-" + tab + axis + (d < 0 ? "-minus" : "-plus"),
          hidden,
          label: () => "Move " + name + (d < 0 ? " −" : " +") + metres(b.snap),
          act: () =>
            change((s) => {
              const o = (isLight ? s.lights : s.blocks)[b.pick!.index];
              const delta = d * b.snap;
              if ("type" in o && axis !== "y") {
                translate(s,b.pick!.index,axis === "x" ? delta : 0,axis === "z" ? delta : 0);
                return;
              }
              o[axis] += delta;
              if ("type" in o && axis === "y" && o.type === "room") {
                // Keep the base and bottom landing fixed when raising a room.
                if (o.base) {
                  o.base += delta;
                  if (o.base <= o.thickness) delete o.base;
                }
                if (o.steps) {
                  o.steps += delta;
                  if (o.steps < 100) delete o.steps;
                }
              }
            }),
        });
      }
    }
    add({
      id: "fg-" + tab + "-delete",
      label: isLight ? "Remove selected light" : "Remove selected brush",
      icon: "close",
      tone: "warn",
      hidden,
      act: () =>
        change((s) => {
          if (isLight) s.lights.splice(b.pick!.index, 1);
          else removeBrush(s, b.pick!.index);
          b.pick = null;
        }),
    });
  }
  tool("wall", "Wall", "panel");
  tool("room", "Room", "room");
  tool("floor", "Floor", "full");
  tool("select", "Select", "pin");
  tool("path", "Path", "raise");
  add({
    id: "fg-trace", label: "Trace", icon: "raise",
    hidden: () => b.tool!=="wall" && b.tool!=="floor" && b.tool!=="room",
    on: () => b.tracing,
    act() { b.tracing=!b.tracing; b.alignment.reset(); },
  });
  add({
    id: "fg-align", label: () => "Alignment · "+b.alignment.mode, icon:"pin",
    act() {
      b.alignment.mode=cycle(["Hints","Magnet","Off"] as const,b.alignment.mode);
      b.alignment.reset();
    },
  });
  add({
    id:"fg-path-follow",label:"Follow terrain",hidden:()=>b.tool!=="path",
    on:()=>b.follow,act(){ b.follow=!b.follow; },
  });
  add({
    id:"fg-path-refit",label:"Fit path to terrain",hidden:()=>!b.selectedBlock?.sketch?.width,
    act:()=>change(s=>{ if (b.terrain) fitTrail(s.blocks[b.pick!.index],b.terrain); }),
  });
  add({
    id:"fg-path-width",kind:"field",
    hidden:()=>b.tool!=="path" && !(b.tool==="select" && b.selectedBlock?.sketch?.width),
    label:()=>"Path width · "+metres(b.tool==="select"?b.selectedBlock?.sketch?.width ?? b.pathWidth:b.pathWidth),
    act(value) {
      const width=Math.round(Number(value)*1000);
      if (!Number.isSafeInteger(width) || width<400 || width>6000) return f.refuse("Enter a width of 0.4–6 m.");
      if (b.tool!=="select") { b.pathWidth=width; return; }
      return change(s=>{
        const i=b.pick!.index, p=s.blocks[i];
        s.blocks[i]=reshape(p,knots(p),width);
        if (b.follow && b.terrain) fitTrail(s.blocks[i],b.terrain);
      });
    },
  });
  add({
    id: "fg-free", icon: "size",
    label: "Snap to grid",
    on: () => !b.free,
    act() { b.free = !b.free; },
  });
  add({
    id: "fg-guides", icon: "look", label: "Measured lines",
    on: () => !!b.guides.value, act() { b.guides.value = b.guides.value ? 0 : 1; },
  });
  add({
    id: "fg-angle", kind: "field", hidden: noBlock,
    label: () => (b.state.joints?.some(pair => pair.includes(b.pick?.index ?? -1)) ? "Group angle" : "Angle") +
      " · " + (b.selectedBlock?.frame?.angle ?? 0)/100 + "°",
    act: value => change(s => {
      if (!value?.trim() || !Number.isFinite(Number(value))) throw Error("Enter an angle in degrees.");
      rotate(s,b.pick!.index,Math.round(Number(value)*100));
    }),
  });
  add({
    id: "fg-entrance",
    label: () => "New doors · " + (b.door === "Auto" ? "Face floor" : b.door),
    hidden: () => b.tool !== "room" || b.tracing,
    act() { b.door = cycle(["Auto", ...faces], b.door); },
  });
  add({
    id: "fg-turn",
    label: () => "Turn door · " + (b.selectedBlock?.sketch ? "edge "+(b.selectedBlock.sketch.entrance!+1) : b.selectedBlock?.door ?? "+Z"),
    hidden: () => b.selectedBlock?.type !== "room",
    act: () => change(s => {
      const p = s.blocks[b.pick!.index];
      if (p.sketch) {
        const pts=knots(p);
        for (let j=1;j<pts.length;j++) {
          const i=(p.sketch.entrance!+j)%pts.length;
          if (distance(pts[i],pts[(i+1)%pts.length])>=1500+2*p.thickness) {
            p.sketch.entrance=i;
            if (p.steps) p.steps=f.supportDepth(p,true);
            return;
          }
        }
        throw Error("No other edge fits this doorway.");
      }
      if (p.steps) throw Error("Remove the stairs before turning the entrance.");
      p.door = cycle([...faces], p.door ?? "+Z");
    }),
  });
  // Only offer shared walls that are actually present. Cache by immutable
  // studio revision and selection, so the wrist does no per-frame scans.
  let cached: Studio | undefined, selected = -1;
  let neighbours: ReturnType<typeof connection>[] = [];
  const room = () => b.selectedBlock?.type === "room";
  const neighbour = (side: number) => {
    if (!room() || b.selectedBlock?.sketch) return;
    const index = b.pick!.index;
    if (cached !== b.state || selected !== index) {
      selected = index;
      cached = b.state;
      neighbours = faces.map(face => connection(b.state,index,face));
    }
    return neighbours[side];
  };
  faces.forEach((face, side) => add({
    id: "fg-join-" + side, icon: "room",
    hidden: () => !neighbour(side),
    label: () => (neighbour(side)?.remove ? "Disconnect" : "Connect rooms") + " · " + face,
    act: () => change(s => toggleConnection(s,b.pick!.index,face)),
  }));
  add({
    id: "fg-cutaway", icon: "look", hidden: () => !f.view.active || !b.hasRoof,
    label: () => b.roofs.cutaway ? "Show roofs" : "Look inside",
    act() { b.cutaway(!b.roofs.cutaway); },
  });
  for (const [key, name, remove] of [
    ["roof","Cover room","Open roof"], ["windows","Bring in daylight","Close windows"],
    ["base","Support room","Remove foundation"], ["steps","Reach entrance","Remove stairs"],
    ["trim","Frame openings","Remove trim"],
  ] as const) add({
    id: "fg-room-" + key,
    hidden: () => !room(),
    label: () => b.selectedBlock?.[key] ? remove : name,
    act: () => change(s => {
      const p = s.blocks[b.pick!.index];
      if (p[key]) delete p[key];
      else if (key === "base" || key === "steps") p[key] = f.supportDepth(p,key === "steps");
      else p[key] = true;
    }),
  });
  const current = () => construction.findIndex(({ settings: s }) =>
    b.snap === s.snap && b.height === s.height && b.thickness === s.thickness && b.finish === s.finish);
  add({
    id: "fg-preset",
    label: () => "New brushes · " + (b.profile ?? ["Standard", "Fine"][current()] ?? "Custom"),
    act() {
      b.profile = undefined;
      Object.assign(b, construction[(current() + 1) % construction.length].settings);
    },
  });
  add({
    id: "fg-snap",
    icon: "size",
    label: () => "Snap · " + metres(b.snap),
    hidden: () => b.free,
    act() {
      b.snap = cycle(choices.snap, b.snap);
    },
  });
  add({
    id: "fg-height",
    icon: "raise",
    label: () => "Wall height · " + metres(b.height),
    act() {
      b.height = cycle(choices.height, b.height);
    },
  });
  add({
    id: "fg-width",
    icon: "size",
    label: () => "Thickness · " + metres(b.thickness),
    act() {
      b.thickness = cycle(choices.thickness, b.thickness);
    },
  });
  add({
    id: "fg-finish",
    icon: "panel",
    label: () => "Brush material · " + b.finish,
    act() {
      b.finish = b.finish === "gray" ? "orange" : "gray";
    },
  });
  add({
    id: "fg-surface",
    icon: "look",
    label: () => "Terrain material · " + b.state.surface,
    act: () =>
      change((s) => {
        s.surface = cycle(["orange", "natural", "gray"], s.surface);
      }),
  });

  add({
    id: "fg-size",
    kind: "line",
    hidden: noBlock,
    label: () => {
      const p = b.selectedBlock;
      return p ? p.type + " · " + [p.w, p.d, p.h].map(metres).join(" × ") + " · " + p.finish : "";
    },
    act() {},
  });
  add({
    id: "fg-repaint",
    icon: "panel",
    label: () => "Repaint " + (b.selectedBlock?.finish === "gray" ? "orange" : "gray"),
    hidden: noBlock,
    act: () =>
      change((s) => {
        const p = s.blocks[b.pick!.index];
        delete p.tint;
        p.finish = p.finish === "gray" ? "orange" : "gray";
      }),
  });
  for (const [axis, name] of [
    ["w", "Width"],
    ["d", "Depth"],
    ["h", "Height"],
  ] as const) {
    add({
      id: "fg-size-" + axis,
      kind: "field",
      label: () => name + " · " + metres(b.selectedBlock?.[axis] ?? 0),
      hidden: () => noBlock() || (!!b.selectedBlock?.sketch && axis!=="h"),
      act: (v) =>
        change((s) => {
          const mm = Math.round(Number(v) * 1000);
          if (!Number.isFinite(mm) || mm < 100) throw Error("Enter a dimension in metres.");
          const i = b.pick!.index;
          resize(s, i, { ...s.blocks[i], [axis]: mm });
        }),
    });
  }
  add({
    id:"fg-cladding",hidden:noBlock,
    label:()=>"Surface · "+(b.selectedBlock?.cladding ?? "Inherit"),
    act:()=>change(s=>{
      const p=s.blocks[b.pick!.index];
      const next=cycle(["boards","stone","panels",undefined] as const,p.cladding);
      if(next)p.cladding=next;
      else delete p.cladding;
    }),
  });
  add({
    id: "fg-pin-tint",
    hidden: noBlock,
    label: () => b.selectedBlock?.tint === undefined ? "Pin this color" : "Use kit color",
    act: () => change(s => {
      const p = s.blocks[b.pick!.index];
      if (p.tint === undefined) p.tint = (s.paint ?? original)[p.finish];
      else delete p.tint;
    }),
  });
  transform(false);
  section = "terrain";
  add({id:"fg-smooth",label:"Smooth terrain",icon:"size",on:()=>f.mode==="smooth",
    act:()=>f.setMode(f.mode==="smooth"?"off":"smooth")});
  add({ id: "fg-erode", label: "Erode", icon: "dig",
    on: () => f.mode === "erode",
    act: () => f.setMode(f.mode === "erode" ? "off" : "erode") });
  add({ id: "fg-pattern", icon: "raise", hidden: () => f.mode !== "erode",
    label: () => f.pattern === "runoff" ? "Pattern · Runoff" : "Pattern · Strata",
    act() { f.pattern = f.pattern === "runoff" ? "strata" : "runoff"; f.note(); } });
  add({ id: "fg-strength", icon: "size", hidden: () => f.mode !== "erode" && f.mode!=="smooth",
    label: () => "Strength · " + f.intensity,
    act() { f.strength = 1 + f.strength % 3; f.note(); } });
  add({ id: "fg-cliff", icon: "raise", hidden: () => b.state.surface !== "natural" && f.mode !== "erode",
    label: () => "Rock slope · " + cliffAngle(b.state.paint ?? original) + "°",
    act: () => change(s => {
      const p = s.paint ?? original;
      s.paint = { ...p, cliff: cycle(cliffAngles, cliffAngle(p)) };
    }) });
  add({ id: "fg-bedding", icon: "look", hidden: () => b.state.surface !== "natural" && f.mode !== "erode",
    label: () => "Rock layers · " + (b.state.paint?.bedding ?? 65) + "%",
    act: () => change(s => {
      const p = s.paint ?? original;
      const bedding = [0, 25, 50, 75, 100].find(n => n > (p.bedding ?? 65)) ?? 0;
      s.paint = { ...p, bedding };
    }) });
  for(const kind of ["oak","pine","grass","fern","erase"] as const) add({
    id:"fg-plant-"+kind,icon:kind==="erase"?"close":"raise",
    label:kind==="erase"?"Erase plants":kind==="fern"?"Plant fern":kind==="grass"?"Paint grass":kind==="oak"?"Plant oak":"Plant pine",
    on:()=>b.tool==="plant"&&b.seed===kind,
    act(){
      const off=b.tool==="plant"&&b.seed===kind;
      f.setMode("off",off?null:"plant");
      b.seed=kind;
    }
  });
  add({id:"fg-natural",label:"Natural ground",icon:"look",
    on:()=>b.state.surface==="natural",
    act:()=>change(s=>{s.surface=s.surface==="natural"?"gray":"natural";})});
  section = "nature";
  let weather=false;
  const wind=()=>b.state.wind??calm;
  const weatherEdit=(patch:Partial<WindSettings>)=>change(s=>{s.wind={...wind(),...patch};});
  const compass=["N","NE","E","SE","S","SW","W","NW"];
  add({id:"fg-wind",label:()=>weather?"Close wind settings":"Wind · "+(wind().strength?wind().strength+"%":"Calm"),
    act:()=>{weather=!weather;}});
  add({id:"fg-wind-power",hidden:()=>!weather,label:()=>"Strength · "+wind().strength+"%",
    act:()=>weatherEdit({strength:cycle([0,15,30,50,75,100],wind().strength)})});
  add({id:"fg-wind-heading",hidden:()=>!weather,label:()=>"Blow toward "+compass[Math.round(wind().heading/45)%8]+" · "+wind().heading+"°",
    act:()=>weatherEdit({heading:(wind().heading+45)%360})});
  add({id:"fg-wind-gust",hidden:()=>!weather,label:()=>"Gusts · "+wind().gust+"%",
    act:()=>weatherEdit({gust:cycle([0,25,50,75,100],wind().gust)})});
  for(const key of Object.keys(voices) as (keyof typeof voices)[])add({
    id:"fg-wind-"+key,hidden:()=>!weather,
    label:()=>({air:"Wind",rustle:"Rustle",creak:"Creaks"})[key]+" · "+(b.state.sounds??woodlandSounds)[key],
    act:()=>change(s=>{
      const sound=s.sounds??woodlandSounds;
      s.sounds={...sound,[key]:cycle<string>(voices[key],sound[key])};
    }),
  });
  const water=()=>b.state.paint?.water??"Lagoon";
  const flood=(step:number)=>change(s=>{s.sea=Math.max(-8000,Math.min(24000,(s.sea??4000)+step));});
  const land=(kind:Layer,label:string)=>add({id:"fg-land-"+kind,label,icon:"raise",
    on:()=>b.tool==="land"&&b.layer===kind,act(){
      const off=b.tool==="land"&&b.layer===kind;
      b.layer=kind;
      f.setMode("off",off?null:"land");
    }});
  add({id:"fg-sea",label:()=>b.state.sea===undefined?"Add water level · 4.10 m":"Remove level · "+metres(b.state.sea),
    on:()=>b.state.sea!==undefined,act:()=>change(s=>{if(s.sea===undefined)s.sea=4100;else delete s.sea;})});
  for(const sign of [1,-1])add({id:sign>0?"fg-water-up":"fg-water-down",hidden:()=>b.state.sea===undefined,
    label:sign>0?"Raise water 25 cm":"Lower water 25 cm",act:()=>flood(250*sign)});
  add({id:"fg-water-style",label:()=>"Water · "+water(),act:()=>change(s=>{
    s.paint={...s.paint??original,water:cycle(Object.keys(waters) as WaterStyle[],water())};
  })});
  land("pond","Paint pond");land("river","River & falls");land("drain","Drain");
  add({id:"fg-water-depth",hidden:()=>b.tool!=="land"||!["pond","river"].includes(b.layer),
    label:()=>"Bed depth · "+metres(b.waterDepth),act:()=>{b.waterDepth=cycle([100,200,350,500,750,1000,1500,2000,3000],b.waterDepth);}});
  for(const sign of [-1,1])add({id:"fg-width-"+(sign>0?"up":"down"),icon:"size",hidden:()=>b.tool!=="land",
    label:()=>(sign>0?"Widen":"Narrow")+" · "+metres(b.radius)+" radius",act:()=>f.resize(sign*.25)});
  land("forest","Plant forest");
  land("grow","Grow plants");land("shrink","Shrink plants");land("clear","Clear planting");
  for(const sectionName of ["nature","terrain"]){
    section=sectionName;
    add({id:"fg-size-"+sectionName,icon:"size",
      hidden:()=>b.tool!=="plant" && !(b.tool==="land"&&b.layer==="forest"),
      label:()=>"Plant size · "+b.plantScale+"%",act(){b.plantScale=cycle([25,50,75,100,125,150,200,250],b.plantScale);}});
  }
  section="nature";
  land("grass","Paint turf");land("soil","Paint soil");land("rock","Paint stone");land("sand","Paint sand");land("restore","Erase texture");
  section = "lighting";
  tool("light", "Place light", "pin");
  tool("select", "Select", "look");
  const absent = () => !b.state.backdrop;
  add({ id: "fg-sky-help", kind: "line", hidden: () => !absent(), label: "3D skybox · Pick a save in My Worlds", act() {} });
  add({ id: "fg-sky-scale", icon: "size", hidden: absent,
    label: () => "Skybox · " + b.state.backdrop?.scale + "×",
    act: () => change(s => { s.backdrop!.scale = cycle([4, 6, 8, 10, 12], s.backdrop!.scale); }) });
  add({ id: "fg-sky-turn", icon: "repeat", hidden: absent,
    label: () => "Rotate sky · " + b.state.backdrop?.yaw + "°",
    act: () => change(s => { s.backdrop!.yaw = (s.backdrop!.yaw + 15) % 360; }) });
  for (const axis of ["x","y","z"] as const) add({
    id: "fg-sky-" + axis, kind: "field", hidden: absent,
    label: () => "Sky origin " + axis.toUpperCase() + " · " + metres(b.state.backdrop?.[axis] ?? 0),
    act: value => change(s => {
      if (!value?.trim() || !Number.isFinite(Number(value))) throw Error("Enter the source coordinate in metres.");
      s.backdrop![axis] = Math.round(Number(value) * 1000);
    }),
  });
  add({ id: "fg-sky-clear", icon: "close", hidden: absent, label: "Remove skybox",
    act: () => change(s => { delete s.backdrop; }) });
  function lamp(k: "power" | "range" | "color", name: string, values: number[], fmt: (n: number) => string) {
    add({
      id: "fg-light-" + k,
      label: () => (b.selectedLight ? "Selected · " : "New · ") + name + " " + fmt((b.selectedLight ?? b.light)[k]),
      act: () => {
        if (!b.selectedLight) {
          b.light[k] = cycle(values, b.light[k]);
          return;
        }
        return change((s) => {
          const l = s.lights[b.pick!.index];
          l[k] = cycle(values, l[k]);
        });
      },
    });
  }
  lamp("color", "Tint", tones, hex);
  lamp("power", "Power", [0, 15, 30, 55, 85, 120, 200, 300], (n) => n + " cd");
  lamp("range", "Range", [2000, 4000, 6000, 8000, 12000, 18000, 24000], metres);
  add({
    id: "fg-light-height",
    label: () => "Placement height · " + metres(b.lightHeight),
    act() {
      b.lightHeight = cycle([500, 1000, 1500, 2000, 2500, 3000, 4000], b.lightHeight);
    },
  });
  add({ id: "fg-scene", kind: "line", icon: "look", label: "Sky and global light", act() {} });
  for (const [key, name, values, fmt] of [
    ["sky", "Sky", skies, hex],
    ["fill", "Ambient", [0, 25, 55, 85, 115, 150, 200, 300], (v: number) => String(v / 100)],
    ["sun", "Sun", [0, 35, 100, 150, 195, 250, 350, 500], (v: number) => String(v / 100)],
    ["azimuth", "Sun direction", [0, 45, 90, 135, 180, 225, 270, 315], (v: number) => v + "°"],
    ["elevation", "Sun altitude", [5, 15, 30, 50, 65, 80, 90], (v: number) => v + "°"],
  ] as const) {
    add({
      id: "fg-" + key,
      label: () => name + " · " + fmt(b.state[key]),
      act: () =>
        change((s) => {
          s[key] = cycle([...values], s[key]);
        }),
    });
  }

  transform(true);
  section = "kits";
  library(f, c, add, change);
  c.add(...actions);
}
