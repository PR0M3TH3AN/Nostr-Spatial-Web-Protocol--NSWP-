// A bullet (protocol/17-items.md, "A bullet"): where it strikes at every distance and however often the page draws, that
// it flies through nothing, what is seen of it, and that everything else flies as before.
import { buildHit, buildItem, createRate, finalizeEvent, parseItem, parseShot, PLAY_LIMITS, type Item, type ItemInput } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
const boxes: { ask: (a: unknown) => void }[] = [];
vi.mock("../src/item-box.js", () => ({
  runInBox: async (_script: string, on: { ask: (a: unknown) => void }) => {
    boxes.push({ ask: on.ask });
    return { stop() {}, tell() {} };
  },
}));
const { allowScript, createPlay, BULLET_KICK } = await import("../src/play.js");
const { PLAY_SAID } = await import("../src/room.js");
const { createHeldLamps } = await import("../src/held-lamp.js");
const { createLaserSeen, LASER, laserWait } = await import("../src/laser.js");
const { createStrikes, dotAt, madeOf, STRIKES } = await import("../src/bullets.js");

const H = (c: string) => c.repeat(64);
const BULLET = { speed: 920, slows: 0.03544, lift: 0.0016, spread: 0 };
const rifle = (o: Partial<ItemInput["sends"] extends (infer S)[] | undefined ? S : never> = {}, count = 30) =>
  parseItem(
    finalizeEvent(
      buildItem({
        d: "rifle",
        title: "Rifle",
        model: { url: `https://items.example/${H("a")}.glb`, sha256: H("a") },
        size: [0.058, 0.275, 0.88],
        behaviors: ["holdable"],
        script: { url: `https://items.example/${H("c")}.js`, sha256: H("c") },
        sends: [{ name: "tracer", model: { url: `https://items.example/${H("b")}.glb`, sha256: H("b") }, size: [0.01, 0.01, 0.03], speed: 40, lift: 0.031, stick: 0.05, bullet: BULLET, ...o }],
        rounds: [{ of: "tracer", count, reload: 2.2 }],
        does: { use: "Fire" },
        muzzle: [0, 0.191, -0.44],
        aim: { at: [0, 0.256, 0.1], zoom: 0.7 },
        now: 1_800_000_000,
        ...{},
      } as ItemInput)!,
      sha256(utf8ToBytes("nswp sdk bullets test maker")),
    ),
  )!;

let now = 0;
vi.spyOn(performance, "now").mockImplementation(() => now);
afterEach(() => void (now += 60_000));

/** A visitor at the middle, looking along -z, the barrel 6.5 cm under their eye; and what the room was told. */
const shooter = async (o: { item?: Item; wall?: number; thick?: number; sighting?: boolean; extra?: object; also?: THREE.Object3D[]; at?: [number, number, number] } = {}) => {
  allowScript(H("c"));
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 3000);
  camera.position.y = 1.6;
  rig.add(camera);
  scene.add(rig);
  const model = new THREE.Group();
  model.position.set(...(o.at ?? [0, -0.256, -0.4]));
  camera.add(model);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(60, 60, o.thick ?? 0.02), new THREE.MeshStandardMaterial());
  wall.name = "wall";
  wall.position.set(0, 0, -(o.wall ?? 20) - (o.thick ?? 0.02) / 2);
  if (o.wall) scene.add(wall);
  if (o.also) scene.add(...o.also);
  scene.updateMatrixWorld(true);
  const told: string[] = [];
  const landed: { at: [number, number, number]; on: string }[] = [];
  const item = o.item ?? rifle();
  const items = { known: (c: string): Item | null => (c === item.id ? item : null), sent: async () => new THREE.Group(), clips: () => [], sound: async () => null, script: async () => "// its logic", describe: async () => item } as unknown as Parameters<typeof createPlay>[0]["items"];
  const play = createPlay({ scene, camera, rig, items, rule: () => "allowed", me: () => H("9"), people: () => [], itemsMuted: () => false, tell: (said) => void told.push(said), scripts: true, sighting: () => o.sighting ?? true, onLanded: (l) => void landed.push(l), ...o.extra });
  await play.held(item, model);
  const fire = () => boxes.at(-1)!.ask({ ask: "send", name: "tracer", speed: 40, stick: 0.05, lift: 0.031, spread: 0.004 });
  /** So many seconds of it, at so many pictures a second. */
  const run = (seconds: number, rate = 72) => {
    for (let t = 0; t < seconds; t += 1 / rate) {
      now += 1000 / rate;
      play.update(1 / rate);
    }
  };
  run(0.02);
  return { scene, camera, rig, model, wall, play, told, landed, fire, run };
};

