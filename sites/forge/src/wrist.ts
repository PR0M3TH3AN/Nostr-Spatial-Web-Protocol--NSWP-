import { maySeeLogic, showLogic } from "./logic-view.js";
import { precision } from "./ux-precision.js";
import {buildEnabled} from "./build-mode.js";
import {drawInBuild} from "./build-tools.js";
import {buildArmActions} from "./build-arm.js";
import { firstStroke, uxFixes } from "./ux-fixes.js";
import { armWorkspace, type ArmTool } from "./arm-workspace.js";
import { previewModes, lightViews, lightControls, lightKeys, lightLabel, type PreviewMode } from "./editor-preview.js";
import { railGroups, toolLabels, topGroups } from "./workspace.js";
import type { UiAction } from "nswp-sdk/ui";
import { onlyFace, chosen } from "./delete-chosen.js";
import { illustrated, priority } from "./wrist-art.js";
import { particlePages } from "./particle-tool.js";
import { MIXED } from "./studio-controls.js";
import type { Forge } from "./forge.js";
import { roundShapes } from "./new-kinds.js";

// The inspector and wrist run the same registered actions. Assign rows to pages
// once, when registered, so opening the console needs no catalog or scene scans.
type Page = {
  panel: Forge["panel"];
  key: string;
  label: string;
  /** What is chosen there now, for the row that opens the page. */
  now?: (f: Forge) => string | undefined;
  rows: RegExp;
};

