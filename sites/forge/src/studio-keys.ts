// The Studio's keys at a desk. They run the same rows as its buttons. Set up
// with the editor's first rows, ahead of the world's own keys, so that E
// extrudes a face here and never digs a hole in the ground behind it.
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { forField } from "./list-keys.js";
import { desktop } from "./panel-layout.js";
import { modes, ONLY_BOXES, pressed } from "./studio-layout.js";

const views: Record<string, string> = { Numpad1: "look-front", Numpad3: "look-right", Numpad7: "look-top", KeyF: "recenter", Home: "recenter" };
// G as in Blender. M, S and R are the letters of the small toolbar beside the axes, so merging points takes Shift M.
const widgets = { KeyG: "move", KeyM: "move", KeyR: "rotate", KeyS: "scale" } as const;

/** What a key does now: the rows to try in order, or a widget to choose. */
export function studioKey(e: Pick<KeyboardEvent, "code" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey">): { rows: string[] } | { widget: "move" | "rotate" | "scale" } | undefined {
  if (e.altKey) return;
  const ctrl = e.ctrlKey || e.metaKey, plain = !ctrl && !e.shiftKey;
  if (plain && e.code in widgets) return { widget: widgets[e.code as keyof typeof widgets] };
  if (plain && e.code in views) return { rows: ["fg-studio-" + views[e.code]] };
  const digit = /^Digit([1-4])$/.exec(e.code);
  if (plain && digit) return { rows: ["fg-studio-mesh-" + modes[Number(digit[1]) - 1][0]] };
  const letter = e.code === "Delete" || e.code === "Backspace" ? "X" : e.code.startsWith("Key") ? e.code.slice(3) : "";
  const press = (ctrl ? "Ctrl " : "") + (e.shiftKey ? "Shift " : "") + letter;
  const rows = pressed.find(([p]) => p === press)?.[1];
  return letter && rows ? { rows } : undefined;
}

export function studioKeys(kit: WorldKit, f: Forge) {
  if (typeof addEventListener === "undefined" || typeof matchMedia === "undefined") return;
  // The Studio has its own panels on a wide screen (studio-shell.ts), so the world's sheet stays shut there from the first press on.
  const wide = matchMedia(desktop), fits = () => { f.studioShell = wide.matches; };
  fits();
  wide.addEventListener("change", fits);
  addEventListener("keydown", e => {
    if (!f.studioShell || !f.bench?.active || f.inXR || f.playing || f.transitioning || kit.editorCovered?.() || e.isComposing) return;
    // The kit refuses the browser Ctrl with a game key, so that it can't close the page (keep-open.ts). Nobody has used it yet.
    if (e.defaultPrevented && !e.ctrlKey && !e.metaKey) return;
    if (forField(e)) return;
    // An import or the clay trial has tools of its own.
    if (f.bench.importedHistory) return;
    if (e.code === "Escape" && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
        !f.handles?.dragging && f.bench.escape()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const does = studioKey(e);
    if (!does) {
      // A plain letter that means nothing here must not reach the world's tools.
      if (/^(Key[VHBE]|Bracket(Left|Right))$/.test(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopImmediatePropagation();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if ("widget" in does) {
      f.setTransformTool(does.widget);
      return;
    }
    if (!does.rows.some(id => kit.controls.run(id)) && /^Digit[2-4]$/.test(e.code)) kit.controls.say(ONLY_BOXES);
  }, true);
}
