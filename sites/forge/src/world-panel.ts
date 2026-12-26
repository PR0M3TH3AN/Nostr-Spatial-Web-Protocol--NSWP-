import { whole } from "./day-names.js";
import { partBar, placeColors, SIGNS } from "./kept-bar.js";
import { OPEN_NOW, whereOf } from "./standing.js";
import { draggingElevation, elevationRow, watchRelief } from "./elevation-controls.js";
import type { WorldKit } from "../../shared/world.js";

// Same registered actions as the wrist. Account, files and travel stay in the kit.
export function worldPanel(kit: WorldKit, workspace: HTMLElement, part: () => number | undefined = () => undefined) {
  const c = kit.controls;
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Forge worlds");
  host.hidden = true;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `${placeColors}
 .world .part{border-radius:3px;margin-top:7px}.world span{flex:1}
 .world.open{border-color:#eee}.world em{flex:none;font-style:normal;font-size:12px;font-weight:500;color:#cfcfcf}
 .world .place{opacity:1}
 :host{position:fixed;top:max(16px,env(safe-area-inset-top));right:max(78px,env(safe-area-inset-right));bottom:max(24px,env(safe-area-inset-bottom));z-index:11;display:flex;flex-direction:column;width:min(344px,calc(100vw - 100px));max-height:fit-content;background:#202020fa;border-radius:22px;border:1px solid #494949;box-shadow:0 10px 34px #00000044;color:#f4f4f4;font:500 14px/1.4 system-ui;overflow:hidden}
 :host([data-door]){width:min(408px,calc(100vw - 100px))}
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
 .world[data-id=fg-terrain-preview] canvas{width:42%}
 main:has([data-elevation]) .world[data-id=fg-terrain-preview]{position:sticky;bottom:0;background:#293336;box-shadow:0 -4px 8px #16161655}
 main:has([data-elevation]) .world[data-id=fg-terrain-preview] canvas{width:28%}
 .world span{font-size:15px;font-weight:600;min-width:0;text-wrap:balance}
 .world small{display:block;font-size:12px;font-weight:450;opacity:.78;margin-top:5px}
 .world[data-id=fg-details]{flex-direction:column;gap:7px}
 .world[data-id=fg-details] canvas{width:min(100%,192px)}
 @media(max-width:620px){:host{left:8px;right:auto;top:8px;bottom:clamp(12px,22vh,172px);width:calc(100vw - 86px)}button{min-height:44px}input{font-size:16px}}
 `;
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
  let back = 0;
  function dismiss() {
    back = 0;
    host.hidden = true;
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
    const terrainChange = panel.includes("fg-flat") && previous.includes("fg-flat") &&
      panel.includes("fg-terrain-flat") !== previous.includes("fg-terrain-flat");
    const graphChange=panel.includes("fg-new-curve") && previous.includes("fg-new-curve") &&
      (panel.includes("fg-new-elevation-graph") || previous.includes("fg-new-elevation-graph"));
    const scroll = panel === previous || terrainChange || graphChange ? main.scrollTop : 0;
    const openingGraph=panel.includes("fg-new-elevation-graph")&&!previous.includes("fg-new-elevation-graph");
    const samePanel = previous === panel, sameRows = rows === shown;
    previous = panel;
    rows = shown;
    // Only the count changes while Forge saves, or looks for missing worlds. New buttons each time would swallow a press.
    if (samePanel && ((saving && sameRows) || panel.includes("fg-stop")) && main.firstChild) {
      main.firstChild.textContent = section.note;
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
    main.replaceChildren();
    bars = [];
    if (section.note) text(section.note);
    for (const row of items) {
      if (elevationRow(main,row,c)) continue;
      if (row.kind === "line") {
        text(row.label);
        continue;
      }
      if (row.kind === "file") {
        const label = document.createElement("label"), input = document.createElement("input");
        label.textContent = row.label;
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
        input.value = (samePanel ? old.get(row.id) : undefined) ?? input.defaultValue;
        input.autocomplete = "off";
        apply.textContent = "↵";
        apply.setAttribute("aria-label", "Apply " + row.label);
        apply.type = "submit";
        form.onsubmit = (e) => {
          e.preventDefault();
          if (c.run(row.id, input.value)) {
            if(doorField)input.defaultValue=input.value;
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
          if(row.id.startsWith("fg-door-") && pic instanceof HTMLCanvasElement){
            thumb.width=pic.width;
            thumb.height=pic.height;
            b.style.flexDirection="column";
            thumb.style.width="100%";
            thumb.style.maxHeight="220px";
            thumb.style.objectFit="contain";
          }
          thumb.getContext("2d")?.drawImage(pic, 0, 0, thumb.width, thumb.height);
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
    main.scrollTop = scroll;
    if(openingGraph)main.querySelector('[data-id="fg-new-curve"]')?.scrollIntoView({block:"start"});
    if (terrainChange) main.querySelector('[data-id="fg-world-size"]')?.scrollIntoView({block:"start"});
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
        !root.activeElement.id.startsWith("fg-new-elevation-") &&
        root.activeElement.value!==root.activeElement.defaultValue
      )
    )
      render();
  }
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
    header, dismiss,
    get shown() { return !host.hidden; },
    open() {
      waiting = false;
      host.hidden = false;
      workspace.hidden = true;
      previous = "";
      render();
    },
    /** `greeting`: the welcome card lies over it, as when they sign in from here. It is there again afterwards. */
    update(covered: boolean, greeting = false) {
      if (covered) {
        if (!host.hidden) back = performance.now() + 400;
        host.hidden = true;
        waiting = false;
      } else if (back) {
        if (performance.now() < back) { host.hidden = false; dirty = true; }
        back = 0;
      }
      if (greeting && !host.hidden) {
        waiting = true;
        host.hidden = true;
      }
      if (waiting && !greeting) this.open();
      update();
      return !host.hidden;
    },
  };
}