declare const __paintedModels:boolean;
/** What is chosen, and for how many parts. */
const finishNow=(d?:{finish:string;members:{length:number}})=>d&&(d.finish||MIXED)+(d.members.length>1?" · "+d.members.length+" parts":"");
const pages: Page[] = [
  ...((typeof __paintedModels!=="undefined" && __paintedModels) ? [
    {panel:"studio",key:"import-shape",label:"Shape a piece",rows:/^fg-studio-import-(point|axis|step|move-|scale-|offset|stretch)/},
    {panel:"studio",key:"import-finish",label:"Paint & finish",rows:/^fg-studio-import-(paint|color-|size|iron|brass|porcelain)/},
    {panel:"studio",key:"import-save",label:"Save & share",rows:/^fg-studio-import-(name|private|publish|review|cancel|download)/},
  ] as Page[] : []),
  {panel:"terrain",key:"heightmap",label:"Heightmap",rows:/^fg-elevation-/},
  {panel:"studio",key:"shape",label:"Shape",now:f=>f.bench?.nextShape,rows:/^fg-studio-shape-\d+$/},
  {panel:"studio",key:"finish",label:"Finish",now:f=>finishNow(f.bench?.draft),rows:/^fg-studio-finish-\d+$/},
  {panel:"studio",key:"groups",label:"Groups",rows:/^fg-studio-group-/},
  {panel:"studio",key:"solid",label:"Solids",rows:/^fg-studio-solid-/},
  {panel:"studio",key:"studio-surface",label:"Materials & FX",rows:/^fg-studio-surface-/},
  {panel:"studio",key:"mesh",label:"Edit mesh",rows:/^fg-studio-mesh-/},
  {panel:"studio",key:"placements",label:"Place & reuse",rows:/^fg-studio-(physics|place|scale|turn|recall|version|remove-last)$/},
  {panel:"studio",key:"carry",label:"Hold & publish",rows:/^fg-studio-(name|held|handle|grip|try-left|try-right|public|public-name|review|cancel)$/},
  {panel:"studio",key:"drafts",label:"My account",rows:/^fg-studio-(private|sync|open)$/},
  {panel:"studio",key:"part",label:"Move & resize",rows:/^fg-studio-(adjust-|grid|yaw-snap)/},
  {panel:"terrain",key:"terrain-materials",label:"Terrain materials",rows:/^fg-ground-/},
  {panel:"terrain",key:"materials",label:"Materials",rows:/^fg-mat-/},
  {panel:"nature",key:"waves",label:"Waves & riverbeds",rows:/^fg-wave-/},
  { panel: "build", key: "guides", label: "Grid & alignment", rows: /^fg-(free|guides|align|snap)$/ },
  { panel: "build", key: "brush", label: "New brush settings", rows: /^fg-(preset|height|width|finish|surface)$/ },
  { panel: "build", key: "position", label: "Exact size", rows: /^fg-(angle|size-[wdh]$)/ },
  { panel: "build", key: "room", label: "Room details", rows: /^fg-(turn|join-|room-(?!wall-))/ },
  { panel: "build", key: "openings", label: "Walls & openings", rows: /^fg-room-wall-/ },
  { panel: "build", key:"pieces",label:"Pieces",rows:/^fg-fitting-/ },
  { panel: "build", key: "draw", label:"Draw & pull", rows:/^fg-skin-draw-/ },
  { panel: "build", key: "skins", label: "Room materials", rows: /^fg-skin-/ },
  { panel: "build", key: "surface", label: "Selected material", rows: /^fg-(coat-.+|cladding|repaint|pin-tint)$/ },
  { panel: "terrain", key: "sculpt", label: "Brush profile", rows: /^fg-sculpt-/ },
  { panel: "terrain", key: "plants", label: "Plants & forests", rows: /^fg-(plant-|size-terrain|range-plant)/ },
  { panel: "terrain", key: "ground", label: "Ground & rock", rows: /^(fg-(natural|slope-.+|cliff|bedding|rock-type|soil-type|cover-type|snow|damp)|forge-signs)$/ },
  { panel: "nature", key: "water", label: "Water & rivers", rows: /^fg-(water-|sea|land-(pond|river|drain))/ },
  {
    panel: "nature",
    key: "forest",
    label: "Forest & growth",
    rows: /^fg-(size-nature|land-(forest|grow|shrink|clear))/,
  },
  { panel: "nature", key: "paint", label: "Paint textures", rows: /^fg-(road-.+|outcrop-.+|land-(road|unroad|grass|soil|rock|outcrop|sand|mineral|restore)|softness|accent)$/ },
  { panel: "lighting", key: "sky", label: "Sky & lighting", rows: /^fg-(far-|day-|sky$)/ },
  { panel: "lighting", key: "skybox", label: "3D skybox", rows: /^fg-sky-/ },
  ...particlePages,
  { panel: "entities", key: "volume", label: "Move & resize volume", rows: /^fg-zone-([xzwhdy]|yaw|pad-.+)$/ },
  { panel: "entities", key: "type", label: "Sign appearance", rows: /^fg-sign-(font|style|custom|color|width)$/ },
  { panel: "entities", key: "pose", label: "Position sign", rows: /^fg-sign-(pad|yaw|tilt|y)-/ },
  { panel:"kits",key:"geology",label:"Mix terrain",rows:/^fg-geo-/ },
  { panel: "kits", key: "samples", label: "Choose a kit", rows: /^fg-kit-(\d+|custom)$/ },
  { panel: "hud", key: "inputs", label: "Use prompt", rows: /^fg-hud-input-/ },
  { panel: "hud", key: "preview", label: "Preview", rows: /^fg-hud-(preview|wet|wrist)$/ },
  { panel: "hud", key: "dive", label: "Diving rules", rows: /^fg-hud-(demo|dive|channel|missing)$/ },
  { panel: "hud", key: "layout", label: "Save & reuse", rows: /^fg-hud-(keep|copy|recall|import|off)$/ },
  {
    panel: "hud",
    key: "buttons",
    label: "Menu buttons",
    rows: /^fg-hud-(row|row-name|action|target|append|delete-row)$/,
  },
  { panel: "hud", key: "actor", label: "Ranger & station", rows: /^fg-hud-radio-(place|name|home|directions|trail)$/ },
  {
    panel: "hud",
    key: "voice",
    label: "Voice settings",
    rows: /^fg-hud-radio-(feminine|masculine|dial|up|down|lock|shuffle)$/,
  },
];

