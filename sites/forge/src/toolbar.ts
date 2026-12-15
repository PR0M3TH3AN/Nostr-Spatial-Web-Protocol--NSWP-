import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Tool } from "./blockout.js";

// Shortcuts to the same tools as the wrist menu. Keep the arch and the visitor's shortcuts available.
export function toolbar(kit: WorldKit, f: Forge) {
  const c = kit.controls;
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Forge workspace");
  host.hidden = true;
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host { position:fixed; right:12px; top:82px;align-items:flex-end; z-index:9; font:500 12px system-ui,sans-serif; color:#f3f5fa;
      display:flex; flex-direction:column; gap:6px; max-width:calc(100vw - 24px); user-select:none; }
    :host([hidden]){ display:none }
    nav,output{background:#192029f2;border:1px solid #ffffff26;box-shadow:0 4px 12px #0003;border-radius:9px;padding:4px}
    nav {width:fit-content;display:flex;flex-direction:column;gap:2px}
    button{font:inherit;border:0;padding:0 10px;border-radius:5px;display:flex;align-items:center;gap:10px;
      text-align:left;background:transparent;color:inherit;cursor:pointer;min-height:36px;touch-action:manipulation}
    button[hidden]{display:none}
    button:hover,button:focus-visible{background:#35414f}
    button[aria-pressed=true]{background:#ffb258;color:#14191f}
    button:nth-child(3),button:nth-child(8),button:nth-child(10){border-top:1px solid #ffffff26}
    button svg{width:18px;height:18px;flex-shrink:0}
    output {font:11px ui-monospace,monospace;width:fit-content;padding:7px 9px;pointer-events:none}
    @media(max-width:760px),(max-height:600px){
      :host{left:8px;right:auto;align-items:flex-start;top:72px;max-width:calc(100vw - 16px);}
      nav{flex-direction:row;overflow:auto;max-width:100%;box-sizing:border-box}
      button{min-width:47px;min-height:46px;justify-content:center;flex-direction:column;gap:2px;font-size:10px;padding:1px 5px}
      button:nth-child(n){border:0}
    }
    @media(max-height:420px){:host{top:6px;left:20%;max-width:56%} output{display:none}}
  `;
  const nav = document.createElement("nav"),
    meter = document.createElement("output");
  const states: (() => void)[] = [];
  function button(text: string, path: string, act: () => void, on?: () => boolean) {
    const el = document.createElement("button");
    el.type = "button";
    el.title = text;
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
    el.onclick = () => {
      act();
      refresh();
    };
    if (on) states.push(() => el.setAttribute("aria-pressed", String(on())));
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
  button("Worlds", "M3 6h7l2 2h9v12H3zM3 11h18", () => kit.editMenu?.("my-worlds"));
  button("Editor", "M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M9 15v6", () => kit.editMenu?.("forge"));
  button(
    "Select",
    "M5 3l14 10-7 1-4 7z",
    () => tool("select"),
    () => f.blockout.tool === "select",
  );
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
  button(
    "Light",
    "M9 18h6v-3a7 7 0 1 0-6 0zM10 21h4",
    () => tool("light"),
    () => f.blockout.tool === "light",
  );
  button(
    "View",
    "M2 12Q12-2 22 12 12 26 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    () => f.toggleView(),
    () => f.view.active,
  );
  const walk = button(
    "Walk",
    "M12 22Q-2 3 12 3t0 19M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    () => f.walkHere(),
    () => f.view.landing,
  );
  button("Undo", "M4 10h10a5 5 0 0 1 0 10H9M10 4l-6 6 6 6", () => void f.undo());
  button("Redo", "M20 10H10a5 5 0 0 0 0 10h5M14 4l6 6-6 6", () => void f.redo());
  shadow.append(style, nav, meter);
  document.body.append(host);
  c.subscribe(refresh);
  refresh();
  let prior = "",
    scale = 0,
    snap = 0;
  return () => {
    const hidden = !!kit.editorCovered?.() || !!document.pointerLockElement;
    if (host.hidden !== hidden) host.hidden = hidden;
    if (hidden) return;
    if (walk.hidden === f.view.active) {
      walk.hidden = !f.view.active;
      refresh();
    }
    const b = f.blockout;
    if (!b.drawing && b.snap === snap && scale === f.group.scale.x) return;
    snap = b.snap;
    scale = b.drawing ? 0 : f.group.scale.x;
    const text = b.dimensions || (f.view.active ? "1∶" + Math.round(1 / f.group.scale.x) + "  ·  " : "") + "Snap " + b.snap / 1000 + " m";
    if (text !== prior) {
      meter.textContent = text;
      prior = text;
    }
  };
}
