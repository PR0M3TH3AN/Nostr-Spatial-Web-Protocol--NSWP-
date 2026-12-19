import type { FinishLayer } from "./environment.js";
import type { Pavement, Road } from "./road-data.js";

// Repeats the road shader draws, in metres. The built-in joints follow
// weathering.ts; the texture repeat follows coatDetail in coating-shader.ts,
// where one pattern unit is scale/100 m. Keep the three in step.
export const roadPatterns = ["brick", "planks", "cells", "grain", "strata", "scales"] as const;
export type RoadPattern = (typeof roadPatterns)[number];
export const dash = { paint: 1.75, every: 3.2 } as const;
const cm = (m: number) => (m < 1 ? Math.round(m * 100) + " cm" : Math.round(m * 100) / 100 + " m");

/** The built-in joints of a surface, which the material cannot change. */
export function builtIn(surface: Pavement) {
  if (surface === "cobble") return { what: "Cobbles", w: 1 / 2.8, h: 1 / 4.8, staggered: true };
  if (surface === "sidewalk") return { what: "Slabs", w: 1 / 0.83, h: 1 / 0.83, staggered: false };
  return undefined;
}

/** The size of one repeat of the material's own texture, or undefined when it has none. */
export function textureRepeat(f: FinishLayer) {
  // Any knob but the colour switches the texture on (CoatingShader.apply); grain is its default.
  const on = Object.keys(f).some((k) => k !== "color" && k !== "layers");
  const pattern = f.pattern ?? "grain";
  if (!on || pattern === "image" || f.mix === 0) return undefined;
  const unit = (f.scale ?? 100) / 100;
  switch (pattern) {
    case "brick":
      return { what: "Bricks", w: unit / 2, h: unit / 4 };
    case "planks":
      return { what: "Boards", w: unit, h: unit / 4 };
    case "cells":
      return { what: "Cells", w: unit / 2, h: unit / 2 };
    default:
      return { what: pattern[0].toUpperCase() + pattern.slice(1), w: unit * 4.2, h: unit * 4.2 };
  }
}

/** Plain words for what repeats on this road, for the line under the preview. */
export function roadRepeat(surface: Pavement, f: FinishLayer, line: Road["line"]) {
  const parts: string[] = [];
  const joints = builtIn(surface);
  if (joints) parts.push(joints.what + " " + cm(joints.w) + " × " + cm(joints.h) + (joints.staggered ? ", staggered" : ""));
  const tex = textureRepeat(f);
  if (tex)
    parts.push(
      tex.what + " " + cm(tex.w) + " × " + cm(tex.h) + (f.rotate ? " at " + f.rotate + "°" : "") + " · " + (f.mix ?? 50) + "% strength",
    );
  if (surface !== "sidewalk")
    parts.push(
      line === "None" ? "No lane paint" : line === "Dashed" ? "Dashes " + dash.paint + " m every " + dash.every + " m" : line + " lane line",
    );
  return parts.length ? parts.join(" · ") : "Plain surface";
}

// Value in -0.5..0.5 for one point of the texture, as the shader shapes it.
function patternAt(f: FinishLayer, x: number, z: number) {
  const unit = (f.scale ?? 100) / 100,
    a = ((f.rotate ?? 0) * Math.PI) / 180;
  const u = (Math.cos(a) * x + Math.sin(a) * z) / unit,
    v = (-Math.sin(a) * x + Math.cos(a) * z) / unit;
  const fr = (n: number) => n - Math.floor(n);
  const hash = (i: number, j: number) => fr(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
  switch (f.pattern) {
    case "brick": {
      const cy = v * 4,
        cx = u * 2 + Math.floor(cy) * 0.5;
      const joint = Math.max(Math.abs(fr(cx) - 0.5) * 2 - 0.5, Math.abs(fr(cy) - 0.5));
      return (joint > 0.44 ? 0 : 0.72 + 0.23 * hash(Math.floor(cx), Math.floor(cy))) - 0.5;
    }
    case "planks": {
      const board = fr(Math.floor(v * 4) * 0.618);
      const cut = Math.min(0.5 - Math.abs(fr(u + board) - 0.5), (0.5 - Math.abs(fr(v * 4) - 0.5)) / 4) * 4;
      return (cut < 0.06 ? 0 : 0.5 + 0.22 * board) - 0.5;
    }
    case "cells": {
      const d = Math.hypot(fr(u * 2) - 0.5, fr(v * 2) - 0.5);
      return Math.min(1, d * 2) - 0.5;
    }
    case "strata":
      return 0.42 * Math.sin(v * 29 + hash(Math.floor(u * 3), 0) * 5) * 0.5;
    case "scales":
      return (Math.hypot(fr(u * 3) - 0.5, fr(v * 3) - 0.5) < 0.42 ? 0.3 : -0.2);
    default:
      return (hash(Math.floor(u * 8), Math.floor(v * 8)) - 0.5) * 0.6;
  }
}

/** A 7 m square of road from above, drawn once per change: base colour, joints, texture and lane paint. */
export function roadPreview(size = 208) {
  let key = "",
    canvas: HTMLCanvasElement | undefined;
  return (surface: Pavement, color: number, f: FinishLayer, road: Road, halfWidth: number) => {
    const id = JSON.stringify([surface, color, f, road, halfWidth]);
    if (canvas && id === key) return canvas;
    key = id;
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d")!,
      pic = g.createImageData(size, size),
      span = 7,
      half = Math.min(span / 2 - 0.4, Math.max(0.6, halfWidth)),
      walk = surface === "sidewalk" ? 0 : Math.min(span / 2 - half, road.walk / 1000);
    const joints = builtIn(surface),
      tex = textureRepeat(f) ? f : undefined,
      mix = (f.mix ?? 50) / 100;
    const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    const base = rgb(color),
      verge = [104, 126, 72],
      kerb = rgb(0xb0ada5);
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = (i / size - 0.5) * span,
          z = (j / size) * span,
          d = Math.abs(x);
        let c = verge,
          shade = 1;
        if (d <= half) {
          c = base;
          if (joints) {
            let cx = x / joints.w;
            const cz = z / joints.h;
            if (joints.staggered) cx += (Math.floor(cz) & 1) * 0.5;
            const edge = Math.max(Math.abs((cx % 1 + 1) % 1 - 0.5), Math.abs((cz % 1 + 1) % 1 - 0.5));
            if (edge > (joints.staggered ? 0.43 : 0.47)) shade -= 0.3;
          }
          if (tex) shade *= 1 + patternAt(f, x, z) * mix;
          const lane =
            road.line !== "None" &&
            surface !== "sidewalk" &&
            (road.line === "Double" ? Math.abs(d - Math.min(half * 0.5, 0.22)) < 0.06 : d < 0.06) &&
            (road.line !== "Dashed" || z % dash.every < dash.paint);
          if (lane) c = [245, 229, 184];
        } else if (d <= half + walk) {
          c = kerb;
          const slab = Math.max(Math.abs(((z / 1.2) % 1) - 0.5), Math.abs((((d - half) / 1.2) % 1) - 0.5));
          if (slab > 0.47) shade -= 0.25;
        }
        const k = 4 * (i + j * size);
        for (let n = 0; n < 3; n++) pic.data[k + n] = Math.max(0, Math.min(255, c[n] * shade));
        pic.data[k + 3] = 255;
      }
    g.putImageData(pic, 0, 0);
    g.fillStyle = "#fff";
    g.font = "11px system-ui";
    g.fillText("1 m", 8, size - 12);
    g.fillRect(8, size - 8, size / span, 2);
    return canvas;
  };
}