export class Wrist {
  groundUndo?: (press:boolean)=>boolean;
  private root = true;
  private previewOpen = false;
  private direct?: ArmTool;
  workspace() {
    const f = this.f;
    if (!f.inXR || f.playing || this.focused) return;
    if(f.library?.active && !f.guest?.building)return f.library.sheet();
    if(f.store?.active && !f.guest?.building)return f.store.sheet();
    return armWorkspace(f, this.root, this.page?.key, this.direct, this.previewOpen);
  }

  // Real XR actions so the same ray path, keyboard and state change notifications
  // serve both the desktop-style workspace and the accessible list fallback.
  shortcuts(rows: UiAction[], large: () => boolean): UiAction[] {
    const f = this.f, b = f.blockout;
    const byId = new Map(rows.map(a => [a.id, a]));
    const invoke = (id:string) => {
      const row = byId.get(id);
      if (row && !row.hidden?.()) return row.act();
    };
    const category = (panel:Forge["panel"], part?:string) => {
      f.setMode("off");
      f.panel = panel;
      this.open();
      if(part) this.chosen = pages.find(p => p.key === part);
    };
    const select = (name:ArmTool) => {
      if (this.focused || f.playing || f.transitioning) return;
      if (name === "Preview") {
        this.previewOpen = !this.previewOpen;
        return;
      }
      this.previewOpen = false;
      if (name === "Undo" || name === "Redo" || name === "Delete") return invoke("forge-" + name.toLowerCase());
      if (name === "Tilt") { f.view.tiltTable(); f.note(); return; }
      if (name === "XYZ") return invoke("forge-reference");
      if (name === "Fit" || name === "View" || name === "Walk") {
        return invoke("forge-" + name.toLowerCase());
      }
      this.resetScroll?.();
      if (name === "Explore") {
        this.home();
        const result = invoke("fg-explore");
        if (f.exploring) this.dismiss?.();
        return result;
      }
      if (name === "Clear") {
        f.setMode("off");
        this.home();
        return;
      }
      if(name==="Heightmap" && f.elevation?.open && this.page?.key==="heightmap")return;
      if (name === "Room" && drawInBuild(f, "room")) return;
      f.closeStudio();
      f.particles?.close();
      if (name === "World") return this.home();
      this.open();
      if (name === "Particles") {
        if (f.openParticles) return f.openParticles();
        f.panel = "entities";
        return invoke("fg-fx");
      }
      if (name === "Team" || name === "HUD" || name === "Comments" || name === "Studio" || name === "Library" || name === "Store" || name === "Kits")
        return invoke("fg-tab-" + name.toLowerCase());
      if (name === "Heightmap") {
        category("terrain","heightmap");
        return invoke("fg-elevation-open");
      }
      if (name === "Sky") return category("lighting","sky");
      if (name === "Water" || name === "Paint") return category("nature",name.toLowerCase());
      if (name === "Materials") return category("terrain","materials");
      if (name === "Surfaces") {
        if (b.tool !== "select") f.setMode("off","select");
        f.panel="build";
        this.open(b.selectedBlock?.type === "room" ? b.penFace?.selected?"draw":"skins" : "surface");
        return;
      }
      if (name === "Nature") {
        category("nature");
        this.direct = name;
        return;
      }
      if (name === "Plant") {
        f.panel = "terrain";
        this.chosen = pages.find(p=>p.key==="plants");
        if(byId.has("fg-plant-open"))return invoke("fg-plant-open");
        if (!b.plantBrush) return invoke("fg-plant-group-trees");
        return;
      }
      if (name === "Raise" || name === "Dig" || name === "Smooth" || name === "Erode") {
        f.panel = "terrain";
        return invoke(({Raise:"forge-add",Dig:"forge-dig",Smooth:"fg-smooth",Erode:"fg-erode"})[name]);
      }
      if (name === "Logic") return showLogic(f);
      if (name === "Characters") { f.panel = "entities"; return invoke("fg-cast-open"); }
      if (name === "Light") { f.panel = "lighting"; return invoke("fg-lighting-light"); }
      if (uxFixes.open && name === "Entities") { category("entities"); f.previewEntrance(true); return; }
      if (name === "Entities" || name === "Signs" || name === "Volumes") {
        f.panel = "entities";
        return invoke(({Entities:"fg-spawn",Signs:"fg-sign",Volumes:"fg-zones"})[name]);
      }
      f.panel = "build";
      return invoke("fg-build-" + name.toLowerCase());
    };
    const keys:ArmTool[] = [...topGroups,...railGroups].flatMap(([,keys]) => [...keys]);
    const actions: UiAction[] = keys.filter(k => !["Worlds","Settings","Jump","Bag"].includes(k)).map(name=>({
      id:"arm-"+name.toLowerCase(), section:"forge",
      label: uxFixes.open && (name==="Undo" || name==="Redo") ? ()=>f.historyHint(name==="Redo") : toolLabels[name]??name,
      // Delete takes only a press on the button itself, every other tool one just beside it too.
      careful: name==="Delete",
      hidden:()=>!f.inXR || f.playing || this.focused || large() ||
        (name==="Logic"&&!maySeeLogic(f)) ||
        (["Fit","XYZ","Walk","Tilt"].includes(name) && !f.view.active) ||
        (name==="Delete" && !chosen(f) && !onlyFace(f)) || (name==="Undo" && !f.canUndo && !this.groundUndo?.(false)) || (name==="Redo" && !f.canRedo),
      act:()=>select(name),
    }));
    const unavailable = () => !f.inXR || f.playing || this.focused || large();
    if(buildEnabled)actions.push(...buildArmActions(f,select,invoke,unavailable));
    for (const mode of Object.keys(previewModes) as PreviewMode[]) actions.push({
      id:"arm-preview-"+mode, section:"forge", label:previewModes[mode],
      hidden:()=>!this.previewOpen || unavailable(),
      act:()=>{
        if (unavailable() || f.transitioning) return;
        this.previewOpen = false;
        f.previewMode.choose(mode);
        f.refreshActions();
      },
    });
    for(const key of lightKeys)actions.push({
      id:"arm-indirect-"+key, section:"forge", label:lightViews[key],
      hidden:()=>!this.previewOpen || unavailable(),
      act:()=>{
        if(unavailable()||f.transitioning)return;
        this.previewOpen=false;
        f.previewMode.choose("game",key);
        f.refreshActions();
      },
    });
    for(const key of lightControls)actions.push({
      id:"arm-probe-"+key,section:"forge",label:lightLabel(f.previewMode,key),
      hidden:()=>!this.previewOpen || unavailable() || f.previewMode.lighting==="off",
      act:()=>{
        if(unavailable()||f.transitioning||f.previewMode.lighting==="off")return;
        f.previewMode.adjust(key);
        f.refreshActions();
      }
    });
    // Whoever builds here, in a line of its own under the title, on every page: what it does, and Stop.
    actions.push({
      id:"arm-guest", section:"forge", label:() => f.guest?.atWork ?? "", careful:false, hidden:() => unavailable() || !f.guest?.atWork,
      act:() => { this.asked = true; f.guest?.look(); this.resetScroll?.(); },
    }, {
      id:"arm-stop", section:"forge", label:"Stop", careful:false, hidden:() => unavailable() || !f.guest?.building, act:() => f.guest?.pause(),
    });
    actions.push({
      id:"arm-properties", section:"forge", label:"Properties", hidden:unavailable,
      act:()=>{
        if (unavailable() || f.transitioning) return;
        this.resetScroll?.();
        if (this.root && f.editing) this.open();
        else this.home();
      },
    });
    return actions;
  }
  private chosen?: Page;
  private members = new Map<Page, UiAction[]>();
  private recording?: UiAction;
  constructor(private f: Forge) {}

