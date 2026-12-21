import { afterEach, expect, it, vi } from "vitest";
import {
  Stopped,
  expectedIndexes,
  inOneAsk,
  oneAtATime,
  partUpload,
  progressLine,
  publishLabel,
  publishRun,
  reviewLine,
  type Progress,
  type PublishPlan,
  type SaveFiles,
  type SavedFile,
  type Upload,
} from "../src/publish-run.js";
import { publicFileName } from "../src/release.js";
import { branches, split, type Pending, type Pin } from "../src/release-codec.js";
import { checked, thumbnail, type Document } from "../src/library.js";
import { newRecipe, stateRoot, type Recipe, type Stroke } from "../src/voxel/recipe.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// A stand-in release: names say which phase a file belongs to. `kept` is what the caller has confirmed so far.
function world(kept = new Set<string>(), sizes: Record<string, number> = {}) {
  const log: string[] = [];
  const file = (name: string): Upload => ({
    name,
    type: "application/gzip",
    size: sizes[name] ?? 1000,
    hash: "hash of " + name,
    label: name,
    done: kept.has(name),
    read: () => new TextEncoder().encode(name),
    accept: async (saved) => {
      if (saved.private || saved.size !== (sizes[name] ?? 1000)) throw Error("Public file save was not confirmed.");
      kept.add(name);
      log.push("accept " + name);
    },
  });
  const plan: PublishPlan = {
    first: () => ["scene", "model", "tile 0,0", "pano", "pano-soft", "gallery"].map(file),
    second: () => {
      log.push("directories built");
      return ["region index 0,0", "region index 1,1"].map(file);
    },
    expect: { files: 2, bytes: 2000 },
    post: async () => {
      log.push("post");
    },
    check: () => {},
  };
  return { plan, log, kept };
}
const saved = (size = 1000): SavedFile => ({ size, private: false, url: "https://files.example.org/x" });
const batched = (size = 1000) => ({ sha256: "0".repeat(64), url: "https://files.example.org/x", size, already: false });
const one = vi.fn(async (f: { bytes: Uint8Array }) => saved(f.bytes.length));

it("uploads leaves, then door files, then directories, and posts last", async () => {
  const { plan, log } = world();
  const asked: string[] = [];
  const saveFile = vi.fn(async (f: { name: string }) => {
    asked.push(f.name);
    return saved();
  });
  const lines: string[] = [];
  await publishRun(plan, oneAtATime(saveFile, () => {}), (p) => lines.push(progressLine(p)));
  expect(asked).toEqual(["scene", "model", "tile 0,0", "pano", "pano-soft", "gallery", "region index 0,0", "region index 1,1"]);
  expect(log.indexOf("directories built")).toBe(6);
  expect(log.at(-1)).toBe("post");
  expect(log.filter((l) => l.startsWith("accept"))).toHaveLength(8);
  expect(lines[0]).toBe("Uploading 1 of 8 · 0 of 8 KB");
  expect(lines).toContain("Uploading 7 of 8 · 6 of 8 KB");
  expect(lines).toContain("Checking public files · 6 of 8");
  expect(lines.at(-1)).toBe("Publishing post…");
});

it("reports counts and bytes as each file is saved, with the expected directories in the total", async () => {
  const sizes = { scene: 400_000, model: 900_000, "tile 0,0": 1_100_000, pano: 600_000, "pano-soft": 20_000, gallery: 380_000 };
  const { plan } = world(new Set(), sizes);
  plan.expect = { files: 2, bytes: 4000 };
  const reports: Progress[] = [];
  await publishRun(plan, oneAtATime(async (f) => saved(sizes[f.name as keyof typeof sizes] ?? 1000), () => {}), (p) =>
    reports.push({ ...p }));
  const first = reports.filter((p) => p.stage === "upload" && p.done < 6);
  expect(first.every((p) => p.total === 8 && p.bytes === 3_404_000)).toBe(true);
  expect(progressLine(reports.find((p) => p.done === 2)!)).toBe("Uploading 3 of 8 · 1.3 of 3.4 MB");
  // Once the directories are built the total holds their real size.
  expect(reports.at(-1)).toMatchObject({ stage: "post", done: 8, total: 8, sent: 3_402_000, bytes: 3_402_000 });
});

