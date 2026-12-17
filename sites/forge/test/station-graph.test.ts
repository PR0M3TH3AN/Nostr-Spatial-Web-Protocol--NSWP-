import { it, expect, vi } from "vitest";
import { DialogueRunner, memoryStore } from "nswp-sdk/dialogue";
import { Circuits } from "../src/circuits.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { newRanger, stationActor, readRanger, RangerRadio, stationLines } from "../src/ranger.js";
import { stationGraph, connectedBeats, editLine, type Beat } from "../src/station-graph.js";
import { rehearse, stationHost, stationTalk, trailChoice } from "../src/ranger-talk.js";
import { layout, studio } from "../src/voxel/studio.js";
import { stateRoot, newRecipe } from "../src/voxel/recipe.js";

const profile = () => ({
  ...newRanger(),
  actor: { ...stationActor("addecaf00103", "addecaf00101"), trail: 2, dialogue: stationGraph() },
});
it("edits a shared direction and a return variant, co-edits and undoes without changing legacy worlds", async () => {
  const a = profile(),
    original = readRanger({ ...a, actor: { ...a.actor, dialogue: undefined } });
  const before = layout({ ...studio(), ranger: original });
  expect(before.ranger?.actor).not.toHaveProperty("dialogue");
  const root = { ...newRecipe(11), studio: before };
  const graph = a.actor.dialogue;
  editLine(a, graph[3], "Take the upper steps.", "marked");
  editLine(a, graph[0], "Still exploring?", "return");
  graph[1].replies.push({ say: "Pond?", to: "line-1", cue: 3 });
  graph.push({ id: "line-1", text: "Over there.", replies: [{ say: "Return", to: "hello" }] });
  const after = layout({ ...before, ranger: a, rules: [{ when: "reply", cue: 3, set: "on", channel: 8 }] });
  const changed = applyEdit(root, difference(before, after));
  expect(changed.studio?.ranger).toEqual(a);
  expect(await stateRoot(changed)).not.toBe(await stateRoot(root));
  expect(await stateRoot(applyEdit(changed, difference(after, before)))).toBe(await stateRoot(root));
  const r = rehearse(a.actor, a.greeting, "return", new Set());
  expect(r.turn?.says).toBe("Still exploring?");
  r.choose(0);
  expect(r.turn?.says).toBe("Take the upper steps.");
  r.choose(1);
  expect(r.turn?.says).toBe("Over there.");
  expect(r.event).toBe("Reply event 3");
  const t = rehearse(a.actor, a.greeting, "ready", new Set());
  t.choose(0);
  expect(t.turn?.says).toBe("Take the upper steps.");
  expect(t.event).toBe("Trail → 2");
  t.choose(0);
  expect(t.turn?.options.some((o) => o.say === "Show the ridge trail.")).toBe(false);
});
it("rejects unreachable cycles, duplicate IDs, broken links, executable actions and budget overflow", () => {
  const r = profile();
  const broken = (dialogue: unknown) =>
    expect(() => layout({ ...studio(), ranger: { ...r, actor: { ...r.actor, dialogue } } })).toThrow();
  const g = stationGraph(),
    reply = g[0].replies[0];
  broken(null);
  broken([]);
  broken(Array(13).fill({}));
  broken([...g, g[0]]);
  const orphan: Beat = { id: "line-5", text: "Orphan", replies: [{ say: "Loop", to: "line-5" }] };
  expect(connectedBeats([...g, orphan])).toEqual(g);
  broken([...g, orphan]);
  for (const change of [
    { text: "Hidden" },
    { variants: { constructor: "Hi" } },
    { variants: { ready: "<bad>" } },
    { id: "__proto__" },
    { do: "travel" },
    { replies: Array(5).fill(reply) },
    { replies: [null] },
    { replies: 23 },
  ])
    broken([{ ...g[0], ...change }, ...g.slice(1)]);
  for (const patch of [
    { to: "missing" },
    { say: "a".repeat(57) },
    { when: "any" },
    { when: "return" },
    { mark: false },
    { cue: 0 },
    { require: 17 },
    { cue: 1.5 },
    { do: "send" },
    { play: "travel" },
  ])
    broken([{ ...g[0], replies: [{ ...reply, ...patch }, ...g[0].replies.slice(1)] }, ...g.slice(1)]);
  for (const rule of [
    { when: "reply" },
    { when: "reply", cue: 0 },
    { when: "reply", cue: 17 },
    { when: "refill", cue: 1 },
  ])
    expect(() => layout({ ...studio(), rules: [{ ...rule, set: "on", channel: 1 }] })).toThrow();
});
it("checks current range and active signal on selection and routes only the requested Director reply", () => {
  const p = profile(),
    s = new Circuits();
  p.actor.dialogue[0].replies = [{ say: "Open!", to: "end", require: 4, cue: 9 }];
  p.actor.dialogue.length = 1;
  s.startRules([
    { when: "reply", cue: 9, channel: 12, set: "toggle", once: true },
    { when: "reply", cue: 10, channel: 13, set: "on" },
  ]);
  let near = true;
  const send = vi.fn((cue: number) => s.rules!.reply(cue));
  const host = stationHost(
    p.actor,
    () => near,
    () => true,
    trailChoice(
      () => near,
      () => true,
      () => {},
    ),
    (ch) => s.active(ch),
    send,
  );
  const runner = new DialogueRunner(stationTalk(p.actor, p.greeting), {
    ...host,
    world: "test",
    visitor: "me",
    store: memoryStore(),
    say() {},
  });
  expect(runner.open().options.map((o) => o.say)).toEqual(["Goodbye."]);
  s.send(4, true);
  expect(runner.open().options[0].say).toBe("Open!");
  near = false;
  runner.choose(0);
  near = true;
  runner.open();
  s.send(4, false);
  runner.choose(0);
  host.play("reveal-trail");
  expect(send).not.toHaveBeenCalled();
  s.send(4, true);
  for (let i = 0; i < 2; i++) {
    runner.open();
    runner.choose(0);
  }
  expect(send).toHaveBeenCalledTimes(2);
  expect(s.active(12)).toBe(true);
  expect(s.active(13)).toBe(false);
  expect(s.trace.filter((e) => e.source === "Rule 1 · reply")).toHaveLength(1);
});
it("edits station responses independently of dialogue and keeps the urgent low-air alarm armed until a successful refill", () => {
  const p = readRanger({ ...profile(), responses: { low: "Go up!", filled: "Fresh tank!", empty: "Out of filters." } });
  const r = new RangerRadio();
  expect(r.low(25, true)).toBe(true);
  expect(r.refill(false, p, "empty")).toBe("Out of filters.");
  expect(r.low(5, true)).toBe(false);
  expect(r.refill(false, p, "far")).toBe(stationLines.far);
  expect(r.refill(true, p)).toBe("Fresh tank!");
  expect(r.low(23, true)).toBe(true);
  for (const responses of [{ url: "bad" }, { low: "" }, { empty: "a".repeat(121) }, ["go"]])
    expect(() => layout({ ...studio(), ranger: { ...p, responses } })).toThrow();
});

it("supports refill branches without offering an unlinked marker", () => {
  const { actor, greeting } = profile();
  actor.dialogue[0].replies.push({ say: "Open the gate.", when: "ready", cue: 7, to: "end" });
  const a = { ...actor, trail: undefined };
  const before = rehearse(a, greeting, "return", new Set());
  expect(before.turn?.options.map((o) => o.say)).not.toContain("Open the gate.");
  const after = rehearse(a, greeting, "ready", new Set());
  expect(after.turn?.says).not.toMatch(/mark the ridge/);
  const choices = after.turn!.options.map((o) => o.say);
  expect(choices).not.toContain("Show the ridge trail.");
  expect(choices).toContain("Open the gate.");
  after.choose(choices.indexOf("Open the gate."));
  expect(after.event).toBe("Reply event 7");
});
