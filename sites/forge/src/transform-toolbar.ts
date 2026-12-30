import { toolPaths, toolStroke } from "./tool-icons.js";
import { gripsFor, transformTools, type Operation, type Subject, type TransformTool } from "./transform-handles.js";
import { chosenModel, copyScope, editChosen } from "./model-choice.js";
import type { Forge } from "./forge.js";

// The owner, 27 December 2026: no menu buttons that step a move, a turn or a size. Widgets in the scene, chosen on a small toolbar
// beside the axes. This is that toolbar. The wrist has the same three choices (tools.ts, arm-workspace.ts).

export const toolNames: Record<TransformTool, string> = { move: "Move", scale: "Scale", rotate: "Rotate" };
export const toolIcons = { move: "Move", scale: "Scale", rotate: "Rotate" } as const;
/** Letters that work while something is chosen. */
export const toolKeys: Record<string, TransformTool> = { KeyM: "move", KeyS: "scale", KeyR: "rotate" };

/** Shift and this letter, as in the Studio. */
export const duplicateKey = "KeyD";

/** A piece just drawn is chosen too, though its drawing tool is still in hand. */
export const drawnPiece = (f: Pick<Forge, "blockout">) =>
  ["wall", "room", "floor", "path"].includes(f.blockout.tool ?? "") && !f.blockout.drawing && !!f.blockout.selectedBlock;
/** The grips the chosen thing has, or undefined where nothing is chosen. */
export const gripsNow = (f: Pick<Forge, "blockout" | "handles">) => f.handles.source?.heightDot ? undefined : f.handles.source?.axes ?? (drawnPiece(f) ? "xyzrs" : undefined);

export const transformStyle = (wide: string) => `
    .grips{position:fixed;z-index:1;display:flex;gap:3px;padding:4px;box-sizing:border-box;pointer-events:auto;
      border:1px solid var(--line);background:var(--panel);border-radius:10px;box-shadow:0 3px 10px #0003;right:84px;bottom:20px;max-width:calc(100vw - 92px)}
    .grips button{width:52px;min-width:46px;height:48px;min-height:48px;padding:0;justify-content:center;border-radius:7px}
    .grips button{flex:0 1 52px}
    .grips button svg{width:21px;height:21px}
    .grips button[hidden]{display:none}
    :host([data-explore]) .grips,:host([data-expanded]) .grips{display:none}
    @media ${wide}{
      .grips{right:calc(var(--edge) + 6px);bottom:18px}
      :host([data-axes]) .grips{right:calc(var(--edge) + 104px)}
      .grips button{flex:none;width:auto;min-width:0;height:36px;min-height:36px;padding:0 9px 0 7px}
      .grips button svg{width:19px;height:19px}
      /* The hint in the middle ends before them. */
      :host([data-grips]) output{max-width:max(218px,calc(100vw - 760px))}
    }
    /* With a model chosen they are five, and there is no room for the hint in the middle. It starts beside the tools. */
    @media ${wide} and (max-width:1640px){
      :host([data-grips=model]) output{left:186px;transform:none;max-width:max(218px,calc(100vw - 770px))}
    }
    @media ${wide} and (max-width:1240px){:host([data-grips]) output strong{border:0;padding:0}}`;

