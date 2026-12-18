// Stand-in DOM. No live engine, browser or relay. The rendered page is checked in trials/engine-cover.mjs.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createEngineCrossing } from "../src/engine-crossing.js";
import { portal } from "../src/index.js";

function element() {
  const classes = new Set<string>();
  const children: unknown[] = [];
  return {
    hidden: false, textContent: "", onclick: null as (() => void) | null, children, classes, dataset: {}, style: { setProperty: vi.fn() },
    append: (...parts: unknown[]) => children.push(...parts),
    attachShadow: () => element(), setAttribute: vi.fn(), remove: vi.fn(), focus: vi.fn(),
    classList: {
      toggle: (name: string, on: boolean) => on ? classes.add(name) : classes.delete(name),
      add: (...names: string[]) => names.forEach(name => classes.add(name)),
      remove: (...names: string[]) => names.forEach(name => classes.delete(name)),
    },
  };
}
let nodes: ReturnType<typeof element>[];
beforeEach(() => {
  vi.useFakeTimers();
  nodes = [];
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", { body: element(), createElementNS: element, createElement: () => {
    const node = element();
    nodes.push(node);
    return node;
  } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const opts = { title: "Gate", address: "gate.example", wormhole: true };
it("uses an opaque engine cover through a complete download, only opening on ready", async () => {
  const room = createEngineCrossing(opts);
  expect(nodes[0]?.classes.has("wormhole")).toBe(true);
  room.loading(1);
  await vi.advanceTimersByTimeAsync(5000);
  expect(room.state).toBe("arriving");
  expect(nodes[0]?.hidden).toBe(false);
  room.ready();
  await vi.advanceTimersByTimeAsync(1000);
  expect(room.state).toBe("none");
  expect(nodes[0]?.hidden).toBe(true);
});

it("cannot expose an unready game after a failed load or refusal during startup", async () => {
  for (const fail of [false, true]) {
    const room = createEngineCrossing(opts);
    if (fail) room.failed("Bad build");
    await room.leave(opts);
    room.stayed();
    expect(room.state).toBe(fail ? "failed" : "arriving");
    if (fail) {
      room.ready();
      expect(room.state).toBe("failed");
    }
  }
});

it.each([true, false])("remembers startup during a pending departure (ready: %s)", async (ready) => {
  const room = createEngineCrossing(opts);
  await room.leave(opts);
  if (!ready) room.failed("Unable to start");
  room.ready();
  expect(room.state).toBe("shut");
  expect(nodes[0]?.hidden).toBe(false);
  room.stayed();
  expect(room.state).toBe(ready ? "none" : "failed");
  expect(nodes[0]?.hidden).toBe(ready);
});

it("cancels an opening timer on departure and restores an already playable scene on refusal", async () => {
  const room = createEngineCrossing(opts);
  room.ready();
  await room.leave(opts);
  expect(room.state).toBe("shut");
  expect(nodes[0]?.hidden).toBe(false);
  await vi.advanceTimersByTimeAsync(3000);
  expect(room.state).toBe("shut");
  room.stayed();
  expect(room.state).toBe("none");
  expect(nodes[0]?.hidden).toBe(true);
});

it("the fallback's Stay here reports one refusal without starting navigation", async () => {
  const stayed = vi.fn();
  await portal.go({url: "https://example.com/"}, { stayed });
  expect(stayed).not.toHaveBeenCalled();
  const cancel = nodes.find(n => n.textContent === "Stay here")!;
  cancel.onclick!();
  expect(cancel.onclick).toBeNull();
  expect(stayed).toHaveBeenCalledExactlyOnceWith("refused");
});
