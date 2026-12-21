import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arrival, configure } from "../src/index.js";

// Signing in is the same however a visitor came (protocol/10-identity.md, "One sign-in"): someone who opened a
// world's address themselves is offered the signer the world names, and someone a client brought is offered
// their client's, whatever the world would have liked.
describe("where a visitor signs in, by how they came", () => {
  let kept: Map<string, string>;
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => void kept.set(k, v),
        removeItem: (k: string) => void kept.delete(k),
      },
    });
    configure({ defaultSigner: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null, trustedClients: null });
  });

  it("offers nobody a signer where the world names none", () => {
    expect(arrival.signer()).toBeUndefined();
  });

  it("offers the world's own to someone no client brought", () => {
    configure({ defaultSigner: "https://signin.example/" });
    expect(arrival.signer()).toBe("https://signin.example/");
  });

  // A client the page names (`trustedClients`): an arrival's word for where to sign in is believed only from one
  // (protocol/03-arrival.md, "What a page believes of an arrival"; signer-place.test.ts has the rest).
  it("keeps to their client's word for someone a client brought, where the page names that client", () => {
    configure({ defaultSigner: "https://signin.example/", trustedClients: ["https://client.example", "https://theirs.example"] });
    kept.set("nswp:return-airlock", "https://client.example/go/");
    kept.set("nswp:signer", "https://theirs.example/");
    expect(arrival.signer()).toBe("https://theirs.example/");
  });

  it("gives a client that named none its own way, not the world's, where the page names that client", () => {
    configure({ defaultSigner: "https://signin.example/", trustedClients: ["https://client.example"] });
    kept.set("nswp:return-airlock", "https://client.example/go/");
    expect(arrival.signer()).toBeUndefined();
  });

  it("from a client the page doesn't name, offers the world's own, whatever the arrival said", () => {
    configure({ defaultSigner: "https://signin.example/" });
    kept.set("nswp:return-airlock", "https://client.example/go/");
    kept.set("nswp:signer", "https://theirs.example/");
    expect(arrival.signer()).toBe("https://signin.example/");
  });

  it("takes only an https address, and none at all when told so", () => {
    expect(() => configure({ defaultSigner: "http://signin.example/" })).toThrow();
    expect(() => configure({ defaultSigner: "javascript:alert(1)" })).toThrow();
    configure({ defaultSigner: "https://signin.example/" });
    configure({ defaultSigner: "" });
    expect(arrival.signer()).toBeUndefined();
  });

  it("still offers the world's own where the browser keeps nothing for the tab", () => {
    vi.stubGlobal("window", {
      get sessionStorage(): Storage {
        throw new Error("blocked");
      },
    });
    configure({ defaultSigner: "https://signin.example/" });
    expect(arrival.signer()).toBe("https://signin.example/");
  });
});

describe("when the hidden signer fails to answer", () => {
  const origin = "https://signin.example";
  const at = { signer: origin + "/signer/", window: origin + "/connect/" };
  const load = vi.fn(), send = vi.fn();
  let receive: (event: Partial<MessageEvent>) => void;
  const source = { postMessage: send } as unknown as Window;
  beforeEach(() => {
    vi.useFakeTimers();
    load.mockClear();
    send.mockClear();
    const frame = {
      style: {}, contentWindow: source, addEventListener() {}, setAttribute() {}, remove() {},
      set src(url: string) { load(url); },
    };
    vi.stubGlobal("document", { createElement: () => frame, body: { append() {} } });
    vi.stubGlobal("window", { parent: null });
    vi.stubGlobal("location", { origin: "https://world.example", search: "", pathname: "/" });
    vi.stubGlobal("addEventListener", (name: string, handler: typeof receive) => {
      if (name === "message") receive = handler;
    });
    vi.stubGlobal("removeEventListener", vi.fn());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps one automatic reload by default and never loops", async () => {
    const { createWorldSigner } = await import("../src/signer.js");
    const s = createWorldSigner({ at });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(load.mock.calls).toEqual([[at.signer], [at.signer]]);
    expect(s.unanswered).toBe(false);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.unanswered).toBe(true);
    expect(load).toHaveBeenCalledTimes(2);
    s.dispose();
  });

  it("re-asks in place, accepts a late reply from the same signer and leaves the frame intact", async () => {
    const { createWorldSigner } = await import("../src/signer.js");
    const s = createWorldSigner({ at, retry: "in-place" });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.unanswered).toBe(true);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ t: "state" }), origin);
    const data = { nswp: "nswp-signer", v: 1, t: "state", id: send.mock.calls[0][0].id, unlocked: false };
    receive({ source, origin: "https://elsewhere.example", data });
    expect(s.unanswered).toBe(true);
    receive({ source, origin, data });
    expect(s.state).toBe("locked");
    expect(s.unanswered).toBe(false);
    expect(s.retry()).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
    s.dispose();
  });

  it("only reloads on a press in real-time mode, including after another timeout", async () => {
    const { createWorldSigner } = await import("../src/signer.js");
    const s = createWorldSigner({ at, retry: "in-place" });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(load).toHaveBeenCalledTimes(1);
    expect(s.retry()).toBe(true);
    expect(s.asking).toBe(true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(load.mock.calls).toEqual([[at.signer], [at.signer]]);
    expect(s.unanswered).toBe(true);
    expect(s.asking).toBe(false);
    s.dispose();
  });
});
