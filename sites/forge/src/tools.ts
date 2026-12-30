import { named } from "./voxel/skins.js";
import { armFrame, fitThrough, shared } from "./build-openings.js";
import { buildEnabled,buildMode } from "./build-mode.js";
import { drawInBuild } from "./build-tools.js";
import { buildChoices,replaces,decalChoices } from "./build-choices.js";
import { anchorTransform } from "./build-anchor.js";

import { firstStroke, uxFixes } from "./ux-fixes.js";
import { connectPlans } from "./agent-plan-controls.js";
import { landscapeWriter } from "./landscape-writer.js";
import {gripsFor,transformTools} from "./transform-handles.js";
import {gripsNow,toolNames} from "./transform-toolbar.js";
import {calm as baseWind} from "./wind-settings.js";
import {stoneTypes} from "./voxel/studio.js";
import {floorTools} from "./floor-tools.js";
import {names as placedNames} from "./voxel/placed.js";
import {labels as fittingNames} from "./room-pieces.js";
import { wallName, openingPicture, pointedOpening } from "./room-plan.js";
import { fromFoot } from "./studio-return.js";
import { MAX_KNOTS } from "./voxel/sketch.js";
import {treeTools} from "./tree-tools.js";
import {isSlot} from "./tree-slots.js";
import { AgentGuest } from "./agent-guest.js";
import { Builder } from "./builder.js";
import { near } from "./device.js";
import { whole } from "./day-names.js";
import { dots, PRESSES, pressWords, type Press } from "./standing.js";
import { flora, isGrown, isLow, realScale, species } from "./flora.js";
import { shapeRows } from "./shape-tools.js";
import { sizeShape } from "./voxel/shape-edit.js";
import { freeShapes,highWater,newKinds,roomParts,roundShapes } from "./new-kinds.js";
import { onTallMaps } from "./heights.js";
import { releveled } from "./water-mend.js";
import { oceanEnds, oceanStarts } from "./ocean-start.js";
import { receivers } from "./play-rules.js";
import {plantTools,roadTools} from "./garden-tools.js";
declare const __paintedModels: boolean;
import {effectTools} from "./fx-tools.js";
import {offered} from "./decal-data.js";
import {appearance} from "./appearance-tools.js";
import { cloudShadowControl, skyEffectControls } from "./sky-controls.js";
import {landforms} from "./voxel/forms.js";
import {highland,stones,soils,covers,deposits,type Geology} from "./geology.js";
import {USER_ACTION,slots} from "./input-map.js";
import {offered as actionsForSigns,fonts,styles,signs,button as activePanel,switches,type Sign} from "./signs.js";
import { hudTools } from "./hud-tools.js";
import { skinTools, topNames } from "./skin-tools.js";
import { zoneTools } from "./zone-tools.js";
import {catalog} from "./doors.js";
import { chosenModel, copyScope, editChosen } from "./model-choice.js";
import type { Asset } from "./studio-assets.js";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { askWorldSigner } from "../../../packages/sdk/src/signer-ask.js";
import { entrance } from "./entities.js";
import type { Forge } from "./forge.js";
import { chosenCut, doorFits, entrance as entranceSize, hosts, front, placeOpening, riseOf, type Host, type Opening } from "./voxel/openings.js";
import { libraryEnabled } from "./library-switch.js";
import { storeEnabled } from "./store-switch.js";
import { studioKeys } from "./studio-keys.js";
import { library, restyle } from "./kits.js";
import {calm,voices,woodlandSounds,type WindSettings} from "./wind-settings.js";
import { profiles, patterns, waterChoices, choices, construction, original, maxRegions } from "./catalog.js";
import type { Tool } from "./blockout.js";
import { distance, knots } from "./voxel/sketch.js";
import { rotate } from "./voxel/frame.js";
import { bay, canClip } from "./voxel/face-edit.js";
import { setLoft, flightRun, readLoft } from "./voxel/inn.js";
import { connection, extendRoom, toggleConnection } from "./voxel/architecture.js";
import { resize } from "./voxel/joints.js";
import { boxOfPath, each, isPath, piecesOf, refit, widen } from "./voxel/long-path.js";
import { sharedWords } from "./material-links.js";
import { duplicateRow } from "./duplicate-chosen.js";
import { brushName, chosen, deletePiece, deleteRow, deleteWall, restoreWall } from "./delete-chosen.js";
import { installLayers } from "./layers-live.js";
import { hasLayers } from "./terrain-rules.js";
import { TerrainEditor } from "./terrain-editor.js";
import { terrainRows } from "./terrain-rows.js";
import {largeLimits} from "./regional-budget.js";
import { sliderStep, sliderText, withTypedRows } from "./slider-steps.js";
import { particleTools } from "./particle-tool.js";
import { particleEditor } from "./particle-switch.js";
import { faces, roofHeight, roofStyles, MAX_BLOCKS, REGION_LIGHTS, type Layer, type Studio } from "./voxel/studio.js";

function cycle<T>(options: readonly T[], v: T) {
  return options[(options.indexOf(v) + 1) % options.length];
}

const tones = [0xffdda0, 0xffffff, 0x9bcfff, 0xff8855, 0x86ffbc, 0xbb88ff];
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0").toUpperCase();
const metres = (n: number) => n / 1000 + " m";

