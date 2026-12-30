import { it, expect, vi } from "vitest";
import * as T from "three";
import { deep, tall, wide } from "../src/air-volume.js";
import { ready, Dynamics } from "../src/dynamics.js";
import { Circuits } from "../src/circuits.js";
import { PhysicsRoom, validPacket } from "../src/mechanics.js";
import { defaults, signs } from "../src/signs.js";
import { site, sites, readEffects } from "../src/fx-data.js";
import { LineRig } from "../src/rigging.js";
import { waveform } from "../src/machine-sound.js";
import { Shade } from "../src/shade.js";
import type { Blockout } from "../src/blockout.js";
import type { Workshop } from "../src/fx.js";
import type { WorldKit } from "../../shared/world.js";

it("validates button position and keeps existing panel data unchanged", () => {
  const base = { ...defaults, id: "aaaabbbbcccc", action: "toggle" as const };
  expect(signs([base])).toEqual([base]);
  for (const side of ["Left", "Right", "Panel"] as const) {
    const p = { ...base, switch: side };
    expect(signs([p])).toEqual([p]);
  }
  expect(() => signs([{ ...base, switch: "HTML" as never }])).toThrow();
});
it("shares authored hit strength and receiver channels without changing old crates", () => {
  const sample = { ...site("Crate"), shot: 0, onHit: 16 };
  expect(readEffects({ stamp: sample }).stamp).toMatchObject(sample);
  expect(sites([site("Crate")])![0]).not.toHaveProperty("shot");
  expect(() => sites([{ ...sample, shot: 9 }])).toThrow();
  expect(() => sites([{ ...sample, onHit: 17 }])).toThrow();
  expect(() => sites([{ ...sample, onHit: 1.5 }])).toThrow();
});