  home() {
    this.f.library?.close();
    if (uxFixes.open) this.f.previewEntrance(false);
    if(this.f.store?.active)this.f.store.close();
    this.asked = false;
    if(this.f.elevation?.open)this.f.elevation.close();
    this.previewOpen = false;
    this.direct = undefined;
    if(this.f.panel==="studio") this.f.closeStudio();
    this.root = true;
    this.chosen = undefined;
  }

  /** Opens the panel's first page, or one of its others by its name. */
  open(page?: string) {
    this.asked = false;
    if(this.f.elevation?.open)this.f.elevation.close();
    this.previewOpen = false;
    this.direct = undefined;
    this.root = false;
    this.chosen = page ? pages.find(p => p.panel === this.f.panel && p.key === page) : undefined;
  }
  /** The name of the page that is open, to come back to. */
  get at() { return this.page?.key; }

  private get page() {
    return this.chosen?.panel === this.f.panel ? this.chosen : undefined;
  }

  get hint() {
    if (!this.f.inXR) return;
    if(this.page?.key==="draw")return this.f.blockout.penFace.hint?.replace("Esc cancels","Back cancels").replace("Hold Shift","Hold the grip") ?? "Choose a shape, then drag with the trigger on an inside face.";
    if(this.f.blockout.floorName)return this.f.blockout.floorName+" · Room details to show all floors";
    if (this.f.blockout.fitOpening)return this.f.blockout.fitOpening.hint??"Point at a wall to fit the opening";
    const shapeHint = this.f.blockout.shapeHint;
    if (shapeHint) return this.f.handles?.byHand && !this.f.blockout.shapeAct
      ? "Hold the trigger on the shape and turn your wrist" : shapeHint;
    if (this.root) return this.f.exploring ? "Exploring on foot" : "";
    if (this.f.panel === "build" && !this.page && !this.f.blockout.selectedBlock) return "Choose a tool, adjust it here, then drag to build.";
    if (this.f.panel === "terrain" && !this.page)
      return this.f.landforms?.hint ?? (this.f.mode==="erode"&&this.f.transport ? "Sweep a slope. Release to move sediment." : "Trigger to sculpt · Radius on wrist · B or Y undo");
    if(precision.enabled && this.f.panel==="studio" && ["import-shape","part","mesh"].includes(this.page?.key??""))
      return "Drag a number · Hold grip for fine steps · Tap to type";
    if(this.f.panel==="studio" && this.f.bench?.importedHistory)return this.f.bench.importedHistory.editHint;
    if(this.f.panel==="studio" && (!this.page || this.page.key==="mesh" || this.page.key==="part"))return this.f.bench?.edit.editing ? "Trigger to drag · A/X adds · Grip for precision" : "Grip to move · Two grips to scale and turn";
    if (this.page) return this.page.label;
    if (this.f.panel === "comments" && !this.f.pen.reviews.open)
      return this.f.pen.finishing
        ? "Nothing is sent until you press Send."
        : this.f.pen.selected ? "Point and hold A or X to say a new one." : "Point and hold A or X to say it · Trigger draws · B when done.";
    if (this.f.panel === "nature") return "Choose water, vegetation, textures or wind.";
  }

