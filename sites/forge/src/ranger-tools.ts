import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Studio } from "./voxel/studio.js";
import type { UiAction } from "nswp-sdk/ui";
import { newRanger, rangerPresets, shuffleVoice, dials, type Dial } from "./ranger.js";
import { radioFor } from "./ranger-radio.js";

export function rangerTools(
  kit: WorldKit,
  f: Forge,
  add: (row: UiAction) => void,
  change: (fn: (s: Studio) => void) => Promise<void>,
  overview: () => boolean,
) {
  let editing = false,
    selected: Dial = "pitch";
  const locks = new Set<Dial>();
  const current = () => f.blockout.state.ranger;
  const radio = radioFor(kit, f);
  const show = () => editing && !!current() && !!f.blockout.state.dive;
  function exit() {
    editing = false;
    radio.stop();
  }
  function button(id: string, label: UiAction["label"], act: UiAction["act"], extra: Partial<UiAction> = {}) {
    add({ id: "fg-hud-radio-" + id, hidden: () => !show(), label, act, ...extra });
  }
  add({
    id: "fg-hud-radio",
    hidden: () => show() || !overview() || !f.blockout.state.dive,
    label: () => (current() ? "Ranger radio · Edit voice" : "Add ranger radio"),
    act: async () => {
      if (!current())
        await change((s) => {
          s.ranger = newRanger();
        });
      editing = !!current();
      kit.controls.add();
    },
  });
  button("back", "‹ Game HUD", exit);
  button("listen", "Listen to greeting", () => radio.say(current()!, current()!.greeting, "preview"), {
    tone: "primary",
  });
  button(
    "text",
    () => current()?.greeting ?? "",
    () => {},
    { kind: "line" },
  );
  button(
    "line",
    "New greeting · up to 120 characters",
    (text) =>
      change((s) => {
        s.ranger!.greeting = text?.trim() ?? "";
      }),
    { kind: "field" },
  );
  for (const [name, preset] of Object.entries(rangerPresets))
    button(name, "Use " + name + " preset", () =>
      change((s) => {
        s.ranger!.voice = { ...preset };
      }),
    );
  const keys = Object.keys(dials) as Dial[];
  button(
    "dial",
    () => dials[selected][0] + " · " + current()?.voice[selected] + "   ›",
    () => {
      selected = keys[(keys.indexOf(selected) + 1) % keys.length]!;
    },
  );
  for (const sign of [-1, 1])
    button(
      sign < 0 ? "down" : "up",
      () => (sign < 0 ? "− " : "+ ") + dials[selected][3] + " " + dials[selected][0],
      () =>
        change((s) => {
          const [, min, max, step] = dials[selected],
            v = s.ranger!.voice;
          v[selected] = Math.max(min, Math.min(max, v[selected] + step * sign));
        }),
    );
  button(
    "lock",
    () => (locks.has(selected) ? "Unlock " : "Lock ") + dials[selected][0] + " for shuffle",
    () => {
      if (locks.has(selected)) locks.delete(selected);
      else locks.add(selected);
    },
    { on: () => locks.has(selected) },
  );
  button("shuffle", "Shuffle unlocked settings", () =>
    change((s) => {
      s.ranger!.voice = shuffleVoice(s.ranger!.voice, locks);
    }),
  );
  button("remove", "Remove ranger radio", async () => {
    exit();
    await change((s) => {
      delete s.ranger;
    });
  });
  return { show, exit };
}
