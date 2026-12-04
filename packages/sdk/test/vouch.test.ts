import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildRoomPass, finalizeEvent, getPublicKey, MENU_LIMITS, MENU_VOUCH_WAIT_MS, readMenuWordDown, readMenuWordUp } from "@nswp/core";

// Each test is a page load of its own: what a page asked about, and was told, lasts for its load (ui/identity.ts).
let configure: typeof import("../src/index.js").configure;
let portAbove: typeof import("../src/menu-above.js").portAbove;
let hereAs: typeof import("../src/ui/identity.js").hereAs;
let onHereAs: typeof import("../src/ui/identity.js").onHereAs;
let whoSettled: typeof import("../src/ui/identity.js").whoSettled;
let createControls: typeof import("../src/ui/model.js").createControls;
let portBelow: typeof import("../src/ui/port-below.js").portBelow;

// A pass the client vouches for (protocol/02-doors.md, "A pass the client vouches for"): a world that holds a checked
// pass asks the client above (`vouch`, the pass event only), and believes it while the client's answer (`vouched`) is
// yes, from a site the page names, for that very pass. Held in memory, for the page load.
const WORLD = "https://world.example";
const CLIENT = "https://portal.example";
const key = (n: number) => new Uint8Array(32).fill(n);
const now = () => Math.floor(Date.now() / 1000);
const passFor = (by: Uint8Array, origin = WORLD) => finalizeEvent(buildRoomPass({ session: getPublicKey(key(9)), origin, name: "Someone", createdAt: now() }), by);

let kept: Map<string, string>;
beforeEach(async () => {
  vi.resetModules();
  ({ configure } = await import("../src/index.js"));
  ({ portAbove } = await import("../src/menu-above.js"));
  ({ hereAs, onHereAs, whoSettled } = await import("../src/ui/identity.js"));
  ({ createControls } = await import("../src/ui/model.js"));
  ({ portBelow } = await import("../src/ui/port-below.js"));
  const { resetSettings } = await import("../src/settings.js");
  vi.useFakeTimers();
  kept = new Map();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  vi.stubGlobal("window", { sessionStorage: store, addEventListener: () => {}, removeEventListener: () => {} });
  (globalThis as { localStorage?: unknown }).localStorage = store;
  vi.stubGlobal("location", { origin: WORLD, hostname: "world.example", href: `${WORLD}/` });
  resetSettings();
  configure({ defaultAirlock: `${CLIENT}/go/`, defaultSigner: null, trustedClients: null });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (globalThis as { localStorage?: unknown }).localStorage;
  configure({ defaultSigner: null, trustedClients: null });
});

describe("the two words", () => {
  it("a client reads `vouch` as the pass event only, within its limit; a world reads `vouched` as an id and yes or no", () => {
    const pass = passFor(key(7));
    expect(readMenuWordUp({ nswp: "menu", vouch: { pass } })).toEqual({ what: "vouch", pass });
    expect(readMenuWordUp({ nswp: "menu", vouch: { pass: { ...pass, id: "nope" } } })).toBeNull();
    expect(readMenuWordUp({ nswp: "menu", vouch: { pass: { ...pass, content: "x".repeat(MENU_LIMITS.vouchChars) } } })).toBeNull();
    expect(readMenuWordDown({ nswp: "menu", vouched: { id: pass.id, yes: true } })).toEqual({ what: "vouched", id: pass.id, yes: true });
    expect(readMenuWordDown({ nswp: "menu", vouched: { id: pass.id, yes: "yes" } })).toBeNull();
    // Each side's word, never the other's.
    expect(readMenuWordDown({ nswp: "menu", vouch: { pass } })).toBeNull();
    expect(readMenuWordUp({ nswp: "menu", vouched: { id: pass.id, yes: true } })).toBeNull();
  });
});

