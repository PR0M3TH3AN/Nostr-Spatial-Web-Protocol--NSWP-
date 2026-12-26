import {transformPad} from "./transform-pad.js";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Studio } from "./voxel/studio.js";
import { catalog } from "./doors.js";
import { kinds, cues, isExit, destination, type Zone } from "./zones.js";
declare const __portalChoices: { name: string; level: string }[];
const choices = [
  ...catalog.map(({ slug, name }) => ({ level: slug, name })),
  ...(typeof __portalChoices === "undefined" ? [] : __portalChoices),
];
export function zoneTools(
  f: Forge,
  c: WorldKit["controls"],
  add: (row: UiAction) => void,
  change: (fn: (s: Studio) => void) => Promise<void>,
) {
  const b = f.blockout;
  const names = {
    boundary: "Boundary",
    trigger: "Trigger",
    sound: "Sound & music",
    door: "Door",
    bitportal: "BitPortal door",
    portal: "Water portal",
    travel: "Level transition",
  };
  const cycle = <T>(a: readonly T[], v: T) => a[(a.indexOf(v) + 1) % a.length];
  const list = () => b.state.zones ?? [];
  const selected = () => list().find((p) => p.id === b.zoneSelection);
  const kind = () => selected()?.kind ?? b.zoneKind;
  const channel = () => selected()?.channel ?? b.zoneChannel;
  const level = () => selected()?.level ?? b.zoneLevel;
  const cue = () => selected()?.cue ?? b.zoneCue;
  const update = (patch: Partial<Zone>) => {
    const id = selected()?.id;
    if (!id) return;
    return change((s) => {
      const p = s.zones!.find((p) => p.id === id)!;
      Object.assign(p, patch);
      if (!isExit(p.kind)) delete p.level;
      if (p.kind !== "sound") delete p.cue;
    });
  };
  let page = -1;
  for (const [id, label, target] of [
    ["fg-bitportal", "Place BitPortal door", "bitportal"],
    ["fg-level-transition", "Place level transition", "travel"],
  ] as const)
    add({
      id,
      label,
      icon: "link",
      act() {
        b.zoneSelection = "";
        f.volumes.select("");
        b.zoneKind = target;
        f.panel = "entities";
        page = 0;
        f.setMode("off", "zone");
        c.add();
      },
    });
  add({
    id: "fg-zones",
    label: "Volumes & doors",
    icon: "raise",
    on: () => b.tool === "zone",
    act() {
      f.panel = "entities";
      f.setMode("off", b.tool === "zone" ? null : "zone");
    },
  });
  const row = (a: UiAction) => add({ ...a, hidden: () => b.tool !== "zone" || !!a.hidden?.() });
  transformPad(row,"zone",()=>!selected(),()=>c.add(),{
    move:(axis,mm)=>update({[axis]:selected()![axis]+mm}),
    rotate:deg=>update({yaw:(selected()!.yaw+deg+360)%360}),
    scale:factor=>{
      const p=selected()!;
      return update({w:Math.round(p.w*factor),h:Math.round(p.h*factor),d:Math.round(p.d*factor)});
    }
  });
  row({
    id: "fg-zone-pick",
    label: () =>
      selected()
        ? "Volume " + (list().indexOf(selected()!) + 1) + " of " + list().length + " · Next"
        : "New volume · " + list().length + " placed",
    act() {
      const p = list()[list().indexOf(selected()!) + 1];
      b.zoneSelection = p?.id ?? "";
      f.volumes.select(b.zoneSelection);
      if (p) {
        b.zoneKind = p.kind;
        b.zoneChannel = p.channel;
        b.zoneLevel = p.level ?? b.zoneLevel;
        b.zoneCue = p.cue ?? b.zoneCue;
      }
      c.add();
    },
  });
  row({
    id: "fg-zone-new",
    label: "New volume",
    hidden: () => !selected(),
    act() {
      b.zoneSelection = "";
      f.volumes.select("");
      c.add();
    },
  });
  row({
    id: "fg-zone-kind",
    label: () => "Type · " + names[kind()],
    act() {
      const k = (b.zoneKind = cycle(kinds, kind()));
      return update({ kind: k, ...(isExit(k) ? { level: level() } : {}), ...(k === "sound" ? { cue: cue() } : {}) });
    },
  });
  row({
    id: "fg-zone-info",
    kind: "line",
    label: () =>
      ({
        boundary: "Orange · Invisible in play. Blocks movement.",
        trigger: "Yellow · Enter turns the signal on. Leaving turns it off.",
        sound: "Violet · Play on entry or when the signal turns on.",
        bitportal: "Choose a door, then drag across the opening. Use it in Explore.",
        door: "Drag across an opening. Use the door to travel.",
        portal: "Drag across an opening. Use the water to travel.",
        travel: "Cyan · Walk in or activate a matching switch to open the Airlock.",
      })[kind()],
    act() {},
  });
  row({
    id: "fg-zone-channel",
    hidden: () => kind() === "boundary",
    label: () => "Signal · " + channel(),
    act() {
      b.zoneChannel = (channel() % 16) + 1;
      return update({ channel: b.zoneChannel });
    },
  });
  row({
    id: "fg-zone-cue",
    hidden: () => kind() !== "sound",
    label: () => "Audio · " + cue(),
    act() {
      b.zoneCue = cycle(cues, cue());
      return update({ cue: b.zoneCue });
    },
  });
  row({
    id: "fg-zone-listen",
    hidden: () => kind() !== "sound",
    label: "Preview audio",
    act() {
      f.volumes.score.play(cue(), channel());
    },
  });
  row({
    id: "fg-zone-door",
    hidden: () => !isExit(kind()),
    label: () => "Destination · " + (choices.find((d) => d.level === level())?.name ?? level().slice(0, 20) + "…"),
    act() {
      page = page < 0 ? 0 : -1;
      c.add();
    },
  });
  const size = 5;
  for (let i = 0; i < size; i++) {
    const choice = () => choices[page * size + i];
    row({
      id: "fg-destination-" + i,
      hidden: () => !isExit(kind()) || page < 0 || !choice(),
      label: () => choice()?.name ?? "",
      on: () => choice()?.level === level(),
      act() {
        const item = choice();
        if (!item) return;
        page = -1;
        b.zoneLevel = item.level;
        c.add();
        return update({ level: item.level });
      },
    });
  }
  row({
    id: "fg-destination-more",
    hidden: () => !isExit(kind()) || page < 0 || choices.length <= size,
    label: () => "More doors · " + (page + 1) + "/" + Math.ceil(choices.length / size),
    act() {
      page = (page + 1) % Math.ceil(choices.length / size);
      c.add();
    },
  });
  row({
    id: "fg-zone-naddr",
    hidden: () => !isExit(kind()),
    kind: "field",
    holds: () => (level().startsWith("naddr1") ? level() : ""),
    fits: "plain",
    label: "Link a BitPortal door · naddr",
    act(v) {
      const id = v?.trim().replace(/^nostr:/, "") ?? "";
      if (!id.startsWith("naddr1") || !destination(id)) return f.refuse("Paste the naddr of a world door.");
      b.zoneLevel = id;
      return update({ level: id });
    },
  });
  for (const [key, label] of [
    ["x", "Center X"],
    ["z", "Center Z"],
    ["w", "Width"],
    ["d", "Depth"],
    ["h", "Height"],
    ["y", "Bottom elevation"],
    ["yaw", "Rotation"],
  ] as const) {
    const scale = key === "yaw" ? 1 : 1000;
    row({
      id: "fg-zone-" + key,
      kind: "field",
      holds: () => String(selected()![key] / scale),
      fits: "number",
      hidden: () => !selected(),
      label: () => label + " · " + selected()![key] / scale + (scale === 1 ? "°" : " m"),
      act(v) {
        if (!v?.trim() || !Number.isFinite(Number(v))) return f.refuse("Enter a number.");
        return update({ [key]: Math.round(Number(v) * scale) });
      },
    });
  }
  row({
    id: "fg-zone-delete",
    tone: "warn",
    label: "Delete selected volume",
    hidden: () => !selected(),
    act: () =>
      change((s) => {
        s.zones = s.zones?.filter((p) => p.id !== b.zoneSelection);
      }),
  });
}