it("keeps a cable attached, shares its appearance and drops scene-specific pins", () => {
  const s = sites([
    { ...site("Cable"), pinB: 2, slack: 20, gauge: 35, pulley: 1200, braid: "Steel", color: 0x22444a },
  ])![0];
  expect(readEffects({ stamp: s }).stamp).toEqual({ ...s, pinB: 0 });
  const line = new LineRig(s, new T.Group());
  const end = new T.Object3D(),
    m = new T.Matrix4();
  end.position.set(3, 2, 1);
  const pins = new Map([[1, end]]);
  const endY = () => {
    line.update(pins);
    line.line.getMatrixAt(17, m);
    return m.elements[13];
  };
  const y = endY();
  end.position.y += 2;
  expect(endY()).toBeGreaterThan(y + 1);
  expect(() => sites([{ ...s, end: [123] }])).toThrow();
  expect(() => sites(Array(13).fill(site("Crate")))).toThrow();
});
it("synthesizes repeatable, different sound buffers and validates light levels", () => {
  const a = waveform("Fire", 8000);
  expect(a).toEqual(waveform("Fire", 8000));
  expect(a[800]).not.toBe(waveform("Flow", 8000)[800]);
  expect(() => readEffects({ shade: { indoor: 101, trees: 5 } })).toThrow();
});
it("bakes the planted patch and room with a brighter open yard", () => {
  const field = new Shade(),
    shader = { uniforms: {}, vertexShader: "", fragmentShader: "" } as T.WebGLProgramParametersWithUniforms;
  field.clear();
  field.canopy(-4, 0, 2);
  field.cover(new T.Box3(new T.Vector3(), new T.Vector3(3, 3, 3)), new T.Matrix4(), {
    x: 0,
    z: 0,
    w: 3000,
    d: 3000,
    y: 0,
    h: 3000,
  });
  field.finish();
  field.bind(shader);
  const px = (x: number, z: number, c: number) =>
    shader.uniforms.roomField.value.image.data[((128 + z * 4) * 256 + 128 + x * 4) * 4 + c];
  expect(px(1, 1, 2)).toBe(255);
  expect(px(4, 1, 2)).toBe(0);
  expect(px(-4, 0, 3)).toBeGreaterThan(px(-3, 0, 3));
});
it("drops and stacks boxes, breaks on impact, then restores their authored poses", async () => {
  await ready;
  const list = sites([0, 1].map((i) => ({ ...site("Crate"), y: 4470 + i * 710, fracture: i * 5 })))!;
  const fixtures = new Map(
    list.map((p, i) => {
      const obj = new T.Object3D();
      obj.position.y = p.y / 1000;
      obj.scale.setScalar(0.7);
      return [i, obj] as const;
    }),
  );
  const hit = vi.fn();
  const sim = new Dynamics(
    { list, fixtures, hit } as unknown as Workshop,
    { fixedShapes() {}, soil: () => 4000 } as unknown as Blockout,
  );
  for (let i = 0; i < 180; i++) sim.advance(1 / 60, () => false);
  expect(sim.capture()[1][1]).toBeCloseTo(5050, -1);
  sim.impulse(1, new T.Vector3(6, 0, 0));
  expect(sim.capture()[1]).toEqual([]);
  expect(hit).toHaveBeenCalledOnce();
  sim.walk(0.02, new T.Vector3(0, 5.6, 0.62), () => {});
  sim.walk(0.02, new T.Vector3(0, 5.6, 0.55), (i, v) => sim.impulse(i, v));
  sim.advance(0.05, () => false);
  expect(sim.capture()[0][2]).toBeLessThan(0);
  sim.dispose();
  expect(fixtures.get(1)?.visible).toBe(true);
  expect(fixtures.get(1)?.position.y).toBeCloseTo(5.18);
});
it("relays bounded motion, accepts a peer push once and transfers simulation on departure", () => {
  const root = "a".repeat(64);
  function client(id: string) {
    const room = { me: () => id, members: () => [{ pubkey: "a" }, { pubkey: "b" }] };
    const packet: any[] = [];
    const kit = {
      jukeboxChannel: () => room,
      say: (_: string, data: unknown) => {
        packet.push(data);
        return true;
      },
    };
    const sim = {
      walk: vi.fn(),
      visuals: vi.fn(),
      carry: vi.fn(() => true),
      release: vi.fn(),
      advance: vi.fn(),
      restore: vi.fn(),
      impulse: vi.fn(),
      capture: () => [[0, 4000, 0, 0, 0, 0, 1000, 0, 0, 0]],
    };
    const peer = new PhysicsRoom(kit as unknown as WorldKit, root, 1, sim as unknown as Dynamics);
    return { peer, sim, last: () => packet.at(-1), step: () => peer.tick(0.05, new T.Vector3(), () => false, true) };
  }
  const a = client("a"),
    b = client("b");
  a.step();
  b.step();
  b.peer.receive("a", a.last());
  a.peer.receive("b", b.last());
  b.step();
  b.peer.toggle(0);
  b.peer.aim(new T.Vector3(0, 5, 0), new T.Vector3(0, 5, -1));
  b.peer.shot(0, new T.Vector3(2, 0, 0));
  for (let i = 0; i < 21; i++) {
    a.step();
    b.step();
  }
  expect(validPacket(a.last(), 1)).toBe(true);
  expect(validPacket({ ...a.last(), frames: [[[1, 2, 3]]] }, 1)).toBe(false);
  expect(validPacket({ ...a.last(), push: [[0, 900, 900, 0]] }, 1)).toBe(false);
  b.peer.receive("a", a.last());
  b.step();
  expect(b.sim.restore).toHaveBeenCalled();
  a.peer.receive("b", b.last());
  a.peer.receive("b", b.last());
  expect(a.sim.impulse).toHaveBeenCalledOnce();
  a.step();
  expect(a.sim.carry).toHaveBeenCalledWith(0, new T.Vector3(0, 5, -1));
  expect(validPacket({ ...a.last(), grip: [0, 100, 500, 41000] }, 1)).toBe(false);
  expect(validPacket({ ...a.last(), frames: [[[0, 0, 0, 0, 0, 0, 1000, 0, 0, 0, 60001]]] }, 1)).toBe(false);
  a.peer.receive("b", null);
  a.step();
  expect(a.sim.release).toHaveBeenCalledWith(0);
  b.sim.advance.mockClear();
  b.peer.receive("a", null);
  b.step();
  expect(b.sim.advance).toHaveBeenCalledOnce();
});