it("stops cleanly at a refusal and continues from the first file not confirmed", async () => {
  const kept = new Set<string>();
  const run = world(kept);
  let refuse = true;
  const asked: string[] = [];
  const saveFile = async (f: { name: string }) => {
    asked.push(f.name);
    if (f.name === "pano" && refuse) return null;
    return saved();
  };
  const error = await publishRun(run.plan, oneAtATime(saveFile, () => {}), () => {}).catch((e) => e);
  expect(error).toBeInstanceOf(Stopped);
  expect(error.message).toBe("Stopped at file 4 of 8 (pano). BitLogin did not save it. Continue picks up there.");
  expect(error.at).toBe(3);
  expect(run.log).not.toContain("post");
  expect(run.log).not.toContain("directories built");
  expect([...kept]).toEqual(["scene", "model", "tile 0,0"]);
  asked.length = 0;
  refuse = false;
  const again = world(kept);
  await publishRun(again.plan, oneAtATime(saveFile, () => {}), () => {});
  expect(asked).toEqual(["pano", "pano-soft", "gallery", "region index 0,0", "region index 1,1"]);
  expect(again.log.at(-1)).toBe("post");
});

it("keeps files saved past a bad one so Continue never asks for them again", async () => {
  const kept = new Set<string>();
  const { plan, log } = world(kept);
  const error = await publishRun(plan, oneAtATime(async (f) => (f.name === "model" ? { ...saved(), private: true } : saved()), () => {}),
    () => {}).catch((e) => e);
  expect(error).toBeInstanceOf(Stopped);
  expect(error.message).toMatch(/^Stopped at file 2 of 8 \(model\)\. Public file save was not confirmed\./);
  expect(kept.has("model")).toBe(false);
  expect([...kept]).toEqual(["scene", "tile 0,0", "pano", "pano-soft", "gallery"]);
  expect(log).not.toContain("post");
});

it("turns a thrown save into a stop but lets a changed world end the run", async () => {
  const { plan } = world();
  const failing = oneAtATime(async (f) => {
    if (f.name === "tile 0,0") throw Error("Network down.");
    return saved();
  }, () => {});
  await expect(publishRun(plan, failing, () => {})).rejects.toThrow("Stopped at file 3 of 8 (tile 0,0). Network down.");
  let changed = false;
  const second = world();
  second.plan.check = () => {
    if (changed) throw Error("Review the current revision again.");
  };
  const error = await publishRun(second.plan, oneAtATime(async () => {
    changed = true;
    return saved();
  }, second.plan.check), () => {}).catch((e) => e);
  expect(error).not.toBeInstanceOf(Stopped);
  expect(error.message).toBe("Review the current revision again.");
  expect(second.log).not.toContain("post");
});

it("checks a file verified earlier by reading it back instead of saving it again", async () => {
  const { plan } = world();
  const first = plan.first;
  const reuse = vi.fn(async () => true);
  plan.first = async () => (await first()).map((f) => (f.name === "model" ? { ...f, reuse } : f));
  const asked: string[] = [];
  await publishRun(plan, oneAtATime(async (f) => (asked.push(f.name), saved()), () => {}), () => {});
  expect(reuse).toHaveBeenCalledOnce();
  expect(asked).not.toContain("model");
  expect(asked).toHaveLength(7);
});

it("runs each phase as one batch ask, the second with the post, and resumes after a partial batch", async () => {
  const kept = new Set<string>();
  const calls: { names: string[]; post?: boolean }[] = [];
  let cut = 2;
  const saveFiles: SaveFiles = vi.fn(async (ask, progress) => {
    calls.push({ names: ask.files.map((f) => f.name), post: ask.post });
    const n = Math.min(cut, ask.files.length);
    for (let i = 1; i <= n; i++) progress?.(i, ask.files.length);
    return { files: ask.files.map((_, i) => (i < n ? batched() : null)), partial: n < ask.files.length, reason: null };
  });
  const first = world(kept);
  const reports: Progress[] = [];
  const error = await publishRun(first.plan, inOneAsk(saveFiles, one, "Publish Lantern Tarn"), (p) => reports.push({ ...p }))
    .catch((e) => e);
  expect(error).toBeInstanceOf(Stopped);
  expect(error.message).toMatch(/^Stopped at file 3 of 8 \(tile 0,0\)\. BitLogin did not save it\./);
  expect(calls).toEqual([{ names: ["scene", "model", "tile 0,0", "pano", "pano-soft", "gallery"], post: false }]);
  expect(reports.some((p) => p.done === 2 && p.sent === 2000)).toBe(true);
  expect(first.log).not.toContain("post");
  cut = 99;
  const second = world(kept);
  await publishRun(second.plan, inOneAsk(saveFiles, one, "Publish Lantern Tarn"), () => {});
  expect(calls.slice(1)).toEqual([
    { names: ["tile 0,0", "pano", "pano-soft", "gallery"], post: false },
    { names: ["region index 0,0", "region index 1,1"], post: true },
  ]);
  expect(second.log.at(-1)).toBe("post");
});