describe("a bullet", () => {
  it("strikes where the table says at every distance, drawn 30, 72 or 90 times a second", async () => {
    // Centimetres above (+) or below (-) the sight's line (RIFLE-REAL, 509).
    for (const [far, over, near] of [[10, -4.9, 0.3], [50, 0, 0.3], [100, 3.2, 0.4], [200, -1.9, 0.8], [300, -26, 1.5], [500, -160, 6]] as const) {
      const struck: number[] = [];
      for (const rate of [30, 72, 90]) {
        const s = await shooter({ wall: far + 0.84 });
        s.fire();
        s.run(1.2, rate);
        expect(s.landed, `${far} m at ${rate}`).toHaveLength(1);
        struck.push(100 * (s.landed[0]!.at[1] - 1.6));
        expect(Math.abs(s.landed[0]!.at[0])).toBeLessThan(0.01);
      }
      for (const cm of struck) expect(Math.abs(cm - over), `${far} m: ${struck.join(", ")}`).toBeLessThan(near);
      expect(Math.max(...struck) - Math.min(...struck)).toBeLessThan(0.5);
    }
  });

  it("flies through nothing: a sheet of 2 mm at any distance, and someone three metres off", async () => {
    for (const wall of [1, 1.7, 3, 7.77, 13, 26.9, 41]) {
      const s = await shooter({ wall, thick: 0.002 });
      s.fire();
      s.run(0.2, 30);
      expect([s.landed.length, s.landed[0]?.on, Math.round(-s.landed[0]!.at[2] * 100) / 100], `${wall} m`).toEqual([1, "world", wall]);
    }
    const head = new THREE.Object3D();
    head.position.set(0.05, 1.6, -3);
    const s = await shooter({ wall: 9 });
    s.scene.add(head);
    head.updateMatrixWorld(true);
    s.play.bodyHolds({ id: "guard", head, held: null }, rifle());
    s.fire();
    s.run(0.1, 30);
    expect(s.landed.map((l) => l.on)).toEqual(["guard"]);
  });

  it("is said at its own speed, and an item without the word still goes at 40", async () => {
    const speed = (told: string[]) => Math.round(Math.hypot(...parseShot(told.find((t) => t.startsWith("shot:"))!, 1000)!.velocity));
    const s = await shooter({ wall: 20 });
    s.fire();
    expect(speed(s.told)).toBe(920);
    const old = await shooter({ wall: 20, item: rifle({ bullet: undefined }) });
    old.fire();
    expect(speed(old.told)).toBe(40);
    old.run(0.2);
    expect(old.landed).toHaveLength(0);
  });

  it("leaves nobody faster than their item: a dart said at 920 is flown at 40, a bullet at its own speed", async () => {
    for (const [item, far] of [[rifle(), 80], [rifle({ bullet: undefined }), 4]] as const) {
      const head = new THREE.Vector3(5, 1.6, 0);
      const s = await shooter({ item, extra: { people: () => [{ pubkey: H("7"), head, body: new THREE.Object3D(), over: new THREE.Object3D(), holding: item.id, held: null }] } });
      s.play.heard(H("7"), "shot:4,tracer,5,1.5,0,0,0,-5000,0.05");
      await Promise.resolve();
      s.run(0.1);
      const at = s.play.info().things[0]!.at;
      expect(-at[2]).toBeGreaterThan(far - 6);
      expect(-at[2]).toBeLessThan(far + 20);
    }
  });

  it("isn't followed again and again for one who keeps saying it reached them", async () => {
    const person = { pubkey: H("7"), head: new THREE.Vector3(40, 1.6, 0), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: "", held: null };
    const s = await shooter({ extra: { people: () => [person] } });
    s.fire();
    s.run(0.1);
    const id = s.play.info().things[0]!.id;
    const looks = vi.spyOn(Math, "sqrt");
    const say = (n: number) => {
      looks.mockClear();
      for (let i = 0; i < n; i++) s.play.heard(H("7"), `hit:${H("9")},${id},0,1,0`);
      return looks.mock.calls.length;
    };
    const three = say(3);
    expect(three).toBeGreaterThan(300);
    expect(say(60)).toBeLessThan(three / 10);
    looks.mockRestore();
    expect(s.play.info().hits.dropped).toBe(63);
  });

  it("glows every fourth time and for the last three of a magazine, the same for everyone; a world may have all or none", async () => {
    const glowing = async (tracers?: string) => {
      const s = await shooter({ wall: 9, item: rifle({}, 12), extra: tracers ? { tracers } : {} });
      const seen: number[] = [];
      for (let i = 1; i <= 12; i++) {
        s.fire();
        s.run(1 / 72);
        const streaks = s.scene.children.filter((c) => (c as THREE.Mesh).isMesh && c !== s.wall && (c as THREE.Mesh).geometry.getAttribute("color")?.count === 75 && c.visible);
        if (streaks.length) seen.push(i);
        s.run(0.3);
      }
      return { seen, ids: s.told.filter((t) => t.startsWith("shot:")).map((t) => parseShot(t)!.id % 4 === 0) };
    };
    const { seen, ids } = await glowing();
    expect(seen).toEqual([4, 8, 10, 11, 12]);
    expect(ids.flatMap((glows, i) => (glows ? [i + 1] : []))).toEqual(seen);
    expect((await glowing("every")).seen).toHaveLength(12);
    expect((await glowing("none")).seen).toHaveLength(0);
  });

  it("strikes the wall a barrel is put through, not what is behind it", async () => {
    // The muzzle is 0.84 m before them, the wall 0.6 m.
    const s = await shooter({ wall: 0.6, thick: 0.01 });
    const behind = new THREE.Mesh(new THREE.BoxGeometry(9, 9, 0.1), new THREE.MeshStandardMaterial());
    behind.position.z = -4;
    s.scene.add(behind);
    behind.updateMatrixWorld(true);
    s.run(2);
    s.fire();
    s.run(0.1);
    expect(-s.landed[0]!.at[2]).toBeCloseTo(0.6, 2);
  });

  it("strikes a wall right before their eyes, which the whole thing is drawn behind", async () => {
    // At a desk it is held out low before them, its near end 0.36 m from the eye: with their face to a wall all of it is
    // past the wall, and a look from its near end to its muzzle meets nothing.
    for (const sighting of [true, false]) for (const crouched of [false, true]) {
      const behind = new THREE.Mesh(new THREE.BoxGeometry(9, 9, 0.1), new THREE.MeshStandardMaterial());
      behind.position.z = -4;
      const s = await shooter({ wall: 0.28, thick: 0.05, at: [0.2, -0.4, -0.8], sighting, also: [behind] });
      if (crouched) s.rig.position.y = -0.85;
      s.scene.updateMatrixWorld(true);
      s.run(2);
      s.fire();
      s.run(0.2);
      expect([s.landed.length, Math.round(-s.landed[0]!.at[2] * 100) / 100], `${sighting ? "aimed" : "by the ring"}, ${crouched ? "crouched" : "standing"}`).toEqual([1, 0.28]);
    }
  });

  it("strikes what comes and goes as soon as it is drawn, and not while it isn't", async () => {
    // As a world does that draws a wall close by with a mesh of its own (`nswpComesAndGoes`).
    for (const says of [true, false]) {
      const near = new THREE.InstancedMesh(new THREE.BoxGeometry(9, 9, 0.1), new THREE.MeshStandardMaterial(), 1);
      near.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -3));
      near.visible = false;
      if (says) near.userData.nswpComesAndGoes = true;
      const s = await shooter({ wall: 9, also: [near] });
      s.run(2);
      s.fire();
      s.run(0.1);
      near.visible = true;
      s.fire();
      s.run(0.1);
      expect(s.landed.map((l) => Math.round(-l.at[2] * 100) / 100)).toEqual([9, says ? 2.95 : 9]);
    }
  });

  it("reaches somebody nose to nose, whose shape the muzzle is past, and nobody through a wall between", async () => {
    for (const sighting of [true, false])
      for (const near of [0.3, 0.45, 0.6, 1.2]) for (const walled of [false, true]) {
        const them = { pubkey: H("7"), head: new THREE.Vector3(0, 1.6, -near), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: "", held: null };
        const s = await shooter({ wall: 9, sighting, extra: { people: () => [them] } });
        if (walled) {
          const between = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.002), new THREE.MeshStandardMaterial());
          // Between the shoulder, 4 cm behind their eyes, and the other's shape, which begins 28 cm before their middle.
          between.position.set(0, 1.5, 0.29 - near > 0 ? 0.035 : 0.3 - near);
          s.scene.add(between);
          between.updateMatrixWorld(true);
          s.run(2);
        }
        s.fire();
        s.run(0.05);
        const on = s.play.info().things[0]?.on ?? s.landed[0]?.on;
        expect(on, `${near} m, ${sighting ? "aimed" : "by the ring"}, ${walled ? "a wall between" : "nothing between"}`).toBe(walled ? "world" : H("7"));
      }
  });

  it("does so too out of the hand of a world's own body: this visitor or somebody else, and nobody through a wall its barrel stands in", async () => {
    for (const whom of ["me", "another"])
      for (const near of [0.3, 0.45, 0.6, 1.2, 4]) for (const walled of [false, true]) for (const beyond of [0, 8]) {
        const x = whom === "me" ? 0 : 6;
        const them = { pubkey: H("7"), head: new THREE.Vector3(6, 1.6, 0), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: "", held: null };
        const item = rifle();
        const s = await shooter({ item, extra: { people: () => [them] } });
        // It stands before them and looks at them, its thing held as a visitor's is.
        const guard = { id: "guard", head: new THREE.Object3D(), held: new THREE.Group() };
        guard.head.position.set(x, 1.6, -near);
        guard.held.position.set(x, 1.344, -near + 0.4);
        guard.held.rotation.y = Math.PI;
        s.scene.add(guard.head, guard.held);
        if (walled) {
          const between = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.002), new THREE.MeshStandardMaterial());
          // Between its shoulder, 4 cm behind its eyes, and their shape, which begins 28 cm before their middle.
          between.position.set(x, 1.5, near - 0.29 > 0 && near > 0.32 ? -0.3 : -near - 0.035);
          s.scene.add(between);
        }
        s.scene.updateMatrixWorld(true);
        s.play.bodyHolds(guard, item);
        s.run(2);
        expect(s.play.sendFor("guard", { at: new THREE.Vector3(x, 1.4, beyond) })).toBe(true);
        s.run(0.05);
        const on = s.landed[0]?.on ?? s.play.info().things[0]?.on;
        expect(on, `${whom}, ${near} m, aimed ${beyond} m past them, ${walled ? "a wall between" : "nothing between"}`).toBe(walled ? "world" : whom === "me" ? H("9") : H("7"));
      }
  });

  it("goes to where the ring is when it isn't aimed, from beside the barrel, near and far", async () => {
    for (const wall of [2, 9, 45]) {
      const s = await shooter({ wall, sighting: false, at: [0.2, -0.4, -0.5] });
      s.fire();
      s.run(0.2);
      const [x, y] = s.landed[0]!.at;
      expect(Math.hypot(x, y - 1.6), `${wall} m`).toBeLessThan(0.012);
    }
  });

  it("moves the view for a moment on a flat screen, and never in a headset", async () => {
    for (const headset of [false, true]) {
      const s = await shooter({ wall: 9, extra: { presenting: () => headset } });
      s.camera.rotation.x = 0.2;
      s.fire();
      let most = 0;
      for (let i = 0; i < 20; i++) {
        s.run(1 / 73);
        most = Math.max(most, s.camera.rotation.x - 0.2);
        // The picture is drawn; and then the view is as it was, whatever steers it.
        await Promise.resolve();
        expect(s.camera.rotation.x).toBe(0.2);
      }
      if (headset) expect(most).toBe(0);
      else expect(most).toBeGreaterThan(BULLET_KICK.climbs * 0.5);
      expect(most).toBeLessThanOrEqual(BULLET_KICK.climbs);
    }
  });
});

