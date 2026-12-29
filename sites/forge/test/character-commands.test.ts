import { expect, it } from "vitest";
import { chrExample, chrNames } from "../src/character-examples.js";
import { ChrStudio, chrDraft, type ChrCommand } from "../src/character-commands.js";
import { ChrActor, chrGround, chrStep } from "../src/character-course.js";
import { ChrPose, chrPoint } from "../../../packages/sdk/src/characters/index.js";

it("proposes paired legs, paws and head details from actual Studio drafts", () => {
  for (const [i, name] of chrNames.entries()) {
    const { model, rig: r } = chrExample(name);
    expect(r.legs.length).toBe([2, 2, 2, 4, 8, 0][i]);
    expect(r.arms.length).toBe(i < 3 ? 2 : 0);
    expect(r.confidence).toBeGreaterThanOrEqual(70);
    for (const p of model.parts) {
      const bone = r.bones[r.parts[p.id]].name;
      if (p.name === "Eye") expect(bone).toBe("head");
      if (p.name === "Knee") expect(bone).toMatch(/^knee/);
      if (p.name === "Body") expect(bone).toBe("chest");
    }
  }
  const dog = chrExample("dog"),
    model = structuredClone(dog.model);
  model.parts = model.parts.filter((p) => Math.abs(p.z) !== 137 || p.z > 0);
  for (const p of model.parts) if (["Paw", "Shin", "Thigh"].includes(p.name)) p.name = "Wood";
  const uncertain = chrDraft(model);
  expect(uncertain.rig.legs.length).toBe(2);
  expect(uncertain.rig.confidence).toBeLessThan(dog.rig.confidence);
});
it("keeps named corrections and movements through reshaping, reorder and an added tail part", () => {
  const d = chrExample("dog"),
    s = new ChrStudio(d);
  const id = d.model.parts.find((p) => p.name === "Tag")!.id;
  const model = structuredClone(d.model);
  model.parts.reverse();
  for (const p of model.parts) {
    if (p.name === "Thigh") p.height += 12;
    if (p.name === "Paw") {
      p.shape = "Box";
      p.name = "Socks";
    }
  }
  const tip = { ...model.parts.find((p) => p.name === "Tail tip")!, id: model.next++, name: "Tail tuft" };
  model.parts.push(tip);
  const at = { x: -0.12, y: 0.19, z: 0.18 };
  const steps: ChrCommand[] = [
    { do: "move", bone: "knee0", mirror: true, at },
    { do: "hang", part: id, bone: "head" },
    { do: "manner", name: "careful" },
    { do: "dial", name: "lift", value: 0.7 },
    { do: "model", model },
  ];
  expect(s.run(steps, true).ok).toBe(true);
  expect(s.current).toBe(d);
  const answer = s.run(steps);
  expect(answer.ok).toBe(true);
  const r = s.current.rig;
  expect(r.bones[r.parts[id]].name).toBe("head");
  expect(r.bones[r.parts[tip.id]].name).toBe("tail");
  expect(s.current.motion.blocks).toEqual(d.motion.blocks);
  expect(s.current.motion.dials.lift).toBe(0.7);
  expect(r.bones.find((b) => b.name === "knee1")!.rest).toEqual({ ...at, x: 0.12 });
  expect(r.legs[2].upper).toBeGreaterThan(d.rig.legs[2].upper);
  expect(s.undo()).toBe(true);
  expect(s.current).toBe(d);
  expect(s.undo()).toBe(false);
});
it("refuses an invalid job before any part lands", () => {
  const s = new ChrStudio(chrExample("dog")),
    before = structuredClone(s.current);
  for (const step of [
    { do: "dial", name: "arms", value: Infinity },
    { do: "manner", name: "constructor" },
    { do: "hang", bone: "chest", part: 999 },
    { do: "hang", bone: "head", part: 1, extra: true },
    { do: "add", block: { ...before.motion.blocks[0], kind: "reach" } },
    { do: "move", bone: "head", at: chrPoint(), mirror: true },
    { do: "try", moments: [-0.1] },
    { do: "add", block: { ...before.motion.blocks[0], tempo: NaN } },
  ]) {
    const result = s.run([{ do: "manner", name: "hurried" }, step as ChrCommand]);
    expect(result).toMatchObject({ ok: false, step: 1, nothingChanged: true });
    expect(s.current).toEqual(before);
    expect(s.undo()).toBe(false);
  }
});
it("delivers pictures and measurements for selected moments without a new edit", () => {
  const s = new ChrStudio(chrExample("dog"), (_, moments) => ({
    pictures: moments.map(String),
    balanceMm: 0,
    slipMm: 0,
    reachMm: null,
    supportFraction: 1,
    cost: { basis: "fixture", ms: 1, triangles: 10, draws: 1, textureSlots: 0 },
  }));
  const result = s.run([{ do: "try", moments: [0.75, 0.25] }]);
  expect(result).toMatchObject({ ok: true, preview: { pictures: ["0.75", "0.25"], slipMm: 0 } });
  expect(s.undo()).toBe(false);
});
it("layers a wag and wave while walking and lets a live reach take precedence", () => {
  const d = new ChrActor(chrExample("dog")),
    v = new ChrActor(chrExample("villager"));
  let min = 10,
    max = -10,
    handMin = 10,
    handMax = -10;
  for (let i = 0; i < 180; i++) {
    for (const a of [d, v]) {
      a.root.z = i / 90;
      a.pose.step(a.root, chrStep, chrGround, { greet: i >= 40 });
    }
    if (i < 80 || i >= 138) continue;
    const yaw = d.pose.joints[3].turn.y;
    min = Math.min(min, yaw);
    max = Math.max(max, yaw);
    const hand = v.pose.joints[v.pose.rig.arms[0].first + 2].at;
    handMin = Math.min(handMin, hand.x);
    handMax = Math.max(handMax, hand.x);
    expect(hand.y).toBeGreaterThan(1.3);
  }
  expect(max - min).toBeGreaterThan(1);
  expect(handMax - handMin).toBeGreaterThan(0.14);
  for (let i = 180; i < 255; i++) {
    v.root.z = i / 90;
    v.pose.step(v.root, chrStep, chrGround, { greet: true });
  }
  expect(v.pose.hands[0].weight).toBeCloseTo(0);
  const target = chrPoint(-0.4, 1.1, 2.4);
  for (let i = 0; i < 60; i++) v.pose.step(v.root, chrStep, chrGround, { reach: target });
  expect(v.pose.hands[0].error).toBeCloseTo(0);
  v.pose.step(v.root, chrStep, chrGround, { reach: chrPoint(5, 10, 4) });
  expect(v.pose.hands[0].error).toBeGreaterThan(1);
});
it("resets every pose channel when replaying a sequence", () => {
  const s = new ChrStudio(chrExample("villager"));
  for (const [kind, bone] of [
    ["bounce", "chest"],
    ["follow", "head"],
    ["look", "head"],
    ["reach", "hand1"],
    ["noise", "head"],
  ] as const) {
    expect(
      s.run([{ do: "add", block: { kind, bone, when: "always", strength: 0.35, tempo: 1, phase: 0, axis: "z" } }]).ok,
    ).toBe(true);
  }
  const p = new ChrPose(s.current.rig, s.current.motion);
  const run = () => {
    for (let i = 0; i < 72; i++)
      p.step({ x: 0, y: 0, z: i / 72, yaw: 0 }, 1 / 72, chrGround, { look: chrPoint(1, 2, 2), reach: chrPoint(1, 1, 1) });
    return structuredClone(p.joints);
  };
  const before = run();
  p.reset();
  expect(run()).toEqual(before);
});

