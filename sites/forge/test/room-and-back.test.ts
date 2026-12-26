// The world somebody left by one of the kit's ways there and back is the one that opens again (room-and-back.ts).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configure, portal } from "../../../packages/sdk/src/index.js";
import { agentsAction } from "../../../packages/sdk/src/ui/agents-row.js";
import { figureAction, identityAction } from "../../../packages/sdk/src/ui/identity.js";
import { createControls } from "../../../packages/sdk/src/ui/model.js";
import { noteWorldLeft, worldLeft } from "../src/room-and-back.js";

const root = "ab".repeat(32), harbor = { prefix: "forge:", root };
let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  vi.stubGlobal("window", { sessionStorage: store, open: vi.fn(() => null) });
  vi.stubGlobal("sessionStorage", store);
  vi.stubGlobal("location", { origin: "https://world.example", hostname: "world.example", pathname: "/", href: "https://world.example/", assign: vi.fn() });
  configure({ defaultAirlock: "https://portal.example/go/", defaultSigner: null, trustedClients: null });
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });

for (const [name, make] of [["Go to your agents", agentsAction], ["Who you are", identityAction], ["Change how you look", figureAction]] as const) {
  it(name + ": the page goes, and on the way back that world is the one to open, once", async () => {
    // "unanswered" at the end only so that the kit lets the next row here be pressed.
    vi.spyOn(portal, "ask").mockImplementation(async (_what, o) => (noteWorldLeft(harbor.prefix, harbor.root), o?.stayed?.("unanswered"), true));
    await make(createControls({ title: "The Forge" })).act();
    expect([worldLeft(), worldLeft()]).toEqual([harbor, undefined]);
  });
}
it("any other way out is no coming back, and neither is one after they stayed", async () => {
  noteWorldLeft(harbor.prefix, harbor.root);
  expect(worldLeft()).toBeUndefined();
  vi.spyOn(portal, "ask").mockImplementation(async (_what, o) => (o?.stayed?.("failed"), true));
  await identityAction(createControls({ title: "The Forge" })).act();
  noteWorldLeft(harbor.prefix, harbor.root);
  expect(worldLeft()).toBeUndefined();
});
it("without an answer the page may still go: the note stays, for half an hour", async () => {
  vi.useFakeTimers({ now: Date.now() });
  vi.spyOn(portal, "ask").mockImplementation(async (_what, o) => (noteWorldLeft(harbor.prefix, harbor.root), o?.stayed?.("unanswered"), true));
  const row = identityAction(createControls({ title: "The Forge" }));
  await row.act();
  vi.advanceTimersByTime(29 * 60_000);
  expect(worldLeft()).toEqual(harbor);
  await row.act();
  vi.advanceTimersByTime(31 * 60_000);
  expect(worldLeft()).toBeUndefined();
});