it("keeps batches inside BitLogin's limits, saves big clips alone, and shows a partial batch's reason", async () => {
  const many = (n: number, size: number, tag: string) =>
    Array.from({ length: n }, (_, i) => ({ name: tag + i, type: "image/webp", size, hash: tag + i, read: () => new Uint8Array(1) }));
  const calls: { n: number; post?: boolean }[] = [];
  const single: string[] = [];
  const saveFiles: SaveFiles = async (ask) => {
    calls.push({ n: ask.files.length, post: ask.post });
    return { files: ask.files.map(() => batched(1)), partial: false, reason: null };
  };
  const saveOne = async (f: { name: string }) => (single.push(f.name), saved(1));
  const files = [...many(250, 1, "leaf"), ...many(1, 30e6, "clip"), ...many(3, 90e6, "big"), ...many(2, 10e6, "pic")];
  const ticks: number[] = [];
  const result = await inOneAsk(saveFiles, saveOne, "t")(files, (done) => ticks.push(done), true);
  expect(result.partial).toBeUndefined();
  expect(result.files).toHaveLength(256);
  // 200 + 50 small, the 30 MB clip and each 90 MB file alone, then the two pictures; the post rides the last batch.
  expect(calls.map((c) => [c.n, c.post])).toEqual([[200, false], [50, false], [2, true]]);
  expect(single).toEqual(["clip0", "big0", "big1", "big2"]);
  expect(ticks.at(-1)).toBe(256);
  const short: SaveFiles = async (ask) => ({
    files: ask.files.map((_, i) => (i ? null : batched())), partial: true, reason: "full",
  });
  await expect(publishRun(world().plan, inOneAsk(short, saveOne, "t"), () => {}))
    .rejects.toThrow("Stopped at file 2 of 8 (model). Your file space is full. Continue picks up there.");
});

it("treats a refused or failed batch as a stop at its first file", async () => {
  const { plan } = world();
  await expect(publishRun(plan, inOneAsk(async () => null, one, "t"), () => {})).rejects.toThrow(/^Stopped at file 1 of 8 \(scene\)/);
  await expect(publishRun(world().plan, inOneAsk(async () => { throw Error("Closed."); }, one, "t"), () => {}))
    .rejects.toThrow("Stopped at file 1 of 8 (scene). Closed.");
});

it("keeps the files a batch saved past a gap, and says the answer did not match", async () => {
  const kept = new Set<string>();
  const gap: SaveFiles = async (ask) => ({
    files: ask.files.map((f) => (f.name === "model" ? null : batched())), partial: true, reason: "not-these-bytes",
  });
  await expect(publishRun(world(kept).plan, inOneAsk(gap, one, "t"), () => {}))
    .rejects.toThrow("Stopped at file 2 of 8 (model). BitLogin's answer did not match this file. Continue picks up there.");
  expect([...kept].sort()).toEqual(["gallery", "pano", "pano-soft", "scene", "tile 0,0"]);
});

