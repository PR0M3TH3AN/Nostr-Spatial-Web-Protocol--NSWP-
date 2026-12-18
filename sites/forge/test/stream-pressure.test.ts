import { expect, it } from "vitest";
import { StreamPressure, terrainBudgetBytes } from "../src/stream-pressure.js";

it("contracts only distant rings and recovers in stages below separate pressure thresholds", () => {
  const p = new StreamPressure();
  const sample = (load: number) => p.sample({ bytes: terrainBudgetBytes * load });
  expect([p.reach, p.hold]).toEqual([80000, 104000]);
  p.sample({ bytes: terrainBudgetBytes - 3000, maskBytes: 2000, stream: { bytes: 1000 } });
  expect([p.reach, p.hold]).toEqual([64000, 88000]);
  for (let i = 0; i < 8; i++) sample(0.98);
  expect(p.reach).toBe(64000);
  sample(1.3);
  expect([p.reach, p.hold]).toEqual([48000, 72000]);
  sample(0.7);
  sample(0.7);
  sample(1.1);
  sample(0.7);
  sample(0.7);
  expect(p.reach).toBe(48000);
  sample(0.7);
  expect(p.reach).toBe(64000);
  sample(0.7);
  sample(0.7);
  sample(0.7);
  expect(p.reach).toBe(80000);
});
it("waits for distinct XR windows and ignores isolated stalls or refresh targets above 72", () => {
  const p = new StreamPressure(),
    memory = { bytes: 1024 };
  const stale = { fps: 46, hz: 72 };
  for (let i = 0; i < 10; i++) p.sample(memory, stale);
  expect(p.reach).toBe(80000);
  p.sample(memory, { fps: 72, hz: 90 });
  p.sample(memory, { ...stale });
  expect(p.reach).toBe(80000);
  p.sample(memory, { ...stale });
  expect(p.reach).toBe(64000);
  for (let i = 0; i < 10; i++) p.sample(memory, { ...stale });
  expect(p.reach).toBe(48000);
  const good = { fps: 60, hz: 60 };
  for (let i = 0; i < 10; i++) p.sample(memory, good);
  expect(p.reach).toBe(48000);
  for (let i = 0; i < 5; i++) p.sample(memory, { ...good });
  expect(p.reach).toBe(80000);
});
