import { gameHelp, gameWristHelp, actionKeys, faceKeys, slots, readInputs, choices, defaults, USER_ACTION, type Inputs, type ActionBinding } from "./input-map.js";
import type { Forge } from "./forge.js";
import type { UiAction } from "nswp-sdk/ui";

function controlHints(f: Forge, prefix: string, section: string, hidden: () => boolean): UiAction[] {
  const pages = () => gameHelp(f.blockout.state.game?.pieces);
  const rows: UiAction[] = [0, 2, 4].map(i => ({
    id: prefix + "pages-" + i, section, kind: "line",
    hidden: () => hidden() || pages().length <= i,
    label: () => pages().slice(i, i + 2).join(" · "),
    act() {},
  }));
  rows.push({id: prefix + "wrist", section, hidden: () => hidden() || !pages().length,
    kind: "line", label: gameWristHelp, act() {}});
  return rows;
}

// These are projections of the same world setting. A reusable HUD skin
// must never silently remap the player's controls.
export function inputRows(f: Forge, hud: boolean, hidden: () => boolean): UiAction[] {
  const state = () => f.blockout.state;
  const prefix = hud ? "fg-hud-input-" : "fg-access-input-";
  const section = hud ? "forge" : "world-settings";
  const rows: UiAction[] = [];
  const labels = { desktop: "Desktop", vr: "VR", touch: "Touch", placement: "Prompt" };
  const save = async (inputs: Inputs) => {
    const { inputs: _, ...world } = state();
    try {
      await f.change(Object.keys(inputs).length ? { ...world, inputs: readInputs(inputs) } : world);
    } catch (e) {
      f.refuse((e as Error).message);
    }
  };
  const groups: (keyof typeof choices)[] = hud ? ["touch", "placement"] : ["desktop", "vr", "touch"];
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
          await save(next.inputs);
        },
      });
    }
  }
  for (const slot of slots) {
    const id = prefix + slot + "-";
    const current = () => state().inputs?.[slot];
    const other = () => state().inputs?.[slot === "aux" ? "alt" : "aux"];
    const present = () => hidden() || !current();
    const put = (binding: ActionBinding) => save({ ...state().inputs, [slot]: binding });
    if (hud) {
      rows.push({
        id: id + "label", section, kind: "line", hidden: present,
        label: () => "Touch · " + current()?.name + " · " + current()?.desktop + " / " + current()?.vr,
        act() {},
      });
      continue;
    }
    let expanded = false;
    const details = () => hidden() || !expanded;
    rows.push({
      id: id + "edit", section, hidden, on: () => expanded,
      label: () => {
        const a = current();
        return a ? a.name + " · " + a.desktop + " / " + a.vr : "Add action " + (slot === "aux" ? "1" : "2");
      },
      act() { expanded = !expanded; f.refreshActions(); },
    }, {
      id: id + "name", section, hidden: details, kind: "field", holds: () => current()?.name ?? "",
      label: () => current() ? "Rename · " + current()?.name : "Name and touch label",
      act(value) {
        if (!value?.trim()) return;
        const base = current() ?? {
          desktop: other()?.desktop === "H" ? "J" : "H",
          vr: other()?.vr === "B" ? "Y" : "B",
        };
        return put({ ...base, name: value.trim() });
      },
    });
    for (const key of ["desktop", "vr"] as const) {
      for (const value of key === "desktop" ? actionKeys : faceKeys)
        rows.push({
          id: id + key + "-" + value.toLowerCase(), section,
          hidden: () => details() || !current(),
          label: (key === "desktop" ? "Desktop · " : "VR · ") + value,
          on: () => current()?.[key] === value,
          act: () => put({ ...current()!, [key]: value }),
        });
    }
    rows.push({
      id: id + "remove", section, tone: "warn", hidden: () => details() || !current(),
      label: () => "Remove " + current()?.name,
      act() {
        if (state().signs?.some(p => p.input === slot) || f.displays.draft.input === slot)
          return f.refuse("Change the linked button input before removing this action.");
        const inputs = { ...state().inputs };
        delete inputs[slot];
        return save(inputs);
      },
    });
  }
  rows.push(...controlHints(f, prefix, section, hidden));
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
  rows.push(...controlHints(f, id, section, () => !open));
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
          if (next.desktop && slots.some(slot => {
            const a = f.blockout.state.inputs?.[slot];
            return a && next.desktop!.split(" / ").includes(a.desktop);
          })) return f.refuse("That key is already used by another action.");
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
