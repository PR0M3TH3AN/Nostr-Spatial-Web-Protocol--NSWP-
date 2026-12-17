import { it, expect, vi } from "vitest";
import { Vector3 } from "three";
import type { WorldKit } from "../../shared/world.js";
import { Circuits } from "../src/circuits.js";
import { PhysicsRoom, validPacket } from "../src/mechanics.js";
import { readRules, type PlayRule } from "../src/play-rules.js";
import { defaults } from "../src/signs.js";

const water: PlayRule = {
  when: "objective", input: 1, require: 3, channel: 6, once: true, set: "on", title: "Restore water",
};

it("validates room cards and protects their completion outputs", () => {
  expect(readRules([water])).toEqual([water]);
  for (const bad of [
    { input: 0 }, { input: 17 }, { input: 1.2 }, { input: 6 }, { require: 6 }, { title: " " },
    { title: "a".repeat(41) }, { title: "\u202eghost" }, { set: "toggle" }, { once: undefined },
    { when: "refill" }, { cue: 1 }, { script: "run" },
  ]) expect(() => readRules([{ ...water, ...bad } as PlayRule])).toThrow();
  expect(() => readRules([water, { when: "trail", channel: 6, set: "off" }])).toThrow();
});

it("requires sustained inputs, latches chained goals and keeps checkpoints personal", () => {
  const s = new Circuits();
  s.startRules([{ ...water, input: 6, require: undefined, channel: 16 }, water,
    { when: "trail", channel: 9, set: "on", once: true }]);
  const rules = s.rules!;
  rules.resume(7, false, 100);
  expect(rules.completed).toBe(4);
  s.send(1, true);
  const prime = { ...defaults, id: "aaaaaaaaaaab", channel: 3, action: "toggle", hold: true } as const;
  s.configure([prime]);
  s.press(prime);
  expect(s.active(3)).toBe(true);
  rules.updateRoom();
  expect(s.active(6)).toBe(false);
  s.release();
  s.send(3, true);
  const listen = vi.fn();
  s.onSignal(listen);
  rules.updateRoom();
  expect(s.steady(16)).toBe(true);
  expect(listen).not.toHaveBeenCalled();
  s.send(1, false);
  s.send(6, false);
  expect(s.trace[0].reason).toBe("OBJECTIVE");
  s.send(1, true);
  rules.updateRoom();
  expect(s.steady(6)).toBe(true);
  expect(s.trace.filter(t => t.source.startsWith("Objective "))).toHaveLength(2);
  expect(rules.completed).toBe(4);
});

function client(me: string) {
  const room = { me: () => me, members: () => [{ pubkey: me === "a" ? "b" : "a" }] };
  let packet: any;
  const kit = { jukeboxChannel: () => room, say: (_: string, p: unknown) => { packet = p; return true; } };
  const signals = new Circuits();
  signals.startRules([water]);
  const peer = new PhysicsRoom(kit as unknown as WorldKit, "test", 0, undefined, undefined, signals);
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) peer.tick(0.05, new Vector3(), ch => signals.active(ch), true);
    return packet;
  };
  return { peer, signals, tick };
}

it("rejects follower completion claims and stale state even in a room without physics", () => {
  const a = client("a"), b = client("b");
  a.signals.send(3, true);
  a.signals.send(8, true);
  const first = a.tick();
  expect(first.bits).toBe(4);
  b.tick();
  b.peer.receive("a", first);
  const guest = b.tick(21);
  expect(b.peer.following).toBe(true);
  a.peer.receive("b", { ...guest, bits: 32, change: 32 });
  a.tick(21);
  expect(a.signals.steady(6)).toBe(false);
  b.signals.send(1, true);
  b.tick();
  expect(b.signals.steady(6)).toBe(false);
  const next = b.tick(20);
  expect(next.change).toBe(1);
  a.peer.receive("b", { ...next, root: "different" });
  a.tick();
  expect(a.signals.steady(6)).toBe(false);
  a.peer.receive("b", next);
  const packet = a.tick(21);
  expect(packet.bits).toBe(37);
  b.peer.receive("a", packet);
  b.tick(10);
  expect(b.signals.steady(6)).toBe(true);
  b.peer.receive("a", first);
  b.tick(85);
  expect(b.peer.following).toBe(false);
  expect(b.signals.steady(6)).toBe(true);
  expect(b.signals.trace.filter(t => t.source.startsWith("Objective "))).toHaveLength(0);
});

it("accepts only reviewed goals on the current host and expires stale offers", () => {
  const a = client("a"), b = client("b");
  const first = a.tick();
  b.tick();
  b.peer.receive("a", first);
  b.tick();
  expect(b.peer.restoreGoals(32,false)).toBe(false);
  expect(b.peer.offer(1)).toBe(false);
  expect(b.peer.offer(32)).toBe(true);
  const offer = b.tick(21);
  expect(offer.goalOffer).toBe(32);
  expect(a.peer.restoreGoals(32,true)).toBe(false);
  for(const bad of [0, -1, 3.7, 65536, "1"]) expect(validPacket({...offer, goalOffer:bad},0)).toBe(false);
  a.peer.receive("b", { ...offer, recipient:"1".repeat(24) });
  a.tick(10);
  expect(a.peer.suggestedGoals).toBe(0);
  a.peer.receive("b",{...offer, seq:offer.seq+1, goalOffer:33});
  a.tick(10);
  expect(a.peer.suggestedGoals).toBe(0);
  a.peer.receive("b",{...offer, seq:offer.seq+2});
  a.tick();
  expect(a.peer.suggestedGoals).toBe(32);
  expect(a.peer.completedGoals).toBe(0);
  expect(a.peer.restoreGoals(1,true)).toBe(false);
  expect(a.peer.restoreGoals(32,true)).toBe(true);
  expect(a.signals.trace).toHaveLength(0);
  expect(a.peer.completedGoals).toBe(32);
  expect(a.peer.suggestedGoals).toBe(0);
  expect(a.peer.sharedPlayback).toBe(true);
  expect(a.signals.levels).toBe(32);
  for(let i=1;i<=31;i++) {
    b.peer.receive("a",{...first,seq:first.seq+i});
    b.tick(20);
  }
  expect(b.peer.following).toBe(true);
  expect(b.peer.offering).toBe(0);
  expect(b.tick(21).goalOffer).toBeUndefined();
  expect(b.peer.offer(32)).toBe(true);
  const run = b.peer.run;
  b.peer.receive("a",{...first,epoch:"d".repeat(24)});
  b.tick();
  expect(b.peer.run).not.toBe(run);
  expect(b.peer.offering).toBe(0);
});
