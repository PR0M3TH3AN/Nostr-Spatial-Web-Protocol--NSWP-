import { desktop, frame } from "./panel-layout.js";
import { costWords } from "./effect-cost.js";
import { fromTrack, parts, spoken, toTrack, typed, type Control } from "./effect-editor.js";
import { titleLength, maxLayers } from "./effect-fields.js";
import { styleOf, type FullEffect, type FullLayer } from "./effect-style.js";
import type { Forge } from "./forge.js";
import { letGo } from "./list-keys.js";
import { notesAbove } from "./full-panel.js";
import { backdrops, type Backdrop } from "./particle-stage.js";
import type { Choice, ParticleTool } from "./particle-tool.js";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
/** The outline of each look, as a small picture beside its name. */
const outlines: Record<string, string> = {
  Soft: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14", Flame: "M12 21c-4 0-6-2.6-6-5.5 0-4 4-5.5 4.5-10.5 4 2 7.5 6 7.5 10.5 0 3-2 5.500-6 5.500",
  Cloud: "M7 18a4 4 0 0 1-.5-8 5.500 5.500 0 0 1 10.500-1 4.500 4.500 0 0 1 0 9z", Bubble: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M8.500 9.500a4 4 0 0 1 2-2",
  Star: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z", Flake: "M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500",
  Leaf: "M12 21C5 16 5 9 12 3c7 6 7 13 0 18zM12 21V9", Square: "M6 6h12v12H6z", Drop: "M12 3c4 6 6 8.500 6 12a6 6 0 0 1-12 0c0-3.500 2-6 6-12z",
  Heart: "M12 20C5 15 3.500 11.500 4.500 8.500 6 5 10.500 5 12 8.500 13.500 5 18 5 19.500 8.500 20.500 11.500 19 15 12 20z",
};
const icons = {
  play: "M7 4l13 8-13 8z", pause: "M7 4v16M17 4v16", again: "M20 12a8 8 0 1 1-2.400-5.700M20 3v5h-5", eye: "M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  hidden: "M3 3l18 18M4 9.500c-.8.700-1.400 1.500-2 2.500 4 6.500 10.500 7.700 15.500 4.600M9 6.300c4.700-1.300 9.800.700 13 5.700-.7 1.100-1.500 2-2.300 2.800", wind: "M3 9h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 17h7", plus: "M12 5v14M5 12h14",
};
type Icon = keyof typeof icons;
/** A small likeness of an effect: its layers' colors, the faintest at the back. */
export function likeness(style: FullEffect) {
  const seen = [...style.layers].sort((a, b) => b.opacity * (1 + b.glow) - a.opacity * (1 + a.glow)).slice(0, 3);
  const glow = (l: FullLayer, i: number) => {
    const at = ["50% 62%", "32% 30%", "70% 26%"][i], far = [62, 34, 30][i], solid = Math.max(0.35, l.opacity / 100);
    const ink = (c: number, a: number) => "rgb(" + (c >> 16) + " " + ((c >> 8) & 255) + " " + (c & 255) + " / " + (a * solid).toFixed(2) + ")";
    return "radial-gradient(circle at " + at + "," + ink(l.tint, 1) + " 0," + ink(l.mid ?? l.fade, 0.8) + " " + Math.round(far * 0.55) + "%," + ink(l.fade, 0) + " " + far + "%)";
  };
  return seen.map(glow).join(",") + ",#121316";
}