it("bakes contact density in a corner and removes it on structural edits", () => {
  const c = new Shade().contacts,
    q = new T.Quaternion();
  c.add(new T.Vector3(0, -0.1, 0), new T.Vector3(5, 0.2, 5), q);
  c.add(new T.Vector3(-0.1, 1, 0), new T.Vector3(0.2, 2, 4), q);
  c.bake();
  // The bytes that the walls' picture gets (AirVolume.contacts): x runs fastest, then y, then z.
  const { data } = c.snapshot(), w = wide, h = tall, d = deep;
  expect(data).toHaveLength(w * h * d);
  const at = (x: number) => {
    const p = new T.Vector3(x, 0.32, 0).sub(c.origin).divide(c.size);
    return data[Math.floor(p.x * w) + w * (Math.floor(p.y * h) + h * Math.floor(p.z * d))];
  };
  expect(at(0.15)).toBeGreaterThan(at(2) + 90);
  c.clear();
  c.bake();
  expect(c.amount.value).toBe(0);
  const shade = { indoor: 75, trees: 35, contact: 80, fire: 125 };
  expect(readEffects({ shade }).shade).toEqual(shade);
  for (const change of [{ contact: 101 }, { fire: 201 }])
    expect(() => readEffects({ shade: { ...shade, ...change } })).toThrow();
});

it("floats, extinguishes and burns portable wood, with optional fireproof weights", async () => {
  await ready;
  const base = { ...site("Crate"), burn: 2, buoyancy: 165, pickup: 1, y: 5000 };
  for (const props of [{ pickup: 2 }, { burn: 61 }, { buoyancy: -1 }])
    expect(() => sites([{ ...base, ...props }])).toThrow();
  const list = sites([base, { ...base, x: 2000, burn: 0, pickup: 0, buoyancy: 0 }])!;
  const fixtures = new Map(
    list.map((s, i) => {
      const m = new T.Object3D();
      m.position.set(s.x / 1000, 5, 0);
      m.scale.setScalar(0.7);
      return [i, m] as const;
    }),
  );
  let level = -32768,
    blocked = false;
  const burning = vi.fn(),
    hit = vi.fn();
  const sim = new Dynamics(
    { list, fixtures, hit, burning, heatAt: () => true } as unknown as Workshop,
    {
      fixedShapes() {},
      soil: () => 4000,
      obstructed: () => blocked,
      water: { surfaceLevel: () => level },
    } as unknown as Blockout,
  );
  const run = (n: number) => {
    for (let i = 0; i < n; i++) {
      sim.advance(1 / 60, () => false);
      sim.visuals(1 / 60);
    }
  };
  run(40);
  const frame = sim.capture();
  expect(burning).toHaveBeenCalled();
  expect(frame[0][10]).toBeGreaterThan(0);
  expect(frame[1]).toHaveLength(10);
  level = 5800;
  run(480);
  // Fixed-step impulses settle within 1.5 cm of the hydrostatic waterline.
  expect(Math.abs(sim.capture()[0][1] - (5800 + 350 - 700 / 1.65))).toBeLessThan(15);
  expect(sim.capture()[1][1]).toBeCloseTo(4350, -1);
  expect(sim.capture()[0]).toHaveLength(10);
  expect(sim.carry(1, new T.Vector3(2, 5, 0))).toBe(false);
  expect(sim.carry(0, new T.Vector3(8, 6, 0))).toBe(false);
  blocked = true;
  expect(sim.carry(0, new T.Vector3(0, 6, 0))).toBe(false);
  blocked = false;
  expect(sim.carry(0, new T.Vector3(0, 7, 0))).toBe(true);
  run(90);
  expect(sim.capture()[0][1]).toBeGreaterThan(6850);
  sim.release(0);
  sim.restore(frame, 1);
  expect(sim.capture()[0][10]).toEqual(frame[0][10]);
  level = -32768;
  run(145);
  expect(sim.capture()[0]).toEqual([]);
  expect(sim.capture()[1]).toHaveLength(10);
  sim.dispose();
  expect(fixtures.get(0)?.visible).toBe(true);
  expect(fixtures.get(0)?.userData.burning).toBe(false);
});

