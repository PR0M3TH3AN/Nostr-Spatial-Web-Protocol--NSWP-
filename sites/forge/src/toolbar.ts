import { maySeeLogic, showLogic } from "./logic-view.js";
import { buildEnabled } from "./build-mode.js";
import { drawInBuild, gridName } from "./build-tools.js";
import { buildDesk } from "./build-desk.js";
import { editFeedback } from "./edit-feedback.js";
import { uxFixes } from "./ux-fixes.js";
import { planStrip } from "./agent-plan-controls.js";
import { desktop, frame } from "./panel-layout.js";
import { libraryEnabled } from "./library-switch.js";
import { storeEnabled } from "./store-switch.js";
import { isSlot,title as treeName } from "./tree-design.js";
import { named } from "./plant-shelf.js";
import type { forgeWelcome } from "./welcome.js";
import { currentForm, fullscreenState } from "nswp-sdk/three";
import { walkWords, WALK_WORDS_MS } from "./arriving.js";
import { bands, previewModes, lightViews, lightControls, lightKeys, lightLabel, type PreviewMode } from "./editor-preview.js";
import { releaseWord, toolLabels, topGroups } from "./workspace.js";
import { railStyle, toolRail } from "./tool-rail.js";
import { foldStyle, keepFolded } from "./top-fold.js";
import { onlyFace, chosen } from "./delete-chosen.js";
import { copyScope, chosenModel, editAtDesk } from "./model-choice.js";
import { forField } from "./list-keys.js";
import { belowTools } from "./below-tools.js";
import { fingerWords } from "./finger-words.js";
import { compass } from "./compass.js";
import type { Steer } from "./view-steer.js";
import { steerWords, viewButtons, viewButtonStyle } from "./view-buttons.js";
import { canDuplicate, duplicateAction } from "./duplicate-chosen.js";
import { duplicateKey, gripsNow, keyStep, toolKeys, transformStyle, transformToolbar } from "./transform-toolbar.js";
import { screenRight } from "./overview.js";
import { toolPaths, toolStroke, toolbarInk } from "./tool-icons.js";
import {inspector as makeInspector} from "./inspector.js";
import { terrainPanel } from "./terrain-panel.js";
import { buildingBar } from "./building-bar.js";
import { particlePanel } from "./particle-panel.js";
import { worldPanel } from "./world-panel.js";
import { whole } from "./day-names.js";
import { keptBar, keptStyle } from "./kept-bar.js";
import { connection } from "./voxel/architecture.js";
import { faces } from "./voxel/studio.js";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Tool } from "./blockout.js";
import { bedWords } from "./swimming.js";