  /** Somebody builds here, or waits for a word from them: the wrist has opened on that, with Stop, and on nothing else until they ask for their tools. */
  private asked = false;
  private get stopFirst() { return this.asked && this.f.inXR && !!this.f.guest?.standing; }
  /** How it stood when they went on to their tools. While it builds, the wrist opens on Stop all the same. */
  private passed = "";
  /**
   * A row of whoever builds here. It belongs to no panel: in a headset `show` says where it stands, on the first page, beside the
   * comments and, while somebody builds, before everything else. At a desk it is the comments' own.
   */
  agent(row: UiAction): UiAction { return { ...row, section: "forge", hidden: () => (!this.f.inXR && this.f.panel !== "comments") || !!row.hidden?.() }; }
  /** Stop, first on every page that hasn't the rest of it: behind any tool, and in the Forge's other tabs. */
  stops(): UiAction[] {
    const { f } = this, elsewhere = () => !!f.guest?.building && f.inXR;
    const row = (id: string, section: string, hidden: () => boolean): UiAction => ({ id: "fg-stop-" + id, section, label: "Stop", detail: () => f.guest?.atWork ?? "", tone: "primary", careful: false, hidden, act: () => f.guest?.pause() });
    return [row("here", "forge", () => !elsewhere() || this.stopFirst || this.root || f.exploring || f.panel === "comments"),
      ...["my-worlds", "world-settings"].map((s) => row(s, s, () => !elsewhere()))];
  }
  /** Everything else again, though somebody builds. */
  tools() { this.passed = this.f.guest?.standing ?? ""; this.asked = false; this.home(); }
  /** The wrist is being opened. */
  opens() {
    if(uxFixes.open && !this.f.worked && !this.f.exploring && !this.f.playing && !this.f.hasWorlds?.())firstStroke.start();
    const { guest, pen } = this.f;
    // A comment they are at stays: there Stop stands above it.
    this.asked = !!guest?.standing && (guest.building || guest.standing !== this.passed) && !pen.finishing && !pen.choosing && !(this.f.panel === "comments" && pen.sendable);
  }

