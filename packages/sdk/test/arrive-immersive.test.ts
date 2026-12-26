/**
 * `arriveImmersive` (arrive.ts; docs/backlog/arrive-immersive-at-once.md): a world calls it first thing, and a headset
 * session carried from the site before is asked for the moment the browser grants it, not seconds later when the
 * world's view is set up. `takeArrival` hands it to the view (`addViewControls`), once.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** An address's `#nswp=` arrival (protocol/03-arrival.md), with what it says. */
const arrival = (body: object) => `#nswp=${Buffer.from(JSON.stringify(body)).toString("base64url")}`;

/** A browser with a headset: its `sessiongranted`, and a session for each ask, counted. `refuse`: that many asks refused. */
const headset = (refuse: boolean | number = false, hash = "") => {
  let refusing = refuse === true ? Infinity : Number(refuse);
  const xr = new EventTarget() as EventTarget & { requestSession: ReturnType<typeof vi.fn> };
  const sessions: EventTarget[] = [];
  xr.requestSession = vi.fn(async (mode: string, init: unknown) => {
    if (refusing-- > 0) throw Object.assign(new Error("no"), { name: "SecurityError" });
    const s = Object.assign(new EventTarget(), { mode, init });
    sessions.push(s);
    return s;
  });
  vi.stubGlobal("navigator", { xr, userAgent: "a headset" });
  vi.stubGlobal("location", { hostname: "world.test", hash });
  return { xr, sessions, grant: () => xr.dispatchEvent(new Event("sessiongranted")) };
};

