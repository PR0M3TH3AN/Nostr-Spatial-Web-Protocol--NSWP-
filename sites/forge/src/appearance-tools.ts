import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import type { Studio } from "./voxel/studio.js";
import { original, waters, type Paint } from "./catalog.js";
import { banks, slots, textures, waves, noon, type Slot, type Waves, type Day, type FinishLayer } from "./environment.js";
import { mineralColors, deposits, highland } from "./geology.js";

type Add = (a: UiAction) => void;
type Change = (fn: (s: Studio) => void) => Promise<void>;
const cycle = <T>(all: readonly T[], value: T) => all[(all.indexOf(value) + 1) % all.length]!;
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");
const percent = (n: number) => n + "%";
const time = (n: number) => String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
const names: Record<Slot, string> = {
  grass: "Grass & cover",
  rock: "Rock",
  soil: "Soil",
  sand: "Sand",
  shore: "Shore",
  bed: "Underwater",
  gray: "Gray brush",
  orange: "Orange brush",
  water: "Surface water",
  deep: "Deep water",
  accent: "Mineral paint",
};
export function baseColor(p: Paint, slot: Slot) {
  const g = p.geology ?? highland,
    style = p.water ?? "Lagoon";
  const f = p.finishes?.[slot];
  if (f?.color !== undefined) return f.color;
  if (slot === "shore" || slot === "bed") return mineralColors[p.waterFX?.[slot] ?? banks(style)[slot]];
  if (slot === "water" || slot === "deep" || slot === "sand")
    return waters[style][slot === "water" ? 0 : slot === "deep" ? 1 : 2];
  if (slot === "gray" || slot === "orange") return p[slot];
  if (slot === "accent") return mineralColors[g.accent];
  if (p.geology) return mineralColors[slot === "rock" ? g.stone : slot === "grass" ? g.cover : g.soil];
  const linear = p[slot] ?? p.rock.map((v, i) => v * [0.64, 0.44, 0.3][i]!);
  return linear.reduce(
    (rgb, x) => rgb * 256 + Math.round(255 * (x <= 3.1308 ? 0.01292 * x : 1.055 * (x / 1000) ** (1 / 2.4) - 0.055)),
    0,
  );
}

// Decode a bounded PNG locally. The recipe carries a mipmapped relief stamp,
// never the original file, URL, metadata, script or third-party shader code.
export async function stamp(file: Blob) {
  if (file.type !== "image/png" || file.size < 33 || file.size > 2097152) throw Error("Choose a PNG up to 2 MB.");
  const header = new DataView(await file.slice(0, 24).arrayBuffer());
  if (
    header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(4) !== 0x0d0a1a0a ||
    header.getUint32(12) !== 0x49484452 ||
    header.getUint32(16) > 2048 ||
    header.getUint32(20) > 2048
  )
    throw Error("Choose a PNG up to 2048 × 2048.");
  const bitmap = await createImageBitmap(file, { resizeWidth: 16, resizeHeight: 16, resizeQuality: "high" });
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const g = c.getContext("2d")!;
    g.drawImage(bitmap, 0, 0);
    const pixels = g.getImageData(0, 0, 16, 16).data;
    let out = "";
    for (let i = 0; i < pixels.length; i += 4)
      out += Math.round((0.2126 * pixels[i]! + 0.7152 * pixels[i + 1]! + 0.0722 * pixels[i + 2]!) / 17).toString(16);
    return out;
  } finally {
    bitmap.close();
  }
}