it("asks for a press, not a retry, when a question could not open without one", async () => {
  const activation = { isActive: true };
  vi.stubGlobal("navigator", { userActivation: activation });
  const kept = new Set<string>();
  // A browser's window rule: one question for each press.
  const windowed = <T>(answer: T) => {
    if (!activation.isActive) return null;
    activation.isActive = false;
    return answer;
  };
  const each = oneAtATime(async () => windowed(saved()), () => {});
  await expect(publishRun(world(kept).plan, each, () => {}))
    .rejects.toThrow("Saved 1 of 8. BitLogin needs one more press to ask about the rest.");
  // The batch: one press for the files, one for the directories and the post.
  const batch: SaveFiles = async (ask) => windowed({ files: ask.files.map(() => batched()), partial: false, reason: null });
  activation.isActive = true;
  await expect(publishRun(world(kept).plan, inOneAsk(batch, one, "t"), () => {}))
    .rejects.toThrow("Saved 6 of 8. BitLogin needs one more press to ask about the rest.");
  activation.isActive = true;
  const last = world(kept);
  await publishRun(last.plan, inOneAsk(batch, one, "t"), () => {});
  expect(last.log.at(-1)).toBe("post");
  // With a press behind it, a "no" is a no.
  activation.isActive = true;
  await expect(publishRun(world().plan, inOneAsk(async () => null, one, "t"), () => {}))
    .rejects.toThrow("Stopped at file 1 of 8 (scene). BitLogin did not save it. Continue picks up there.");
});

it("sends files with the same bytes once and gives the answer to each place", async () => {
  const { plan, log } = world();
  const first = plan.first;
  plan.first = async () => (await first()).map((f) => (f.name === "gallery" ? { ...f, hash: "hash of pano" } : f));
  const asked: string[][] = [], reports: Progress[] = [];
  const batch: SaveFiles = async (ask, progress) => {
    asked.push(ask.files.map((f) => f.name));
    ask.files.forEach((_, i) => progress?.(i + 1, ask.files.length));
    return { files: ask.files.map(() => batched()), partial: false, reason: null };
  };
  await publishRun(plan, inOneAsk(batch, one, "t"), (p) => reports.push({ ...p }));
  expect(asked[0]).toEqual(["scene", "model", "tile 0,0", "pano", "pano-soft"]);
  expect(log).toContain("accept pano");
  expect(log).toContain("accept gallery");
  expect(reports.at(-1)).toMatchObject({ stage: "post", done: 8, total: 8 });
  const each: string[] = [];
  const again = world();
  const files = again.plan.first;
  again.plan.first = async () => (await files()).map((f) => (f.name === "gallery" ? { ...f, hash: "hash of pano" } : f));
  await publishRun(again.plan, oneAtATime(async (f) => (each.push(f.name), saved()), () => {}), () => {});
  expect(each).toHaveLength(7);
});

it("reads saved files back a few at a time", async () => {
  let open = 0, most = 0;
  const { plan } = world();
  const first = plan.first;
  plan.first = async () => (await first()).map((f) => ({ ...f, accept: async (x: SavedFile) => {
    most = Math.max(most, ++open);
    await new Promise((done) => setTimeout(done, 5));
    open--;
    return f.accept(x);
  } }));
  await publishRun(plan, oneAtATime(async () => saved(), () => {}), () => {});
  expect(most).toBe(4);
});

it("posts at once when every file is already confirmed", async () => {
  const kept = new Set(["scene", "model", "tile 0,0", "pano", "pano-soft", "gallery", "region index 0,0", "region index 1,1"]);
  const { plan, log } = world(kept);
  const many = vi.fn();
  await publishRun(plan, many, () => {});
  expect(many).not.toHaveBeenCalled();
  expect(log).toEqual(["directories built", "post"]);
});

it("saves release files under the same names and bytes as before and verifies each URL", async () => {
  const body = new Uint8Array([31, 139, 8, 0, 1, 2, 3]);
  const { sha256Hex } = await import("../src/voxel/canonical.js");
  const hash = await sha256Hex(body);
  const part: Pending = { slot: "tile", hash, bytes: body.length, decoded: 99, body,
    region: { cell: "1,2", part: 0, bounds: [0, 0, 1, 1], count: 1 } };
  const url = "https://files.example.org/" + hash;
  vi.stubGlobal("fetch", vi.fn(async (u: string) => (u === url ? new Response(body.slice()) : new Response(null, { status: 404 }))));
  const kept: Pin[] = [];
  const signer = { pubkey: "a".repeat(64), vr: [] as "files"[] };
  const upload = partUpload(part, signer, () => {}, (p) => kept.push(p));
  expect(upload).toMatchObject({ name: "forge-tile-" + hash.slice(0, 12) + ".gz", type: "application/gzip", size: body.length, label: "tile 1,2" });
  expect(publicFileName({ slot: "tile", hash, bytes: 1 }).name).toBe(upload.name);
  expect(upload.read()).toBe(body);
  expect(upload.reuse).toBeUndefined();
  await upload.accept({ size: body.length, private: false, url });
  expect(kept).toEqual([{ slot: "tile", hash, bytes: body.length, decoded: 99, region: part.region, url }]);
  await expect(upload.accept({ size: body.length, private: false, url: url + "0" })).rejects.toThrow(/could not be verified/);
  const again = partUpload(part, signer, () => {}, (p) => kept.push(p), { previous: kept[0] });
  expect(await again.reuse!()).toBe(true);
  expect(kept).toHaveLength(2);
  const moved = partUpload(part, signer, () => {}, (p) => kept.push(p), { previous: { ...kept[0], url: "https://files.example.org/" + "0".repeat(64) } });
  expect(await moved.reuse!()).toBe(false);
});