describe("what the room is told of it", () => {
  const said = { sounds: Object.fromEntries(["fire", "reload"].map((n, i) => [n, { url: `https://items.example/${H(String(i + 1))}.ogg`, sha256: H(String(i + 1)) }])), plays: { use: "fire", reload: "reload" }, clips: { use: "fire", reload: "reload", rounds: "pose#" } };
  const talking = (): Item => ({ ...rifle(), ...said }) as Item;

  it("leaves room for a reload and a hit after thirty shots as fast as anyone may send them", async () => {
    const words: { at: number; said: string }[] = [];
    const s = await shooter({ item: talking(), wall: 9, extra: { tell: (w: string) => void words.push({ at: now, said: w }) } });
    // Eight at once and six a second after that: the most that is taken of anyone.
    for (let i = 0; i < 30; i++) {
      s.fire();
      if (i >= 7 && i < 29) s.run(1 / 6 - 1e-6, 60);
    }
    const shots = new Set(words.filter((w) => w.said.startsWith("shot:")).map((w) => w.said));
    expect(shots.size).toBe(30);
    // The thirtieth begins its reload by itself; then something reaches them, and they say so.
    words.push({ at: now, said: buildHit({ by: H("7"), id: 3, at: [0, 1, 0] })! }, { at: now, said: "st:health,4,5" });
    // As a member of the room hears it: everything but a sound or a movement comes twice (`tellPlay`).
    const gate = createRate(PLAY_SAID.burst, PLAY_SAID.perSecond);
    const heard = words.flatMap((w) => (w.said.startsWith("did:") ? [w] : [w, { ...w, at: w.at + 90 }])).sort((a, b) => a.at - b.at).filter((w) => gate.take(w.at)).map((w) => w.said);
    expect(new Set(heard.filter((w) => w.startsWith("shot:"))).size).toBe(30);
    for (const w of ["did:sound,reload", "did:clip,reload", "did:clip,pose30", "st:health,4,5"]) expect(heard, w).toContain(w);
    expect(heard.some((w) => w.startsWith("hit:"))).toBe(true);
  });

  it("is enough to count along: what somebody else has left is drawn by their shots, and put right by what they say", async () => {
    const item = talking();
    const names = ["fire", "reload", ...Array.from({ length: 31 }, (_, i) => `pose${i}`)];
    const clips = names.map((name) => new THREE.AnimationClip(name, 0.1, []));
    const them = { pubkey: H("7"), head: new THREE.Vector3(5, 1.6, 0), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: item.id, held: new THREE.Group() };
    const items = { known: () => item, sent: async () => new THREE.Group(), clips: () => clips, sound: async () => null, script: async () => "", describe: async () => item };
    const s = await shooter({ item, extra: { people: () => [them], items } });
    const drawn: string[] = [];
    const clipAction = THREE.AnimationMixer.prototype.clipAction;
    const spy = vi.spyOn(THREE.AnimationMixer.prototype, "clipAction").mockImplementation(function (this: THREE.AnimationMixer, clip, ...more) {
      if (this.getRoot() === them.held) drawn.push((clip as THREE.AnimationClip).name);
      return clipAction.call(this, clip, ...more);
    });
    let id = 0;
    const shot = (n = ++id) => (s.play.heard(H("7"), `shot:${n},tracer,5,1.5,0,0,0,-900,0.05`), s.run(0.2));
    shot();
    shot();
    s.play.heard(H("7"), `shot:${id},tracer,5,1.5,0,0,0,-900,0.05`); // said a second time
    expect(drawn).toEqual(["pose29", "pose28"]);
    // One wasn't heard, or this visitor came in late: the next word of it puts that right.
    s.play.heard(H("7"), "did:clip,pose11");
    shot();
    s.play.heard(H("7"), "did:clip,pose30");
    shot();
    expect(drawn).toEqual(["pose29", "pose28", "pose11", "pose10", "pose30", "pose29"]);
    spy.mockRestore();
  });
});

