import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configure } from "../src/index.js";
import { agentsAction, agentsNote, AGENTS_ROW } from "../src/ui/agents-row.js";
import { createLentTab } from "../src/ui/lent-tab.js";
import { createControls } from "../src/ui/model.js";

// The menu's BitAgents row in every world (docs/plans/agents-panel-in-every-worlds-vr.md): a window over this world where
// the browser shows one in the headset, else the tab their client lent, else their client's room with `who=agents` and
// back, this tab marked so they come back where they stood (stay.ts).
const said = (row: { label: string | (() => string) }) => (typeof row.label === "function" ? row.label() : row.label);
const inBitBrowser = () => vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
const lentTab = (id: string) => ({ id, label: "BitAgents", rows: [{ id: "a", label: "Ada", kind: "button" as const }] });

describe("the BitAgents row: opens in your room", () => {
  let kept: Map<string, string>;
  const AIRLOCK = "https://portal.example/go/";
  const store = () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("window", { sessionStorage: store(), open: vi.fn(() => null) });
    vi.stubGlobal("sessionStorage", store());
    vi.stubGlobal("location", { origin: "https://world.example", hostname: "world.example", pathname: "/w/", href: "https://world.example/w/", assign: vi.fn() });
    configure({ defaultAirlock: AIRLOCK, defaultSigner: null, trustedClients: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null, trustedClients: null });
  });
  const shown = (row: { hidden?: () => boolean }) => !row.hidden?.();

  it("is the one button of the BitAgents tab, whose line says where it leads, in the owner's words", () => {
    const row = agentsAction(createControls({ title: "A world" }));
    expect([row.id, row.section, said(row), row.short]).toEqual(["agents", "agents", "Open BitAgents", "BitAgents"]);
    expect(agentsNote()).toBe("BitAgents opens in your room. Its way back brings you here, where you stand.");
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
    expect(window.open).not.toHaveBeenCalled();
  });

  it("where the browser shows windows in the headset: opens the client's own page over this world, from the press, and nobody leaves", () => {
    inBitBrowser();
    const controls = createControls({ title: "A world" });
    const say = vi.spyOn(controls, "say");
    const leaving = vi.fn(() => ({}));
    const row = agentsAction(controls, leaving);
    expect([said(row), agentsNote()]).toEqual([AGENTS_ROW.label, "Opens here, and you stay in this world."]);
    void row.act();
    // Before anything is waited for: a browser lets a window open only from the press.
    expect(vi.mocked(window.open).mock.calls).toEqual([["https://portal.example/agents/", "_blank", "noopener"]]);
    expect(say.mock.calls).toEqual([["BitAgents is opening."]]);
    expect(leaving).not.toHaveBeenCalled();
    expect(location.assign).not.toHaveBeenCalled();
    expect(kept.size).toBe(0);
  });

  it("no window either for a client on a site the page doesn't name", () => {
    inBitBrowser();
    kept.set("nswp:return-airlock", "https://elsewhere.example/go/");
    const row = agentsAction(createControls({ title: "A world" }));
    expect(shown(row)).toBe(false);
    void row.act();
    expect(window.open).not.toHaveBeenCalled();
  });

  it("steps aside while their client lends its BitAgents tab, comes back after, and takes no other tab for it", () => {
    const controls = createControls({ title: "A world" });
    const row = agentsAction(controls);
    const lent = createLentTab(controls, () => {});
    lent.take(lentTab("music"));
    expect(shown(row)).toBe(true);
    lent.take(lentTab("agents"));
    expect(shown(row)).toBe(false);
    lent.take(null);
    expect(shown(row)).toBe(true);
  });

  it("stays beside a lent tab where it opens a window: the window is the whole of BitAgents", () => {
    inBitBrowser();
    const controls = createControls({ title: "A world" });
    createLentTab(controls, () => {}).take(lentTab("agents"));
    expect(shown(agentsAction(controls))).toBe(true);
  });
});

describe("the BitAgents row in an engine's world", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    vi.stubGlobal("window", { sessionStorage: store, open: vi.fn(() => null) });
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
    const row = agentsRow(createControls({ title: "A world" }), tell);
    expect([row.id, row.section, said(row)]).toEqual(["agents", "agents", AGENTS_ROW.label]);
    expect(row.hidden?.()).toBe(false);
    void row.act();
    expect(tell).toHaveBeenCalledTimes(1);
    const engine = await import("../src/engine.js");
    expect(engine.agents(JSON.stringify({ immersive: true }))).toBe(true);
    await vi.waitFor(() => expect(location.assign).toHaveBeenCalledTimes(1));
    expect(new URLSearchParams(new URL(vi.mocked(location.assign).mock.calls[0]![0] as string).hash.slice(1)).get("who")).toBe("agents");
  });

  it("opens over the world by itself where the browser shows windows: the engine is told nothing", async () => {
    inBitBrowser();
    const { agentsRow } = await import("../src/engine-menu.js");
    const tell = vi.fn();
    const row = agentsRow(createControls({ title: "A world" }), tell);
    expect([said(row), agentsNote()]).toEqual([AGENTS_ROW.label, "Opens here, and you stay in this world."]);
    void row.act();
    expect(vi.mocked(window.open).mock.calls).toEqual([["https://portal.example/agents/", "_blank", "noopener"]]);
    expect(tell).not.toHaveBeenCalled();
  });

  it("steps aside in an engine's menu too while the tab is lent", async () => {
    const { agentsRow } = await import("../src/engine-menu.js");
    const controls = createControls({ title: "A world" });
    createLentTab(controls, () => {}).take(lentTab("agents"));
    expect(agentsRow(controls, () => {}).hidden?.()).toBe(true);
  });

  it("leads nowhere from an Airlock on a site the page doesn't name", async () => {
    (window.sessionStorage as Storage).setItem("nswp:return-airlock", "https://elsewhere.example/go/");
    const { agentsRow } = await import("../src/engine-menu.js");
    expect(agentsRow(createControls({ title: "A world" }), () => {}).hidden?.()).toBe(true);
    const engine = await import("../src/engine.js");
    expect(engine.agents()).toBe(false);
    expect(location.assign).not.toHaveBeenCalled();
  });
});
