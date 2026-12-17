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

// Shown in Travel for visitors and World Settings for creators. Keep the
// detailed rows collapsed until the player asks to override the world.
export function deviceInputRows(f: Forge, visitor: boolean, refresh: () => void): UiAction[] {
  const device = f.displays.device;
  let open = false;
  const section = visitor ? "travel" : "world-settings";
  const id = "fg-access-device-";
  const rows: UiAction[] = [
    {
      id: id + "open",
      section,
      label: () => "My controls · " + (Object.keys(device.overrides).length ? "Custom" : "Follow world"),
      on: () => open,
      act() {
        open = !open;
        refresh();
      },
    },
  ];
  for (const key of ["desktop", "vr", "touch", "placement"] as const) {
    const name = { desktop: "Desktop", vr: "VR", touch: "Touch", placement: "Prompt" }[key];
    for (const value of choices[key]) {
      rows.push({
        id: id + key + "-" + value.toLowerCase().replace(/[^a-z]/g, ""),
        section,
        hidden: () => !open,
        label: name + " · " + (value === "A" ? "A + trigger (X jumps)" : value),
        on: () => f.displays.inputs[key] === value,
        act() {
          const next = { ...device.overrides };
          if (next[key] === value) delete next[key];
          else Object.assign(next, { [key]: value });
          device.set(next);
          refresh();
        },
      });
    }
  }
  rows.push({
    id: id + "reset",
    section,
    hidden: () => !open,
    label: "Use world defaults",
    act() {
      device.set({});
      refresh();
    },
  });
  return rows;
}
