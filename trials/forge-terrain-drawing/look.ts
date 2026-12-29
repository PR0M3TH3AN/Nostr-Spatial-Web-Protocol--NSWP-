import { setup, hills, light, png, T, S } from "./ground.ts";
const W = 1200, H = 760, { gl, r } = setup(W, H);
const { groundMaterial } = await import(S + "weathering.ts"), { original } = await import(S + "catalog.ts"), { highland } = await import(S + "geology.ts"), { layersOf, starterSets } = await import(S + "terrain-rules.ts");
const base = { ...original, geology: { ...highland, snow: 18000 } };
const cases: [string, any][] = [["classic", base], ["derived", { ...base, layers: layersOf(base) }], ["plainderived", { ...original, layers: layersOf(original) }], ["plain", original], ...starterSets.map((s: any) => [s.name, { ...original, layers: s.layers }])];
for (const [name, p] of cases) {
  const m = groundMaterial(); m.paint(p);
  const scene = new T.Scene(); light(scene); scene.add(hills(m, 160, 400, 26, (x, z) => (Math.hypot(x + 20, z - 25) < 7 ? 1 : 0)));
  const cam = new T.PerspectiveCamera(50, W / H, .1, 1000); cam.position.set(-34, 21, 60); cam.lookAt(0, 7, -10); r.render(scene, cam);
  png(gl, W, H, `look-${name.replace(/ /g, "")}.png`); console.log(name, gl.getError());
}
const prog = r.info.programs[0].program, N = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); let v = 0; for (let i = 0; i < N; i++) { const u = gl.getActiveUniform(prog, i); if (!/forgeLand\[/.test(u.name) && u.type < 35676 + 1 && u.type !== 35678) v += u.size * (({ 35674: 2, 35675: 3, 35676: 4 } as any)[u.type] ?? 1); } console.log("vec4s", v);
