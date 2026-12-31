import { grip } from "./story-grip.js";
import { keepWorldTarget, worldTransform } from "./ux-precision.js";
import { buildEnabled, drawsPieces } from "./build-mode.js";
import { uxFixes } from "./ux-fixes.js";
import { landscapeWriter } from "./landscape-writer.js";
import { panelLayout } from "./panel-layout.js";
import { notesAbove } from "./full-panel.js";
import {plantStyle,layoutPlants} from "./plant-panel.js";
import { studioPanel, studioGroups, studioButton, studioStyle, studioJump } from "./studio-panel.js";
import { buildPanel, buildStyle } from "./build-panel.js";
import { keepsKeys } from "./list-keys.js";
import { piecePanel, pieceStyle } from "./piece-panel.js";
import { foldHeadings } from "./full-panel.js";
import { draggingElevation, elevationRow } from "./elevation-controls.js";
import { heldPress } from "./held-press.js";
import { previewSky } from "./sky-controls.js";
import { isExactRow, showing, sliderRow, sliderStep, sliderStyle } from "./slider-steps.js";
import { materialStyles, organizeMaterial } from "./material-panel.js";
import { palettes, clockStops, skyGroup, skyGroups, riverChoice, riverSetting, riverGroup, pondSetting, pondGroup, type Focus } from "./workspace.js";
import { influence } from "./voxel/field.js";
import type { Voice } from "nswp-sdk/three";
import { commentVoice } from "./comment-voice.js";
import { commentLook, kitColours } from "./comment-look.js";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";

const radiusEntry = /^fg-range-(land|sculpt)-entry$/;