// Shortcuts to the same tools as the wrist menu. Keep the arch and the visitor's shortcuts available.
export function toolbar(kit: WorldKit, f: Forge, welcome?: ReturnType<typeof forgeWelcome>) {
  const c = kit.controls;
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Forge workspace");
  host.hidden = true;

  const wide = matchMedia(desktop);
  const sheet=makeInspector(kit,f,host,wide);
  const axes = compass(), grips = transformToolbar(f, { hidden: () => !canDuplicate(f), act: () => { const action=duplicateAction(f); if(action)c.run(action); } }), steer = viewButtons(f);
  // On a phone the panel lies over the map.
  f.clearMap=()=>{if(!wide.matches)sheet.dismiss();};
  f.openInspector=(palette,forTool=false)=>{
    if (kit.editorCovered?.()||document.pointerLockElement) kit.editMenu?.("forge");
    else sheet.open(forTool,palette);
  };
  const worlds = worldPanel(kit, host, wide, () => f.keeping?.part(), () => f.worldsOpened?.());
  const terrain = f.terrain && terrainPanel(f.terrain, wide);
  if (f.terrain) f.openTerrain = (area) => {
    // In a headset the menu it stands in counts as covering the editor, so that comes after.
    if (!f.inXR && (kit.editorCovered?.() || document.pointerLockElement)) return kit.editMenu?.("forge");
    f.materialsOpen = false;
    if (f.inXR) {
      f.terrain?.open(area);
      f.panel = "terrain";
      f.wrist.open("terrain-materials");
      c.add();
      return;
    }
    sheet.dismiss();
    terrain?.show(area);
  };
  f.openWorlds=()=>{sheet.dismiss();terrain?.dismiss();worlds.open();};
  f.closeWorlds = worlds.dismiss;
  f.worldsShown = () => worlds.shown;
  const particles = f.particles && particlePanel(f.particles,f);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host { --ink:#eeeeee; --muted:#cccccc; --panel:#202020; --line:#424242; --active:#eeeeee;
      position:fixed;right:14px;top:76px;z-index:9;color:var(--ink);scrollbar-color:#555 transparent;font:500 13px/1.35 system-ui,sans-serif;
      width:196px;max-height:calc(100dvh - 94px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;
      border:1px solid var(--line);background:var(--panel);box-shadow:0 5px 16px #0003;border-radius:12px;
      user-select:none;pointer-events:auto;box-sizing:border-box }
    :host([hidden]),[hidden]{display:none!important}
    .resume{display:flex;justify-content:center;gap:4px;margin:4px auto;width:fit-content;max-width:100%;
      padding:3px;background:var(--panel);border-radius:24px;flex-wrap:wrap}
    .resume button{min-height:44px;padding:0 9px;justify-content:center;border-radius:22px}
    .resume [hidden]{display:none}
    .resume p{margin:0;padding:4px 10px;align-self:center;max-width:250px;font-size:13px;line-height:1.35;text-wrap:balance}
    .resume button:first-of-type{background:var(--active);color:#141414;font-weight:500;padding:4px 14px 4px 4px;gap:10px;white-space:normal;text-align:left;flex-direction:row;font-size:13px}
    .resume button.plain{padding:0 16px}
    .resume button[aria-disabled=true]{cursor:progress}
    .resume small{display:block;font-size:12px;line-height:1.25;opacity:.75;text-wrap:balance}
    @media(max-width:940px){.resume small{max-width:112px}}
    .resume.telling{border-radius:14px;max-width:min(100%,340px);justify-content:flex-start}
    .resume.telling p{flex:1 0 100%;box-sizing:border-box;max-width:none;padding:8px 10px 4px}
    .resume canvas{width:52px;height:52px;border-radius:18px;flex:none}
    .resume b{display:block;font-size:15px;font-weight:650;text-wrap:balance}
    nav[aria-busy=true]{opacity:.6;cursor:progress}
    nav[aria-busy=true] button{cursor:progress}
    nav{display:grid;grid-template-columns:1fr 1fr;gap:3px;padding:6px}
    button{font:inherit;border:1px solid transparent;display:flex;align-items:center;gap:6px;white-space:nowrap;
      padding:0 6px;color:inherit;background:transparent;cursor:pointer;min-height:36px;touch-action:manipulation;border-radius:6px}
    button:hover,button:focus-visible{background:#414141;border-color:var(--muted)}
    button:focus-visible{outline:2px solid var(--active);outline-offset:-2px}
    button:disabled{opacity:.44;cursor:default}
    .delete:not(:disabled){color:#ff9d8f}
    button[aria-pressed=true]{background:var(--active);color:#141414;font-weight:650}
    button svg{height:17px;width:17px;flex-shrink:0;pointer-events:none}
    nav button{flex-shrink:0}
    @media not all and ${wide.media}{:host([data-entity]) nav .other-tool,:host([data-entity]) nav hr:nth-of-type(2),:host([data-entity]) nav hr:nth-of-type(3){display:none}}
    :host([data-views]){z-index:12}
    .views{position:fixed;pointer-events:auto;z-index:3;display:grid;gap:3px;box-sizing:border-box;
      min-width:180px;padding:6px;max-height:calc(100dvh - 96px);overflow:auto;border-radius:10px;
      border:1px solid var(--line);background:var(--panel);box-shadow:0 5px 20px #0005}
    .views button{flex-direction:row;text-align:left;justify-content:start}
    .lod-key{position:fixed;bottom:120px;left:50%;transform:translateX(-50%);white-space:nowrap;
      display:flex;gap:12px;flex-wrap:wrap;justify-content:center;padding:6px 10px;font-size:12px;
      max-width:calc(100vw - 320px);border-radius:7px;background:#17191def;pointer-events:none}
    @media(max-width:940px){.lod-key{max-width:calc(100vw - 36px);width:max-content;bottom:12px}}
    :host([data-explore]) .lod-key{display:none}
    .inspector{display:flex;flex-direction:column;position:fixed;z-index:1;background:#202020fa;
      width:212px;max-width:calc(100vw - 24px);padding:9px 10px;color:#f4f4f4;border:1px solid #555555;
      box-shadow:0 5px 20px #0003;border-radius:18px;box-sizing:border-box}
    .inspector header,.actions{display:flex;align-items:center;justify-content:space-between;gap:4px}
    .inspector header{font-weight:630;padding-left:5px}
    .inspector small{color:#cccccc;margin:0 5px 8px;font-size:12px}
    .inspector small[data-invalid]{color:#ffb699}
    .inspector button{border-radius:12px;min-width:36px;justify-content:center;flex-direction:row;font-size:12px}
    .actions button{background:#333333;min-height:36px;flex:1}
    .actions button.primary{flex:0 0 auto;min-width:104px;background:#eeeeee;color:#181818;font-weight:650}
    .actions svg{width:15px}
    .actions .primary svg{display:none}
    .actions button:hover{box-shadow:inset 0 0 0 2px #eeeeee}
    .inspector button[disabled]{cursor:default}
    hr{grid-column:1/-1;width:100%;border:0;border-top:1px solid var(--line);margin:3px 0}
    output{display:block;background:#191919;padding:10px 12px;min-height:51px;font-size:12px;color:var(--muted)}
    strong{display:block;font:600 12px/1.5 ui-monospace,monospace;color:var(--active);margin-bottom:3px}
    :host(:not([data-explore])) .play-only{display:none}
    :host([data-explore]) nav{display:flex;justify-content:space-between}
    :host([data-explore]) .editing,:host([data-explore]) hr{display:none}
    .compass {position:fixed;right:18px;bottom:18px;width:90px;height:90px;pointer-events:none}
    @media not all and ${wide.media}{.compass{height:64px;width:64px;bottom:14px;right:14px}}
    @media ${wide.media}{
      :host{inset:0;width:auto;max-height:none;overflow:visible;background:transparent;pointer-events:none;
        box-shadow:none;border:none;border-radius:0;--panel:#202020;--muted:#cacaca;--line:#484848;--active:#f4f4f4;--ink:#f4f4f4}
      ${frame}
      :host([data-expanded]) :is(.said,.told,.resume,.options,.inspector,.lod-key,.compass,output){display:none}
      nav{display:contents}
      nav hr{display:none}
      .top,.rail,.options,.inspector,.resume{position:fixed;pointer-events:auto;
        border:1px solid var(--line);background:var(--panel);border-radius:10px;box-shadow:0 3px 10px #0002;box-sizing:border-box}
      .top{top:var(--edge);left:var(--edge);right:74px;min-height:46px;padding:5px 8px;display:flex;align-items:center;gap:4px;overflow:auto hidden;scrollbar-width:thin}
      .brand{display:flex;align-items:center;gap:8px;margin:0 12px 0 5px;letter-spacing:.16em;font-size:13px;font-weight:740}
      .brand svg{width:22px;height:22px}
      .top section{display:flex;align-items:center;gap:2px}
      .top section+section{border-left:1px solid #474747;padding-left:6px}
      .top section:last-child{margin-left:auto}
      :host([data-explore]) .top{right:auto}
      :host([data-explore]) .top section:last-child{margin-left:4px}
      button{min-height:34px;padding:0 8px;font-size:12px;gap:6px;font-weight:520}
      button:hover,button:focus-visible{background:#3e3e3e;border-color:#666}
      button:focus-visible{outline-color:white}
      button[aria-pressed=true],.top button[data-tool=Explore]{background:#eee;color:#181818}
      .top button[data-tool=Explore]{padding:0 13px;font-weight:650;margin-left:5px}
      .top :is([data-tool=Worlds],[data-tool=Undo],[data-tool=Redo],[data-tool=Delete]){width:34px;flex:none;justify-content:center;font-size:0;gap:0}
      /* Of all in the bar only the name gives way, down to its least width. */
      .top section:first-of-type{display:contents}
      .top section:not(:first-of-type),.brand{flex:none}
      .mode{display:flex;flex:none;gap:2px;padding:2px;margin-right:6px;border-radius:8px;background:#121212}
      .mode button{min-height:30px;padding:0 11px;border-radius:6px;font-size:12.5px;color:#cfcfcf}
      .mode button[aria-pressed=true]{color:#181818}
      :host([data-studio]) :is(.rail,.options,.inspector){display:none}
      :host([data-explore]) :is(.mode,[data-tool=Worlds]){display:none}
      ${railStyle}
      .options{display:flex;gap:2px;max-width:calc(100vw - var(--side) - 196px);overflow-x:auto;
        padding:4px;top:var(--below);left:var(--beside);scrollbar-width:thin}
      .options:not(:has(button:not([hidden]))){display:none}
      .inspector{right:var(--edge);top:var(--below);width:var(--side)}
      .actions button,.inspector button{background:#343434;color:#eee}
      .actions .primary{background:#eee;color:#202020}
      .inspector small{color:#ccc}
      /* As wide as its words. Where they don't fit side by side, what to do gets a line of its own, never a narrow column. */
      output{position:fixed;bottom:13px;left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:2px 12px;align-items:center;box-sizing:border-box;width:max-content;
        color:#ddd;padding:8px 13px;min-height:0;max-width:calc(100vw - 330px);border-radius:7px;background:#202020f7;line-height:1.4}
      output span{text-wrap:balance}
      strong{margin:0;color:white;white-space:nowrap;font-size:12px;padding-right:12px;border-right:1px solid #555}
      .resume{left:50%;transform:translateX(-50%);top:69px;margin:0;z-index:2;padding:5px}
      .resume:not([hidden])~nav .options{top:146px}
      .resume button:first-of-type,.resume canvas{border-radius:6px}
      :host([data-explore]) nav{display:contents}
      :host([data-explore]) .rail,:host([data-explore]) .options,:host([data-explore]) .top section:nth-of-type(2){display:none}
      :host([data-drawing]) .top,:host([data-drawing]) .rail,:host([data-drawing]) .options{pointer-events:none;opacity:.6}
      /* The world's name and where it is kept need this room more than a few words that a picture says too. */
      @media(max-width:1620px){
        .brand{font-size:0;margin-right:2px;gap:0}
        .top :is([data-tool=Fullscreen],[data-tool=Tilt],[data-tool=XYZ]){font-size:0;gap:0;width:34px;justify-content:center}
      }
      @media(max-width:1380px){
        .top :is([data-tool=Walk],[data-tool=Fit]){font-size:0;gap:0;width:34px;justify-content:center}
      }
      /* Something is wrong with the save: its words and its button come before the names of the panels. */
      @media(max-width:1620px){
        .top:has(.now:not([hidden])) :is([data-tool=Walk],[data-tool=Fit],[data-tool=Comments],[data-tool=Team],[data-tool=HUD]){font-size:0;gap:0;width:34px;justify-content:center}
      }
      @media(max-width:1280px){
        .top button{padding:0 6px;gap:4px}
        .top,.top section{gap:0}
        .top section+section{padding-left:3px}
        .top button[data-tool=Explore]{padding:0 7px}
        .top :is([data-tool=Team],[data-tool=HUD]),.top:has(.now:not([hidden])) [data-tool=Preview]{font-size:0;gap:0;width:34px;justify-content:center}
      }
      @media(max-width:1160px){
        .top button:is([data-tool=Comments],[data-tool=HUD],[data-tool=Preview],[data-tool=Team],[data-tool=Tilt],[data-tool=XYZ],[data-tool=Walk],[data-tool=Fit]){font-size:0;gap:0;width:34px;justify-content:center}
      }
      @media(max-width:1080px){
        .mode button svg{display:none}
      }
      /* And where that isn't enough for what stands in it. */${foldStyle}
    }
    @media not all and ${wide.media}{
      :host{top:12px;right:84px;width:auto;max-width:calc(100vw - 96px);max-height:calc(100dvh - 115px)}
      nav{display:flex;overflow:auto;scrollbar-width:thin}
      hr{width:1px;border:0;border-left:1px solid var(--line);flex:none}
      button{min-width:52px;min-height:45px;justify-content:center;flex-direction:column;gap:2px;font-size:11px}
      /* The tools that are away while one is in hand come back with this one. */
      nav [data-tool=Library]{order:-2}
      :host([data-in-hand]) nav [data-tool=Turn]{order:-1}
      :host([data-in-hand]) nav [data-tool=Clear]{order:-2;background:#eee;color:#181818;font-weight:650}
      output{min-height:0;padding:5px 9px;font-size:11px} strong{display:inline;margin-right:7px}
    }
    @media not all and ${wide.media}{
      .inspector{top:max(130px,calc(env(safe-area-inset-top) + 118px));left:50%;transform:translateX(-50%);width:280px}
      .inspector button{min-height:44px}
      .inspector .primary svg,.inspector>button svg{display:none}
      .inspector header button svg{display:block}
      :host([data-entity]) output{display:none}
    }
    @media(max-width:940px) and (max-height:440px){
      .inspector{left:auto;right:10px;transform:none;width:212px;max-height:calc(100dvh - 92px);overflow:auto}
    }
    @media(max-width:940px) and (max-height:440px){:host{top:10px;max-height:64px}output{display:none}}
  ` + transformStyle(wide.media) + viewButtonStyle(wide.media) + keptStyle(wide.media) + `
    @media ${wide.media}{:host([data-agent]) .options,:host([data-agent]) .where{max-width:calc(100vw - var(--side) - 450px)}}
    @media(max-width:940px) and (max-height:440px){:host([data-agent]){max-height:124px}:host([data-agent][data-kept=warn]){max-height:172px}}
  `;
  const nav = document.createElement("nav"),
    meter = document.createElement("output"),
    metrics = document.createElement("strong"), hint = document.createElement("span");
  meter.append(metrics, hint);
  meter.setAttribute("aria-live", "off");
  nav.setAttribute("aria-label", "Editing tools");
  const divide = () => nav.append(document.createElement("hr"));
  const states: (() => void)[] = [];
  type Shortcut = keyof typeof toolPaths;
  const buttons = new Map<Shortcut, HTMLButtonElement>();
  const adjustable: Shortcut[] = ["Wall","Room","Floor","Path","Select","Light","Raise","Dig","Smooth","Erode","Plant"];
  function button(text: keyof typeof toolPaths, act: () => void, on?: () => boolean) {
    const el = document.createElement("button");
    el.type = "button";
    el.title = text;
    el.dataset.tool = text;
    buttons.set(text, el);
    if (text !== "Worlds" && text !== "Explore") el.className = "editing";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", String(toolStroke));
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("fill", "none");
    const shape = document.createElementNS(svg.namespaceURI, "path");
    shape.setAttribute("d", toolPaths[text]);
    svg.append(shape);
    el.append(svg, text);
    svg.setAttribute("aria-hidden", "true");
    el.onclick = () => {
      if (f.transitioning) return;
      el.blur();
      if (worlds.shown && text !== "Fullscreen") {
        worlds.dismiss();
        if (text === "Worlds") { refresh(); return; }
      }
      // One big panel at a time: whatever is pressed next takes its place.
      if (!["Undo", "Redo", "Fullscreen"].includes(text)) f.fullPanel?.close();
      if (wide.matches && (text === "Entities" || text === "Worlds" || text === "Explore" || text === "Clear")) sheet.dismiss();
      act();
      if (wide.matches && adjustable.includes(text)) {
        // Control actions run in a microtask. Read the new tool after its action.
        queueMicrotask(() => f.editing ? sheet.open(true) : sheet.dismiss());
      }
      refresh();
    };
    if (on) states.push(() => {
      const pressed = String(on());
      if (el.getAttribute("aria-pressed") !== pressed) el.setAttribute("aria-pressed", pressed);
    });
    nav.append(el);
    return el;
  }
  const refresh = () => {
    for (const update of states) update();
  };
  const tool = (t: Tool) => {
    if (drawInBuild(f, t)) return;
    f.panel = t === "light" ? "lighting" : "build";
    c.run("fg-" + f.panel + "-" + t);
  };
  if(libraryEnabled)button("Library",()=>{sheet.dismiss();c.run("fg-tab-library");});
  button("Worlds", () => typeof __forgePreview!=="undefined"&&__forgePreview ? f.openWorlds?.() : worlds.open(), () => worlds.shown);
  if(storeEnabled&&!libraryEnabled)button("Store",()=>{sheet.dismiss();c.run("fg-tab-store");});
  const full = button("Fullscreen", () => c.run("fullscreen"));
  const enterVR = button("VR", () => c.run("vr"));
  full.hidden = enterVR.hidden = true;
  enterVR.title = "Enter VR";
  enterVR.setAttribute("aria-label", enterVR.title);
  // The kit adds the action after isSessionSupported resolves. Its presence
  // alone does not mean VR is offered. Read visibility once, never per frame.
  let immersive: boolean | undefined;
  function updateDisplay() {
    if (immersive === undefined && c.has("vr")) {
      immersive = !!c.view().sections.find(s => s.id === "view")?.items.some(item => item.id === "vr");
    }
    const state = fullscreenState();
    const filled = state === "fullscreen";
    full.hidden = state === "unavailable" || !c.has("fullscreen");
    full.title = filled ? "Exit fullscreen" : "Enter fullscreen";
    full.setAttribute("aria-label", full.title);
    full.setAttribute("aria-pressed", String(filled));
    enterVR.hidden = !immersive;
  }
  const explore = button("Explore", () => c.run("fg-explore"));
  const jump=button("Jump",()=>f.customMotion ? f.moveVertically(1) : c.run("jump"));
  jump.className="play-only";
  const bag=button("Bag",()=>c.signal("show:bag"));
  bag.className="play-only";
  explore.title = "Switch between editing and exploring (F2)";
  // On a phone the tools lie in a row that slides sideways. The line that names this one brings it into view.
  c.onSay((words) => { if (words === bedWords) explore.scrollIntoView({ block: "nearest", inline: "center" }); });
  divide();
  button("Comments", () => {
    c.run("fg-tab-comments");
    sheet.open();
  }, () => f.pen.enabled);
  button("Team", () => { c.run("fg-tab-team"); sheet.open(); });
  button("HUD", () => { c.run("fg-tab-hud"); sheet.open(); });
  const views = document.createElement("div");
  views.className = "views";
  views.id = "preview-options";
  views.setAttribute("role", "group");
  views.setAttribute("aria-label", "Viewport preview");
  views.hidden = true;
  const legend = document.createElement("div");
  legend.className = "lod-key";
  legend.hidden = true;
  for (const [name, color] of bands) {
    const band = document.createElement("span");
    band.style.color = color;
    band.textContent = "■ " + name;
    legend.append(band);
  }
  const togglePreview = (open: boolean) => {
    views.hidden = !open;
    host.toggleAttribute("data-views",open);
    preview.setAttribute("aria-expanded", String(open));
    if (!open) return;
    const anchor = preview.getBoundingClientRect();
    views.style.top = Math.min(76, anchor.bottom + 10) + "px";
    views.style.left = Math.max(8, Math.min(innerWidth - views.offsetWidth - 8, anchor.right - views.offsetWidth)) + "px";
    views.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true});
  };
  const preview = button("Preview", () => togglePreview(!!views.hidden), () => f.previewMode.mode !== "game" || f.previewMode.lighting!=="off");
  preview.setAttribute("aria-label", "Preview");
  preview.setAttribute("aria-controls", views.id);
  preview.setAttribute("aria-expanded", "false");
  const choice = (name:string, act:()=>void) => {
    const option = document.createElement("button");
    option.type = "button";
    option.textContent = name;
    option.onclick = () => {
      togglePreview(false);
      if (!f.transitioning && !f.playing) act();
    };
    views.append(option);
    return option;
  };
  for (const mode of Object.keys(previewModes) as PreviewMode[]) {
    const option = choice(previewModes[mode], () => {
      f.previewMode.choose(mode);
      f.refreshActions();
      refresh();
      preview.focus({preventScroll:true});
    });
    states.push(() => {
      const pressed = String(f.previewMode.mode === mode && f.previewMode.lighting==="off");
      if (option.getAttribute("aria-pressed") !== pressed) option.setAttribute("aria-pressed", pressed);
    });
  }
  views.append(document.createElement("hr"));
  choice("Properties", () => sheet.open());
  views.append(document.createElement("hr"));
  const lightLegend=document.createElement("div");
  lightLegend.className="lod-key";
  lightLegend.hidden=true;
  for(const key of lightKeys){
    const option=choice(lightViews[key],()=>{
      f.previewMode.choose("game",key);
      f.refreshActions();
      refresh();
      preview.focus({preventScroll:true});
    });
    states.push(()=>{
      const pressed=String(key===f.previewMode.lighting);
      if(option.getAttribute("aria-pressed")!==pressed)option.setAttribute("aria-pressed",pressed);
    });
  }
  for(const key of lightControls){
    const option=choice(lightLabel(f.previewMode,key),()=>{
      f.previewMode.adjust(key);
      refresh();
      togglePreview(true);
      option.focus({preventScroll:true});
    });
    states.push(()=>{
      option.hidden=f.previewMode.lighting==="off";
      const value=lightLabel(f.previewMode,key);
      if(option.textContent!==value)option.textContent=value;
    });
  }
  addEventListener("pointerdown", e => {
    if (!views.hidden && !e.composedPath().includes(views) && !e.composedPath().includes(preview)) togglePreview(false);
  }, true);
  addEventListener("keydown", e => {
    if (views.hidden || e.key !== "Escape") return;
    togglePreview(false);
    preview.focus({preventScroll:true});
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  button("Select",
    () => tool("select"),
    // Surfaces chooses with it, and is the one that is lit then.
    () => f.blockout.tool === "select" && !sheet.focus(),
  );
  divide();
  const raise = button("Raise", () => { f.panel = "terrain"; c.run("forge-add"); }, () => f.shapingGround);
  const direction = button("Lower", () => c.run("fg-lower"));
  direction.title = "Raise or lower the ground";
  button("Heightmap",()=>{
    if(f.elevation.open){sheet.open(false,"Heightmap");return;}
    f.setMode("off");
    f.panel="terrain";
    c.run("fg-elevation-open");
    queueMicrotask(()=>sheet.open(false,"Heightmap"));
  },()=>sheet.focus()==="Heightmap");
  for(const name of ["Water","Paint","Nature","Materials","Surfaces","Sky","Settings"] as const){
    button(name,()=>{
      if(name==="Materials")f.materialsOpen=true;
      if(name==="Surfaces"){
        f.panel="build";
        if(f.blockout.tool!=="select")f.setMode("off","select");
      }else{
        f.setMode("off");
        f.panel=name==="Sky"?"lighting":name==="Materials"||name==="Settings"?"terrain":"nature";
      }
      c.add();
      queueMicrotask(()=>sheet.open(false,name));
    },()=>sheet.focus()===name);
  }
  const smooth=button("Smooth",()=>{f.panel="terrain";c.run("fg-smooth");},()=>f.mode==="smooth");
  const erode = button("Erode", () => {
    f.panel = "terrain";
    c.run("fg-erode");
  }, () => f.mode === "erode");
  const pattern = button("Runoff", () => c.run("fg-pattern"));
  pattern.title = "Runoff, strata, gullies, scree · On release: hydraulic, thermal, wind, rain shadow, frost";
  const strength = button("Medium", () => c.run("fg-strength"));
  strength.title = "Cycle erosion strength";
  const plants=button("Plant",()=>{
    const b=f.blockout;
    f.panel="terrain";
    if(!c.run("fg-plant-open")&&b.tool!=="plant"&&!plantArea())c.run("fg-plant-group-trees");
    if(!wide.matches)queueMicrotask(()=>sheet.open());
  },()=>f.blockout.tool==="plant"||plantArea());
  const plantArea=()=>f.panel==="terrain"&&f.blockout.tool==="land"&&["forest","grow","shrink","clear"].includes(f.blockout.layer);
  plants.title="Trees, plants and forests";
  const dig = button("Dig", () => { f.panel = "terrain"; c.run("forge-dig"); }, () => f.digging);
  dig.title = "Dig: cut a sphere out for tunnels and caves";
  divide();
  button("Wall",
    () => tool("wall"),
    () => f.blockout.tool === "wall",
  );
  button("Room",
    () => tool("room"),
    () => f.blockout.tool === "room",
  );
  button("Floor",
    () => tool("floor"),
    () => f.blockout.tool === "floor",
  );
  button("Path",
    () => tool("path"), () => f.blockout.tool==="path");
  const trace = button("Trace",
    () => c.run("fg-trace"), () => f.blockout.tracing);
  trace.title="Trace a curve or a closed floor plan";
  const hints = button("Hints",
    () => c.run("fg-align"),()=>f.blockout.alignment.mode==="Magnet");
  hints.title="Cycle alignment suggestions, magnetic joins and off";
  const signage=button("Signs",()=>{
    f.panel="entities";
    if(f.blockout.tool!=="sign")c.run("fg-sign");
    sheet.open();
  },()=>f.blockout.tool==="sign");
  signage.title="Signs, screens and buttons";
  const volume=button("Volumes",()=>{
    f.panel="entities";
    if(f.blockout.tool!=="zone")c.run("fg-zones");
    sheet.open();
  },()=>f.blockout.tool==="zone");
  const logic=button("Logic",()=>showLogic(f),()=>f.blockout.tool==="logic");
  logic.title="See how things are connected";
  volume.title="Invisible boundaries, audio, triggers and level doors";
  if(f.cast?.writable)button("Characters",()=>{f.cast?.open();sheet.open(true);},()=>!!f.cast?.active);
  const entities = button("Entities",
    ()=>{
      if (uxFixes.open) {
        f.setMode("off");
        f.panel="entities";
        f.previewEntrance(true);
        c.add();
      } else { f.panel="entities"; c.run("fg-spawn"); }
      sheet.open(true);
    },()=>f.blockout.tool==="spawn" || !!f.browsingEntities);
  entities.title="Spawn, effects, decals, glass and animation";
  const test=button("Test arrival",()=>c.run("fg-spawn-test"));
  const reset=button("Restore",()=>c.run("fg-spawn-reset"));
  reset.title="Restore default entrance";
  const dismiss=button("Close inspector",()=>c.run("fg-release"));
  dismiss.setAttribute("aria-label","Close inspector");
  dismiss.lastChild!.remove();
  test.classList.add("primary");
  const inspector=document.createElement("section"), title=document.createElement("header"),
    status=document.createElement("small"), actions=document.createElement("div");
  inspector.className="inspector";
  inspector.setAttribute("aria-label","Main entrance");
  inspector.hidden=true;
  title.append("Main entrance",dismiss);
  actions.className="actions";
  actions.append(test);
  inspector.append(title,status,actions,reset);
  const light = button("Light",
    () => tool("light"),
    () => f.blockout.tool === "light",
  );
  divide();
  const view = button("View",
    () => c.run("forge-view"),
  );
  const tilt=button("Tilt",()=>f.tiltView(),()=>f.view.inclination>.5);
  const walk = button("Walk",
    () => c.run("forge-walk"),
    () => f.view.landing,
  );
  const align = button("Snap", () => {
    f.blockout.free = !f.blockout.free;
    c.add();
  }, () => !f.blockout.free);
  align.title = "Toggle snapping and free placement (G)";
  const connect = button("Connect", () => {
    f.panel = "build";
    if (singleJoin >= 0) c.run("fg-join-" + singleJoin);
  });
  // One switch: a level or a model, not both.
  const world = button("World", () => { if (f.panel === "studio") { sheet.dismiss(); f.closeStudio(); } }, () => f.panel !== "studio");
  world.title = "Work in the world";
  const studio = button("Studio", () => {
    if (f.panel === "studio") return;
    c.run("fg-tab-studio");
    if (f.studioShell) sheet.dismiss(); else queueMicrotask(() => sheet.open());
  }, () => f.panel === "studio");
  studio.title = "Work on a model";
  editAtDesk(f, sheet);
  const effects = button("Particles", () => {
    if (f.openParticles) { sheet.dismiss(); return f.openParticles(); }
    f.panel = "entities";
    c.run("fg-fx");
    sheet.open(true);
  }, () => !!f.particles?.shown || f.blockout.tool === "effect");
  effects.title = "Fire, smoke and other particle effects";
  const kits = button("Kits", () => {
    c.run("fg-tab-kits");
    sheet.open();
  });
  let singleJoin = -1;
  const inside = button("Inside", () => {
    f.panel = "build";
    c.run("fg-cutaway");
  });
  // A model in hand turns by an eighth, for whoever has no R key. Else it is the door of a chosen room.
  // A finger shows nothing before it taps, so the turn is said.
  const turn = button("Turn", () => {
    if (!f.modelInHand?.held) return c.run("fg-turn");
    f.modelInHand.turnBy(45);
    c.say("Turned by 45°. Tap to put it down.");
  });
  const release = button("Clear", () => c.run("fg-release"));
  release.title = "Put the tool away (Escape)";
  const guide = button("XYZ", () => c.run("forge-reference"), () => f.showScale);
  guide.title="Toggle 1.8 m scale figure and XYZ axes";
  const fit = button("Fit", () => c.run("forge-fit"));
  fit.title = "What is chosen, then the whole map (F)";
  divide();
  const undo = button("Undo", () => c.run("forge-undo"));
  const redo = button("Redo", () => c.run("forge-redo"));
  const remove = button("Delete", () => c.run("forge-delete"));
  remove.classList.add("delete");
  const label = (el: HTMLButtonElement, text: string) => {
    if (el.lastChild!.textContent !== text) el.lastChild!.textContent = text;
  };
  for(const el of nav.querySelectorAll("button")){
    if(["Select","Nature","Wall","Room","Path","Floor","Light"].includes(el.textContent??""))el.classList.add("other-tool");
  }
  const walls = buttons.get("Room")!;
  label(walls, walls.title = toolLabels.Room ?? "Room");
  const resume = document.createElement("div");
  resume.className = "resume";
  resume.hidden = true;
  const goOn = document.createElement("button"), blank = document.createElement("button"), other = document.createElement("button"), sight = document.createElement("canvas"), its = document.createElement("span"), said = document.createElement("p");
  sight.width = sight.height = 96;
  sight.setAttribute("aria-hidden", "true");
  goOn.append(sight, its);
  goOn.onclick = () => c.run("fg-continue");
  other.onclick = () => c.run("fg-continue-here");
  blank.textContent = "Start new";
  blank.onclick = () => c.run("fg-blank");
  said.hidden = true;
  said.setAttribute("role", "status");
  resume.append(said, goOn, other, blank);
  let shown = "";
  /** The world they were at last, by its picture and its name. */
  const offer = () => {
    const name = f.startOffer!.name(), now = f.startOffer!.now(), picture = now.named ? f.startOffer!.picture() : null, g = sight.getContext("2d");
    said.hidden = !now.said;
    if (said.textContent !== now.said) said.textContent = now.said;
    resume.classList.toggle("telling", !!now.said);
    goOn.classList.toggle("plain", !now.named);
    // It keeps its place in the order of the buttons while it only tells how it goes.
    goOn.setAttribute("aria-disabled", String(now.waiting));
    other.hidden = !now.other;
    if (other.textContent !== now.other) other.textContent = now.other;
    const words = now.go + "\n" + now.small;
    if (shown !== words) {
      shown = words;
      const own = document.createElement("b"), small = document.createElement("small"), [before, after] = now.named ? now.go.split(name) : [now.go];
      // "Opening Harbor…": the dots belong to the name.
      own.textContent = whole(name) + (after ?? "");
      small.textContent = now.small;
      its.replaceChildren(before ?? "", ...(now.named ? [own] : []), ...(now.small ? [small] : []));
    }
    sight.hidden = !picture;
    if (picture) g?.drawImage(picture, 0, 0, sight.width, sight.height);
  };
  const building = buildingBar(() => f.guest, () => {
    worlds.dismiss();
    if (f.exploring) f.explore(false);
    c.run("fg-tab-comments");
    sheet.open();
  });
  if(uxFixes.open)f.editFeedback=editFeedback(f,kit,host);
  const kept = keptBar(host, () => f.keeping, (words) => c.say(words));
  shadow.append(style, resume, nav, kept.box, kept.card, kept.told, meter, inspector, axes.canvas, grips.box, steer.box, views, legend, lightLegend);
  const agentStrip=planStrip(f,shadow);
  // With Build, one row leads to all three.
  const strip = [...nav.childNodes].filter(el => !buildEnabled || el !== buttons.get("Wall") && el !== buttons.get("Floor"));
  const builder=buildEnabled?buildDesk(f,kit,host,shadow,wide,sheet,buttons):undefined;
  // What stands at the lower edge, for the notes above it (game.ts).
  const lower=new ResizeObserver(()=>{
    if(builder)host.style.setProperty("--strip",builder.strip.offsetHeight+"px");
    const clear=Math.max(...[kept.told,builder?.strip].map(el=>{
      const r=el?.getBoundingClientRect();
      return r?.height&&r.top>innerHeight/2?innerHeight-r.top+8:0;
    }));
    document.documentElement.style.setProperty("--forge-lower",clear+"px");
    const hud=document.querySelector("nswp-hud");
    if(clear>0)hud?.setAttribute("data-forge-lower",builder?.strip.offsetHeight?"strip":"");
    else hud?.removeAttribute("data-forge-lower");
  });
  lower.observe(kept.told);
  if(builder)lower.observe(builder.strip);
  const topSize = new ResizeObserver(entries => {
    const height = entries[0]?.borderBoxSize[0]?.blockSize;
    if (!height) return;
    // Where the panels start, for those of other files too (full-panel.ts).
    document.documentElement.style.setProperty("--top-height",height+"px");
  });
  let column: ReturnType<typeof toolRail> | undefined, unfold: (() => void) | undefined;
  addEventListener("resize", () => column?.draw());
  function layout() {
    topSize.disconnect();
    unfold?.();
    unfold = undefined;
    column = undefined;
    if (!wide.matches) {
      nav.replaceChildren(...strip);builder?.mount(nav);
      nav.after(kept.box);
      return;
    }
    const dock = (name: string) => {
      const part = document.createElement("div");
      part.className = name;
      return part;
    };
    const top = dock("top"), rail = dock("rail"), options = dock("options");
    const brand = document.createElement("span");
    brand.className = "brand";
    brand.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v5"/></svg>FORGE';
    top.append(brand);
    const group = (parent: HTMLElement, name: string, keys: readonly Shortcut[]) => {
      const section = document.createElement("section");
      section.setAttribute("aria-label", name);
      const mode = document.createElement("div");
      mode.className = "mode";
      mode.setAttribute("role", "group");
      mode.setAttribute("aria-label", "Work in the world or in Studio");
      for (const key of keys) {
        const el = buttons.get(key)!;
        if (key === "World" || key === "Studio") { mode.append(el); section.append(mode); } else section.append(el);
        // The world's name and where it is kept stand beside My Worlds.
        if (key === "Worlds") section.append(kept.box);
      }
      parent.append(section);
    };
    // Both actions belong only to the flat editor. Keep the wrist layout unchanged.
    for (const [name, keys] of topGroups) group(top, name, name === "View" ? [...keys, "Fullscreen", "VR"] : keys);
    column = toolRail(rail, (key) => buttons.get(key)!, () => innerHeight - (parseFloat(getComputedStyle(host).getPropertyValue("--top-height")) || 46) - 36);
    for (const key of [align, hints, trace, connect, turn, inside, pattern, strength]) options.append(key);
    nav.replaceChildren(top, rail, options);builder?.mount(nav);
    topSize.observe(top,{box:"border-box"});
    unfold = keepFolded(host, top, (name) => buttons.get(name as Shortcut));
  }
  layout();
  // Use the same actions and contextual inspector as a pointer selection.
  const keys = new Map<string, Shortcut>([["KeyV","Select"],["KeyH","Clear"],["KeyB","Raise"],["KeyE","Dig"]]);
  for (const [code, name] of keys) {
    const button = buttons.get(name)!;
    button.setAttribute("aria-keyshortcuts",code.slice(-1));
    button.title += " (" + code.slice(-1) + ")";
  }
  addEventListener("keydown", e => {
    if (host.hidden || !wide.matches || !f.view.active || f.playing || f.inXR || f.transitioning ||
        f.busyDrawing || kit.editorCovered?.() || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (forField(e)) return;
    const step = e.code === "BracketLeft" ? -1 : e.code === "BracketRight" ? 1 : 0;
    const name = keys.get(e.code);
    if (step && (f.mode !== "off" || !e.shiftKey && (f.blockout.plantBrush || (f.blockout.tool==="effect"&&f.fx.current.kind==="Paint") || f.blockout.tool === "land"))) {
      if (e.shiftKey) f.adjustCore(step * 5);
      else f.resize(step * .25);
    } else if (name && !e.shiftKey) {
      const button = buttons.get(name)!;
      if (worlds.shown) worlds.dismiss();
      if (button.hidden || button.disabled) return;
      if (!e.repeat) {
        if (button.getAttribute("aria-pressed") !== "true") button.click();
        else if (name !== "Clear") sheet.open(true);
      }
    } else {
      // The chosen thing hears the arrow keys, and M, S and R choose its widgets.
      const grip = e.shiftKey ? undefined : toolKeys[e.code], it = f.handles.source;
      if (f.placing || f.store?.active || f.library?.active) return;
      const duplicate = e.shiftKey && e.code === duplicateKey && duplicateAction(f);
      if (duplicate) { if (!e.repeat) c.run(duplicate); }
      else if (!gripsNow(f)) return;
      else if (grip) { if (!e.repeat) f.setTransformTool(grip); }
      else {
        const doing = f.handles.usable, change = !f.bench?.active && it && doing && f.editorCamera ? keyStep(e.code, e.shiftKey, doing, it, screenRight(f.editorCamera, f.group)) : undefined;
        if (!change) return;
        it!.commit(...change);
      }
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  wide.addEventListener("change", () => { layout(); dirty = true; });
  document.body.append(host);
  belowTools(host, wide, () => f.exploring || f.playing || f.inXR);
  /** The kit's menu, which says the notes: they keep off an open panel (game.ts). */
  let notes = document.querySelector("nswp-hud");
  let busy = false;
  let dirty = true, selectionSize = "", scale = 0, drawing = false, lastUndo = false, lastRedo = false, lastWall: typeof f.blockout.wallTarget, lastSteer: Steer | undefined, lastFit: string | undefined;
  let previousArrival = f.arrival, justArrived = false, root = f.root, unwritten = false;
  c.subscribe(() => { dirty = true; });
  return () => {
    builder?.afterRelease();
    const covered = !!kit.editorCovered?.() || !!document.pointerLockElement;
    const greeting = !!welcome?.(f.inXR || f.playing || !!kit.crossingActive?.() || f.busyDrawing);
    const browsing = typeof __forgePreview!=="undefined"&&__forgePreview ? !!f.worldsShown?.() : worlds.update(covered, greeting);
    if(f.library?.active)f.library.frame(covered || greeting || browsing);
    if(f.store?.active && !f.inXR && (covered || greeting || browsing || f.playing || f.transitioning)) f.store.close();
    const inspecting = sheet.update(covered || greeting || browsing || f.exploring);
    if (f.fullPanel && (covered || greeting || browsing || f.inXR || f.playing || f.exploring)) f.fullPanel.close();
    particles?.update();
    // Its place is the inspector's, so whichever was opened last has it.
    const layering = !!terrain?.update(covered || greeting || browsing || f.exploring || f.inXR || inspecting || !!f.bench?.active || !!f.fullPanel);
    const hidden = covered || greeting || ((browsing || inspecting || layering || !!f.fullPanel) && !wide.matches);
    const expanded = wide.matches && (browsing || !!f.fullPanel || (inspecting && sheet.host.hasAttribute("data-expanded")));
    agentStrip(hidden||f.inXR||expanded||f.transitioning||!!f.store?.active);
    if (host.hasAttribute("data-expanded") !== expanded) {
      host.toggleAttribute("data-expanded",expanded);
      dirty = true;
    }
    f.editFeedback?.update(hidden || browsing || !!f.fullPanel || f.busyDrawing || !!f.startOffer?.visible());
    const panel = !wide.matches && (browsing || inspecting || layering || !!f.fullPanel);
    if (notes?.hasAttribute("data-forge-panel") !== panel) (notes ??= document.querySelector("nswp-hud"))?.toggleAttribute("data-forge-panel", panel);
    const showAxes = !expanded && !f.bench?.active && f.showScale && f.view.active && !f.playing && !kit.crossingActive?.() &&
      (f.inXR ? !kit.editingBlocked?.() : !hidden);
    axes.update(showAxes ? f.editorCamera : null, f.group, f.inXR, kit.gameArm?.());
    if (host.hidden !== hidden) { host.hidden = hidden; dirty = true; }
    if(!hidden)builder?.sync();
    const flat = showAxes && !f.inXR;
    if (host.hasAttribute("data-axes") !== flat) host.toggleAttribute("data-axes", flat);
    grips.update(!hidden && !expanded && !f.inXR && !f.playing && !f.exploring && !f.transitioning);
    const row = grips.box.hidden ? null : grips.model ? "model" : "";
    if (host.getAttribute("data-grips") !== row) { if (row === null) host.removeAttribute("data-grips"); else host.setAttribute("data-grips", row); }
    steer.update(wide.matches && !hidden && !expanded && f.steering.free);
    const beside = !!f.bench?.active || inspecting || layering || !inspector.hidden;
    if (host.hasAttribute("data-beside") !== beside) host.toggleAttribute("data-beside", beside);
    if (host.hasAttribute("data-layering") !== layering) host.toggleAttribute("data-layering", layering);
    if (host.hasAttribute("data-steers") !== !steer.box.hidden) host.toggleAttribute("data-steers", !steer.box.hidden);
    if (!views.hidden && (hidden || f.playing || f.transitioning || f.inXR)) togglePreview(false);
    // The Stop action belongs inside a full sheet and beside a slim one.
    const near = browsing ? worlds.header : inspecting && (expanded || !wide.matches) ? sheet.header : nav;
    const atWork = building.update(f.inXR || covered || greeting ? undefined : { after: near, apart: near === nav && wide.matches });
    if (host.hasAttribute("data-agent") !== atWork) host.toggleAttribute("data-agent", atWork);
    // Nobody asked for it, so a panel that fills the screen is let be: it is said once that is closed.
    kept.pause(f.unfinished || f.transitioning || f.exploring || !!f.placing, !hidden && !expanded && f.panel !== "studio", f.inXR || (!wide.matches && panel && !f.fullPanel && !covered && !greeting));
    if (hidden) return;
    if (dirty || root !== f.root || unwritten !== f.unwritten) {
      root = f.root;
      unwritten = f.unwritten;
      kept.draw();
    }
    const showOffer = !!f.startOffer?.visible();
    if (showOffer && (dirty || resume.hidden)) offer();
    if (resume.hidden === showOffer) resume.hidden = !showOffer;
    if (busy !== f.transitioning) {
      busy = f.transitioning;
      nav.setAttribute("aria-busy", String(busy));
      nav.setAttribute("aria-disabled", String(busy));
      dirty = true;
    }
    const b = f.blockout;
    if (host.hasAttribute("data-properties") !== inspecting) {
      host.toggleAttribute("data-properties", inspecting);
      dirty = true;
    }
    if (previousArrival !== f.arrival) {
      previousArrival = f.arrival;
      dirty = true;
    }
    const fresh = f.exploring && performance.now() - f.arrivedAt < WALK_WORDS_MS;
    if (justArrived !== fresh) {
      justArrived = fresh;
      dirty = true;
    }

    const size = f.bench?.active ? f.bench.selectionSize : "";
    if (size !== selectionSize) {
      selectionSize = size;
      dirty = true;
    }
    const probeView=f.previewMode.lighting;
    const hideLight=probeView==="off" || !!f.bench?.active;
    if(lightLegend.hidden!==hideLight)lightLegend.hidden=hideLight;
    if(probeView!=="off"){
      const key=probeView==="resolution"?" · Mint near · Orange far":
        probeView==="validity"?" · Mint open · Red blocked":"";
      const reading=lightViews[probeView]+" · "+f.previewMode.lightReadout+key;
      if(lightLegend.textContent!==reading)lightLegend.textContent=reading;
    }
    if (!(dirty || b.drawing || drawing || lastUndo !== f.canUndo || lastRedo !== f.canRedo || lastWall !== f.blockout.wallTarget || lastSteer !== f.steering.kept || lastFit !== f.blockout.fitOpening?.hint || scale !== f.group.scale.x)) return;
    if (dirty) updateDisplay();
    dirty = false;
    drawing = b.drawing;
    host.toggleAttribute("data-drawing", drawing);
    const room = b.tool === "select" && b.selectedBlock?.type === "room";
    const drawingTool=b.tool==="wall" || b.tool==="room" || b.tool==="floor";
    logic.hidden=!maySeeLogic(f);
    plants.hidden=!wide.matches && !!b.tool && b.tool!=="plant";

    // Build has Curve in its rack, beside Wall.
    trace.hidden=!drawingTool||b.building&&b.tool==="wall";
    label(trace,b.building?"Curve":"Trace");
    hints.hidden=!drawingTool && b.tool!=="path" && !b.selectedBlock?.sketch;
    label(hints,b.alignment.mode==="Off"?"No hints":b.alignment.mode);
    const spawn=b.tool==="spawn";
    host.toggleAttribute("data-entity",spawn);
    inspector.hidden=!spawn||drawing||(wide.matches && inspecting);
    if(spawn){
      const text=(b.state.entities?.[0]?.yaw??0)+"° · "+(f.arrival?.message??"Checking…");
      if(status.textContent!==text)status.textContent=text;
      status.toggleAttribute("data-invalid",!f.arrival?.ok);
      test.disabled=!f.arrival?.ok||!!f.team?.active;
    }
    reset.hidden=!spawn||!b.state.entities;
    light.hidden=!wide.matches && (spawn || !!room || drawingTool || b.tool==="path");
    const joins = room && !b.selectedBlock?.sketch && !drawing ? faces.map((_,i) => i).filter(i =>
      connection(b.state,b.pick!.index,faces[i])?.target !== undefined) : [];
    align.hidden = b.building || !b.tool || b.tool === "light" || b.tool==="plant" || b.tool==="land";
    label(align, b.free ? "Free" : "Snap");
    singleJoin = joins.length === 1 ? joins[0] : -1;
    connect.hidden = singleJoin === -1;
    world.hidden = studio.hidden = buildEnabled||!wide.matches;
    effects.hidden = !wide.matches && !f.particles;
    kits.hidden = !wide.matches && !room;
    pattern.hidden = f.mode !== "erode";
    direction.hidden = !f.shapingGround;
    label(direction, f.lowering ? "Lower" : "Raise");
    strength.hidden = f.mode !== "erode" && f.mode !== "smooth";
    label(pattern, f.patternLabel);
    label(strength, f.intensity);
    smooth.hidden = raise.hidden = erode.hidden = dig.hidden = !wide.matches && !!b.tool && b.tool !== "light";
    inside.hidden = !f.view.active || !b.hasRoof;
    label(inside, b.roofs.cutaway ? "Roofs" : "Inside");
    // A model in hand turns first.
    const turnsHeld = !!f.modelInHand?.held && !wide.matches;
    turn.hidden = !turnsHeld && (b.building ? !b.doorChosen : b.selectedBlock?.type !== "room");
    turn.title = turnsHeld ? "Turn the model in hand" : "Rotate the selected room’s doorway";
    label(turn, turnsHeld ? "Turn" : "Turn door");
    const turnShape = turnsHeld ? toolPaths.Rotate : toolPaths.Turn, turnPath = turn.querySelector("path")!;
    if (turnPath.getAttribute("d") !== turnShape) turnPath.setAttribute("d", turnShape);
    scale = f.group.scale.x;
    lastUndo = f.canUndo;
    lastWall = f.blockout.wallTarget;
    lastFit = f.blockout.fitOpening?.hint;
    lastSteer = f.steering.kept;
    lastRedo = f.canRedo;
    bag.hidden = !f.exploring || !kit.gameItems?.();
    host.toggleAttribute("data-explore", f.exploring);
    label(explore, f.exploring ? "Edit" : "Explore");
    label(view, f.view.active ? "Ground" : "Overview");
    const inHand = !wide.matches && !f.exploring && (f.editing || f.view.landing);
    label(release, inHand ? "Done" : releaseWord(f));
    if (host.hasAttribute("data-in-hand") !== inHand) {
      host.toggleAttribute("data-in-hand", inHand);
      if (inHand) nav.scrollLeft = 0;
    }
    const overview = f.view.active;
    if (walk.hidden !== !overview) walk.hidden = tilt.hidden = fit.hidden = guide.hidden = !overview;
    const idle = !f.bench?.active && !f.editing && !f.view.landing && !f.elevation.open;
    if (release.disabled !== idle) release.disabled = idle;
    if (uxFixes.open) {
      undo.title=f.historyHint();
      redo.title=f.historyHint(true);
    }
    if (undo.disabled === lastUndo) undo.disabled = !lastUndo;
    if (redo.disabled === lastRedo) redo.disabled = !lastRedo;
    const it = chosen(f);
    remove.disabled = !it && !onlyFace(f);
    remove.hidden = !wide.matches && remove.disabled;
    remove.title = it ? "Delete the " + it.name + " (Delete key)" : onlyFace(f) ? "Choose the whole room to delete it" : "Choose something with Select first, then delete it";
    refresh();
    column?.follow();
    host.toggleAttribute("data-studio", f.panel === "studio" && wide.matches);
    const symbol = inHand ? toolPaths.Done : f.view.active ? toolPaths.Pan : toolPaths.Clear;
    const path = release.querySelector("path")!;
    if (path.getAttribute("d") !== symbol) path.setAttribute("d", symbol);
    const mode = f.previewMode.mode;
    label(preview, mode === "wire" ? "LOD" : mode === "neutral" ? "Neutral" : "Preview");
    preview.title = "Preview · " + (probeView==="off"?previewModes[mode]:lightViews[probeView]);
    legend.hidden = mode !== "wire" || !!f.bench?.active;
    release.setAttribute("aria-pressed",String(idle && !sheet.focus()));
    release.title = inHand ? "Put the tool away" : f.view.active ? "Pan (H) · Hold Space and drag with any tool" : "Put the tool away (Escape)";
    const tool = b.tool ?? f.mode, touch = currentForm() === "touch" || !wide.matches;
    const help = f.handles.hint ? f.handles.hint+" · Release to apply · Escape cancels" :
      f.handles.hovering ? (f.handles.hovering==="turn"?"Turn":f.handles.hovering.startsWith("lean")?"Lean":f.handles.hovering==="size"?"Scale":"Move "+f.handles.hovering.toUpperCase())+" · Drag, then hold Shift for precision" :
      f.placing ? f.placing.placed ? touch ? "Tap for another copy · Done to finish" : "Click for another copy · Escape to finish" : touch ? "Tap to put it down" : "Click to put it down · Escape puts it away" :
      (touch?b.penFace.hint?.replace(" · Esc cancels",""):b.penFace.hint) ?? (b.fitOpening?b.fitOpening.hint??"Point at the wall to fit the opening":b.shapeHint) ?? sheet.buildHint() ?? (tool==="select"&&b.selectedBlock?.type==="room"&&!b.wallTarget?"Press one of its walls for doors, windows and finishes":undefined) ?? (f.bench?.active ? (f.bench.edit.editing ? "Ctrl-click to add · Drag selection · Shift for precision" : f.bench.stamp ? "Click a top or side face to stamp" : f.bench.draft.members.length > 1 ? "Drag to move · Double-click to enter · Wheel or pinch to zoom" : f.bench.moving ? "Drag a part · Shift for precision · Drag background to turn" : "Select a part · Drag to turn · Scroll to zoom") : busy ? "Updating view…" : f.exploring ? (f.displays.interactive && !touch && performance.now() - f.arrivedAt > WALK_WORDS_MS ? (f.displays.inputs.desktop??"E / F")+" or click to use · Esc to edit" : walkWords(touch, performance.now() - f.arrivedAt)) : f.placing?"Click to place a copy · Esc to finish" :
      f.elevation.paintingRegion ? "Drag to paint · Space + drag to pan · Finish painting to adjust the curve" :
      f.elevation.active ? "Heightmap preview · Apply to keep changes · Close to discard" :
      f.cast?.active ? f.cast.hint :
      f.pen.enabled ? "Tap a spot or drag to draw · Say what should change in Comments" :
      f.view.landing ? "Choose open ground to walk there." :
      tool==="logic"?"Press a mark or line to follow it":tool==="effect"?f.fx.testing?"Tap a surface to test its reaction":f.fx.current.kind==="Paint"?"Drag to paint · [ ] diameter":"Tap to place · Timeline to animate":tool==="zone" ? "Drag a box · Volumes to adjust type, sound or destination" : tool==="sign" ? "Tap a surface to place · Signs for properties" : tool==="spawn" ? (drawing?"Release to place · Esc cancels":"Tap or drag to move · Crosses need space") :
      tool==="smooth" ? "Brush the face you want to smooth · Repeat for a softer surface" :
      tool==="land" ? (b.roadActive?"Drag to lay or erase roads · Customize finishes in Materials":b.layer==="river"?(b.riverMode==="rock"?"Tap a rock to select · Drag to move":b.riverMode==="layer"?"Drag downhill over rock or water · [ ] for width":"Drag downhill · Trace over a ledge to make a waterfall"):b.layer==="pond"?(b.enclosePond?"Draw around it and let go · [ ] for bank width":"Drag to paint water · [ ] for width"):b.layer==="forest"?"Tap for a grove or drag for a forest · Plant for settings":"Drag to paint · Paint for settings") :
      tool==="erode" && f.transport ? "Drag across a slope · Release to move sediment" :
      tool==="erode" ? "Drag to weather · Repeat to deepen · Terrain → Natural ground for full coverage" :
      tool==="plant" ? b.pickPlant?"Tap the base of a plant to make it independent":b.singlePlant?"Tap open ground to place one plant":b.selectedPlant?"Editing one "+(isSlot(b.selectedPlant.kind)?treeName(b.selectedPlant.kind,b.selectedPlant.form):b.selectedPlant.kind)+" · Choose a species to plant again":"Drag to paint · [ ] for brush radius" :
      b.sketching ? (tool==="room" || tool==="floor" ? "Trace the perimeter · Release to close" :
        tool==="path" ? "Draw a path · Select to reshape" : "Sweep a curve · Select to reshape") :
      tool === "select" && b.handles.clipping ? "Drag a coral corner to clip · Esc cancels" :
      tool === "select" && !drawing && b.nothingLeft ? "What you chose is gone · Press a wall or the room to choose it" :
      tool === "select" && !drawing && b.wallTarget && b.wallTarget.index === b.pick?.index && b.selectedBlock?.type === "room" ?
        b.selectedBlock.gone?.includes(b.wallTarget.wall) ? "This wall is gone · Undo restores it · Surfaces → Openings to rebuild" :
        b.wallTarget.cut < 0 ? "Delete takes only this wall · Press it again for the whole room" : "Surfaces → Openings to adjust this wall" :
      tool === "select" && b.selectedBlock?.sketch ? (b.selectedBlock.sketch.width || b.selectedBlock.type==="wall" ? "Drag gold points to reshape · Mint sets the height" : "Gold moves corners · Blue pulls edges · Mint sets the height") :
      tool === "select" && b.selectedBlock ? (drawing ? "Release to set · Esc cancels" :
        f.handles.usable==="scale" ? "Gold pulls a side · Mint sets the height · The cube scales it all" : f.handles.usable==="rotate" ? "Drag the ring to turn · Shift for single degrees" :
        "Drag it, or an arrow · Shift for fine steps") :
      tool === "select" ? (chosenModel(f) ? "Move this copy · " + (touch ? "Edit copy" : "Double-click") + " opens Studio · " + copyScope(f) : b.pick || b.selectedCopy ? "Drag a widget · Shift for fine steps" : "Pick a piece, a light or a model.") :
      tool === "water" ? "Tap a lake, a river or the sea to give it settings of its own" :
      tool === "light" ? "Tap a surface to place a light." :
      tool === "room" && b.selectedBlock && !b.drawing ? "Turn the door or drag another room." :
      tool === "room" ? (b.drawing ? "Release to build." : "Drag 3 × 3 m or more. " +
        (b.door === "Auto" ? "Doors face a nearby floor." : "Door locked to " + b.door + ".")) :
      tool === "wall" && b.free ? "Drag a wall in any direction." :
      tool === "floor" || tool === "wall" ? "Drag on a surface. Release to build." :
      f.shaping && !f.spherical && f.curve === "level" ? "Drag to level at the first point’s height" :
      tool !== "off" ? (f.view.active ? "Drag to sculpt · Shift + wheel for size · Space + drag to pan" : "Drag to sculpt. Scroll for radius.") :
      f.displays.interactive && !f.playing ? touch?"Explore to test switches · Tap to use":"Explore (F2) to test switches · "+(f.displays.inputs.desktop??"E / F")+" or click to use" : f.view.active && touch ? "Drag to move · Pinch to zoom · Twist to turn" : f.view.active ? "Pan · Wheel or pinch to zoom · Right drag to orbit · Double-click to walk" : f.exploring?"Space to jump · Use or tap people and doors":touch?"Drag to look · Tap to select":f.brisk?"Drag to look · WASD to walk · Shift to sprint · Ctrl or C to crouch · Hold right mouse or Z to look closer":"Drag to look. WASD to walk.");
    const measure = spawn ? drawing ? f.arrival?.message : "Player spawn" : b.dimensions || (b.tool==="land"?b.layer==="river"&&b.riverMode==="rock"?"Rocks":b.layer==="river"&&b.riverMode==="layer"?"Layer · "+b.radius/500+" m wide":b.roadActive?"Road · "+b.radius/500+" m wide":b.layer+" · "+b.radius/1000+" m":b.tool==="plant"?(isSlot(b.seed)?b.selectedPlant?.form?treeName(b.seed,b.selectedPlant.form):named(b.seed,b.state.paint?.garden):b.seed)+" · "+b.plantRadius/1000+" m"+(b.seed==="erase"?"":" · "+b.plantScale+"%"):f.mode === "off" ? b.building ? gridName(b) : b.free ? "Free" : "Snap " + b.snap / 1000 + " m" : (f.shaping&&f.form?f.form+" · ":"Radius ") + f.radiusM + " m");
    const info = f.bench?.active ? "Studio · " + selectionSize : f.team?.summary || (f.exploring ? "Explore" : (f.view.active ? "1∶" + Math.round(1 / scale) + " · " : "") + measure);
    if (metrics.textContent !== info) metrics.textContent = info;
    const importedHint = f.bench?.active && f.bench.importedHistory?.editHint;
    const cue = importedHint || (drawing && b.alignment.label ? b.alignment.label + (b.alignment.mode==="Magnet" ? " · Aligned" : " · Guide") : help);
    const steers = f.steering.kept;
    const shownCue = steers ? steerWords[steers] + " · Esc when done" : touch ? fingerWords(cue) : cue;
    if (hint.textContent !== shownCue) hint.textContent = shownCue;
  };
}
