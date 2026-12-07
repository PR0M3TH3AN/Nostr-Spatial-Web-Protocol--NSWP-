import { describe, expect, it } from "vitest";
import { CARRIED_KEY, CARRIED_TO_KEY, CARRY_CSP, CARRY_HTML, CARRY_LIMITS, CARRY_TAG, stayedWords, carryScript, cleanMove, withCarryTag, type CarryConfig } from "../src/carry.js";

const OLD = "https://grove.bitblocks.network";
const NEW = "https://grove.bitportal.network";
const GALLERY_OLD = "https://gallery.bitblocks.network";
const GALLERY_NEW = "https://gallery.bitportal.network";
const PORTAL = "https://bitportal.network";
const CHAIN = { grove: NEW, gallery: GALLERY_NEW };

/** A storage of one address, as a browser keeps it. */
class Store {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

/** One browser: a store per address, a tab's own store per address, and the visitor's files per address. */
class Browser {
  local = new Map<string, Store>();
  session = new Map<string, Store>();
  files = new Map<string, number>();
  loads: string[] = [];
  bar: string[] = [];
  of(map: Map<string, Store>, origin: string) {
    if (!map.has(origin)) map.set(origin, new Store());
    return map.get(origin)!;
  }
  /** What one address keeps, as a plain object. */
  kept(origin: string) {
    return Object.fromEntries(this.of(this.local, origin).m);
  }
}

/** A made-up indexedDB for one address: `nswp-panels` with `n` files in it, or none at all. */
const fakeDb = (n: number | undefined) => ({
  databases: async () => (n === undefined ? [] : [{ name: "nswp-panels" }]),
  open() {
    const r: Record<string, unknown> & { result?: unknown } = {};
    setTimeout(() => {
      r.result = {
        close() {},
        transaction: () => ({
          objectStore: () => ({
            count() {
              const c: Record<string, unknown> & { result?: number } = {};
              setTimeout(() => {
                c.result = n ?? 0;
                (c.onsuccess as () => void)?.();
              });
              return c;
            },
          }),
        }),
      };
      (r.onsuccess as () => void)?.();
    });
    return r;
  },
});

/** Load `url` in a tab of `b` with `script` as each page's carry script, in a frame or not: where it sends the tab, or null. */
async function load(b: Browser, url: string, script: string, o: { framed?: boolean } = {}): Promise<string | null> {
  b.loads.push(url);
  const u = new URL(url);
  let sent: (to: string | null) => void = () => {};
  const went = new Promise<string | null>((r) => (sent = r));
  const location = {
    origin: u.origin,
    pathname: u.pathname,
    search: u.search,
    get hash() {
      return u.hash;
    },
    replace: (to: string) => sent(to),
  };
  const self = {};
  const win = {
    location,
    self,
    top: o.framed ? {} : self,
    localStorage: b.of(b.local, u.origin),
    sessionStorage: b.of(b.session, u.origin),
    indexedDB: fakeDb(b.files.get(u.origin)),
    crypto: globalThis.crypto,
    history: {
      replaceState: (_s: unknown, _t: string, to: string) => {
        b.bar.push(u.origin + to);
        u.hash = "";
      },
    },
  };
  new Function("window", script)(win);
  // A page that sends nowhere is one the script left alone: given its turns to finish, it is the page.
  const still = new Promise<null>((r) => setTimeout(() => r(null), 300));
  return Promise.race([went, still]);
}

/** Load `url` and follow every page it sends on to, as a browser would; each address's script built for its world. */
async function walk(b: Browser, url: string, scripts: Record<string, string>, o: { framed?: boolean } = {}): Promise<string> {
  let at = url;
  for (let i = 0; i < 40; i++) {
    const script = scripts[new URL(at).origin];
    if (!script) return at;
    const to = await load(b, at, script, o);
    if (to === null) return at;
    at = to;
  }
  throw new Error("went round and round");
}

const config = (o: Partial<CarryConfig> = {}): CarryConfig => ({ to: NEW, from: [OLD], chain: CHAIN, home: [PORTAL], ...o });
const groveScript = carryScript(config());
const galleryScript = carryScript(config({ to: GALLERY_NEW, from: [GALLERY_OLD] }));
const SCRIPTS = { [OLD]: groveScript, [NEW]: groveScript, [GALLERY_OLD]: galleryScript, [GALLERY_NEW]: galleryScript };

const visitor = () => {
  const b = new Browser();
  const old = b.of(b.local, OLD);
  old.setItem("nswp:comfort", '{"turn":"smooth"}');
  old.setItem("nswp:sound", '{"music":0.4}');
  old.setItem("nswp:save:guest:slot1", '{"level":3}');
  old.setItem("grove:own-thing", "kept by the world itself");
  // Fetched again on their own: never carried.
  old.setItem("nswp:relays", "{}");
  old.setItem("nswp:profiles", "{}");
  old.setItem(`nswp:follows:${"a".repeat(64)}`, "{}");
  old.setItem(`nswp:bag:${"b".repeat(64)}`, "{}");
  // A bag signed here and not yet taken by enough relays: carried.
  old.setItem(`nswp:bag:${"b".repeat(64)}:unsent`, "{}");
  return b;
};

describe("a world that moved hands its visitor's things to its new address", () => {
  it("carries settings, saves and the world's own keys, and nothing fetched again; the visitor lands where they were going", async () => {
    const b = visitor();
    const end = await walk(b, `${OLD}/walk/here?x=1#arrival=abc`, SCRIPTS);
    expect(end).toBe(`${NEW}/walk/here?x=1#arrival=abc`);
    const got = b.kept(NEW);
    expect(got["nswp:comfort"]).toBe('{"turn":"smooth"}');
    expect(got["nswp:sound"]).toBe('{"music":0.4}');
    expect(got["nswp:save:guest:slot1"]).toBe('{"level":3}');
    expect(got["grove:own-thing"]).toBe("kept by the world itself");
    expect(got[`nswp:bag:${"b".repeat(64)}:unsent`]).toBe("{}");
    for (const k of ["nswp:relays", "nswp:profiles", `nswp:follows:${"a".repeat(64)}`, `nswp:bag:${"b".repeat(64)}`]) expect(got[k]).toBeUndefined();
    expect(JSON.parse(got[CARRIED_KEY]!)).toMatchObject({ from: OLD, left: [] });
    expect(b.kept(OLD)[CARRIED_TO_KEY]).toBe(NEW);
    // Three loads between: the new /carry/, the old /carry/, the new /carry/ with the box.
    expect(b.loads.map((u) => new URL(u).origin + new URL(u).pathname)).toEqual([`${OLD}/walk/here`, `${NEW}/carry/`, `${OLD}/carry/`, `${NEW}/carry/`, `${NEW}/walk/here`]);
    // The one-time key is gone once used.
    expect(b.kept(NEW)["nswp:carry-key"]).toBeUndefined();
    expect(Object.fromEntries(b.of(b.session, NEW).m)).toEqual({});
  });

  it("writes nothing over what the new address already keeps", async () => {
    const b = visitor();
    b.of(b.local, NEW).setItem("nswp:comfort", '{"turn":"snap"}');
    await walk(b, `${OLD}/`, SCRIPTS);
    expect(b.kept(NEW)["nswp:comfort"]).toBe('{"turn":"snap"}');
    expect(b.kept(NEW)["nswp:sound"]).toBe('{"music":0.4}');
  });

  it("hands over once: after that the old address only sends on, in one load", async () => {
    const b = visitor();
    await walk(b, `${OLD}/`, SCRIPTS);
    b.loads = [];
    b.of(b.local, OLD).setItem("nswp:comfort", "changed at the old address later");
    const end = await walk(b, `${OLD}/a?b#c`, SCRIPTS);
    expect(end).toBe(`${NEW}/a?b#c`);
    expect(b.loads).toEqual([`${OLD}/a?b#c`, `${NEW}/a?b#c`]);
    expect(b.kept(NEW)["nswp:comfort"]).toBe('{"turn":"smooth"}');
  });

  it("a visitor with nothing kept at the old address is sent straight on", async () => {
    const b = new Browser();
    b.of(b.local, OLD).setItem("nswp:relays", "{}");
    const end = await walk(b, `${OLD}/x`, SCRIPTS);
    expect(end).toBe(`${NEW}/x`);
    expect(b.loads).toEqual([`${OLD}/x`, `${NEW}/x`]);
    expect(b.kept(NEW)[CARRIED_KEY]).toBeUndefined();
  });

  it("does nothing in a frame: the browser keeps a framed page's store apart, so there is nothing there to read", async () => {
    const b = visitor();
    expect(await load(b, `${OLD}/`, groveScript, { framed: true })).toBeNull();
    expect(await load(b, `${OLD}/carry/#k=AAAA`, groveScript, { framed: true })).toBeNull();
    expect(b.kept(OLD)[CARRIED_TO_KEY]).toBeUndefined();
  });

  it("does nothing at the new address's own pages, or at an address it wasn't built for", async () => {
    const b = visitor();
    expect(await load(b, `${NEW}/walk/`, groveScript)).toBeNull();
    expect(await load(b, "https://elsewhere.test/", groveScript)).toBeNull();
  });

  it("says once what stayed behind: a visitor's own music and pictures", async () => {
    const b = visitor();
    b.files.set(OLD, 3);
    await walk(b, `${OLD}/`, SCRIPTS);
    const carried = JSON.parse(b.kept(NEW)[CARRIED_KEY]!);
    expect(carried.left).toEqual(["files"]);
    expect(stayedWords(carried.left)).toBe("Your music and pictures from before aren't here yet: choose them again.");
  });

  it("an empty database of files is not something left behind", async () => {
    const b = visitor();
    b.files.set(OLD, 0);
    await walk(b, `${OLD}/`, SCRIPTS);
    expect(JSON.parse(b.kept(NEW)[CARRIED_KEY]!).left).toEqual([]);
  });

  it("carries as much as fits: settings first, then saves, then the world's own keys, and names what didn't", async () => {
    const b = visitor();
    b.of(b.local, OLD).setItem("grove:big", "x".repeat(CARRY_LIMITS.bytes));
    await walk(b, `${OLD}/`, SCRIPTS);
    const got = b.kept(NEW);
    expect(got["grove:big"]).toBeUndefined();
    expect(got["nswp:comfort"]).toBeDefined();
    expect(got["grove:own-thing"]).toBeDefined();
    expect(JSON.parse(got[CARRIED_KEY]!).left).toEqual(["own"]);
  });
});

describe("a carry no link can steer", () => {
  it("the new address goes only to an old address it was built with, never one a link names", async () => {
    const b = visitor();
    const to = await load(b, `${NEW}/carry/#from=${encodeURIComponent("https://evil.example")}&go=/x`, groveScript);
    expect(to).toBe(`${NEW}/x`);
  });

  it("goes on only to a path on its own address", async () => {
    const b = new Browser();
    for (const go of ["//evil.example/x", "https://evil.example/", "javascript:alert(1)", "/\\evil.example"]) {
      const to = await load(b, `${NEW}/carry/#none=1&go=${encodeURIComponent(go)}`, groveScript);
      expect(new URL(to!).origin).toBe(NEW);
    }
  });

  it("a box nobody asked for in this tab is dropped, and the visitor goes on with nothing written", async () => {
    const b = visitor();
    // The old address seals what it keeps to a key a link gave it.
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const pub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const k = btoa(String.fromCharCode(...pub)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const boxed = await load(b, `${OLD}/carry/#k=${k}&go=/x`, groveScript);
    expect(boxed).toMatch(/^https:\/\/grove\.bitportal\.network\/carry\/#box=/);
    // At the new address, in a tab that made no key: nothing is written.
    expect(await load(b, boxed!, groveScript)).toBe(`${NEW}/x`);
    expect(b.kept(NEW)).toEqual({});
  });

  it("a box changed on the way doesn't open, and the visitor goes on", async () => {
    const b = visitor();
    const first = await load(b, `${OLD}/`, groveScript);
    const asked = await load(b, first!, groveScript);
    const boxed = (await load(b, asked!, groveScript))!;
    const i = boxed.indexOf("box=") + 4 + 120;
    const changed = boxed.slice(0, i) + (boxed[i] === "A" ? "B" : "A") + boxed.slice(i + 1);
    expect(await load(b, changed, groveScript)).toBe(`${NEW}/`);
    expect(b.kept(NEW)["nswp:comfort"]).toBeUndefined();
  });

  it("takes the box off the address bar at once", async () => {
    const b = visitor();
    await walk(b, `${OLD}/`, SCRIPTS);
    expect(b.bar.every((u) => !u.includes("#"))).toBe(true);
    expect(b.bar).toContain(`${NEW}/carry/`);
  });
});

describe("a chain, for a client that showed these worlds in its frame", () => {
  it("goes through each world by name, carries each, and goes back to the client", async () => {
    const b = visitor();
    b.of(b.local, GALLERY_OLD).setItem("nswp:look", '{"skin":2}');
    const end = await walk(b, `${NEW}/carry/#start=1&then=gallery,nowhere&back=${encodeURIComponent("/after?x=1")}`, SCRIPTS);
    expect(end).toBe(`${PORTAL}/after?x=1`);
    expect(b.kept(NEW)["nswp:comfort"]).toBe('{"turn":"smooth"}');
    expect(b.kept(GALLERY_NEW)["nswp:look"]).toBe('{"skin":2}');
  });

  it("passes a world with nothing to hand over in two loads", async () => {
    const b = new Browser();
    const end = await walk(b, `${NEW}/carry/#start=1&then=gallery&back=/`, SCRIPTS);
    expect(end).toBe(`${PORTAL}/`);
    // grove new → grove old (nothing) → gallery new → gallery old (nothing) → the portal.
    expect(b.loads.map((u) => new URL(u).origin)).toEqual([NEW, OLD, GALLERY_NEW, GALLERY_OLD]);
  });

  it("goes back to the client after the chain's time, passing the rest", async () => {
    const b = visitor();
    const long = Date.now() - CARRY_LIMITS.chainMs - 1000;
    const end = await walk(b, `${NEW}/carry/#start=1&then=gallery&back=/&t=${long}`, SCRIPTS);
    expect(end).toBe(`${PORTAL}/`);
    expect(b.loads.some((u) => u.startsWith(GALLERY_NEW))).toBe(false);
  });

  it("goes back only to the client's address it was built with", async () => {
    const b = new Browser();
    const end = await walk(b, `${NEW}/carry/#start=1&back=${encodeURIComponent("//evil.example/")}`, SCRIPTS);
    expect(new URL(end).origin).toBe(PORTAL);
  });
});

describe("the carry's pieces", () => {
  it("a move is one https origin to go to and others to come from", () => {
    expect(cleanMove({ to: NEW, from: OLD })).toEqual({ to: NEW, from: [OLD] });
    expect(cleanMove({ to: NEW, from: [OLD, OLD, NEW, "http://x.example", "https://x.example/path"] })).toEqual({ to: NEW, from: [OLD] });
    expect(cleanMove({ to: "http://x.example", from: [OLD] })).toBeNull();
    expect(cleanMove({ to: NEW, from: [] })).toBeNull();
    expect(() => carryScript({ to: NEW, from: [] })).toThrow();
  });

  it("the page and its rules: its own script only, reaching nothing, in no frame", () => {
    expect(CARRY_HTML).toContain(CARRY_TAG);
    expect(CARRY_CSP).toContain("frame-ancestors 'none'");
    expect(CARRY_CSP).toContain("default-src 'none'");
    expect(CARRY_CSP).toContain("script-src 'self'");
    expect(carryScript(config({ chain: { "Bad Name": NEW, ok: "http://x.example" } }))).not.toContain("Bad Name");
  });

  it("the tag goes first in a page's head, once", () => {
    const page = withCarryTag('<!doctype html><html><head lang="en"><script type="module" src="/app.js"></script></head></html>');
    expect(page.indexOf(CARRY_TAG)).toBeLessThan(page.indexOf("/app.js"));
    expect(withCarryTag(page)).toBe(page);
  });

  it("says what stayed, in a line, about the things", () => {
    expect(stayedWords([])).toBeNull();
    expect(stayedWords(["saves", "own"])).toBe("Some of your saves and things kept for this world from before didn't fit to come here.");
  });
});