export function appearance(f: Forge, add: Add, change: Change) {
  const state = () => f.blockout.state;
  const palette = () => state().paint ?? original;
  const edit = (fn: (p: Paint) => void, natural = false) =>
    change((s) => {
      s.paint ??= structuredClone(original);
      fn(s.paint);
      if (natural) s.surface = "natural";
    });
  function slider(
    id: string,
    label: string,
    hide: () => boolean,
    get: () => number,
    put: (n: number) => Promise<void>,
    max: number | (() => number) = 100,
    min: number | (() => number) = 0,
    format = percent,
  ) {
    const read = (v: number | (() => number)) => (typeof v === "number" ? v : v());
    add({
      id,
      kind: "slider",
      hidden: hide,
      label,
      slider: { value: () => get() - read(min), max: () => read(max) - read(min), text: () => format(get()) },
      act: (value) => {
        if (!value) return;
        const n = Math.round(Number(value)) + read(min);
        if (n >= read(min) && n <= read(max) && n !== get()) return put(n);
      },
    });
  }
  function materials() {
    let choosing = false;
    let open = false,
      slot: Slot = "grass";
    const closed = () => !open && !f.inXR;
    const hide = () => closed() || choosing;
    const finish = () => palette().finishes?.[slot] ?? {};
    const water = () => slot === "water" || slot === "deep";
    const tune = (patch: FinishLayer, tile?: string) =>
      edit(
        (p) => {
          if (tile) p.tile = tile;
          p.finishes = { ...p.finishes, [slot]: { ...p.finishes?.[slot], ...patch } };
        },
        !water() && slot !== "gray" && slot !== "orange",
      );
    add({
      id: "fg-mat-open",
      hidden: () => f.inXR,
      label: () => (open ? "Close materials" : "Edit materials ›"),
      act: () => {
        choosing = false;
        open = !open;
      },
    });
    add({
      id: "fg-mat-slot",
      hidden: closed,
      label: () => (choosing ? "‹ " + names[slot] : "Material · " + names[slot] + " ›"),
      act() {
        choosing = !choosing;
      },
    });
    for (const choice of slots)
      add({
        id: "fg-mat-pick-" + choice,
        hidden: () => closed() || !choosing,
        label: names[choice],
        kind: "swatch",
        color: () => hex(baseColor(palette(), choice)),
        on: () => choice === slot,
        act() {
          slot = choice;
          choosing = false;
        },
      });
    add({
      id: "fg-mat-color",
      kind: "field",
      hidden: hide,
      label: () => "Base color · " + hex(baseColor(palette(), slot)),
      act: (value) => {
        if (!value || !/^#?[0-9a-f]{6}$/i.test(value.trim())) return f.refuse("Enter #RRGGBB.");
        return tune({ color: parseInt(value.trim().replace("#", ""), 16) });
      },
    });
    for (const [i, name] of ["Red", "Green", "Blue"].entries()) {
      const shift = (2 - i) * 8;
      slider(
        "fg-mat-" + name.toLowerCase(),
        name,
        () => hide() || !f.inXR,
        () => (baseColor(palette(), slot) >> shift) & 255,
        (n) => tune({ color: (baseColor(palette(), slot) & ~(255 << shift)) | (n << shift) }),
        255,
        0,
        String,
      );
    }
    const solid = () => hide() || water();
    add({
      id: "fg-mat-pattern",
      hidden: solid,
      label: () => "Pattern · " + (finish().pattern ?? "grain"),
      act: () => tune({ pattern: cycle(palette().tile ? textures : textures.slice(0, -1), finish().pattern ?? "grain") }),
    });
    add({
      id: "fg-mat-image",
      hidden: () => solid() || f.inXR,
      kind: "file",
      accept: ["image"],
      label: () => (palette().tile ? "Replace shared stamp · PNG" : "Import relief stamp · PNG"),
      async act(_, file) {
        if (!file) return;
        const before = state(),
          target = slot;
        try {
          const tile = await stamp(file);
          if (before !== state() || target !== slot) return f.refuse("Material changed. Choose the file again.");
          await tune({ pattern: "image" }, tile);
        } catch {
          f.refuse("Choose a valid PNG up to 2 MB and 2048 × 2048.");
        }
      },
    });
    for (const [key, label, start] of [
      ["scale", "Pattern size", 100],
      ["mix", "Pattern mix", 50],
      ["bump", "Bump", 20],
      ["rough", "Roughness", 68],
      ["shine", "Specular", 12],
      ["reflect", "Sky reflection", 0],
    ] as const) {
      const defaults = { scale: 100, mix: 50, bump: 25, rough: 46, shine: 50, reflect: 36 };
      slider(
        "fg-mat-" + key,
        label,
        () => hide() || slot === "deep" || (water() && (key === "scale" || key === "mix")),
        () => finish()[key] ?? (water() ? defaults[key] : start),
        (n) => tune({ [key]: n }),
        key === "scale" ? 400 : 100,
        key === "scale" ? 1 : 0,
      );
    }
    add({
      id: "fg-mat-clear",
      hidden: () => hide() || !palette().finishes?.[slot],
      label: () => "Reset " + names[slot],
      act: () =>
        edit((p) => {
          delete p.finishes?.[slot];
          if (!Object.values(p.finishes ?? {}).some((v) => v.pattern === "image")) delete p.tile;
          if (!Object.keys(p.finishes ?? {}).length) delete p.finishes;
        }),
    });
  }
  function water() {
    let open = false,
      kind: "still" | "current" = "still";
    const hide = () => !open && !f.inXR;
    const wave = () =>
      palette().waterFX?.[kind] ?? (kind === "still" ? waves.Lake : { ...waves.River, height: 0, size: 5, speed: 100, foam: 0 });
    const set = (patch: Partial<Waves>) =>
      edit((p) => {
        p.waterFX = { ...p.waterFX, [kind]: { ...wave(), ...patch } };
      });
    add({
      id: "fg-wave-open",
      hidden: () => f.inXR,
      label: () => (open ? "Close water tuning" : "Waves & riverbeds ›"),
      act() {
        open = !open;
      },
    });
    add({
      id: "fg-wave-kind",
      hidden: hide,
      label: () => (kind === "still" ? "Lake & ocean" : "River & stream"),
      act() {
        kind = kind === "still" ? "current" : "still";
      },
    });
    for (const name of ["Lake", "Ocean", "River", "Stream"] as const)
      add({
        id: "fg-wave-" + name.toLowerCase(),
        hidden: () => hide() || (kind === "still") !== (name === "Lake" || name === "Ocean"),
        label: "Use " + name,
        act: () => set(waves[name]),
      });
    slider(
      "fg-wave-height",
      "Wave height",
      hide,
      () => wave().height,
      (n) => set({ height: n }),
      () => (kind === "still" ? 600 : 200),
      0,
      (n) => n + " mm",
    );
    slider(
      "fg-wave-size",
      "Wavelength",
      hide,
      () => wave().size,
      (n) => set({ size: n }),
      20,
      () => (kind === "still" ? 4 : 1),
      (n) => n + " m",
    );
    for (const [k, name] of [
      ["noise", "Noise"],
      ["speed", "Speed"],
      ["foam", "Foam"],
    ] as const)
      slider(
        "fg-wave-" + k,
        name,
        hide,
        () => wave()[k],
        (n) => set({ [k]: n }),
        k === "speed" ? 200 : 100,
      );
    for (const k of ["shore", "bed"] as const) {
      const current = () => palette().waterFX?.[k] ?? banks(palette().water ?? "Lagoon")[k];
      add({
        id: "fg-wave-" + k,
        hidden: hide,
        label: () => names[k] + " · " + current(),
        act: () =>
          edit((p) => {
            p.waterFX = { ...p.waterFX, [k]: cycle(deposits, current()) };
            if (p.finishes?.[k]) delete p.finishes[k].color;
          }),
      });
    }
    add({
      id: "fg-wave-reset",
      hidden: () => hide() || !palette().waterFX,
      label: "Restore water defaults",
      act: () =>
        edit((p) => {
          delete p.waterFX;
        }),
    });
  }
  function sky() {
    const d = () => state().atmosphere;
    const hide = () => !d();
    const set = (patch: Partial<Day>) =>
      change((s) => {
        s.atmosphere = { ...noon, ...s.atmosphere, ...patch };
      });
    add({
      id: "fg-day-toggle",
      label: () => (d() ? "Daylight · Switch to flat sky" : "Enable sky & clouds"),
      on: () => !!d(),
      act: () =>
        d()
          ? change((s) => {
              delete s.atmosphere;
            })
          : set({}),
    });
    slider(
      "fg-day-time",
      "Time of day",
      hide,
      () => d()!.minutes,
      (n) => set({ minutes: n }),
      1439,
      0,
      time,
    );
    for (const [k, name] of [
      ["clouds", "Cloud cover"],
      ["scale", "Cloud size"],
      ["speed", "Drift"],
      ["haze", "Distance haze"],
    ] as const)
      slider(
        "fg-day-" + k,
        name,
        hide,
        () => d()![k],
        (n) => set({ [k]: n }),
        100,
        k === "scale" ? 1 : 0,
      );
    add({
      id: "fg-day-shadow",
      hidden: hide,
      label: "Cached sun shadows",
      on: () => !!d()?.shadows,
      act: () => set({ shadows: !d()!.shadows }),
    });
    add({ id: "fg-day-info", hidden: hide, label: "Walk to preview the sky and shadows.", kind: "line", act() {} });
  }
  return { materials, water, sky };
}
