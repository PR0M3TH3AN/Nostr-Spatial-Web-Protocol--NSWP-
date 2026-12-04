import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configure, portal } from "../src/index.js";
import { figureAction, identityAction, identityHost, identitySection } from "../src/ui/identity.js";
import { createControls } from "../src/ui/model.js";
import { whoRows } from "../src/engine-menu.js";

// Who the visitor is and how they look are offered only towards a client on a site the page names (protocol/03-arrival.md,
// "What a page believes of an arrival"). Any Airlock may still be their way home. The Three.js menu's rows, the engine
// menu's, and the calls behind them.
describe("who you are and how you look, only towards a site the page names", () => {
  let kept: Map<string, string>;
  const AIRLOCK = "https://portal.example/go/";
  const STRANGE = "https://elsewhere.example/go/";
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
    vi.stubGlobal("location", { origin: "https://world.example", hostname: "world.example", href: "https://world.example/", assign: vi.fn() });
    configure({ defaultAirlock: AIRLOCK, defaultSigner: null, trustedClients: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null, trustedClients: null });
  });
  const from = (airlock: string) => kept.set("nswp:return-airlock", airlock);
  const shown = (row: { hidden?: boolean | (() => boolean) }) => !(typeof row.hidden === "function" ? row.hidden() : !!row.hidden);

  it("towards the page's own home client: offered, and its host said", () => {
    expect(identityHost()).toBe("portal.example");
    const c = createControls({ title: "A world" });
    expect([shown(figureAction(c)), shown(identityAction(c))]).toEqual([true, true]);
    expect(whoRows(() => {}).map(shown)).toEqual([true, true]);
    expect(String((identitySection().note as () => string)())).toContain("portal.example");
  });

  it("from an Airlock on a site the page doesn't name: no Look row and no Sign in row, in either menu, and no host said", () => {
    from(STRANGE);
    expect(identityHost()).toBeNull();
    const c = createControls({ title: "A world" });
    expect([shown(figureAction(c)), shown(identityAction(c))]).toEqual([false, false]);
    expect(whoRows(() => {}).map(shown)).toEqual([false, false]);
    expect((identitySection().note as () => string)()).toBe("");
    // It is still the way home.
    expect(portal.airlockFor()).toBe(STRANGE);
  });

  it("from it, the calls leave for nothing: portal.ask, and the engine's signIn and changeLook", async () => {
    from(STRANGE);
    expect(await portal.ask("look")).toBe(false);
    expect(await portal.ask("identity")).toBe(false);
    const engine = await import("../src/engine.js");
    expect([engine.signIn(), engine.changeLook()]).toEqual([false, false]);
    expect(location.assign).not.toHaveBeenCalled();
  });

  it("the same site, named by the page in trustedClients: offered", () => {
    from(STRANGE);
    configure({ trustedClients: [STRANGE] });
    expect(identityHost()).toBe("elsewhere.example");
    expect(whoRows(() => {}).map(shown)).toEqual([true, true]);
  });
});