describe("arriving in a headset at once", () => {
  it("asks the moment the browser grants it, before any view exists, and the view takes that session", async () => {
    const h = headset();
    const { arriveImmersive, takeArrival, arrivalTimes, ARRIVE_SESSION_INIT } = await import("../src/arrive.js");
    arriveImmersive({ title: "A world" });
    expect(h.xr.requestSession).not.toHaveBeenCalled();
    h.grant();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
    expect(h.xr.requestSession).toHaveBeenCalledWith("immersive-vr", ARRIVE_SESSION_INIT);
    const held = takeArrival();
    expect(held).not.toBeNull();
    expect(await held).toBe(h.sessions[0]);
    // Taken once: the view never gets it twice, and nothing asks again.
    expect(takeArrival()).toBeNull();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
    const t = arrivalTimes();
    expect(t.called).not.toBeNull();
    expect(t.asked! >= t.called!).toBe(true);
    expect(t.given).not.toBeNull();
    expect(t.taken).not.toBeNull();
  });

  it("asks at once when the grant came before it was called", async () => {
    const h = headset();
    const { arriveImmersive } = await import("../src/arrive.js");
    h.grant();
    expect(h.xr.requestSession).not.toHaveBeenCalled();
    arriveImmersive();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
  });

  it("leaves a later grant on the page (a sign-in window closed) to the world's own way in, and asks once however called", async () => {
    const h = headset();
    const { arriveImmersive } = await import("../src/arrive.js");
    arriveImmersive();
    arriveImmersive();
    h.grant();
    h.grant();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
  });

  it("asks nothing with no grant, or with no headset, and gives the view nothing to take", async () => {
    headset();
    const { arriveImmersive, takeArrival } = await import("../src/arrive.js");
    arriveImmersive();
    expect(takeArrival()).toBeNull();
    vi.resetModules();
    vi.stubGlobal("navigator", { userAgent: "a desk" });
    const again = await import("../src/arrive.js");
    expect(() => again.arriveImmersive()).not.toThrow();
    expect(again.takeArrival()).toBeNull();
  });

  it("gives the view null where the browser refused, so it offers the way in as before", async () => {
    const h = headset(true);
    const { arriveImmersive, takeArrival } = await import("../src/arrive.js");
    arriveImmersive();
    h.grant();
    expect(await takeArrival()).toBeNull();
  });

  it("gives the view null for a session that ended before it was taken", async () => {
    const h = headset();
    const { arriveImmersive, takeArrival } = await import("../src/arrive.js");
    arriveImmersive();
    h.grant();
    await Promise.resolve();
    await Promise.resolve();
    h.sessions[0]!.dispatchEvent(new Event("end"));
    expect(await takeArrival()).toBeNull();
  });

  it("asks at once on an arrival that says they left a headset session, with no grant (BitBrowser grants that ask)", async () => {
    const h = headset(false, arrival({ v: "nswp/arrival/0.3", immersive: true, entry: "main" }));
    const { arriveImmersive, takeArrival, arrivalTimes } = await import("../src/arrive.js");
    arriveImmersive();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
    expect(arrivalTimes().why).toBe("arrival");
    // The grant, if one comes too, asks nothing more.
    h.grant();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
    expect(await takeArrival()).toBe(h.sessions[0]);
  });

  it("asks at once where the world says its own arrival came from a headset (immersive: true), as on a #nswp= arrival", async () => {
    // BitPortal's /walk/ (`#…&xr=1`) and /go/ (the Airlock's own fragment): no `#nswp=` at all.
    const h = headset(false, "#to=main&xr=1");
    const { arriveImmersive, takeArrival, arrivalTimes } = await import("../src/arrive.js");
    arriveImmersive({ immersive: true });
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
    expect(h.xr.requestSession).toHaveBeenCalledWith("immersive-vr", expect.objectContaining({ optionalFeatures: ["local-floor", "hand-tracking"] }));
    expect(arrivalTimes().why).toBe("arrival");
    h.grant();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
    expect(await takeArrival()).toBe(h.sessions[0]);

    // Refused (a browser that wants a grant): asked again at the grant, as on a #nswp= arrival.
    vi.resetModules();
    const r = headset(1, "#xr=1");
    const refused = await import("../src/arrive.js");
    refused.arriveImmersive({ immersive: true });
    await new Promise((done) => setTimeout(done, 0));
    expect(refused.arrivalTimes().asked).toBeNull();
    r.grant();
    expect(r.xr.requestSession).toHaveBeenCalledTimes(2);
    expect(refused.arrivalTimes().why).toBe("grant");
    expect(await refused.takeArrival()).toBe(r.sessions[0]);

    // Left out, or false: only #nswp= is read. false doesn't stop a #nswp= arrival that says immersive.
    for (const immersive of [undefined, false]) {
      vi.resetModules();
      const n = headset(false, "#xr=1");
      (await import("../src/arrive.js")).arriveImmersive({ immersive });
      expect(n.xr.requestSession).not.toHaveBeenCalled();
    }
    vi.resetModules();
    const said = headset(false, arrival({ v: "nswp/arrival/0.3", immersive: true }));
    (await import("../src/arrive.js")).arriveImmersive({ immersive: false });
    expect(said.xr.requestSession).toHaveBeenCalledTimes(1);

    // With no headset, nothing.
    vi.resetModules();
    vi.stubGlobal("navigator", { userAgent: "a phone" });
    vi.stubGlobal("location", { hostname: "world.test", hash: "#xr=1" });
    const none = await import("../src/arrive.js");
    none.arriveImmersive({ immersive: true });
    expect(none.arrivalTimes().asked).toBeNull();
    expect(none.takeArrival()).toBeNull();
  });

  it("asks nothing on an arrival that doesn't say so, or isn't an arrival", async () => {
    for (const hash of [arrival({ v: "nswp/arrival/0.3", entry: "main" }), arrival({ v: "nswp/arrival/0.3", immersive: "yes" }), arrival({ immersive: true }), "#nswp=not-json", `#nswp=${"A".repeat(16 * 1024 + 4)}`, "#immersive=1"]) {
      vi.resetModules();
      const h = headset(false, hash);
      const { arriveImmersive } = await import("../src/arrive.js");
      arriveImmersive();
      expect(h.xr.requestSession, hash.slice(0, 40)).not.toHaveBeenCalled();
    }
  });

  it("asks again at the grant where the arrival's ask was refused (a browser that wants a grant), unless the view took over", async () => {
    const h = headset(1, arrival({ v: "nswp/arrival/0.3", immersive: true }));
    const { arriveImmersive, takeArrival, arrivalTimes } = await import("../src/arrive.js");
    arriveImmersive();
    await new Promise((r) => setTimeout(r, 0));
    expect(arrivalTimes().asked).toBeNull();
    h.grant();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(2);
    expect(arrivalTimes().why).toBe("grant");
    expect(await takeArrival()).toBe(h.sessions[0]);

    // A grant heard while the arrival's ask was still out is asked on once that is refused.
    vi.resetModules();
    const g = headset(1, arrival({ v: "nswp/arrival/0.3", immersive: true }));
    const late = await import("../src/arrive.js");
    late.arriveImmersive();
    g.grant();
    expect(g.xr.requestSession).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 0));
    expect(g.xr.requestSession).toHaveBeenCalledTimes(2);

    // Taken by the view first: the view offers the way in, and answers a grant itself.
    vi.resetModules();
    const v = headset(1, arrival({ v: "nswp/arrival/0.3", immersive: true }));
    const viewed = await import("../src/arrive.js");
    viewed.arriveImmersive();
    expect(await viewed.takeArrival()).toBeNull();
    v.grant();
    expect(v.xr.requestSession).toHaveBeenCalledTimes(1);
  });

  it("hears a grant the page's early listener heard before the kit loaded (nswpGranted)", async () => {
    const h = headset();
    vi.stubGlobal("nswpGranted", 1);
    const { arriveImmersive } = await import("../src/arrive.js");
    arriveImmersive();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
    vi.resetModules();
    const none = headset();
    vi.stubGlobal("nswpGranted", "1");
    (await import("../src/arrive.js")).arriveImmersive();
    expect(none.xr.requestSession).not.toHaveBeenCalled();
  });

  it("gives the early listener the same in its own file and in the docs, and our worlds' pages load it first", () => {
    const file = readFileSync(new URL("../assets/early.js", import.meta.url), "utf8").trim().split("\n").at(-1)!;
    const docs = readFileSync(new URL("../../../docs/controls-kit.md", import.meta.url), "utf8");
    const block = /<!-- early listener -->\n *```html\n *<script>\n((?: {6}.*\n)+) *<\/script>/.exec(docs)?.[1];
    expect(block?.trim().split("\n").at(-1)?.trim()).toBe(file);
    // A plain script, before any module: nothing it says needs anything of the kit's.
    expect(file).toContain("window.nswpGranted = (window.nswpGranted || 0) + 1");
    const build = readFileSync(new URL("../../../scripts/build-sites.mjs", import.meta.url), "utf8");
    expect(build).toMatch(/<meta charset="utf-8">\n<script src="\.\/early\.js"><\/script>\n/);
  });

  it("tells three of the controllers a session taken over has already, once, and of none where it has none", async () => {
    const { sayInputSources } = await import("../src/arrive.js");
    const left = { handedness: "left" } as XRInputSource;
    const right = { handedness: "right" } as XRInputSource;
    const session = Object.assign(new EventTarget(), { inputSources: [left, right] }) as unknown as XRSession;
    const heard: { added: XRInputSource[]; removed: XRInputSource[] }[] = [];
    session.addEventListener("inputsourceschange", (e) => void heard.push(e as unknown as (typeof heard)[number]));
    sayInputSources(session);
    expect(heard.map((e) => [e.added, e.removed])).toEqual([[[left, right], []]]);
    const bare = Object.assign(new EventTarget(), { inputSources: [] }) as unknown as XRSession;
    const none = vi.fn();
    bare.addEventListener("inputsourceschange", none);
    sayInputSources(bare);
    expect(none).not.toHaveBeenCalled();
    // What the session said itself while three took it over, three heard: only the others are said.
    heard.length = 0;
    sayInputSources(session, [left]);
    expect(heard.map((e) => e.added)).toEqual([[right]]);
    heard.length = 0;
    sayInputSources(session, [left, right]);
    expect(heard).toEqual([]);
    // Right after three takes the session, on every way in: the held session, a carried one, and Enter VR.
    const three = readFileSync(new URL("../src/three.ts", import.meta.url), "utf8");
    expect(three).toMatch(/session\.addEventListener\("inputsourceschange", hear\);\n    try \{\n      await d\.renderer\.xr\.setSession\(session\);\n    \} finally \{\n      session\.removeEventListener\("inputsourceschange", hear\);\n    \}\n    sayInputSources\(session, heard\);/);
    expect(three.match(/xr\.setSession\(/g)).toHaveLength(1);
  });

  it("is light, and the view takes the held session over before it listens for the grant itself", async () => {
    const src = readFileSync(new URL("../src/arrive.ts", import.meta.url), "utf8");
    // No three.js, and none of the world's kit: it runs before the rest of a world's code is read.
    const from = (text: string) => [...text.matchAll(/^(?:import|export) .* from "(.*)";$/gm)].map((m) => m[1]);
    expect(from(src)).toEqual(["./ui/theme.js", "./ui/headset.js", "./stars.js", "./crossing-sign.js", "./reduced-motion.js"]);
    expect(from(readFileSync(new URL("../src/stars.ts", import.meta.url), "utf8"))).toEqual(["./hyperspace.js", "./hyperspace.js"]);
    expect(from(readFileSync(new URL("../src/crossing-sign.ts", import.meta.url), "utf8"))).toEqual(["./menu-drawing.js", "./wrap-whole.js"]);
    expect(readFileSync(new URL("../src/crossing-sign.ts", import.meta.url), "utf8")).toContain('import type { Measure } from "./menu-drawing.js"');
    for (const own of ["hyperspace", "reduced-motion"]) expect(from(readFileSync(new URL(`../src/${own}.ts`, import.meta.url), "utf8")), own).toEqual([]);
    const three = readFileSync(new URL("../src/three.ts", import.meta.url), "utf8");
    const take = three.indexOf("const arriving = takeArrival();");
    expect(take).toBeGreaterThan(0);
    expect(take).toBeLessThan(three.indexOf("whenSessionGranted((again) => void enter(!again));"));
    // The view asks with what the arrival asks with: the kit's own features and any the world added.
    expect(three).toContain("const init = () => sessionInit();");
    expect(three).toContain("if (supported && d.arrived && !presenting() && !arriving) {");
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, string> };
    expect(pkg.exports["./arrive"]).toBe("./src/arrive.ts");
  });
});

describe("a world's own session features (sessionFeatures)", () => {
  it("asks the arrival's session for the world's features too, optional, each once, and the kit's own first", async () => {
    const h = headset();
    const { arriveImmersive, sessionFeatures, sessionInit, ARRIVE_SESSION_INIT } = await import("../src/arrive.js");
    sessionFeatures("layers", "local-floor");
    arriveImmersive({ features: ["layers", "depth-sensing"] });
    h.grant();
    expect(h.xr.requestSession).toHaveBeenCalledTimes(1);
    expect(h.xr.requestSession).toHaveBeenCalledWith("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking", "layers", "depth-sensing"] });
    expect(sessionInit()).toEqual({ optionalFeatures: ["local-floor", "hand-tracking", "layers", "depth-sensing"] });
    // Never required: a browser without one still gives the session. The kit's own list is left as it was.
    expect(sessionInit().requiredFeatures).toBeUndefined();
    expect(ARRIVE_SESSION_INIT).toEqual({ optionalFeatures: ["local-floor", "hand-tracking"] });
  });

  it("asks only the kit's own with none added, and ignores names that aren't names", async () => {
    headset();
    const { sessionFeatures, sessionInit, ARRIVE_SESSION_INIT } = await import("../src/arrive.js");
    expect(sessionInit()).toEqual(ARRIVE_SESSION_INIT);
    sessionFeatures("", undefined as unknown as string, 3 as unknown as string);
    expect(sessionInit()).toEqual(ARRIVE_SESSION_INIT);
  });
});