function map() {
  const r = newRecipe(42, 640);
  const axis = [-260000, -130000, 17000, 130000, 260000];
  for (const x of axis) for (const z of axis) {
    const pointsMm: Stroke["pointsMm"] = [[x, -7000, z]];
    r.edits.push({ id: r.edits.length + 1, op: "add", radiusMm: 250, pointsMm });
  }
  return r;
}
it("expects the region directories a release will add, and none already verified this visit", async () => {
  const r: Recipe = map();
  const recipe = checked(r);
  const doc: Document = { recipe, info: { world: "c".repeat(24), name: "Directory", seed: r.seed, count: r.edits.length,
    date: 1, parent: null, root: await stateRoot(recipe), thumb: thumbnail([], recipe) } };
  const parts = await split(doc, true);
  const pins = parts.map(({ body, ...p }) => ({ ...p, url: "https://files.example.org/" + p.hash }));
  const dirs = await branches(pins);
  expect(dirs.length).toBeGreaterThan(0);
  const none = await expectedIndexes(parts, new Map());
  expect(none.files).toBe(dirs.length);
  expect(none.bytes).toBeGreaterThan(0);
  const verified = new Map<string, Pin>(pins.map((p) => [p.hash, p]));
  for (const { body, ...d } of dirs) verified.set(d.hash, { ...d, url: "https://files.example.org/" + d.hash });
  expect(await expectedIndexes(parts, verified)).toEqual({ files: 0, bytes: 0 });
  expect(await expectedIndexes(parts.slice(0, 1), new Map())).toEqual({ files: 0, bytes: 0 });
});

it("says what one press publishes, and offers Continue after a stop", () => {
  expect(reviewLine("Lantern Tarn", { files: 23, bytes: 3_400_000 }, 0)).toBe(
    "“Lantern Tarn” · 23 files to Blossom (3.4 MB), then one public post. One press here; BitLogin asks about each file. Files stay public if you stop.");
  expect(reviewLine("Lantern Tarn", { files: 23, bytes: 3_400_000 }, 0, 2)).toContain("BitLogin asks twice: the files, then their index and the post.");
  expect(reviewLine("Pond", { files: 3, bytes: 3000 }, 0, 1)).toContain("BitLogin asks once.");
  expect(reviewLine("Pond", { files: 0, bytes: 0 }, 9, 0)).not.toContain("BitLogin");
  expect(reviewLine("Pond", { files: 1, bytes: 380 }, 4)).toContain("1 file to Blossom (1 KB), then one public post. 4 already verified.");
  expect(publishLabel({ files: 17, bytes: 120_000 }, false, false)).toBe("Upload 17 files (120 KB) and publish");
  expect(publishLabel({ files: 19, bytes: 1_250_000 }, true, false)).toBe("Upload 19 files (1.3 MB) and post for door review");
  expect(publishLabel({ files: 12, bytes: 80_000 }, false, true)).toBe("Continue · upload 12 files (80 KB) and publish");
  expect(publishLabel({ files: 0, bytes: 0 }, false, false)).toBe("Publish public Nostr post");
  expect(publishLabel({ files: 0, bytes: 0 }, true, true)).toBe("Continue · Publish public post for door review");
  expect(progressLine({ stage: "upload", done: 6, total: 23, sent: 1_200_000, bytes: 3_400_000 })).toBe("Uploading 7 of 23 · 1.2 of 3.4 MB");
});
