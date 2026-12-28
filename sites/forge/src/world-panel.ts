import { panelLayout } from "./panel-layout.js";
import { arrangeDetails, arrangeLibrary, libraryStyle } from "./worlds-library-panel.js";
import { arrangeMaker, makerStyle } from "./new-world-panel.js";
import { sliderStyle } from "./slider-steps.js";
import { whole } from "./day-names.js";
import { partBar, placeColors, SIGNS } from "./kept-bar.js";
import { OPEN_NOW, whereOf } from "./standing.js";
import { draggingElevation, elevationRow, watchRelief } from "./elevation-controls.js";
import type { WorldKit } from "../../shared/world.js";

// Same registered actions as the wrist. Account, files and travel stay in the kit.
export function worldPanel(kit: WorldKit, workspace: HTMLElement, wide: MediaQueryList, part: () => number | undefined = () => undefined) {
  const c = kit.controls;
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Forge worlds");
  host.setAttribute("data-expanded","");
  host.hidden = true;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `${placeColors}
 .world .part{border-radius:3px;margin-top:7px}.world span{flex:1}
 .world.open{border-color:#eee}.world em{flex:none;font-style:normal;font-size:12px;font-weight:500;color:#cfcfcf}
 .world .place{opacity:1}
 :host{position:fixed;z-index:11;display:flex;flex-direction:column;border-radius:22px;border:1px solid #494949;box-shadow:0 10px 34px #00000044;color:#f4f4f4;font:500 14px/1.4 system-ui;overflow:hidden}
 :host([data-door]) main{padding:12px 16px 16px}
 :host([data-door]) [data-id=fg-door-capture]{background:#142c2b;color:#c4f6e1;border:1px solid #39605b;text-align:center}
 :host([data-door]) [data-id=fg-door-capture]:hover{background:#21423f}
 :host([data-door]) input[type=file]{width:100%;padding:9px;margin-top:6px}
 :host([hidden]){display:none}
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
 form button{margin-left:4px}
 [aria-pressed=true],[aria-pressed=true]:hover{background:#eee;color:#161616}
 [data-tone=primary],[data-tone=primary]:hover{background:#eee;color:#181818}
 [data-tone=warn]{color:#fff;border:1px dashed #aaa}
 [data-id=fg-delete-yes],[data-id=fg-down-yes]{color:#ff7566;border:1px solid #ff7566}
 main>button.world{display:flex;align-items:center;gap:12px;padding:7px}
 .world canvas{height:auto;width:clamp(72px,28%,98px);flex:none;border-radius:7px}
 .world span{font-size:15px;font-weight:600;min-width:0;text-wrap:balance}
 button small{display:block;font-size:12px;font-weight:450;opacity:.78;margin-top:5px}
 .world[data-id=fg-details]{flex-direction:column;gap:7px}
 .world[data-id=fg-details] canvas{width:min(100%,192px)}
 @media(max-width:620px){button{min-height:44px}input{font-size:16px}}
 `;
  style.textContent+=sliderStyle+makerStyle+libraryStyle+panelLayout;
  const header = document.createElement("header"),
    brand = document.createElement("b"),
    heading = document.createElement("strong"),
    close = document.createElement("button"),
    main = document.createElement("main");
  brand.textContent = "FORGE";
  close.textContent = "Done";
  close.setAttribute("aria-label", "Close");
  header.append(brand, heading, close);
  root.append(style, header, main);
  document.body.append(host);
  // Something that covers it for a frame or two, as the menu does while it closes, doesn't put it away.
  let back = 0, expanded = false;
  function visible(show:boolean){
    if(show===!host.hidden)return;
    host.hidden=!show;
    const hud=document.querySelector("nswp-hud");
    hud?.toggleAttribute("data-forge-worlds",show);
    host.dataset.mark=hud?.getAttribute("data-corner")??"top-right";
  }
  function dismiss() {
    back = 0;
    visible(false);
    workspace.hidden = !!kit.editorCovered?.() || !!document.pointerLockElement;
  }
  close.onclick = dismiss;
  const text = (s: string) => {
    const p = document.createElement("p");
    p.textContent = s;
    main.append(p);
  };
  let dirty = true,
    previous = "",
    rows = "", waiting = false, bars: ReturnType<typeof partBar>[] = [];
  function render() {
    const section = c.view().sections.find((s) => s.id === "my-worlds");
    if (!section) return;
    // Its line stands above the list already. The headset's menu has only the row.
    const items = section.items.filter((row) => row.id !== "fg-status");
    const panel = items.map(row => row.id).join(" "), saving = section.note.includes("your account") && !/fg-(door|terrain|new)-/.test(panel);
    const shown = saving ? items.map((row) => [row.id, row.label, row.on, row.kind === "tile" && !!row.picture?.()].join("=")).join("\n") : "";
    const library=items.some(i=>i.id==="fg-flat");
    // An action in More can briefly replace the library with its progress.
    // Restore the disclosure when the action returns to this same visit.
    expanded=main.querySelector("details")?.open??expanded;
    const editor=items.some(i=>i.id==="fg-terrain-preview");
    const gallery=items.some(i=>i.id==="fg-landscapes");
    const scroll=panel===previous?main.scrollTop:0;
    const controlsScroll=main.querySelector("article")?.scrollTop??0;
    const modelScroll=main.querySelector("section")?.scrollTop??0;
    const samePanel = previous === panel, sameRows = rows === shown;
    previous = panel;
    rows = shown;
    // Workers finish the pictures one by one. Update the canvases in place
    // so the next picture cannot take a tile out from under a press.
    if(samePanel && (gallery || (saving && sameRows))) {
      for(const row of items)if(row.kind==="tile"){
        const thumb=main.querySelector<HTMLCanvasElement>('[data-id="'+CSS.escape(row.id)+'"] canvas');
        const pic=row.picture?.(),ctx=thumb?.getContext("2d");
        if(thumb&&ctx&&pic){
          ctx.clearRect(0,0,thumb.width,thumb.height);
          ctx.drawImage(pic,0,0,thumb.width,thumb.height);
        }
      }
    }
    // Only the count changes while Forge saves, or looks for missing worlds. New buttons each time would swallow a press.
    if (samePanel && (gallery || (saving && sameRows) || (!editor && panel.includes("fg-stop"))) && main.firstChild) {
      const note=main.querySelector("[data-note]");
      if(note)note.textContent = section.note;
      // It just ended, well or not: what is shown until the list is drawn again is the last that was known.
      for (const b of bars) { const p = part(); if (p !== undefined) b.set(p); }
      dirty = false;
      return;
    }
    const key = (root.activeElement as HTMLElement | null)?.dataset.id;
    const old = new Map([...main.querySelectorAll("input")].filter(i=>i.value!==i.defaultValue).map((i) => [i.dataset.id!, i.value]));
    const doorPanel=panel.includes("fg-door-title");
    host.toggleAttribute("data-door",doorPanel);
    heading.textContent = doorPanel?"Publish a door":"My Worlds";
    const tour=items.some(i=>i.id==="fg-tour-back");
    main.className=tour?"tour":gallery?"gallery":editor?"maker":"";
    if(tour)heading.textContent="Quest tour";
    heading.textContent=editor||gallery?"New world":heading.textContent;
    // Keep the live model and its ancestors connected through control
    // changes and worker replies, including the interval before a drag.
    const retained=editor?main.querySelector<HTMLElement>("section [data-id=fg-terrain-preview]"):null;
    if(retained){
      const left=retained.parentElement!;
      for(const child of [...main.children])if(child!==left)child.remove();
      for(const child of [...left.children])if(child!==retained)child.remove();
    }else main.replaceChildren();
    bars = [];
    if (section.note){text(section.note);(main.lastElementChild as HTMLElement).dataset.note="";}
    for (const row of items) {
      if(editor && /^fg-(spin|tilt)(-|$)/.test(row.id))continue;
      if(retained && row.id==="fg-terrain-preview"){
        watchRelief(retained.querySelector("canvas")!,row);
        continue;
      }
      if (elevationRow(main,row,c,editor)) continue;
      if (row.kind === "line") {
        text(row.label);
        (main.lastElementChild as HTMLElement).dataset.id=row.id;
        continue;
      }
      if (row.kind === "file") {
        const label = document.createElement("label"), input = document.createElement("input");
        label.textContent = row.label;
        label.dataset.id=row.id;
        input.type = "file";
        input.accept = row.id==="fg-door-file"?"image/png,image/jpeg,image/webp,video/mp4,video/webm":".json,application/json";
        input.onchange = () => {
          const file=input.files?.[0];
          if(file)c.run(row.id, undefined, file);
          input.value="";
        };
        label.append(input);
        main.append(label);
        continue;
      }
      if (row.kind === "field") {
        const form = document.createElement("form"),
          label = document.createElement("label"),
          input = document.createElement("input"),
          apply = document.createElement("button");
        input.id = label.htmlFor = row.id;
        label.textContent = row.label;
        input.dataset.id = row.id;
        if(row.id==="fg-door-title")input.maxLength=36;
        if(row.id==="fg-door-summary")input.maxLength=150;
        if(row.id==="fg-door-description")input.maxLength=400;
        if(row.id==="fg-door-alt")input.maxLength=300;
        const doorField=doorPanel && row.id.startsWith("fg-door-");
        if(doorField){
          const [name,...parts]=row.label.split(" · ");
          label.textContent=name;
          const value=parts.join(" · ");
          if(value===input.maxLength+" characters")input.placeholder=value;
          else input.defaultValue=value;
        }
        if(row.id==="fg-rename")input.defaultValue=row.holds??"";
        input.value = (samePanel ? old.get(row.id) : undefined) ?? input.defaultValue;
        if(row.id==="fg-seed"){
          input.inputMode="numeric";
          input.defaultValue=input.value=row.holds??"";
          input.setAttribute("aria-label","Seed");
          input.onchange=()=>{if(input.value!==input.defaultValue)c.run(row.id,input.value);};
        }
        input.autocomplete = "off";
        apply.textContent = "↵";
        apply.setAttribute("aria-label", "Apply " + row.label);
        apply.type = "submit";
        form.onsubmit = (e) => {
          e.preventDefault();
          if (c.run(row.id, input.value)) {
            if(doorField||row.id==="fg-seed"||row.id==="fg-rename")input.defaultValue=input.value;
            else input.value="";
          }
        };
        if(doorField)input.onchange=()=>{if(input.value!==input.defaultValue)form.requestSubmit();};
        form.append(label, input, apply);
        main.append(form);
        continue;
      }
      const b = document.createElement("button");
      b.dataset.id = row.id;
      b.dataset.tone = row.tone;
      if (row.on !== null) b.setAttribute("aria-pressed", String(row.on));
      if (row.kind === "tile" && row.picture) {
        const pic = row.picture();
        if (pic) {
          const thumb = document.createElement("canvas");
          b.className = "world";
          thumb.width = thumb.height = 192;
          if(row.id.startsWith("fg-terrain-")){
            thumb.width=row.id==="fg-terrain-preview"?840:280;
            thumb.height=Math.round(thumb.width*.72);
          }
          if(row.id.startsWith("fg-door-") && pic instanceof HTMLCanvasElement){
            thumb.width=pic.width;
            thumb.height=pic.height;
            b.style.flexDirection="column";
            thumb.style.width="100%";
            thumb.style.maxHeight="220px";
            thumb.style.objectFit="contain";
          }
          if(row.id!=="fg-terrain-preview")thumb.getContext("2d")?.drawImage(pic, 0, 0, thumb.width, thumb.height);
          // One of those from before the sign-in that stays behind.
          if (row.id.startsWith("fg-before-") && row.mark === "close") b.style.opacity = ".5";
          if(row.id==="fg-terrain-preview")watchRelief(thumb,row);
          b.append(thumb);
        }
      }
      if (b.className === "world") {
        const title = document.createElement("span");
        const split = /^fg-(tile|before)-/.test(row.id) ? row.label.lastIndexOf(" · ") : -1;
        const called = split < 0 ? row.label : row.label.slice(0, split), open = split >= 0 && called.endsWith(" · " + OPEN_NOW);
        title.textContent = whole(open ? called.slice(0, -OPEN_NOW.length - 3) : called);
        if(split >= 0) {
          const date = document.createElement("small");
          const says = row.label.slice(split+3), where = row.id.startsWith("fg-tile-") ? whereOf(says) : undefined;
          if (where) {
            b.dataset.where = where;
            date.className = "place";
            date.innerHTML = SIGNS[where];
          }
          date.append(says);
          title.append(date);
          if (where === "going") {
            const bar = partBar(says);
            bar.set(part() ?? 0);
            bars.push(bar);
            title.append(bar.el);
          }
        }
        b.setAttribute("aria-label",row.label);
        b.append(title);
        if (open) {
          const tag = document.createElement("em");
          tag.textContent = OPEN_NOW;
          b.classList.add("open");
          b.append(tag);
        }
      } else b.append(row.label);
      if(row.detail){
        const detail=document.createElement("small");
        detail.textContent=row.detail;
        b.append(detail);
      }
      b.onclick = () => {
        if (row.kind === "copy") {
          if (row.copy)
            void navigator.clipboard.writeText(row.copy).then(
              () => c.say("Copied"),
              () => c.say("Clipboard unavailable."),
            );
          return;
        }
        c.run(row.id);
      };
      main.append(b);
    }
    if(tour){
      const filters=document.createElement("nav");
      filters.setAttribute("aria-label","Filter tour stops");
      const choices=main.querySelectorAll("button[data-id^=fg-filter-]");
      choices[0]?.before(filters);
      filters.append(...choices);
    }
    if(library)arrangeLibrary(main,expanded,items.find(i=>i.id==="fg-flat")?.picture);
    if(items.some(i=>i.id==="fg-details") && items.some(i=>i.id==="fg-rename"))arrangeDetails(main);
    if(editor){
      arrangeMaker(main,c,controlsScroll);
      main.querySelector("section")!.scrollTop=modelScroll;
    }
    main.scrollTop = scroll;
    if (key) root.querySelector<HTMLElement>('[data-id="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
    dirty = false;
  }
  function update() {
    if(!host.hidden && dirty && draggingElevation(main)){dirty=false;return;}
    if (
      !host.hidden &&
      dirty &&
      !(
        root.activeElement instanceof HTMLInputElement &&
        root.activeElement.type!=="range" &&
        root.activeElement.value!==root.activeElement.defaultValue
      )
    )
      render();
  }
  matchMedia("(max-width:820px)").addEventListener("change",()=>{
    if(main.className==="maker"){dirty=true;update();}
  });
  host.addEventListener("focusout", () => queueMicrotask(update));
  c.subscribe(() => {
    if (!dirty && !host.hidden) queueMicrotask(update);
    dirty = true;
  });
  addEventListener(
    "keydown",
    (e) => {
      if (host.hidden || e.code !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      dismiss();
    },
    true,
  );
  return {
    host, header, dismiss,
    get shown() { return !host.hidden; },
    open() {
      waiting = false;
      const more=main.querySelector("details");
      if(more)more.open=false;
      expanded=false;
      visible(true);
      workspace.hidden = !wide.matches;
      previous = "";
      render();
    },
    /** `greeting`: the welcome card lies over it, as when they sign in from here. It is there again afterwards. */
    update(covered: boolean, greeting = false) {
      if (covered) {
        if (!host.hidden) back = performance.now() + 400;
        visible(false);
        waiting = false;
      } else if (back) {
        if (performance.now() < back) { visible(true); dirty = true; }
        back = 0;
      }
      if (greeting && !host.hidden) {
        waiting = true;
        visible(false);
      }
      if (waiting && !greeting) this.open();
      update();
      return !host.hidden;
    },
  };
}
