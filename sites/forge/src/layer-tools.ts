import type { UiAction } from "nswp-sdk/ui";
import {
  blends,
  mapKeys,
  textures,
  maxLayers,
  maxStops,
  type MapKey,
  type PaintLayer,
  type Noise,
  type Stop,
} from "./environment.js";
import { source, gradient, sampler, maskWeight } from "./material-bake.js";

const names = { noise: "Color", mask: "Mask", bump: "Bump", rough: "Roughness", shine: "Specular", reflect: "Reflection" };
type Channel = keyof typeof names;
const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
const title = (n: Noise) => textures[n[0]][0].toUpperCase() + textures[n[0]].slice(1);
const mapDefaults: Record<MapKey, [number, number, number]> = {
  bump: [0, 32, 68],
  rough: [4, 20, 82],
  shine: [1, 12, 80],
  reflect: [9, 4, 55],
};
export function insertStop(stops: Stop[]) {
  let j = 1;
  for (let i = 2; i < stops.length; i++) if (stops[i][0] - stops[i - 1][0] > stops[j][0] - stops[j - 1][0]) j = i;
  const position = Math.floor((stops[j - 1][0] + stops[j][0]) / 2);
  let color = 0;
  for (let c = 0; c < 3; c++) {
    const v = gradient(stops, position / 100, c);
    color = color * 256 + Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  }
  stops.splice(j, 0, [position, color]);
  return j;
}
export function layerTools(
  add: (a: UiAction) => void,
  hidden: () => boolean,
  xr: () => boolean,
  base: () => number,
  read: () => PaintLayer[],
  write: (layers: PaintLayer[]) => Promise<void>,
  refuse: (msg: string) => void,
  onOpen: () => void,
) {
  let open = false,
    selected = 0,
    stop = 0,
    channel: Channel = "noise",
    showPatterns = false;
  const visible = () => open && !hidden();
  const current = () => Math.min(selected, read().length - 1);
  const layer = () => read()[current()];
  const stops = () => layer().ramp;
  const point = () => Math.min(stop, stops().length - 1);
  const item = () => stops()[point()];
  const reset = (i = 0) => {
    selected = i;
    channel = "noise";
    stop = 0;
    showPatterns = false;
  };
  const close = () => {
    open = false;
    reset();
  };
  const row = (id: string, a: Omit<UiAction, "id">, when: () => boolean = () => true) =>
    add({
      ...a,
      id: "fg-mat-l-" + id,
      hidden: () => !visible() || !when(),
    });
  const edit = (fn: (l: PaintLayer, all: PaintLayer[], i: number) => void) => {
    const all = structuredClone(read()),
      i = current();
    if (i < 0) return;
    fn(all[i], all, i);
    return write(all);
  };
  const hasLayer = () => !!layer();
  const color = () => hasLayer() && channel === "noise";
  const sourceOf = (l: PaintLayer) => (channel === "noise" ? l.noise : l[channel]?.[0]);
  const get = () => sourceOf(layer())!;
  const mapped = () => hasLayer() && !!get();
  const number = (
    id: string,
    label: string,
    when: () => boolean,
    get: () => number,
    put: (l: PaintLayer, v: number) => void,
    min: number | (() => number) = 0,
    max: number | (() => number) = 100,
    unit = "%",
  ) => {
    const lo = () => (typeof min === "number" ? min : min()),
      hi = () => (typeof max === "number" ? max : max());
    row(
      id,
      {
        kind: "slider",
        label,
        slider: { value: () => get() - lo(), max: () => hi() - lo(), text: () => get() + unit },
        act(value) {
          const v = Number(value) + lo();
          if (value && Number.isSafeInteger(v) && v >= lo() && v <= hi() && v !== get()) return edit((l) => put(l, v));
        },
      },
      when,
    );
  };
  add({
    id: "fg-mat-layers",
    hidden,
    label: () => (open ? "‹ Base material" : "Layers · " + read().length + " / " + maxLayers + " ›"),
    act() {
      if (open) close();
      else {
        onOpen(); open = true;
        reset(Math.max(0, read().length - 1));
      }
    },
  });
  for (let i = maxLayers - 1; i >= 0; i--) {
    row(
      "pick-" + i,
      {
        label: () =>
          (read()[i].off ? "Hidden · " : "") +
          (i + 1) +
          "   " +
          title(read()[i].noise) +
          " · " +
          read()[i].opacity +
          "%" +
          (read()[i].mask ? "   ◩" : ""),
        on: () => current() === i,
        act: () => reset(i),
      },
      () => !!read()[i],
    );
  }
  row(
    "add",
    {
      label: "+ Layer",
      act() {
        const i = read().length,
          lo = base();
        const l: PaintLayer = {
          noise: source(i ? 1 : 4, 19 * i),
          ramp: [
            [0, lo],
            [100, 0xf1e7d4],
          ],
          blend: "Normal",
          opacity: i ? 65 : 85,
        };
        reset(i);
        return write([...read(), l]);
      },
    },
    () => read().length < maxLayers,
  );
  row(
    "copy",
    {
      label: "Duplicate",
      act: () =>
        edit((l, a, i) => {
          a.splice(i + 1, 0, structuredClone(l));
          reset(i + 1);
        }),
    },
    () => hasLayer() && read().length < maxLayers,
  );
  row(
    "remove",
    {
      label: "Remove",
      act: () =>
        edit((_, a, i) => {
          a.splice(i, 1);
          reset(Math.max(0, i - 1));
        }),
    },
    hasLayer,
  );
  for (const step of [1, -1]) {
    row(
      step > 0 ? "up" : "down",
      {
        label: step > 0 ? "Move up" : "Move down",
        act: () =>
          edit((l, a, i) => {
            a[i] = a[i + step];
            a[i + step] = l;
            selected = i + step;
          }),
      },
      () => hasLayer() && !!read()[current() + step],
    );
  }
  row(
    "show",
    {
      label: () => (layer().off ? "Show layer" : "Hide layer"),
      act: () =>
        edit((l) => {
          if (l.off) delete l.off;
          else l.off = true;
        }),
    },
    hasLayer,
  );
  row(
    "mode",
    {
      label: () => "Blend · " + layer().blend,
      act: () =>
        edit((l) => {
          l.blend = blends[(blends.indexOf(l.blend) + 1) % blends.length];
        }),
    },
    hasLayer,
  );
  number(
    "opacity",
    "Opacity",
    hasLayer,
    () => layer().opacity,
    (l, n) => (l.opacity = n),
  );
  for (const key of ["noise", "mask", ...mapKeys] as const) {
    row(
      "channel-" + key,
      {
        label: () => names[key] + (key !== "noise" && layer()[key] ? " •" : ""),
        on: () => channel === key,
        act() {
          channel = key;
          showPatterns = false;
        },
      },
      hasLayer,
    );
  }
  row(
    "enable",
    {
      label: () => (mapped() ? "Remove " + names[channel].toLowerCase() + " map" : "+ " + names[channel] + " map"),
      act: () =>
        edit((l) => {
          if (channel === "noise") return;
          if (l[channel]) delete l[channel];
          else if (channel === "mask") l.mask = [source(4, 73), 50, 28, 0];
          else {
            const [pattern, min, max] = mapDefaults[channel];
            l[channel] = [source(pattern, 37 + mapKeys.indexOf(channel) * 23), min, max];
          }
          showPatterns = false;
        }),
    },
    () => hasLayer() && channel !== "noise",
  );
  // All six channels use the same controls. Keep them registered once on the wrist.
  let swatch: HTMLCanvasElement | undefined,
    cache = "";
  row(
    "map",
    {
      kind: "tile",
      label: () => title(get()) + " · " + names[channel] + " ›",
      picture: () => {
        const l = layer(),
          map = channel !== "mask" && channel !== "noise" ? l[channel] : undefined;
        const key = channel + JSON.stringify(l[channel]);
        if (swatch && key === cache) return swatch;
        const c = (swatch ??= document.createElement("canvas"));
        c.width = c.height = 56;
        const g = c.getContext("2d")!,
          im = g.createImageData(56, 56),
          sample = sampler(get());
        for (let p = 0; p < 56 * 56; p++) {
          const v = sample((p % 56) / 56, Math.floor(p / 56) / 56);
          const a = 255 * (channel === "mask" ? maskWeight(l.mask!, v) : map ? (map[1] + v * (map[2] - map[1])) / 100 : v);
          im.data.set([a, a, a, 255], 4 * p);
        }
        g.putImageData(im, 0, 0);
        cache = key;
        return c;
      },
      act() {
        showPatterns = !showPatterns;
      },
    },
    mapped,
  );
  for (let i = 0; i < textures.length - 1; i++) {
    row(
      "type-" + i,
      {
        label: textures[i][0].toUpperCase() + textures[i].slice(1),
        on: () => get()[0] === i,
        act: () =>
          edit((l) => {
            sourceOf(l)![0] = i;
            showPatterns = false;
          }),
      },
      () => mapped() && showPatterns,
    );
  }
  const tuning = () => mapped() && !showPatterns;
  const mask = () => tuning() && channel === "mask";
  number(
    "threshold",
    "Mask threshold",
    mask,
    () => layer().mask![1],
    (l, n) => (l.mask![1] = n),
  );
  number(
    "feather",
    "Mask feather",
    mask,
    () => layer().mask![2],
    (l, n) => (l.mask![2] = n),
  );
  row(
    "invert",
    {
      label: "Invert mask",
      on: () => !!layer().mask![3],
      act: () =>
        edit((l) => {
          l.mask![3] = l.mask![3] ? 0 : 1;
        }),
    },
    mask,
  );
  for (const end of [1, 2] as const) {
    number(
      "out-" + end,
      end === 1 ? "Dark output" : "Light output",
      () => tuning() && channel !== "mask" && channel !== "noise",
      () => layer()[channel as MapKey]![end],
      (l, n) => (l[channel as MapKey]![end] = n),
    );
  }
  const ramp = () => color() && !showPatterns;
  for (let i = 0; i < maxStops; i++) {
    row(
      "stop-" + i,
      {
        kind: "swatch",
        label: () => stops()[i][0] + "%",
        color: () => hex(stops()[i][1]),
        on: () => i === point(),
        act() {
          stop = i;
        },
      },
      () => ramp() && !!stops()[i],
    );
  }
  row(
    "insert",
    {
      label: "+ Stop",
      act: () =>
        edit((l) => {
          stop = insertStop(l.ramp);
        }),
    },
    () => ramp() && stops().length < maxStops,
  );
  const interior = () => ramp() && point() > 0 && point() < stops().length - 1;
  row(
    "delete",
    {
      label: "Remove stop",
      act: () =>
        edit((l) => {
          l.ramp.splice(point(), 1);
          stop = 0;
        }),
    },
    interior,
  );
  number(
    "position",
    "Stop position",
    () => interior() && stops()[point() + 1][0] - stops()[point() - 1][0] > 2,
    () => item()[0],
    (l, n) => (l.ramp[point()][0] = n),
    () => stops()[point() - 1][0] + 1,
    () => stops()[point() + 1][0] - 1,
  );
  row(
    "color",
    {
      kind: "field",
      holds: () => hex(item()[1]),
      fits: "color",
      label: () => "Stop color · " + hex(item()[1]),
      act(v) {
        if (!v || !/^#?[0-9a-f]{6}$/i.test(v.trim())) return refuse("Enter #RRGGBB.");
        return edit((l) => {
          l.ramp[point()][1] = parseInt(v.trim().replace("#", ""), 16);
        });
      },
    },
    ramp,
  );
  for (const [i, name] of ["Red", "Green", "Blue"].entries()) {
    const shift = (2 - i) * 8;
    number(
      "rgb-" + i,
      name,
      () => ramp() && xr(),
      () => (item()[1] >> shift) & 255,
      (l, n) => (l.ramp[point()][1] = (item()[1] & ~(255 << shift)) | (n << shift)),
      0,
      255,
      "",
    );
  }
  for (const [i, title, lo, hi, unit] of [
    [1, "Noise size", 10, 400, "%"],
    [2, "Seed", 0, 255, ""],
    [3, "Contrast", 0, 100, "%"],
    [4, "Distortion", 0, 100, "%"],
    [5, "Rotation", 0, 359, "°"],
    [6, "Detail", 0, 100, "%"],
  ] as const)
    number(
      "param-" + i,
      title,
      tuning,
      () => get()[i],
      (l, n) => (sourceOf(l)![i] = n),
      lo,
      hi,
      unit,
    );
  return { visible, close, open() { open=true;reset(Math.max(0,read().length-1)); } };
}