  // Private reviews, dictation and finishing a drawing have their own back
  // controls. Don't navigate away mid-recording or cover up a confirmation.
  get focused() {
    const f = this.f;
    if (this.stopFirst) return true;
    if (f.panel === "comments") return f.pen.finishing || f.pen.reviews.open;
    return f.panel === "hud" && !!this.recording && !this.recording.hidden?.();
  }

  // Entering another list should show its first row, even after scrolling
  // to the end of the previous list on the same kit tab.
  private resetScroll?: () => void;
  navigation(resetScroll?: () => void): UiAction[] {
    this.resetScroll = resetScroll;
    const f = this.f;
    return [
      ...pages.filter(p => ["water","paint","materials","surface","sky"].includes(p.key)).map((p): UiAction => ({
        id: "fg-quick-" + p.key, section: "forge",
        label: p.key === "surface" ? "Surfaces" : p.key === "sky" ? "Sky" : p.key === "paint" ? "Paint" : p.key === "water" ? "Water" : "Materials",
        hidden: () => !f.inXR || !this.root || f.exploring || this.stopFirst || !this.members.has(p),
        act: () => {
          f.setMode("off", p.key==="surface" ? "select" : null);
          f.panel=p.panel;
          this.open();
          this.chosen=p;
          this.resetScroll?.();
        }
      })),
      {
        id: "fg-wrist-back",
        section: "forge",
        icon: "rewind",
        label: () =>
          this.page ? "‹ " + (f.panel === "hud" ? "Game HUD" : f.panel[0].toUpperCase() + f.panel.slice(1)) : "‹ Tools",
        hidden: () => !f.inXR || f.exploring || this.root || this.focused,
        act: () => {
          this.resetScroll?.();
          if(this.page?.key==="draw")f.blockout.penFace.cancel();
          if (this.page) return this.open();
          this.home();
          if (f.panel === "comments") f.setMode("off");
        },
      },
      {
        id: "fg-wrist-tools", section: "forge", label: "All tools", careful: true,
        hidden: () => !this.stopFirst,
        act: () => { this.tools(); this.resetScroll?.(); },
      },
      {
        id: "fg-wrist-home",
        section: "forge",
        icon: "raise",
        label: "All tools",
        hidden: () => !f.inXR || f.exploring || this.root || this.focused || !this.page,
        act: () => {
          this.home();
          this.resetScroll?.();
        },
      },
      ...pages.map((p): UiAction => ({
        id: "fg-wrist-" + p.key,
        section: "forge",
        label: () => { const now = p.now?.(f); return p.label + (now ? " · " + now : "") + " ›"; },
        hidden: () =>
          !f.inXR ||
          f.exploring ||
          this.root ||
          this.stopFirst ||
          f.panel !== p.panel ||
          (!!this.page && !(this.page.key==="skins" && (p.key==="draw"||p.key==="pieces"||p.key==="room"))) ||
          !this.members.get(p)?.some((a) => !a.hidden?.()),
        act: () => {
          f.blockout.fitOpening=undefined;
          if(p.key==="pieces")f.blockout.clearRoomFocus();
          this.chosen = p;
          this.resetScroll?.();
          if(p.key==="plants")return this.members.get(p)?.find(a=>a.id==="fg-plant-open")?.act();
          if(p.key==="heightmap") {
            const open=this.members.get(p)?.find(a=>a.id==="fg-elevation-open");
            if(open && !open.hidden?.())return open.act();
          }
        },
      })),
    ];
  }