describe("what is heard of it", () => {
  const sounds = () => ({ context: { sampleRate: 8000, createBuffer: () => ({ copyToChannel: () => {} }) }, playForeign: () => {}, decode: async () => null, room: { reverb: null } });

  // The clock stands still here, so all of them are made in one turn.
  const made = () => new Promise((done) => setTimeout(done, 60));

  it("is what it struck, by what that is; and someone else's as it goes past, but not one that goes by far off", async () => {
    const steel = new THREE.MeshStandardMaterial({ metalness: 1 });
    const s = await shooter({ wall: 9, extra: { sounds: sounds() } });
    s.wall.material = steel;
    // The kit's own sounds are made after it is taken up, not when they are wanted.
    await made();
    s.fire();
    s.run(0.1);
    expect(s.play.info().heard).toEqual(["metal"]);
    for (const [x, heard] of [[1.5, ["past"]], [9, []]] as const) {
      const item = rifle();
      const head = new THREE.Vector3(x, 1.6, -60);
      const near = await shooter({ item, extra: { sounds: sounds(), people: () => [{ pubkey: H("7"), head, body: new THREE.Object3D(), over: new THREE.Object3D(), holding: item.id, held: null }] } });
      // Somebody else's is drawn here: what it needs is made then.
      near.play.seen(item);
      await made();
      near.play.heard(H("7"), `shot:5,tracer,${x},1.5,-60,0,0,920,0.05`);
      await Promise.resolve();
      near.run(0.2, 30);
      expect(near.play.info().heard.filter((h) => h === "past"), `${x} m`).toEqual(heard);
    }
  });
});

it("the sound of a shot said thirty times a second is heard each time, and looked up and down for as often as they may shoot", async () => {
  const item = { ...rifle(), sounds: { fire: { url: `https://items.example/${H("1")}.ogg`, sha256: H("1") } }, plays: { use: "fire" } } as unknown as Item;
  const played: unknown[] = [];
  const buffer = { sampleRate: 8000, createBuffer: () => ({ copyToChannel: () => {} }) };
  const items = { known: () => item, sent: async () => new THREE.Group(), clips: () => [], sound: async () => new Uint8Array(1), script: async () => "", describe: async () => item };
  const them = { pubkey: H("7"), head: new THREE.Vector3(3, 1.6, 0), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: item.id, held: null };
  const shot = { buffer: "the item's own" };
  const s = await shooter({ item, wall: 9, extra: { items, people: () => [them], sounds: { context: buffer, playForeign: (x: unknown) => void (x === shot && played.push(x)), decode: async () => shot, room: { reverb: null } } } });
  let looks = 0;
  s.wall.raycast = () => void looks++;
  s.run(2);
  looks = 0;
  for (let i = 0; i < 90; i++) {
    s.play.heard(H("7"), "did:sound,fire");
    s.run(1 / 30, 30);
  }
  await new Promise((done) => setTimeout(done));
  expect(played).toHaveLength(90);
  // Three seconds of it, two looks for each: the first second's at once, and then as they come.
  expect(looks).toBeGreaterThan(20);
  expect(looks).toBeLessThanOrEqual(2 * PLAY_LIMITS.perSecond * 4);
});

describe("what one sends, as it is seen", () => {
  const picture = (s: Awaited<ReturnType<typeof shooter>>) => {
    s.scene.updateMatrixWorld(true);
    (s.scene.onBeforeRender as (...a: unknown[]) => void)({ xr: { isPresenting: false }, getRenderTarget: () => null }, s.scene, s.camera, null);
  };
  /** The tail and the head of the streak, along its middle. */
  const streakOf = (s: Awaited<ReturnType<typeof shooter>>) => {
    const points = s.play.snapshot().trails[0]!.points;
    return { tail: new THREE.Vector3(...points.at(-1)!.slice(0, 3)), head: new THREE.Vector3(...points[0]!.slice(0, 3)) };
  };
  const muzzleOf = (s: Awaited<ReturnType<typeof shooter>>) => s.model.localToWorld(new THREE.Vector3(0, 0.191, -0.44));

  it("a tracer leaves the muzzle where that is in the very picture, at a sprint, and strikes where it would have", async () => {
    const strikes: [number, number, number][] = [];
    const heads: THREE.Vector3[] = [];
    for (const moves of [0, 0.11]) {
      const s = await shooter({ wall: 6, extra: { tracers: "every" } });
      s.fire();
      s.run(1 / 61, 60);
      // On in the same picture, after `update`: 6.6 m/s at 60 pictures a second.
      s.rig.position.x += moves;
      picture(s);
      const { tail, head } = streakOf(s);
      expect(tail.distanceTo(muzzleOf(s)), `moved ${moves}`).toBeLessThan(1e-3);
      expect(head.distanceTo(new THREE.Vector3(...s.landed[0]!.at)), "its head is where it struck").toBeLessThan(0.05);
      heads.push(head);
      strikes.push(s.landed[0]!.at);
    }
    expect(strikes[1]).toEqual(strikes[0]);
    expect(heads[1]!.distanceTo(heads[0]!)).toBeLessThan(1e-3);
  });

  it("carried off in one step just then, it is seen where it was sent from", async () => {
    const s = await shooter({ wall: 6, extra: { tracers: "every" } });
    const from = muzzleOf(s);
    s.fire();
    s.run(1 / 61, 60);
    s.rig.position.x += 5;
    picture(s);
    expect(streakOf(s).tail.distanceTo(from)).toBeLessThan(1e-3);
  });
});

