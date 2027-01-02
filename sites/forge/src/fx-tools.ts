import { plateOptions, breakableGlass } from "./plate-options.js";
import { setWaterGlass, waterGlassOn } from "./water-glass-options.js";
import {effectAxes} from "./transform-selection.js";
import { traceLabel } from "./play-rules.js";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Studio } from "./voxel/studio.js";
import { original } from "./catalog.js";
import { nearest, styleOf } from "./effect-style.js";
import { oldShapes } from "./effect-fields.js";
import { particleEditor } from "./particle-switch.js";
import { usual, type Heights } from "./heights.js";
import { heightsFor } from "./new-kinds.js";
import { offered, type Decal } from "./decal-data.js";
import { readStamp } from "./appearance-tools.js";
import { encodeMap } from "./packed-maps.js";
import type { Asset, Pose } from "./studio-assets.js";
import { removeCopy, removeFixture } from "./remove-copy.js";
export { removeFixture };
import { insertKey, lift, type Track } from "./timeline.js";
import {
  cables,
  sounds,
  site,
  looseProp,
  types,
  volumes,
  surfaces,
  tones,
  defaults,
  bursts,
  behaviors,
  maxRate,
  preset,
  panes,
  glazing,
  lighting,
  channels,
  type Channel,
  type Pack,
  type Site,
  type Effects,
  type Surface,
  type Slot,
} from "./fx-data.js";