  private show(id: string, page?: Page) {
    if(id==="fg-plant-open")return false;
    const f = this.f;
    if (id==="fg-agent-plan-stop")return true;
    if (this.stopFirst) return id.startsWith("fg-agent-");
    if (f.exploring) return id === "fg-explore" || id.startsWith("fg-agent-");
    if (id === "fg-explore")
      return this.root || (f.panel === "comments" && !f.pen.finishing && !f.pen.choosing && f.pen.reviews.page !== "send");
    if (id === "forge-undo" || id === "forge-redo")
      return !f.pen.enabled && !this.focused && (id === "forge-undo" ? f.canUndo || !!this.groundUndo?.(false) : f.canRedo);
    if (["forge-delete", "forge-duplicate", "fg-model-edit"].includes(id) || id.startsWith("fg-grip-")) return !this.focused;
    // Where this world is kept: on the first page, and wherever they are once something has to be done.
    if (id.startsWith("fg-first-")) return this.root && !this.stopFirst;
    if (id.startsWith("fg-kept")) return this.root || (!this.focused && !!f.keeping?.said()?.warn);
    if (id === "fg-release") return !this.focused && (this.root || (!this.page && !f.pen.enabled));
    if (
      id.startsWith("fg-tab-") ||
      id === "fg-newer" ||
      id.startsWith("fg-continue") ||
      id === "fg-blank" ||
      id === "forge-view" ||
      id === "forge-walk" ||
      id === "forge-reference" ||
      id === "forge-fit"
    )
      return this.root;
    // Whoever builds here stands on the first page and with the comments, not behind another tool.
    if (id.startsWith("fg-agent-")) return this.root || f.panel === "comments";
    if (this.root) return false;
    if(id==="fg-hud-radio-keep"||id==="fg-hud-radio-drop")return true;
    if(f.panel==="entities"&&f.cast?.active)return id.startsWith("fg-cast-");
    if(f.panel==="entities"&&f.blockout.tool==="logic")return id.startsWith("fg-logic-");
    if(f.panel==="entities"&&f.blockout.tool==="effect")return id.startsWith("fg-fx");
    // Match the basic property panels without a trip through the advanced pages.
    if (!this.page && f.panel==="build" && f.blockout.tool && /^(fg-(guides|free|align|preset|finish|snap))$/.test(id)) return true;
    if (!this.page && f.panel==="terrain" && id==="fg-sculpt-curve") return true;
    if (!this.page && this.direct==="Nature" && page?.key==="forest") return true;
    if (this.page?.key==="surface" && /^(fg-finish|fg-surface|fg-size)$/.test(id)) return true;
    if (this.page?.key==="materials" && page?.key==="ground") return true;
    if (id==="fg-size-nature") return this.page?.key==="forest" || this.direct==="Nature";
    if (id.startsWith("fg-tune-")) return f.panel==="lighting" ? this.page?.key==="sky" : !this.page || this.page.key==="brush" || this.page.key==="sculpt";
    // One water's own page has its settings and nothing else.
    if (this.page?.key==="water" && f.blockout.ownWater && !id.startsWith("fg-wave-")) return false;
    if (this.page?.key==="water" && id.startsWith("fg-wave-")) return true;
    if (this.page?.key==="surface" && id==="fg-build-select") return true;
    if (/^fg-(sculpt-(core|height|noise|scale)|height|width)$/.test(id)) return false;
    if (id === "forge-smaller" || id === "forge-bigger") return !this.page && f.mode !== "off";
    if (id === "fg-range-land")
      return this.direct==="Nature" || (!!this.page && this.page.rows.test("fg-land-" + f.blockout.layer));
    if (id.startsWith("fg-light-") && !f.blockout.selectedLight && f.blockout.tool !== "light") return false;
    // A chosen shape takes its material on its own page.
    if (roundShapes.open && this.page?.key==="draw" && f.blockout.penFace.selected && /^fg-skin-(look|color|scale$|reset$)/.test(id)) return true;
    // The model's name and its place on the account stand with the rest that says what is kept, not only on their own pages.
    if (!this.page && f.panel==="studio" && /^fg-studio-(name|sync)$/.test(id)) return true;
    return page === this.page;
  }