// Same registered actions as the wrist. Account, files and travel stay in the kit.
export function inspector(kit: WorldKit, f: Forge, workspace: HTMLElement, wide: MediaQueryList) {
  const c = kit.controls;
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Forge inspector");
  host.hidden = true;
  let focus:Focus|undefined;
  let contextual = false;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
 :host{position:fixed;top:max(16px,env(safe-area-inset-top));right:max(78px,env(safe-area-inset-right));bottom:max(24px,env(safe-area-inset-bottom));z-index:11;display:flex;flex-direction:column;width:min(344px,calc(100vw - 100px));max-height:fit-content;background:#202020fa;border-radius:22px;border:1px solid #494949;box-shadow:0 10px 34px #00000044;color:#f4f4f4;font:500 14px/1.4 system-ui;overflow:hidden}
 :host([hidden]){display:none}
 footer:empty{display:none}
 footer{display:flex;gap:6px;padding:8px 10px;border-top:1px solid #464646}
 footer button{flex:1;text-align:center}
 footer button:disabled{opacity:.4;cursor:default}
 footer button[data-tone=primary]{background:#6ae5cc;color:#122723;font-weight:600}
 :host([data-dialogue]) nav{display:none}
 :host([data-dialogue]) main>button[data-id^=fg-hud-talk-node-]{position:relative;width:calc(100% - 19px);margin:7px 0 7px 19px;padding:8px 10px}
 :host([data-dialogue]) main>button[data-id^=fg-hud-talk-node-]::before{content:"";position:absolute;left:-13px;top:calc(50% - 3px);width:6px;height:6px;border-radius:50%;background:#ddd;box-shadow:0 0 0 3px #202020}
 :host([data-dialogue]) main>button[data-id^=fg-hud-talk-node-]::after{content:"";position:absolute;left:-11px;top:calc(50% + 7px);height:calc(100% - 5px);border-left:1px solid #767676}
 :host([data-dialogue]) main>button[data-id^=fg-hud-talk-node-]:not(:has(+button[data-id^=fg-hud-talk-node-]))::after{display:none}
 :host([data-dialogue]) main>button[data-id^=fg-hud-talk-node-] span{display:block;color:#ccc;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
 :host([data-dialogue]) main>button[data-id^=fg-hud-talk-node-] strong{font-size:13px;font-weight:650}
 :host([data-dialogue]) main>button[data-id^=fg-hud-talk-node-] strong::after{content:"›";float:right}
 :host([data-dialogue]) main>button[data-id=fg-hud-talk-back]{position:sticky;top:0;z-index:1;background:#292929;box-shadow:0 -9px 0 3px #202020}
 :host([data-dialogue]) main>button[data-id=fg-hud-talk-back]:hover{background:#444}
 header{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid #444444}
 b{color:#dddddd;font:700 12px ui-monospace,monospace;letter-spacing:.18em}
 strong{font-weight:560;flex:1;text-transform:capitalize}
 main{padding:10px;overflow-y:auto;overscroll-behavior:contain;scrollbar-color:#666666 transparent;scrollbar-width:thin}
 button,input{font:inherit;color:inherit;background:#323232;border:1px solid transparent;padding:9px 12px;border-radius:11px;text-align:left;cursor:pointer;overflow-wrap:anywhere}
 button{min-height:40px}button:hover{background:#444444;color:#fff}
 button:focus-visible,input:focus-visible{outline:2px solid #ffffff}
 nav{display:flex;flex-wrap:wrap;gap:5px;padding-bottom:10px}
 nav button{font-size:12px;min-height:32px;padding:6px 10px}
 main>button,form{display:block;width:100%;margin:4px 0}
 p,label{display:block;margin:5px 6px 10px;color:#cccccc;font-size:13px;overflow-wrap:anywhere}
 label{margin-bottom:4px}
 form{padding-top:7px}
 input{width:calc(100% - 46px);background:#171717;box-sizing:border-box;cursor:text}
 input[data-id=fg-day-time]{appearance:none;border:0;margin:2px 0 8px;padding:0;height:21px}
 input[data-id=fg-day-time]::-webkit-slider-thumb{appearance:none;width:14px;height:14px;background:#fff;border:2px solid #343434;border-radius:50%}
 input[data-id=fg-day-time]::-moz-range-thumb{width:12px;height:12px;background:#fff;border:2px solid #343434;border-radius:50%}
 form button{margin-left:4px}
 [aria-pressed=true],[aria-pressed=true]:hover{background:#eee;color:#161616}
 [data-tone=primary],[data-tone=primary]:hover{background:#eee;color:#181818}
 [data-tone=warn]{color:#fff;border:1px dashed #aaa}
 canvas{height:36px;width:36px;vertical-align:middle;margin-right:12px;border-radius:8px}
 :host([data-layers]) main>button[data-id=fg-mat-preview]{display:flex;align-items:center;background:#171717}
 :host([data-layers]) main>button[data-id^=fg-mat-l-pick-]{font-size:12px;line-height:1.25}
 @media(max-width:${uxFixes.open?940:780}px) and (min-height:501px){:host([data-layout]){top:179px}}
 @media(max-height:500px){:host([data-layout]){right:8px;top:6px;left:auto;bottom:8px;width:min(42vw,344px)}}
 @media(max-width:620px){:host{left:8px;right:auto;top:8px;bottom:clamp(12px,22vh,172px);width:calc(100vw - 86px)}button{min-height:44px}input{font-size:16px}}
 @media ${wide.media}{
   :host{bottom:120px;height:fit-content;border-radius:10px;font-size:13px;background:#202020;box-shadow:0 3px 10px #0002}
   header{padding:6px 8px 6px 14px;gap:8px}header b{display:none}header strong{font-size:14px;font-weight:620}header button{min-height:28px}
   main{padding:6px 10px 10px}
   nav{gap:4px}nav button{min-height:28px;font-size:11px;padding:4px 7px}
   main>button,form{margin:3px 0}
   button,input{min-height:35px;padding:7px 9px;border-radius:6px}
   p,label{font-size:12px}p{line-height:1.5}
   main h3{font-size:10px;text-transform:uppercase;letter-spacing:.12em;color:#bbb;
     padding:12px 3px 4px;margin:10px 0 3px;border-top:1px solid #444}
   main h3:first-of-type{margin-top:0;border:0;padding-top:4px}
   form button{padding-inline:6px}
   main button:is([data-id^=fg-fx-tab-],[data-id^=fg-fx-new-]){display:inline-block;vertical-align:middle;width:48%;margin:2px 1%;padding:6px;text-align:center}
   main button:is([data-id^=fg-plant-group],[data-id^=fg-plant-area],[data-id^=fg-plant-style],[data-id^=fg-plant-section]){display:inline-block;width:48%;margin:2px 1%;padding:5px 2px;text-align:center;font-size:12px}
   main button[data-id^=fg-plant-season-]{display:inline-flex;align-items:center;justify-content:center;width:48%;margin:2px 1%;padding:6px 2px;font-size:12px}
   main button[data-id^=fg-plant-group],main button[data-id^=fg-plant-filter],main button[data-id^=fg-plant-library]{display:inline-block;width:32%;margin:2px .66%;padding:6px 1px;text-align:center;font-size:12px;vertical-align:middle}
   main input[type=range]{padding:0;min-height:18px}
   .profile{margin:5px 0 8px}
   .profile svg{display:block;background:#181818;border-radius:5px;width:100%;height:48px}
   .profile label{margin:5px 1px 0;display:flex;justify-content:space-between}
   .profile output{font-variant-numeric:tabular-nums;color:#fff}
   .profile input{display:block;width:100%;padding:0;min-height:18px;accent-color:#eee;cursor:ew-resize;margin:0}
   @media(max-height:680px){
     header{padding:6px 10px}
     main{padding:5px 9px 7px}
     main h3{margin:6px 0 2px;padding:7px 3px 3px}
     button,input{min-height:30px;padding:5px 8px}
   }
 }
 `;
  style.textContent += materialStyles + commentLook + plantStyle + buildStyle + studioStyle + panelLayout + sliderStyle + pieceStyle;
  const header = document.createElement("header"),
    brand = document.createElement("b"),
    heading = document.createElement("strong"),
    close = document.createElement("button"),
    main = document.createElement("main"),
    footer = document.createElement("footer");
  brand.textContent = "FORGE";
  close.textContent = "Done";
  close.setAttribute("aria-label", "Close");
  header.append(brand, heading, close);
  const jump = studioJump(main,close);
  root.append(style, header, main, footer);
  document.body.append(host);
  notesAbove(host, "top");
  // Reserve only the room occupied by live feedback. Keep messages readable
  // without covering the last row of plants or the material controls.
  const messages=document.querySelector("nswp-hud")?.shadowRoot?.querySelector(".says");
  if(messages)new ResizeObserver(([entry])=>{
    const height=entry.borderBoxSize[0].blockSize;
    host.style.setProperty("--notice-space",height ? (height+12)+"px" : "0px");
  }).observe(messages,{box:"border-box"});
  // On flat screens recognition only fills the editable field. Save is a separate press.
  let voice: Voice | undefined;
  let spokenFor: string | undefined;
  let notice="";
  function stopVoice(){
    spokenFor=undefined;
    notice="";
    voice?.cancel();
  }
  function dictate(){
    const target=main.querySelector<HTMLInputElement>("#fg-comment-save");
    if (!target || !voice || !f.pen.current()) return;
    const note=f.pen.book?.draft;
    if(!note)return;
    const focus=note.id;
    spokenFor=focus;
    const valid=()=>spokenFor===focus && !document.hidden && !host.hidden && f.pen.current() && f.pen.book?.draft===note;
    const setNotice=(message:string)=>{
      if(!valid()) return;
      notice=message;
      c.add();
    };
    try {
      voice.toggle({
        onText(text){
          const field=main.querySelector<HTMLInputElement>("#fg-comment-save");
          if(!valid() || !field)return;
          const next=(field.value+" "+text).trim();
          if(next.length>500){ c.say("Dictation too long. Shorten the note and try again."); return; }
          field.value=next;
        },
        say:setNotice,
      });
    }catch{stopVoice();c.say("Microphone unavailable. Type instead.");}
  }
  let previewingSky = false;
  function restoreSky() {
    if (!previewingSky) return;
    previewingSky = false;
    const b = f.blockout;
    b.atmosphere.apply(b.skyState, b.water.sky, b.water.sunlight);
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden){restoreSky();stopVoice();f.pen.reviews.cancelSend();}});
  window.addEventListener("pagehide",stopVoice);
  const fields = studioPanel(main, (id,value) => c.run(id,value), update, (words) => c.say(words));
  function dismiss() {
    if (uxFixes.open) f.previewEntrance(false);
    fields.stop();
    f.commentsBack = false;
    restoreSky();
    if(f.elevation.open)f.elevation.close();
    // With Build its own panel comes back, so that goes last.
    const studio=buildEnabled&&f.panel==="studio";
    if(!studio)f.closeStudio();
    f.materialsOpen=false;
    stopVoice();
    host.hidden = true;
    document.querySelector("nswp-hud")?.removeAttribute("data-forge-expanded");
    document.querySelector("nswp-hud")?.removeAttribute("data-forge-building");
    f.pen.reviews.cancelSend();
    workspace.hidden = !!kit.editorCovered?.() || !!document.pointerLockElement;
    if(studio)f.closeStudio();
  }
  // While a plant is shaped, Done goes back to the brush with that plant in hand.
  close.onclick = () => { if (host.dataset.plants && f.plantMenu?.leave()) update(); else dismiss(); };
  const text = (s: string) => {
    const p = document.createElement("p");
    p.textContent = s;
    main.append(p);
  };
  let materialsVisible=false;
  let dirty = true,
    previous = "";
  function profileEditor() {
    const box = document.createElement("div");
    box.className = "profile";
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 210 48");
    svg.setAttribute("aria-label","Brush falloff");
    const line = document.createElementNS("http://www.w3.org/2000/svg","path");
    line.setAttribute("stroke","#eee");
    line.setAttribute("fill","#ffffff18");
    svg.append(line);
    box.append(svg);
    const draw = (core:number) => {
      const points = [];
      for (let i=-100; i<=100; i+=2) {
        const w = influence(Math.abs(i)/100,core,f.curve);
        points.push((105+i)+","+(f.mode==="dig" && f.curve!=="level" ? 6+36*w : 42-36*w));
      }
      line.setAttribute("d","M"+points.join(" L"));
    };
    draw(f.profile.core);
    function slider(key:"core"|"height"|"noise"|"scale", name:string, min:number,max:number,step:number) {
      const input = document.createElement("input"), label=document.createElement("label");
      label.textContent=name;
      label.htmlFor=input.id=input.dataset.id="brush-"+key;
      input.type="range";
      input.min=String(min); input.max=String(max); input.step=String(step);
      input.value=String(f.profile[key]);
      input.setAttribute("aria-label",name);
      if (key==="core") input.addEventListener("input",()=>draw(input.valueAsNumber));
      input.onchange=()=>{
        f.profile[key]=input.valueAsNumber;
        f.note();
        c.add();
      };
      const row=sliderRow({label,range:input,name,
        show:v=>key==="scale" ? f.brushFeature(v)/1000+" m" : key==="height" ? v/1000+" m" : v+"%"});
      row.el.addEventListener("focusout",()=>queueMicrotask(update));
      box.append(row.el);
    }
    slider("core","Inner radius",0,85,5);
    if (f.mode!=="smooth" && f.curve!=="level") {
      slider("height",f.mode==="dig"?"Depth":"Height",10,f.heightLimit,10);
      slider("noise","Noise",0,100,5);
      slider("scale","Feature size",500,8000,250);
    }
    main.append(box);
  }
  /** Where a thing made in the Studio gets its name. */
  const nameField = () => main.querySelector<HTMLInputElement>('input[data-id="fg-studio-name"],input[data-id="fg-studio-import-name"]');
  let talkPage="";
  let shelf="",shelfScroll=0;
  main.addEventListener("scroll",()=>{
    if(host.dataset.plants==="library"&&shelf===previous)shelfScroll=main.scrollTop;
  });
  const panelKey=()=>(focus??"")+talkPage+f.panel+":"+f.mode+":"+f.blockout.tool+
    (f.panel==="studio" && f.bench?.importedHistory ? ":import" : "")+
    (f.blockout.tool==="land"&&f.blockout.layer==="river"?":"+f.blockout.riverMode:"")+(f.panel==="comments"?":"+f.pen.reviews.page+":"+f.pen.book?.draft?.id+(f.pen.choosing?":who":""):"");
  const build = buildPanel(f, host, main, heading, render, () => wide.matches), piece = piecePanel(kit, f, host);
  let dragging = false;
  function render() {
    // A row in somebody's hand stays there.
    if (dragging) return;
    fields.stop();
    restoreSky();
    const section = c.view().sections.find((s) => s.id === (focus==="Settings"?"world-settings":"forge"));
    if (!section) return;
    const topic = section.items.find(i=>i.id==="fg-hud-talk-back"||i.id==="fg-hud-message-back");
    talkPage = topic ? topic.label + ":" + section.items.find(i=>/^fg-hud-talk-(version|when)-/.test(i.id)&&i.on)?.id : "";
    const rows=section.items;
    const has=(key:string)=>rows.some(r=>r.id==="fg-plant-"+key);
    const plants=!focus&&f.panel==="terrain"&&has("open")&&(f.blockout.tool==="plant"||f.blockout.tool==="land"&&["forest","grow","shrink","clear"].includes(f.blockout.layer));
    const page=!plants?"":has("search")?"library":has("custom")?"forests":has("mix-add")?"mix":has("scope")&&!f.treePen?.enabled()?"shape":has("season-0")||has("wind-strength")?"season":"brush";
    if(page)host.dataset.plants=page;else delete host.dataset.plants;
    const panel = panelKey()+page+(plants?rows.filter(r=>/^fg-plant-(result-0$|section-|family-)/.test(r.id)&&(r.on||r.id.endsWith("result-0"))).map(r=>r.label).join():"");
    const composing=!!topic||section.items.some(i=>/^fg-hud-(radio-(back|discard)|rule-back)$/.test(i.id));
    host.toggleAttribute("data-dialogue",!!topic);
    if(spokenFor && (!f.pen.current() || f.pen.book?.draft?.id!==spokenFor || f.pen.selected))stopVoice();
    const browsing=section.items.some(i=>i.id==="fg-plant-search");
    const scroll = panel === previous && browsing===host.hasAttribute("data-catalog") ? main.scrollTop :
      page==="library"&&panel===shelf?shelfScroll:0;
    if(page==="library"&&shelf!==panel){shelf=panel;shelfScroll=0;}
    host.toggleAttribute("data-catalog",browsing);
    const samePanel = previous === panel;
    previous = panel;
    const key = keepsKeys(root.activeElement);
    const old = new Map([...main.querySelectorAll("input")].map((i) => [i.dataset.id!, i.value]));
    const saying = new Map([...main.querySelectorAll<HTMLInputElement>("input[data-about]")].map((i) => [i.dataset.about! + i.defaultValue, i.value]));
    const field = nameField(), typed = field && field.value !== field.defaultValue ? field.value : undefined;
    host.toggleAttribute("data-layout", !composing && f.panel==="hud" && !!f.blockout.state.game?.pieces.length);
    kitColours(host, f.panel === "comments", c.theme);
    heading.style.textTransform = "";
    heading.textContent =
      f.panel === "comments" && f.pen.reviews.open ? "Private reviews" :
      f.panel === "hud" ? "Game HUD" : f.panel === "visit" ? "Visit" : f.panel === "entities" && f.blockout.tool === "zone" ? "Volumes & doors" : f.panel;
    if(f.panel==="entities"&&f.blockout.tool==="logic")heading.textContent="Logic";
    if(f.panel==="entities"&&f.cast?.active)heading.textContent="Characters";
    const compact = plants || wide.matches && contextual;
    brand.textContent = compact ? "TOOL" : "FORGE";
    const current = f.blockout.tool ?? (f.mode === "add" ? "Raise" : f.mode);
    if (compact && current !== "off") heading.textContent =
      current==="land"&&f.panel==="terrain"?"Forest":current;
    if(page)heading.textContent=({library:"Plants",forests:"Forests",season:landscapeWriter.open?"Season & wind":"Wind",brush:"Plant",shape:"Shape plant",mix:"Forest mix"})[page]!;
    const tabs = document.createElement("nav");
    if(focus)heading.textContent=focus==="Nature"?"Wind":focus==="Sky"?"Sky & lighting":focus;
    tabs.hidden=!!focus || f.panel==="studio" || compact || f.panel==="comments";
    if(tabs.hidden)tabs.style.display="none";
    const workbench=focus==="Materials" && wide.matches;
    const shared=section.items.some(r=>r.id==="fg-mat-save");
    const materialKey=section.items.filter(i=>i.id.startsWith("fg-mat-")&&i.on).map(i=>i.id).join()+":"+shared+":"+section.items.find(r=>r.id==="fg-mat-slot")?.label;
    const scrollPanel=workbench&&samePanel&&main.dataset.channel===materialKey?main.querySelector(".properties")?.scrollTop??0:0;
    main.dataset.channel=materialKey;
    host.toggleAttribute("data-workbench",workbench);
    const expanded=workbench || (!!page && page!=="brush" && page!=="season");
    host.toggleAttribute("data-expanded",expanded);
    document.querySelector("nswp-hud")?.toggleAttribute("data-forge-expanded",expanded);
    if(workbench)heading.textContent="Material editor";
    if(topic)heading.textContent=topic.id==="fg-hud-message-back"?"Station responses":"Dialogue";
    main.replaceChildren(tabs);
    build.begin(focus, samePanel);
    // The Build tools have a panel of their own (piece-panel.ts). A room's pages keep their tabs on a phone.
    const made = composing || build.active && !build.side ? undefined : piece.at(focus);
    piece.mark(made, wide.matches);
    if (made) {
      heading.textContent = made.piece === "room" && f.blockout.floorName || piece.title(made);
      if (wide.matches) { tabs.hidden = true; tabs.style.display = "none"; }
      main.append(piece.top(made));
    }
    const pageStart = main.childNodes.length;
    document.querySelector("nswp-hud")?.toggleAttribute("data-forge-building",build.active && !host.hidden);
    close.textContent=focus==="Heightmap"?"Close":made?"×":"Done";
    footer.replaceChildren();
    if(focus==="Settings"){heading.textContent="World Settings";text(section.note);}
    if(focus==="Surfaces"&&!f.blockout.selectedBlock)text("Select a wall, floor, room or path to change its finish.");
    if (!made && !(f.panel==="entities"&&f.cast?.active) && !build.active && !composing && !focus && !compact && f.panel!=="studio" && !(f.panel === "visit" && f.exploring)) text(section.note);
    const studio = f.panel === "studio" && !focus;
    host.toggleAttribute("data-studio", studio);
    const draft = studio ? f.bench?.draft : undefined;
    const part = draft?.part.id, depth = draft?.selection.depth;
    const sameTarget = () => !host.hidden && f.panel === "studio" && draft?.part.id === part && draft?.selection.depth === depth;
    const buckets = new Map<string, typeof section.items>();
    if (!studio) for (const item of section.items) {
      const id = item.id;
      if (made && !(id.startsWith("fg-tab-") || made.piece === "shape" && id.startsWith("fg-shape-") || build.side && (build.page !== "Room" || /^fg-(room-|join-|turn$|cutaway$)/.test(id)))) continue;
      if(id==="fg-plant-open"||plants&&!/^fg-(plant-|range-plant|size-terrain)/.test(id))continue;
      if(f.panel==="entities"&&f.cast?.active&&!id.startsWith("fg-cast-"))continue;
      if(current==="logic"&&f.panel==="entities"&&!id.startsWith("fg-logic-"))continue;
      if(current==="effect"&&f.panel==="entities"&&!id.startsWith("fg-fx"))continue;
      if(!build.show(id) || (!build.active && focus && !palettes[focus].test(id)))continue;
      if(compact&&f.panel==="terrain"&&(current==="plant"||current==="land")&&!/^fg-(plant-|size-terrain|range-plant)/.test(id))continue;
      if(current==="plant"&&/^forge-(smaller|bigger)$/.test(id))continue;
      if(focus==="Surfaces"&&f.blockout.selectedBlock&&(id==="fg-finish"||id==="fg-surface"))continue;
      if(compact&&/^fg-(cladding|repaint)$/.test(id))continue;
      if(compact&&f.panel==="terrain"&&/^fg-(mat-|slope-|natural|rock-type|soil-type|cover-type|snow|damp)/.test(id))continue;
      if(f.panel==="studio" && !id.startsWith("fg-studio-")) continue;
      if (compact && id.startsWith("fg-elevation-")) continue;
      if (compact && id.startsWith("fg-sculpt-") && id !== "fg-sculpt-curve") continue;
      // The brush profile editor under the curve row already has these four.
      if (compact && f.panel === "terrain" && /^fg-tune-(core|height|noise|scale)$/.test(id)) continue;
      if (!plants && browsing && /^fg-(?:plant-(?:climate|wind-|season-|group-|pick|studio)|range-plant|size-terrain)/.test(id)) continue;
      if (isExactRow(id, item, parent => rows.find(row => row.id === parent)) || id.startsWith("fg-grip-")) continue;
      // Its own button stands beside Undo on every screen.
      if (id === "forge-delete" || /^fg-(build|lighting)-delete$/.test(id)) continue;
      if (wide.matches && /^(fg-explore|forge-(view|walk|reference|fit|undo|redo)|fg-newer|fg-continue.*|fg-blank)$/.test(id)) continue;
      if (compact && /^(fg-(tab-.+|build-(wall|room|floor|path|select)|lighting-(light|select)|release|smooth|erode|trace|align|free|turn|cutaway|strength|pattern)|forge-(add|dig))$/.test(id)) continue;
      if (compact && f.panel === "terrain" && id.startsWith("fg-plant-") && current !== "plant" && current!=="land") continue;
      if (compact && f.panel === "build" && (current === "path" || current === "floor") && id === "fg-height") continue;
      if (compact && ((!f.editing && !(uxFixes.open && f.panel==="entities")) || id === "forge-signs" || id === "fg-surface")) continue;
      if (compact && !focus && f.panel === "lighting" && palettes.Sky.test(id)) continue;
      const title = id.startsWith("fg-cast-pick-") ? "In this world" : id.startsWith("fg-cast-")||id.startsWith("fg-skin-") ? "" : focus === "Sky" ? skyGroup(id) : riverSetting(id) ? riverGroup : pondSetting(id) ? pondGroup : focus==="Water"&&id==="fg-water-depth"?"Brush": /^fg-(access|hud)-input-/.test(id) ? "Use controls" : focus ? (/^fg-road-/.test(id)?"Roads":/^fg-day-(weather-|amount|fog|sound|signal)/.test(id)?"Weather":/^fg-(wave-|water-depth)/.test(id)?"Waves & banks":/^fg-wind/.test(id)?"Wind":/^fg-(range-|width-|softness|accent)/.test(id)?"Brush":/^fg-(coat-|pin-tint)/.test(id)?"Selected finish":/^fg-mat-/.test(id)?"Material editor":focus==="Materials"?"Terrain rules":"") : !compact ? "" :
        /^fg-(angle|size-[wdh]|size$)/.test(id) ? "Transform" :
        /^fg-room-wall-/.test(id) ? "Walls & openings" :
        /^fg-(room-|join-|entrance)/.test(id) ? "Architecture" :
        /^(forge-(smaller|bigger)|fg-(range-|tune-resolution|forms?|sculpt-|preset|height|width|finish|snap|path-|size-terrain))/.test(id) ? "Brush" :
        /^fg-(coat-|mat-|cladding|repaint|pin-tint|surface|road-(walk-)?mat|paint-mat|water-mat)/.test(id) ? "Materials" :
        /^fg-(day-|sun|azimuth|fill|sky|elevation|scene)/.test(id) ? "Environment" :
        /^fg-plant-(group|garden|groves|wood-|fern-falls|ingredients|sow$|library|pick|ground)/.test(id) ? "Species" :
        /^fg-plant-(climate|season-|wind-)/.test(id) ? "Environment" :
        /^fg-plant-/.test(id) ? "Plants" : "Settings";
      if (!buckets.has(title)) buckets.set(title, []);
      buckets.get(title)!.push(item);
    }
    const materialOpen=section.items.some(r=>r.id==="fg-mat-slot");
    const order = focus==="Sky" ? skyGroups : focus==="Water" ? [riverGroup,pondGroup,"Brush","","Waves & banks"] : focus ? ["Roads","","Use controls","Selected finish","Brush","Waves & banks","Wind","Material editor","Terrain rules","Weather"] : f.panel==="studio" ? ["","Mesh","Hand grip","Placement","Transform","Files","Account"] : [...(materialOpen?["Materials"]:[]),"Species", "Transform", "Architecture", "Brush", "Plants", "Materials", "Settings", "Environment"];
    const grouped = studio ? studioGroups(section.items) : [...buckets].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
    for (const [title, items] of grouped) {
      if (title&&!plants) {
        const h = document.createElement("h3");
        h.textContent = title;
        main.append(h);
        if (studio && title === "Transform") {
          const help = document.createElement("p");
          help.className = "studio-help";
          help.textContent = "Drag ↔ or type a value. Shift for fine steps.";
          main.append(help);
        }
      }
      for (const row of items) {
        if (studio && fields.draw(row,sameTarget)) continue;
        if (!studio && worldTransform(row.id) && fields.draw(row,keepWorldTarget(f))) continue;
        // It stands in the line that every panel has.
        if (row.id === "fg-agent-stop") continue;
        if (f.panel==="comments" && !/^(fg-comment-|fg-agent-|fg-release$|forge-view$)/.test(row.id)) continue;
        if(f.panel==="hud" && !/^(fg-tab-|fg-hud-|fg-explore$|forge-(undo|redo)$)/.test(row.id)) continue;
        if (f.panel === "visit" && f.exploring && !row.id.startsWith("visit-") && row.id !== "fg-explore") continue;
        if (elevationRow(main,row,c)) continue;
        if (row.kind === "line") {
          text(row.label);
          continue;
        }
        if(row.id.startsWith("fg-fx-color-")||row.id==="fg-decal-tint"||row.id==="fg-sky"||row.id==="fg-coat-tint"||row.id==="fg-mat-color"||row.id==="fg-mat-tint"||row.id==="fg-mat-l-color"||row.id==="fg-studio-surface-l-color"){
          const input=document.createElement("input"),label=document.createElement("label");
          input.id=label.htmlFor=row.id;
          label.textContent=row.label;
          input.type="color";input.value=row.label.slice(-7);input.dataset.id=row.id;
          input.style.cssText="display:block;width:100%;padding:2px;cursor:pointer";
          input.onchange=()=>{input.blur();c.run(row.id,input.value)};
          main.append(label,input);
          continue;
        }
        if(row.kind==="file"){
          const button=document.createElement("button"),input=document.createElement("input");
          button.textContent=row.label;
          button.dataset.id=row.id;
          input.type="file";input.accept=row.id==="fg-studio-import"?".glb,model/gltf-binary":row.id.startsWith("fg-plant-")?".json,application/json":"image/png";
          input.onchange=()=>{if(input.files?.[0])c.run(row.id,undefined,input.files[0])};
          button.onclick=()=>input.click();
          main.append(button);
          continue;
        }
        if (row.kind === "slider" && row.slider) {
          const label=document.createElement("label"), control=document.createElement("input");
          const sample=row.id==="fg-hud-preview", name=sample?"Sample":row.label;
          label.textContent=name;
          label.htmlFor=control.id=row.id;
          control.type="range";
          control.min="0";control.max=String(row.slider.max());control.value=String(row.slider.value());
          control.dataset.id=row.id;control.setAttribute("aria-label",sample?"Preview value":name);
          control.style.accentColor="#eeeeee";control.style.cursor="ew-resize";
          const show=showing(row.id,row.slider);
          const box=sliderRow({label,range:control,name,show,step:sliderStep.get(row.id),
            ...(radiusEntry.test(row.id+"-entry")?{beyond:(typed:number)=>{c.run(row.id+"-entry",String(typed));update();}}:{})});
          const live=sample||row.id.startsWith("fg-range-")||row.id==="fg-road-width"||row.id==="fg-fx-scrub";
          if (row.id.startsWith("fg-day-")) {
            if (row.id==="fg-day-time") {
              const stops = clockStops.map(([at, color]) => color + " " + at * 100 + "%");
              control.style.background = "linear-gradient(to right," + stops.join() + ") center / 100% 7px no-repeat";
            }
            control.addEventListener("input", () => {
              if (!f.view.active || !f.ready) return;
              const b = f.blockout;
              const preview = previewSky(b.skyState, row.id, Number(control.value));
              if (!preview) return;
              previewingSky = true;
              b.atmosphere.apply(preview, b.water.sky, b.water.sunlight);
            });
            control.onblur = control.onpointercancel = restoreSky;
          }
          control.addEventListener("input",()=>{if(live)c.run(row.id,control.value);else f.plantMenu?.trying(row.id,control.valueAsNumber);});
          control.onchange=()=>{if(!live)c.run(row.id,control.value);update()};
          // While a number is being typed the panel stands still. It is drawn again once that is done.
          box.el.addEventListener("focusout",()=>queueMicrotask(update));
          main.append(box.el);
          continue;
        }
        // The number beside the slider takes it already.
        if (radiusEntry.test(row.id)) continue;
        if (row.kind === "field") {
          const form = document.createElement("form"),
            label = document.createElement("label"),
            input = document.createElement("input"),
            apply = document.createElement("button");
          input.id = label.htmlFor = row.id;
          label.textContent = row.label;
          input.dataset.id = row.id;
          input.value = (samePanel ? old.get(row.id) : "") ?? "";
          if(plants){
            input.defaultValue=row.holds??"";
            input.value=samePanel&&key===row.id?old.get(row.id)??input.defaultValue:input.defaultValue;
          }
          input.autocomplete = "off";
          const naming = row.id === "fg-studio-name" || row.id === "fg-studio-import-name";
          if (naming) {
            // The name stands in its field; half-typed words stay in it, through a new drawing too.
            input.defaultValue = row.holds ?? "";
            input.value = (samePanel && field?.dataset.id === row.id ? typed : undefined) ?? input.defaultValue;
            input.placeholder = "e.g. Reading lamp";
            input.maxLength = 60;
          }
          let count: HTMLElement | undefined;
          // What a character says, and its name: they stand in their fields, and half-typed words stay there for the same line.
          if (row.id.startsWith("fg-cast-say-")) {
            input.defaultValue = row.holds ?? "";
            input.dataset.about = row.about ?? row.id;
            input.value = (samePanel ? saying.get(input.dataset.about + input.defaultValue) : undefined) ?? input.defaultValue;
            if (row.id === "fg-cast-say-name") input.maxLength = 24;
            else {
              count = document.createElement("p");
              count.setAttribute("role", "status");
              count.style.cssText = "margin:4px 2px 8px;font-size:12px;opacity:.85";
              const tell = () => {
                const t = f.cast?.says?.typing(input.value);
                if (!t) return;
                input.maxLength = t.most;
                count!.textContent = t.note;
                count!.toggleAttribute("data-full", t.full);
              };
              input.addEventListener("input", tell);
              tell();
              if (!samePanel || key !== row.id) queueMicrotask(() => input.focus({ preventScroll: true }));
            }
          }
          if (row.id === "fg-comment-save") {
            input.placeholder = "What should change here?";
            input.maxLength = 500;
            input.required = true;
          }
          apply.textContent = "↵";
          apply.setAttribute("aria-label", "Apply " + row.label);
          apply.type = "submit";
          form.onsubmit = (e) => {
            e.preventDefault();
            if(row.id==="fg-comment-save"){
              stopVoice();
              input.blur();
              c.run(row.id,input.value);
            }else if(plants||row.id.startsWith("fg-cast-say-")){input.blur();c.run(row.id,input.value);}
            else if (naming) {
              if (input.value === input.defaultValue || c.run(row.id, input.value)) input.blur();
            }else if (c.run(row.id, input.value)) input.value = "";
          };
          form.append(label, input, apply);
          main.append(form);
          if (count) main.append(count);
          if(row.id==="fg-comment-save"){
            if(!voice){
              voice=commentVoice();
              voice.subscribe(()=>{if(!host.hidden && f.panel==="comments")c.add();});
            }
            if(voice.source){
              const mic=document.createElement("button");
              mic.dataset.id="fg-comment-mic";
              mic.textContent=voice.state==="listening"?"Done":voice.state==="working"?"Working out what you said…":voice.state==="asking"?"Go ahead":"Speak";
              mic.disabled=voice.state==="working";
              mic.dataset.tone="primary";
              mic.onclick=dictate;
              main.append(mic);
              if(notice)text(notice);
            } else if(navigator.maxTouchPoints) text("Tap the field to type or use your keyboard microphone. Your keyboard may send audio to its provider.");
          }
          continue;
        }
        const b = document.createElement("button");
        b.dataset.id = row.id;
        b.dataset.tone = row.tone;
        if (/^fg-hud-talk-(version|when)-/.test(row.id))
          b.style.cssText = "display:inline-block;width:48%;margin:2px 1%;padding:7px 2px;text-align:center;font-size:12px";
        if (/^fg-hud-rule-(on|off|toggle)$/.test(row.id))
          b.style.cssText = "display:inline-block;width:32%;margin:2px .6%;padding-inline:2px;text-align:center";
        if (row.on !== null) b.setAttribute("aria-pressed", String(row.on));
        if (riverChoice(row.id)) b.style.cssText="display:inline-block;width:31%;padding:5px 1px;text-align:center;margin:2px 1%;font-size:12px";
        if(row.id.startsWith("fg-far-tile-"))b.style.cssText="display:inline-flex;flex-direction:column;width:31%;margin:2px 1%;padding:5px;vertical-align:top;overflow-wrap:anywhere";
        if(row.id.startsWith("fg-day-preset-"))b.style.cssText="display:inline-block;width:24%;margin:2px .5%;padding:5px 1px;text-align:center;font-size:12px";
        if(/^fg-day-(weather|orbit-body)-/.test(row.id))b.style.cssText="display:inline-flex;justify-content:center;width:31%;padding-inline:2px;margin:2px 1%";
        if(/^fg-cast-say-(voice|by|to)-/.test(row.id))b.style.cssText="display:inline-flex;justify-content:center;width:48%;padding-inline:4px;margin:2px 1%;font-size:12px";
        if(row.id.startsWith("fg-cast-mode-"))b.style.cssText="display:inline-flex;justify-content:center;width:31%;padding-inline:2px;margin:2px 1%;font-size:12px";
        if(row.id.startsWith("fg-cast-character-"))b.style.cssText="display:inline-flex;vertical-align:top;align-items:center;justify-content:center;flex-direction:column;width:31%;margin:3px 1%;min-height:104px;padding:4px;gap:4px;font-size:12px;white-space:normal";
        if(row.id.startsWith("fg-mat-type-"))b.style.cssText="display:inline-flex;align-items:center;flex-direction:column;width:48%;margin:2px 1%;padding:4px;gap:2px;";
        if (row.kind === "tile" && row.picture) {
          const pic = row.picture();
          if (pic) {
            if((plants||row.id.startsWith("fg-cast-character-"))&&pic instanceof HTMLCanvasElement){
              b.title=row.detail??"";
              b.append(pic);
            }else{
              const thumb = document.createElement("canvas");
              const large=row.id==="fg-mat-road-preview"||row.id==="fg-mat-ground-chart";
              thumb.width = thumb.height = large?208:row.id==="fg-mat-preview"||row.id==="fg-mat-saved"?104:64;
              if(thumb.width===104)thumb.style.cssText="width:96px;height:96px;flex:none";
              if(large)thumb.style.cssText="width:100%;max-width:240px;height:auto;margin:0";
              thumb.getContext("2d")?.drawImage(pic, 0, 0, thumb.width,thumb.height);
              b.append(thumb);
            }
          }
        }
        if(row.id.startsWith("fg-mat-l-stop-")){
          const stops=items.filter(v=>v.id.startsWith("fg-mat-l-stop-"));
          if(row===stops[0]){
            const ramp=document.createElement("div");
            ramp.style.cssText="height:20px;margin:10px 2px 4px;border:1px solid #fff3;border-radius:5px;background:linear-gradient(to right,"+
              stops.map(v=>v.color+" "+v.label).join(",")+")";
            main.append(ramp);
          }
          b.style.cssText="width:"+100/stops.length+"%;display:inline-block;padding:4px 0;font:11px system-ui;text-align:center;";
          const swatch=document.createElement("span");
          swatch.style.cssText="display:block;width:15px;height:15px;border-radius:50%;margin:0 auto 3px;box-shadow:0 0 0 1px #888;";
          swatch.style.backgroundColor=row.color;
          b.append(swatch);
        }
        if(/^fg-mat-l-(channel-|type-|add$|copy$|remove$|up$|down$|show$|insert$|delete$)/.test(row.id)){
          const w=/channel-|add$|copy$|remove$|up$|down$|show$/.test(row.id)?31:48;
          b.style.cssText="display:inline-block;text-align:center;vertical-align:middle;font-size:11px;padding:4px 1px;margin:2px 1%;width:"+w+"%;";
        }
        if(row.id.startsWith("fg-skin-color-")||row.id.startsWith("fg-mat-starter-")||row.id.startsWith("fg-mat-pick-")||row.id.startsWith("fg-mat-ground-band-")||(/^fg-(road-|coat-link|paint-mat|water-mat)/.test(row.id)&&row.kind==="swatch")){
          const swatch=document.createElement("span");
          swatch.style.cssText="display:inline-block;width:24px;height:16px;vertical-align:middle;border-radius:3px;margin-right:9px;box-shadow:inset 0 0 0 1px #fff3";
          swatch.style.backgroundColor=row.color;
          b.append(swatch);
        }
        if(row.id==="fg-comment-ink"){
          const swatch=document.createElement("span");
          swatch.style.cssText="display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:9px;background:#"+f.pen.color.toString(16).padStart(6,"0");
          b.append(swatch);
        }
        if (studio) studioButton(b,row);
        if (row.id.startsWith("fg-hud-talk-node-")) {
          const line = f.blockout.state.ranger?.actor?.dialogue?.[Number(row.id.split("-").at(-1))];
          const [name,...words] = row.label.split(" · ");
          const title=document.createElement("strong");
          title.textContent=name;
          const preview=document.createElement("span");
          preview.textContent=words.join(" · ").replace(/ *›$/,"");
          b.append(title,preview);
          if (line) b.title = line.replies.map(r=>r.say+" → "+r.to).join("\n") || "End";
        } else b.append(row.label);
        // A few words under it, as the headset's menu draws them.
        if (row.detail && /^fg-(comment|since)-/.test(row.id)) {
          const under=document.createElement("small");
          under.textContent=row.detail;
          under.style.cssText="display:block;opacity:.78;font-size:12px";
          b.append(under);
        }
        b.onclick = () => {
          // What a pond or river can be told stands at the top.
          if (/^fg-land-(pond|river)$/.test(row.id)) main.scrollTop = 0;
          if (row.kind === "copy") {
            if (row.copy)
              void navigator.clipboard.writeText(row.copy).then(
                () => c.say("Copied"),
                () => c.say("Clipboard unavailable."),
              );
            return;
          }
          b.blur();
          // A name typed and not yet entered counts for whatever is pressed next. The rows run in the order they are asked to, a
          // moment later, so what was typed is known here and not yet to the Studio.
          const naming = row.id.startsWith("fg-studio-") ? nameField() : null;
          const imported = naming?.dataset.id === "fg-studio-import-name";
          if (naming && (imported || naming.value.trim()) && naming.value !== naming.defaultValue) {
            if (!c.run(naming.dataset.id!, naming.value)) return;
            naming.defaultValue = naming.value;
          } else if (row.id === "fg-studio-public" && f.bench?.unnamed) queueMicrotask(() => nameField()?.focus());
          if (row.id === "fg-studio-import-publish" && !naming?.value.trim()) {
            c.say("Name this item first.");
            queueMicrotask(() => nameField()?.focus());
            return;
          }
          if(row.id==="fg-plant-mix-save"||row.id==="fg-plant-mix-use"){
            const name=main.querySelector<HTMLInputElement>('input[data-id="fg-plant-mix-name"]');
            if(name)c.run("fg-plant-mix-name",name.value);
          }
          if (c.run(row.id) && ((uxFixes.open && !wide.matches && row.id==="fg-spawn") || ["fg-studio-place", "fg-comment-login", "fg-explore", "fg-spawn-test", "forge-walk", "forge-view", "fg-release"].includes(row.id)))
            dismiss();
        };
        if(focus==="Heightmap" && /^fg-elevation-(discard|apply)$/.test(row.id)){
          b.textContent=row.id.endsWith("apply")?"Apply":"Discard";
          footer.prepend(b);
        }else (row.id.startsWith("fg-tab-") ? tabs : main).append(b);
        if (row.id.startsWith("fg-cast-say-row-") && items.filter((v) => v.id.startsWith("fg-cast-say-row-")).length > 1) {
          b.style.cssText = "display:flex;align-items:center;text-align:left";
          grip(b, () => [...main.querySelectorAll<HTMLElement>("[data-id^=fg-cast-say-row-]")], main,
            (from, after) => { void f.cast?.says?.drop(from, after); }, (on) => { dragging = on; if (!on) render(); });
        }
        if (compact && row.id === "fg-sculpt-curve" && !f.spherical) profileEditor();
      }
    }
    jump(studio);
    // A phone's sheet covers the tools below it, Undo among them, and Done would leave the Studio. So the sheet has its own.
    if (studio && !wide.matches) for (const redo of [false, true]) {
      const b = document.createElement("button");
      b.textContent = redo ? "Redo" : "Undo";
      b.title = f.historyHint(redo);
      b.dataset.id = redo ? "forge-redo" : "forge-undo";
      b.disabled = !(redo ? f.canRedo : f.canUndo);
      b.onclick = () => { c.run(b.dataset.id!); };
      footer.append(b);
    }
    if(plants)layoutPlants(main,page);
    if (build.side) main.append(build.sides(pageStart));
    else build.arrange();
    if (made) main.append(piece.foot(made));
    else if (!studio && !focus && !plants) foldHeadings(main, ["Transform", "Materials"]);
    if (compact && !made && !plants && !build.compactPage) {
      const more = document.createElement("button");
      more.textContent = "All editor settings ›";
      more.onclick = () => { contextual = false; previous = ""; render(); };
      main.append(more);
    }
    const stackVisible=section.items.some(r=>r.id.startsWith("fg-mat-l-"));
    if(workbench)organizeMaterial(main,stackVisible,shared,scrollPanel);
    main.scrollTop = build.resetScroll||materialOpen!==materialsVisible||stackVisible!==host.hasAttribute("data-layers")?0:scroll;
    host.toggleAttribute("data-layers",stackVisible);
    materialsVisible=materialOpen;
    if (key) root.querySelector<HTMLElement>('[data-id="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
    dirty = false;
  }
  const held = heldPress(host, window, () => update());
  function update() {
    if(!host.hidden && dirty && draggingElevation(main)){dirty=false;return;}
    if (held() || (fields.busy() && !host.hidden && previous === panelKey())) return;
    if (
      !host.hidden &&
      dirty &&
      !(
        root.activeElement instanceof HTMLInputElement &&
        !root.activeElement.id.startsWith("fg-elevation-") &&
        !(root.activeElement.type === "range" && root.activeElement.closest(".pp,.slider-row")) &&
        !root.activeElement.closest(".studio-number") &&
        root.activeElement.value &&
        previous === panelKey()
      )
    )
      render();
  }
  wide.addEventListener("change", () => { previous = ""; dirty = true; });
  c.subscribe(() => {
    if (!dirty && !host.hidden) queueMicrotask(update);
    dirty = true;
  });
  addEventListener(
    "keydown",
    (e) => {
      if (host.hidden || e.code !== "Escape" || e.defaultPrevented || (drawsPieces(f) || f.placing) && !fields.busy()) return; // It puts away what is in hand first.
      if (fields.busy()) {
        e.stopPropagation();
        e.preventDefault();
        fields.stop();
        return;
      }
      if(f.blockout.penFace.mode||f.blockout.fitOpening||f.blockout.shapeAct){
        f.cancel();f.blockout.penFace.cancel();f.blockout.fitOpening=f.blockout.shapeAct=undefined;c.add();
        e.stopPropagation();e.preventDefault();return;
      }
      e.stopPropagation();
      e.preventDefault();
      dismiss();
    },
    true,
  );
  return {
    host, header, dismiss, buildHint:()=>build.hint,
    focus:()=>host.hidden?undefined:focus,
    open(forTool = false, palette?:Focus) {
      if(palette!=="Materials")f.materialsOpen=false;
      if(palette!=="Heightmap" && f.elevation.open)f.elevation.close();
      focus=palette;
      contextual = forTool && wide.matches;
      host.hidden = false;
      workspace.hidden = !wide.matches;
      previous = "";
      render();
    },
    update(covered: boolean) {
      if (contextual && !host.hidden && !f.editing && !(uxFixes.open && f.panel==="entities" && f.browsingEntities)) dismiss();
      if (covered && !host.hidden) { fields.stop(); f.commentsBack = f.panel === "comments" && f.pen.enabled; if(!f.inXR && f.elevation.open)f.elevation.close(); restoreSky(); if(!f.inXR)f.closeStudio(); stopVoice(); host.hidden = true; document.querySelector("nswp-hud")?.removeAttribute("data-forge-expanded"); document.querySelector("nswp-hud")?.removeAttribute("data-forge-building"); f.pen.reviews.cancelSend(); }
      if (f.commentsBack && !covered && host.hidden) {
        f.commentsBack = false;
        if (f.panel === "comments" && f.pen.enabled && !f.inXR) this.open();
      }
      update();
      f.inspectingComments = !host.hidden && f.panel==="comments" && f.pen.enabled;
      f.hudInspect = !host.hidden && f.panel === "hud";
      return !host.hidden;
    },
  };
}
