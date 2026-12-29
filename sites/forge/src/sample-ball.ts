import { surfaceTile } from "./finishes.js";
import type { MaterialAtlas } from "./material-atlas.js";
import { side as n } from "./material-bake.js";
import { weatherTile } from "./weathering.js";
import type { FinishLayer } from "./environment.js";
// A small, lit swatch. Rasterize only when the finish or the light changes.
// No extra scene, WebGL context, frame callback or network texture.
export function sampleBall(side = 104, atlas?: MaterialAtlas, notify?: () => void) {
  const mid = (side - 1) / 2,
    radius = (side * 48) / 104;
  let key = "",
    canvas: HTMLCanvasElement;
  return (color: number, f: FinishLayer, tile: string | undefined, right: boolean, water: boolean, flat?: "plain" | "boards" | "stone" | "panels") => {
    const stack = notify && f.layers?.some((l) => !l.off && l.opacity) ? atlas?.sample(f, notify) : undefined;
    const id = JSON.stringify([color, f, tile, right, water, !!stack, flat]);
    if (key === id) return canvas;
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const g = canvas.getContext("2d")!,
      pic = g.createImageData(side, side);
    const index = (u: number, v: number) =>
      4 * ((((Math.floor((u * n) / 124) % n) + n) % n) + n * (((Math.floor((v * n) / 124) % n) + n) % n));
    const noise = weatherTile().image.data!;
    const sample = (x: number, y: number) => {
      const rot = ((f.rotate ?? 0) * Math.PI) / 180,
        seed = (f.seed ?? 0) / 255;
      let u = (Math.cos(rot) * x - Math.sin(rot) * y) / 30.72 + 17 * seed,
        v = (Math.sin(rot) * x + Math.cos(rot) * y) / 30.72 + 41 * seed;
      const tex = (s: number, c: number) => noise[4 * ((Math.floor(u * s) & 127) + 128 * (Math.floor(v * s) & 127)) + c] / 255;
      const warp = (f.warp ?? 0) / 50;
      if (warp) {
        const dx = tex(12.416, 0) - 0.5,
          dy = tex(12.416, 1) - 0.5;
        u += dx * warp;
        v += dy * warp;
      }
      const r = tex(30.72, 0),
        g = tex(30.72, 1),
        frac = (a: number) => a - Math.floor(a) - 0.5;
      const circle = (a: number, b: number) => Math.hypot(frac(a), frac(b));
      let value = g;
      switch (f.pattern) {
        case "image":
          if (tile) value = parseInt(tile[(Math.floor(u * 16) & 15) + 16 * (Math.floor(v * 16) & 15)], 16) / 15;
          break;
        case "clouds":
          value = r;
          break;
        case "veins":
          value = Math.min(0.87, Math.abs(r - 0.5 + 0.06 * (g - 0.5)) * 11);
          break;
        case "strata":
          value = 0.5 + 0.42 * Math.sin(v * 29 + r * 5);
          break;
        case "scales":
          value = (0.54 - circle(u * 3 + r * 0.15, v * 3 + g * 0.15)) / 0.19;
          break;
        case "turbulence":
          value = Math.abs(r - 0.5) * 2.4 + 0.23 * g;
          break;
        case "marble":
          value = 0.5 + 0.48 * Math.sin(u * 8 + r * 12 + g * 2);
          break;
        case "brick": {
          const row=Math.floor(v*4), col=u*2+row*.5;
          const joint=Math.max(2*Math.abs(frac(col))-.5,Math.abs(frac(v*4)));
          value=Math.max(0,Math.min(1,(.47-joint)*18))*(.72+.23*(frac(Math.floor(col)*.718+row*.419)+.5)+.05*g);
          break;
        }
        case "planks": {
          const b=frac(Math.floor(v*4)*.618)+.5;
          const cut=Math.min(.5-Math.abs(frac(v*4)),4*(.5-Math.abs(frac(u+b))));
          value=Math.min(1,cut*16)*(.5+.22*b+.19*Math.sin(v*76+r*5+20*b)+.08*g);
          break;
        }
        case "wood":
          value = 0.5 + 0.46 * Math.sin(Math.hypot(u, v * 0.22) * 32 + r * 6);
          break;
        case "cells":
          value = (circle(u * 2 + r * 0.44, v * 2 + g * 0.44) - 0.05) / 0.43;
          break;
        case "ridged":
          value = 1 - Math.abs(r + g * 0.35 - 0.67) * 2;
          break;
      }
      value += ((tex(119, 0) - 0.5) * (f.octave ?? 0)) / 100;
      return Math.max(0, Math.min(1, 0.5 + ((value - 0.5) * (f.contrast ?? 50)) / 50));
    };
    const rough = (f.rough ?? (water ? 46 : 68)) / 100,
      bump = (f.bump ?? 20) / 100,
      shine = (f.shine ?? (water ? 50 : 12)) / 100,
      reflect = (f.reflect ?? (water ? 36 : 0)) / 100;
    const scale = 65 / Math.max(0.15, (f.scale ?? 100) / 100),
      lx = right ? 0.55 : -0.55;
    // A square cut from the same two metres of cladding as the building shader.
    const relief = flat && flat !== "plain" ? surfaceTile().image : undefined;
    const channel = flat === "boards" ? 0 : flat === "stone" ? 1 : 2;
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++) {
        const x = flat ? 0 : (i - mid) / radius,
          y = flat ? 0 : (mid - j) / radius;
        if (x * x + y * y >= 1) continue;
        const z = Math.sqrt(1 - x * x - y * y),
          u = flat ? i * scale / side : Math.atan2(x, z) * scale,
          v = flat ? (side - j - 1) * scale / side : Math.asin(y) * scale;
        const shade = relief ? Math.sqrt(relief.data![4 * (Math.floor(i * relief.width / side) +
          Math.floor((side - j - 1) * relief.height / side) * relief.width) + channel] * 1.16 / 255) : 1;
        const idx = index(u, v),
          response = idx + 4 * n * n;
        const amount = stack ? stack[idx + 3] / 255 : 0;
        const grain = stack ? stack[response] / 255 : 0;
        const roughness = stack ? stack[response + 1] / 255 : rough;
        const specular = stack ? stack[response + 2] / 255 : shine;
        const reflection = stack ? stack[response + 3] / 255 : reflect;
        const m = sample(u, v),
          nx = x + (1 - amount) * bump * (m - sample(u + 2, v)) + (stack ? grain - stack[index(u + 3, v) + 4 * n * n] / 255 : 0),
          ny = y + (1 - amount) * bump * (m - sample(u, v + 2)) + (stack ? grain - stack[index(u, v + 3) + 4 * n * n] / 255 : 0);
        const norm = Math.hypot(nx, ny, z),
          light = Math.max(0, (lx * nx + 0.56 * ny + 0.62 * z) / norm);
        const gloss =
          Math.pow(Math.max(0, (lx * nx + 0.56 * ny + 1.62 * z) / (1.8 * norm)), 8 + 240 * (1 - roughness) ** 2) * specular;
        const k = 4 * (j * side + i);
        for (let c = 0; c < 3; c++) {
          const first = (color >> ((2 - c) * 8)) & 255,
            second = ((f.tint ?? color) >> ((2 - c) * 8)) & 255;
          const base = first + ((second - first) * m * (f.mix ?? 50)) / 100;
          const tint = ny * z > 0.08 ? 155 + c * 38 : 42 + c * 6;
          const underlying = base * (1 + ((m - 0.5) * (f.mix ?? 50)) / 72);
          const pigment = stack
            ? Math.pow(stack[idx + c] / 255 + (1 - amount) * (Math.max(0, underlying) / 255) ** 2.2, 1 / 2.2) * 255
            : underlying;
          const albedo = pigment * shade * (0.45 + 0.72 * light);
          const edge = reflection * (0.18 + 0.76 * (1 - z) ** 2);
          pic.data[k + c] = albedo * (1 - edge) + tint * edge + gloss * 255;
        }
        pic.data[k + 3] = 255;
      }
    g.putImageData(pic, 0, 0);
    key = id;
    return canvas;
  };
}
