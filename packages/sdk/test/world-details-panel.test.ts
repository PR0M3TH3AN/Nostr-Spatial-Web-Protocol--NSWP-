// A world's details as a panel in the world (world-details-panel.ts): what it lays out from core's model, what a
// press does, and that nothing is shown before its bytes are checked.
import { buildWorldEvent, parseWorldEvent, worldDetails, type Listing, type WorldDetails, type WorldInput } from "@nswp/core";
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { costWords, createDetailsPanel, DETAILS, DETAILS_PAID_INSIDE, detailsAt, detailsFacts, detailsFlatPlace, detailsHeadsetPlace, layDetails, markdownToText, priceWords, type DetailsFetch } from "../src/world-details-panel.js";
import type { Panels } from "../src/panels.js";

let taking = false;
vi.mock("../src/fps.js", async (real) => ({ ...(await real<typeof import("../src/fps.js")>()), takingMouse: () => taking }));

const K = "a".repeat(64);
const H = (c: string) => c.repeat(32);
const measure = (t: string, f: string) => t.length * Number.parseFloat(f.split(" ")[1]!) * 0.55;
const details = (over: Partial<WorldInput> = {}, o: { listings?: Listing[]; verified?: boolean } = {}): WorldDetails => {
  const r = parseWorldEvent({
    ...buildWorldEvent({
      d: "museum",
      title: "Museum",
      url: "https://museum.example/",
      summary: "Three wings of art",
      description: "# Welcome\n\nWalk through **three wings** of [art](https://museum.example/art).\n\n- the hall\n- the garden",
      previews: [{ url: "https://museum.example/p.webp", type: "pano", sha256: H("ab"), width: 2048, height: 1024 }],
      media: [
        { url: "https://museum.example/h.webp", type: "webp", sha256: H("2a"), width: 1920, height: 1080, alt: "The hall" },
        { url: "https://museum.example/w.mp4", type: "mp4", sha256: H("2b"), width: 1920, height: 1080, alt: "A walk" },
      ],
      modes: ["immersive-vr", "inline-3d"],
      inputs: ["controllers"],
      ...over,
    }),
    pubkey: K,
  });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return worldDetails(r.value, o);
};
const listing = (name: string, sats: number, term: number | null): Listing => ({ coordinate: `30078:${K}:${name}`, seller: K, name, sats, term, for: `37300:${K}:museum`, issuer: {} as Listing["issuer"] }) as Listing;

/** The page's panels, standing in: each opened panel kept, its press and close reachable. */
const standIn = () => {
  const opened: { content: any; closed: boolean }[] = [];
  const panels = {
    open(content: any) {
      const rec = { content, closed: false };
      opened.push(rec);
      return { id: String(opened.length), group: null, source: content, close: () => { if (!rec.closed) { rec.closed = true; content.onClose?.(); } } } as never;
    },
  } as unknown as Panels;
  return { panels, opened };
};
const flush = () => new Promise((ok) => setTimeout(ok, 0));

describe("a description shown as plain text", () => {
  it("keeps what it says and drops its marks: no link, picture or HTML survives", () => {
    expect(markdownToText("# Welcome\n\nWalk through **three wings** of [art](https://x.example/a).\n\n- the hall\n- the *garden*\n\n<script>alert(1)</script>![a door](https://x.example/d.png) `code`")).toBe(
      "Welcome\n\nWalk through three wings of art.\n\n• the hall\n• the garden\n\nalert(1)a door code",
    );
    expect(markdownToText("one\nline\n\n> quoted")).toBe("one line\n\nquoted");
  });
});

describe("what a world costs, in words", () => {
  it("says sats and how long", () => {
    expect(priceWords({ sats: 500, term: 86400 })).toBe("500 sats for a day");
    expect(priceWords({ sats: 5000, term: null })).toBe("5,000 sats, yours to keep");
    expect(priceWords({ sats: 900, term: 7 * 86400 })).toBe("900 sats for a week");
    expect(priceWords({ sats: 50, term: 7200 })).toBe("50 sats for 2 hours");
    expect(costWords(details())).toBe("Free");
    const paid = details({ access: [`30078:${K}:day`, `30078:${K}:season`] }, { listings: [listing("season", 5000, 90 * 86400), listing("day", 500, 86400)] });
    expect(costWords(paid)).toBe("From 500 sats for a day");
    expect(costWords(details({ access: [`30078:${K}:day`] }))).toBe("Paid: its price hasn't been read yet");
  });
});