describe("a world asks its client, and believes the answer only from a site it names", () => {
  const world = (o: { pass?: ReturnType<typeof passFor> } = {}) => {
    const pass = o.pass ?? passFor(key(7));
    kept.set("nswp:pass", JSON.stringify({ pass, sessionKey: Buffer.from(key(9)).toString("hex") }));
    const said: Record<string, unknown>[] = [];
    let hear: ((word: unknown, origin?: string) => void) | null = null;
    portAbove(createControls({ title: "A world" }), { view: () => ({ w: 400, h: 800 }), above: { framed: () => true, sinceHere: () => 0, say: (w) => void said.push(w), hear: (fn) => void (hear = fn) } });
    const from = (word: unknown, origin = CLIENT) => hear?.({ nswp: "menu", ...(word as object) }, origin);
    return { pass, said, from, vouches: () => said.filter((w) => w.vouch) };
  };

  it("asks once its client has the menu, with the pass event and no session key; a guest until the answer", () => {
    const w = world();
    w.from({ has: true, v: 1, settings: {} });
    expect(w.vouches()).toEqual([{ vouch: { pass: w.pass } }]);
    expect(JSON.stringify(w.said)).not.toContain(Buffer.from(key(9)).toString("hex"));
    expect(hereAs()).toBeUndefined();
  });

  it("a yes from the client's site makes them who they are at once, and the room is told; a no takes it back", () => {
    const w = world();
    let told = 0;
    const stop = onHereAs(() => void told++);
    w.from({ has: true, v: 1, settings: {} });
    w.from({ vouched: { id: w.pass.id, yes: true } });
    expect(hereAs()?.pubkey).toBe(getPublicKey(key(7)));
    w.from({ vouched: { id: w.pass.id, yes: false } });
    expect(hereAs()).toBeUndefined();
    expect(told).toBe(2);
    stop();
  });

  it("a yes from a site the page doesn't name is ignored, and so is one for a pass it didn't ask about", () => {
    const w = world();
    w.from({ has: true, v: 1, settings: {} });
    w.from({ vouched: { id: w.pass.id, yes: true } }, "https://elsewhere.example");
    expect(hereAs()).toBeUndefined();
    w.from({ vouched: { id: "f".repeat(64), yes: true } });
    expect(hereAs()).toBeUndefined();
  });

  it("the client's menu going away takes it back", () => {
    const w = world();
    w.from({ has: true, v: 1, settings: {} });
    w.from({ vouched: { id: w.pass.id, yes: true } });
    w.from({ has: false });
    expect(hereAs()).toBeUndefined();
  });

  it("a room waits for the answer, up to MENU_VOUCH_WAIT_MS, then joins as a guest", async () => {
    const w = world();
    w.from({ has: true, v: 1, settings: {} });
    let settled = false;
    void whoSettled().then(() => void (settled = true));
    await vi.advanceTimersByTimeAsync(MENU_VOUCH_WAIT_MS - 50);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(settled).toBe(true);
    expect(hereAs()).toBeUndefined();
  });
});

describe("a client vouches only for its own visitor's pass, for that frame's own origin, and only so often", () => {
  const client = (visitor: string | null) => {
    const sent: Record<string, unknown>[] = [];
    const win = { postMessage: (word: Record<string, unknown>) => void sent.push(word) };
    const frame = { contentWindow: win, addEventListener: () => {}, removeEventListener: () => {}, focus: () => {} } as unknown as HTMLIFrameElement;
    let onMessage: (e: MessageEvent) => void = () => {};
    let current = visitor;
    const below = portBelow(frame, { controls: createControls({ title: "The client" }), origin: CLIENT, vouch: (p) => !!current && p.pubkey === current, hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} } });
    const from = (data: unknown) => onMessage({ data, origin: WORLD, source: win } as unknown as MessageEvent);
    from({ nswp: "here", at: "/", menu: 1 });
    const answers = () => sent.filter((w) => w.vouched).map((w) => w.vouched);
    return { below, from, answers, become: (v: string | null) => void (current = v) };
  };

  it("yes for its own visitor's pass for the frame's origin", () => {
    const c = client(getPublicKey(key(7)));
    const pass = passFor(key(7));
    c.from({ nswp: "menu", vouch: { pass } });
    expect(c.answers()).toEqual([{ id: pass.id, yes: true }]);
  });

  it("no for a pass of another key, and no for a pass made for another origin", () => {
    const c = client(getPublicKey(key(7)));
    const other = passFor(key(8));
    const elsewhere = passFor(key(7), "https://elsewhere.example");
    c.from({ nswp: "menu", vouch: { pass: other } });
    c.from({ nswp: "menu", vouch: { pass: elsewhere } });
    expect(c.answers()).toEqual([{ id: other.id, yes: false }, { id: elsewhere.id, yes: false }]);
  });

  it("one answer for each pass, and MENU_LIMITS.vouches a page load at most", () => {
    const c = client(getPublicKey(key(7)));
    const pass = passFor(key(7));
    c.from({ nswp: "menu", vouch: { pass } });
    c.from({ nswp: "menu", vouch: { pass } });
    for (let i = 0; i < 10; i++) c.from({ nswp: "menu", vouch: { pass: passFor(key(20 + i)) } });
    expect(c.answers()).toHaveLength(MENU_LIMITS.vouches);
  });

  it("takes a yes back when the visitor it presents changes (revouch)", () => {
    const c = client(getPublicKey(key(7)));
    const pass = passFor(key(7));
    c.from({ nswp: "menu", vouch: { pass } });
    c.become(null);
    c.below.revouch();
    expect(c.answers()).toEqual([{ id: pass.id, yes: true }, { id: pass.id, yes: false }]);
  });
});
