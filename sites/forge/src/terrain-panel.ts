import type { Forge } from "./forge.js";
import { notesAbove } from "./full-panel.js";
import { hue, terrainStyle } from "./terrain-panel-style.js";
import { heightAt, TerrainEditor, whereText } from "./terrain-editor.js";
import { groundMaterialOf, groundMaterials, materialGroups } from "./terrain-library.js";
import { heightLimits, layerDefaults, maxGroundLayers, starterSets, type GroundLayer } from "./terrain-rules.js";
import { copyPicture, layersPicture, materialPicture } from "./terrain-swatch.js";

type Pair = [number, number];
type Range = {
  name: string;
  min: number;
  max: number;
  step: number;
  /** Words at the two ends of the track. */
  ends: [string, string];
  unit: string;
  read(): Pair;
  /** What a value reads as in its field, and nothing where it has no limit on that side. */
  text(v: number, side: 0 | 1): string;
  /** A typed value, or nothing for no limit. */
  parse(v: string, side: 0 | 1): number | undefined;
  put(v: Pair): Partial<GroundLayer>;
};

const PICTURE = [90, 56] as const;
const icon = (d: string) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
const eye = icon("M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"),
  shut = icon("M3 9c2 3 5.2 5 9 5s7-2 9-5M5 13l-2 3M12 14v4M19 13l2 3"),
  grip = '<svg viewBox="0 0 10 16" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></svg>',
  bin = icon("M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5");

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children);
  return e;
}
function press(className: string, act: () => void, ...children: (Node | string)[]) {
  const b = el("button", className, ...children);
  b.type = "button";
  b.onclick = act;
  return b;
}
function drawn(b: HTMLButtonElement, svg: string, name: string) {
  b.innerHTML = svg;
  b.setAttribute("aria-label", name);
  b.title = name;
  return b;
}

/**
 * The terrain material editor at a desk and on a phone: a chart of slope and height with edges to drag, and under it the
 * materials, each with where it lies. Everything it does goes through TerrainEditor, which the wrist uses as well.
 */