declare const __forgeLayers:boolean;
declare const __terrainMaterials:boolean;
export function authoring(kit: WorldKit, f: Forge, basics: UiAction[]) {
  if (typeof __forgeLayers!=="undefined" && __forgeLayers && new URLSearchParams(location.search).get("layers")==="1"){
    const undo=basics.find(a=>a.id==="forge-undo"), prior=undo?.act;
    if(undo&&prior)undo.act=()=>{if(!f.wrist.groundUndo?.(true))return prior();if(uxFixes.open)kit.controls.say("Undone: ground layer");};
    installLayers(kit,f);
  }
  const b = f.blockout,
    c = kit.controls;
  const change = async (apply: (s: Studio) => void) => {
    try {
      const s = f.localPlan ? f.localPlan.copy(b.state) : structuredClone(b.state);
      apply(s);
      await f.change(s);
    } catch (e) {
      f.refuse((e as Error).message);
    }
  };
  c.addSection({
    id: "forge",
    label: "Editor",
    toolRail: true,
    workspace: () => f.wrist.workspace(),
    icon: "raise",
    note: () => f.wrist.hint ?? (
      f.panel==="comments" && f.pen.reviews.open ? "Sync is private to you. Sending to an inbox is separate. The copies on this device aren't encrypted." :
      f.panel==="comments" ? "Tap a spot or draw, then say what should change. Comments stay on this device until you send one." :
      f.panel==="studio" ? "Select a part to edit. Save on this device or to your private BitLogin draft." :
      f.panel==="visit" ? "Visiting a published level" :
      f.panel==="team" ? "Invite builders to edit the same revision." :
      f.panel==="entities" && f.cast?.active ? f.cast.hint :
      uxFixes.open && f.panel==="entities" && !b.tool ? "Choose what to place. Place start moves the entrance." :
      f.panel==="entities" ? b.tool==="effect"?"Drag to paint or tap to place. Select a placed effect to move it.":b.tool==="decal"?"Tap a wall or ground to stamp. Erase near its centre.":b.tool==="zone"?"Drag to draw a box. Match its signal to a button. Test in Explore.":b.tool==="sign"?"Tap a surface to place. Match signals to link buttons and screens. Try them in Explore.":"Place the main entrance on a floor or open ground. The arrow faces forward. Crosses mark blocked places." :
      f.panel==="nature" ? "Draw around a pond or drag a river downhill. A steep drop makes a waterfall. Grow or shrink plants with a stroke." :
      f.panel === "hud" ? "Preview values are local. Explore on foot to play." :
      f.panel === "kits" ? "Select a sample, then apply paint or tools. Undo restores previous paint." :
      f.panel === "build"
        ? b.tool === "select" && b.selectedBlock
          ? b.handles.clipping ? "Drag a coral corner to clip both sides." : b.selectedBlock.sketch ? (b.selectedBlock.sketch.width || b.selectedBlock.type==="wall" ? "Gold reshapes · Mint sets the height." : "Gold reshapes · Blue pulls an edge · Mint sets the height.") : "Drag the selection to move it, or choose Move, Scale or Rotate for its widgets."
          : b.sketching ? b.tool==="room" || b.tool==="floor" ? "Trace the perimeter. Release to close." : "Trace a line and release. Select to reshape." : b.state.blocks.length + " / " + (b.halfExtent===320000&&!b.state.joints?.length?largeLimits.blocks:MAX_BLOCKS) + " brushes · Drag to draw. Mint marks the opening. Grid lines every 25 cm, 1 m and 4 m."
        : f.panel === "lighting"
          ? b.lampTotal + " / " + (b.halfExtent===320000?largeLimits.lights:REGION_LIGHTS) + " lights · Select a bulb to adjust it. Tap a surface to place a light."
          : f.landforms?.hint ? f.landforms.hint
          : f.mode==="smooth" ? "Hold the trigger and brush the floor, wall or ceiling. Release before switching to the opposite face."
          : f.mode==="erode" && f.transport ? "Drag across a slope. Release to move sediment. Use short strokes for detail."
          : f.mode==="erode" ? "Drag to shape the ground. Enable paint to expose earth and rock."
          : b.tool==="plant" ? "Tap or drag on open ground. Switch plants or erase a patch. Undo restores the whole stroke."
          : "Hold trigger or drag to sculpt. Grip or drag in God’s eye to move. Spread grips, pinch or scroll to zoom."),
  });
  // On the wrist the name and where it is kept stand on top of the Editor's own page. Out of a headset the bar has them (kept-bar.ts).
  const kept = () => (f.inXR ? f.keeping?.said() : undefined);
  const actions: UiAction[] = [
    { id: "fg-kept", kind: "line", section: "forge", tone: () => kept()?.warn ? "warn" : "normal", label: () => { const s = kept(); return s ? whole(s.name) + (s.line ? " · " + s.line : "") + (s.since ? " · " + s.since : "") : ""; }, hidden: () => !kept(), act() {} },
    // A bar that is only looked at. The kit's slider has arrows, as if one could set it.
    { id: "fg-kept-part", kind: "line", section: "forge", label: () => { const s = kept(), part = s?.also?.part ?? s?.part ?? 0; return (s?.also ? "Saving " + whole(s.also.name) + " to your account " : "") + dots(part); },
      hidden: () => !kept()?.also && kept()?.part === undefined, act() {} },
    { id: "fg-kept-more", kind: "line", section: "forge", label: () => kept()?.more ?? "", hidden: () => !kept()?.presses.length || !kept()!.more, act() {} },
    ...[0, 1].map((n): UiAction => ({ id: "fg-kept-side-" + n, kind: "tile", section: "forge", hidden: () => !kept()?.two, picture: () => kept()?.two?.[n]?.picture() ?? null,
      label: () => { const side = kept()?.two?.[n]; return side ? side.label + " · " + side.small : ""; }, act: () => { if (n) void f.keeping?.press("see-other"); } })),
    ...(Object.keys(PRESSES) as Press[]).map((p): UiAction => ({ id: "fg-kept-" + p, section: "forge", tone: () => (kept()?.two && kept()!.presses[0] === p ? "primary" : "normal"), icon: p === "sign-in" ? "key" : p === "save" ? "save" : p === "take-back" ? "rewind" : "folder", label: () => pressWords(p, kept()),
      hidden: () => !kept()?.presses.includes(p), act: () => void f.keeping?.press(p) })),
    { id: "fg-newer", kind: "line", section: "forge", label: () => f.startOffer?.now().said ?? "", hidden: () => !f.startOffer?.visible() || !f.startOffer.now().said, act() {} },
    { id: "fg-continue", label: () => f.startOffer?.now().go ?? "", picture: () => (f.startOffer?.now().named && f.startOffer.picture()) || null, section: "forge", icon: "rewind",
      hidden: () => !f.startOffer?.visible(), act: () => f.startOffer?.go() },
    { id: "fg-continue-small", kind: "line", section: "forge", label: () => f.startOffer?.now().small ?? "", hidden: () => !f.startOffer?.visible() || !f.startOffer.now().small, act() {} },
    { id: "fg-continue-here", label: () => f.startOffer?.now().other ?? "", section: "forge", icon: "folder",
      hidden: () => !f.startOffer?.visible() || !f.startOffer.now().other, act: () => f.startOffer?.other() },
    { id: "fg-blank", label: "Start new", section: "forge", icon: "raise",
      hidden: () => !f.startOffer?.visible(), act: () => f.startOffer?.dismiss() },
  ];
  if (uxFixes.open) actions.push(
    {id:"fg-first-stroke",section:"forge",kind:"line",label:()=>firstStroke.words(kept()?.line),hidden:()=>!f.inXR||!firstStroke.active,act(){}},
    {id:"fg-first-close",section:"forge",label:"Got it",hidden:()=>!f.inXR||!firstStroke.active,act(){firstStroke.dismiss();c.add();}},
  );
  // Which widgets stand on the chosen thing. At a desk the small toolbar beside the axes has the same three (transform-toolbar.ts).
  for(const tool of transformTools)actions.push({id:"fg-grip-"+tool,section:"forge",icon:tool==="move"?"pin":tool==="scale"?"size":"repeat",label:toolNames[tool],
    hidden:()=>!f.inXR||f.playing||!gripsFor(gripsNow(f)??"",tool),on:()=>f.gripTool===tool,act:()=>f.setTransformTool(tool)});
  // At a desk the button stands where the widgets' toolbar is.
  actions.push({ id: "fg-model-edit", section: "forge", icon: "raise", tone: "primary", label: () => "Edit copy · " + (chosenModel(f)?.name ?? "") + " · " + copyScope(f),
    hidden: () => !f.inXR || f.playing || !chosenModel(f), act: () => void editChosen(f) });
  if(storeEnabled) actions.push({
    id:"fg-tab-store", section:"forge", label:"Store", icon:"bag",
    async act(){
      try {
        const { Store } = await import("./store-panel.js");
        if(!f.store) {
          f.store=new Store(f,kit);
          c.add(...f.store.actions());
        }
        f.store.open();
      } catch { f.warning("Couldn’t open the Store. Try again."); }
    },
  });
  studioKeys(kit, f);
  for (const panel of ["build", "terrain", "nature", "lighting", "entities", "kits", "studio", "hud", "comments"] as const)
    actions.push({
      id: "fg-tab-" + panel,
      section: "forge",
      label: panel === "hud" ? "Game HUD" : panel[0].toUpperCase() + panel.slice(1),
      icon: panel === "terrain" ? "raise" : panel === "build" ? "room" : "look",
      on: () => f.panel === panel,
      act() {
        if (uxFixes.open && panel === "entities") {
          f.setMode("off"); f.panel=panel; f.previewEntrance(true); return;
        }
        if (panel === "studio") return intoStudio();
        if (panel === "comments") {
          if (f.pen.enabled) return;
          f.panel = panel;
          f.setMode("off", null, true);
          return;
        }
        if (panel !== f.panel && b.tool !== "select") f.setMode("off");
        f.panel = panel;
      },
    });
  actions.push(
    { id: "fg-tab-team", section: "forge", label: "Co-op", icon: "room", on: () => f.panel === "team",
      act() { f.setMode("off"); f.panel = "team"; } },
    { id: "fg-release", section: "forge", icon: "close", label: "Put tool away", hidden: () => !f.editing && !f.view.landing, act: () => { if (!f.putAway()) f.setMode("off"); } },
    { id: "fg-explore", section: "forge", icon: "step", label: () => f.exploring ? "Edit world" : "Explore on foot", act: () => f.explore(!f.exploring) },
  );
  let section = "build";
  const add = (row: UiAction) => {
    const panel = section;
    if(buildEnabled && replaces.test(row.id)){
      const hide=row.hidden;
      row={...row,hidden:()=>b.building||!!hide?.()};
    }
    actions.push({ ...row, section: "forge", hidden: () => f.panel !== panel || !!row.hidden?.() });
  };
  const environment=appearance(f,add,change,()=>c.add());
  // Sliders on the desk and in a headset alike. They replace the buttons that stepped these values.
  const shapeHidden = () => b.tool!=="room" && b.tool!=="wall";
  environment.slider("fg-tune-wall-height","Wall height",shapeHidden,()=>b.height,async n=>{b.height=Math.round(n/50)*50; c.add();},12000,2500,metres);
  environment.slider("fg-tune-width","Thickness",()=>shapeHidden()&&b.tool!=="floor",()=>b.thickness,async n=>{b.thickness=Math.round(n/10)*10; c.add();},()=>b.thickest,100,
    n=>metres(n)+(b.building&&n===b.thickest?", the most":""));
  environment.slider("fg-tune-path","Path width",()=>b.tool!=="path",()=>b.pathWidth,async n=>{b.pathWidth=Math.round(n/50)*50;c.add();},6000,400,metres);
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
        if (drawInBuild(f, id)) return;
        f.panel = sectionFor(id);
        f.setMode("off", b.tool === id ? null : id);
      },
    });
  }
  const noBlock = () => !b.selectedBlock;
  function transform(isLight: boolean) {
    const tab = section;
    const hidden = () => (isLight ? !b.selectedLight : !b.selectedBlock ||
      buildEnabled && b.selectedBlock.type==="room" && chosen(f)?.row!=="fg-build-delete");
    add({
      id: "fg-" + tab + "-delete",
      label: isLight ? "Delete light" : () => "Delete " + brushName(b.selectedBlock),
      icon: "close",
      tone: "warn",
      hidden,
      act: () => hidden() ? undefined :
        change((s) => {
          if (isLight) s.lights.splice(b.pick!.index, 1);
          else deletePiece(s, b.pick!.index);
          b.pick = null;
          b.wallTarget = undefined;
        }),
    });
  }
  tool("wall", "Wall", "panel");
  tool("room", "Room", "room");
  tool("floor", "Floor", "full");
  tool("select", "Select", "pin");
  tool("path", "Path", "raise");
  add({
    id: "fg-trace", label: () => b.building ? "Curve" : "Trace", icon: "raise",
    hidden: () => b.building && b.tool==="wall" || b.tool!=="wall" && b.tool!=="floor" && b.tool!=="room",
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
    id:"fg-path-steady",label:"Steady hand",hidden:()=>b.tool!=="path",
    on:()=>b.steadyPath,act(){ b.steadyPath=!b.steadyPath; },
  });
  add({
    id:"fg-path-follow",label:"Follow terrain",hidden:()=>b.tool!=="path",
    on:()=>b.follow,act(){ b.follow=!b.follow; },
  });
  add({
    id:"fg-path-refit",label:"Fit path to terrain",hidden:()=>!b.selectedBlock?.sketch?.width,
    act:()=>change(s=>{ if (b.terrain) refit(s,piecesOf(s.blocks,b.pick!.index),b.terrain); }),
  });
  // A path that is chosen, also one just drawn with the path tool still in hand. Without one: the next path.
  const chosenPath=()=>b.tool==="select"||b.tool==="path"&&!b.drawing?b.selectedBlock?.sketch?.width:undefined;
  add({
    id:"fg-path-width",kind:"field",
    holds:()=>String((chosenPath() ?? b.pathWidth)/1000), fits:"number",
    hidden:()=>b.tool==="path"?f.inXR:!chosenPath(),
    label:()=>"Path width · "+metres(chosenPath() ?? b.pathWidth),
    act(value) {
      const width=Math.round(Number(value)*1000);
      if (!Number.isSafeInteger(width) || width<400 || width>6000) return f.refuse("Enter a width of 0.4–6 m.");
      if (b.tool!=="select") b.pathWidth=width;
      if (!chosenPath()) return;
      return change(s=>{
        const i=widen(s,b.pick!.index,width,b.pathRules);
        if (i!==b.pick!.index && !piecesOf(s.blocks,i).includes(b.pick!.index)) b.pick={index:i,light:false};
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
    id: "fg-angle", kind: "field", holds: () => String((b.selectedBlock?.frame?.angle ?? 0) / 100), fits: "number", hidden: noBlock,
    label: () => (b.state.joints?.some(pair => pair.includes(b.pick?.index ?? -1)) ? "Group angle" : "Angle") +
      " · " + (b.selectedBlock?.frame?.angle ?? 0)/100 + "°",
    act: value => change(s => {
      if (!value?.trim() || !Number.isFinite(Number(value))) throw Error("Enter an angle in degrees.");
      rotate(s,b.pick!.index,Math.round(Number(value)*100));
      if(buildEnabled && b.building)anchorTransform(b.state,s,buildMode(f).anchor);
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
    act: async () => {
      const chosen = b.building && !!target() && b.doorChosen;
      await change(s => {
      const p = s.blocks[b.pick!.index];
      if (p.sketch) {
        const pts=knots(p);
        for (let j=1;j<pts.length;j++) {
          const i=(p.sketch.entrance!+j)%pts.length;
          if (distance(pts[i],pts[(i+1)%pts.length])>=entranceSize(p).width+2*p.thickness && doorFits(p,i)) {
            p.sketch.entrance=i;
            if (p.steps) p.steps=f.supportDepth(p,true);
            return;
          }
        }
        throw Error("No other edge fits this doorway.");
      }
      if (p.steps) throw Error("Remove the stairs before turning the entrance.");
      // Past the walls that are too short for its door.
      do p.door = cycle([...faces], p.door ?? "+Z"); while (!doorFits(p,p.door));
      });
      // The door stays chosen on its new wall, for the next press.
      if (chosen && target() && b.selectedBlock) { b.wallTarget = { ...target()!, wall: front(b.selectedBlock), cut: -1 }; b.highlight(); c.add(); }
    },
  });
  // Only offer shared walls that are actually present. Cache by immutable
  // studio revision and selection, so the wrist does no per-frame scans.
  let cached: Studio | undefined, selected = -1;
  let neighbours: ReturnType<typeof connection>[] = [];
  const room = () => b.selectedBlock?.type === "room";
  // Wall selection is editor state only. Every structural edit goes through
  // the same validation and undo boundary as a drag on the brush.
  const target=()=>b.wallTarget?.index===b.pick?.index?b.wallTarget:undefined;
  /** The wall that was pressed or taken from the list. */
  const namedWall=():Host|undefined=>{
    const p=b.selectedBlock, w=target()?.wall;
    if(!p)return;
    const hit=b.materialTarget?.on;
    return w!==undefined&&hosts(p).includes(w)?w:hit!==undefined&&hit!=="floor"&&hit!=="ceiling"&&hosts(p).includes(hit)?hit:undefined;
  };
  const wall=():Host=>namedWall()??(b.selectedBlock?front(b.selectedBlock):"+Z");
  /** The entrance's wall only stands in for a list to begin with. In Build nothing is changed on it unless it was chosen. */
  const noneNamed=()=>buildEnabled&&(!!b.penFace?.selected||namedWall()===undefined);
  const onNamed=(act:()=>void|Promise<void>)=>noneNamed()?f.refuse("Press a wall of this room first."):act();
  if(buildEnabled)buildChoices(f,add,change,wall);
  if(freeShapes.open)shapeRows(f,add,environment.slider);
  const cuts=()=>b.selectedBlock?.openings?.filter(o=>o.wall===wall())??[];
  const cut=()=>noneNamed()?undefined:chosenCut(cuts(),target()?.cut);
  const focusWall=(w:Host,which=0)=>{
    const hasOpening=b.selectedBlock?.openings?.some(o=>o.wall===w);
    b.wallTarget={index:b.pick!.index,wall:w,cut:buildEnabled&&!hasOpening?-1:which};
    b.highlight();
    c.add();
  };
  const wallHidden=()=>!room()||b.tool!=="select";
  const gone=()=>!!b.selectedBlock?.gone?.includes(wall());
  const noWall=()=>wallHidden()||gone();
  add({id:"fg-room-kit",icon:"room",hidden:wallHidden,
    label:()=>"Room kit · "+(b.selectedBlock?.profile??"Original"),
    act:()=>change(s=>restyle(s,b.pick!.index,cycle([...profiles,undefined],b.selectedBlock?.profile),false))});
  for(let i=0;i<MAX_KNOTS;i++){
    const on=()=>b.selectedBlock?hosts(b.selectedBlock)[i]:undefined;
    add({id:"fg-room-wall-plan-"+i,hidden:()=>wallHidden()||on()===undefined,
      label:()=>b.selectedBlock?wallName(b.selectedBlock,on()!):"Wall",on:()=>wall()===on(),act:()=>focusWall(on()!)});
  }
  for(const [key,label] of [["window","Add window"],["passage","Add passage"],["pair","Flank entrance with windows"]] as const)
    add({id:"fg-room-wall-"+key,kind:"tile",picture:openingPicture(key),label:()=>b.building&&key!=="pair"?(key==="passage"?"Doorway":"Window"):label,
      on:()=>b.fitOpening?.id===key,hidden:()=>noWall()||key==="pair"&&(wall()!==front(b.selectedBlock!)||!!cuts().length),
      act:async()=>{
        if(key!=="pair"){
          b.penFace.cancel();
          if(buildEnabled&&b.building){armFrame(f,key,change,focusWall);c.add();return;}
          const pick=b.pick;
          b.fitOpening=(on,at)=>{
            if(!pick||pick!==b.pick||on===undefined)return f.refuse("Point at a wall of this room.", uxFixes.open?{operation:"create"}:undefined);
            const p=b.selectedBlock!,opening=pointedOpening(p,on,at,key==="passage");
            const n=p.openings?.filter(o=>o.wall===on).length??0;
            void change(s=>{(s.blocks[pick.index].openings??=[]).push(opening);}).then(()=>{
              if(pick===b.pick && b.selectedBlock?.openings?.filter(o=>o.wall===on).length===n+1)focusWall(on,n);
            });
          };
          c.add();
          return;
        }
        const w=wall(),n=cuts().length;
        await change(s=>{
          const i=b.pick!.index;
          for(let k=0;k<2;k++){
            const p=s.blocks[i];
            if(!buildEnabled||!b.building){placeOpening(p,w,false);continue;}
            const draft={...p,openings:p.openings?.slice()};
            placeOpening(draft,w,false);
            s.blocks=fitThrough(s,i,draft.openings!.at(-1)!).blocks;
          }
        });
        if(room()&&cuts().length>n)focusWall(w,n);
      }});
  add({id:"fg-room-wall-delete",icon:"close",tone:"warn",careful:true,hidden:()=>noWall()||!!b.selectedBlock?.loft,label:()=>{
      const p=b.selectedBlock;
      const pieces=[...(p?.fittings??[]).filter(k=>k!=="door"||wall()===front(p!)).map(k=>fittingNames[k]),
        ...new Set(p?.placed?.filter(q=>q.on===wall()).map(q=>placedNames[q.kind]))];
      return "Remove this wall"+(pieces?.length?" · Affects "+pieces.join(", "):"");
    },
    act:()=>onNamed(async()=>{
      const w=wall();
      await change(s=>deleteWall(s,b.pick!.index,w));
      if(room())focusWall(w);
    })});
  add({id:"fg-room-wall-restore",icon:"room",hidden:()=>wallHidden()||!gone(),label:"Put a plain wall back",
    act:async()=>{
      const w=wall();
      await change(s=>restoreWall(s,b.pick!.index,w));
      if(room())focusWall(w);
    }});
  const cutHidden=()=>wallHidden()||!cut();
  const nth=()=>cuts().indexOf(cut()!);
  for(let i=0;i<12;i++)add({
    id:"fg-room-wall-existing-"+i,hidden:()=>wallHidden()||!cuts()[i],
    label:()=>(cuts()[i]?.sill?"Window ":"Passage ")+(i+1),on:()=>nth()===i,
    act:()=>focusWall(wall(),i),
  });
  for(const [key,label,min,max] of [["offset","Slide along wall",-45000,45000],["width","Opening width",500,6000],
      ["sill","Sill above floor",300,6000],["height","Opening height",400,6000]] as const){
    const id="fg-room-wall-"+key;
    sliderStep.set(id,50);
    environment.slider(id,label,()=>cutHidden()||key==="sill"&&!cut()?.sill,
      ()=>cut()?.[key]??0,n=>change(s=>{
        const i=b.selectedBlock!.openings!.indexOf(cut()!);
        if(buildEnabled&&b.building)s.blocks=fitThrough(s,b.pick!.index,{...cut()!,[key]:n},i).blocks;
        else s.blocks[b.pick!.index].openings![i][key]=n;
      }),max,min,metres);
  }
  const flatOnly=()=>cutHidden()||!roundShapes.open||!!b.selectedBlock?.sketch||!!b.selectedBlock?.loft;
  const recut=(edit:(o:Opening)=>Opening)=>change(s=>{
    const i=b.selectedBlock!.openings!.indexOf(cut()!),next=edit({...cut()!});
    if(buildEnabled&&b.building)s.blocks=fitThrough(s,b.pick!.index,next,i).blocks;
    else s.blocks[b.pick!.index].openings![i]=next;
  });
  for(const top of ["flat","round","pointed","circle"] as const)add({
    id:"fg-room-wall-top-"+top,label:topNames[top],hidden:()=>flatOnly()||top==="circle"&&!cut()?.sill,
    on:()=>(cut()?.top??"flat")===top,act:()=>recut(({top:_,rise:__,...o})=>{
      if(top==="flat")return o;
      if(top!=="circle")return {...o,top};
      // As large as the window was in its smaller measure, around the same middle.
      const size=Math.max(500,Math.min(o.width,o.height));
      return {...o,top,width:size,height:size,sill:Math.max(300,o.sill+Math.round((o.height-size)/2))};
    }),
  });
  const curved=()=>{const o=cut();return !flatOnly()&&o&&(o.top==="round"||o.top==="pointed")?o:undefined;};
  const fullCurve=(o:Opening)=>riseOf({top:o.top},o.width,o.height);
  sliderStep.set("fg-room-wall-curve",5);
  environment.slider("fg-room-wall-curve","How round",()=>!curved(),
    ()=>{const o=curved();return o?Math.round(riseOf(o,o.width,o.height)*100/fullCurve(o)):100;},
    n=>recut(({rise:_,...o})=>n===100?o:{...o,rise:Math.max(20,Math.round(fullCurve(o)*n/100))}),100,5,n=>n+"%");
  add({id:"fg-room-wall-remove",icon:"room",hidden:cutHidden,
    label:()=>buildEnabled&&b.building&&cut()&&shared(b.state,b.pick!.index,cut()!)?"Remove from both rooms":"Remove opening",
    act:async()=>{
      const w=wall(),{n}=f.refused;
      let left=false;
      await change(s=>{
        const p=s.blocks[b.pick!.index];
        const i=b.selectedBlock!.openings!.indexOf(cut()!);
        if(buildEnabled&&b.building){({blocks:s.blocks,left}=fitThrough(s,b.pick!.index,undefined,i));return;}
        p.openings!.splice(i,1);
        if(!p.openings!.length)delete p.openings;
      });
      if(left&&f.refused.n===n)c.say("The other room's opening is still there.");
      if(room())focusWall(w);
    }});
  const skinAdd=b.coatings.fine?.coats.controls(b,add,environment.slider,wallHidden,()=>c.add(),s=>f.refuse(s));
  const hasSurface=skinTools(f,{add:skinAdd??add,change,environment,wall,named:namedWall,hidden:wallHidden,refresh:()=>c.add(),say:words=>c.say(words)});
  let wingDepth=4000,bayWidth=3000,bayDepth=1200;
  const wingHidden=()=>noWall()||!!b.selectedBlock?.sketch;
  environment.slider("fg-room-wall-depth","New room depth",wingHidden,()=>wingDepth,async n=>{wingDepth=n;c.add();},20000,3000,metres);
  add({id:"fg-room-wall-extend",icon:"room",hidden:wingHidden,label:"Add a room here",
    act:()=>onNamed(()=>change(s=>{
      const w=wall();
      if(typeof w==="string")extendRoom(s,b.pick!.index,w,wingDepth);
    }))});
  const bayHidden=()=>noWall()||!canClip(b.selectedBlock,!!b.state.joints?.some(pair=>pair.includes(b.pick!.index)));
  environment.slider("fg-room-wall-span","Bay width",bayHidden,()=>bayWidth,async n=>{bayWidth=n;c.add();},12000,1500,metres);
  environment.slider("fg-room-wall-pull","Bay depth",bayHidden,()=>bayDepth,async n=>{bayDepth=n;c.add();},6000,500,metres);
  for(const [id,label,sign] of [["bay","Project bay",1],["recess","Inset bay",-1]] as const)
    add({id:"fg-room-wall-"+id,icon:"size",hidden:bayHidden,label,act:()=>onNamed(async()=>{
      const i=hosts(b.selectedBlock!).indexOf(wall()),prev=b.selectedBlock!;
      await change(s=>{s.blocks[b.pick!.index]=bay(prev,i,bayWidth,sign*bayDepth);});
      if(room()&&hosts(b.selectedBlock!).length===hosts(prev).length+4)focusWall(i+2);
    })});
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
    label: () => (neighbour(side)?.remove ? "Disconnect" : "Connect rooms") + " · " + (b.building ? wallName(b.selectedBlock!,face).toLowerCase() : face),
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
      if (p[key]) {
        delete p[key];
        if (key==="roof") {delete p.roofPitch; delete p.roofStyle;}
      }
      else if (key === "base" || key === "steps") p[key] = f.supportDepth(p,key === "steps");
      else p[key] = true;
    }),
  });
  add({
    id:"fg-room-window-profile", icon:"room", hidden:()=>!room() || !b.selectedBlock?.windows,
    label:()=>"Window dimensions · "+(b.selectedBlock?.openingProfile??"Follow kit"),
    act:()=>change(s=>{
      const p=s.blocks[b.pick!.index];
      const next=cycle([...profiles,"auto"] as const,p.openingProfile??"auto");
      if(next==="auto") delete p.openingProfile;
      else p.openingProfile=next;
    }),
  });
  const roofHidden=()=>!room() || !b.selectedBlock?.roof;
  add({
    id:"fg-room-shape", icon:"room", hidden:roofHidden,
    label:()=>"Roof · "+(b.selectedBlock?.roofStyle ?? "Follow architecture"),
    act:()=>change(s=>{
      const p=s.blocks[b.pick!.index];
      const next=cycle([...roofStyles,"auto"] as const,p.roofStyle??"auto");
      if(next==="auto") { delete p.roofStyle; delete p.roofPitch; }
      else p.roofStyle=next;
    }),
  });
  environment.slider("fg-room-pitch","Roof rise per metre of span",
    ()=>roofHidden() || !b.selectedBlock?.roofStyle || b.selectedBlock.roofStyle==="flat",
    ()=>b.selectedBlock?.roofPitch??25,
    n=>change(s=>{s.blocks[b.pick!.index].roofPitch=n;}),60,5,n=>n+" cm");
  floorTools(f,add,change,()=>c.add());
  const loft=()=>b.selectedBlock?.loft;
  add({
    id:"fg-room-clip",icon:"size",
    label:()=>b.handles.clipping?"Finish clipping":"Clip corner",
    on:()=>b.handles.clipping,
    hidden:()=>b.tool!=="select" || !canClip(b.selectedBlock,!!b.state.joints?.some(pair=>pair.includes(b.pick?.index??-1))),
    act:()=>{
      b.handles.clip=b.handles.clipping?undefined:b.selectedBlock;
      b.highlight();
      c.add();
    },
  });
  add({
    id:"fg-room-loft",icon:"room",hidden:()=>!room()||!!b.selectedBlock?.sketch||!!b.selectedBlock?.floors||roomParts.open&&!loft(),
    label:()=>loft()?"Remove upper floor and stairs":"Add upper floor and stairs",
    act:()=>change(s=>{const p=s.blocks[b.pick!.index];setLoft(p,!p.loft);}),
  });
  add({
    id:"fg-room-flight",icon:"step",hidden:()=>!loft(),
    label:()=>"Stairs · "+(loft()?.side??"left")+" · "+metres(flightRun(loft()?.rise??3000))+" run",
    act:()=>change(s=>{
      const level=s.blocks[b.pick!.index].loft!;
      level.side=level.side==="left"?"right":"left";
    }),
  });
  for(const [key,label,values] of [
    ["rise","Floor rise",[2700,3000,3300,3600]],["bay","Window width",[700,900,1200,1400,1600]],
  ] as const)add({
    id:"fg-room-"+key,icon:"size",hidden:()=>!loft()||key==="bay"&&!b.selectedBlock?.windows,
    label:()=>label+" · "+metres(loft()?.[key]??0),
    act:()=>change(s=>{
      const p=s.blocks[b.pick!.index], level=p.loft!;
      // Skip presets which cannot fit this footprint. A small building
      // must still be able to cycle back to a shorter flight.
      let next=level[key];
      for(let i=0;i<values.length;i++){
        next=cycle<number>(values,next);
        if(next===level[key])break;
        const h=key==="rise"?p.h+next-level.rise:p.h;
        if(h>12000 || p.y+h+(p.roof?roofHeight(p):0)>b.maxHeightM*1000) continue;
        try{readLoft({...p,h,loft:{...level,[key]:next}});}catch{continue;}
        p.h=h;
        level[key]=next;
        return;
      }
      throw Error("Enlarge the room for more options.");
    }),
  });
  add({
    id:"fg-room-slice",icon:"look",hidden:()=>!f.view.active||(!loft()&&!b.groundCutaway),
    label:()=>b.groundCutaway?"Show upper floors":"Isolate ground floors",
    act:()=>b.isolateGround(!b.groundCutaway),
  });
  environment.slider("fg-room-blend","Ground blend",()=>!room(),
    ()=>Math.round((b.selectedBlock?.blend??0)/250),n=>change(s=>{
      const block=s.blocks[b.pick!.index];
      if(n) block.blend=n*250;
      else delete block.blend;
    }),16,0,n=>n?metres(n*250):"Off");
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
    id: "fg-finish",
    icon: "panel",
    label: () => "Brush material · " + b.finish,
    act() {
      b.finish = b.finish === "gray" ? "orange" : "gray";
    },
  });
  const brushTool = () => b.tool === "wall" || b.tool === "room" || b.tool === "floor" || b.tool === "path";
  environment.link({
    id: "fg-coat-link-new",
    hidden: () => !brushTool(),
    slot: () => b.finish,
    owner: () => (b.tool ? b.tool[0].toUpperCase() + b.tool.slice(1) : "Brush") + " tool",
    words: (slot) => sharedWords(b.state, slot),
  });
  add({
    id: "fg-surface",
    icon: "look",
    label: () => f.terrain ? "Terrain material · " + (b.state.surface === "natural" ? "by slope and height" : b.state.surface) + " ›" : "Terrain material · " + b.state.surface,
    act: () => f.terrain ? f.openTerrain?.() :
      change((s) => {
        s.surface = cycle(["orange", "natural", "gray"], s.surface);
      }),
  });
  // A build without --terrain-materials opens and draws worlds with materials by slope and height, and makes none.
  if (typeof __terrainMaterials !== "undefined" && __terrainMaterials) {
    const terrain = (f.terrain = new TerrainEditor(f, () => c.add()));
    terrain.openMaterial = (slot) => {
      const area = terrain.area;
      environment.openMaterial(slot, "Terrain materials", undefined, 0, undefined, () => f.openTerrain?.(area));
    };
    // Their page on the wrist is one of the terrain tab, and the rows around here belong to building.
    const here = section;
    section = "terrain";
    terrainRows(terrain, add, () => c.add());
    section = here;
  }

  add({
    id: "fg-size",
    kind: "line",
    hidden: noBlock,
    label: () => {
      const p = b.selectedBlock;
      if (!p) return "";
      const long = isPath(p), {w, d} = long ? boxOfPath(b.state.blocks, piecesOf(b.state.blocks, b.pick!.index)) : p;
      return "This " + (long ? "path" : p.type) + " · " + [w, d, p.h].map(metres).join(" × ") + " · " + (p.look?.pattern??p.cladding??p.finish);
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
        const finish = s.blocks[b.pick!.index].finish === "gray" ? "orange" : "gray";
        each(s, b.pick!.index, p => { delete p.tint; p.finish = finish; });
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
      holds: () => String((b.selectedBlock?.[axis] ?? 0) / 1000),
      fits: "number",
      label: () => name + " · " + metres(b.selectedBlock?.[axis] ?? 0),
      hidden: () => noBlock() || (!!b.selectedBlock?.sketch && axis!=="h"),
      act: (v) =>
        change((s) => {
          const mm = Math.round(Number(v) * 1000);
          if (!Number.isFinite(mm) || mm < 100) throw Error("Enter a dimension in metres.");
          const i = b.pick!.index;
          if (isPath(s.blocks[i])) each(s, i, p => { p.h = mm; });
          else if (s.blocks[i].shape) s.blocks[i] = sizeShape(s.blocks[i], { [axis]: mm });
          else resize(s, i, { ...s.blocks[i], [axis]: mm });
          if(buildEnabled && b.building)anchorTransform(b.state,s,buildMode(f).anchor);
        }),
    });
  }
  for(const finish of ["gray","orange","boards","stone","panels"] as const)add({
    id:"fg-coat-"+finish,label:finish[0].toUpperCase()+finish.slice(1),hidden:noBlock,
    on:()=>!!b.selectedBlock&&!b.selectedBlock.look&&(b.selectedBlock.cladding??b.selectedBlock.finish)===finish,
    act:()=>change(s=>each(s,b.pick!.index,block=>{
      delete block.tint;
      delete block.look;
      if(finish==="gray"||finish==="orange"){block.finish=finish;delete block.cladding}
      else {
        block.cladding=finish;
        block.finish="gray";
        block.tint={boards:0xb78a61,stone:0xa59e93,panels:0x788795}[finish];
      }
    }))
  });
  add({
    id:"fg-cladding",hidden:noBlock,
    label:()=>"Surface · "+(b.selectedBlock?.look ? named(b.selectedBlock.look.pattern) : b.selectedBlock?.cladding ?? "Inherit"),
    act:()=>change(s=>{
      const next=cycle(["boards","stone","panels",undefined] as const,s.blocks[b.pick!.index].cladding);
      each(s,b.pick!.index,p=>{delete p.look;if(next)p.cladding=next;else delete p.cladding;});
    }),
  });
  add({
    id:"fg-coat-tint",kind:"field",holds:()=>hex(b.selectedBlock?.tint??(b.state.paint??original)[b.selectedBlock?.finish??"gray"]),fits:"color",hidden:noBlock,
    label:()=>{
      const block=b.selectedBlock;
      const color=block?.tint??(b.state.paint??original)[block?.finish??"gray"];
      return "Selected color · #"+color.toString(16).padStart(6,"0");
    },
    act:value=>{
      if(!value||!/^#?[0-9a-f]{6}$/i.test(value.trim()))return f.refuse("Enter #RRGGBB.");
      return change(s=>each(s,b.pick!.index,p=>{p.tint=parseInt(value.trim().replace("#",""),16);}));
    }
  });
  environment.link({
    id: "fg-coat-link",
    hidden: noBlock,
    slot: () => b.selectedBlock?.finish ?? "gray",
    owner: () => "selected " + (b.selectedBlock?.sketch?.width ? "path" : b.selectedBlock?.type ?? "brush"),
    words: (slot) => sharedWords(b.state, slot),
    remove: {
      label: () => "Remove own " + [b.selectedBlock?.tint !== undefined && "color", b.selectedBlock?.look?.pattern ?? b.selectedBlock?.cladding].filter(Boolean).join(" and "),
      hidden: () => b.selectedBlock?.tint === undefined && !b.selectedBlock?.cladding && !b.selectedBlock?.look,
      act: () => change(s => {
        each(s, b.pick!.index, p => { delete p.tint; delete p.cladding; delete p.look; });
      }),
    },
  });
  add({
    id: "fg-pin-tint",
    hidden: noBlock,
    label: () => b.selectedBlock?.tint === undefined ? "Pin this color" : "Use kit color",
    act: () => change(s => {
      const p = s.blocks[b.pick!.index], tint = p.tint === undefined ? s.paint?.finishes?.[p.finish]?.color ?? (s.paint ?? original)[p.finish] : undefined;
      each(s, b.pick!.index, q => { if (tint === undefined) delete q.tint; else q.tint = tint; });
    }),
  });
  transform(false);

  const goEffects=(tab:string)=>{
    f.panel="entities";f.setMode("off","effect");f.wrist.open();
    if(!f.inXR)f.openInspector?.();
    c.run("fg-fx-tab-"+tab);
  };
  section = "terrain";
  f.elevation.actions(add);
  for(const tab of ["Glass","Maps"])add({id:"fg-mat-fx-"+tab,label:tab==="Glass"?"Glass":"Texture maps",act:()=>goEffects(tab)});
  environment.radius(false);
  add({
    id:"fg-tune-soften",hidden:()=>!f.brushPitch || !f.profile.noise,
    label:()=>f.softenPeaks?"Soften peaks · "+f.brushTexture().noise+"% at "+metres(f.brushFeature(f.brushTexture().scale)):"Soften peaks · Off",
    on:()=>f.softenPeaks,act(){f.softenPeaks=!f.softenPeaks;c.add();},
  });
  for (const [key, name, min, max] of [
    ["height", "Height", 10, () => f.heightLimit],
    ["core", "Inner radius", 0, 85], ["noise", "Noise", 0, 100], ["scale", "Feature size", 500, 8000]
  ] as const) environment.slider("fg-tune-"+key,name,
    () => f.spherical || f.mode==="off" || (key!=="core" && !texture()),
    () => key==="height" ? f.brushHeight : f.profile[key],
    async n=>{f.profile[key]=n; f.note(); c.add();},max,min,key==="scale"?v=>metres(f.brushFeature(f.mode==="erode" ? f.brushTexture(v).scale : v)):key==="height"?metres:undefined);
  environment.materials();
  add({id:"fg-smooth",label:"Smooth terrain",icon:"size",on:()=>f.mode==="smooth",
    act:()=>f.setMode(f.mode==="smooth"?"off":"smooth")});
  add({ id: "fg-erode", label: "Erode", icon: "dig",
    on: () => f.mode === "erode",
    act: () => f.setMode(f.mode === "erode" ? "off" : "erode") });
  // Zoom is the detail setting: there is nothing to press here.
  add({id:"fg-tune-detail",kind:"line",hidden:()=>!f.detail,act(){},
    label:()=>{
      const mm=f.detail!;
      return "Detail "+(mm<1000 ? mm/10+" cm" : mm/1000+" m")+(mm<=250 ? "" : f.view.active ? " · Zoom in for finer" : " · A smaller brush is finer");
    }});
  if(f.landforms) {
    const land=f.landforms;
    land.rocks.actions(add);
    add({id:"fg-form-link",label:()=>land.linked?"Height follows size":"Height stays the same",
      hidden:()=>!land.mountain,on:()=>land.linked,act(){land.toggle();c.add();}});
    add({id:"fg-form-wear",label:"Wear away",icon:"dig",on:()=>f.mode==="erode"&&f.pattern==="hydraulic",
      act(){land.wear();c.add();}});
  }
  let formsOpen=false;
  add({id:"fg-forms",hidden:()=>!f.shaping&&!f.inXR,label:()=>f.form?"Landform · "+f.form:"Landform · Standard",
    act:()=>{formsOpen=!formsOpen;}});
  add({id:"fg-form-reset",hidden:()=>!formsOpen||!f.form,label:"Standard brush",act:()=>{f.form=undefined;formsOpen=false;f.note()}});
  for(const form of landforms)add({id:"fg-form-"+form,hidden:()=>!(f.landforms&&form==="mountain")&&(!formsOpen||!f.shaping&&!f.inXR),
    label:form[0].toUpperCase()+form.slice(1),on:()=>f.form===form&&f.shaping,
    act:()=>{f.useForm(form);formsOpen=false;}});
  add({ id:"fg-lower", icon:"raise", hidden:()=>!f.shapingGround,
    label:()=>"Direction · "+(f.lowering?"Lower":"Raise"), act:()=>f.toggleLower() });
  add({ id:"fg-sculpt-curve", icon:"raise", hidden:()=>f.mode==="off" || f.digging,
    label:()=>"Curve · "+f.curveLabel, act() {
      // Lowering with a sphere is Dig, its own tool. Raising may still add a sphere.
      const curves = !f.shaping ? ["round","ridge","linear"] as const :
        f.mode==="add" ? ["round","ridge","linear","level","volume"] as const : ["round","ridge","linear","level"] as const;
      const next = curves[(curves.findIndex(c => c === (f.spherical ? "volume" : f.curve))+1)%curves.length]!;
      if(next==="volume"||next==="level")f.form=undefined;
      if (f.shaping) f.volume = next === "volume";
      if (next !== "volume") f.profile.curve = next;
      f.note();
    } });
  const texture = () => f.mode !== "off" && !f.spherical && f.curve !== "level" && f.mode !== "smooth";
  add({ id: "fg-pattern", icon: "raise", hidden: () => f.mode !== "erode",
    label: () => "Pattern · "+f.patternLabel,
    act() { f.pattern = cycle(patterns, f.pattern); f.note(); } });
  add({ id: "fg-strength", icon: "size", hidden: () => f.mode !== "erode" && f.mode!=="smooth",
    label: () => "Strength · " + f.intensity,
    act() { f.strength = 1 + f.strength % 3; f.note(); } });
  add({id:"fg-wear",hidden:()=>f.mode!=="erode",label:"Paint exposed earth & rock",on:()=>f.paintErosion,
    act:()=>{f.paintErosion=!f.paintErosion;f.note();}});
  environment.slopes();
  const forestActive=()=>b.tool==="land"&&["forest","grow","shrink","clear"].includes(b.layer);
  let erasingCover=false;
  const group=()=>forestActive()?"forest":(b.seed==="erase"?erasingCover:isLow(b.seed))?"cover":"trees";
  const plant=(kind:typeof b.seed)=>{
    b.specimen=undefined;b.pickPlant=false;b.singlePlant=false;b.copyPlant=undefined;
    f.setMode("off","plant");
    if(kind==="erase")erasingCover=group()==="cover";
    b.seed=kind;
    f.resize(0);
  };
  for(const [key,label] of [["trees","Trees"],["cover","Plants"],["forest","Forest"]] as const){
    add({id:"fg-plant-group-"+key,label,on:()=>group()===key,act(){
      if(key==="forest"){f.setMode("off","land");b.layer="forest";f.resize(0);}
      else plant(key==="trees"?"oak":"grass");
    }});
  }
  let climate=false;
  const hideClimate=()=>!plantMenu&&!climate||(!forestActive()&&b.tool!=="plant");
  add({id:"fg-plant-climate",label:landscapeWriter.open?"Season & wind · World":"Wind · World",on:()=>climate,
    hidden:()=>!forestActive()&&b.tool!=="plant",act(){climate=!climate;c.add();}});
  if(landscapeWriter.open)for(const [name,day] of [["Original",0],["Spring",106],["Summer",190],["Autumn",287],["Winter",15]] as const)
    add({id:"fg-plant-season-"+day,label:name,hidden:hideClimate,on:()=>(b.state.paint?.season??0)===day,
      act:()=>change(s=>{s.paint={...(s.paint??original),season:day};})});
  for(const [key,label] of [["strength","Wind"],["heading","Heading"],["gust","Gusts"]] as const)
    environment.slider("fg-plant-wind-"+key,label,()=>hideClimate()||!!b.state.atmosphere?.space,
      ()=>(b.state.wind??baseWind)[key],v=>change(s=>{s.wind={...baseWind,...s.wind,[key]:v};}),
      key==="heading"?359:100,0,v=>v+(key==="heading"?"°":"%"));
  const firstPlant=actions.length;
  const plantMenu=treeTools(f,add,environment.slider,change,plant,()=>c.add(),()=>{c.run("forge-delete");},words=>c.say(words));
  f.plantMenu=plantMenu;
  const libraryRows=new Set(actions.slice(firstPlant));
  for(const kind of [...species.filter(k=>!isSlot(k)),"erase"] as const) add({
    id:"fg-plant-"+kind,icon:kind==="erase"?"close":"raise",
    label:kind==="erase"?"Erase plants":flora[kind].action,
    hidden:()=>group()==="forest"||kind!=="erase"&&((group()==="cover")!==isLow(kind)||!newKinds.open&&isGrown(kind)),
    on:()=>b.tool==="plant"&&b.seed===kind,
    act(){
      const off=b.tool==="plant"&&b.seed===kind&&!b.selectedPlant&&!b.pickPlant;
      if(off)f.setMode("off");
      else plant(kind);
    }
  });
  environment.slider("fg-range-plant","Brush radius",()=>!b.plantBrush&&!forestActive(),
    ()=>Math.round((forestActive()?b.radius:b.plantRadius)/250),async n=>{
      if(!forestActive())b.plantRadius=n*250;
      else if(b.layer==="forest")b.forestRadius=n*250;
      else b.landRadius=n*250;
      f.resize(0);
    },()=>Math.max(64,Math.ceil((forestActive()?b.radius:b.plantRadius)/250)),()=>forestActive()&&b.layer==="forest"?8:1,n=>n/4+" m");
  for(const [kind,label] of [["forest","Paint forest"],["grow","Grow"],["shrink","Shrink"],["clear","Clear planting"]] as const)
    add({id:"fg-plant-area-"+kind,label,hidden:()=>!forestActive(),on:()=>b.layer===kind,
      act(){b.layer=kind;f.resize(0);}});
  const noForest=()=>!!b.forestSow||!forestActive()||b.layer!=="forest";
  environment.slider("fg-plant-fringe","Forest edge",()=>!forestActive()||b.layer!=="forest",()=>b.forestFringe,
    async n=>{b.forestFringe=n;c.add();});
  const defaults=():import("./voxel/studio.js").ForestMix=>[35,65,55,45];
  add({id:"fg-plant-mix",label:()=>b.forestMix?"Restore natural mix":"Customize mix",hidden:noForest,
    act(){b.forestMix=b.forestMix?undefined:defaults();c.add();}});
  for(const [i,label] of ["Oak","Spruce","Fern","Grass"].entries())
    environment.slider("fg-plant-weight-"+i,label+" density",()=>noForest()||!b.forestMix,
      ()=>b.forestMix?.[i]??0,async n=>{
        const mix=b.forestMix;
        if(!mix)return;
        if(!n&&!mix.some((v,j)=>j!==i&&v))return f.refuse("Keep at least one species in the forest.");
        mix[i]=n;c.add();
      });
  add({id:"fg-plant-replant",label:"Apply mix to last forest",hidden:()=>noForest()||!lastForest(),
    act:()=>change(s=>{
      const mark=lastForest(s)!;
      mark.fringe=b.forestFringe;
      if(b.forestMix)mark.mix=[...b.forestMix];else delete mark.mix;
    })});
  const lastForest=(s=b.state)=>s.marks?.filter(m=>m.kind==="forest"&&!m.sow).at(-1);
  add({id:"fg-plant-real",label:"Real-sized trees in last forest",hidden:()=>noForest()||!lastForest()||!!lastForest()!.real,
    act:()=>change(s=>{lastForest(s)!.real=true;})});
  plantTools(f,add,environment.slider,change,plantMenu?.group);
  const geo=()=>b.state.paint?.geology??highland;
  const terrainSetting=(patch:Partial<Geology>)=>change(s=>{
    s.surface="natural";
    s.paint={...s.paint??original,geology:{...geo(),...patch}};
  });
  const hideGeo=()=>b.state.surface!=="natural";
  add({id:"fg-rock-type",hidden:hideGeo,label:()=>b.state.paint?.geology?"Stone · "+geo().stone:"Use geological materials",
    act:()=>terrainSetting({stone:b.state.paint?.geology?cycle(stones,geo().stone):geo().stone})});
  const classic=()=>!b.state.paint?.geology||hideGeo();
  add({id:"fg-soil-type",hidden:classic,label:()=>"Earth · "+geo().soil,act:()=>terrainSetting({soil:cycle(soils,geo().soil)})});
  add({id:"fg-cover-type",hidden:classic,label:()=>"Ground · "+geo().cover,act:()=>terrainSetting({cover:cycle(covers,geo().cover)})});
  environment.slider("fg-snow","Snow line",()=>classic()||hasLayers(b.state.paint),()=>Math.round(geo().snow/500),async n=>{await terrainSetting({snow:n*500});},50,10,
    n=>n>=50?"Off":metres(n*500));
  environment.slider("fg-damp","Moisture",classic,()=>geo().damp,async n=>{await terrainSetting({damp:n});});
  add({id:"fg-natural",label:"Natural ground",icon:"look",
    on:()=>b.state.surface==="natural",
    act:()=>change(s=>{s.surface=s.surface==="natural"?"gray":"natural";})});
  section = "nature";
  environment.radius(true);
  environment.water();
  let weather=false;
  const wind=()=>b.state.wind??calm;
  const weatherEdit=(patch:Partial<WindSettings>)=>change(s=>{s.wind={...wind(),...patch};});
  const compass=["N","NE","E","SE","S","SW","W","NW"];
  add({id:"fg-wind",label:()=>weather?"Close wind settings":"Wind · "+(wind().strength?wind().strength+"%":"Calm"),
    act:()=>{weather=!weather;}});
  environment.slider("fg-wind-power","Strength",()=>!weather,()=>wind().strength,async n=>{await weatherEdit({strength:n});});
  sliderStep.set("fg-wind-heading",1);
  environment.slider("fg-wind-heading","Blow toward",()=>!weather,()=>Math.round(wind().heading/45)%8,async n=>{await weatherEdit({heading:n*45});},7,0,
    n=>compass[n]+" · "+n*45+"°");
  environment.slider("fg-wind-gust","Gusts",()=>!weather,()=>wind().gust,async n=>{await weatherEdit({gust:n});});
  for(const key of Object.keys(voices) as (keyof typeof voices)[])add({
    id:"fg-wind-"+key,hidden:()=>!weather,
    label:()=>({air:"Wind",rustle:"Rustle",creak:"Creaks"})[key]+" · "+(b.state.sounds??woodlandSounds)[key],
    act:()=>change(s=>{
      const sound=s.sounds??woodlandSounds;
      s.sounds={...sound,[key]:cycle<string>(voices[key],sound[key])};
    }),
  });
  const water=()=>b.state.paint?.water??"Lagoon";
  const land=(kind:Layer,label:string)=>add({id:"fg-land-"+kind,label,icon:"raise",
    on:()=>b.tool==="land"&&b.layer===kind,act(){
      const off=b.tool==="land"&&b.layer===kind;
      f.setMode("off",off?null:"land");
      b.layer=kind;
      if(kind==="river"&&!off)b.sampleRiver();
      f.resize(0);
    }});
  add({id:"fg-sea",label:()=>b.state.sea===undefined?"Add water level · 4.10 m":"Remove level · "+metres(b.state.sea),
    on:()=>b.state.sea!==undefined,act:()=>change(s=>{if(s.sea===undefined)s.sea=4100;else {delete s.sea;oceanEnds(s);}})});
  add({id:"fg-water-ocean",label:()=>"Infinite ocean · "+(b.state.ocean?"On":"Off"),
    on:()=>!!b.state.ocean,
    act:()=>change(s=>{if(s.ocean)oceanEnds(s);else {s.sea??=4100;s.ocean=true;oceanStarts(s);}})});
  // As high and as low as the map goes, once such water is open, and for a lake that lies there already.
  const wide=(m?:{points:number[][]})=>b.maxHeightM>24 && (highWater.open || !!m && (m.points[0][2]>24000||m.points[0][2]< -8000));
  const highest=(m?:{points:number[][]})=>wide(m) ? b.maxHeightM*100 : 2400, lowest=(m?:{points:number[][]})=>wide(m) ? -12800 : -800;
  // Centimetre slider resolution preserves the initial 4.10 m level.
  sliderStep.set("fg-water-level",25);
  environment.slider("fg-water-level","Water level",()=>b.state.sea===undefined,()=>Math.round((b.state.sea??4100)/10),
    async n=>change(s=>{s.sea=n*10;}),()=>highest(),()=>lowest(),n=>metres(n*10));
  add({id:"fg-water-style",label:()=>"Look · "+water(),act:()=>change(s=>{
    s.paint={...s.paint??original,water:cycle(waterChoices(),water())};
  })});
  land("pond","Pond");land("river","River & falls");land("drain","Drain");
  const pond = () => b.tool==="land" && b.layer==="pond";
  for(const [id,label,outline] of [["outline","Draw the outline",true],["brush","Brush",false]] as const)
    add({id:"fg-water-"+id,label,hidden:()=>!pond(),on:()=>b.enclosePond===outline,act(){b.enclosePond=outline;}});
  add({id:"fg-water-pond-help",kind:"line",hidden:()=>!pond(),act(){},
    label:()=>b.enclosePond?"Draw around it and let go.":"Drag to paint water along your line."});
  const lastPond=(s=b.state)=>{
    const marks=s.marks;
    if(marks)for(let i=marks.length-1;i>=0;i--)if(marks[i].enclosed)return marks[i];
  };
  sliderStep.set("fg-water-pond-level",10);
  environment.slider("fg-water-pond-level","Last lake level",()=>!pond()||!lastPond(),
    ()=>Math.round((lastPond()?.points[0][2]??0)/10),
    async n=>change(s=>{const m=lastPond(s);if(m)s.marks![s.marks!.indexOf(m)]=releveled(f.recipe(),s.marks!.indexOf(m),n*10);}),
    ()=>highest(lastPond()),()=>lowest(lastPond()),n=>metres(n*10));
  const river = () => b.tool === "land" && b.layer === "river";
  const drawingRiver = () => river() && b.riverMode !== "rock";
  const selectedRock = () => river() && b.riverMode === "rock" && !!b.pickedRock;
  // Keep the last density for each brush. A new overlay adds only moving water.
  const density = { channel: b.fallsRocks, layer: 0 };
  for (const [mode,label] of [["channel","Channel"],["layer","Layer"],["rock","Rocks"]] as const)
    add({
      id: "fg-water-mode-" + mode, label, hidden: () => !river(), on: () => b.riverMode === mode,
      act() {
        if (b.riverMode === mode) return;
        if (b.riverMode !== "rock") density[b.riverMode] = b.fallsRocks;
        if (mode !== "rock") b.fallsRocks = density[mode];
        b.pickedRock = undefined;
        b.riverMode = mode;
        b.sampleRiver();
        b.highlight();
        f.resize(0);
      },
    });
  add({
    id: "fg-water-help", kind: "line", hidden: () => !river(),
    label: () => b.riverMode === "rock"
      ? b.pickedRock ? "Drag the selected rock to move it." : "Pick a river rock to move, resize or remove it."
      : b.riverMode === "layer" ? "Paint a stream over rocks or water. The bed stays intact."
        : "Drag downhill to cut a channel. Layer adds smaller streams.",
    act() {},
  });
  for (const [style,label] of [["silk","Silk"],["braid","Braid"],["torrent","Torrent"]] as const)
    add({
      id: "fg-water-flow-" + style, label, hidden: () => !drawingRiver(), on: () => b.fallsStyle === style,
      act() { b.fallsStyle = style; },
    });
  environment.slider("fg-water-speed","Flow speed",()=>!drawingRiver(),
    ()=>b.fallsRate,async n=>{b.fallsRate=n;},250,10);
  add({id:"fg-water-rock-style",label:()=>"River stone · "+(b.fallsStone??"mixed"),hidden:()=>!landscapeWriter.open||!drawingRiver(),
    act(){b.fallsStone=stoneTypes[b.fallsStone?stoneTypes.indexOf(b.fallsStone)+1:0];c.add();}});
  environment.slider("fg-water-rocks","Rock density",()=>!drawingRiver(),
    ()=>b.fallsRocks,async n=>{b.fallsRocks=n;});
  add({
    id: "fg-water-seed", label: () => "Shuffle pattern · " + b.fallsSeed, hidden: () => !drawingRiver(),
    act() { b.fallsSeed = b.fallsSeed % 65535 + 1; },
  });
  const applyRiver = async (action: "update" | "delete-layer" | "remove" | "reset" | number) => {
    // Queue the edit through change with its original drawing. Looking up
    // the last layer or selected rock after waiting can target another one.
    try {
      await f.change(action === "update" ? b.updateRiver() : action === "delete-layer" ? b.removeLayer() : b.editRock(action));
    } catch (e) {
      f.refuse((e as Error).message);
    }
  };
  add({
    id: "fg-water-update", label: () => b.riverMode === "layer" ? "Update last layer" : "Update last channel",
    hidden: () => !drawingRiver() || b.lastRiver < 0, act: () => applyRiver("update"),
  });
  add({
    id: "fg-water-delete-layer", label: "Remove last layer", tone: "warn",
    hidden: () => !river() || b.riverMode !== "layer" || b.lastRiver < 0, act: () => applyRiver("delete-layer"),
  });
  add({
    id: "fg-water-mend", label: "Mend rivers and lakes", hidden: () => !f.canMendWater,
    act: async () => { if (!f.soon(() => f.mendWater())) await f.mendWater(); },
  });
  environment.slider("fg-water-scale","Rock size",()=>!selectedRock(),
    ()=>b.pickedRock?.scale??100,applyRiver,300,25);
  add({id:"fg-water-reset",label:"Reset rock",hidden:()=>!selectedRock(),act:()=>applyRiver("reset")});
  add({id:"fg-water-remove",label:"Remove rock",tone:"warn",hidden:()=>!selectedRock(),act:()=>applyRiver("remove")});
  environment.slider("fg-water-depth","Bed depth",()=>b.tool!=="land"||!(b.layer==="pond"||b.layer==="river"&&b.riverMode==="channel"),
    ()=>b.waterDepth,async n=>{b.waterDepth=n;c.add();},3000,100,n=>n+" mm");
  if(landscapeWriter.open)land("outcrop","Paint outcrops");
  const noStone=()=>!landscapeWriter.open||b.tool!=="land"||b.layer!=="outcrop";
  add({id:"fg-outcrop-style",label:()=>"Stone · "+b.formation.stone,hidden:noStone,
    act(){b.formation.stone=stoneTypes[(stoneTypes.indexOf(b.formation.stone)+1)%stoneTypes.length];c.add();}});
  for(const [key,label,min,max] of [["rise","Height",20,800],["density","Density",1,100]] as const)
    environment.slider("fg-outcrop-"+key,label,noStone,()=>b.formation[key],n=>{b.formation[key]=n;c.add();},max,min,n=>n+"%");
  add({id:"fg-outcrop-seed",label:()=>"Shuffle · "+b.formation.seed,hidden:noStone,
    act(){b.formation.seed=(b.formation.seed+1)%65536;c.add();}});
  add({id:"fg-outcrop-apply",label:"Update last outcrop",hidden:()=>noStone()||!b.state.marks?.some(m=>m.formation),
    act:()=>change(s=>{s.marks!.filter(m=>m.formation).at(-1)!.formation={...b.formation};})});
  land("forest","Plant forest");
  land("grow","Grow plants");land("shrink","Shrink plants");land("clear","Clear planting");
  for(const sectionName of ["nature","terrain"]){
    section=sectionName;
    environment.slider("fg-size-"+sectionName,"Plant size",()=>b.pickPlant||!!b.selectedPlant||b.tool==="plant"&&b.seed==="erase"||b.tool!=="plant" && !(b.tool==="land"&&b.layer==="forest"),
      ()=>b.plantScale,async n=>{b.plantScale=n;c.add();},250,20,
      n=>b.tool==="plant"&&b.seed!=="erase"&&!isLow(b.seed)?n+"% · "+Math.round(flora[b.seed].height*realScale(b.seed,n)*(b.state.paint?.garden?.[b.seed]?.height??100)/1e4)+" m":n+"%");
  }
  section="nature";
  land("road","Roads");land("unroad","Erase road");
  roadTools(f,add,environment.slider,()=>c.add(),change);
  environment.link({
    id: "fg-road-mat",
    hidden: () => b.tool !== "land" || b.layer !== "road",
    slot: () => b.road.surface,
    owner: () => "Road tool",
    remove: {
      label: () => "Reset " + b.road.surface + " to the kit's material",
      hidden: () => !b.state.paint?.finishes?.[b.road.surface],
      act: () => environment.reset(b.road.surface, true),
    },
  });
  environment.link({
    id: "fg-road-walk-mat",
    hidden: () => b.tool !== "land" || b.layer !== "road" || !b.road.walk || b.road.surface === "sidewalk",
    slot: () => "sidewalk",
    owner: () => "Road tool",
  });
  const paintSlot = () => (b.layer === "mineral" ? "accent" : b.layer as "grass" | "soil" | "rock" | "sand");
  environment.link({
    id: "fg-paint-mat",
    hidden: () => b.tool !== "land" || !["grass", "soil", "rock", "sand", "mineral"].includes(b.layer),
    slot: paintSlot,
    owner: () => "Paint tool",
    remove: {
      label: "Reset to the kit's material",
      hidden: () => !b.state.paint?.finishes?.[paintSlot()],
      act: () => environment.reset(paintSlot(), true),
    },
  });
  environment.link({
    id: "fg-water-mat",
    hidden: () => b.tool !== "land" || (b.layer !== "pond" && b.layer !== "river"),
    slot: () => "water",
    owner: () => "Water tool",
  });
  land("grass","Paint turf");land("soil","Paint soil");land("rock","Paint stone");land("sand","Paint sand");land("mineral","Paint accent");land("restore","Erase texture");
  // Paint where a ground layer set holds instead of the world's own rules.
  land("region","Paint an area with its own materials");
  const regionBrush=()=>b.tool!=="land"||b.layer!=="region";
  const setName=(i:number)=>i?b.state.paint?.regions?.[i-1]?.name??"Set "+i:"World rules";
  for(const i of [0,1,2,3])add({id:"fg-region-set-"+i,hidden:()=>regionBrush()||(i>0&&!b.state.paint?.regions?.[i-1]),
    label:()=>i?setName(i):"Restore world rules",on:()=>b.regionSet===i,act(){b.regionSet=i;c.add();}});
  add({id:"fg-region-new",hidden:()=>regionBrush()||(b.state.paint?.regions?.length??0)>=maxRegions,
    label:"New ground layer set",act:()=>change(s=>{
      s.surface="natural";
      s.paint??=structuredClone(original);
      const list=s.paint.regions??=[];
      list.push({name:"Set "+(list.length+1)});
      b.regionSet=list.length;
    })});
  environment.slider("fg-region-soft","Edge fade",regionBrush,()=>b.regionSoftness,async n=>{b.regionSoftness=n;c.add();},100,0);
  add({id:"fg-region-edit",hidden:()=>regionBrush()||!b.regionSet,label:()=>"Edit the materials of "+setName(b.regionSet)+" ›",
    act:()=>environment.openGround(b.regionSet,"Paint tool")});
  add({id:"fg-region-help",kind:"line",hidden:regionBrush,act(){},
    label:()=>b.state.paint?.regions?.length?"Paint a set where its own slopes, stone and snow should hold. Edges break up with the ground's noise.":"Make a set first, then paint it onto the land."});
  add({id:"fg-accent",label:()=>"Accent · "+geo().accent,act:()=>terrainSetting({accent:cycle(deposits,geo().accent)})});
  environment.slider("fg-softness","Paint softness",()=>false,()=>b.softness??geo().softness,async n=>{
    b.softness=undefined;
    await terrainSetting({softness:n});
  });
  section = "lighting";
  add({id:"fg-local-light",label:"Lamp & reflection probe",act:()=>goEffects("Place")});
  add(cloudShadowControl(f));
  environment.sky();
  skyEffectControls(f).forEach(add);
  tool("light", "Place light", "pin");
  tool("select", "Select", "look");
  if (f.far) f.far.controls(f,add,()=>c.add());
  else {
  const absent = () => !b.state.backdrop;
  add({ id: "fg-sky-help", kind: "line", hidden: () => !absent(), label: "3D skybox · Pick a save in My Worlds", act() {} });
  // The same values as the buttons these replace: even scales from 4× to 12×, turns in 15° steps.
  sliderStep.set("fg-sky-scale",1);
  environment.slider("fg-sky-scale","Skybox size",absent,()=>Math.round((b.state.backdrop?.scale??4)/2),
    async n=>{await change(s=>{s.backdrop!.scale=n*2;});},6,2,n=>n*2+"×");
  sliderStep.set("fg-sky-turn",1);
  environment.slider("fg-sky-turn","Rotate sky",absent,()=>Math.round((b.state.backdrop?.yaw??0)/15)%24,
    async n=>{await change(s=>{s.backdrop!.yaw=n*15;});},23,0,n=>n*15+"°");
  for (const axis of ["x","y","z"] as const) add({
    id: "fg-sky-" + axis, kind: "field", holds: () => String((b.state.backdrop?.[axis] ?? 0) / 1000), fits: "number", hidden: absent,
    label: () => "Sky origin " + axis.toUpperCase() + " · " + metres(b.state.backdrop?.[axis] ?? 0),
    act: value => change(s => {
      if (!value?.trim() || !Number.isFinite(Number(value))) throw Error("Enter the source coordinate in metres.");
      s.backdrop![axis] = Math.round(Number(value) * 1000);
    }),
  });
  add({ id: "fg-sky-clear", icon: "close", hidden: absent, label: "Remove skybox",
    act: () => change(s => { delete s.backdrop; }) });
  }
  function lamp(k: "power" | "range" | "color", name: string, values: number[], fmt: (n: number) => string) {
    add({
      id: "fg-light-" + k,
      hidden:()=>f.inXR && k!=="color",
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
  for (const [key,label,min,max] of [["power","Power",0,300],["range","Range",500,24000]] as const)
    environment.slider("fg-light-"+key+"-range",label,()=>false,()=>(b.selectedLight??b.light)[key],
      async n=>{if (b.selectedLight) await change(s=>{s.lights[b.pick!.index][key]=n;}); else {b.light[key]=n;c.add();}},
      max,min,key==="range"?metres:n=>n+" cd");
  environment.slider("fg-light-height","Placement height",()=>false,()=>Math.round(b.lightHeight/100),
    async n=>{b.lightHeight=n*100;c.add();},40,5,n=>metres(n*100));
  add({id:"fg-sky", kind:"field", holds:()=>hex(b.state.sky), fits:"color", hidden:()=>!!b.state.atmosphere,
    label:()=>"Sky · "+hex(b.state.sky), act(value){
      if(!value || !/^#?[0-9a-f]{6}$/i.test(value.trim())) return f.refuse("Use a color such as #637184.");
      return change(s=>{s.sky=parseInt(value.trim().replace("#",""),16);});
    }});
  for(const [key,name,max] of [
    ["fill","Ambient",400],["sun","Sun",600],["azimuth","Sun direction",359],["elevation","Sun altitude",90]
  ] as const) environment.slider("fg-tune-"+key,name,()=>!!b.state.atmosphere,
    ()=>b.state[key], n=>change(s=>{s[key]=n;}), max,0,
    n=>key==="fill"||key==="sun"?n+"%":n+"°");

  transform(true);
  section = "entities";
  f.cast?.actions(add);
  zoneTools(f,c,add,change);
  effectTools(f,c,add,change);
  if (particleEditor.open) {
    // Its rows are there while it is open, on pages of their own.
    section = "particles";
    particleTools(f,kit,add,change);
    section = "entities";
  }
  const stamp=f.stickers, noDecal=()=>b.tool!=="decal";
  add({id:"fg-decal",label:"Surface decals",on:()=>!noDecal(),act:()=>f.setMode("off",noDecal()?"decal":null)});
  if(buildEnabled)decalChoices(f,add);
  add({id:"fg-decal-kind",label:()=>"Design · "+stamp.kind,hidden:()=>b.building||noDecal(),
    act(){stamp.kind=cycle(offered,stamp.kind);stamp.erase=false;c.add();}});
  for (const [key,label,max,step] of [["size","Decal width",49,100],["angle","Turn decal",359,1]] as const){
    const min=key==="size"?100:0;
    if(min)sliderText.set("fg-decal-"+key,v=>min+v*step+" mm");
    add({id:"fg-decal-"+key,hidden:noDecal,label,kind:"slider",
      slider:{value:()=>(stamp[key]-min)/step,max:()=>max,text:()=>stamp[key]+(min?" mm":"°")},
      act(v){const n=Number(v);if(Number.isInteger(n)&&n>=0&&n<=max){stamp[key]=min+n*step;c.add();}}});
  }
  add({id:"fg-decal-opacity",hidden:noDecal,label:"Opacity",kind:"slider",slider:{value:()=>stamp.opacity,max:()=>100,text:()=>stamp.opacity+"%"},act(v){stamp.opacity=Number(v);c.add();}});
  add({id:"fg-decal-tint",hidden:noDecal,label:()=>"Tint #"+stamp.tint.toString(16).padStart(6,"0"),kind:"field",holds:()=>hex(stamp.tint),fits:"color",act(v){if(v&&/^#?[a-f0-9]{6}$/i.test(v)){stamp.tint=parseInt(v.replace("#",""),16);c.add();}}});
  add({id:"fg-decal-erase",hidden:noDecal,label:"Erase decals",on:()=>stamp.erase,act(){stamp.erase=!stamp.erase;c.add();}});
  const panels=f.displays;
  const sign=()=>panels.current;
  const hiddenSign=()=>b.tool!=="sign";
  const update=(patch:Partial<Sign>)=>{
    if(!panels.selected){
      const next={...panels.draft,...patch};
      try{signs([{...next,id:"000000000000"}],onTallMaps);panels.draft=next;c.add();}
      catch(e){f.refuse((e as Error).message);}
      return;
    }
    return change(s=>{
      const i=s.signs?.findIndex(p=>p.id===panels.selected)??-1;
      if(i>=0)s.signs![i]={...s.signs![i],...patch};
    });
  };
  add({id:"fg-sign",icon:"note",label:"Signs & buttons",on:()=>!hiddenSign(),act:()=>{f.panel="entities";f.setMode("off",hiddenSign()?"sign":null);}});
  const control=(a:UiAction)=>add({...a,hidden:()=>hiddenSign()||!!a.hidden?.()});
  control({id:"fg-sign-info",kind:"line",label:()=>panels.selected?"Selected · Tap another sign to edit it":"New sign · Tap a surface to place",act(){}});
  control({id:"fg-sign-new",icon:"note",label:"Copy settings to a new sign",hidden:()=>!panels.selected,act(){
    panels.draft={...sign(),id:"",y:0};delete panels.draft.soil;panels.selected="";
  }});
  control({id:"fg-sign-text",kind:"field",holds:()=>sign().text,label:()=>"Text · "+sign().text,act:v=>update({text:v?.trim()??""})});
  const verbs={benchmark:"Quest comparison",none:"Display",toggle:"Switch",start:"Start game",stop:"Stop game",wind:"Toggle wind",level:"Travel to level",gate:"Gate · open on signal",spawn:"Prop · spawn on signal",remove:"Prop · remove on signal"};
  control({id:"fg-sign-switch",label:"Make a push button",hidden:()=>sign().action!=="none",act:()=>update({action:"toggle",switch:"Right"})});
  control({id:"fg-sign-action",icon:"play",label:()=>"Role · "+verbs[sign().action],act:()=>{
    const action=cycle(actionsForSigns,sign().action);
    return update({action,level:action==="level"?catalog[0].slug:undefined,hold:undefined,
      input:activePanel({...sign(),action})&&action!=="level"?sign().input:undefined});
  }});
  control({id:"fg-sign-level",label:()=>"Level · "+(catalog.find(d=>d.slug===sign().level)?.name??"Unavailable"),hidden:()=>sign().action!=="level",act:()=>update({level:cycle(catalog.map(d=>d.slug),sign().level!)})});
  control({id:"fg-sign-button",label:()=>"Push button · "+(sign().switch??"Right"),hidden:()=>!activePanel(sign()),act:()=>update({switch:cycle(switches,sign().switch??"Right")})});
  const inputName=()=>b.state.inputs?.[sign().input!]?.name??USER_ACTION;
  control({id:"fg-sign-input",label:()=>"Input · "+inputName(),hidden:()=>!activePanel(sign())||sign().action==="level",act:()=>{
    const enabled=slots.filter(k=>b.state.inputs?.[k]);
    if(!enabled.length)return c.say("Name an action under Settings → Use controls first.");
    return update({input:cycle([undefined,...enabled],sign().input)});
  }});
  control({id:"fg-sign-hold",label:()=>sign().hold?"While held · release to stop":"Press to toggle",on:()=>!!sign().hold,
    hidden:()=>sign().action!=="toggle",act:()=>update({hold:sign().hold?undefined:true})});
  control({id:"fg-sign-help",kind:"line",hidden:()=>!activePanel(sign()),label:()=>{
    const channel=sign().channel;
    if(sign().action==="benchmark")return inputName()+" → Speed test this map or open the official Bellwater test.";
    const linked=receivers(b.state,channel,sign().id);
    return inputName()+" → "+(linked.length?"Signal "+channel+" → "+linked.join(", "):"Match the signal on the device")+" · Explore to test";
  },act(){}});
  control({id:"fg-sign-channel",label:()=>"Signal · "+sign().channel,hidden:()=>["level","benchmark"].includes(sign().action),act:()=>update({channel:sign().channel%16+1})});
  control({id:"fg-sign-next",kind:"field",holds:()=>sign().next??"",label:()=>"When on · "+(sign().next||"Same text"),act:v=>update({next:v?.trim()??""})});
  for(const [key,state] of [["idleLabel","off"],["activeLabel","on"]] as const)control({
    id:"fg-sign-"+key,kind:"field",holds:()=>sign()[key]??"",label:()=>"Status when "+state+" · "+(sign()[key]||state.toUpperCase()),
    hidden:()=>!activePanel(sign())||sign().switch==="Panel",
    act:v=>update({[key]:v?.trim()||undefined})
  });
  control({id:"fg-sign-font",label:()=>"Typeface · "+sign().font,act:()=>update({font:cycle(fonts,sign().font)})});
  control({id:"fg-sign-style",label:()=>"Surface · "+sign().style,act:()=>update({style:cycle(styles,sign().style)})});
  control({id:"fg-sign-custom",kind:"field",holds:()=>hex(sign().color),fits:"color",label:"Custom color · #RRGGBB",act:v=>{
    if(!v||!/^#?[0-9a-f]{6}$/i.test(v.trim()))return f.refuse("Use a color such as #ffedc0.");
    return update({color:parseInt(v.trim().replace("#",""),16)});
  }});
  control({id:"fg-sign-color",label:()=>"Color · "+hex(sign().color),act:()=>update({color:cycle(tones,sign().color)})});
  control({id:"fg-sign-width",kind:"field",holds:()=>String(sign().width/1000),fits:"number",label:()=>"Width 0.2–8 m · "+metres(sign().width),act:v=>update({width:Math.round(Number(v)*1000)})});
  // Tilt has no widget. It keeps the 15° steps its old button took.
  for(const [key,label,min,max] of [["tilt","Tilt",-6,6]] as const){
    sliderStep.set("fg-sign-"+key,1);
    environment.slider("fg-sign-"+key,label,()=>hiddenSign()||!panels.selected,()=>Math.round(sign()[key]/15),
      async n=>{await update({[key]:n*15});},max,min,n=>n*15+"°");
  }
  control({id:"fg-sign-delete",icon:"close",tone:"warn",hidden:()=>!panels.selected,label:"Delete selected sign",act:()=>change(s=>{s.signs=s.signs?.filter(p=>p.id!==panels.selected);})});

  const inactive=()=>b.tool!=="spawn";
  add({id:"fg-spawn", icon:"step", label:uxFixes.open?"Place start":"Player spawn", on:()=>!inactive(),
    act:()=>{f.panel="entities"; f.setMode("off",inactive()?"spawn":null);}});
  add({id:"fg-arrival-status",kind:"line",hidden:inactive,
    label:()=> "Main entrance · "+(f.arrival?.message??"Checking…"), act(){}});
  // Its ring is out of sight for whoever stands on the entrance, and the arrow keys walk there.
  add({id:"fg-spawn-yaw",kind:"field",fits:"number",hidden:inactive,holds:()=>String(entrance(b.state.entities).yaw),
    label:()=>"Visitors face · "+entrance(b.state.entities).yaw+"°",
    act:v=>change(s=>{
      if(!v?.trim()||!Number.isFinite(Number(v)))throw Error("Enter an angle in degrees.");
      s.entities=[{...entrance(s.entities),yaw:(Math.round(Number(v))%360+360)%360}];
    })});
  add({id:"fg-spawn-probe",icon:"look",hidden:inactive,label:"360° spawn preview & door…",
    act(){
      if(f.inXR)kit.editMenu?.("my-worlds");
      else f.openWorlds?.();
      c.run("fg-door");
    }});
  add({id:"fg-spawn-test",icon:"step",hidden:inactive,label:"Test arrival",act:()=>f.testEntrance()});
  add({id:"fg-spawn-reset",icon:"rewind",hidden:()=>inactive()||!b.state.entities,
    label:"Restore default entrance",act:()=>change(s=>{delete s.entities;})});
  if(typeof __forgePreview==="undefined"||!__forgePreview){
  section = "comments";
  f.pen.sends.ask = (then) => askWorldSigner(c, { presenting: () => f.inXR })("messages", "lay this ready for your agents", then);
  f.pen.straight.controls = c;
  f.guest = new AgentGuest({
    store: near, prefix: () => f.prefix, root: () => f.root ?? "", busy: () => f.workshopPage().busy(),
    world: () => ({ name: f.reviewAbout().name ?? "this world", id: f.reviewWorld() }),
    keepAside: (agent) => f.keepAside(agent),
    come(name, from) {
      const b = new Builder(f, kit, name, undefined, from);
      return { tag: b.tag, workshop: b.workshop, run: (command, input) => b.run(command, input), firmly: (work) => b.firmly(work), hold: (on) => b.hold(on), speak: (words, at) => b.figure.speak(words, at), gone: () => b.gone() };
    },
    goBack: () => f.goBack(), keepAfter: () => f.keepAfter(), headset: () => f.inXR,
    steps: () => f.steps, undo: () => f.undoBuilt(), forget: () => f.pen.straight.forget(), signIn: () => { c.run("fg-login"); },
    ask: () => {
      // The pen lies behind Stop, and isn't there on foot. They stay where they stand.
      f.wrist.tools();
      f.exploring = false;
      c.run("fg-tab-comments");
      f.pen.another(); if (f.inXR) c.say("Point, hold A or X, and say it.");
    },
    saves: () => f.saveState(), save: () => f.saveNow(), say: (words) => c.say(words), refresh: () => c.add(),
    heard: (comment, name) => f.pen.straight.arrived(comment, name),
  });
  connectPlans(f,c,()=>{
    if(!f.guest?.welcome)return;
    f.wrist.tools();
    c.run("fg-tab-comments");
    f.pen.another();
  });
  f.guest.rows((row) => actions.push(f.wrist.agent(row)));
  f.pen.actions(add, () => { if (!c.run("fg-login")) c.say("Use BitPortal to sign in."); }, () => c.run("messages-let"),
    () => c.view().sections.find(s => s.id === "messages")?.items.find(i => i.id === "messages-setup")?.label,
    () => c.run("messages-setup"));
  }
  section = "hud";
  hudTools(f, kit, add, change);
  section = "studio";
  add({ id: "fg-studio-loading", kind: "line", label: "Opening Studio…", hidden: () => !!f.bench, act() {} });
  // With a model of the world, that one is on the stand once the Studio is there.
  function intoStudio(asset?: Asset) {
    if (!f.ready) return f.refuse("Finish editing the ground first.");
    if (buildEnabled) buildMode(f).remember();
    const back = fromFoot(f);
    const enter = () => {
      if (back) f.afterStudio = back;
      f.setMode("off");
      f.panel = "studio";
      if (!f.bench) void openStudio(asset);
      else if (asset) f.bench.editCopy(asset);
      c.add();
    };
    // On foot the view fades first, so the map is there only some frames later.
    if (f.view.active) enter(); else f.toggleView(true, undefined, false, enter);
  }
  f.editModel = (asset) => {
    if (f.transitioning || f.busyDrawing) return;
    intoStudio(asset);
    if (f.inXR) f.wrist.open();
  };
  async function openStudio(asset?: Asset) {
    try {
      const Workbench = typeof __paintedModels !== "undefined" && __paintedModels
        ? (await import("./painted-model-bench.js")).PaintedBench
        : (await import("./studio-bench.js")).Workbench;
      if (f.bench) { if (asset) f.bench.editCopy(asset); return; }
      const bench = new Workbench(f, kit);
      const controls: UiAction[] = [];
      bench.actions(row => controls.push({
        ...row, section: "forge", hidden: () => f.panel !== "studio" || !!row.hidden?.(),
      }));
      f.bench = bench;
      if (asset) bench.editCopy(asset);
      // The Studio's own panels at a desk, before its first frame.
      // Without them the sheet still has every row.
      try {
        const shell = (await import("./studio-shell.js")).studioShell(kit, f, bench);
        bench.shell = () => shell.update(bench.active);
      } catch { f.studioShell = false; }
      c.add(...withTypedRows(f.wrist.rows(...controls), () => f.inXR));
    } catch {
      f.closeStudio();
      f.warning("Couldn’t open Studio. Try again.");
    }
  }
  section = "kits";
  library(f, c, add, change);
  const resetScroll = () => {
    if (kit.editingBlocked?.() && c.menuOf === "world") c.signal("show:forge");
  };
  if(plantMenu)for(const action of actions){
    if(libraryRows.has(action)||!/^fg-(plant-|size-terrain|range-plant)/.test(action.id))continue;
    const hidden=action.hidden;
    action.hidden=()=>!plantMenu.visible(action.id)||!!hidden?.();
  }
  if(libraryEnabled) actions.push({id:"fg-tab-library",section:"forge",label:"Library",icon:"bag",async act(){
    try {
      const {Library}=await import("./library-panel.js");
      if(!f.library){ f.library=new Library(f,kit,actions,hasSurface,plantMenu,f.visitLibraryExamples); c.add(...f.library.actions()); }
      f.library.open();
    } catch { f.warning("Couldn’t open the Library. Try again."); }
  }});
  const rows = [...actions, ...basics];
  rows.push(deleteRow(f, rows, change, (words) => f.editFeedback && !f.inXR ? f.editFeedback.display(words) : c.say(words)));
  if (libraryEnabled) rows.push(duplicateRow(f, (words) => c.say(words)));
  // Each slider's two step arrows: drawn by the desk sheet itself, and as companion rows on the wrist.
  // My Worlds adds its own rows after this one.
  c.add(...f.wrist.stops().filter((a) => a.section !== "forge"));
  c.add(...withTypedRows(f.wrist.arrange(f.wrist.navigation(resetScroll), rows, () => c.signal("hide:forge")), () => f.inXR),
    ...f.wrist.shortcuts(rows, () => c.theme.scale > 1));
}