describe("the laser", () => {
  /** What it is clamped to: a lens lies on something that is drawn. */
  const clamp = () => new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.04).translate(0.034, 0.196, -0.22));
  const withLaser = () => {
    const lamps = createHeldLamps();
    const thing = (model: THREE.Object3D, who = "") => {
      const [part, glow] = ["laser", "laser-lit"].map((name) => Object.assign(new THREE.Object3D(), { name }));
      part!.position.set(0.034, 0.196, -0.25);
      glow!.position.copy(part!.position);
      model.add(clamp(), part!, glow!);
      lamps.hold(who, model);
    };
    return { lamps, thing };
  };

  it("has its dot where the bullet goes, at every distance, aimed by the sight or by the ring; never thinner than 1.5 dots", async () => {
    for (const sighting of [true, false])
      for (const wall of [3, 12, 50, 100, 200]) {
        const { lamps, thing } = withLaser();
        const s = await shooter({ wall, sighting, extra: { lamps } });
        thing(s.model);
        s.run(0.05);
        expect(s.play.info().lasers).toEqual([]);
        lamps.set("", { laser: true });
        s.run(0.2);
        const [seen] = s.play.info().lasers;
        s.fire();
        s.run(0.5);
        const struck = s.landed[0]!.at;
        // The dot lies a little toward the eye from it.
        for (const i of [0, 1]) expect(Math.abs(seen!.at[i]! - struck[i]!), `${wall} m`).toBeLessThan(0.02 + wall * 1e-4);
        expect(seen!.lands).toBe(true);
        expect(seen!.wide).toBeGreaterThanOrEqual(0.003 - 1e-9);
        expect(seen!.wide).toBeCloseTo(Math.max(0.003, wall * dotAt(s.camera, false) * 1.5), 2);
        lamps.set("", { laser: false });
        s.run(0.05);
        expect(s.play.info().lasers).toEqual([]);
      }
  });

  /** The first point of its beam's middle line, and the way the beam goes, as drawn. */
  const beamOf = (scene: THREE.Scene) => {
    const beam = scene.children.find((c) => (c as THREE.Mesh).isMesh && c.visible && (c as THREE.Mesh).geometry.getAttribute("position").count === 18) as THREE.Mesh;
    const at = beam.geometry.getAttribute("position") as THREE.BufferAttribute;
    const from = new THREE.Vector3().fromBufferAttribute(at, 1);
    return { from, way: new THREE.Vector3().fromBufferAttribute(at, 16).sub(from).normalize() };
  };
  /** Its part "gun" with the lens on it, as the rifle's model has them. */
  const withGun = (lamps: ReturnType<typeof createHeldLamps>, model: THREE.Object3D, who = "") => {
    const gun = Object.assign(new THREE.Object3D(), { name: "gun" });
    const [part, glow] = ["laser", "laser-lit"].map((name) => Object.assign(new THREE.Object3D(), { name }));
    part!.position.set(0.034, 0.196, -0.25);
    glow!.position.copy(part!.position);
    gun.add(clamp(), part!, glow!);
    model.add(gun);
    lamps.hold(who, model);
    return { gun, part: part! };
  };
  /** The scene as it is drawn: every place worked out, then what runs just before the picture. */
  const picture = (s: Awaited<ReturnType<typeof shooter>>) => {
    s.scene.updateMatrixWorld(true);
    (s.scene.onBeforeRender as (...a: unknown[]) => void)({ xr: { isPresenting: false }, getRenderTarget: () => null }, s.scene, s.camera, null);
  };

  it("begins at its lens and its dot is under the ring in every picture, however the visitor moved since the play was gone on with", async () => {
    for (const sighting of [true, false]) {
      const { lamps } = withLaser();
      const s = await shooter({ wall: 12, sighting, extra: { lamps } });
      const { part } = withGun(lamps, s.model);
      lamps.set("", { laser: true });
      s.run(0.3);
      // A picture's walk at a run, and a turn, after `update` and before the picture is drawn.
      s.rig.position.x += 0.11;
      s.rig.rotation.y += 0.05;
      picture(s);
      const lens = part.getWorldPosition(new THREE.Vector3());
      expect(beamOf(s.scene).from.distanceTo(lens)).toBeLessThan(1e-4);
      const [seen] = s.play.info().lasers;
      const across = new THREE.Vector3(...seen!.at).project(s.camera).x;
      expect(Math.abs(across), `sighting ${sighting}`).toBeLessThan(0.005);
      const dot = s.scene.children.find((c) => (c as THREE.Mesh).isMesh && c.visible && c.position.distanceTo(new THREE.Vector3(...seen!.at)) < 0.01)!;
      expect(new THREE.Vector3().setFromMatrixPosition(dot.matrixWorld).distanceTo(dot.position)).toBeLessThan(1e-6);
    }
  });

  it("run up to a wall till that is nearer than the gun is long, no beam goes back to its dot", async () => {
    const { lamps } = withLaser();
    const s = await shooter({ wall: 1.4, sighting: false, extra: { lamps } });
    withGun(lamps, s.model);
    lamps.set("", { laser: true });
    s.run(0.3);
    const beams = () => s.scene.children.filter((c) => (c as THREE.Mesh).isMesh && c.visible && (c as THREE.Mesh).geometry.getAttribute("position").count === 18).length;
    picture(s);
    expect([s.play.info().lasers[0]!.lands, beams()]).toEqual([true, 1]);
    s.rig.position.z -= 0.7;
    picture(s);
    expect([s.play.info().lasers[0]!.lands, beams()]).toEqual([true, 0]);
  });

  it("goes the way the gun points while a reload turns it in the hand, comes back with it, and has no jump on the way", async () => {
    for (const sighting of [true, false]) {
      const { lamps } = withLaser();
      const s = await shooter({ wall: 6, sighting, extra: { lamps } });
      const { gun, part } = withGun(lamps, s.model);
      lamps.set("", { laser: true });
      s.run(0.3);
      const rest = beamOf(s.scene).way;
      const before = s.play.info().lasers[0]!.at;
      let last = rest.clone();
      const turnTo = (up: number, roll: number) => {
        gun.rotation.set(THREE.MathUtils.degToRad(up), 0, THREE.MathUtils.degToRad(roll));
        s.run(1e-3);
        picture(s);
        const now = beamOf(s.scene);
        expect(now.from.distanceTo(part.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-4);
        const step = THREE.MathUtils.radToDeg(now.way.angleTo(last));
        last = now.way;
        return step;
      };
      const STEPS = 30;
      let most = 0;
      for (let i = 1; i <= STEPS; i++) most = Math.max(most, turnTo((15 * i) / STEPS, (24 * i) / STEPS));
      expect(most, "degrees in one picture").toBeLessThan(2.5);
      s.run(0.2);
      picture(s);
      // The beam lies along the gun, as its lens points; and its dot is where that meets the wall.
      const turned = new THREE.Vector3(0, 0, -1).applyQuaternion(part.getWorldQuaternion(new THREE.Quaternion()));
      const tilted = beamOf(s.scene);
      expect(THREE.MathUtils.radToDeg(tilted.way.angleTo(turned)), `sighting ${sighting}`).toBeLessThan(0.1);
      const seen = s.play.info().lasers[0]!;
      expect(seen.lands).toBe(true);
      expect(seen.at[2]).toBeCloseTo(-6, 1);
      expect(seen.at[1] - before[1]!).toBeGreaterThan(1);
      for (let i = STEPS - 1; i >= 0; i--) most = Math.max(most, turnTo((15 * i) / STEPS, (24 * i) / STEPS));
      expect(most, "degrees in one picture, coming back").toBeLessThan(2.5);
      s.run(0.2);
      const after = s.play.info().lasers[0]!.at;
      expect(Math.hypot(...after.map((x, i) => x - before[i]!))).toBeLessThan(0.02);
    }
  });

  it("stays where the bullet goes through a shot's own small kick", async () => {
    const { lamps } = withLaser();
    const s = await shooter({ wall: 20, sighting: false, extra: { lamps } });
    const { gun } = withGun(lamps, s.model);
    lamps.set("", { laser: true });
    s.run(0.3);
    const before = s.play.info().lasers[0]!.at;
    gun.rotation.x = THREE.MathUtils.degToRad(1.5);
    s.run(0.1);
    const after = s.play.info().lasers[0]!.at;
    expect(Math.hypot(...after.map((x, i) => x - before[i]!))).toBeLessThan(0.01);
  });

  it("freezes no page: of a bullet the air stops short, with somebody under where it falls, it is looked for no further than that goes", async () => {
    for (const own of [true, false]) {
      const { lamps, thing } = withLaser();
      const item = rifle({ bullet: { speed: 300, slows: 0.7, lift: 0, spread: 0 } });
      const held = new THREE.Group();
      const someone = { pubkey: H("7"), head: new THREE.Vector3(0, 1.6, -1), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: item.id, held };
      // Where the air stops it, 49.5 m off.
      const under = { pubkey: H("8"), head: new THREE.Vector3(0, 1.6, -50), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: "", held: null };
      const s = await shooter({ item, extra: { lamps, people: () => [someone, under] } });
      s.scene.add(held);
      held.position.set(0, 1.2, -1.4);
      thing(own ? s.model : held, own ? "" : H("7"));
      lamps.set(own ? "" : H("7"), { laser: true });
      const real = Math.max;
      let counted = 0;
      const max = vi.spyOn(Math, "max").mockImplementation((...a) => (++counted > 3e6 ? expect.fail("counted for ever") : real(...a)));
      try {
        s.run(1);
      } finally {
        max.mockRestore();
      }
      expect(s.play.info().lasers).toHaveLength(1);
    }
  });

  it("costs no more turned on and off all the time, nor while the nearest of many change, than left on; and is drawn again once it is found", async () => {
    // How often anything is asked of the wall in two seconds.
    const looks = async (each: (i: number, s: Awaited<ReturnType<typeof shooter>>, lamps: ReturnType<typeof createHeldLamps>, people: { head: THREE.Vector3 }[]) => void, n = 1) => {
      const { lamps, thing } = withLaser();
      const item = rifle();
      const people = Array.from({ length: n }, (_, i) => ({ pubkey: H(String(i + 1)), head: new THREE.Vector3(i * 2, 1.6, -1), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: item.id, held: new THREE.Group() }));
      const s = await shooter({ item, wall: 20, extra: { lamps, people: () => people } });
      for (const p of people) {
        p.held.position.set(p.head.x, 1.2, -1.6);
        s.scene.add(p.held);
        thing(p.held, p.pubkey);
        lamps.set(p.pubkey, { laser: true });
      }
      s.run(0.5);
      const asked = vi.spyOn(s.wall, "raycast");
      for (let i = 0; i < 120; i++) each(i, s, lamps, people), s.run(1e-3, 60);
      return { asked: asked.mock.calls.length, s, lamps };
    };
    const steady = await looks(() => {});
    expect(steady.asked).toBeGreaterThan(20);
    for (const every of [1, 2, 3, 5]) {
      const flapping = await looks((i, _, lamps) => void lamps.set(H("1"), { laser: Math.floor(i / every) % 2 > 0 }));
      expect(flapping.asked, `on and off every ${every}`).toBeLessThanOrEqual(steady.asked);
      flapping.lamps.set(H("1"), { laser: true });
      flapping.s.run(0.2);
      expect(flapping.s.play.info().lasers).toMatchObject([{ who: H("1"), lands: true }]);
      flapping.lamps.set(H("1"), { laser: false });
      flapping.s.run(1e-3);
      expect(flapping.s.play.info().lasers).toEqual([]);
    }
    const many = await looks(() => {}, 5);
    // Each picture another of the five is the farthest.
    const changing = await looks((i, _s, _l, people) => people.forEach((p, k) => p.head.setX(k === i % 5 ? 50 : k)), 5);
    expect(changing.asked).toBeLessThanOrEqual(many.asked);
    expect(changing.s.play.info().lasers.length).toBeLessThanOrEqual(LASER.most);
  });

  it("is looked for one piece of its way a picture, of all of them together, somebody else's to 60 m only; its last dot stays meanwhile", async () => {
    const { lamps, thing } = withLaser();
    const item = rifle();
    const people = [0, 1, 2].map((i) => ({ pubkey: H(String(i + 1)), head: new THREE.Vector3(3 + i * 2, 1.6, -1), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: item.id, held: new THREE.Group() }));
    const s = await shooter({ item, wall: 200, sighting: false, extra: { lamps, people: () => people } });
    for (const p of people) {
      p.held.position.set(p.head.x, 1.2, -1.6);
      s.scene.add(p.held);
      thing(p.held, p.pubkey);
      lamps.set(p.pubkey, { laser: true });
    }
    thing(s.model);
    lamps.set("", { laser: true });
    s.scene.updateMatrixWorld(true);
    let [asked, farthest] = [0, 0];
    const real = THREE.Mesh.prototype.raycast;
    s.wall.raycast = function (ray, met) {
      asked++;
      farthest = Math.max(farthest, ray.far);
      real.call(this, ray, met);
    };
    let [found, lost, most] = [false, 0, 0];
    for (let i = 0; i < 240; i++) {
      asked = 0;
      s.run(1e-3, 60);
      most = Math.max(most, asked);
      const own = s.play.info().lasers.find((l) => l.who === "");
      if (own?.lands && Math.round(own.at[2]) === -200) found = true;
      else if (found) lost++;
    }
    expect([found, lost, most]).toEqual([true, 0, 1]);
    expect(farthest).toBeLessThanOrEqual(LASER.far - 210 + 1);
    // Theirs, held a little before them, ends short of the wall: a beam and no dot.
    expect(s.play.info().lasers.filter((l) => l.who).map((l) => l.lands)).toEqual([false, false, false]);
    s.wall.position.z = -59;
    s.scene.updateMatrixWorld(true);
    s.run(0.6);
    expect(s.play.info().lasers.map((l) => [l.lands, Math.round(l.at[2])])).toEqual([[true, -59], [true, -59], [true, -59], [true, -59]]);
  });

  it("is found also where making the world's shapes ready takes a slow page longer than its list of them holds", async () => {
    const { lamps, thing } = withLaser();
    const also = Array.from({ length: 150 }, (_, i) => new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12).translate(0, 500 + i, 0), new THREE.MeshStandardMaterial()));
    const clock = vi.mocked(performance.now);
    let looked = 0;
    // Each look at the clock is 0.4 ms later: two or three of them a picture, at twenty pictures a second.
    clock.mockImplementation(() => now + 0.4 * looked++);
    const s = await shooter({ item: rifle(), wall: 20, also, extra: { lamps } });
    thing(s.model);
    lamps.set("", { laser: true });
    s.run(9, 20);
    clock.mockImplementation(() => now);
    expect(s.play.info().lasers).toMatchObject([{ who: "", lands: true }]);
  });

  it("leaves the air soon when they look up at the sky: as soon as their eyes meet nothing", async () => {
    const { lamps, thing } = withLaser();
    const s = await shooter({ wall: 20, sighting: false, extra: { lamps } });
    thing(s.model);
    lamps.set("", { laser: true });
    s.run(0.5);
    let most = 0;
    for (let k = 0; k < 12; k++) {
      s.camera.rotation.x = 0;
      s.scene.updateMatrixWorld(true);
      s.run(0.4 + k / 72);
      expect(s.play.info().lasers).toMatchObject([{ lands: true }]);
      s.camera.rotation.x = 1.2;
      s.scene.updateMatrixWorld(true);
      let n = 0;
      while (s.play.info().lasers[0]!.lands && n < 40) s.run(1e-3), n++;
      most = Math.max(most, n);
    }
    // The four pieces of their eyes' way, and what was left of the search before it and its rest.
    expect(most).toBeLessThanOrEqual(LASER.pieces.length + 1 + LASER.looks);
  });

  it("is as thin where it passes close by as anywhere: one dot of the screen, not a band", async () => {
    const seen = createLaserSeen(new THREE.Scene());
    const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 3000);
    camera.position.set(0, 1.6, 0);
    camera.updateMatrixWorld();
    // From somebody 6 m off, past the eye at a metre, and on for 300 m.
    seen.draw(new THREE.Vector3(1, 1.4, -6), new THREE.Vector3(1, 1.4, 294), false, camera, false, new THREE.Scene());
    const at = seen.beam.geometry.attributes.position as THREE.BufferAttribute;
    const point = (i: number) => new THREE.Vector3().fromBufferAttribute(at, i);
    // How wide it is drawn where it passes: between the two sections on either side of there.
    const wide = (z: number) => {
      for (let i = 0; i + 5 < at.count; i += 3) {
        const [a, b] = [point(i + 1).z, point(i + 4).z];
        if (z >= a && z <= b && b > a) return THREE.MathUtils.lerp(point(i).distanceTo(point(i + 2)), point(i + 3).distanceTo(point(i + 5)), (z - a) / (b - a));
      }
      return NaN;
    };
    for (const z of [-5, -2, 0, 1, 3, 20]) expect(wide(z), `${z}`).toBeLessThan(2 * Math.max(LASER.beam, Math.hypot(1.02, z) * dotAt(camera, false) * 1.2) * 1.5);
  });

  it("points nowhere at the open sky: a beam and no dot; and it isn't a thing a bullet meets", async () => {
    const { lamps, thing } = withLaser();
    const s = await shooter({ extra: { lamps } });
    thing(s.model);
    lamps.set("", { laser: true });
    s.run(2);
    expect(s.play.info().lasers).toMatchObject([{ who: "", lands: false }]);
    s.fire();
    s.run(0.5);
    expect(s.landed).toEqual([]);
  });

  it("says its dot can be seen only where it can: not at the sky, nor behind an edge, nor out of the view, nor once put away", async () => {
    const { lamps, thing } = withLaser();
    const s = await shooter({ wall: 20, extra: { lamps } });
    thing(s.model);
    s.run(0.2);
    expect(s.play.laserDotSeen).toBe(false);
    lamps.set("", { laser: true });
    s.run(0.2);
    expect(s.play.laserDotSeen).toBe(true);
    // A board before their eyes that the laser, lower down, passes under.
    const edge = new THREE.Mesh(new THREE.BoxGeometry(2, 0.05, 0.02), new THREE.MeshStandardMaterial());
    edge.position.set(0, 1.605, -0.9);
    s.scene.add(edge);
    s.scene.updateMatrixWorld(true);
    s.run(1.8);
    expect(s.play.info().lasers[0]!.at[2]).toBeCloseTo(-20, 0);
    expect(s.play.laserDotSeen).toBe(false);
    edge.position.x = 9;
    s.scene.updateMatrixWorld(true);
    s.run(0.2);
    expect(s.play.laserDotSeen).toBe(true);
    // They look up, before the next look for it.
    s.camera.rotation.x = 1.2;
    s.camera.updateMatrixWorld(true);
    expect(s.play.laserDotSeen).toBe(false);
    s.camera.rotation.x = 0;
    s.scene.updateMatrixWorld(true);
    s.run(0.2);
    expect(s.play.laserDotSeen).toBe(true);
    void s.play.held(null, null);
    expect(s.play.laserDotSeen).toBe(false);
    // By the ring: there while the laser's dot isn't, and gone from round it.
    const hip = withLaser();
    const r = await shooter({ wall: 20, sighting: false, extra: { lamps: hip.lamps } });
    hip.thing(r.model);
    const ring = () => (r.run(0.2), r.play.snapshot().own.cross);
    expect(ring()).toBe(true);
    hip.lamps.set("", { laser: true });
    expect(ring()).toBe(false);
    r.camera.rotation.x = 1.2;
    r.scene.updateMatrixWorld(true);
    expect(ring()).toBe(true);
    const up = withLaser();
    const sky = await shooter({ extra: { lamps: up.lamps } });
    up.thing(sky.model);
    up.lamps.set("", { laser: true });
    sky.run(0.2);
    expect(sky.play.info().lasers).toMatchObject([{ lands: false }]);
    expect(sky.play.laserDotSeen).toBe(false);
  });

  it("never lands on the one who holds it, somebody else or a body of the world's, but on what is behind them", async () => {
    const { lamps, thing } = withLaser();
    const item = rifle();
    // Held close to the chest, its lens within the width of the one who holds it.
    const p = { pubkey: H("7"), head: new THREE.Vector3(2, 1.6, -1), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: item.id, held: new THREE.Group() };
    p.held.position.set(2, 1.1, -0.7);
    const guard = { id: "guard", head: new THREE.Object3D(), held: new THREE.Group() };
    guard.head.position.set(-2, 1.6, -1);
    guard.held.position.set(-2, 1.1, -0.7);
    const s = await shooter({ item, wall: 9, extra: { lamps, people: () => [p] } });
    s.scene.add(p.held, guard.head, guard.held);
    s.scene.updateMatrixWorld(true);
    s.play.bodyHolds(guard, item);
    for (const [held, who] of [[p.held, p.pubkey], [guard.held, "guard"]] as const) thing(held, who), lamps.set(who, { laser: true });
    s.run(0.3);
    expect(s.play.info().lasers.map((l) => [l.who, l.lands, Math.round(l.at[2])])).toEqual([[H("7"), true, -9], ["guard", true, -9]]);
  });

  it("is seen on what someone else holds, along what is drawn of it, and not once they are muted; four of them at most", async () => {
    const { lamps, thing } = withLaser();
    const item = rifle();
    let muted = false;
    const people = Array.from({ length: 6 }, (_, i) => ({ pubkey: H(String(i + 1)), head: new THREE.Vector3(i * 2, 1.6, -1), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: item.id, held: new THREE.Group() }));
    const s = await shooter({ item, wall: 9, extra: { lamps, people: () => people, itemsMuted: () => muted } });
    for (const p of people) {
      p.held.position.set(p.head.x, 1.2, -1.6);
      s.scene.add(p.held);
      thing(p.held, p.pubkey);
      lamps.set(p.pubkey, { laser: true });
    }
    s.run(0.2);
    const seen = s.play.info().lasers;
    expect(seen.map((x) => x.who)).toEqual(people.slice(0, 4).map((p) => p.pubkey));
    seen.forEach((x, i) => expect([Math.round(x.at[0] * 10) / 10, Math.round(x.at[2])]).toEqual([i * 2, -9]));
    muted = true;
    s.run(0.05);
    expect(s.play.info().lasers).toEqual([]);
  });
});

