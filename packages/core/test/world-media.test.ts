// A world's logo, pictures and clips (world-media.ts; protocol/01-worlds.md, "Its logo, pictures and clips"). How each
// tag is read is held in vectors/world-events.json; here, what isn't a tag: writing them, the signer's refusal, and
// checking a file's bytes once fetched.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { buildWorldEvent, parseWorldEvent } from "../src/world.js";
import { checkWorldFileBytes, isVideo, LOGO_MODEL_BUDGET, MEDIA_ALT_MOST, WORLD_FILE_LIMITS, worldMediaIssue, type WorldMedia } from "../src/world-media.js";
import { pictureSize } from "../src/glb.js";

const H = (c: string) => c.repeat(32);
const base = { d: "museum", title: "Museum", url: "https://museum.example/", previews: [{ url: "https://museum.example/p.webp", type: "pano" as const, sha256: H("ab"), width: 2048, height: 1024 }] };
const picture = (over: Partial<WorldMedia> = {}): WorldMedia => ({ url: "https://museum.example/hall.webp", type: "webp", sha256: H("2a"), width: 1920, height: 1080, alt: "The hall", ...over });

describe("a world's logo, pictures and clips", () => {
  it("are written as tags and read back the same, in order", () => {
    const logo = { url: "https://museum.example/logo.png", type: "png" as const, sha256: H("1a"), width: 800, height: 400 };
    const logoModel = { url: "https://museum.example/logo.glb", type: "glb" as const, sha256: H("1b") };
    const media = [picture(), picture({ url: "https://museum.example/walk.webm", type: "webm", sha256: H("2b"), alt: "" })];
    const r = parseWorldEvent({ ...buildWorldEvent({ ...base, logo, logoModel, media }), pubkey: undefined });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.warnings).toEqual([]);
    expect(r.value.logo).toEqual(logo);
    expect(r.value.logoModel).toEqual(logoModel);
    expect(r.value.media).toEqual(media);
    expect(r.value.media!.map(isVideo)).toEqual([false, true]);
  });

  it("leave nothing on a world that gives none", () => {
    const r = parseWorldEvent(buildWorldEvent(base));
    expect(r.ok && [r.value.logo, r.value.logoModel, r.value.media]).toEqual([undefined, undefined, undefined]);
  });

  it("cut a picture's words past the most, saying so", () => {
    const r = parseWorldEvent(buildWorldEvent({ ...base, media: [picture({ alt: "x".repeat(MEDIA_ALT_MOST + 40) })] }));
    expect(r.ok && r.value.media![0]!.alt.length).toBe(MEDIA_ALT_MOST);
    expect(r.warnings.map((w) => w.code)).toEqual(["media_alt_too_long"]);
  });

  it("are refused by the signer where a reader would leave any out, and said why", () => {
    expect(worldMediaIssue({ logo: { url: "https://m.example/l.png", type: "png", sha256: H("1a"), width: 1024, height: 512 }, media: [picture()] })).toBeNull();
    expect(worldMediaIssue({ logo: { url: "https://m.example/l.png", type: "png", sha256: H("1a"), width: 2000, height: 512 } })).toMatch(/at most 1024x512/);
    expect(worldMediaIssue({ media: [picture({ url: "http://m.example/h.webp" })] })).toMatch(/https/);
    expect(worldMediaIssue({ media: [picture({ type: "mp4", width: 3840, height: 2160 })] })).toMatch(/clip may be at most 1920x1080/);
    expect(worldMediaIssue({ logo: { url: "https://m.example/l.glb", type: "glb", sha256: H("1b") } })).toMatch(/logoModel/);
    expect(worldMediaIssue({ media: Array.from({ length: 13 }, (_, i) => picture({ sha256: i.toString(16).padStart(2, "0").repeat(32) })) })).toMatch(/At most 12/);
  });

  it("take a tall picture as well as a wide one, within the same longer and shorter side", () => {
    expect(worldMediaIssue({ media: [picture({ width: 1080, height: 1920 })] })).toBeNull();
    expect(worldMediaIssue({ media: [picture({ width: 1200, height: 1920 })] })).toMatch(/at most/);
  });
});

describe("a world's file, once fetched", () => {
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const hash = bytesToHex(sha256(bytes));

  it("is shown only with the hash its tag gives", () => {
    expect(checkWorldFileBytes({ type: "webp", sha256: hash }, bytes, "media")).toEqual({ ok: true });
    expect(checkWorldFileBytes({ type: "webp", sha256: H("00") }, bytes, "media")).toMatchObject({ ok: false, code: "file_hash_mismatch" });
  });

  it("is held to its own ceiling: a logo's 256 KB, a picture's 1 MB, a clip's 30 MB", () => {
    const over = (n: number) => new Uint8Array(n + 1);
    expect(checkWorldFileBytes({ type: "png", sha256: hash }, over(WORLD_FILE_LIMITS.logo.bytes), "logo")).toMatchObject({ code: "file_too_large" });
    // The same file is within a picture's ceiling, so its hash is what fails.
    expect(checkWorldFileBytes({ type: "png", sha256: hash }, over(WORLD_FILE_LIMITS.logo.bytes), "media")).toMatchObject({ code: "file_hash_mismatch" });
    expect(checkWorldFileBytes({ type: "png", sha256: hash }, over(WORLD_FILE_LIMITS.picture.bytes), "media")).toMatchObject({ code: "file_too_large" });
    expect(checkWorldFileBytes({ type: "mp4", sha256: hash }, over(WORLD_FILE_LIMITS.picture.bytes), "media")).toMatchObject({ code: "file_hash_mismatch" });
    expect(checkWorldFileBytes({ type: "glb", sha256: hash }, over(LOGO_MODEL_BUDGET.bytes), "logo")).toMatchObject({ code: "file_too_large" });
  });

  it("as a 3D logo, is read as a model before anything draws it: four bytes are no model", () => {
    expect(checkWorldFileBytes({ type: "glb", sha256: hash }, bytes, "logo")).toMatchObject({ ok: false, code: "logo_model_refused" });
  });

  it("says its own size, for a maker's tool: a PNG's from its first bytes", () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 4, 0, 0, 0, 2, 0]);
    expect(pictureSize(png)).toEqual([1024, 512]);
  });
});
