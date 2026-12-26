import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanMenuWorld } from "@nswp/core";
import { configure } from "../src/index.js";
import { describeWorld } from "../src/menu-above.js";
import { agentsAction } from "../src/ui/agents-row.js";
import { figureAction, identityAction } from "../src/ui/identity.js";
import { createLentTab, LENT } from "../src/ui/lent-tab.js";
import { createControls } from "../src/ui/model.js";

// The menu's BitAgents tab in every world (docs/backlog/bitagents-tab-in-every-world.md), and the button in it: a window over this world where
// the browser shows one in the headset, else the tab their client lent, else their client's room with `who=agents` and
// back, this tab marked so they come back where they stood (stay.ts).
const read = (t: string | (() => string) | undefined) => (typeof t === "function" ? t() : t);
const said = (row: { label: string | (() => string); detail?: string | (() => string) }) => [read(row.label), read(row.detail)];
const OPENS = ["Open BitAgents", "Opens here. You stay in this world."];
const LEAVES = ["Go to your agents", "They open in your room. Its way back brings you here, where you stand."];
const inBitBrowser = () => vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
const lentTab = (id: string) => ({ id, label: "BitAgents", rows: [{ id: "a", label: "Ada", kind: "button" as const }] });

describe("the BitAgents tab, and its button", () => {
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

  it("is a tab of its own right after Travel, whenever it was added, with one large button that says where it leads", () => {
    const controls = createControls({ title: "A world" });
    controls.addSection({ id: "world-settings", label: "World Settings" });
    controls.add({ id: "sky", section: "world-settings", label: "Sky", act: () => {} });
    controls.add({ id: "mic", section: "room", label: "Microphone", act: () => {} });
    controls.add({ id: "door", section: "travel", label: "The Grove", act: () => {} });
    const row = agentsAction(controls);
    controls.add(row);
    const { sections } = controls.view();
    // Display is there in every world, for its note.
    expect(sections.map((s) => s.label)).toEqual(["Travel", "BitAgents", "Room", "Display", "World Settings"]);
    expect(sections[0]!.items.map((i) => i.id)).toEqual(["door"]);
    expect(sections[1]).toMatchObject({ id: "agents", icon: "chat", items: [{ id: "agents", label: LEAVES[0], detail: LEAVES[1], tone: "primary", short: "BitAgents" }] });
    expect(shown(row)).toBe(true);
  });

  it("holds the kit's own fixed words and the way there, and nothing else: no card, no note, no computer or session", () => {
    for (const windows of [false, true]) {
      if (windows) inBitBrowser();
      const controls = createControls({ title: "A world" });
      controls.add(agentsAction(controls));
      const { items, note, card, said: from } = controls.view().sections.find((s) => s.id === "agents")!;
      expect([note, card ?? null, from ?? null, items.length]).toEqual(["", null, null, 1]);
      const { label, detail, short, value, picture } = items[0]! as unknown as Record<string, unknown>;
      expect([label, detail, short, value || null, picture ?? null]).toEqual([...(windows ? OPENS : LEAVES), "BitAgents", null, null]);
    }
  });

  it("is no tab at all with nobody's agents to open", () => {
    kept.set("nswp:return-airlock", "https://elsewhere.example/go/");
    const controls = createControls({ title: "A world" });
    controls.add(agentsAction(controls));
    expect(controls.view().sections.map((s) => s.id)).not.toContain("agents");
  });

  it("is never said upward to a client, which has its own; and a client takes no such tab from a world", () => {
    const controls = createControls({ title: "A world" });
    controls.add({ id: "door", section: "travel", label: "The Grove", act: () => {} }, agentsAction(controls));
    const up = describeWorld(controls.view());
    expect((up.sections as { id: string }[]).map((s) => s.id)).toEqual(["travel"]);
    expect(JSON.stringify(up)).not.toMatch(/agents/i);
    // A world that says one all the same, its own words under BitAgents' name: left out whole. Another tab of its own is kept.
    const fake = { title: "A world", sections: ["agents", "loadout"].map((id) => ({ id, label: "Mine", rows: [{ id: `${id}-1`, label: "Press me", kind: "button" }] })) };
    expect(cleanMenuWorld(fake)!.sections.map((s) => s.id)).toEqual(["loadout"]);
    expect(cleanMenuWorld(fake, { own: true })!.sections.map((s) => s.id)).toEqual(["agents", "loadout"]);
  });

  it("is offered only towards a client on a site the page names", () => {
    kept.set("nswp:return-airlock", "https://elsewhere.example/go/");
    expect(shown(agentsAction(createControls({ title: "A world" })))).toBe(false);
  });

  it("marks this tab for Who you are and Change how you look too; where they stayed after all, the mark goes, unless the page may still come", async () => {
    const MARK = "nswp:stood-back:/w/";
    const { portal } = await import("../src/index.js");
    for (const [name, make] of [["identity", identityAction], ["figure", figureAction], ["agents", agentsAction]] as const) {
      const ask = vi.spyOn(portal, "ask");
      for (const [why, stays] of [["failed", false], ["unanswered", true]] as const) {
        kept.clear();
        let marked = false;
        ask.mockImplementation(async (_what, o) => ((marked = kept.has(MARK)), o?.stayed?.(why), true));
        await make(createControls({ title: "A world" })).act();
        expect([name, why, marked, kept.has(MARK)]).toEqual([name, why, true, stays]);
      }
      ask.mockRestore();
    }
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
    expect(said(row)).toEqual(OPENS);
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

  it("the lent one stands in its place, beside Travel, and never two of the name, in BitBrowser either", () => {
    for (const windows of [false, true]) {
      if (windows) inBitBrowser();
      const controls = createControls({ title: "A world" });
      controls.add({ id: "door", section: "travel", label: "The Grove", act: () => {} }, { id: "help-1", section: "help", label: "How to walk", act: () => {} }, agentsAction(controls));
      createLentTab(controls, () => {}).take(lentTab("agents"));
      expect(controls.view().sections.map((s) => [s.id, s.label])).toEqual([["travel", "Travel"], [`${LENT}agents`, "BitAgents"], ["look", "Display"], ["help", "Help"]]);
    }
  });
});

describe("the BitAgents button in an engine's world", () => {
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
    expect([row.id, row.section, said(row)]).toEqual(["agents", "agents", LEAVES]);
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
    expect(said(row)).toEqual(OPENS);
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