  // The kit packs consecutive picture tiles into a common grid. Sort once
  // before registration so a newly visible field never splits the tool row.
  // The desktop inspector keeps its existing controls and labels.
  arrange(nav: UiAction[], actions: UiAction[], dismiss: () => void) {
    this.dismiss = dismiss;
    return [...this.stops().filter((a) => a.section === "forge"), ...nav, ...this.rows(...actions)]
      .sort((a, b) => priority(a.id) - priority(b.id))
      .map(a => illustrated(a, () => this.f.inXR));
  }

  private dismiss?: () => void;

  rows(...actions: UiAction[]): UiAction[] {
    return actions.map((a) => {
      const page = pages.find((p) => p.rows.test(a.id));
      if (page) {
        const members = this.members.get(page) ?? [];
        members.push(a);
        this.members.set(page, members);
      }
      if (a.id === "fg-hud-radio-discard") this.recording = a;
      return {
        ...a,
        hidden: () => (this.f.inXR && !this.show(a.id, page)) || !!a.hidden?.(),
        act: (value, file) => {
          if (this.f.inXR) {
            if (/^fg-(hud-radio-messages|hud-message-|hud-talk-(back|open|node-|jump-|target|link-|edit-|new|try|play|answer-|finish|more|remove|prune|restart)|ground-(back|change|add|pick-)|hud-rules$|hud-rule-(open-|new|event-|when|remove|back)|fx-tab-|fx-new-|plant-(nav-|back|custom|change|family-|shape-|mix-|section-|result-|wood-|group-|library-|page-|filter-|catalog|result-|groves)|water-mode-|land-(river|pond)$|mat-(channel-|layers|library|slot|pick-|starter-|l-channel-))/.test(a.id)) this.resetScroll?.();
            if (a.id.startsWith("fg-tab-") || a.id === "fg-hud-recall" || (a.kind === "tile"&&!a.id.startsWith("fg-far-")&&a.id!=="fg-day-cloud-shadows"&&!a.id.startsWith("fg-day-air-")&&!a.id.startsWith("fg-plant-")&&!a.id.startsWith("fg-fitting-")&&!a.id.startsWith("fg-decal-card-")&&!a.id.startsWith("fg-room-card-")&&!a.id.startsWith("fg-room-wall-")&&!a.id.startsWith("fg-skin-")&&!a.id.startsWith("fg-elevation-")&&!a.id.startsWith("fg-mat-")&&!a.id.startsWith("fg-ground-")&&!a.id.startsWith("fg-studio-surface-"))) {
              this.open();
              this.resetScroll?.();
            }
            if (a.id === "fg-explore") this.home();
            if (a.id.startsWith("fg-studio-shape-")) { this.open(); this.resetScroll?.(); }
          }
          const result = a.act(value, file);
          if (this.f.inXR && a.id === "fg-explore" && this.f.exploring) this.dismiss?.();
          return result;
        },
      };
    });
  }
}