it("reels a load through two guides, pays out, and disconnects a broken load", async () => {
  await ready;
  const spec = {
    ...site("Cable"),
    x: 0,
    y: 5000,
    z: 0,
    pulley: 3000,
    second: [2000, 3000, 0],
    pinB: 1,
    slack: 0,
    tension: 100,
    winch: 1800,
    speed: 1200,
    channel: 2,
  };
  const list = sites([{ ...site("Crate"), x: 2000, y: 5000, fracture: 9 }, spec])!;
  expect(() => sites([{ ...spec, second: [3] }])).toThrow();
  expect(() => sites([{ ...spec, tension: 105 }])).toThrow();
  expect(readEffects({ stamp: list[1] }).stamp).toEqual({ ...list[1], y: 0, pinB: 0, pinA: 0 });
  const m = new T.Object3D();
  m.scale.setScalar(0.7);
  m.position.set(2, 5, 0);
  const fixtures = new Map([[0, m]]),
    line = new LineRig(list[1], new T.Group(), list);
  const fx = { list, fixtures, hit: vi.fn(), cables: [line] } as unknown as Workshop;
  const sim = new Dynamics(fx, { fixedShapes() {}, soil: () => 4000 } as unknown as Blockout);
  const run = (on: boolean) => {
    for (let i = 0; i < 180; i++) sim.advance(1 / 60, (ch) => ch === 2 && on);
    line.update(fixtures);
  };
  run(false);
  expect(m.position.y).toBeCloseTo(5, 1);
  run(true);
  expect(m.position.y).toBeCloseTo(6.8, 1);
  expect(line.line.count).toBe(18);
  run(false);
  expect(m.position.y).toBeCloseTo(5, 1);
  sim.impulse(0, new T.Vector3(10, 0, 0));
  run(true);
  expect(line.line.visible).toBe(false);
  sim.dispose();
  line.update(fixtures);
  expect(line.line.visible).toBe(true);
});

it("shares only machine levels, never external actions, even without a physics engine", () => {
  const room = { me: () => "b", members: () => [{ pubkey: "a" }] };
  let last: any;
  const kit = {
    jukeboxChannel: () => room,
    say: (_: string, p: unknown) => {
      last = p;
      return true;
    },
  } as unknown as WorldKit;
  const signals = new Circuits();
  const press = vi.fn();
  signals.onSignal(press);
  const pose = { ash: 0, times: [1200], reels: [] };
  const fx = {
    list: [{ ...site("Gate"), channel: 3 }],
    machinePose: () => pose,
    restorePose: vi.fn(),
  } as unknown as Workshop;
  const peer = new PhysicsRoom(kit, "test", 0, undefined, fx, signals);
  const tick = () => peer.tick(0.05, new T.Vector3(), (ch) => signals.active(ch), true);
  tick();
  const host = { ...last, host: "a", bits: 65535, epoch: "d".repeat(24) };
  for (const bad of [
    { bits: 65536 },
    { heldButtons: -1 },
    { heldButtons: 65536 },
    { pose: { ...pose, times: [90001] } },
    { pose: { ...pose, reels: [-1] } },
    { pose: { ...pose, studio: [90001] } },
    { pose: { ...pose, studio: [-1] } },
    { pose: { ...pose, studio: Array(65).fill(0) } },
    { pose: { ...pose, ash: 2 ** 24 } },
    { spin: [[1, 2, 3]] },
    { change: -1 },
  ])
    expect(validPacket({ ...host, ...bad }, 0)).toBe(false);
  peer.receive("a", host);
  tick();
  expect(signals.active(3)).toBe(true);
  expect(signals.active(4)).toBe(false);
  expect(press).not.toHaveBeenCalled();
  expect(signals.trace).toEqual([]);
  expect(fx.restorePose).toHaveBeenCalledOnce();
  signals.send(3, false);
  for (let i = 0; i < 21; i++) tick();
  expect(last).toMatchObject({ change: 4, bits: 0, recipient: host.epoch });
  peer.receive("a", { ...host, seq: 2 });
  tick();
  expect(signals.active(3)).toBe(false);
  expect(press).toHaveBeenCalledOnce();
  peer.dispose();
});

