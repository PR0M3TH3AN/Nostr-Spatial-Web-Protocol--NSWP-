import { it, expect, vi } from "vitest";
import { journal, visitSlot, encodeProgress, decodeProgress } from "../src/journal.js";
import type { WorldSigner, Saves } from "nswp-sdk/three";
import { Circuits } from "../src/circuits.js";
import { trailChoice } from "../src/ranger-talk.js";
const place = { author: "1".repeat(64), world: "2".repeat(24), root: "3".repeat(64) };
const progress = {
  air: 8100,
  filters: 2,
  greeted: true,
  filled: true,
  marked: true,
  visible: true,
  warned: false,
  done: 1,
};
it("separates visitor checkpoints across revisions, creators, projects and guests", async () => {
  const others = [
    { ...place, author: "4".repeat(64) },
    { ...place, world: "5".repeat(24) },
    { ...place, root: "6".repeat(64) },
  ];
  const slots = await Promise.all([
    visitSlot(place, false),
    visitSlot(place, true),
    ...others.map((p) => visitSlot(p, true)),
  ]);
  expect(new Set(slots).size).toBe(5);
  slots.forEach((x) => expect(x).toMatch(/^[a-z0-9-]{32}$/));
  const text = encodeProgress(place, progress);
  expect(decodeProgress(place, text, 1, true)).toEqual(progress);
  others.forEach((p) => expect(() => decodeProgress(p, text, 1, true)).toThrow());
  expect(() => decodeProgress(place, text, 1, false)).toThrow();
  expect(() => decodeProgress(place, text, 0, true)).toThrow();
  for (const bad of [
    { done: 257 },
    { filters: 3 },
    { filters: -1 },
    { air: 10001 },
    { marked: false },
    { greeted: false },
    { filled: false },
    { commands: [] },
  ]) {
    expect(() => decodeProgress(place, encodeProgress(place, { ...progress, ...bad }), 1, true)).toThrow();
  }
});
it("resumes without playing a signal, repeating a greeting or accepting the same quest twice", () => {
  const c = new Circuits(),
    listener = vi.fn();
  c.startRules([
    { once: true, when: "refill", set: "on", channel: 3 },
    { when: "greeting", set: "on", channel: 4 },
    { when: "trail", set: "on", channel: 5 },
  ]);
  c.onSignal(listener);
  c.rules!.resume(1, true, 81);
  c.reconcile(2, 2);
  c.rules!.resume(0, true, 81);
  c.rules!.sample(100, 81, true);
  c.rules!.refill();
  const trail = trailChoice(
    () => true,
    () => true,
    () => c.revealTrail(2),
  );
  trail.restore(true);
  trail.play("reveal-trail");
  expect(trail.phase()).toBe("marked");
  expect(c.steady(2)).toBe(true);
  expect(listener).not.toHaveBeenCalled();
  expect(c.trace).toEqual([]);
  c.rules!.resume(0,false,100,true);
  c.rules!.refill();
  expect(c.steady(3)).toBe(true);
  expect(listener).toHaveBeenCalledOnce();
});
it("cancels late restores across sign-out, changed visits and an unavailable account", async () => {
  let changed = () => {},
    finish: (value: unknown) => void = () => {};
  const signer = {
    state: "unlocked",
    pubkey: "a",
    onChange(fn: () => void) {
      changed = fn;
    },
  };
  let current = progress;
  const restored = vi.fn(),
    reset = vi.fn();
  const saves = {
    load: vi.fn(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    ),
    save: vi.fn(async () => ({ kept: "device" })),
  };
  const visit = journal(
    place,
    () => current,
    restored,
    1,
    true,
    () => {},
    reset,
    signer as unknown as WorldSigner,
    saves as unknown as Saves,
  );
  const data = { from: "account", data: encodeProgress(place, progress) };
  const pending = visit.run(false);
  await vi.waitFor(() => expect(saves.load).toHaveBeenCalledTimes(1));
  signer.state = "locked";
  changed();
  finish(data);
  await pending;
  expect(reset).toHaveBeenCalledOnce();
  expect(restored).not.toHaveBeenCalled();
  signer.state = "unlocked";
  changed();
  const another = visit.run(false);
  await vi.waitFor(() => expect(saves.load).toHaveBeenCalledTimes(2));
  current = { ...progress, air: 7500 };
  finish(data);
  await another;
  expect(restored).not.toHaveBeenCalled();
  expect(visit.status).toMatch(/changed/);
  await visit.run(true);
  expect(visit.status).toMatch(/device only/);
});
