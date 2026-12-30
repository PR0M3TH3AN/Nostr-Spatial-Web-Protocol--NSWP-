// The page of forge-cast-look.mjs: one figure, drawn as in a level, by day or by a lamp, without and with what it wears close by.
import * as T from "three";
import { ChrActor } from "../sites/forge/src/character-course.js";
import { ChrBatch } from "../sites/forge/src/character-draw.js";
import { chrExample } from "../sites/forge/src/character-examples.js";
import type { ChrFine } from "../sites/forge/src/character-fine.js";
import { chrHair } from "../sites/forge/src/character-fur.js";
import { allTiles, sheetBytes } from "../sites/forge/src/close-tiles.js";
import { figure } from "../sites/forge/src/figure-index.js";
import { fineTiles } from "../sites/forge/src/surface-tiles.js";

const size = 900, g = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
g.setSize(size, size, false);
g.shadowMap.enabled = true;
const t0 = performance.now(), data = allTiles(fineTiles());
const sheets = new T.DataArrayTexture(data as Uint8Array<ArrayBuffer>, 256, 256, data.length / sheetBytes);
sheets.wrapS = sheets.wrapT = T.RepeatWrapping;
sheets.magFilter = T.LinearFilter;
sheets.minFilter = T.LinearMipmapLinearFilter;
sheets.anisotropy = 4;
sheets.generateMipmaps = sheets.needsUpdate = true;
const t1 = performance.now(), fine: ChrFine = { sheets, hair: chrHair() }, hairMs = performance.now() - t1;