// Copies of other versions can move in the list, but their hash and slot stay put.
export const removeLastCopy = (world: Studio, asset: Asset) => removeCopy(world, asset.hash, asset.poses.length - 1);
export function effectTools(
  f: Forge,
  c: WorldKit["controls"],
  add: (a: UiAction) => void,
  change: (fn: (s: Studio) => void) => Promise<void>,
) {
  const fx = f.fx,
    b = f.blockout;
  let tab = "Place",
    slot: Slot = "gray",
    channel: Channel = "Color",
    surface: Surface = "Concrete";
  const tabs = ["Place", "Rigging", "Sound", "Particles", "Timeline", "Impact", "Glass", "Light", "Maps"];
  const cur = () => fx.current;
  const open = () => b.tool === "effect";
  const cycle = <T>(a: readonly T[], v: T) => a[(a.indexOf(v) + 1) % a.length];
  const edit = (patch: Partial<Site>) => {
    if (fx.selected < 0) {
      Object.assign(fx.draft, patch);
      c.add();
      return;
    }
    return change((s) => Object.assign(s.effects![fx.selected], patch));
  };
  const tune = (patch: Partial<Effects>) =>
    change((s) => {
      const p = s.paint ?? original;
      s.paint = { ...p, effects: { ...p.effects, ...patch } };
    });
  const recipe = () => ({ ...preset(cur().burst), ...fx.palette.recipes?.[cur().burst] });
  const update = (patch: Partial<ReturnType<typeof recipe>>) =>
    tune({ recipes: { ...fx.palette.recipes, [cur().burst]: { ...recipe(), ...patch } } });
  const glass = () => fx.palette.glass ?? glazing;
  const light = () => fx.palette.light ?? lighting;
  const response = () => fx.palette.responses?.[surface] ?? defaults[surface];
  const updateHit = (patch: Partial<ReturnType<typeof response>>) =>
    tune({ responses: { ...fx.palette.responses, [surface]: { ...response(), ...patch } } });
  const track = () => (fx.pose ? (fx.pose.track ?? lift) : (cur().track ?? lift));
  const bodyFor = (p?: Pose) => fx.list.findIndex(s => {
    const ref = s.studioBody;
    return !!p && !!ref && b.state.models?.find(a => a.hash === ref.hash)?.poses[ref.copy] === p;
  });
  const poseEdit = (patch: Partial<Pose>) =>
    change((s) => {
      const pose = s.models!.flatMap((m) => m.poses)[fx.poseIndex];
      Object.assign(pose, patch);
    });
  const motion = (patch: Partial<Track>) => (fx.pose ? poseEdit : edit)({ track: { ...track(), ...patch } });
  const pack = (): Pack => fx.palette.pack ?? { slot: "gray", repeat: 1000, mix: 100, maps: {} };
  // An effect of the particle editor shows its own few settings. All the other tools for effects are folded behind one row.
  let few = false;
  const ofItsOwn = new Set(["copy", "remove", "width", "yaw", "burst", "mode", "follow", "damage", "growth"]);
  const short = () => few && particleEditor.open && emitter();
  const shown = (id: string, at: string) => open() && (short() ? ofItsOwn.has(id) : tab === at);
  const page = (name: string) => {
    if (name !== "Timeline") fx.poseIndex = -1;
    tab = name;
    fx.testing = name === "Impact";
    fx.preview = undefined;
    if (!open()) f.setMode("off", "effect");
    c.add();
  };
  add({
    id: "fg-fx",
    label: "Effects & timeline",
    on: open,
    act() {
      few = false;
      page("Place");
    },
  });
  for (const name of tabs)
    add({
      id: "fg-fx-tab-" + name,
      hidden: () => !open() || short(),
      label: name,
      on: () => tab === name,
      act() {
        page(name);
      },
    });
  let group = "Place";
  const row = (id: string, label: UiAction["label"], act: UiAction["act"], show = () => true, on?: () => boolean) => {
    const key = group;
    add({ id: "fg-fx-" + id, label, act, on, hidden: () => !shown(id, key) || !show() });
  };
  const edge = () => b.halfExtent;
  /** High up, the slider goes from 8 m under the ground there to 24 m over it, as it does on low ground. */
  const heights = (): Heights => {
    const all = heightsFor(b.maxHeightM > 24, b.state);
    // On a crate, a gate or a lift Y counts from there, not from the ground.
    if (all === usual || cur().support) return usual;
    const { x, y, z } = cur(), soil = b.soil?.(x, z), ground = soil !== undefined && Number.isFinite(soil) ? Math.round(soil / 1000) * 1000 : 0;
    return { low: Math.max(all.low, Math.min(y, ground + usual.low)), high: Math.min(all.high, Math.max(y, ground + usual.high)) };
  };
  const reach = () => 2 * edge();
  const slider = (
    id: string,
    label: UiAction["label"],
    get: () => number,
    set: (n: number) => void | Promise<void>,
    min: number | (() => number),
    max: number | (() => number),
    unit = "",
    when = () => true,
  ) => {
    const key = group;
    const lo = () => typeof min === "number" ? min : min();
    const hi = () => typeof max === "number" ? max : max();
    add({
      id: "fg-fx-" + id,
      label,
      kind: "slider",
      hidden: () => !shown(id, key) || !when(),
      slider: { value: () => get() - lo(), max: () => hi() - lo(), text: () => get() + unit },
      act(value) {
        const v = Number(value) + lo();
        if (Number.isInteger(v) && v >= lo() && v <= hi()) return set(v);
      },
    });
  };
  const color = (
    id: string,
    label: UiAction["label"],
    get: () => number,
    set: (n: number) => void | Promise<void>,
    when: () => boolean = () => true,
  ) => {
    const key = group;
    add({
      id: "fg-fx-color-" + id,
      kind: "field",
      holds: () => "#" + get().toString(16).padStart(6, "0"),
      fits: "color",
      hidden: () => !shown(id, key) || !when(),
      label: () => label + " #" + get().toString(16).padStart(6, "0"),
      act(v) {
        if (v && /^#?[a-f0-9]{6}$/i.test(v)) return set(parseInt(v.replace("#", ""), 16));
      },
    });
  };
  add({
    id: "fg-fx-item",
    hidden: () => !open() || !fx.list.length,
    label: () =>
      fx.selected < 0 ? "Select placed effect" : fx.selected + 1 + " / " + fx.list.length + " · " + (cur().studioBody ? "Studio prop" : particleEditor.open && emitter() ? named() + (cur().kind === "Paint" ? ", painted" : "") : cur().kind) + " ›",
    act() {
      fx.poseIndex = -1;
      fx.selected = (fx.selected + 1) % fx.list.length;
      propIndex = cur().studioBody ? placements().findIndex(p => bodyFor(p) === fx.selected) : -1;
      fx.preview = undefined;
      c.add();
    },
  });
  // With the particle editor what an effect is made of is changed there. Beside the chosen one, whichever page is open.
  if (particleEditor.open) add({
    id: "fg-fx-edit-effect", tone: "primary",
    hidden: () => !open() || !emitter() || (fx.selected < 0 && tab !== "Particles" && !short()),
    label: () => "Edit " + named() + " ›",
    act: () => f.openParticles?.(own()?.id ?? cur().burst),
  });
  let propIndex = -1;
  fx.choose = (index) => {
    propIndex = fx.poseIndex = -1;
    fx.anchor = false;
    fx.selected = index;
    b.pick = null;
    f.panel = "entities";
    few = true;
    page("Place");
    b.highlight();
  };
  fx.propSelection=()=>tab==="Rigging"?propIndex:fx.poseIndex;
  fx.propMoved=index=>{if(tab==="Rigging")propIndex=index;};
  row(
    "save-stamp",
    () => "Capture " + (cur().studioBody ? "physics" : cur().kind) + " in kit",
    () => tune({ stamp: { ...cur(), studioBody: undefined, x: 0, y: 0, z: 0, ...(cur().kind === "Cable" ? { pinA: 0, pinB: 0 } : {}) } }),
  );
  row(
    "use-stamp",
    () => "Use kit " + fx.palette.stamp?.kind,
    () => {
      fx.selected = -1;
      propIndex = -1;
      fx.draft = structuredClone(fx.palette.stamp!);
      c.add();
    },
    () => !!fx.palette.stamp,
  );
  const select = (kind: Site["kind"]) => {
    fx.anchor = false;
    propIndex = -1;
    fx.draft = site(kind);
    fx.selected = -1;
    fx.preview = undefined;
    page("Place");
  };
  for (const kind of types)
    row(
      "new-" + kind,
      kind === "Paint"
        ? "Paint particles"
        : kind === "Gust"
          ? "Wind volume"
          : kind === "Probe"
            ? "Reflection probe"
            : kind,
      () => select(kind),
      () => true,
      () => cur().kind === kind && fx.selected < 0,
    );
  row(
    "copy",
    () => cur().studioBody ? "Copy physics to crate" : "Duplicate as brush",
    () => {
      propIndex = -1;
      fx.draft = structuredClone(cur());
      delete fx.draft.studioBody;
      delete fx.draft.studioFace;
      delete fx.draft.support;
      fx.selected = -1;
      c.add();
    },
    () => fx.selected >= 0,
  );
  row(
    "remove",
    () => cur().studioBody ? "Remove physics only" : particleEditor.open && emitter() ? "Delete " + (own()?.name ?? cur().burst) : "Remove selected",
    () =>
      change((s) => {
        removeFixture(s.effects!, fx.selected);
        propIndex = -1;
        fx.selected = -1;
      }),
    () => fx.selected >= 0,
  );
  row(
    "bake",
    () => "Bake room · " + fx.probe.status,
    () => fx.bake(),
    () => fx.list.some((p) => p.kind === "Probe"),
  );
  const emitter = () => cur().kind === "Paint" || cur().kind === "Emitter";
  const mask = () => cur().kind === "Mask";
  const gust = () => cur().kind === "Gust";
  row(
    "mask",
    () => "Shape · " + (cur().shape ?? "Box"),
    () => edit({ shape: cycle(volumes, cur().shape ?? "Box") }),
    mask,
  );
  row(
    "inside",
    () => (cur().inside ? "Keep inside" : "Exclude inside"),
    () => edit({ inside: !cur().inside }),
    mask,
  );
  slider(
    "feather",
    "Feather",
    () => cur().feather ?? 35,
    (v) => edit({ feather: v }),
    0,
    100,
    "%",
    gust,
  );
  slider(
    "force",
    "Gust strength",
    () => cur().force ?? 80,
    (v) => edit({ force: v }),
    0,
    100,
    "%",
    gust,
  );
  slider(
    "width",
    "Width / brush diameter",
    () => cur().w,
    (v) => edit({ w: v }),
    100,
    32000,
    " mm",
    () => !cur().studioBody && cur().kind !== "Emitter",
  );
  slider(
    "height",
    "Height / lamp range",
    () => cur().h,
    (v) => edit({ h: v }),
    100,
    24000,
    " mm",
    () => !cur().studioBody && !emitter(),
  );
  slider(
    "depth",
    "Depth",
    () => cur().d,
    (v) => edit({ d: v }),
    100,
    32000,
    " mm",
    () => !cur().studioBody && !emitter() && !["Lamp", "Glass"].includes(cur().kind),
  );
  slider(
    "yaw",
    "Turn",
    () => cur().yaw,
    (v) => edit({ yaw: v }),
    0,
    359,
    "°",
    () => !cur().studioBody && (!["Lamp", "Probe", "Emitter", "Paint"].includes(cur().kind) || (cur().kind === "Emitter" && !!own())),
  );
  for (const axis of ["x", "y", "z"] as const)
    slider(
      "pos-" + axis,
      () => (cur().support || cur().studioFace ? "Local " : "Start ") + axis.toUpperCase(),
      () => cur()[axis],
      (v) => edit({ [axis]: v }),
      axis === "y" ? () => heights().low : () => -edge(),
      axis === "y" ? () => heights().high : edge,
      " mm",
      () => {
        if (cur().studioFace || cur().studioBody) return false; // Repaint on the actual surface, including curves.
        if (fx.selected < 0 || !cur().support) return fx.selected >= 0;
        const angle = cur().wallAngle;
        return axis !== (angle === undefined ? "y" : angle % 1800 === 0 ? "z" : "x");
      },
    );
  group = "Rigging";
  const placements = () => (b.state.models ?? []).flatMap(a => a.poses);
  const selectedProp = () => placements()[propIndex];
  row("prop", () => {
    const p = selectedProp();
    return p ? "Copy " + (propIndex+1) + " · " + p.x/1000 + ", " + p.z/1000 + " m ›" : "Choose Studio copy";
  }, () => {
    const count = placements().length;
    propIndex = ((propIndex + 2) % (count + 1)) - 1;
    const id = bodyFor(selectedProp());
    fx.selected = id;
    fx.poseIndex = -1;
    c.add();
  }, () => !!b.state.models?.length);
  row("loose", () => bodyFor(selectedProp()) >= 0 ? "Make fixed" : "Make loose prop", async () => {
    const p = selectedProp();
    if (!p) return;
    const asset = b.state.models!.find(a => a.poses.includes(p))!;
    const copy = asset.poses.indexOf(p);
    const old = bodyFor(p);
    if (p.track || p.solid) return f.refuse("Turn off the timeline and fixed collision for this copy first.");
    await change(s => {
      if (old >= 0) removeFixture(s.effects!,old);
      else (s.effects ??= []).push(looseProp(asset.hash,copy));
    });
    fx.selected = bodyFor(selectedProp());
    c.add();
  }, () => !!selectedProp());
  const wire = () => cur().kind === "Cable",
    crate = () => cur().kind === "Crate";
  for (const kind of ["Crate", "Cable", "Lift", "Valve", "Sound"] as const)
    row("add-" + kind, "New " + kind, () => select(kind));
  row(
    "pin",
    () => (fx.anchor ? "Tap end in scene" : "Pick second anchor"),
    () => {
      fx.anchor = !fx.anchor;
      c.add();
    },
    () => wire() && fx.selected >= 0,
  );
  for (const key of ["pinA", "pinB"] as const)
    row(
      key,
      () =>
        key.slice(-1) +
        " · " +
        (cur()[key] ? "#" + cur()[key] + " " + (fx.list[cur()[key]! - 1]?.kind ?? "missing") : "Fixed"),
      () => {
        const ids = [
          0,
          ...fx.list.flatMap((s, i) => (["Gate", "Lift", "Valve", "Glass", "Crate"].includes(s.kind) ? [i + 1] : [])),
        ];
        return edit({ [key]: cycle(ids, cur()[key] ?? 0) });
      },
      wire,
    );
  for (let i = 0; i < 3; i++)
    slider(
      "tip" + i,
      "End offset " + "XYZ"[i],
      () => cur().end?.[i] ?? (i === 0 ? 3000 : 0),
      (v) => {
        const end = [...(cur().end ?? [3000, 0, 0])];
        end[i] = v;
        return edit({ end });
      },
      i === 1 ? -64000 : () => -reach(),
      i === 1 ? 64000 : reach,
      " mm",
      wire,
    );
  slider(
    "sag",
    "Sag",
    () => cur().slack ?? 10,
    (v) => edit({ slack: v }),
    0,
    100,
    "%",
    wire,
  );
  slider(
    "tension",
    "Tension · 0 visual only",
    () => cur().tension ?? 0,
    (v) => edit({ tension: v }),
    0,
    100,
    "%",
    wire,
  );
  const loaded = () => wire() && !!cur().tension;
  row(
    "cable-contact",
    "Route around obstacles",
    () => edit({ contact: cur().contact === 0 ? 1 : 0 }),
    loaded,
    () => cur().contact !== 0,
  );
  for (const end of ["A", "B"] as const) {
    const name = end === "A" ? "hitchA" : "hitchB";
    slider(
      name,
      "Hitch " + end + " · left / right",
      () => cur()[name] ?? 0,
      (v) => edit({ [name]: v }),
      -100,
      100,
      "%",
      () => wire() && fx.list[(cur()[end === "A" ? "pinA" : "pinB"] ?? 0) - 1]?.kind === "Crate",
    );
  }
  slider(
    "winch",
    "Reel in on signal",
    () => cur().winch ?? 0,
    (v) => edit({ winch: v }),
    0,
    16000,
    " mm",
    loaded,
  );
  slider(
    "reel",
    "Winch speed",
    () => cur().speed ?? 900,
    (v) => edit({ speed: v }),
    50,
    5000,
    " mm/s",
    () => loaded() && !!cur().winch,
  );
  slider(
    "line-channel",
    "Winch channel · 0 idle",
    () => cur().channel,
    (v) => edit({ channel: v }),
    0,
    16,
    "",
    () => loaded() && !!cur().winch,
  );
  row(
    "wheel2",
    "Second pulley",
    () =>
      edit({
        second: cur().second
          ? undefined
          : [
              cur().end![0],
              cur().pulley!,
              cur().end![2],
            ],
      }),
    () => wire() && !!cur().pulley,
    () => !!cur().second,
  );
  for (let i = 0; i < 3; i++)
    slider(
      "wheel2-" + i,
      "Second wheel · " + "XYZ"[i],
      () => cur().second?.[i] ?? 0,
      (v) => {
        const second = cur().second!.slice();
        second[i] = v;
        return edit({ second });
      },
      i === 1 ? -32000 : () => -reach(),
      i === 1 ? 32000 : reach,
      " mm",
      () => wire() && !!cur().pulley && !!cur().second,
    );
  slider(
    "gauge",
    "Thickness",
    () => cur().gauge ?? 22,
    (v) => edit({ gauge: v }),
    5,
    200,
    " mm",
    wire,
  );
  slider(
    "pulley",
    "Pulley above first pin",
    () => cur().pulley ?? 0,
    (v) => edit({ pulley: v }),
    0,
    15000,
    " mm",
    wire,
  );
  row(
    "braid",
    () => "Texture · " + (cur().braid ?? "Hemp"),
    () => edit({ braid: cycle(cables, cur().braid ?? "Hemp") }),
    wire,
  );
  color(
    "cable",
    "Cable",
    () => cur().color ?? 0xb59968,
    (color) => edit({ color }),
    wire,
  );
  row(
    "pickup",
    "Allow pickup",
    () => edit({ pickup: cur().pickup === 0 ? 1 : 0 }),
    crate,
    () => cur().pickup !== 0,
  );
  slider(
    "float",
    "Buoyancy · 100 neutral",
    () => cur().buoyancy ?? 165,
    (v) => edit({ buoyancy: v }),
    0,
    300,
    "%",
    crate,
  );
  slider(
    "burn",
    "Burn time · 0 fireproof",
    () => cur().burn ?? 12,
    (v) => edit({ burn: v }),
    0,
    60,
    " s",
    crate,
  );
  slider(
    "mass",
    "Mass",
    () => cur().mass ?? 8,
    (v) => edit({ mass: v }),
    1,
    200,
    " kg",
    crate,
  );
  slider(
    "break",
    "Break speed · 0 off",
    () => cur().fracture ?? 0,
    (v) => edit({ fracture: v }),
    0,
    30,
    " m/s",
    crate,
  );
  row(
    "boards",
    "Physical boards on break",
    () => edit({ boards: cur().boards === 0 ? 1 : 0 }),
    crate,
    () => cur().boards !== 0,
  );
  slider(
    "kick",
    "Channel push",
    () => cur().kick ?? 6,
    (v) => edit({ kick: v }),
    0,
    20,
    " m/s",
    crate,
  );
  slider(
    "shot",
    "Item push · 0 off",
    () => cur().shot ?? 6,
    (v) => edit({ shot: v }),
    0,
    8,
    "",
    crate,
  );
  slider(
    "on-hit",
    "Hit toggles channel · 0 off",
    () => cur().onHit ?? 0,
    (v) => edit({ onHit: v }),
    0,
    16,
    "",
    () => ["Gate", "Lift", "Valve", "Crate", "Glass"].includes(cur().kind),
  );
  slider(
    "spin",
    "Valve travel",
    () => cur().spin ?? 0,
    (v) => edit({ spin: v }),
    -1080,
    1080,
    "°",
    () => cur().kind === "Valve",
  );
  group = "Sound";
  row(
    "cue",
    () => "On signal · " + (cur().cue ?? "Silent"),
    () => edit({ cue: cycle(sounds, cur().cue ?? "Silent") }),
  );
  slider(
    "gain",
    "Signal volume",
    () => cur().gain ?? 60,
    (v) => edit({ gain: v }),
    0,
    100,
    "%",
  );
  row(
    "loop",
    () => "Sound · " + cur().mode,
    () => edit({ mode: cur().mode === "Loop" ? "Burst" : "Loop" }),
    () => cur().kind === "Sound",
  );
  group = "Particles";
  const own = () => (cur().own === undefined ? undefined : fx.palette.own?.find((e) => e.id === cur().own));
  const named = () => own()?.name ?? cur().burst;
  const plain = () => emitter() && !own();
  // Without the particle editor an effect is changed by the rows here and below.
  if (!particleEditor.open) {
    row(
      "sound",
      () => "Recipe audio · " + recipe().sound,
      () => update({ sound: cycle(sounds, recipe().sound) }),
      plain,
    );
    slider(
      "volume",
      "Recipe volume",
      () => recipe().volume,
      (v) => update({ volume: v }),
      0,
      100,
      "%",
      plain,
    );
    row(
      "residue",
      () => "Leave · " + recipe().stain,
      () => update({ stain: cycle(["None", ...offered] as const, recipe().stain) }),
      plain,
    );
  }
  row(
    "pick-emitter",
    "New emitter",
    () => select("Emitter"),
    () => !emitter(),
  );
  row(
    "pick-brush",
    "New painted patch",
    () => select("Paint"),
    () => !emitter(),
  );
  row(
    "burst",
    () => (particleEditor.open ? "Effect · " : "Recipe · ") + named(),
    () => {
      const all: Pick<Site, "burst" | "own">[] = [...bursts.map((burst) => ({ burst, own: undefined })), ...(fx.palette.own ?? []).map((e) => ({ burst: nearest(e), own: e.id }))];
      const at = all.findIndex((e) => (own() ? e.own === cur().own : e.own === undefined && e.burst === cur().burst));
      return edit(all[(at + 1) % all.length]);
    },
    emitter,
  );
  row(
    "mode",
    () => "Playback · " + cur().mode,
    () => edit({ mode: cycle(behaviors, cur().mode) }),
    () => cur().kind === "Emitter",
  );
  row(
    "pause",
    () => (fx.paused ? "Play" : "Pause"),
    () => {
      fx.paused = !fx.paused;
      c.add();
    },
  );
  row("restart", "Restart", () => fx.restart());
  row(
    "solo",
    "Solo selected",
    () => {
      fx.solo = !fx.solo;
      fx.restart();
      c.add();
    },
    () => fx.selected >= 0 && emitter(),
    () => fx.solo,
  );
  row(
    "support",
    () => {
      const ref = cur().studioFace;
      if (!ref) return "On #" + cur().support + " " + fx.list[cur().support! - 1]?.kind + " · repaint to move";
      const name = b.state.models?.find(a => a.hash === ref.hash)?.model.parts.find(p => p.id === ref.part)?.name;
      return (name ?? "Studio") + " · copy " + (ref.copy + 1) + " · repaint to move";
    },
    () => page("Place"),
    () => cur().kind === "Paint" && !!(cur().support || cur().studioFace),
  );
  const attached = () => !!(cur().follow ?? styleOf(fx.palette, cur()).burns);
  row(
    "follow",
    () => (attached() ? "Follow surfaces" : "Free space"),
    () => edit({ follow: attached() ? 0 : 1 }),
    () => cur().kind === "Paint" && !cur().support && !cur().studioFace,
    attached,
  );
  slider(
    "damage",
    "Fire damage · 0 visual only",
    () => cur().damage ?? 0,
    (v) => edit({ damage: v }),
    0,
    100,
    " HP/s",
    () => emitter() && styleOf(fx.palette, cur()).burns && (cur().kind === "Paint" || cur().mode === "Loop"),
  );
  slider(
    "growth",
    "Spread · 0 fills instantly",
    () => cur().growth ?? 1200,
    (v) => edit({ growth: v }),
    0,
    10000,
    " mm/s",
    () => cur().kind === "Paint",
  );
  if (particleEditor.open) add({
    id: "fg-fx-more", label: () => few ? "All effect tools ›" : "Only this effect’s settings",
    hidden: () => !open() || !emitter(),
    act() { few = !few; tab = "Place"; c.add(); },
  });
  if (!particleEditor.open) {
    row(
      "shape",
      () => "Source · " + recipe().shape,
      () => update({ shape: cycle(oldShapes, recipe().shape) }),
      plain,
    );
    for (const [k, label, min, max] of [
      ["rate", "Rate / burst", 1, maxRate],
      ["life", "Lifetime (ms)", 100, 5000],
      ["speed", "Speed (mm/s)", 0, 8000],
      ["spread", "Spread", 0, 100],
      ["gravity", "Gravity", -16, 16],
      ["drag", "Drag", 0, 100],
      ["wind", "Wind response", 0, 100],
      ["start", "Initial size (mm)", 5, 1200],
      ["end", "Final size (mm)", 0, 1200],
      ["opacity", "Opacity", 0, 100],
      ["seed", "Seed", 0, 255],
    ] as const)
      slider(
        k,
        label,
        () => recipe()[k],
        (v) => update({ [k]: v }),
        min,
        max,
        "",
        plain,
      );
    color(
      "start",
      "Start",
      () => recipe().tint,
      (v) => update({ tint: v }),
      plain,
    );
    color(
      "end",
      "End",
      () => recipe().fade,
      (v) => update({ fade: v }),
      plain,
    );
  }
  group = "Timeline";
  let tracing = false;
  row(
    "trace",
    () => "Last play · " + f.displays.signals.trace.length + " events",
    () => {
      tracing = !tracing;
      c.add();
    },
    () => true,
    () => tracing,
  );
  for (let i = 0; i < 16; i++)
    add({
      id: "fg-fx-trace-" + i,
      kind: "line",
      hidden: () => !open() || tab !== "Timeline" || !tracing || !f.displays.signals.trace[i],
      label: () => traceLabel(b.state, f.displays.signals.trace[i]),
      act() {},
    });
  row(
    "object",
    () =>
      fx.pose
        ? "Studio copy " + (fx.poseIndex + 1) + " · " + fx.pose.x + ", " + fx.pose.z + " ›"
        : "Animate Studio copy",
    () => {
      const count = b.state.models!.reduce((n, m) => n + m.poses.length, 0);
      fx.poseIndex = ((fx.poseIndex + 2) % (count + 1)) - 1;
      fx.preview = 0;
      c.add();
    },
    () => !!b.state.models?.length,
  );
  row(
    "loose-hint", "Loose prop · edit in Rigging", () => {
      propIndex = fx.poseIndex;
      fx.selected = bodyFor(fx.pose);
      page("Rigging");
    },
    () => bodyFor(fx.pose) >= 0,
  );
  row(
    "copy-solid",
    "Collide with crates",
    () => poseEdit({ solid: fx.pose?.solid === 1 ? 0 : 1 }),
    () => !!fx.pose && bodyFor(fx.pose) < 0,
    () => fx.pose?.solid === 1,
  );
  for (const axis of ["x", "liftMm", "z"] as const)
    slider(
      "copy-" + axis,
      axis === "liftMm" ? "Start height above support" : "Start " + axis.toUpperCase(),
      () => fx.pose?.[axis] ?? 0,
      (value) => poseEdit({ [axis]: value }),
      axis === "liftMm" ? -8000 : () => -edge(),
      axis === "liftMm" ? 24000 : edge,
      " mm",
      () => !!fx.pose,
    );
  const movable = () => fx.pose ? bodyFor(fx.pose) < 0 : ["Gate", "Lift", "Gust", "Emitter", "Glass", "Valve"].includes(cur().kind);
  slider(
    "channel",
    "Director channel · 0 auto",
    () => (fx.pose ? (fx.pose.channel ?? 0) : cur().channel),
    (v) => (fx.pose ? poseEdit({ channel: v, track: track() }) : edit({ channel: v })),
    0,
    16,
    "",
    () => fx.pose ? bodyFor(fx.pose) < 0 : cur().kind !== "Probe",
  );
  slider(
    "unlock",
    "Gate needs channel · 0 free",
    () => cur().unlock ?? 0,
    (v) => edit({ unlock: v }),
    0,
    16,
    "",
    () => !fx.pose && cur().kind === "Gate",
  );
  const keyed = () => (fx.pose ? !!fx.pose.track : !!cur().track);
  row(
    "track",
    "Animate position",
    () => (fx.pose ? poseEdit : edit)({ track: keyed() ? undefined : { ...lift } }),
    movable,
    keyed,
  );
  slider(
    "scrub",
    () => "Start ◆ " + (track().keys?.length ? track().keys!.length + " keys" : "─────") + " ◆ End",
    () => fx.preview ?? 0,
    (v) => {
      fx.preview = v;
      c.add();
    },
    0,
    100,
    "%",
    keyed,
  );
  const keyAt = () => track().keys?.find((k) => k.at === fx.preview);
  const intermediate = () => keyed() && !!fx.preview && fx.preview < 100;
  const adjust = (patch: Partial<Pick<Track, "dx" | "dy" | "dz" | "turn" | "signal">>) => {
    const key = keyAt();
    if (!key) return motion(patch);
    return motion({ keys: track().keys!.map((k) => (k.at === key.at ? { ...k, ...patch } : k)) });
  };
  row(
    "key-add",
    () => "Add key at " + fx.preview + "%",
    () => {
      const keys = insertKey(track(), fx.preview!);
      if (keys) return motion({ keys });
    },
    () => intermediate() && !keyAt() && (track().keys?.length ?? 0) < 8,
  );
  row(
    "key-delete",
    () => "Remove key at " + fx.preview + "%",
    () => motion({ keys: track().keys?.filter((k) => k.at !== fx.preview) }),
    () => intermediate() && !!keyAt(),
  );
  for (let i = 0; i < 8; i++)
    row(
      "key-" + i,
      () => "◆ " + track().keys?.[i]?.at + "%",
      () => {
        fx.preview = track().keys?.[i]?.at;
        c.add();
      },
      () => keyed() && !!track().keys?.[i],
      () => !!keyAt() && track().keys?.[i]?.at === fx.preview,
    );
  row(
    "key-end",
    "◆ End",
    () => {
      fx.preview = 100;
      c.add();
    },
    () => keyed() && !!track().keys?.length,
    () => fx.preview === 100,
  );
  const editing = () => keyed() && (!intermediate() || !!keyAt());
  const caption = () => (keyAt() ? "Key " + fx.preview + "%" : "End");
  slider(
    "mark-signal",
    "Send channel · 0 off",
    () => (keyAt() ?? track()).signal ?? 0,
    (v) => adjust({ signal: v }),
    0,
    16,
    "",
    editing,
  );
  slider(
    "turn",
    "Turn around Y",
    () => (keyAt() ?? track()).turn ?? 0,
    (v) => adjust({ turn: v }),
    -1080,
    1080,
    "°",
    () => editing() && (!!fx.pose || cur().kind !== "Emitter"),
  );
  for (const k of ["dx", "dy", "dz"] as const)
    slider(
      k,
      () => caption() + " offset " + k[1].toUpperCase(),
      () => (keyAt() ?? track())[k],
      (v) => adjust({ [k]: v }),
      k === "dy" ? -32000 : () => -reach(),
      k === "dy" ? 32000 : reach,
      " mm",
      editing,
    );
  slider(
    "duration",
    "Duration",
    () => track().duration,
    (v) => motion({ duration: v }),
    100,
    60000,
    " ms",
    keyed,
  );
  slider(
    "delay",
    "Delay",
    () => track().delay,
    (v) => motion({ delay: v }),
    0,
    30000,
    " ms",
    keyed,
  );
  row(
    "ease",
    () => track().ease,
    () => motion({ ease: track().ease === "Smooth" ? "Linear" : "Smooth" }),
    keyed,
  );
  row(
    "reverse",
    "Return when released",
    () => motion({ reverse: !track().reverse }),
    keyed,
    () => track().reverse,
  );
  group = "Impact";
  let design: Decal["kind"] = "Crack";
  row(
    "art",
    () => "Decal slot · " + design,
    () => {
      design = cycle(offered, design);
      c.add();
    },
  );
  row(
    "design",
    () => "Draw as · " + (fx.palette.marks?.[design] ?? design),
    () => tune({ marks: { ...fx.palette.marks, [design]: cycle(offered, fx.palette.marks?.[design] ?? design) } }),
  );
  row(
    "slot",
    () => "Target · " + slot,
    () => {
      slot = cycle(["gray", "orange", "ground"] as const, slot);
      c.add();
    },
  );
  row(
    "surface",
    () => "Surface · " + surface,
    () => {
      surface = cycle(surfaces, surface);
      fx.override = surface;
      c.add();
    },
  );
  row(
    "assign",
    () => "Set " + slot + " to " + surface,
    () => tune({ assign: { ...fx.palette.assign, [slot]: surface } }),
  );
  row(
    "auto",
    () => (fx.override ? "Testing " + fx.override : "Test by material"),
    () => {
      fx.override = fx.override ? undefined : surface;
      c.add();
    },
  );
  row(
    "hit",
    () => "Burst · " + response().burst,
    () => updateHit({ burst: cycle(bursts, response().burst) }),
  );
  row(
    "scar",
    () => "Mark · " + response().mark,
    () => updateHit({ mark: cycle([...offered, "None"], response().mark) }),
  );
  row(
    "tone",
    () => "Sound · " + response().tone,
    () => updateHit({ tone: cycle(tones, response().tone) }),
  );
  slider(
    "scar-size",
    "Mark size",
    () => response().size,
    (v) => updateHit({ size: v }),
    100,
    5000,
    " mm",
  );
  group = "Glass";
  row("pane", "Place glass", () => select("Glass"));
  row("plate", () => "Breakable plate glass · " + (breakableGlass() ? "On" : "Off") + " · Local test",
    () => { fx.repairGlass(); plateOptions.enabled=!plateOptions.enabled; c.add(); }, undefined, breakableGlass);
  const hasPane=()=>breakableGlass() && fx.list.some(s=>s.kind==="Glass");
  row("plate-test", () => cur().kind==="Glass" && fx.selected>=0 ? "Test impact · Selected pane" : "Test impact · First pane",
    () => { if(!fx.testGlass()) f.refuse("No glass left at the test points. Repair and try again."); }, hasPane);
  row("plate-reset","Repair all panes and clear debris",()=>fx.repairGlass(),hasPane);
  for(const [k,label,min,max,unit] of [
    ["thickness","Thickness",4,8," mm"],["strength","Strength",0,100,"%"],
    ["density","Fracture density",0,100,"%"],["adhesion","Frame adhesion",0,100,"%"],
    ["seed","Random seed",0,999,""],
  ] as const) slider("plate-"+k,label,()=>plateOptions[k],(v)=>{plateOptions[k]=v;fx.repairGlass();},min,max,unit,breakableGlass);
  for (const [k,label] of [["secondary","Secondary breaks"],["persistent","Keep debris until repair"]] as const)
    row("plate-"+k,()=>label+" · "+(plateOptions[k]?"On":"Off"),
      ()=>{plateOptions[k]=!plateOptions[k];fx.repairGlass();c.add();},breakableGlass,()=>plateOptions[k]);
  row(
    "style",
    () => "Style · " + glass().style,
    () => tune({ glass: { ...glass(), style: cycle(panes, glass().style) } }),
  );
  for (const [k, label, max] of [
    ["opacity", "Opacity", 100],
    ["rim", "Edge reflection", 100],
    ["rough", "Roughness", 100],
    ["ripple", "Ripple", 100],
    ["scale", "Pattern scale", 30],
    ["lead", "Leading", 24],
    ["seed", "Seed", 255],
  ] as const)
    slider(
      "glass-" + k,
      label,
      () => glass()[k],
      (v) => tune({ glass: { ...glass(), [k]: v } }),
      k === "scale" ? 1 : 0,
      max,
    );
  color(
    "glass",
    "Glass",
    () => glass().tint,
    (tint) => tune({ glass: { ...glass(), tint } }),
  );
  for (const [key,label] of [["wet","Rain beads"],["thick","Thick edges"],["fracture","Cracked glass"]] as const)
    row("glass-"+key, () => label+" · "+(waterGlassOn(key)?"On":"Off")+" · This device",
      () => setWaterGlass(key,!waterGlassOn(key)), undefined, () => waterGlassOn(key));
  group = "Light";
  const shade = () => fx.palette.shade ?? { indoor: 92, trees: 68 };
  for (const key of ["indoor", "trees"] as const)
    slider(
      "shade-" + key,
      key === "indoor" ? "Interior shade" : "Canopy shade",
      () => shade()[key],
      (v) => tune({ shade: { ...shade(), [key]: v } }),
      0,
      100,
      "%",
    );
  for (const key of ["contact", "fire"] as const)
    slider(
      "shade-" + key,
      key === "contact" ? "Contact shadows" : "Firelight",
      () => shade()[key] ?? (key === "fire" ? 100 : 85),
      (v) => tune({ shade: { ...shade(), [key]: v } }),
      0,
      key === "fire" ? 200 : 100,
      "%",
    );
  row(
    "shadow",
    "Cached spotlight shadow",
    () => tune({ light: { ...light(), shadow: 1 - light().shadow } }),
    () => true,
    () => !!light().shadow,
  );
  for (const [k, label, max] of [
    ["power", "Power", 200],
    ["falloff", "Soft edge", 100],
    ["shine", "Brass reflection", 100],
  ] as const)
    slider(
      "light-" + k,
      label,
      () => light()[k],
      (v) => tune({ light: { ...light(), [k]: v } }),
      0,
      max,
    );
  color(
    "lamp",
    "Lamp",
    () => light().tint,
    (tint) => tune({ light: { ...light(), tint } }),
  );
  color(
    "brass",
    "Valve",
    () => light().brass,
    (brass) => tune({ light: { ...light(), brass } }),
  );
  group = "Maps";
  row(
    "map-slot",
    () => "Finish · " + pack().slot,
    () => tune({ pack: { ...pack(), slot: pack().slot === "gray" ? "orange" : "gray" } }),
  );
  row(
    "map-channel",
    () => "Map · " + channel,
    () => {
      channel = cycle(channels, channel);
      c.add();
    },
  );
  add({
    id: "fg-fx-import",
    kind: "file",
    accept: ["image"],
    hidden: () => !open() || tab !== "Maps",
    label: () => (pack().maps[channel] ? "Replace " : "Import ") + channel + " PNG",
    async act(_, file) {
      if (!file) return;
      const before = b.state,
        k = channel;
      try {
        const code = encodeMap(await readStamp(file, 32), k);
        if (b.state !== before) throw Error("World changed. Import again.");
        await tune({ pack: { ...pack(), maps: { ...pack().maps, [k]: code } } });
      } catch (e) {
        f.refuse((e as Error).message);
      }
    },
  });
  slider(
    "tile",
    "Repeat width",
    () => pack().repeat,
    (v) => tune({ pack: { ...pack(), repeat: v } }),
    100,
    8000,
    " mm",
  );
  slider(
    "mix",
    "Mix",
    () => pack().mix,
    (v) => tune({ pack: { ...pack(), mix: v } }),
    0,
    100,
    "%",
  );
  row(
    "clear-map",
    "Remove map",
    () => tune({ pack: { ...pack(), maps: { ...pack().maps, [channel]: undefined } } }),
    () => !!pack().maps[channel],
  );
}
