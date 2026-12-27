import type { UiAction } from "nswp-sdk/ui";
import type { Mark } from "./mesh-bench-session.js";
import type { Study } from "./mesh-bench-studies.js";
import { brush, type Tool } from "./mesh-hands.js";
import type { HandDriver } from "./mesh-hands-driver.js";

export type AskClaude = (selection: { study: Study; mark: Mark }) => void;
const words: Record<Tool, string> = {
  grab: "Grab", smooth: "Smooth", inflate: "Inflate", pinch: "Pinch", crease: "Crease",
  face: "Face", extrude: "Pull out", cut: "Cut loop", edge: "Line", point: "Point",
};

// Reuse the Edit mesh page of the existing wrist and the Studio inspector.
export function meshPanel(
  add: (row: UiAction) => void, hands: HandDriver, xr: () => boolean,
  change: () => void, centre: () => void, ask: () => AskClaude | undefined,
) {
  const row = (key: string, action: Omit<UiAction, "id">) => add({ id: "fg-studio-mesh-bench-" + key, ...action });
  const clay = () => brush(hands.tool);
  row("title", {
    kind: "line", act() {},
    label: () => (hands.name ?? "Opening…") + " · " + words[hands.tool] + " · This visit only",
  });
  row("help", {
    kind: "line", act() {},
    label: () => hands.error || (hands.tool === "cut" ? "Choose a line. Release to cut halfway." :
      xr() ? "Grip to pull · Two grips to lift, turn and size" : "Drag to shape · Right drag to turn · Scroll to size"),
  });
  row("undo", { label: "Undo", icon: "rewind", act: () => hands.history(), hidden: () => !hands.canUndo });
  row("redo", { label: "Redo", act: () => hands.history(true), hidden: () => !hands.canRedo });
  for (const key of Object.keys(words) as Tool[]) {
    row(key, { label: words[key], hidden: () => clay() !== brush(key), on: () => hands.tool === key,
      act: () => hands.choose(key) });
  }
  row("mode", { label: () => clay() ? "Lines" : "Clay", act: () => hands.choose(clay() ? "face" : "grab") });
  row("mirror", { label: "Mirror", hidden: () => !clay(), on: () => hands.mirror,
    act() { hands.cancel(); hands.mirror = !hands.mirror; change(); } });
  row("size", {
    label: "Brush size", kind: "slider", hidden: () => !clay() || !hands.committed,
    slider: { max: () => 48, value: () => Math.max(0, Math.min(48, Math.round(hands.radius * 100 / (hands.committed?.span || 1)) - 2)),
      text: () => Math.round(hands.radius) + " mm" },
    act(value) {
      const n = Number(value);
      if (!hands.committed || !Number.isInteger(n) || n < 0 || n > 48) return;
      hands.cancel();
      hands.radius = hands.committed.span * (n + 2) / 100;
      change();
    },
  });
  row("centre", { label: "Bring back", act: centre });
  for (const name of ["Mug", "Chair", "Hand"] as const) {
    row(name.toLowerCase(), { label: name, on: () => hands.name === name, act: () => hands.open(name) });
  }
  row("ask", {
    label: "Ask Claude", hidden: () => !hands.selected,
    act() {
      const fn = ask();
      if (!fn) {
        hands.error = "Claude isn’t connected. Nothing was sent.";
        change();
      } else if (hands.ready && hands.name && hands.selected) {
        fn({ study: hands.name, mark: structuredClone(hands.selected) });
      }
    },
  });
}