describe("where it strikes", () => {
  const hitOn = (mesh: THREE.Mesh) => {
    mesh.updateMatrixWorld(true);
    return new THREE.Raycaster(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1)).intersectObject(mesh)[0]!;
  };
  const box = (material: THREE.Material, name = "") => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), material), { name });

  it("knows what it struck: as the thing says, else by its look and its name, else concrete", () => {
    const plain = () => new THREE.MeshStandardMaterial();
    expect(madeOf(hitOn(box(plain())))).toBe("concrete");
    expect(madeOf(hitOn(box(new THREE.MeshStandardMaterial({ metalness: 0.9 }))))).toBe("metal");
    expect(madeOf(hitOn(box(plain(), "Wooden crate")))).toBe("wood");
    // A picture of how metal it is leaves its number at 1: what it is called says more.
    const pictured = (name: string) => new THREE.MeshStandardMaterial({ name, metalness: 1, metalnessMap: new THREE.Texture() });
    expect(["Plaster", "Oak", "Painted steel", "Cloth", ""].map((name) => madeOf(hitOn(box(pictured(name)))))).toEqual(["concrete", "wood", "metal", "ground", "concrete"]);
    expect(madeOf(hitOn(box(new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5 }))))).toBe("glass");
    const said = box(plain(), "steel door");
    said.userData.nswpMadeOf = "ground";
    expect(madeOf(hitOn(said))).toBe("ground");
    said.userData.nswpMadeOf = (hit: THREE.Intersection) => (hit.point.z > 0 ? "water" : "wood");
    expect(madeOf(hitOn(said))).toBe("water");
  });

  it("keeps 32 flat marks on what has no holes of its own yet, moves them with it, and takes them away with it", () => {
    const scene = new THREE.Scene();
    const strikes = createStrikes(scene);
    const door = box(new THREE.MeshStandardMaterial({ name: "soil" }));
    scene.add(door);
    for (let i = 0; i < 40; i++) strikes.hit(hitOn(door), new THREE.Vector3(0, 0, -1));
    expect(strikes.info.marks).toBe(STRIKES.marks);
    const marks = scene.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
    const at = new THREE.Matrix4();
    marks.getMatrixAt(0, at);
    expect(new THREE.Vector3().setFromMatrixPosition(at).z).toBeCloseTo(0.502, 5);
    door.position.x = 3;
    scene.updateMatrixWorld(true);
    strikes.update(0.01);
    marks.getMatrixAt(0, at);
    expect(new THREE.Vector3().setFromMatrixPosition(at).x).toBeCloseTo(3, 5);
    door.removeFromParent();
    strikes.update(0.01);
    marks.getMatrixAt(0, at);
    expect(at.elements[0]).toBe(0);
    strikes.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it("looks for a laser's dot less often in a world that is slow to search, and never more than a sixth of a second apart", () => {
    // Quick to search: every third picture. Slow, at sixty and at ninety pictures a second: up to the limit.
    expect([laserWait(0.2, 16.7), laserWait(0.75, 16.7)]).toEqual([3, 3]);
    expect(laserWait(1.2, 16.7)).toBe(5);
    expect([laserWait(30, 16.7), laserWait(30, 11.1)]).toEqual([10, 15]);
    // Few pictures a second: the dot stays as true as it was.
    expect(laserWait(30, 60)).toBe(3);
    for (const every of [8, 11, 14, 17]) expect(laserWait(100, every) * every).toBeLessThanOrEqual(LASER.apart);
  });
});