describe("the panel's layout", () => {
  const view = (d: WorldDetails, over = {}) => ({ details: d, page: "main" as const, shot: 0, shots: d.gallery.map(() => "loading" as const), revealed: false, aboutPage: 0, logo: false, ...over });
  const ids = (L: ReturnType<typeof layDetails>) => L.boxes.map((b) => b.id);

  it("has Enter and Close always, and Buy only where a price was read", () => {
    expect(ids(layDetails(view(details()), measure)).filter((i) => ["enter", "buy", "close"].includes(i))).toEqual(["enter", "close"]);
    const unread = details({ access: [`30078:${K}:day`] });
    expect(ids(layDetails(view(unread), measure))).not.toContain("buy");
    const paid = details({ access: [`30078:${K}:day`] }, { listings: [listing("day", 500, 86400)] });
    expect(ids(layDetails(view(paid), measure))).toContain("buy");
  });

  it("shows its gallery with arrows, a clip's Play, its words and whose they are, and About where it has a description", () => {
    const d = details();
    const L = layDetails(view(d), measure);
    expect(ids(L)).toEqual(expect.arrayContaining(["title", "whose", "gallery", "prev", "next", "caption", "summary", "cost", "fact", "about"]));
    expect(L.boxes.find((b) => b.id === "whose")!.lines.join(" ")).toBe("As announced for museum.example, not verified");
    expect(L.boxes.find((b) => b.id === "caption")!.lines.join(" ")).toBe("The view into Museum (1 of 3)");
    expect(ids(layDetails(view(d, { shot: 2 }), measure))).toContain("play");
    expect(ids(layDetails(view(details({ description: "" })), measure))).not.toContain("about");
  });

  it("holds a content-warned world's gallery behind a press, with no arrows", () => {
    const d = details({ contentWarning: "flashing lights" });
    const L = layDetails(view(d), measure);
    expect(ids(L)).toContain("reveal");
    expect(ids(L)).not.toContain("next");
    expect(L.boxes.find((b) => b.id === "caption")!.lines.join(" ")).toBe("Held back: flashing lights");
    expect(ids(layDetails(view(d, { revealed: true }), measure))).not.toContain("reveal");
  });

  it("pages a long description on its own page", () => {
    const d = details({ description: Array.from({ length: 80 }, (_, i) => `Paragraph ${i} goes on about the museum for a while.`).join("\n\n") });
    const L = layDetails(view(d, { page: "about" }), measure);
    expect(L.aboutPages.length).toBeGreaterThan(1);
    expect(ids(L)).toEqual(expect.arrayContaining(["back", "about-text", "page-prev", "page", "page-next", "enter", "close"]));
  });

  it("finds a press by where it lands, the gallery's arrows over the gallery", () => {
    const L = layDetails(view(details()), measure);
    const at = (id: string) => { const b = L.boxes.find((x) => x.id === id)!; return detailsAt(L, b.x + b.w / 2, b.y + b.h / 2); };
    expect(at("enter")).toBe("enter");
    expect(at("next")).toBe("next");
    expect(at("title")).toBeNull();
  });

  it("says its facts in words", () => {
    expect(detailsFacts(details({ comfort: { locomotion: "teleport", intensity: "low" }, capabilities: ["rooms"] }))).toEqual([
      "Plays on: Desktop · Mobile · VR",
      "Input: controllers",
      "Comfort: teleport movement, low intensity",
      "For: Not rated",
      "Rooms where visitors meet",
    ]);
  });
});