it("fits six legs and a double-height biped from the same part descriptions", () => {
  const spider = chrExample("spider").model;
  spider.parts = spider.parts.filter((p) => !(p.z === 135 && ["Thigh", "Shin", "Foot", "Knee"].includes(p.name)));
  const six = chrDraft(spider);
  expect(six.rig.legs.map((l) => l.phase)).toEqual([0, 0.5, 0.5, 0, 0, 0.5]);
  const small = chrDraft(chrExample("villager").model, 2),
    giant = chrDraft(small.model, 4);
  expect(giant.rig.legs[0].upper).toBeCloseTo(2 * small.rig.legs[0].upper);
  const a = new ChrActor(giant);
  for (let i = 0; i < 144; i++) {
    a.root.z = i / 72;
    a.pose.step(a.root, chrStep);
  }
  expect(a.pose.joints.every((j) => Number.isFinite(j.at.y))).toBe(true);
});
it("adds a tail to the same model and tries a lighter lift on one paw", () => {
  const dog = chrExample("dog"),
    model = structuredClone(dog.model);
  model.parts = model.parts.filter((p) => !p.name.startsWith("Tail"));
  const s = new ChrStudio(chrDraft(model, dog.scale));
  const edits: ChrCommand[] = [
    { do: "model", model: dog.model },
    { do: "add", block: dog.motion.blocks[0] },
    { do: "change", index: 0, block: { ...dog.motion.blocks[0], tempo: 1.5 } },
    { do: "manner", name: "careful" },
    { do: "dial", name: "lift", value: 0.6 },
    { do: "add", block: { kind: "bounce", bone: "foot1", strength: 0.15, when: "moving", tempo: 1, phase: 0.3, axis: "y" } },
  ];
  expect(s.run(edits).ok).toBe(true);
  expect(s.current.motion.blocks[0].tempo).toBe(1.5);
  const d = s.current,
    actor = new ChrActor(d),
    plain = new ChrPose(d.rig, { dials: d.motion.dials, blocks: [] });
  let max = 0;
  for (let i = 0; i < 144; i++) {
    actor.root.z = i / 144;
    actor.pose.step(actor.root, chrStep);
    plain.step(actor.root, chrStep);
    const paw = d.rig.legs[1].first + 2;
    const diff = actor.pose.joints[paw].at.y - plain.joints[paw].at.y;
    if (actor.pose.walk.feet[1].planted) expect(diff).toBeCloseTo(0);
    max = Math.max(max, diff);
  }
  expect(max).toBeGreaterThan(0.002);
  expect(s.undo()).toBe(true);
  expect(s.current.model).toEqual(model);
});

it("refits the sole when a person raises an ankle point on both sides", () => {
  const s = new ChrStudio(chrExample("dog"));
  const old = s.current.rig.legs[0].sole;
  const at = structuredClone(s.current.rig.bones.find((b) => b.name === "foot0")!.rest);
  at.y += 0.02;
  expect(s.run([{ do: "move", bone: "foot0", at, mirror: true }]).ok).toBe(true);
  for (const leg of s.current.rig.legs.slice(0, 2)) expect(leg.sole).toBeCloseTo(old + 0.02);
});