/** Move, scale, rotate, just left of the axes, and Duplicate where a model is chosen. It is there only while something is chosen. */
export function transformToolbar(f: Forge, twice?: { hidden(): boolean; act(): void }) {
  const box = document.createElement("div");
  box.className = "grips";
  box.hidden = true;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Move, scale or rotate");
  const make = (name: string, key: string, path: string, act: () => void) => {
    const el = document.createElement("button"), svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"),
      shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.type = "button";
    el.title = name + " (" + key + ")";
    el.setAttribute("aria-label", name);
    el.setAttribute("aria-keyshortcuts", key.replace(" ", "+"));
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", stroke: "currentColor", "stroke-width": String(toolStroke), "stroke-linejoin": "round", "stroke-linecap": "round", fill: "none", "aria-hidden": "true" })) svg.setAttribute(k, v);
    shape.setAttribute("d", path);
    svg.append(shape);
    el.append(svg, name);
    el.onclick = () => {
      el.blur();
      if (!f.transitioning) act();
    };
    box.append(el);
    return el;
  };
  const buttons = transformTools.map((tool) => {
    const [key] = Object.entries(toolKeys).find(([, t]) => t === tool)!, el = make(toolNames[tool], key.slice(-1), toolPaths[toolIcons[tool]], () => f.setTransformTool(tool));
    el.dataset.grip = tool;
    return el;
  });
  const again = twice && make("Duplicate", "Shift D", toolPaths.Copy, twice.act);
  if (again) again.hidden = true;
  // A model of the world has its way to the Studio beside them.
  const edit = make("Edit copy", "double-click", toolPaths.Studio, () => { editChosen(f); });
  edit.dataset.grip = "edit";
  edit.removeAttribute("aria-keyshortcuts");
  edit.hidden = true;
  return {
    box,
    /** A model is chosen: Duplicate and "Edit copy" stand beside the three. */
    get model() { return !edit.hidden; },
    update(shown: boolean) {
      const axes = shown ? gripsNow(f) : undefined, model = axes && chosenModel(f)?.name;
      if (box.hidden !== !axes) box.hidden = !axes;
      if (edit.hidden !== !model) edit.hidden = !model;
      const title = model ? "Edit a copy of " + model + " in the Studio (double-click) · " + copyScope(f) : "";
      if (edit.title !== title) edit.title = title;
      if (!axes) return;
      // With a drawing tool in hand none is pressed: the next drag still draws.
      if (again && again.hidden !== twice!.hidden()) again.hidden = !again.hidden;
      const on = f.handles.source ? f.handles.usable : undefined;
      transformTools.forEach((tool, i) => {
        const el = buttons[i]!, pressed = String(on === tool), off = !gripsFor(axes, tool);
        if (el.getAttribute("aria-pressed") !== pressed) el.setAttribute("aria-pressed", pressed);
        if (el.disabled !== off) el.disabled = off;
      });
    },
  };
}

/**
 * The arrow keys on the chosen thing, for whoever doesn't use a pointer: they move it, turn it or size it, by the tool that is
 * chosen. Left, right, up and down go the way they point on the screen. `right`: where the screen's right is on the map (x, z).
 */
export function keyStep(code: string, shift: boolean, tool: TransformTool, s: Pick<Subject, "axes" | "step" | "angle">, right: { x: number; z: number }): [Operation, number] | undefined {
  const step = shift ? 10 : s.step > 1 ? s.step : 100, side = code === "ArrowRight" ? 1 : code === "ArrowLeft" ? -1 : 0,
    up = code === "ArrowUp" ? 1 : code === "ArrowDown" ? -1 : 0, lift = code === "PageUp" ? 1 : code === "PageDown" ? -1 : 0;
  if (!side && !up && !lift) return;
  if (tool === "rotate") return s.axes.includes("r") && !lift ? ["turn", (up || -side) * (shift ? 1 : s.angle > 1 ? s.angle : 15)] : undefined;
  if (tool === "scale") return s.axes.includes("s") && !lift ? ["size", up + side > 0 ? (shift ? 1.01 : 1.1) : shift ? .99 : .9] : undefined;
  if (lift) return s.axes.includes("y") ? ["y", lift * step] : undefined;
  // The screen's right and its far side, each on the map's nearer axis.
  const alongX = Math.abs(right.x) >= Math.abs(right.z);
  const [axis, sign] = side ? (alongX ? ["x", Math.sign(right.x)] as const : ["z", Math.sign(right.z)] as const) :
    (alongX ? ["z", -Math.sign(right.x)] as const : ["x", Math.sign(right.z)] as const);
  return s.axes.includes(axis) ? [axis, (side || up) * sign * step] : undefined;
}
