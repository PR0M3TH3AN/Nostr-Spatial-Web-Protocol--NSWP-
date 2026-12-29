import { setup, hills, light, T, S } from "./ground.ts";
const W = 640, H = 480, { gl, r } = setup(W, H), { groundMaterial } = await import(S + "weathering.ts"), { original } = await import(S + "catalog.ts"), { starterSets } = await import(S + "terrain-rules.ts");
const { highland: G } = await import(S + "geology.ts"); const m = groundMaterial(), scene = new T.Scene(); light(scene); scene.add(hills(m, 160, 120, 26)); const cam = new T.PerspectiveCamera(50, W / H, .1, 1000); cam.position.set(0, 70, 30); cam.lookAt(0, 0, -5);
const l = starterSets[0].layers, px = new Uint8Array(4), sets = [undefined, [l[0]], l.slice(0, 2), l, [...l, ...l].slice(0, 8)], t: number[][] = [[], [], [], [], []];
for (let k = 0; k < 14; k++) sets.forEach((s, i) => { m.paint({ ...original, ...(i === 4 ? { geology: G } : s ? { layers: s } : {}) }); r.render(scene, cam); gl.finish(); const a = performance.now(); r.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.finish(); if (k > 2) t[i].push(performance.now() - a); });
console.log(t.map((x) => x.sort((a, b) => a - b)[x.length >> 1].toFixed(1)).join(" / "), "ms old rules / 1 / 2 / 4 / 8, no graphics chip, 640x480");
process.exit(0);
