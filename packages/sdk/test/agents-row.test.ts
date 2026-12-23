import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configure } from "../src/index.js";
import { agentsAction, AGENTS_ROW } from "../src/ui/agents-row.js";
import { createControls } from "../src/ui/model.js";

// The menu's BitAgents row in every world (docs/plans/agents-panel-in-every-worlds-vr.md, way 3): it leaves for the
// visitor's own client with `who=agents`, and marks this tab so they come back where they stood (stay.ts).
describe("the BitAgents row: opens in your room", () => {
  let kept: Map<string, string>;
  const AIRLOCK = "https://portal.example/go/";
  const store = () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("window", { sessionStorage: store() });
    vi.stubGlobal("sessionStorage", store());
    vi.stubGlobal("location", { origin: "https://world.example", hostname: "world.example", pathname: "/w/", href: "https://world.example/w/", assign: vi.fn() });
    configure({ defaultAirlock: AIRLOCK, defaultSigner: null, trustedClients: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null, trustedClients: null });
  });
  const shown = (row: { hidden?: () => boolean }) => !row.hidden?.();

  it("says where it leads, in the owner's words, under Travel", () => {
    const row = agentsAction(createControls({ title: "A world" }));
    expect([row.id, row.section, row.label, row.short]).toEqual(["agents", "travel", "BitAgents · opens in your room", "BitAgents"]);
    expect(AGENTS_ROW.label).toBe("BitAgents · opens in your room");
    expect(shown(row)).toBe(true);
  });

  it("is offered only towards a client on a site the page names", () => {
    kept.set("nswp:return-airlock", "https://elsewhere.example/go/");
    expect(shown(agentsAction(createControls({ title: "A world" })))).toBe(false);
  });

  it("leaves for the visitor's client with who=agents and the door back, their state carried, and marks this tab to come back where they stood", async () => {
    const leaving = vi.fn(async () => ({ immersive: true, joined: true }));
    await agentsAction(createControls({ title: "A world" }), leaving).act();
    expect(leaving).toHaveBeenCalledWith({ title: "Your agents", address: "portal.example" });
    expect(location.assign).toHaveBeenCalledTimes(1);
    const to = new URL(vi.mocked(location.assign).mock.calls[0]![0] as string);
    expect(to.origin + to.pathname).toBe(AIRLOCK);
    const hash = new URLSearchParams(to.hash.slice(1));
    expect([hash.get("who"), hash.get("xr"), hash.get("joined")]).toEqual(["agents", "1", "1"]);
    expect(hash.get("to")).toContain("world.example");
    expect(kept.get("nswp:stood-back:/w/")).toMatch(/^\d+$/);
  });
});

describe("the BitAgents row in an engine's world", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    vi.stubGlobal("window", { sessionStorage: store });
    vi.stubGlobal("location", { origin: "https://world.example", hostname: "world.example", pathname: "/w/", href: "https://world.example/w/", assign: vi.fn() });
    configure({ defaultAirlock: "https://portal.example/go/", defaultSigner: null, trustedClients: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null, trustedClients: null });
  });

  it("is the same row, told to the engine, which leaves with agents() for the client the page names", async () => {
    const { agentsRow } = await import("../src/engine-menu.js");
    const tell = vi.fn();
    const row = agentsRow(tell);
    expect([row.id, row.section, row.label]).toEqual(["agents", "travel", AGENTS_ROW.label]);
    expect(row.hidden?.()).toBe(false);
    void row.act();
    expect(tell).toHaveBeenCalledTimes(1);
    const engine = await import("../src/engine.js");
    expect(engine.agents(JSON.stringify({ immersive: true }))).toBe(true);
    await vi.waitFor(() => expect(location.assign).toHaveBeenCalledTimes(1));
    expect(new URLSearchParams(new URL(vi.mocked(location.assign).mock.calls[0]![0] as string).hash.slice(1)).get("who")).toBe("agents");
  });

  it("leads nowhere from an Airlock on a site the page doesn't name", async () => {
    (window.sessionStorage as Storage).setItem("nswp:return-airlock", "https://elsewhere.example/go/");
    const { agentsRow } = await import("../src/engine-menu.js");
    expect(agentsRow(() => {}).hidden?.()).toBe(true);
    const engine = await import("../src/engine.js");
    expect(engine.agents()).toBe(false);
    expect(location.assign).not.toHaveBeenCalled();
  });
});
