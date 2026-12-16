import {inspector as makeInspector} from "./inspector.js";
import { worldPanel } from "./world-panel.js";
import { connection } from "./voxel/architecture.js";
import { faces } from "./voxel/studio.js";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Tool } from "./blockout.js";

// Shortcuts to the same tools as the wrist menu. Keep the arch and the visitor's shortcuts available.
export function toolbar(kit: WorldKit, f: Forge) {
  const c = kit.controls;
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Forge workspace");
  host.hidden = true;
  const sheet=makeInspector(kit,f,host);
  f.openInspector=()=>{
    if (kit.editorCovered?.()||document.pointerLockElement) kit.editMenu?.("forge");
    else sheet.open();
  };
  const worlds = worldPanel(kit, host);
  f.closeWorlds = worlds.dismiss;
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host { --ink:#edf2f7; --muted:#b7c6d6; --panel:#1b2530; --line:#405061; --active:#ffb45e;
      position:fixed;right:14px;top:76px;z-index:9;color:var(--ink);font:500 13px/1.35 system-ui,sans-serif;
      width:196px;max-height:calc(100dvh - 94px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;
      border:1px solid var(--line);background:var(--panel);box-shadow:0 5px 16px #0003;border-radius:12px;
      user-select:none;pointer-events:auto;box-sizing:border-box }
    :host([hidden]),[hidden]{display:none!important}
    .resume{display:flex;justify-content:center;gap:4px;margin:4px auto;width:fit-content;max-width:100%;
      padding:3px;background:var(--panel);border-radius:24px;flex-wrap:wrap}
    .resume button{min-height:44px;padding:0 9px;justify-content:center;border-radius:22px}
    .resume button:first-child{background:var(--active);color:#14191f;font-weight:650}
    nav[aria-busy=true]{opacity:.6;cursor:progress}
    nav[aria-busy=true] button{cursor:progress}
    nav{display:grid;grid-template-columns:1fr 1fr;gap:3px;padding:6px}
    button{font:inherit;border:1px solid transparent;display:flex;align-items:center;gap:6px;white-space:nowrap;
      padding:0 6px;color:inherit;background:transparent;cursor:pointer;min-height:36px;touch-action:manipulation;border-radius:6px}
    button:hover,button:focus-visible{background:#354657;border-color:var(--muted)}
    button:focus-visible{outline:2px solid var(--active);outline-offset:-2px}
    button:disabled{opacity:.44;cursor:default}
    button[aria-pressed=true]{background:var(--active);color:#14191f;font-weight:650}
    button svg{height:17px;width:17px;flex-shrink:0;pointer-events:none}
    nav button{flex-shrink:0}
    :host([data-entity]) nav .other-tool,:host([data-entity]) nav hr:nth-of-type(2),:host([data-entity]) nav hr:nth-of-type(3){display:none}
    .inspector{display:flex;flex-direction:column;position:fixed;z-index:1;background:#1d302ffa;
      width:212px;max-width:calc(100vw - 24px);padding:9px 10px;color:#fcf7e9;border:1px solid #65857b;
      box-shadow:0 5px 20px #0003;border-radius:18px;box-sizing:border-box}
    .inspector header,.actions{display:flex;align-items:center;justify-content:space-between;gap:4px}
    .inspector header{font-weight:630;padding-left:5px}
    .inspector small{color:#adf1d4;margin:0 5px 8px;font-size:12px}
    .inspector small[data-invalid]{color:#ffb699}
    .inspector button{border-radius:12px;min-width:36px;justify-content:center;flex-direction:row;font-size:12px}
    .actions button{background:#314b47;min-height:36px;flex:1}
    .actions button.primary{flex:0 0 auto;min-width:104px;background:#f3c381;color:#192824;font-weight:650}
    .actions svg{width:15px}
    .actions .primary svg{display:none}
    .actions button:hover{box-shadow:inset 0 0 0 2px #c0e6da}
    .inspector button[disabled]{cursor:default}
    hr{grid-column:1/-1;width:100%;border:0;border-top:1px solid var(--line);margin:3px 0}
    output{display:block;background:#111923;padding:10px 12px;min-height:51px;font-size:12px;color:var(--muted)}
    strong{display:block;font:600 12px/1.5 ui-monospace,monospace;color:var(--active);margin-bottom:3px}
    :host(:not([data-explore])) .play-only{display:none}
    :host([data-explore]) nav{display:flex;justify-content:space-between}
    :host([data-explore]) .editing,:host([data-explore]) hr{display:none}
    /* Keep the middle of the scene and the Portal bar clear. Names stay
       visible; precise settings live on the inspector and wrist. */
    @media(min-width:941px) and (min-height:621px) {
      :host{--panel:#1d302f;--line:#506562;--ink:#fcf7e9;--muted:#dbdfd3;--active:#f3c381;
        right:50%;transform:translateX(50%);top:max(14px,env(safe-area-inset-top));width:max-content;max-width:calc(100vw - 164px);
        overflow:visible;border:none;box-shadow:none;background:transparent}
      nav{display:flex;align-items:center;justify-content:safe center;overflow-x:auto;scrollbar-width:thin;border:1px solid #536963;background:var(--panel);
        box-shadow:0 4px 12px #0002;border-radius:24px;gap:2px;padding:4px 8px}
      hr{height:26px;width:1px;border:0;background:var(--line);margin:0 3px}
      button{min-width:44px;padding:4px 5px;flex-direction:column;gap:2px;font-size:11px;border-radius:16px}
      button svg{height:18px;width:18px}
      button:hover,button:focus-visible{background:#435957}
      button[aria-pressed=true]{background:var(--active)}
      output{margin:5px auto 0;width:max-content;min-height:0;background:#1d302fea;border-radius:20px;
        padding:5px 14px;pointer-events:none}
      strong{display:inline;margin-right:8px;color:#a6efd0}
      :host([data-drawing]){pointer-events:none}
      :host([data-drawing]) nav{display:none}
    }
    @media(min-width:941px) and (max-width:1060px) and (min-height:621px){
      button{min-width:38px;font-size:10px;padding-inline:3px}
      hr{margin-inline:1px}
    }
    @media(max-width:940px),(max-height:620px){
      :host{top:12px;right:84px;width:auto;max-width:calc(100vw - 96px);max-height:calc(100dvh - 115px)}
      nav{display:flex;overflow:auto;scrollbar-width:thin}
      hr{width:1px;border:0;border-left:1px solid var(--line);flex:none}
      button{min-width:52px;min-height:45px;justify-content:center;flex-direction:column;gap:2px;font-size:11px}
      output{min-height:0;padding:5px 9px;font-size:11px} strong{display:inline;margin-right:7px}
    }
    @media(min-width:941px) and (min-height:621px){
      .inspector{position:absolute;left:calc(50% + var(--x));top:var(--y)}
    }
    @media(max-width:940px),(max-height:620px){
      .inspector{top:max(80px,calc(env(safe-area-inset-top) + 68px));left:50%;transform:translateX(-50%);width:280px}
      .inspector button{min-height:44px}
      .inspector .primary svg,.inspector>button svg{display:none}
      .inspector header button svg{display:block}
      :host([data-entity]) output{display:none}
    }
    @media(max-height:440px){
      .inspector{left:auto;right:10px;transform:none;width:212px;max-height:calc(100dvh - 92px);overflow:auto}
    }
    @media(max-height:440px){:host{top:10px;max-height:64px}output{display:none}}
  `;
  const nav = document.createElement("nav"),
    meter = document.createElement("output"),
    metrics = document.createElement("strong"), hint = document.createElement("span");
  meter.append(metrics, hint);
  meter.setAttribute("aria-live", "off");
  nav.setAttribute("aria-label", "Editing tools");
  const divide = () => nav.append(document.createElement("hr"));
  const states: (() => void)[] = [];
  function button(text: string, path: string, act: () => void, on?: () => boolean) {
    const el = document.createElement("button");
    el.type = "button";
    el.title = text;
    if (text !== "Worlds" && text !== "Explore") el.className = "editing";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.65");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("fill", "none");
    const shape = document.createElementNS(svg.namespaceURI, "path");
    shape.setAttribute("d", path);
    svg.append(shape);
    el.append(svg, text);
    svg.setAttribute("aria-hidden", "true");
    el.onclick = () => {
      if (f.transitioning) return;
      el.blur();
      act();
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
    f.panel = t === "light" ? "lighting" : "build";
    c.run("fg-" + f.panel + "-" + t);
  };
  button("Worlds", "M3 6h7l2 2h9v12H3zM3 11h18", () => worlds.open());
  const explore = button("Explore", "M12 2l8 19-8-4-8 4z", () => c.run("fg-explore"));
  const jump=button("Jump","M12 21V4m-7 7 7-7 7 7",()=>c.run("jump"));
  jump.className="play-only";
  explore.title = "Switch between editing and exploring (F2)";
  divide();
  button("Comments", "M4 4h16v12H9l-5 5zM8 8h8M8 12h5", () => {
    c.run("fg-tab-comments");
    sheet.open();
  }, () => f.pen.enabled);
  button("HUD", "M3 4h18v14H3zM7 8h6M7 11h4M16 14h2", () => { c.run("fg-tab-hud"); sheet.open(); });
  button("Editor", "M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M9 15v6", () => sheet.open());
  button(
    "Select",
    "M5 3l14 10-7 1-4 7z",
    () => tool("select"),
    () => f.blockout.tool === "select",
  );
  divide();
  const raise = button("Raise", "M2 19h20M6 15l6-10 6 10M12 5v11", () => { f.panel = "terrain"; c.run("forge-add"); }, () => f.mode === "add");
  const nature=button("Nature","M12 2Q3 12 5 17a8 8 0 0 0 14-3Q18 9 12 2M8 15q1 4 5 4",()=>{
    c.run("fg-tab-nature");sheet.open();
  },()=>f.panel==="nature");
  nature.title="Water, wind, forests and ground textures";
  const smooth=button("Smooth","M2 14q4-9 9-3t11-3M2 19h20",()=>{f.panel="terrain";c.run("fg-smooth");},()=>f.mode==="smooth");
  const erode = button("Erode","M2 9l7-6 6 6 4-3 3 3M2 14q5-6 10-2t10 0M2 19q5-6 10-2t10 0", () => {
    f.panel = "terrain";
    c.run("fg-erode");
  }, () => f.mode === "erode");
  const pattern = button("Runoff","M5 3c10 4-7 11 2 18M15 3c10 4-7 11 2 18", () => c.run("fg-pattern"));
  pattern.title = "Switch between runoff channels and rock strata";
  const strength = button("Medium","M4 20v-5m8 5V9m8 11V3", () => c.run("fg-strength"));
  strength.title = "Cycle erosion strength";
  const plants=button("Plant","M12 21V9m0 5C5 15 3 11 3 6c6 0 9 3 9 8zm0-4c0-5 3-8 9-8 0 6-3 8-9 8",()=>{
    const b=f.blockout;
    f.panel="terrain";
    const next=b.tool!=="plant"?"oak":b.seed==="oak"?"pine":b.seed==="pine"?"grass":b.seed==="grass"?"erase":b.seed==="erase"?"fern":"oak";
    c.run("fg-plant-"+next);
  },()=>f.blockout.tool==="plant");
  plants.title="Cycle oak, pine, grass, erase and fern";
  const dig = button("Dig", "M2 6h5l5 12 5-12h5M12 3v10", () => { f.panel = "terrain"; c.run("forge-dig"); }, () => f.mode === "dig");
  divide();
  button(
    "Wall",
    "M4 6l13-3 3 2v14l-3 2-13-3zM17 3v18M4 12h13",
    () => tool("wall"),
    () => f.blockout.tool === "wall",
  );
  button(
    "Room",
    "M9 20H4V4h16v16h-5M4 10h7V4",
    () => tool("room"),
    () => f.blockout.tool === "room",
  );
  button(
    "Floor",
    "M2 12l10-6 10 6-10 6zM2 12v3l10 6 10-6v-3",
    () => tool("floor"),
    () => f.blockout.tool === "floor",
  );
  button("Path","M3 21c-1-9 16-3 14-10C16 7 5 8 9 3M9 21c-1-5 14-3 12-11C20 5 10 6 14 3",
    () => tool("path"), () => f.blockout.tool==="path");
  const trace = button("Trace","M3 18Q5 3 12 12T21 6M3 18h.1M21 6h.1",
    () => c.run("fg-trace"), () => f.blockout.tracing);
  trace.title="Trace a curve or a closed floor plan";
  const hints = button("Hints","M3 16L16 3M5 4h4v4H5zM16 15h4v4h-4z",
    () => c.run("fg-align"),()=>f.blockout.alignment.mode==="Magnet");
  hints.title="Cycle alignment suggestions, magnetic joins and off";
  const signage=button("Signs","M3 4h18v13H3zM12 17v5M7 8h10M12 8v5",()=>{
    f.panel="entities";
    if(f.blockout.tool!=="sign")c.run("fg-sign");
    sheet.open();
  },()=>f.blockout.tool==="sign");
  signage.title="Signs, screens and buttons";
  const volume=button("Volumes","M3 7l9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10",()=>{
    f.panel="entities";
    if(f.blockout.tool!=="zone")c.run("fg-zones");
    sheet.open();
  },()=>f.blockout.tool==="zone");
  volume.title="Invisible boundaries, audio, triggers and level doors";
  const entities = button("Entities","M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM4 11h16m-8 0v5m-5 6 5-6 5 6",
    ()=>{f.panel="entities"; c.run("fg-spawn");},()=>f.blockout.tool==="spawn");
  entities.title="Place the main entrance and check multiplayer arrival";
  const left=button("Left","M4 11a8 8 0 1 1 3 8M4 4v7h7",()=>c.run("fg-spawn-left"));
  const right=button("Right","M20 11a8 8 0 1 0-3 8m3-15v7h-7",()=>c.run("fg-spawn-right"));
  const test=button("Test arrival","M6 3l14 9-14 9z",()=>c.run("fg-spawn-test"));
  const reset=button("Restore","M4 11a8 8 0 1 1 3 8M4 4v7h7M12 7v6h4",()=>c.run("fg-spawn-reset"));
  reset.title="Restore default entrance";
  const dismiss=button("Close inspector","M5 5l14 14M19 5 5 19",()=>c.run("fg-release"));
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
  left.title="Turn left 15°";
  right.title="Turn right 15°";
  left.setAttribute("aria-label","Left");
  right.setAttribute("aria-label","Right");
  left.lastChild!.remove();
  right.lastChild!.remove();
  actions.append(left,test,right);
  inspector.append(title,status,actions,reset);
  const light = button(
    "Light",
    "M9 18h6v-3a7 7 0 1 0-6 0zM10 21h4",
    () => tool("light"),
    () => f.blockout.tool === "light",
  );
  divide();
  const view = button(
    "View",
    "M2 12Q12-2 22 12 12 26 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    () => c.run("forge-view"),
  );
  const tilt=button("Tilt","M3 15l8-10 10 4-8 10z",()=>f.tiltView(),()=>f.view.inclination>.5);
  const walk = button(
    "Walk",
    "M12 22Q-2 3 12 3t0 19M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    () => c.run("forge-walk"),
    () => f.view.landing,
  );
  const align = button("Snap","M4 4h16v16H4zM4 12h16M12 4v16", () => {
    f.blockout.free = !f.blockout.free;
    c.add();
  }, () => !f.blockout.free);
  align.title = "Toggle snapping and free placement (G)";
  const connect = button("Connect","M3 4h8v5m0 6v5H3zm18 0h-8v-5m0-6V4h8zM5 12h14", () => {
    f.panel = "build";
    if (singleJoin >= 0) c.run("fg-join-" + singleJoin);
  });
  const kits = button("Kits","M3 7l9-4 9 4-9 5zM3 12l9 5 9-5M3 17l9 5 9-5", () => {
    c.run("fg-tab-kits");
    sheet.open();
  });
  let singleJoin = -1;
  const inside = button("Inside", "M3 11l9-7 9 7M5 12v8h14v-8M10 20v-6h4v6", () => {
    f.panel = "build";
    c.run("fg-cutaway");
  });
  const turn = button("Turn", "M4 18V5h11v13M9 18h12l-4-4m4 4-4 4", () => c.run("fg-turn"));
  turn.title = "Rotate the selected room’s doorway";
  const release = button("Clear", "M5 5l14 14M19 5L5 19", () => c.run("fg-release"));
  release.title = "Put the tool away (Escape)";
  const guide = button("XYZ", "M8 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4M8 8v7l-3 6M8 15l3 6M3 13l5-4 5 4M18 4v13h5M18 17l-4 4", () => c.run("forge-reference"), () => f.showScale);
  guide.title="Toggle 1.8 m scale figure and XYZ axes";
  const fit = button("Fit", "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6", () => c.run("forge-fit"));
  divide();
  const undo = button("Undo", "M4 10h10a5 5 0 0 1 0 10H9M10 4l-6 6 6 6", () => c.run("forge-undo"));
  const redo = button("Redo", "M20 10H10a5 5 0 0 0 0 10h5M14 4l6 6-6 6", () => c.run("forge-redo"));
  const label = (el: HTMLButtonElement, text: string) => {
    if (el.lastChild!.textContent !== text) el.lastChild!.textContent = text;
  };
  for(const el of nav.querySelectorAll("button")){
    if(["Select","Nature","Wall","Room","Path","Floor","Light"].includes(el.textContent??""))el.classList.add("other-tool");
  }
  const resume = document.createElement("div");
  resume.className = "resume";
  resume.hidden = true;
  for (const [id, text] of [["fg-continue", "Continue your world"], ["fg-blank", "Start new"]]) {
    const choice = document.createElement("button");
    choice.textContent = text;
    choice.onclick = () => c.run(id);
    resume.append(choice);
  }
  shadow.append(style, resume, nav, meter, inspector);
  const wide=matchMedia("(min-width:941px) and (min-height:621px)");
  let lastX=NaN,lastY=NaN;
  const positionInspector=()=>{
    const anchor=f.inspectorAnchor();
    const half=innerWidth/2;
    const x=anchor?Math.round(anchor.x*half):half;
    const gap=Math.min(half-232,Math.max(60,Math.round(f.group.scale.x*innerHeight*1.3)));
    const dx=x+gap+224<half?x+gap:x-gap-212;
    const dy=anchor?Math.round((1-anchor.y)*innerHeight/2)-75:120;
    const nextX=Math.max(12-half,Math.min(half-224,dx)),nextY=Math.max(106,Math.min(innerHeight-202,dy));
    if(nextX!==lastX)inspector.style.setProperty("--x",(lastX=nextX)+"px");
    if(nextY!==lastY)inspector.style.setProperty("--y",(lastY=nextY)+"px");
  };
  document.body.append(host);
  let busy = false;
  let dirty = true, scale = 0, drawing = false, lastUndo = false, lastRedo = false;
  let previousArrival = f.arrival;
  c.subscribe(() => { dirty = true; });
  return () => {
    const covered = !!kit.editorCovered?.() || !!document.pointerLockElement;
    const hidden = worlds.update(covered) || sheet.update(covered) || covered;
    if (host.hidden !== hidden) { host.hidden = hidden; dirty = true; }
    if (hidden) return;
    const showOffer = !!f.startOffer?.visible();
    if (resume.hidden === showOffer) resume.hidden = !showOffer;
    if (busy !== f.transitioning) {
      busy = f.transitioning;
      nav.setAttribute("aria-busy", String(busy));
      nav.setAttribute("aria-disabled", String(busy));
      dirty = true;
    }
    const b = f.blockout;
    if (previousArrival !== f.arrival) {
      previousArrival = f.arrival;
      dirty = true;
    }
    if (b.tool==="spawn" && !b.drawing && wide.matches) positionInspector();
    if (!(dirty || b.drawing || drawing || lastUndo !== f.canUndo || lastRedo !== f.canRedo || scale !== f.group.scale.x)) return;
    dirty = false;
    drawing = b.drawing;
    host.toggleAttribute("data-drawing", drawing);
    const room = b.tool === "select" && b.selectedBlock?.type === "room";
    const drawingTool=b.tool==="wall" || b.tool==="room" || b.tool==="floor";
    plants.hidden=!!b.tool && b.tool!=="plant";
    label(plants,b.tool==="plant"?({oak:"Oak",pine:"Pine",grass:"Grass",fern:"Fern",erase:"Erase"})[b.seed]:"Plant");
    trace.hidden=!drawingTool;
    hints.hidden=!drawingTool && b.tool!=="path" && !b.selectedBlock?.sketch;
    label(hints,b.alignment.mode==="Off"?"No hints":b.alignment.mode);
    const spawn=b.tool==="spawn";
    host.toggleAttribute("data-entity",spawn);
    inspector.hidden=!spawn||drawing;
    if(spawn){
      const text=(b.state.entities?.[0]?.yaw??0)+"° · "+(f.arrival?.message??"Checking…");
      if(status.textContent!==text)status.textContent=text;
      status.toggleAttribute("data-invalid",!f.arrival?.ok);
      test.disabled=!f.arrival?.ok||!!f.team?.active;
    }
    reset.hidden=!spawn||!b.state.entities;
    light.hidden=spawn || !!room || drawingTool || b.tool==="path";
    const joins = room && !b.selectedBlock?.sketch && !drawing ? faces.map((_,i) => i).filter(i =>
      connection(b.state,b.pick!.index,faces[i])?.target !== undefined) : [];
    align.hidden = !b.tool || b.tool === "light" || b.tool==="plant" || b.tool==="land";
    label(align, b.free ? "Free" : "Snap");
    singleJoin = joins.length === 1 ? joins[0] : -1;
    connect.hidden = singleJoin === -1;
    kits.hidden = !room;
    pattern.hidden = f.mode !== "erode";
    strength.hidden = f.mode !== "erode" && f.mode !== "smooth";
    label(pattern, f.pattern === "runoff" ? "Runoff" : "Strata");
    label(strength, f.intensity);
    smooth.hidden = raise.hidden = erode.hidden = dig.hidden = !!b.tool && b.tool !== "light";
    inside.hidden = !f.view.active || !b.hasRoof;
    label(inside, b.roofs.cutaway ? "Roofs" : "Inside");
    turn.hidden = b.selectedBlock?.type !== "room";
    scale = f.group.scale.x;
    lastUndo = f.canUndo;
    lastRedo = f.canRedo;
    host.toggleAttribute("data-explore", f.exploring);
    label(explore, f.exploring ? "Edit" : "Explore");
    label(view, f.view.active ? "Ground" : "Overview");
    label(release, f.view.active ? "Pan" : "Clear");
    const overview = f.view.active;
    if (walk.hidden !== !overview) walk.hidden = tilt.hidden = fit.hidden = guide.hidden = !overview;
    const idle = !f.editing && !f.view.landing;
    if (release.disabled !== idle) release.disabled = idle;
    if (undo.disabled === lastUndo) undo.disabled = !lastUndo;
    if (redo.disabled === lastRedo) redo.disabled = !lastRedo;
    refresh();
    const tool = b.tool ?? f.mode;
    const help = busy ? "Updating view…" : f.exploring ? "Edit or F2 to return." :
      f.pen.enabled ? "Tap to pin · Drag to draw · Comments to add text" :
      f.view.landing ? "Choose open ground to walk there." :
      tool==="zone" ? "Drag a box · Volumes to adjust type, sound or destination" : tool==="sign" ? "Tap a surface to place · Signs for properties" : tool==="spawn" ? (drawing?"Release to place · Esc cancels":"Tap or drag to move · Crosses need space") :
      tool==="smooth" ? "Brush over bumps and seams · Repeat for a softer slope" :
      tool==="land" ? (b.layer==="river"?"Drag downhill · Trace over a ledge to make a waterfall":b.layer==="forest"?"Tap for a grove or drag for a forest · Nature for size":"Drag to paint · Nature for settings") :
      tool==="erode" ? "Drag to weather · Repeat to deepen · Terrain → Natural ground for full coverage" :
      tool==="plant" ? "Drag on ground · Tap the plant icon to cycle oak, pine, grass and erase" :
      b.sketching ? (tool==="room" || tool==="floor" ? "Trace the perimeter · Release to close" :
        tool==="path" ? "Draw a path · Select to reshape" : "Sweep a curve · Select to reshape") :
      tool === "select" && b.selectedBlock?.sketch ? "Drag gold points to reshape · Mint lifts · Violet rotates" :
      tool === "select" && b.selectedBlock ? (drawing ? "Release to set · Esc cancels" :
        "Drag to move · Gold resizes · Mint lifts · " + (b.state.joints?.some(p => p.includes(b.pick!.index)) ? "Editor turns group" : "Violet rotates")) :
      tool === "select" ? (b.pick ? "Editor opens selection properties." : "Pick a brush or a light.") :
      tool === "light" ? "Tap a surface to place a light." :
      tool === "room" && b.selectedBlock && !b.drawing ? "Turn the door or drag another room." :
      tool === "room" ? (b.drawing ? "Release to build." : "Drag 3 × 3 m or more. " +
        (b.door === "Auto" ? "Doors face a nearby floor." : "Door locked to " + b.door + ".")) :
      tool === "wall" && b.free ? "Drag a wall in any direction." :
      tool === "floor" || tool === "wall" ? "Drag on a surface. Release to build." :
      tool !== "off" ? (f.view.active ? "Drag to sculpt. Scroll to zoom." : "Drag to sculpt. Scroll for radius.") :
      f.view.active ? "Pan · Wheel or pinch to zoom · Right drag to orbit · Double-click to walk" : f.exploring?"Space to jump · Use or tap people and doors":"Drag to look. WASD to walk.";
    const measure = spawn ? drawing ? f.arrival?.message : "Player spawn" : b.dimensions || (b.tool==="land"?b.layer+" · "+b.radius/1000+" m":b.tool==="plant"?b.plantScale+"%":f.mode === "off" ? b.free ? "Free" : "Snap " + b.snap / 1000 + " m" : "Radius " + f.radiusM + " m");
    const info = f.team?.summary || (f.exploring ? "Explore" : (f.view.active ? "1∶" + Math.round(1 / scale) + " · " : "") + measure);
    if (metrics.textContent !== info) metrics.textContent = info;
    const cue = drawing && b.alignment.label ? b.alignment.label + (b.alignment.mode==="Magnet" ? " · Aligned" : " · Guide") : help;
    if (hint.textContent !== cue) hint.textContent = cue;
  };
}