export const particleStyle = (wide: string) => `
  :host{position:fixed;inset:0;z-index:11;color:#f1f1f1;font:500 13px/1.4 system-ui,sans-serif;user-select:none;-webkit-user-select:none}
  :host([hidden]),[hidden]{display:none!important}
  *{box-sizing:border-box}
  button,input,select{font:inherit;color:inherit}
  button{background:none;border:0;border-radius:7px;padding:0 10px;min-height:32px;cursor:pointer;display:inline-flex;align-items:center;gap:7px;text-align:left;touch-action:manipulation}
  button:hover{background:#3d3d3d}
  button:disabled{opacity:.4;cursor:default;background:none}
  :is(button,input,select,summary):focus-visible{outline:2px solid #fff;outline-offset:1px}
  svg{width:17px;height:17px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
  .frame{position:absolute;inset:0;display:grid;grid-template:minmax(0,1fr) auto minmax(0,54%)/minmax(0,1fr)}
  .view{position:relative;min-width:0;cursor:grab;touch-action:none;overflow:hidden}
  .view:active{cursor:grabbing}
  .bar{position:absolute;left:10px;top:max(10px,env(safe-area-inset-top));display:flex;gap:2px;padding:3px;background:#202020e6;border-radius:9px;cursor:default}
  .bar button{padding:0 8px}.bar button[aria-pressed=true]{background:#eee;color:#181818}
  .bar select{background:none;border:0;border-radius:7px;padding:0 6px;cursor:pointer}
  .bar option{background:#202020}
  .shelf{display:flex;gap:4px;padding:8px 10px;overflow-x:auto;scrollbar-width:thin;scrollbar-color:#666 transparent;background:#202020;border-top:1px solid #424242}
  .shelf button{flex:none;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:4px;min-width:80px;padding:4px;border-radius:8px;font-size:12px;line-height:1.2}
  .shelf i{display:grid;place-items:center;width:100%;height:46px;border-radius:5px;background:#121316}
  .shelf span{max-width:144px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .shelf button[aria-pressed=true]{background:#eee;color:#181818}
  .shelf hr{flex:none;width:1px;margin:4px 6px;border:0;background:#4a4a4a}
  .side{display:flex;flex-direction:column;min-height:0;background:#202020}
  header{display:flex;align-items:center;gap:8px;padding:10px 12px 6px 16px}
  header input{flex:1;min-width:0;height:32px;padding:0 8px;margin-left:-8px;background:none;border:1px solid transparent;border-radius:7px;font-size:17px;font-weight:650;user-select:text;-webkit-user-select:text}
  header input:not(:disabled):hover{border-color:#5a5a5a}header input:disabled{opacity:1;color:#fff}
  header .done{background:#eee;color:#181818;font-weight:650;padding:0 14px}header .done:hover{background:#fff}
  .acts{display:flex;flex-wrap:wrap;gap:2px;padding:0 8px 8px}.acts button{min-height:28px;padding:0 8px;color:#cfcfcf}
  .cost{margin:0 16px 12px;color:#bdbdbd;font-size:12px}
  .cost div{height:5px;border-radius:3px;background:#3a3a3a;overflow:hidden;margin-bottom:6px}
  .cost div i{display:block;height:100%;width:100%;transform-origin:left;background:#8fd694}
  .cost b{color:#f1f1f1;font-weight:650}
  .cost[data-level=Heavy] i{background:#ffc46b}.cost[data-level="Too heavy"] i{background:#ff8f7e}.cost[data-level="Too heavy"] b{color:#ff9d8f}
  .cost .live{display:block;margin-top:4px;font-variant-numeric:tabular-nums}
  .contact{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 16px 10px;font-size:12px;color:#bbb}
  .contact button{background:#343434;padding:0 10px;font-size:12px}.contact button[aria-pressed=true]{color:#9de1b3}
  .cost p{margin:4px 0 0;color:#ffcf9a}
  .settings{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#666 transparent;padding-bottom:10px}
  section,details{border-top:1px solid #3a3a3a}
  h3,summary{margin:0;padding:11px 16px;font-size:13px;font-weight:650;cursor:default}
  summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px}summary::-webkit-details-marker{display:none}
  summary::before{content:"";width:6px;height:6px;border:solid #aaa;border-width:0 1.6px 1.6px 0;transform:rotate(-45deg);transition:transform .12s}
  details[open]>summary::before{transform:rotate(45deg)}
  summary:hover{background:#292929}summary small{margin-left:auto;color:#a9a9a9;font-weight:500;font-size:12px}
  .rows{padding:0 16px 12px;display:grid;gap:7px}
  .row{display:grid;grid-template-columns:118px minmax(0,1fr) 78px;align-items:center;gap:10px;min-height:28px}
  .row label{color:#d6d6d6;line-height:1.25}
  .row>.whole{grid-column:2/-1}
  .value{display:flex;align-items:center;height:28px;border-radius:6px;background:#141414;border:1px solid #3f3f3f;padding:0 7px;gap:4px}
  .value:focus-within{border-color:#ddd}
  .value input{width:100%;min-width:0;background:none;border:0;outline:0;padding:0;text-align:left;font-variant-numeric:tabular-nums;user-select:text;-webkit-user-select:text}
  .value span{color:#9d9d9d;font-size:11px}
  input[type=range]{appearance:none;width:100%;height:22px;margin:0;background:none;cursor:ew-resize}
  input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,#e6e6e6 var(--at,0%),#4a4a4a var(--at,0%))}
  input[type=range]::-moz-range-track{height:4px;border-radius:2px;background:linear-gradient(90deg,#e6e6e6 var(--at,0%),#4a4a4a var(--at,0%))}
  input[type=range]::-webkit-slider-thumb{appearance:none;width:14px;height:14px;margin-top:-5px;border-radius:50%;background:#fff}
  input[type=range]::-moz-range-thumb{width:14px;height:14px;border:0;border-radius:50%;background:#fff}
  .row select{height:30px;width:100%;background:#141414;border:1px solid #3f3f3f;border-radius:6px;padding:0 6px;cursor:pointer}
  .row input[type=checkbox]{width:18px;height:18px;margin:0;accent-color:#eee;cursor:pointer}
  .ink{display:flex;align-items:center;gap:8px}
  .ink input[type=color]{width:52px;height:28px;padding:0;border:1px solid #555;border-radius:6px;background:none;cursor:pointer;flex:none}
  .ink input[type=color]::-webkit-color-swatch-wrapper{padding:0}.ink input[type=color]::-webkit-color-swatch{border:0;border-radius:5px}
  .ink .value{width:88px}.ink button{min-height:28px;padding:0 8px;color:#bbb}
  .looks{grid-column:1/-1;display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
  .looks button{flex-direction:column;align-items:flex-start;gap:3px;padding:7px 8px;min-height:50px;font-size:12px;background:#2a2a2a}
  .looks button svg{width:20px;height:20px}.looks button:hover{background:#3d3d3d}
  .looks button[aria-pressed=true]{background:#eee;color:#181818}
  .layers{padding:0 8px 10px}.layer{display:flex;align-items:center;gap:2px;border-radius:7px}
  .layer>button:first-child{flex:1;min-width:0;padding:0 8px}.layer i{width:16px;height:16px;border-radius:50%;flex:none}
  .layer input{flex:1;min-width:0;background:none;border:0;outline:0;padding:0;font-weight:600;user-select:text;-webkit-user-select:text}
  .layer[data-on]{background:#383838}.layer[data-hidden] .eye{color:#888}
  .layer label{flex:1;min-width:0;display:flex;align-items:center;gap:7px;padding:0 8px;min-height:32px}
  .layers .acts{padding:4px 0 0}
  footer{display:flex;gap:8px;padding:10px 16px;border-top:1px solid #3a3a3a}
  footer button{background:#343434;min-height:36px;padding:0 14px}footer button:first-child{background:#eee;color:#181818;font-weight:650}footer button:first-child:hover{background:#fff}
  @media not all and ${wide}{
    button,.row select{min-height:40px}.row{grid-template-columns:104px minmax(0,1fr) 74px;min-height:38px}.value{height:36px}
    .value input,header input,.layer input{font-size:16px}input[type=range]{height:36px}
    .shelf{padding:6px 10px}.shelf button{min-width:66px;min-height:0}.shelf i{height:34px}
    footer{padding-bottom:max(10px,env(safe-area-inset-bottom))}
  }
  /* Lying down. A media query of its own inside the other: "not" would turn the two of them round together. The corner is the kit's. */
  @media not all and ${wide}{@media (orientation:landscape){.frame{grid-template:minmax(0,1fr) auto/minmax(0,1fr) minmax(300px,46%)}.side{grid-area:1/2/3/3}header{padding-right:64px}}}
  @media ${wide}{
    ${frame}
    :host{z-index:8}
    .frame{inset:var(--below) var(--edge) var(--edge) var(--beside);grid-template:minmax(0,1fr) auto/minmax(0,1fr) clamp(350px,31vw,450px);
      border:1px solid #484848;border-radius:10px;overflow:hidden;box-shadow:0 0 0 100vmax #121316}
    .side{grid-area:1/2/3/3;border-left:1px solid #484848}
  }
`;

