// The Studio's own geometry rules (studio-mesh.ts: editedGeometry, soften, project) written out without three, to draw the file elsewhere.
import { readFileSync, writeFileSync } from "node:fs";
const S = new URL("../../src/", import.meta.url).href;
const { readModel } = await import(S + "studio-file.ts");
const { cage } = await import(S + "studio-cage.ts");
const { buildingLayer } = await import(S + "studio-finishes.ts");
const { bakeRows, side } = await import(S + "material-bake.ts");
const { model } = readModel(readFileSync(process.argv[2], "utf8"));
const finishes = [...new Set(model.parts.map((p) => p.finish))], tiles = {};
for (const f of finishes) { const l = buildingLayer(f); if (l) { const raw = new Uint8Array(side * side * 8); for (let y = 0; y < side; y += 2) bakeRows(l, raw, y, 2, side); tiles[f] = { base: l.color ?? 0x808080, raw: Buffer.from(raw).toString("base64") }; } }
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); }, dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const out = [], report = [];
for (const p of model.parts) {
  const c = cage("Box", p.edits ?? []), size = [p.width, p.height, p.depth], mm = c.points.map((q) => q.map((v, k) => v * size[k] / 1000));
  const curved = p.edits?.[0][0] === "Mesh" && ["Glass","Old brass","Steel","Cloth","Linen","Porcelain","Enamel"].includes(p.finish);
  const mapped = ["Oak","Walnut","Cloth","Linen"].includes(p.finish) || !!buildingLayer(p.finish);
  const face = c.faces.map((f) => { const q = f.map((i) => mm[i]); return unit(cross(sub(q[2], q[0]), sub(q[3] ?? q[0], q[1]))); });
  const at = mm.map(() => []); c.faces.forEach((f, i) => f.forEach((v) => at[v].push(face[i])));
  // Which way the faces look, piece by piece.
  const parent = mm.map((_, i) => i), root = (i) => parent[i] === i ? i : (parent[i] = root(parent[i])); c.faces.forEach((f) => f.forEach((v) => (parent[root(v)] = root(f[0]))));
  const vol = {}; c.faces.forEach((f) => { const k = root(f[0]); for (let j = 1; j + 1 < f.length; j++) vol[k] = (vol[k] ?? 0) + dot(mm[f[0]], cross(mm[f[j]], mm[f[j + 1]])) / 6; });
  const bad = Object.values(vol).filter((v) => v <= 0).length; if (bad) report.push(`${p.name}: ${bad} of ${Object.keys(vol).length} pieces inside out`);
  const ya = p.yaw * Math.PI / 180, turn = ([x, y, z]) => [x * Math.cos(ya) + z * Math.sin(ya), y, -x * Math.sin(ya) + z * Math.cos(ya)];
  c.faces.forEach((f, i) => {
    const ns = f.map((v) => !curved ? face[i] : unit(at[v].filter((n) => dot(n, face[i]) > .48).reduce((s, n) => s.map((x, k) => x + n[k]), [0, 0, 0])));
    const n = face[i].map(Math.abs), axis = n.indexOf(Math.max(...n)); let u = (axis + 1) % 3, v = (axis + 2) % 3; if (u === 1 || v === 0) [u, v] = [v, u];
    const repeat = ["Cloth","Linen"].includes(p.finish) ? 108 : 950;
    const uv = f.map((q, j) => mapped ? [mm[q][u] / repeat + p.id * .31, mm[q][v] / repeat + p.id * .13] : [[0,0],[1,0],[1,1],[0,1]][j]);
    for (let j = 1; j + 1 < f.length; j++) out.push({ m: finishes.indexOf(p.finish), v: [0, j, j + 1].map((k) => [...turn(mm[f[k]]).map((q, a) => q + [p.x, p.y, p.z][a]), ...turn(ns[k]), ...uv[k]]) });
  });
}
console.log(report.join("\n") || "every piece faces outward", out.length);
writeFileSync(process.argv[3], [`${finishes.length} ${out.length}`, ...finishes, ...out.map((t) => t.m + " " + t.v.flat().map((x) => +x.toFixed(4)).join(" "))].join("\n"));
writeFileSync(process.argv[3] + ".tiles.json", JSON.stringify({ side, tiles }));