it("fits a full workshop and the newest complete frame into one room value", () => {
  const room = { me: () => "a".repeat(64), members: () => [] };
  const packets: any[] = [];
  const kit = {
    jukeboxChannel: () => room,
    say: (_: string, p: unknown) => {
      packets.push(p);
      return true;
    },
  } as unknown as WorldKit;
  const frame = Array.from({ length: 12 }, () => [
    -30000, -30000, -30000, -500, -500, -500, -500, -100000, -100000, -100000, 59999,
  ]);
  let n = 0;
  const sim = {
    capture() {
      frame[0][0] = ++n;
      return structuredClone(frame);
    },
    spin: () => frame.map(() => [-100000, -100000, -100000]),
    advance: vi.fn(),
    walk: vi.fn(),
    visuals: vi.fn(),
  } as unknown as Dynamics;
  const fx = {
    list: [],
    machinePose: () => ({
      studio: Array(64).fill(90000),
      times: Array(24).fill(90000),
      reels: Array(24).fill(16000),
      ash: 16777215,
    }),
  } as unknown as Workshop;
  const peer = new PhysicsRoom(kit, "a".repeat(64), 12, sim, fx);
  for (let i = 0; i < 20; i++) peer.tick(0.05, new T.Vector3(), () => false, true);
  const value = packets.at(-1);
  expect(validPacket(value, 12)).toBe(true);
  expect(value.frames.length).toBeLessThan(4);
  expect(value.frames.at(-1)[0][0]).toBe(n);
  expect(JSON.stringify(value).length).toBeLessThanOrEqual(4096);
});

it("expires stale holds, masks unrelated machines and never records an incoming hold as a switch", () => {
  const room = { me: () => "a", members: () => [{ pubkey: "b" }] };
  let last: any;
  const kit = {
    jukeboxChannel: () => room,
    say: (_: string, p: unknown) => { last = p; return true; },
  } as unknown as WorldKit;
  const signals = new Circuits();
  const panel = { ...defaults, id:"aaaabbbbcccc", action:"toggle" as const, channel:3, hold:true as const };
  signals.configure([panel]);
  const fx = {
    list: [3, 4].map(channel => ({ ...site("Gate"), channel })),
    machinePose: () => ({ash:0, times:[], reels:[]}),
  } as unknown as Workshop;
  const peer = new PhysicsRoom(kit, "test", 0, undefined, fx, signals);
  const tick = () => peer.tick(0.05, new T.Vector3(), (ch) => signals.active(ch), true);
  tick();
  peer.receive("b", {...last, heldButtons:65535, epoch:"d".repeat(24)});
  tick();
  expect(signals.active(3)).toBe(true);
  expect(signals.active(4)).toBe(false);
  for (let i=0;i<21;i++) tick();
  expect(last.bits).toBe(0);
  expect(last.heldButtons).toBeUndefined();
  for (let i=0;i<61;i++) tick();
  expect(signals.active(3)).toBe(false);
  expect(signals.trace).toEqual([]);
  signals.press(panel);
  for (let i=0;i<21;i++) tick();
  expect(last.bits).toBe(0);
  expect(last.heldButtons).toBe(4);
  signals.release();
  peer.dispose();
});

it("applies the world gravity to loose bodies and omits disabled terrain colliders", async () => {
  await ready;
  const dropped = (gravity:number) => {
    const obj=new T.Object3D();
    obj.position.y=5;
    obj.scale.setScalar(.7);
    const sim=new Dynamics(
      {list:sites([{...site("Crate"),y:5000}]),fixtures:new Map([[0,obj]]),hit:vi.fn()} as unknown as Workshop,
      {fixedShapes(){},soil:()=>4000,state:{motion:{gravity,ground:false}}} as unknown as Blockout,
    );
    for(let i=0;i<60;i++)sim.advance(1/60,()=>false);
    const y=sim.capture()[0][1];
    sim.dispose();
    return y;
  };
  expect(dropped(0)).toBe(5000);
  expect(dropped(16)).toBeCloseTo(4200,-2);
  expect(dropped(100)).toBeLessThan(1000);
});
