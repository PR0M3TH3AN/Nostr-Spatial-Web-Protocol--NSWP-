import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";

// Same registered actions as the wrist. Account, files and travel stay in the kit.
export function inspector(kit: WorldKit, f: Forge, workspace: HTMLElement) {
  const c = kit.controls;
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Forge inspector");
  host.hidden = true;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
 :host{position:fixed;top:max(16px,env(safe-area-inset-top));right:max(78px,env(safe-area-inset-right));bottom:max(24px,env(safe-area-inset-bottom));z-index:11;display:flex;flex-direction:column;width:min(344px,calc(100vw - 100px));max-height:fit-content;background:#172c2bf7;border-radius:22px;border:1px solid #587970;box-shadow:0 10px 34px #08151155;color:#fcf7e9;font:500 14px/1.4 system-ui;overflow:hidden}
 :host([hidden]){display:none}
 header{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid #40605a}
 b{color:#ffcc88;font:700 12px ui-monospace,monospace;letter-spacing:.18em}
 strong{font-weight:560;flex:1;text-transform:capitalize}
 main{padding:10px;overflow-y:auto;overscroll-behavior:contain;scrollbar-color:#5e8076 transparent;scrollbar-width:thin}
 button,input{font:inherit;color:inherit;background:#2b4542;border:1px solid transparent;padding:9px 12px;border-radius:11px;text-align:left;cursor:pointer;overflow-wrap:anywhere}
 button{min-height:40px}button:hover{background:#3c5f59}
 button:focus-visible,input:focus-visible{outline:2px solid #8affdc}
 nav{display:flex;flex-wrap:wrap;gap:5px;padding-bottom:10px}
 nav button{font-size:12px;min-height:32px;padding:6px 10px}
 main>button,form{display:block;width:100%;margin:4px 0}
 p,label{display:block;margin:5px 6px 10px;color:#c1ddd2;font-size:13px;overflow-wrap:anywhere}
 label{margin-bottom:4px}
 form{padding-top:7px}
 input{width:calc(100% - 46px);background:#102320;box-sizing:border-box;cursor:text}
 form button{margin-left:4px}
 [aria-pressed=true]{background:#aee3cf;color:#14302e}
 [data-tone=primary]{background:#f3c381;color:#1e2922}
 [data-tone=warn]{color:#ffb19f}
 canvas{height:36px;width:36px;vertical-align:middle;margin-right:12px;border-radius:8px}
 @media(max-width:780px) and (min-height:501px){:host([data-layout]){top:179px}}
 @media(max-height:500px){:host([data-layout]){right:8px;top:6px;left:auto;bottom:8px;width:min(42vw,344px)}}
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
  function dismiss() {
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
    previous = "";
  function render() {
    const section = c.view().sections.find((s) => s.id === "forge");
    if (!section) return;
    const panel = f.panel + ":" + f.blockout.tool;
    const scroll = panel === previous ? main.scrollTop : 0;
    const samePanel = previous === panel;
    previous = panel;
    const key = (root.activeElement as HTMLElement | null)?.dataset.id;
    const old = new Map([...main.querySelectorAll("input")].map((i) => [i.dataset.id!, i.value]));
    host.toggleAttribute("data-layout", f.panel==="hud" && !!f.blockout.state.game?.pieces.length);
    heading.textContent =
      f.panel === "hud" ? "Game HUD" : f.panel === "visit" ? "Visit" : f.panel === "entities" && f.blockout.tool === "zone" ? "Volumes & doors" : f.panel;
    const tabs = document.createElement("nav");
    main.replaceChildren(tabs);
    if (!(f.panel === "visit" && f.exploring)) text(section.note);
    for (const row of section.items) {
      if(f.panel==="hud" && !/^(fg-tab-|fg-hud-|fg-explore$|forge-(undo|redo)$)/.test(row.id)) continue;
      if (f.panel === "visit" && f.exploring && !row.id.startsWith("visit-") && row.id !== "fg-explore") continue;
      if (row.kind === "line") {
        text(row.label);
        continue;
      }
      if (row.kind === "slider" && row.slider) {
        const label=document.createElement("label"), control=document.createElement("input");
        label.textContent=row.label;
        control.type="range";
        control.min="0";control.max=String(row.slider.max());control.value=String(row.slider.value());
        control.dataset.id=row.id;control.setAttribute("aria-label","Preview value");control.style.width="100%";
        control.style.accentColor="#aee3cf";control.style.cursor="ew-resize";
        control.oninput=()=>{ c.run(row.id,control.value); label.textContent="Sample · "+control.value+"%" };
        control.onchange=()=>{control.blur();update()};
        main.append(label,control);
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
        input.value = (samePanel ? old.get(row.id) : "") ?? "";
        input.autocomplete = "off";
        apply.textContent = "↵";
        apply.setAttribute("aria-label", "Apply " + row.label);
        apply.type = "submit";
        form.onsubmit = (e) => {
          e.preventDefault();
          if (c.run(row.id, input.value)) input.value = "";
        };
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
          thumb.width = thumb.height = 64;
          thumb.getContext("2d")?.drawImage(pic, 0, 0, 64, 64);
          b.append(thumb);
        }
      }
      b.append(row.label);
      b.onclick = () => {
        if (row.kind === "copy") {
          if (row.copy)
            void navigator.clipboard.writeText(row.copy).then(
              () => c.say("Copied"),
              () => c.say("Clipboard unavailable."),
            );
          return;
        }
        if (c.run(row.id) && ["fg-explore", "fg-spawn-test", "forge-walk", "forge-view", "fg-release"].includes(row.id))
          dismiss();
      };
      (row.id.startsWith("fg-tab-") ? tabs : main).append(b);
    }
    main.scrollTop = scroll;
    if (key) root.querySelector<HTMLElement>('[data-id="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
    dirty = false;
  }
  function update() {
    if (
      !host.hidden &&
      dirty &&
      !(
        root.activeElement instanceof HTMLInputElement &&
        root.activeElement.value &&
        previous === f.panel + ":" + f.blockout.tool
      )
    )
      render();
  }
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
    open() {
      host.hidden = false;
      workspace.hidden = true;
      previous = "";
      render();
    },
    update(covered: boolean) {
      if (covered) host.hidden = true;
      update();
      f.hudInspect = !host.hidden && f.panel === "hud";
      return !host.hidden;
    },
  };
}