function stage(room: boolean) {
  const scene = new T.Scene(), floor = new T.Mesh(new T.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: room ? 0x5d4430 : 0x7d8a62 }));
  floor.receiveShadow = true;
  scene.add(floor);
  if (room) {
    scene.background = new T.Color(0x1d1713);
    const wall = new T.Mesh(new T.PlaneGeometry(30, 6), new T.MeshLambertMaterial({ color: 0x8b7a64 }));
    wall.position.set(0, 3, -2.2);
    wall.receiveShadow = true;
    const lamp = new T.PointLight(0xffc27a, 9, 14, 2);
    lamp.position.set(1.1, 2.1, 1.5);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.normalBias = 0.01;
    lamp.shadow.radius = 3;
    scene.add(wall, lamp, new T.HemisphereLight(0x9fb0c8, 0x4a3524, 0.42));
  } else {
    scene.background = new T.Color(0xbfd6e4);
    const sun = new T.DirectionalLight(0xffeed7, 2.6);
    sun.position.set(4, 6, 4.5);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.9, bottom: -1.4, near: 0.1, far: 22 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.006;
    sun.shadow.bias = -0.0002;
    scene.add(sun, new T.HemisphereLight(0xdfeefa, 0x8d8468, 1.25));
  }
  return scene;
}
const stages = { day: stage(false), room: stage(true) }, batches = new Map<string, ChrBatch>();
type Worn = false | 3 | 6;
function batch(who: string, tier: number, after: Worn, copies = 1) {
  const key = who + tier + after + copies;
  let b = batches.get(key);
  if (!b) {
    const actors = Array.from({ length: copies }, (_, i) => {
      const a = new ChrActor(chrExample(who === "wolf" ? "dog" : who === "dog" ? "dog" : "villager", figure(who)));
      a.ground = (x, z, _y, _p, out) => { out.at.x = x; out.at.y = 0; out.at.z = z; out.normal.x = out.normal.z = 0; out.normal.y = 1; return true; };
      a.root.x = copies > 1 ? (i % 5) * 0.9 - 1.8 : 0;
      a.root.z = -Math.floor(i / 5) * 1.6;
      for (let k = 0; k < 40; k++) a.pose.step(a.root, 1 / 72, a.ground, a.input);
      return a;
    });
    b = new ChrBatch(actors, after ? { ...fine, skins: after } : null);
    b.begin();
    actors.forEach((_, i) => { b!.bindings[i].solve(tier); b!.draw(i, tier); });
    b.finish();
    batches.set(key, b);
  }
  return b;
}
const camera = new T.PerspectiveCamera(50, 1, 0.05, 80);
type Shot = { who: string; metres: number; light: "day" | "room"; after: Worn; at: number[]; turn: number; high: number };
// As the level chooses: finely within 6 m, less so within 16.
const tierOf = (metres: number) => (metres < 6 ? 0 : metres < 16 ? 1 : 2);
function look(o: Shot) {
  const [x, y, z] = o.at, up = Math.asin(Math.max(-0.9, Math.min(0.9, (o.high - y) / o.metres)));
  camera.position.set(x + o.metres * Math.cos(up) * Math.sin(o.turn), o.high, z + o.metres * Math.cos(up) * Math.cos(o.turn));
  camera.lookAt(x, y, z);
}
Object.assign(window, {
  made: { sheetsMs: t1 - t0, hairMs },
  shoot(o: Shot) {
    const b = batch(o.who, tierOf(o.metres), o.after), scene = stages[o.light];
    look(o);
    scene.add(b.group);
    g.render(scene, camera);
    b.group.removeFromParent();
    return { url: g.domElement.toDataURL("image/png"), draws: b.draws, triangles: b.triangles };
  },
  /** Graphics time of the figure alone, for two eyes of a headset, in one page: without, with, with, without. */
  async time(who: string, metres: number, copies: number, rounds: number) {
    const gl = g.getContext() as WebGL2RenderingContext, ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    if (!ext) return "no timer";
    const target = new T.WebGLRenderTarget(1680, 1760, { samples: 4 }), scene = stages.day, floor = scene.children[0];
    look({ who, metres, light: "day", after: false, at: [0, who === "dog" ? 0.42 : 0.95, 0], turn: 1.1, high: who === "dog" ? 0.9 : 1.4 });
    const wide = new T.PerspectiveCamera(96, 1680 / 1760, 0.05, 80);
    wide.position.copy(camera.position);
    wide.quaternion.copy(camera.quaternion);
    floor.visible = false;
    g.shadowMap.autoUpdate = false;
    const run = async (after: Worn | undefined, n: number) => {
      const b = after === undefined ? undefined : batch(who, tierOf(metres), after, copies);
      if (b) scene.add(b.group);
      g.setRenderTarget(target);
      g.render(scene, wide);
      const q = gl.createQuery()!;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      for (let i = 0; i < n; i++) g.render(scene, wide);
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      gl.flush();
      b?.group.removeFromParent();
      while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) await new Promise((d) => setTimeout(d, 4));
      return (2 * gl.getQueryParameter(q, gl.QUERY_RESULT)) / n / 1e6;
    };
    const out = { empty: [] as number[], before: [] as number[], three: [] as number[], six: [] as number[] };
    await run(false, 4); await run(3, 4); await run(6, 4);
    for (let i = 0; i < rounds; i++) {
      out.empty.push(await run(undefined, 40));
      out.before.push(await run(false, 40));
      out.three.push(await run(3, 40));
      out.six.push(await run(6, 40));
      out.six.push(await run(6, 40));
      out.three.push(await run(3, 40));
      out.before.push(await run(false, 40));
      out.empty.push(await run(undefined, 40));
    }
    g.setRenderTarget(null);
    floor.visible = true;
    g.shadowMap.autoUpdate = true;
    target.dispose();
    const mid = (a: number[]) => +a.sort((x, y) => x - y)[a.length >> 1]!.toFixed(3), size = (w: Worn) => { const b = batch(who, tierOf(metres), w, copies); return [b.draws, b.triangles]; };
    return { who, metres, copies, emptyMs: mid(out.empty), beforeMs: mid(out.before), threeMs: mid(out.three), sixMs: mid(out.six), all: out, before: size(false), three: size(3), six: size(6) };
  },
  card: () => { const gl = g.getContext(), e = gl.getExtension("WEBGL_debug_renderer_info"); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?"; },
});