describe("the panel in the world", () => {
  it("fetches each picture only when it is up, shows only what was checked, and says when one wasn't", async () => {
    const { panels } = standIn();
    const asked: string[] = [];
    const fetch: DetailsFetch = async (f) => {
      asked.push(f.url);
      return f.url.endsWith("h.webp") ? { bytes: null, why: "failed" } : { bytes: new Uint8Array([1]) };
    };
    const decode = vi.fn(async () => ({ width: 2, height: 1 }) as never);
    const dp = createDetailsPanel({ panels, fetch, decode, measure });
    const h = dp.open(details(), { onEnter: () => {} });
    await flush();
    // The first up and the next: not the clip, which is two on.
    expect(asked).toEqual(["https://museum.example/p.webp", "https://museum.example/h.webp"]);
    expect(h.view().view.shots).toEqual(["ready", "failed", "loading"]);
    h.press("next");
    await flush();
    expect(asked).toContain("https://museum.example/w.mp4");
    expect(h.view().view.shots[1]).toBe("failed");
  });

  it("fetches nothing of a content-warned world's gallery until it is let out", async () => {
    const { panels } = standIn();
    const asked: string[] = [];
    const dp = createDetailsPanel({ panels, fetch: async (f) => (asked.push(f.url), { bytes: new Uint8Array([1]) }), decode: async () => ({ width: 1, height: 1 }) as never, measure });
    const h = dp.open(details({ contentWarning: "gore" }), { onEnter: () => {} });
    await flush();
    expect(asked).toEqual([]);
    h.press("reveal");
    await flush();
    expect(asked.length).toBe(2);
  });

  it("plays a checked clip in the kit's own video panel, and gives its bytes back when closed", async () => {
    const { panels, opened } = standIn();
    const made: string[] = [];
    const revoked: string[] = [];
    vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: () => (made.push(`blob:clip${made.length}`), made.at(-1)!), revokeObjectURL: (u: string) => void revoked.push(u) }));
    try {
      const dp = createDetailsPanel({ panels, fetch: async () => ({ bytes: new Uint8Array([1]) }), decode: async () => ({ width: 1, height: 1 }) as never, measure });
      const h = dp.open(details(), { onEnter: () => {} });
      h.press("next");
      h.press("next");
      await flush();
      h.press("play");
      expect(opened.at(-1)!.content).toMatchObject({ kind: "video", title: "A walk", src: "blob:clip0" });
      h.close();
      expect(revoked).toEqual(["blob:clip0"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("goes through on Enter, buys the cheapest on Buy, and opening another puts the last away", () => {
    const { panels, opened } = standIn();
    const dp = createDetailsPanel({ panels, fetch: async () => ({ bytes: null, why: "failed" }), measure });
    const entered = vi.fn();
    const bought = vi.fn();
    const closed = vi.fn();
    const paid = details({ access: [`30078:${K}:day`, `30078:${K}:season`] }, { listings: [listing("season", 5000, null), listing("day", 500, 86400)] });
    const h = dp.open(paid, { onEnter: entered, onBuy: bought, onClose: closed });
    h.press("enter");
    h.press("buy");
    expect(entered).toHaveBeenCalledWith(paid);
    expect(bought.mock.calls[0]![0]).toMatchObject({ name: "day", sats: 500 });
    dp.open(details(), { onEnter: () => {} });
    expect(opened[0]!.closed).toBe(true);
    expect(closed).toHaveBeenCalledOnce();
    expect(dp.current).not.toBe(h);
  });

  it("is pressed where the visitor presses it: a point on the panel, from 0 to 1", () => {
    const { panels, opened } = standIn();
    const entered = vi.fn();
    const dp = createDetailsPanel({ panels, fetch: async () => ({ bytes: null, why: "failed" }), measure });
    const h = dp.open(details(), { onEnter: entered });
    const b = h.view().layout.boxes.find((x) => x.id === "enter")!;
    opened[0]!.content.onPress((b.x + b.w / 2) / h.view().layout.width, (b.y + b.h / 2) / h.view().layout.height);
    expect(entered).toHaveBeenCalledOnce();
  });

  it("doesn't go in or buy on the click that takes the mouse, and does on the next; the pictures turn on either", () => {
    const { panels, opened } = standIn();
    const entered = vi.fn();
    const bought = vi.fn();
    const dp = createDetailsPanel({ panels, fetch: async () => ({ bytes: null, why: "failed" }), measure });
    const h = dp.open(details({ access: [`30078:${K}:day`] }, { listings: [listing("day", 500, 86400)] }), { onEnter: entered, onBuy: bought });
    const on = (id: string) => {
      const b = h.view().layout.boxes.find((x) => x.id === id)!;
      opened[0]!.content.onPress((b.x + b.w / 2) / h.view().layout.width, (b.y + b.h / 2) / h.view().layout.height);
    };
    taking = true;
    try {
      on("enter");
      on("buy");
      const shot = h.view().view.shot;
      on("next");
      expect(h.view().view.shot).not.toBe(shot);
    } finally {
      taking = false;
    }
    expect(entered).not.toHaveBeenCalled();
    expect(bought).not.toHaveBeenCalled();
    on("enter");
    on("buy");
    expect(entered).toHaveBeenCalledOnce();
    expect(bought).toHaveBeenCalledOnce();
  });

  it("takes a price read late, and Buy appears", () => {
    const { panels } = standIn();
    const dp = createDetailsPanel({ panels, fetch: async () => ({ bytes: null, why: "failed" }), measure });
    const access = [`30078:${K}:day`];
    const h = dp.open(details({ access }), { onEnter: () => {}, onBuy: () => {} });
    expect(h.view().layout.boxes.some((b) => b.id === "buy")).toBe(false);
    h.update(details({ access }, { listings: [listing("day", 500, 86400)] }));
    expect(h.view().layout.boxes.some((b) => b.id === "buy")).toBe(true);
  });

  it("no Buy where nothing can be bought from here, whatever it costs", () => {
    const { panels } = standIn();
    const dp = createDetailsPanel({ panels, fetch: async () => ({ bytes: null, why: "failed" }), measure });
    const access = [`30078:${K}:day`];
    const h = dp.open(details({ access }, { listings: [listing("day", 500, 86400)] }), { onEnter: () => {} });
    const said = () => h.view().layout.boxes.find((b) => b.id === "cost")!.lines.join(" ");
    expect(h.view().layout.boxes.some((b) => b.id === "buy")).toBe(false);
    expect(said()).toBe("500 sats for a day");
    h.update(details({ access }));
    expect(said()).toBe(DETAILS_PAID_INSIDE);
  });

  it("details read after it opened: said to be read, then all of them, and their pictures are asked for only then", async () => {
    const { panels } = standIn();
    const asked: string[] = [];
    const dp = createDetailsPanel({ panels, fetch: async (f) => (asked.push(f.url), { bytes: null, why: "failed" }), measure });
    const bare = { ...details(), gallery: [], summary: "" };
    const h = dp.open(bare, { onEnter: () => {}, standing: "Reading…" });
    const ids = () => h.view().layout.boxes.map((b) => b.id);
    expect(ids()).not.toContain("cost");
    expect(ids()).toContain("enter");
    await flush();
    expect(asked).toEqual([]);
    h.update(details());
    expect(ids()).toEqual(expect.arrayContaining(["gallery", "summary", "cost"]));
    expect(h.view().view.shots).toHaveLength(details().gallery.length);
    await flush();
    expect(asked.length).toBeGreaterThan(0);
    // Closed: a late answer draws nothing more.
    h.close();
    expect(() => h.update(details())).not.toThrow();
  });
});

describe("where the panel opens", () => {
  const cam = (aspect: number, yaw = 0) => {
    const c = new THREE.PerspectiveCamera(70, aspect, 0.05, 100);
    c.position.set(0, 1.6, 0);
    c.rotation.set(0, yaw, 0);
    return c;
  };
  const tallOf = (width: number) => width * (DETAILS.height / DETAILS.width + 0.11);
  const fov = (deg: number) => 2 * Math.tan(THREE.MathUtils.degToRad(deg) / 2);

  it("on a phone, as wide as the screen lets it be: its width the screen's", () => {
    const p = detailsFlatPlace(cam(390 / 844));
    const wide = fov(70) * (390 / 844);
    expect(p.width).toBeCloseTo(wide * 0.96, 3);
    expect(tallOf(p.width)).toBeLessThanOrEqual(fov(70) * 0.92 + 1e-9);
    expect(p.position.map((x) => Math.round(x * 100) / 100)).toEqual([0, 1.6, -1]);
  });

  it("at a desk, as tall as the screen lets it be, facing the visitor whichever way they look", () => {
    const p = detailsFlatPlace(cam(1100 / 700));
    expect(tallOf(p.width)).toBeCloseTo(fov(70) * 0.92, 3);
    const turned = detailsFlatPlace(cam(1100 / 700, Math.PI / 2));
    expect(turned.yaw).toBeCloseTo(90, 5);
    expect(turned.position[0]).toBeCloseTo(-1, 5);
  });

  it("looking up at a door's title, with a bar along the bottom: square to the view, and all of it over the bar", () => {
    const c = cam(1100 / 700, 0.7);
    c.rotation.set(0.3, 0.7, 0, "YXZ");
    c.updateMatrixWorld(true);
    c.updateProjectionMatrix();
    const cover = { top: 0.08, bottom: 0.17 };
    const p = detailsFlatPlace(c, 1, cover);
    expect(p.pitch).toBeCloseTo(THREE.MathUtils.radToDeg(0.3), 4);
    const o = new THREE.Object3D();
    o.position.set(...p.position);
    o.rotation.set(THREE.MathUtils.degToRad(p.pitch), THREE.MathUtils.degToRad(p.yaw), 0, "YXZ");
    o.updateMatrixWorld(true);
    const half = tallOf(p.width) / 2;
    const edge = (y: number) => (1 - new THREE.Vector3(0, y, 0).applyMatrix4(o.matrixWorld).project(c).y) / 2;
    expect(edge(half)).toBeGreaterThan(cover.top);
    expect(edge(-half)).toBeLessThan(1 - cover.bottom);
  });

  it("in a headset, 1.1 m ahead, 0.75 m wide, just below the eyes", () => {
    const p = detailsHeadsetPlace(cam(1));
    expect(p).toMatchObject({ width: 0.75, yaw: 0, pitch: 0 });
    expect(p.position.map((x) => Math.round(x * 100) / 100)).toEqual([0, 1.5, -1.1]);
  });
});