/** The particle editor on a screen: the effect itself on the left, everything it is made of on the right. */
export function particlePanel(tool: ParticleTool, f: Pick<Forge, "undo" | "redo" | "refuse" | "blockout">) {
  const { editor } = tool, wide = matchMedia(desktop);
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Particle editor");
  host.hidden = true;
  const root = host.attachShadow({ mode: "open" });
  const make = <K extends keyof HTMLElementTagNameMap>(name: K, cls = "", ...inside: (Node | string)[]) => {
    const el = document.createElement(name);
    if (cls) el.className = cls;
    el.append(...inside);
    return el;
  };
  const drawing = (d: string) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS(svg.namespaceURI, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", d);
    svg.append(path);
    return svg;
  };
  const button = (words: string, act: () => unknown, icon?: Icon, bare = false) => {
    const el = make("button", "", ...(icon ? [drawing(icons[icon])] : []), ...(bare ? [] : [words]));
    el.type = "button";
    if (bare) { el.title = words; el.setAttribute("aria-label", words); }
    el.onclick = () => { act(); };
    return el;
  };
  const say = (work: Promise<void>) => void work.catch((e: Error) => f.refuse(e.message));

  // The view.
  const view = make("div", "view"), bar = make("div", "bar"), shelf = make("div", "shelf");
  view.setAttribute("aria-label", "Preview. Drag to look around it, scroll or pinch to come nearer");
  const swap = (el: HTMLElement, icon: Icon, name: string) => {
    el.querySelector("path")!.setAttribute("d", icons[icon]);
    el.title = name; el.setAttribute("aria-label", name);
  };
  const pause = button("Pause", () => { tool.view.paused = !tool.view.paused; swap(pause, tool.view.paused ? "play" : "pause", tool.view.paused ? "Play" : "Pause"); }, "pause", true);
  const again = button("Start again", () => tool.view.play(editor.shown, true), "again", true);
  const wind = button("Wind", () => { tool.view.wind = !tool.view.wind; wind.setAttribute("aria-pressed", String(tool.view.wind)); }, "wind");
  wind.setAttribute("aria-pressed", "false");
  const behind = letGo(make("select"));
  behind.setAttribute("aria-label", "Backdrop");
  for (const name of Object.keys(backdrops)) behind.append(new Option(name, name));
  behind.onchange = () => { tool.view.backdrop = behind.value as Backdrop; };
  bar.append(pause, again, wind, behind);
  view.append(bar);
  notesAbove(view, "bottom");
  const fingers = new Map<number, { x: number; y: number }>();
  const span = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  view.onpointerdown = (e) => {
    if (e.composedPath().includes(bar)) return;
    (root.activeElement as HTMLElement | null)?.blur();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    view.setPointerCapture(e.pointerId);
  };
  view.onpointermove = (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const before = fingers.size === 2 ? span() : 0;
    if (fingers.size === 1) tool.view.turn(e.clientX - was.x, e.clientY - was.y);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before) tool.view.nearer(span() / Math.max(1, before));
  };
  view.onpointerup = view.onpointercancel = (e) => { fingers.delete(e.pointerId); };
  view.addEventListener("wheel", (e) => { e.preventDefault(); tool.view.nearer(Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0012))); }, { passive: false });
  view.ondblclick = (e) => { if (!e.composedPath().includes(bar)) tool.view.look(); };
  shelf.addEventListener("wheel", (e) => { if (!e.deltaX) { e.preventDefault(); shelf.scrollLeft += e.deltaY; } }, { passive: false });

  // The settings.
  const side = make("div", "side"), header = make("header"), name = make("input"), acts = make("div", "acts");
  name.setAttribute("aria-label", "Name of the effect");
  name.maxLength = titleLength;
  name.onchange = () => { if (name.value.trim()) say(editor.rename(name.value)); else name.value = editor.name; };
  const done = button("Done", () => tool.close());
  done.classList.add("done");
  header.append(name, done);
  const copy = button("Make a copy", () => { try { say(editor.copy()); } catch (e) { f.refuse((e as Error).message); } });
  const original = button("Back to the original", () => say(editor.reset()));
  const remove = button("Delete", () => say(editor.remove()));
  acts.append(copy, original, remove);
  const cost = make("div", "cost"), fill = make("i"), level = make("b"), numbers = make("span"), advice = make("p");
  const live = make("span", "live");
  live.title = "Projected sprite area after thinning, before depth testing. Bytes cover dynamic instance attributes.";
  let nextReading = 0;
  cost.append(make("div", "", fill), level, " ", numbers, live, advice);
  const settings = make("div", "settings"), layers = make("div", "layers");
  const soft = button("Soft intersections", () => { tool.toggleSoft(); showSoft(); });
  soft.setAttribute("aria-label", "Soft intersections");
  const lit = button("Scene lighting for smoke", () => { tool.toggleLighting(); showSoft(); });
  lit.setAttribute("aria-label", "Scene lighting for smoke");
  const comparison = make("span");
  const showSoft = () => {
    lit.setAttribute("aria-pressed",String(tool.litSmoke));
    lit.textContent = "Scene lighting for smoke · " + (tool.litSmoke ? "On" : "Off");
    const on = tool.soft;
    soft.setAttribute("aria-pressed", String(on));
    soft.textContent = "Soft intersections · " + (on ? "On" : "Off");
    comparison.textContent = (on ? "After" : "Before") + " · This device only";
  };
  settings.append(make("div", "contact", soft, comparison), make("div", "contact", lit, make("span","","In world · This device")));
  settings.append(make("section", "", make("h3", "", "Layers"), layers));

  /** The control being dragged or typed in: the world's answer must not move it. */
  let held = "";
  const updates: (() => void)[] = [];
  function control(it: Control) {
    const row = make("div", "row"), label = make("label", "", it.label), id = "fx-" + it.id.replace(".", "-");
    label.title = it.hint ? it.hint + ". Double-click to put it back" : "Double-click to put it back";
    label.htmlFor = id;
    label.ondblclick = () => { const usual = editor.usual(it.id); if (usual !== undefined && usual !== editor.value(it.id)) say(editor.set(it.id, usual)); };
    row.append(label);
    const shown = (draw: () => void) => updates.push(() => { row.hidden = !editor.applies(it.id); if (!row.hidden && held !== it.id) draw(); });
    const set = (v: number | string | undefined) => { held = ""; say(editor.set(it.id, v)); };
    let moving = false;
    const finish = (v: number, direct = false) => {
      const accept = moving ? editor.dragging === it.id : direct;
      moving = false;
      held = "";
      if (accept && tool.shown) set(v);
      else sync();
    };
    const look = (v: number | string) => {
      if (!tool.shown || (moving && editor.dragging !== it.id)) return;
      moving = true; held = it.id; editor.try(it.id, v); tool.seen(true); worth();
    };
    const begin = () => { moving = false; };
    const cancel = () => {
      if (moving && editor.dragging === it.id) {
        editor.cancel(); held = ""; tool.seen();
      }
    };
    if (it.kind === "number") {
      const slide = make("input"), box = make("input"), value = make("div", "value", box, ...(it.unit ? [make("span", "", it.unit)] : []));
      slide.type = "range"; slide.max = "1000"; slide.id = id;
      box.inputMode = "decimal";
      box.setAttribute("aria-label", it.label + (it.unit ? " in " + it.unit : ""));
      const at = (v: number) => { slide.style.setProperty("--at", toTrack(it, v) / 10 + "%"); slide.setAttribute("aria-valuetext", spoken(it, v) + " " + it.unit); };
      slide.onpointerdown = slide.onkeydown = begin;
      slide.onpointercancel = cancel;
      slide.oninput = () => { const v = fromTrack(it, slide.valueAsNumber); box.value = spoken(it, v); at(v); look(v); };
      slide.onchange = () => finish(fromTrack(it, slide.valueAsNumber));
      box.onfocus = () => { held = it.id; box.select(); };
      box.onblur = () => { if (held === it.id) held = ""; sync(); };
      box.onkeydown = (e) => { if (e.key === "Enter") box.blur(); };
      box.onchange = () => { const v = typed(it, box.value); if (v !== undefined && v !== editor.value(it.id)) set(v); };
      row.append(slide, value);
      shown(() => { const v = Number(editor.value(it.id) ?? it.min); slide.value = String(toTrack(it, v)); box.value = spoken(it, v); at(v); });
    } else if (it.kind === "switch") {
      const box = make("input", "whole");
      box.type = "checkbox"; box.id = id;
      box.onchange = () => set(Number(box.checked));
      row.append(box);
      shown(() => { box.checked = !!editor.value(it.id); });
    } else if (it.kind === "color") {
      const pick = make("input"), box = make("input"), ink = make("div", "ink whole"), optional = it.id === "mid";
      pick.type = "color"; pick.id = id;
      pick.onpointerdown = pick.onkeydown = begin;
      pick.onpointercancel = cancel;
      pick.oninput = () => { box.value = pick.value; look(parseInt(pick.value.slice(1), 16)); };
      pick.onchange = () => finish(parseInt(pick.value.slice(1), 16), true);
      box.setAttribute("aria-label", it.label + " as a number");
      box.maxLength = 7; box.spellcheck = false;
      box.onfocus = () => { held = it.id; box.select(); };
      box.onblur = () => { if (held === it.id) held = ""; sync(); };
      box.onkeydown = (e) => { if (e.key === "Enter") box.blur(); };
      box.onchange = () => { const said = /^#?([a-f0-9]{6})$/i.exec(box.value.trim()); if (said) set(parseInt(said[1], 16)); };
      const value = make("div", "value", box);
      const add = button("Add one", () => set(editor.current.tint)), none = button("Remove", () => set(undefined));
      ink.append(pick, value, ...(optional ? [add, none] : []));
      row.append(ink);
      shown(() => {
        const v = editor.value(it.id) as number | undefined;
        pick.hidden = value.hidden = none.hidden = v === undefined;
        add.hidden = v !== undefined;
        if (v !== undefined) pick.value = box.value = hex(v);
      });
    } else if (it.drawn) {
      label.remove();
      const looks = make("div", "looks");
      looks.setAttribute("role", "group");
      looks.setAttribute("aria-label", it.label);
      const each = it.options.map((o) => {
        const b = make("button", "", drawing(outlines[o]), o);
        b.type = "button";
        b.onclick = () => set(o);
        looks.append(b);
        return b;
      });
      row.append(looks);
      shown(() => { const now = editor.value(it.id); each.forEach((b, i) => b.setAttribute("aria-pressed", String(it.options[i] === now))); });
    } else {
      const list = letGo(make("select", "whole"));
      list.id = id;
      for (const o of it.options) list.append(new Option(o, o));
      list.onchange = () => set(list.value);
      row.append(list);
      shown(() => { list.value = String(editor.value(it.id)); });
    }
    return row;
  }
  for (const part of parts) {
    const box = make("details"), head = make("summary", "", part.title), note = make("small"), rows = make("div", "rows");
    box.open = part.open;
    box.dataset.part = part.id;
    head.append(note);
    rows.append(...part.controls.map(control));
    box.append(head, rows);
    settings.append(box);
    // What the whole effect has says so while its section is closed.
    if (part.of === "effect") updates.push(() => {
      const { style } = editor;
      note.textContent = part.id === "light" ? (style.light ? "On" : "Off") : part.id === "haze" ? (style.haze ? "On" : "Off") : part.id === "sound" ? style.sound : style.burns ? "Burns" : "";
    });
  }
  const footer = make("footer", "", button("Place in the world", () => tool.place("Emitter")), button("Paint a patch", () => tool.place("Paint")));
  side.append(header, acts, cost, settings, footer);
  root.append(make("style", "", particleStyle(wide.media)), make("div", "frame", view, shelf, side));

  function worth() {
    showSoft();
    const it = tool.cost, words = costWords(it);
    cost.dataset.level = it.level;
    fill.style.transform = "scaleX(" + Math.min(1, Math.max(it.share, 0.01)).toFixed(3) + ")";
    level.textContent = words.level;
    numbers.textContent = words.numbers;
    advice.textContent = words.advice;
    advice.hidden = !words.advice;
  }
  const styleFor = (it: Choice) => typeof it.key === "object" ? styleOf({ own: [{ ...it.key.recipe, id: 1, name: it.name }] }, { burst: "Smoke", own: 1 })
    : typeof it.key === "number" ? styleOf(editor.kit, { burst: "Smoke", own: it.key }) : styleOf(editor.kit, it.key);
  let shelved = "", stacked = "";
  function drawShelf() {
    const all = tool.choices, sig = JSON.stringify(all.map((c) => [c.name, typeof c.key === "object" ? 0 : likeness(styleFor(c))])) + all.findIndex((c) => tool.chosen(c));
    if (sig === shelved) return;
    shelved = sig;
    const at = shelf.scrollLeft, fresh = button("New effect", () => { try { say(editor.make("New effect")); } catch (e) { f.refuse((e as Error).message); } });
    fresh.replaceChildren(make("i", "", drawing(icons.plus)), make("span", "", "New"));
    fresh.title = "New effect";
    fresh.setAttribute("aria-label", fresh.title);
    shelf.replaceChildren(fresh);
    let own = true;
    all.forEach((it, i) => {
      if (i === 0 || own !== !!it.own) shelf.append(make("hr"));
      own = !!it.own;
      const tile = button(it.name, () => tool.choose(it.key)), picture = make("i");
      picture.style.background = likeness(styleFor(it));
      tile.replaceChildren(picture, make("span", "", it.name));
      tile.title = it.name;
      tile.setAttribute("aria-pressed", String(tool.chosen(it)));
      shelf.append(tile);
    });
    shelf.scrollLeft = at;
  }
  function drawLayers() {
    const { style } = editor, sig = JSON.stringify([editor.layer, [...editor.hidden], style.layers.map((l, i) => [editor.titleOf(i), l.tint, l.fade])]) + editor.name;
    if (sig === stacked || (root.activeElement as HTMLElement | null)?.closest(".layer")?.matches(":focus-within") && held === "layer") return;
    stacked = sig;
    const rows = style.layers.map((l, i) => {
      const on = i === editor.layer, row = make("div", "layer"), dot = make("i");
      dot.style.background = "linear-gradient(135deg," + hex(l.tint) + "," + hex(l.fade) + ")";
      row.toggleAttribute("data-on", on);
      row.toggleAttribute("data-hidden", editor.hidden.has(i));
      if (on) {
        const title = make("input");
        title.value = editor.titleOf(i); title.maxLength = titleLength;
        title.setAttribute("aria-label", "Name of this layer");
        title.onchange = () => { if (title.value.trim()) say(editor.renameLayer(title.value)); else title.value = editor.titleOf(i); };
        title.onkeydown = (e) => { if (e.key === "Enter") title.blur(); };
        row.append(make("label", "", dot, title));
      } else {
        const pick = button(editor.titleOf(i), () => editor.pick(i));
        pick.prepend(dot);
        row.append(pick);
      }
      const eye = button((editor.hidden.has(i) ? "Show " : "Hide ") + editor.titleOf(i) + " in the preview", () => editor.hide(i), editor.hidden.has(i) ? "hidden" : "eye", true);
      eye.classList.add("eye");
      eye.hidden = style.layers.length < 2;
      row.append(eye);
      return row;
    });
    const many = style.layers.length > 1, room = style.layers.length < maxLayers, foot = make("div", "acts");
    if (room) foot.append(button("Add a layer", () => say(editor.addLayer())), button("Copy", () => say(editor.copyLayer())));
    if (many) foot.append(button("Delete layer", () => say(editor.removeLayer())));
    layers.replaceChildren(...rows, foot);
  }
  function sync() {
    if (!tool.shown || host.hidden) return;
    const own = !editor.sample && !editor.builtIn;
    if (root.activeElement !== name) name.value = editor.name;
    name.disabled = !own;
    copy.hidden = !editor.room;
    original.hidden = !editor.changed;
    remove.hidden = !own;
    const { uses } = editor;
    remove.title = uses ? "Placed " + uses + (uses === 1 ? " time" : " times") + ". Those go on with the default effect most like it" : "";
    drawShelf();
    drawLayers();
    for (const it of updates) it();
    worth();
  }

  const measure = () => {
    if (host.hidden) return;
    const r = view.getBoundingClientRect();
    tool.hole = { x: r.left / innerWidth, y: r.top / innerHeight, w: r.width / innerWidth, h: r.height / innerHeight };
  };
  new ResizeObserver(measure).observe(view);
  addEventListener("resize", measure);
  addEventListener("keydown", (e) => {
    if (host.hidden || !tool.shown) return;
    const target = e.composedPath()[0], text = target instanceof HTMLInputElement && !["range", "checkbox", "color"].includes(target.type);
    if (e.key === "Escape") {
      if (text) target.blur(); else tool.close();
    } else if (!text && (e.ctrlKey || e.metaKey) && (e.code === "KeyZ" || e.code === "KeyY")) {
      held = ""; editor.cancel();
      void (e.code === "KeyY" || e.shiftKey ? f.redo() : f.undo());
    } else {
      // The world's own keys rest: Delete would take what was chosen there, a letter would start a tool.
      if (!text && !(e.ctrlKey || e.metaKey || e.altKey) && !/^F\d/.test(e.key)) e.stopImmediatePropagation();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  document.body.append(host);
  tool.watch(() => { if (tool.shown) sync(); else held = ""; });
  return {
    host,
    /** Each frame. In a headset the wrist has its rows instead. */
    update() {
      const hidden = !tool.shown || tool.inXR;
      if (host.hidden !== hidden) {
        host.hidden = hidden;
        fingers.clear();
        held = "";
        if (!hidden) { measure(); sync(); shelf.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" }); }
      }
      tool.refresh();
      if (hidden) return;
      const now = performance.now();
      if (now >= nextReading) {
        nextReading = now + 250;
        const reading = tool.liveCost;
        if (live.textContent !== reading) live.textContent = reading;
      }
    },
  };
}
