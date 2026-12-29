import { setup, hills, light, png, T, S } from "./ground.ts";
const { gl, r } = setup(900, 600), out = process.argv[2]!;
const { groundMaterial, weathered } = await import(S + "weathering.ts"), { original, collections } = await import(S + "catalog.ts"), { highland } = await import(S + "geology.ts");
const cases: [string, any][] = [["plain", original], ["highland", { ...original, geology: highland }], ["badlands", collections.find((c: any) => c.name === "Badlands").paint], ["moraine", collections.find((c: any) => c.name === "Moraine").paint],
  ["sets", { ...original, geology: highland, finishes: { rock: { pattern: "brick", mix: 60, scale: 100 } }, regions: [{ angle: 20, geology: { ...highland, stone: "sandstone" }, rock: 0xa04020 }, { name: "x" }] }]];
const reg = new Uint8Array(128 * 128 * 4); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const w = Math.max(0, 1 - Math.hypot(i - 80, j - 50) / 40), q = 4 * (i + j * 128); reg[q] = 255 * Math.min(1, w * 2); reg[q + 3] = 255; }
const { createHash } = await import("node:crypto");
for (const grid of [false, true]) for (const [name, p] of cases) {
  const m = grid ? weathered(new T.MeshLambertMaterial({ color: 0x888888 }), true) : groundMaterial(); m.paint(p);
  if (name === "sets") { const t = new T.DataTexture(reg, 128, 128); t.needsUpdate = true; m.regions(t, 160); }
  const scene = new T.Scene(); light(scene); scene.add(hills(m, 160, 200, 26, (x, z) => (Math.hypot(x + 20, z - 25) < 9 ? 1 : 0), (x, z) => (Math.hypot(x - 20, z - 30) < 8 ? [0, 0, 1, 0] : [0, 0, 0, 0])));
  const cam = new T.PerspectiveCamera(50, 1.5, .1, 1000); cam.position.set(-30, 26, 68); cam.lookAt(2, 5, -10); r.render(scene, cam);
  const d = png(gl, 900, 600, `${out}-${name}${grid ? "-grid" : ""}.png`); console.log(name, grid, gl.getError(), createHash("sha256").update(d).digest("hex").slice(0, 16)); m.dispose();
}
