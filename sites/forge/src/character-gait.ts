import { chrClamp, chrDistance } from "../../../packages/sdk/src/characters/index.js";
import { ChrActor, chrStep } from "./character-course.js";
import type { ChrFigure } from "./character-skin.js";
import { chrExample } from "./character-examples.js";

// A provisional sketch of normal adult walking, not measured subject data.
// Keep reference samples out of the solver. Accept a locally supplied curve
// as ordered pairs of stride percentage and flexion in degrees.
const chrSketch = [
  [0, 5],
  [12, 15],
  [32, 5],
  [40, 5],
  [50, 10],
  [60, 40],
  [73, 60],
  [85, 30],
  [100, 5],
];
export function chrCycle(
  reference = chrSketch,
  source = "Illustrative adult walk · approximate landmarks",
  figure?: ChrFigure,
) {
  const actor = new ChrActor(chrExample("villager"), 0, figure),
    pose = actor.pose,
    w = pose.walk,
    l = pose.rig.legs[0];
  let start = -1,
    stride = 0;
  const degrees: number[] = [];
  for (let k = 0; k < 1500; k++) {
    actor.root.z += actor.speed * chrStep;
    const held = w.feet[0].planted;
    pose.step(actor.root, chrStep);
    if (!held && w.feet[0].planted && k > 240) {
      if (start >= 0) stride = actor.root.z - start;
      else start = actor.root.z;
    }
    if (start < 0) continue;
    const hip = pose.joints[l.first].at,
      knee = pose.joints[l.first + 1].at,
      ankle = pose.joints[l.first + 2].at;
    const a = chrDistance(hip, knee),
      b = chrDistance(knee, ankle),
      c = chrDistance(hip, ankle);
    degrees.push((Math.acos(chrClamp((c * c - a * a - b * b) / (2 * a * b), -1, 1)) * 180) / Math.PI);
    if (stride) break;
  }
  if (!stride) throw Error("No complete right stride.");
  const samples = degrees.map((v, i) => [(100 * i) / (degrees.length - 1), v]);
  const x = (p: number) => 78 + p * 7.52,
    y = (d: number) => 396 - d * 4.12;
  function line(data: number[][], color: string, dash: string) {
    return (
      '<polyline fill="none" stroke="' +
      color +
      '" stroke-width="3.6" stroke-linejoin="round" stroke-dasharray="' +
      dash +
      '" points="' +
      data.map(([p, d]) => x(p).toFixed(1) + "," + y(d).toFixed(1)).join(" ") +
      '"/>'
    );
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 484" width="880" height="484" role="img" aria-label="Right knee flexion over a walking stride">
<rect width="880" height="484" fill="#fcfbf5"/>
<g font-family="system-ui,sans-serif" fill="#193036" font-size="15">
<text x="48" y="39" font-size="24" font-weight="bold">Right knee flexion · degrees</text>
<text x="830" y="37" text-anchor="end">${actor.speed.toFixed(2)} m/s · ${stride.toFixed(2)} m stride · 72 Hz</text>
<path d="M78 72h42" stroke="#006e68" stroke-width="4"/><text x="130" y="77">Forge villager</text>
<path d="M299 72h42" stroke="#b15c23" stroke-width="4" stroke-dasharray="8 5"/><text x="351" y="77">${source.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</text>
<rect x="78" y="107" width="466" height="289" fill="#eaf0eb"/>
${Array.from({ length: 8 }, (_, i) => `<path d="M78 ${y(i * 10)}h752" stroke="#d1d9d5"/><text x="60" y="${y(i * 10) + 5}" text-anchor="end">${i * 10}°</text>`).join("")}
${Array.from({ length: 11 }, (_, i) => `<text x="${x(i * 10)}" y="424" text-anchor="middle">${i * 10}%</text>`).join("")}
<text x="105" y="136">Stance</text><text x="754" y="136">Swing</text>
${line(reference, "#b15c23", "8 5")}${line(samples, "#006e68", "none")}
<text x="454" y="462" text-anchor="middle">Right heel contact to next right heel contact</text></g></svg>`;
  return { source, svg, samples, stride, speed: actor.speed, reference, figure: actor.figureData?.id ?? "Studio" };
}
