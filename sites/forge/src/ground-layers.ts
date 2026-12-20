import { cliffAngle, type Paint } from "./catalog.js";

// The natural ground's own layering, as weathering.ts shades it before
// erosion, moisture, edge breakup and hand paint: cover on gentle ground,
// earth from the earth angle, rock from the rock angle, and snow above the
// snow line on ground gentle enough to hold it. Keep the numbers in step
// with weathered() so the chart tells the truth.
export const groundRange = { low: -8, high: 24 } as const;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const cos = (deg: number) => Math.cos((Math.max(0, Math.min(90, deg)) * Math.PI) / 180);

export function groundRules(p: Paint) {
  const rock = cliffAngle(p),
    feather = Math.max(0.25, p.blend ?? 12),
    earth = p.earthAngle ?? Math.max(0, rock - 8);
  const snow = p.geology && p.geology.snow < 25000 ? p.geology.snow / 1000 : undefined;
  return { rock, earth, feather, snow };
}

/** Weights of cover, earth, rock and snow at a slope (degrees) and height (metres). They sum to 1. */
export function groundWeights(p: Paint, angle: number, height: number) {
  const r = groundRules(p),
    up = cos(angle);
  const stone = 1 - smooth(cos(r.rock + r.feather), cos(r.rock - r.feather), up);
  const worn = 1 - smooth(cos(r.earth + r.feather), cos(r.earth - r.feather), up);
  let cover = (1 - worn) * (1 - stone),
    earth = worn * (1 - stone),
    rock = stone,
    snow = 0;
  if (r.snow !== undefined) {
    snow = smooth(r.snow - 1, r.snow + 0.55, height) * smooth(0.22, 0.74, up);
    cover *= 1 - snow;
    earth *= 1 - snow;
    rock *= 1 - snow;
  }
  return { cover, earth, rock, snow };
}

const span = (a: number, b: number) => Math.round(Math.max(0, a)) + "°–" + Math.round(Math.min(90, b)) + "°";
/** One line for each layer, saying where it shows. Each edge fades over ± the feather. */
export function groundBands(p: Paint) {
  const r = groundRules(p);
  const low = Math.min(r.earth, r.rock),
    bands: { slot: "grass" | "soil" | "rock" | "snow"; text: string }[] = [
      { slot: "grass", text: "Cover · flatter than " + Math.round(low) + "°" },
    ];
  if (r.earth < r.rock) bands.push({ slot: "soil", text: "Earth · " + span(r.earth, r.rock) });
  bands.push({ slot: "rock", text: "Rock · steeper than " + Math.round(r.rock) + "°" });
  bands.push({
    slot: "snow",
    text: r.snow === undefined ? "Snow · off" : "Snow · above " + r.snow + " m on slopes under about 60°",
  });
  return bands;
}

/** Slope across, height up: the colour the ground takes at each. Drawn only when the rules or colours change. */
export function groundChart(size = 208) {
  let key = "",
    canvas: HTMLCanvasElement | undefined;
  return (p: Paint, colors: { cover: number; earth: number; rock: number }) => {
    const id = JSON.stringify([groundRules(p), colors]);
    if (canvas && id === key) return canvas;
    key = id;
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d")!,
      left = 26,
      bottom = 18,
      w = size - left - 4,
      h = size - bottom - 4,
      pic = g.createImageData(w, h);
    const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    const [cv, ea, ro, sn] = [rgb(colors.cover), rgb(colors.earth), rgb(colors.rock), [219, 230, 248]];
    for (let y = 0; y < h; y++) {
      const height = groundRange.high - (y / (h - 1)) * (groundRange.high - groundRange.low);
      for (let x = 0; x < w; x++) {
        const wt = groundWeights(p, (x / (w - 1)) * 90, height),
          k = 4 * (x + y * w);
        for (let n = 0; n < 3; n++) pic.data[k + n] = wt.cover * cv[n] + wt.earth * ea[n] + wt.rock * ro[n] + wt.snow * sn[n];
        pic.data[k + 3] = 255;
      }
    }
    g.fillStyle = "#181818";
    g.fillRect(0, 0, size, size);
    g.putImageData(pic, left, 4);
    g.fillStyle = "#ddd";
    g.strokeStyle = "#0008";
    g.font = "10px system-ui";
    const r = groundRules(p);
    g.setLineDash([3, 3]);
    for (const angle of [r.earth, r.rock]) {
      const x = left + (angle / 90) * (w - 1);
      g.beginPath();
      g.moveTo(x, 4);
      g.lineTo(x, 4 + h);
      g.stroke();
    }
    if (r.snow !== undefined) {
      const y = 4 + ((groundRange.high - r.snow) / (groundRange.high - groundRange.low)) * (h - 1);
      g.beginPath();
      g.moveTo(left, y);
      g.lineTo(left + w, y);
      g.stroke();
    }
    g.setLineDash([]);
    for (const angle of [0, 45, 90]) g.fillText(angle + "°", left + (angle / 90) * (w - 14), size - 5);
    for (const m of [24, 8, -8]) g.fillText(m + "m", 1, 4 + ((groundRange.high - m) / 32) * (h - 1) + (m === 24 ? 8 : m === -8 ? 0 : 3));
    return canvas;
  };
}