export function terrainPanel(editor: TerrainEditor, wide: { matches: boolean; media: string }) {
  const { f } = editor;
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Forge terrain materials");
  host.hidden = true;
  const root = host.attachShadow({ mode: "open" }), style = el("style"), main = el("main"), title = el("strong", "", "Terrain materials"), back = press("back", () => leavePicker(), "‹");
  style.textContent = terrainStyle(wide.media);
  back.setAttribute("aria-label", "Back");
  const done = press("done", () => dismiss(), "Done");
  root.append(style, el("header", "", back, title, done), main);

  /** Choosing a material: for a new layer, or for the chosen one. */
  let picking: "add" | "change" | undefined;
  let dragging = false, dirty = false, queued = false, asked = 0, shownArea = -1;
  const opened = new Set<string>();
  /** What follows a moving handle without the page being built again. */
  let live: (() => void)[] = [];
  /** The heights the chart and the height slider reach. They stay put while something moves. */
  let low = -8000, high = 24000;

  function reach() {
    const { land } = editor;
    let a = land?.low ?? 0, b = land?.high ?? 24000;
    for (const l of editor.list) {
      if (!l.height) continue;
      if (l.height[0] > heightLimits[0]) { a = Math.min(a, l.height[0]); b = Math.max(b, l.height[0]); }
      if (l.height[1] < heightLimits[1]) { a = Math.min(a, l.height[1]); b = Math.max(b, l.height[1]); }
    }
    const room = Math.max(3000, (b - a) * 0.12), unit = b - a > 60000 ? 10000 : b - a > 20000 ? 5000 : 1000;
    low = Math.max(heightLimits[0], Math.floor((a - room) / unit) * unit);
    high = Math.min(heightLimits[1], Math.ceil((b + room) / unit) * unit);
  }
  const moved = (list: GroundLayer[]) => {
    editor.preview(list);
    if (asked) return;
    asked = requestAnimationFrame(() => {
      asked = 0;
      for (const go of live) go();
    });
  };
  /** Follow a pointer from where it was pressed. Letting go saves; a cancelled touch puts everything back. */
  function drag(handle: HTMLElement, begin: (e: PointerEvent) => ((e: PointerEvent) => void) | undefined, end: () => void = () => editor.commit()) {
    handle.addEventListener("pointerdown", (e) => {
      if (e.button || dragging) return;
      const go = begin(e);
      if (!go) return;
      e.preventDefault();
      dragging = true;
      handle.setPointerCapture(e.pointerId);
      handle.toggleAttribute("data-held", true);
      let gone = false;
      const move = (v: PointerEvent) => { if (v.pointerId === e.pointerId) { gone = true; go(v); } };
      const stop = (keep: boolean) => (v: PointerEvent) => {
        if (v.pointerId !== e.pointerId) return;
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        handle.removeEventListener("pointercancel", cancel);
        handle.toggleAttribute("data-held", false);
        dragging = false;
        if (keep && gone) end();
        else if (!keep) editor.forget();
        if (dirty) later();
      };
      const up = stop(true), cancel = stop(false);
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
      handle.addEventListener("pointercancel", cancel);
    });
  }
  /** Arrow keys move a handle, and the step is saved when the key comes up or the handle loses the keyboard. */
  function keys(handle: HTMLElement, by: (sign: 1 | -1, large: boolean) => void) {
    let turned = false;
    handle.addEventListener("keydown", (e) => {
      const sign = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
      if (!sign) return;
      e.preventDefault();
      turned = true;
      by(sign, e.shiftKey);
    });
    const save = () => { if (turned) { turned = false; editor.commit(); } };
    handle.addEventListener("keyup", save);
    handle.addEventListener("blur", save);
  }

  /** A browser's own field that says each value it passes. It says nothing at the end when it came back to where it began, so letting go counts too. */
  function follow(i: HTMLInputElement, go: () => void, save: () => void) {
    let held = false;
    const end = () => {
      if (!held) return;
      held = dragging = false;
      save();
      if (dirty) later();
    };
    i.oninput = () => { held = dragging = true; go(); };
    i.onchange = i.onblur = end;
    return end;
  }

  // ---- Where a layer lies: two handles on one track, and the two values typed.
  function range(o: Range) {
    const at = (v: number) => Math.max(0, Math.min(1, (v - o.min) / (o.max - o.min))), snap = (v: number) => Math.max(o.min, Math.min(o.max, Math.round(v / o.step) * o.step));
    const track = el("div", "track"), fill = el("i", "fill"), thumbs = ([0, 1] as const).map((side) => {
      const t = el("button", "thumb");
      t.type = "button";
      t.dataset.id = o.name + side;
      t.setAttribute("role", "slider");
      t.setAttribute("aria-label", o.name + (side ? " to" : " from"));
      t.setAttribute("aria-valuemin", String(o.min));
      t.setAttribute("aria-valuemax", String(o.max));
      return t;
    });
    track.append(fill, ...thumbs);
    const inputs = ([0, 1] as const).map((side) => {
      const i = el("input");
      i.inputMode = "decimal";
      i.autocomplete = "off";
      i.placeholder = "any";
      i.dataset.id = o.name + "-text" + side;
      i.setAttribute("aria-label", o.name + (side ? " to" : " from") + ", " + (o.unit === "°" ? "degrees" : "metres"));
      i.onfocus = () => i.select();
      i.onkeydown = (e) => { if (e.key === "Enter") i.blur(); };
      i.onchange = () => {
        const v = i.value.trim() ? o.parse(i.value, side) : side ? o.max : o.min;
        if (v === undefined || !Number.isFinite(v)) return sync();
        const now = [...o.read()] as Pair;
        now[side] = side ? Math.max(now[0] + o.step, v) : Math.min(now[1] - o.step, v);
        editor.set(o.put(now));
      };
      return i;
    });
    const field = (i: HTMLInputElement) => el("label", "value", i, el("span", "unit", o.unit));
    const sync = () => {
      const v = o.read(), [a, b] = [at(v[0]), at(v[1])];
      fill.style.left = a * 100 + "%";
      fill.style.right = (1 - b) * 100 + "%";
      ([a, b] as const).forEach((n, side) => {
        thumbs[side]!.style.left = n * 100 + "%";
        const words = o.text(v[side]!, side as 0 | 1);
        thumbs[side]!.setAttribute("aria-valuenow", String(Math.max(o.min, Math.min(o.max, v[side]!))));
        thumbs[side]!.setAttribute("aria-valuetext", words ? words + (o.unit === "°" ? " degrees" : " metres") : "no limit");
        if (root.activeElement !== inputs[side]) inputs[side]!.value = words;
      });
    };
    const put = (v: Pair) => moved(editor.patch(o.put(v)));
    const value = (e: PointerEvent, box: DOMRect) => o.min + ((e.clientX - box.left) / box.width) * (o.max - o.min);
    drag(track, (e) => {
      const box = track.getBoundingClientRect(), now = o.read().map((v) => Math.max(o.min, Math.min(o.max, v))) as Pair, x = value(e, box),
        near = ((o.max - o.min) * 14) / box.width, off = now.map((v) => Math.abs(v - x)) as Pair;
      // Between the two handles, and clear of both, the whole range moves.
      if (x > now[0] + near && x < now[1] - near && (now[0] > o.min || now[1] < o.max)) return (v) => {
        const by = Math.max(o.min - now[0], Math.min(o.max - now[1], snap(value(v, box) - x + now[0]) - now[0]));
        put([now[0] + by, now[1] + by]);
      };
      const side = off[0] < off[1] || (off[0] === off[1] && x < now[0]) ? 0 : 1;
      const go = (v: PointerEvent) => {
        const next = snap(value(v, box));
        put(side ? [now[0], Math.max(now[0] + o.step, next)] : [Math.min(now[1] - o.step, next), now[1]]);
      };
      return go;
    });
    thumbs.forEach((t, side) => keys(t, (sign, large) => {
      const now = o.read().map((v) => Math.max(o.min, Math.min(o.max, v))) as Pair, next = snap(now[side]! + sign * o.step * (large ? 10 : 1));
      put(side ? [now[0], Math.max(now[0] + o.step, next)] : [Math.min(now[1] - o.step, next), now[1]]);
    }));
    live.push(sync);
    sync();
    return el("section", "range",
      el("div", "line", el("b", "", o.name), el("span", "values", field(inputs[0]!), el("span", "to", "to"), field(inputs[1]!))),
      track, el("div", "ends", el("span", "", o.ends[0]), el("span", "", o.ends[1])));
  }
  /** One value on an ordinary slider, which moves the ground while it is dragged. */
  function bar(name: string, min: number, max: number, read: () => number, write: (v: number) => void, text: (v: number) => string, save = () => editor.commit()) {
    const i = el("input"), out = el("output"), sync = () => {
      const v = read();
      if (!dragging) i.value = String(v);
      out.value = text(v);
      i.setAttribute("aria-valuetext", out.value);
      i.style.setProperty("--at", ((v - min) / (max - min)) * 100 + "%");
    };
    i.type = "range";
    i.min = String(min);
    i.max = String(max);
    i.dataset.id = name;
    i.setAttribute("aria-label", name);
    i.onpointerup = i.onpointercancel = follow(i, () => { write(i.valueAsNumber); sync(); }, save);
    live.push(sync);
    sync();
    return el("label", "bar", el("span", "line", el("b", "", name), out), i);
  }
  /** A part that is rarely needed: closed, and as it was left. */
  function fold(name: string, ...children: (Node | string)[]) {
    const d = el("details", "", el("summary", "", name), ...children);
    d.open = opened.has(name);
    d.ontoggle = () => { if (d.isConnected) opened[d.open ? "add" : "delete"](name); };
    return d;
  }

  // ---- The chart
  function chart() {
    const box = el("div", "chart"), plot = el("div", "plot"), canvas = el("canvas"), scale = el("div", "scale"), across = el("div", "across", el("span", "", "Flat"), el("span", "", "45°"), el("span", "", "Cliff"));
    const metres = (mm: number) => Math.round(mm / 1000) + " m";
    scale.append(el("span", "", metres(high)), el("span", "", metres((low + high) / 2)), el("span", "", metres(low)));
    const sides = (["left", "right", "top", "bottom"] as const).map((side) => {
      const e = el("div", "edge " + side);
      e.tabIndex = 0;
      e.dataset.id = "edge-" + side;
      e.setAttribute("role", "slider");
      e.setAttribute("aria-label", { left: "Slope from", right: "Slope to", top: "Highest", bottom: "Lowest" }[side]);
      return e;
    }), frame = el("div", "frame", ...sides);
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Which material lies at each slope and height");
    const places = (): [Pair, Pair] => {
      const l = editor.layer;
      return [l?.slope ?? [0, 90], l?.height ?? [...heightLimits]];
    };
    const y = (mm: number) => Math.max(0, Math.min(1, (high - mm) / (high - low)));
    const sync = () => {
      layersPicture(editor.paint, editor.list, low, high, editor.land, ...PICTURE, canvas);
      const [s, h] = places();
      frame.hidden = !editor.chosen || !!editor.layer?.off;
      frame.style.left = (s[0] / 90) * 100 + "%";
      frame.style.right = (1 - s[1] / 90) * 100 + "%";
      frame.style.top = y(h[1]) * 100 + "%";
      frame.style.bottom = (1 - y(h[0])) * 100 + "%";
      sides.forEach((e, n) => {
        const v = n < 2 ? s[n]! : h[3 - n]!;
        e.setAttribute("aria-valuenow", String(n < 2 ? v : v / 1000));
        e.setAttribute("aria-valuetext", n < 2 ? v + " degrees" : v === heightLimits[3 - n] ? "no limit" : v / 1000 + " metres");
      });
    };
    const step = high - low > 100000 ? 1000 : high - low > 40000 ? 500 : 250;
    const place = (n: number, v: number) => {
      const [s, h] = places();
      if (n === 0) moved(editor.patch({ slope: [Math.max(0, Math.min(s[1] - 1, Math.round(v))), s[1]] }));
      if (n === 1) moved(editor.patch({ slope: [s[0], Math.min(90, Math.max(s[0] + 1, Math.round(v)))] }));
      v = Math.round(v / step) * step;
      // At the edge of the chart there is no limit any more.
      if (n === 2) moved(editor.patch({ height: [h[0], v >= high ? heightLimits[1] : Math.max(Math.max(low, h[0]) + step, v)] }));
      if (n === 3) moved(editor.patch({ height: [v <= low ? heightLimits[0] : Math.min(Math.min(high, h[1]) - step, v), h[1]] }));
    };
    sides.forEach((e, n) => {
      drag(e, () => {
        const b = plot.getBoundingClientRect();
        return (v) => place(n, n < 2 ? ((v.clientX - b.left) / b.width) * 90 : high - ((v.clientY - b.top) / b.height) * (high - low));
      });
      keys(e, (sign, large) => {
        const [s, h] = places(), k = large ? 10 : 1;
        place(n, n < 2 ? s[n]! + sign * k : Math.max(low, Math.min(high, h[3 - n]!)) + sign * k * step);
      });
    });
    canvas.onclick = (e) => {
      const b = plot.getBoundingClientRect();
      editor.pick(editor.at(((e.clientX - b.left) / b.width) * 90, high - ((e.clientY - b.top) / b.height) * (high - low)));
    };
    plot.append(canvas, frame);
    const said = el("p", "note", "The bright part is ground this world has.");
    said.hidden = !editor.land;
    box.append(scale, plot, across, said);
    live.push(sync);
    sync();
    return box;
  }

  // ---- The materials, top first
  function layers() {
    const list = el("ol", "layers"), rows: HTMLElement[] = [];
    for (let i = editor.list.length - 1; i >= 0; i--) {
      const l = editor.list[i]!, name = groundMaterialOf(l.material)!.name, chosen = i === editor.chosen, row = el("li", "layer"), where = el("small"), handle = el("button", "grip");
      handle.type = "button";
      drawn(handle, grip, "Move " + name);
      handle.dataset.id = "grip" + i;
      const words = () => { where.textContent = whereText(editor.list[i] ?? l, !i); };
      live.push(words);
      words();
      const swatch = press("swatch", () => { editor.chosen = i; picking = "change"; later(true); }, copyPicture(materialPicture(editor.paint, l)));
      swatch.setAttribute("aria-label", "Change " + name);
      swatch.title = "Choose another material";
      const body = press("name", () => editor.pick(i), el("span", "", name), where);
      body.dataset.id = "layer" + i;
      body.setAttribute("aria-expanded", String(chosen));
      const show = drawn(press("eye", () => editor.set({ off: l.off ? undefined : true }, i)), l.off ? shut : eye, (l.off ? "Show " : "Hide ") + name);
      show.dataset.id = "eye" + i;
      // The one under everything can't be hidden: something has to lie there.
      show.hidden = !i;
      row.toggleAttribute("data-chosen", chosen);
      row.toggleAttribute("data-off", !!l.off);
      row.append(el("div", "row", handle, swatch, body, show));
      if (chosen) row.append(details(i, l));
      let to = i;
      drag(handle, (e) => {
        const from = e.clientY, tops = rows.map((r) => r.getBoundingClientRect()), mine = tops[rows.indexOf(row)]!;
        return (v) => {
          const by = v.clientY - from, middle = mine.top + 24 + by;
          let n = 0;
          while (n < tops.length - 1 && middle > tops[n]!.bottom) n++;
          to = tops.length - 1 - n;
          row.style.transform = "translateY(" + by + "px)";
          rows.forEach((r, k) => r.toggleAttribute("data-here", k === n && r !== row));
        };
      }, () => { editor.move(i, to); dirty = true; });
      handle.onkeydown = (e) => {
        const by = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
        if (by) { e.preventDefault(); editor.move(i, i + by); }
      };
      rows.push(row);
      list.append(row);
    }
    return list;
  }
  function details(i: number, l: GroundLayer) {
    const box = el("div", "details"), more: Node[] = [];
    if (i) {
      box.append(
        range({
          name: "Slope", min: 0, max: 90, step: 1, unit: "°", ends: ["Flat", "Cliff"],
          read: () => editor.list[i]?.slope ?? [0, 90],
          text: (v) => String(v),
          parse: (v) => Math.max(0, Math.min(90, Math.round(parseFloat(v)))),
          put: (slope) => ({ slope }),
        }),
        range({
          name: "Height", min: low, max: high, step: high - low > 100000 ? 1000 : high - low > 40000 ? 500 : 250, unit: "m", ends: ["Low", "High"],
          read: () => editor.list[i]?.height ?? [...heightLimits],
          text: (v, side) => (v === heightLimits[side] ? "" : String(v / 1000)),
          parse: (v) => Math.max(heightLimits[0], Math.min(heightLimits[1], Math.round(parseFloat(v.replace(",", ".")) * 1000))),
          put: ([a, b]) => ({ height: [a <= low && a > heightLimits[0] ? heightLimits[0] : a, b >= high && b < heightLimits[1] ? heightLimits[1] : b] }),
        }),
        bar("Ragged edges", 0, 100, () => editor.list[i]?.breakup ?? layerDefaults.breakup, (breakup) => moved(editor.patch({ breakup })), (v) => (v ? v + "%" : "Clean")),
      );
      more.push(
        bar("Fade between slopes", 1, 45, () => editor.list[i]?.slopeFade ?? layerDefaults.slopeFade, (slopeFade) => moved(editor.patch({ slopeFade })), (v) => v + "°"),
        bar("Fade between heights", 1, 40, () => Math.round((editor.list[i]?.heightFade ?? layerDefaults.heightFade) / 250), (v) => moved(editor.patch({ heightFade: v * 250 })), (v) => v / 4 + " m"),
        bar("Cover", 0, 100, () => editor.list[i]?.coverage ?? layerDefaults.coverage, (coverage) => moved(editor.patch({ coverage })), (v) => (v === 100 ? "Solid" : v + "%, in patches")),
        bar("Show where dug", 0, 100, () => { const w = editor.list[i]?.worn ?? 0; return w ? 101 - w : 0; }, (v) => moved(editor.patch({ worn: v ? 101 - v : undefined })), (v) => (v ? v + "%" : "Off")),
      );
    }
    const colour = el("input");
    colour.type = "color";
    colour.dataset.id = "colour";
    colour.value = "#" + (l.color ?? hue(editor.paint, l)).toString(16).padStart(6, "0");
    follow(colour, () => moved(editor.patch({ color: parseInt(colour.value.slice(1), 16) })), () => editor.commit());
    const tint = el("label", "colour", el("b", "", "Color"), colour);
    if (l.color !== undefined) tint.append(press("plain", () => editor.set({ color: undefined }), "Use its own"));
    more.push(tint);
    const slot = groundMaterialOf(l.material)?.slot;
    if (slot && editor.openMaterial) more.push(press("plain wide", () => editor.openMaterial?.(slot), "Texture and bumps in the material editor ›"));
    if (editor.list.length > 1) more.push(drawnText(press("plain wide", () => editor.remove(i)), bin, "Take this material off"));
    box.append(fold("More", ...more));
    return box;
  }
  const drawnText = (b: HTMLButtonElement, svg: string, words: string) => {
    b.innerHTML = svg;
    b.append(words);
    return b;
  };

  // ---- Choosing a material
  function leavePicker() {
    picking = undefined;
    editor.forget();
    later(true);
  }
  function picker() {
    const box = el("div", "picker"), now = picking === "change" ? editor.layer?.material : undefined;
    for (const group of materialGroups) {
      const grid = el("div", "grid");
      for (const m of groundMaterials) {
        if (m.group !== group) continue;
        const b = press("material", () => {
          const add = picking === "add";
          picking = undefined;
          if (add) editor.add(m.id);
          else editor.set({ material: m.id, color: undefined });
          later(true);
        }, copyPicture(materialPicture(editor.paint, { material: m.id }, 64)), el("span", "", m.name));
        b.dataset.id = m.id;
        b.setAttribute("aria-pressed", String(m.id === now));
        // The land shows it while the pointer rests on it.
        if (picking === "change") {
          b.onpointerenter = (e) => { if (e.pointerType === "mouse") moved(editor.patch({ material: m.id, color: undefined })); };
          b.onpointerleave = (e) => { if (e.pointerType === "mouse" && picking) editor.forget(); };
        }
        grid.append(b);
      }
      box.append(el("h3", "", group), grid);
    }
    return box;
  }

  // ---- Which part of the land
  function areas() {
    const box = el("div", "areas"), chips = el("div", "chips");
    for (let i = 0; i <= editor.areas.length; i++) {
      const b = press("chip", () => editor.choose(i), editor.areaName(i));
      b.dataset.id = "area" + i;
      b.setAttribute("aria-pressed", String(editor.area === i));
      chips.append(b);
    }
    if (editor.canAdd) {
      const b = press("chip new", () => void editor.addArea(), "+ Brush an area");
      b.dataset.id = "area-new";
      b.title = "Brush materials of its own onto a part of the land";
      chips.append(b);
    }
    box.append(chips);
    if (!editor.area) return box;
    const brush = editor.brushing, pair = el("div", "pair");
    for (const [what, words] of [["paint", "Brush it on"], ["erase", "Rub it out"]] as const) {
      const b = press("", () => editor.brush(brush === what ? undefined : what), words);
      b.dataset.id = what;
      b.setAttribute("aria-pressed", String(brush === what));
      pair.append(b);
    }
    box.append(pair);
    if (brush) {
      const b = f.blockout, note = () => f.note();
      box.append(el("div", "two",
        bar("Brush size", 1, Math.max(64, Math.ceil(b.landRadius / 250)), () => Math.round(b.landRadius / 250), (v) => { b.landRadius = v * 250; note(); }, (v) => v / 4 + " m", note),
        bar("Soft edge", 0, 100, () => b.regionSoftness, (v) => { b.regionSoftness = v; }, (v) => v + "%", note),
      ));
    }
    return box;
  }
  function areaSettings() {
    if (!editor.area) return "";
    const name = el("input", "text");
    name.value = editor.areaName();
    name.maxLength = 24;
    name.dataset.id = "area-name";
    name.setAttribute("aria-label", "Name of this area");
    name.onkeydown = (e) => { if (e.key === "Enter") name.blur(); };
    name.onchange = () => void editor.rename(name.value);
    const own: Node[] = [el("label", "named", el("b", "", "Name"), name)];
    if (!editor.follows) own.push(press("plain wide", () => editor.reset(), "Follow the whole world's materials"));
    own.push(drawnText(press("plain wide", () => void editor.removeArea()), bin, "Remove this area"));
    return fold("This area", ...own);
  }

  function sets() {
    const grid = el("div", "grid sets"), { land } = editor;
    for (const s of starterSets) {
      const layers = land ? fitted(s.layers) : s.layers;
      const b = press("material", () => editor.use(layers), layersPicture(editor.paint, layers, low, high, undefined, 48, 32), el("span", "", s.name));
      b.dataset.id = "set-" + s.name;
      grid.append(b);
    }
    return fold("Start from a set", grid);
  }
  /** A set's heights moved to where they lie in this land: its snow line in the upper part, its beach at the foot. */
  function fitted(layers: readonly GroundLayer[]): GroundLayer[] {
    const land = editor.land!, tall = land.high - land.low > 3000, near = (share: number) => Math.round(heightAt(land, share) / 500) * 500;
    return layers.flatMap((l) => {
      if (!l.height) return [structuredClone(l)];
      if (!tall) return [];
      const up = l.height[0] > heightLimits[0], fade = Math.max(250, Math.min(l.heightFade ?? 1000, Math.round((land.high - land.low) / 12 / 250) * 250));
      return [{ ...structuredClone(l), heightFade: fade, height: up ? [near(0.7), heightLimits[1]] : [heightLimits[0], near(0.25)] }];
    });
  }
  function ground() {
    const pair = el("div", "pair"), now = f.blockout.state.surface;
    for (const [id, words] of [["natural", "Materials"], ["gray", "Plain gray"], ["orange", "Grid"]] as const) {
      const b = press("", () => editor.surface(id), words);
      b.dataset.id = "ground-" + id;
      b.setAttribute("aria-pressed", String(now === id));
      pair.append(b);
    }
    return fold("What the ground shows", pair);
  }

  function render() {
    queued = dirty = false;
    if (host.hidden) return;
    const focus = (root.activeElement as HTMLElement | null)?.dataset.id, scroll = main.scrollTop;
    live = [];
    if (!editor.list.length) return;
    reach();
    const top = shownArea !== editor.area;
    shownArea = editor.area;
    host.toggleAttribute("data-picking", !!picking);
    title.textContent = picking === "add" ? "Add a material" : picking ? "Change " + groundMaterialOf(editor.layer!.material)!.name : "Terrain materials";
    back.hidden = !picking;
    if (picking) main.replaceChildren(picker());
    else {
      const add = press("add", () => { picking = "add"; later(true); }, "+ Add a material");
      add.dataset.id = "add";
      add.hidden = editor.list.length >= maxGroundLayers;
      const plain = el("p", "note", "The ground is plain now. Your first change here turns its materials on.");
      plain.hidden = editor.natural;
      const first = fold("Forge's own rules", el("p", "note", "Takes this list away and shows the world's grass, soil and rock as they were."), press("plain wide", () => editor.reset(), "Go back to them"));
      first.hidden = !!editor.area || !editor.own;
      main.replaceChildren(areas(), plain, chart(), el("div", "head", el("h2", "", "Materials, top first"), add), layers(), areaSettings(), sets(), ground(), first);
    }
    main.scrollTop = picking || top ? 0 : scroll;
    if (focus) root.querySelector<HTMLElement>('[data-id="' + CSS.escape(focus) + '"]')?.focus({ preventScroll: true });
  }
  /** Build the page again, once, and not under a hand that is moving something. */
  function later(now = false) {
    dirty = true;
    if (dragging || queued) return;
    if (now) return render();
    queued = true;
    queueMicrotask(() => (dragging ? (queued = false) : render()));
  }
  // The page of materials stays as it is while the pointer tries them out on the land.
  editor.onchange = () => { if (!host.hidden && !picking) later(); };
  function dismiss() {
    if (host.hidden) return;
    host.hidden = true;
    picking = undefined;
    dragging = false;
    if (editor.brushing) editor.brush();
    editor.commit();
  }
  // Keys pressed in here are not the game's.
  host.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey) return;
    e.stopPropagation();
    if (e.key !== "Escape") return;
    e.preventDefault();
    if (picking) leavePicker();
    else dismiss();
  });
  document.body.append(host);
  notesAbove(host, "top");
  return {
    host, dismiss,
    get open() { return !host.hidden; },
    show(area?: number) {
      host.hidden = false;
      picking = undefined;
      shownArea = -1;
      editor.open(area ?? editor.area);
      render();
    },
    /** Each picture. `covered`: something else has the place. */
    update(covered: boolean) {
      editor.update();
      if (host.hidden) return false;
      if (covered) dismiss();
      else if (!dragging && editor.look()) later();
      return !host.hidden;
    },
  };
}
