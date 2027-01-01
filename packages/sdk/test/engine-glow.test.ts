// A door's light in its picture's colour, for an engine's doors (engine-glow.ts; docs/plans/door-glow-from-its-picture.md,
// "Other engines"): the engine names a door and its picture, and is told only a colour, once, after the picture is
// fetched by the unasked rule and checked against its hash. The page's fetch, its canvas and its decoding are stand-ins.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { doorGlowOf } from "@nswp/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const g = globalThis as Record<string, unknown>;
// The Gallery's soft picture, as far as anything here reads it: a PNG's header, 256 by 128.
const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 0, 0, 0, 0, 128]);
const hash = bytesToHex(sha256(picture));
/** The far room the stand-in canvas reads: a warm orange, in 0 to 255. */
const ORANGE = [220, 140, 60];
let fetched: { url: string; init: RequestInit | undefined }[] = [];
/** What the stand-in site answers for an address of its own choosing; the Gallery's picture for any other. */
let given = new Map<string, () => Response>();

beforeEach(() => {
  fetched = [];
  given = new Map();
  g.location = new URL("https://foundry.example/");
  g.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    fetched.push({ url: String(url), init });
    return given.get(String(url))?.() ?? new Response(picture.slice());
  });
  g.createImageBitmap = vi.fn(async () => ({ close: () => {} }));
  g.OffscreenCanvas = class {
    getContext() {
      return { drawImage: () => {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : ORANGE[i % 4]!)) }) };
    }
  };
});
afterEach(() => {
  for (const k of ["location", "fetch", "createImageBitmap", "OffscreenCanvas"]) delete g[k];
  vi.resetModules();
});

const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((ok) => setImmediate(ok));
};
const told = async () => {
  const { events } = await import("../src/engine-menu.js");
  return (JSON.parse(events()) as Record<string, unknown>[]).filter((e) => e.type === "glow");
};
const linear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};

describe("a door's light for an engine (doorGlow)", () => {
  it("fetches its picture with nothing of the visitor's, checks it, and tells the engine only its colour, once", async () => {
    const { doorGlow } = await import("../src/engine-glow.js");
    doorGlow(JSON.stringify({ id: "42", picture: { url: "/previews/soft.webp", sha256: hash } }));
    doorGlow(JSON.stringify({ id: "42", picture: { url: "/previews/soft.webp", sha256: hash } }));
    await settle();
    expect(fetched).toHaveLength(1);
    expect(fetched[0]!.init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
    const events = await told();
    expect(events).toEqual([{ type: "glow", id: "42", glow: doorGlowOf(ORANGE.map(linear)), fade: 0.6 }]);
    expect(String(events[0]!.glow)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("tells nothing for a picture that isn't the one its hash names, or one it may not fetch unasked", async () => {
    const { doorGlow } = await import("../src/engine-glow.js");
    doorGlow(JSON.stringify({ id: "a", picture: { url: "/previews/other.webp", sha256: "0".repeat(64) } }));
    // A stranger's private address: not fetched at all.
    doorGlow(JSON.stringify({ id: "b", picture: { url: "https://192.168.1.10/pano.webp", sha256: hash } }));
    // Not a door, or not a picture.
    doorGlow("{}");
    doorGlow(JSON.stringify({ id: "c", picture: { url: "/p.webp", sha256: "not a hash" } }));
    doorGlow("not json");
    await settle();
    expect(fetched.map((f) => f.url)).toEqual(["/previews/other.webp"]);
    expect(await told()).toEqual([]);
  });

  it("reads a huge file no further than a full picture's limit, and one that says it is too large not at all", async () => {
    const { PREVIEW_LIMITS } = await import("@nswp/core");
    const most = PREVIEW_LIMITS.pano.bytes;
    const CHUNK = 64 * 1024;
    let sent = 0;
    let stopped = false;
    // A file that never ends, as a public name could serve.
    given.set("/previews/endless.webp", () =>
      new Response(
        new ReadableStream<Uint8Array>({
          pull: (c) => {
            sent += CHUNK;
            c.enqueue(new Uint8Array(CHUNK));
          },
          cancel: () => {
            stopped = true;
          },
        }),
      ),
    );
    let saidSent = 0;
    let saidStopped = false;
    given.set("/previews/says-huge.webp", () =>
      new Response(
        new ReadableStream<Uint8Array>({
          pull: (c) => {
            saidSent += CHUNK;
            c.enqueue(new Uint8Array(CHUNK));
          },
          cancel: () => {
            saidStopped = true;
          },
        }),
        { headers: { "content-length": String(most + 1) } },
      ),
    );
    const { doorGlow } = await import("../src/engine-glow.js");
    doorGlow(JSON.stringify({ id: "endless", picture: { url: "/previews/endless.webp", sha256: hash } }));
    doorGlow(JSON.stringify({ id: "says-huge", picture: { url: "/previews/says-huge.webp", sha256: hash } }));
    for (let i = 0; i < 400 && !(stopped && saidStopped); i++) await new Promise((ok) => setImmediate(ok));
    expect(stopped).toBe(true);
    // Past the limit by at most what the stream had already queued.
    expect(sent).toBeGreaterThan(most);
    expect(sent).toBeLessThanOrEqual(most + 4 * CHUNK);
    expect(saidStopped).toBe(true);
    // Nothing taken but what the stream queued by itself as it was made.
    expect(saidSent).toBeLessThanOrEqual(CHUNK);
    expect(await told()).toEqual([]);
  });

  it("says no fade where the visitor's Motion is off", async () => {
    const menu = await import("../src/engine-menu.js");
    vi.spyOn(menu, "engineParts").mockReturnValue({ controls: { theme: { motion: false } }, sounds: {}, presenting: false } as never);
    const { doorGlow } = await import("../src/engine-glow.js");
    doorGlow(JSON.stringify({ id: "still", picture: { url: "/previews/soft.webp", sha256: hash } }));
    await settle();
    expect((await told())[0]).toMatchObject({ id: "still", fade: 0 });
  });
});
