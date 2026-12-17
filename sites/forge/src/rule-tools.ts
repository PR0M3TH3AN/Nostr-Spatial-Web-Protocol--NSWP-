import type { UiAction } from "nswp-sdk/ui";
import type { Circuits } from "./circuits.js";
import type { Studio } from "./voxel/studio.js";
import { areaEvent, describe, events, limit, receivers, traceLabel, type PlayEvent, type PlayRule } from "./play-rules.js";

// This subpage is made of normal Forge actions. Both the wrist and desktop
// inspector are looking at the same rule, including during undo and redo.
export function ruleTools(
  state: () => Studio, trace: Circuits["trace"], add: (row: UiAction) => void,
  change: (apply: (s: Studio) => void) => Promise<void>,
  refresh: () => void, home: () => boolean,
) {
  let selected = -1, picking = false, opened = false, tracing = false;
  const list = () => state().rules ?? [];
  const card = () => list()[selected];
  const reset = () => { selected = -1; picking = opened = tracing = false; };
  const editing = () => !!card() && !picking;
  function row(id: string, label: UiAction["label"], act: UiAction["act"],
    when: () => boolean, extra: Partial<UiAction> = {}) {
    add({ id: "fg-hud-rule-" + id, label, act, hidden: () => !opened || !when(), ...extra });
  }
  add({
    id: "fg-hud-rules", hidden: () => opened || !home(),
    label: () => "Director rules · " + list().length + " / " + limit,
    act() { opened = true; refresh(); },
  });
  row("back", () => picking ? "‹ Cancel" : card() ? "‹ All rules" : "‹ Game HUD", () => {
    if (picking) picking = false;
    else if (card()) selected = -1;
    else reset();
    refresh();
  }, () => true);
  const overview = () => !card() && !picking;
  for (let i = 0; i < limit; i++) {
    row("open-" + i, () => list()[i] ? (i+1) + " · " + describe(list()[i]) : "", () => {
      selected = i;
      refresh();
    }, () => overview() && !!list()[i]);
  }
  row("new", "＋ Add rule", () => {
    selected = -1;
    picking = true;
    refresh();
  }, () => overview() && list().length < limit, { tone: "primary" });
  row("trace", () => "Last play · " + trace.length + " events", () => {
    tracing = !tracing;
    refresh();
  }, overview, { on: () => tracing });
  for (let i = 0; i < 16; i++)
    row("trace-" + i, () => traceLabel(state(), trace[i]), () => {},
      () => overview() && tracing && !!trace[i], { kind: "line" });
  row("prompt", "When this happens…", () => {}, () => picking, { kind: "line" });
  for (const when of Object.keys(events) as PlayEvent[]) {
    row("event-" + when, events[when], async () => {
      const i = card() ? selected : list().length;
      await change(s => {
        const rules = s.rules ??= [];
        const r = rules[i] ?? { channel: 1, set: "on" };
        if (!rules[i]) {
          // Prefer a free channel so choosing an event cannot immediately trip an existing device.
          for (let ch = 1; ch <= 16; ch++) {
            if (receivers(s, ch).length || rules.some(rule => rule.channel === ch) ||
                s.zones?.some(z => z.channel === ch) || s.signs?.some(p => p.channel === ch)) continue;
            r.channel = ch;
            break;
          }
        }
        if (areaEvent(when)) r.area ??= 1;
        else delete r.area;
        if (when==="reply") r.cue ??= 1;
        else delete r.cue;
        rules[i] = { ...r, when };
      });
      if (list()[i]?.when === when) {
        selected = i;
        picking = false;
        refresh();
      }
    }, () => picking, { on: () => card()?.when === when });
  }
  function edit(apply: (r: PlayRule) => void) {
    return change(s => {
      const r = s.rules?.[selected];
      if (r) apply(r);
    });
  }
  row("when", () => "When · " + events[card()?.when], () => { picking = true; refresh(); }, editing);
  function number(key: "area" | "cue" | "require" | "channel", title: string, first: number) {
    row(key, title, v => edit(r => {
      const n = Number(v) + first;
      if (!Number.isInteger(n) || n < first || n > 16) throw Error("Select a valid channel.");
      if (key === "require" && !n) delete r.require;
      else r[key] = n;
    }), () => editing() && (key !== "area" || areaEvent(card().when)) && (key !== "cue" || card().when==="reply"), {
      kind: "slider", slider: {
        max: () => 16 - first,
        value: () => (card()?.[key] ?? first) - first,
        text: () => String(card()?.[key] ?? first),
      },
    });
  }
  number("cue","Reply event",1);
  number("area", "Area channel", 1);
  number("require", "Require signal (0 = none)", 0);
  number("channel", "Output channel", 1);
  for (const set of ["on", "off", "toggle"] as const)
    row(set, set === "toggle" ? "Toggle" : "Turn " + set, () => edit(r => { r.set = set; }), editing,
      { on: () => card()?.set === set });
  row("once", () => card()?.once ? "Once per play" : "Every occurrence", () => edit(r => {
    if (r.once) delete r.once;
    else r.once = true;
  }), editing, { on: () => !!card()?.once });
  row("targets", () => {
    const r = card();
    if (!r) return "";
    const targets = receivers(state(), r.channel);
    return targets.length ? "Drives · " + targets.join(", ") : "No receiver · Match a signal on a device or HUD piece";
  }, () => {}, editing, { kind: "line" });
  const hint = () => {
    const s = state(), r = card();
    if (!r) return "";
    if (r.area && !s.zones?.some(z => ["trigger","travel","sound"].includes(z.kind) && z.channel === r.area))
      return "Add a trigger on channel " + r.area;
    if (!s.dive && ["low-air","no-air","refill","greeting","trail","reply"].includes(r.when)) return "Enable diving in Game HUD";
    if(r.cue && !s.ranger?.actor?.dialogue?.some(b=>b.replies.some(choice=>choice.cue===r.cue)))
      return "Set reply event "+r.cue+" in Ranger radio → Dialogue";
    if (r.when === "greeting" && !s.ranger) return "Add a ranger under Game HUD";
    if (r.when === "trail" && (!s.ranger?.actor?.trail || s.visitors?.npc === false))
      return "Enable NPCs and give the station ranger a trail";
    if (r.area && r.channel === r.area) return "Area also switches this output directly";
    return "";
  };
  row("hint", hint, () => {}, () => editing() && !!hint(), { kind: "line" });
  row("remove", "Delete rule", async () => {
    await change(s => {
      s.rules?.splice(selected, 1);
      if (!s.rules?.length) delete s.rules;
    });
    selected = -1;
    refresh();
  }, editing);
  return { open: () => opened, reset };
}
