import { choices, defaults, USER_ACTION, type Inputs } from "./input-map.js";
import type { Forge } from "./forge.js";
import type { UiAction } from "nswp-sdk/ui";

// These are projections of the same world setting. A reusable HUD skin
// must never silently remap the player's controls.
export function inputRows(f: Forge, hud: boolean, hidden: () => boolean): UiAction[] {
  const state = () => f.blockout.state;
  const prefix = hud ? "fg-hud-input-" : "fg-access-input-";
  const section = hud ? "forge" : "world-settings";
  const rows: UiAction[] = [];
  const labels = { desktop: "Desktop", vr: "VR", touch: "Touch", placement: "Prompt" };
  const groups: (keyof Inputs)[] = hud ? ["touch", "placement"] : ["desktop", "vr", "touch"];
  for (const key of groups) {
    for (const option of choices[key]) {
      rows.push({
        id: prefix + key + "-" + option.replace(/[^a-z]/gi, "").toLowerCase(),
        section,
        hidden,
        label: labels[key] + " · " + (option === "A" ? "A + trigger (X jumps)" : option),
        on: () => (state().inputs?.[key] ?? defaults[key]) === option,
        async act() {
          const next = { ...state(), inputs: { ...state().inputs, [key]: option } };
          if (option === defaults[key]) delete next.inputs[key];
          const { inputs, ...world } = next;
          await f.change(Object.keys(inputs).length ? next : world);
        },
      });
    }
  }
  rows.unshift({
    id: prefix + "source",
    section,
    hidden,
    kind: "line",
    label: USER_ACTION + (hud ? " · Shown within reach" : " · Buttons, gates and valves"),
    act() {},
  });
  return rows;
}
