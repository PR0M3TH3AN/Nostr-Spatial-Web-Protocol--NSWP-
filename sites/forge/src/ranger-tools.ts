import { dialogueTools } from "./dialogue-tools.js";
import { greetingDraft } from "./ranger-draft.js";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Studio } from "./voxel/studio.js";
import type { UiAction } from "nswp-sdk/ui";
import {
  stationLines,
  type StationLine,
  stationActor,
  newRanger,
  rangerPresets,
  shuffleVoice,
  dials,
  type Dial,
} from "./ranger.js";
import { radioFor } from "./ranger-radio.js";

export function rangerTools(
  kit: WorldKit,
  f: Forge,
  add: (row: UiAction) => void,
  change: (fn: (s: Studio) => void) => Promise<void>,
  overview: () => boolean,
) {
  let station = false,
    response: StationLine | undefined;
  let discarding: "actor" | "radio" | undefined;
  let editing = false,
    selected: Dial = "pitch";
  const locks = new Set<Dial>();
  const current = () => f.blockout.state.ranger;
  const radio = radioFor(kit, f);
  const show = () => editing && !!current() && !!f.blockout.state.dive;
  const draft = greetingDraft(kit, f, radio, show, add, change);
  const graph = dialogueTools(f, kit, add, change, () => show() && !discarding && !station, draft, radio);
  function exit() {
    graph.close();
    station = false;
    response = undefined;
    discarding = undefined;
    draft.cancel();
    editing = false;
    radio.stop();
  }
  function button(id: string, label: UiAction["label"], act: UiAction["act"], extra: Partial<UiAction> = {}) {
    add({
      id: "fg-hud-radio-" + id,
      label,
      act,
      ...extra,
      hidden: () => !show() || draft.open() || graph.open() || station || !!discarding || !!extra.hidden?.(),
    });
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
  button("messages", "Station responses", () => {
    station = true;
    response = undefined;
    kit.controls.add();
  });
  const labels: Record<StationLine, string> = {
    low: "Low air",
    filled: "Refill successful",
    far: "Too far away",
    submerged: "Still underwater",
    full: "Tank already full",
    empty: "No filters left",
  };
  function stationRow(
    id: string,
    label: UiAction["label"],
    act: UiAction["act"],
    visible: () => boolean,
    kind?: UiAction["kind"],
    holds?: () => string,
  ) {
    add({
      id: "fg-hud-message-" + id,
      label,
      act,
      kind,
      ...(holds ? { holds } : {}),
      hidden: () => !show() || !station || draft.open() || !visible(),
    });
  }
  const selectedMessage = () => !!response;
  stationRow(
    "back",
    () => (response ? "‹ Responses / " + labels[response] : "‹ Ranger radio"),
    () => {
      if (response) response = undefined;
      else station = false;
      radio.stop();
      kit.controls.add();
    },
    () => true,
  );
  for (const key of Object.keys(labels) as StationLine[])
    stationRow(
      key,
      labels[key] + "  ›",
      () => {
        response = key;
        kit.controls.add();
      },
      () => !response,
    );
  const line = (r: NonNullable<Studio["ranger"]> = current()!, k = response!) => r.responses?.[k] ?? stationLines[k];
  stationRow(
    "current",
    () => line(),
    () => {},
    selectedMessage,
    "line",
  );
  stationRow(
    "listen",
    "Listen",
    () => radio.say(current()!, line(), response === "low" ? "preview-warning" : "preview"),
    selectedMessage,
  );
  stationRow(
    "text",
    "New response · 120 characters",
    (text) =>
      change((s) => {
        (s.ranger!.responses ??= {})[response!] = text ?? "";
      }),
    selectedMessage,
    "field",
    () => line() ?? "",
  );
  stationRow(
    "dictate",
    "Dictate response…",
    () => {
      const key = response!,
        before = line();
      return draft.begin({
        title: "response",
        read: (s) => s.ranger && line(s.ranger, key),
        write(s, text) {
          if (line(s.ranger!, key) !== before) throw Error("Response changed. Reopen the line.");
          (s.ranger!.responses ??= {})[key] = text;
        },
      });
    },
    selectedMessage,
  );
  stationRow(
    "reset",
    "Use default response",
    () =>
      change((s) => {
        delete s.ranger!.responses![response!];
        if (!Object.keys(s.ranger!.responses!).length) delete s.ranger!.responses;
      }),
    () => !!response && !!current()?.responses?.[response],
  );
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
    "Change the greeting · 120 characters",
    (text) =>
      change((s) => {
        s.ranger!.greeting = text?.trim() ?? "";
      }),
    { kind: "field", holds: () => current()?.greeting ?? "" },
  );
  button("dictate", "Dictate greeting…", () => draft.begin());
  const stations = () =>
    f.blockout.state.signs?.filter((p) => p.action === "start" && p.channel === f.blockout.state.dive) ?? [];
  const actorOnly = () => !show() || !current()?.actor;
  button(
    "place",
    () => (current()?.actor ? "Switch to radio only" : "Place ranger at air station"),
    async () => {
      if (current()?.actor?.dialogue) {
        discarding = "actor";
        kit.controls.add();
        return;
      }
      const home = stations()[0];
      if (!current()?.actor && !home) return kit.controls.say("Add a Start sign on the air station channel first.");
      await change((s) => {
        if (s.ranger!.actor) delete s.ranger!.actor;
        else s.ranger!.actor = stationActor(crypto.randomUUID().replaceAll("-", "").slice(0, 12), home!.id);
      });
    },
  );
  button(
    "name",
    () => "Rename " + current()?.actor?.name,
    (text) =>
      change((s) => {
        s.ranger!.actor!.name = text ?? "";
      }),
    { kind: "field", holds: () => current()?.actor?.name ?? "", hidden: actorOnly },
  );
  button(
    "home",
    () =>
      "Station · " + (stations().find((p) => p.id === current()?.actor?.station)?.text ?? "Choose a Start sign") + " ›",
    () => {
      const list = stations();
      if (!list.length) return kit.controls.say("Add a Start sign on the air station channel first.");
      return change((s) => {
        const a = s.ranger!.actor!;
        a.station = list[(list.findIndex((p) => p.id === a.station) + 1) % list.length]!.id;
      });
    },
    { hidden: actorOnly },
  );
  button(
    "directions",
    () => "Directions · " + current()?.actor?.directions,
    (text) =>
      change((s) => {
        s.ranger!.actor!.directions = text ?? "";
      }),
    { kind: "field", holds: () => current()?.actor?.directions ?? "", hidden: actorOnly },
  );
  button(
    "trail",
    () => "Trail after refill · " + (current()?.actor?.trail ?? "Off") + " ›",
    () =>
      change((s) => {
        const a = s.ranger!.actor!;
        const channels = [
          ...new Set(
            s.signs?.filter((p) => p.action === "none" && p.next && p.channel !== s.dive).map((p) => p.channel),
          ),
        ];
        const n = channels[channels.indexOf(a.trail ?? 0) + 1];
        if (n) a.trail = n;
        else delete a.trail;
        if (!channels.length) kit.controls.say("Add a sign with alternate text on another channel.");
      }),
    { hidden: actorOnly },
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
  add({
    id: "fg-hud-radio-keep",
    label: "‹ Keep dialogue",
    hidden: () => !show() || !discarding,
    act() {
      discarding = undefined;
      kit.controls.add();
    },
  });
  add({
    id: "fg-hud-radio-drop",
    label: () => (discarding === "actor" ? "Remove actor and dialogue" : "Remove radio and dialogue"),
    tone: "warn",
    hidden: () => !show() || !discarding,
    async act() {
      const whole = discarding === "radio";
      if (whole) exit();
      discarding = undefined;
      await change((s) => {
        if (whole) delete s.ranger;
        else delete s.ranger!.actor;
      });
    },
  });
  button("remove", "Remove ranger radio", async () => {
    if (current()?.actor?.dialogue) {
      discarding = "radio";
      kit.controls.add();
      return;
    }
    exit();
    await change((s) => {
      delete s.ranger;
    });
  });
  return { show, exit, update: draft.update };
}
