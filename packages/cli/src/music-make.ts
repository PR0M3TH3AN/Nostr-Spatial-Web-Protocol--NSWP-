/**
 * `nswp music make <work>` (protocol/18-performances.md, "Parts a world serves made"): each instrument's part (the
 * organ, the strings: first, by FluidSynth with the soundfonts the work names) and each singer's part of a work the
 * world has brought in (`nswp music add`), made once on the builder's machine, so a visitor hears the choir's own voices
 * and its organ within seconds instead of waiting while their device makes each one.
 *
 * The parts are made by the same engine a visitor's device would use (the archive's render library and its Chimera
 * notes engine, served from the world's own music kit), in headless Chrome, as the world's `npm run preview` opens its
 * pictures: nothing is fetched from anywhere, every file is served to the browser from disk. Each part is encoded by
 * the browser's own Opus encoder (WebCodecs), written as WebM (`webm-opus.ts`) into `music/<work>/parts/<singer>.webm`,
 * decoded back with Web Audio's `decodeAudioData` and compared with what was made (its length, and that it starts at
 * the work's second 0), and pinned with its SHA-256 in `music/<work>/parts.json` beside `fetched.json`.
 *
 * It needs `playwright-core` (the world template has it for its pictures) and Google Chrome, or the Chromium
 * playwright keeps.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { KIT_VERSION, MADE_PARTS_BITRATE, MADE_PARTS_CODEC, MADE_PARTS_FORMAT, madePartPieceEnds, parseMadeParts, type MadePart, type MadePartPiece, type MadeParts } from "@nswp/core";
import { musicCastFit, musicCheck, musicPerformersHeard, type MusicAddResult } from "./music-add.js";
import { webmOpus } from "./webm-opus.js";

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/**
 * A part's file in pieces, each pinned (`madePartPieceEnds`: the header and its first 10 s, then each doubling the music
 * so far), so a visitor's device plays its opening while the rest comes. None where the file is one piece.
 */
export function piecesOf(file: Uint8Array): MadePartPiece[] | null {
  const ends = madePartPieceEnds(file);
  if (ends.length < 2) return null;
  return ends.map((end, i) => {
    const from = i ? ends[i - 1]! : 0;
    return { bytes: end - from, sha256: sha(file.subarray(from, end)) };
  });
}
const PAGE = "https://music.make";
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".wasm": "application/wasm", ".sf2": "application/octet-stream", ".webm": "audio/webm" };

export interface MusicMakeOptions {
  world: string;
  /** The music kit (the engine and render library): where it is looked for unless said. */
  kit?: string;
  /** Bits a second for each part (MADE_PARTS_BITRATE). */
  bitrate?: number;
  /** Parts made at once. */
  workers?: number;
  /** Each line as it happens, for a long run. */
  say?: (line: string) => void;
}

/**
 * Where the music kit is for a world: its own vendored copy (a world made from the template: vendor/nswp/music/), the
 * one beside this command where it is vendored (vendor/nswp/music/ beside nswp-cli.js), or the kit's own
 * (packages/sdk/assets/music/, for the kit's own sites).
 */
export function musicKitFor(world: string, here = dirname(fileURLToPath(import.meta.url))): string | null {
  const ways = [join(world, "vendor", "nswp", "music"), join(here, "music"), join(here, "..", "..", "sdk", "assets", "music")];
  return ways.find((d) => existsSync(join(d, "provenance.json")) && existsSync(join(d, "render", "renderer.js"))) ?? null;
}

/**
 * What a work's parts are made by, as `from.engine` pins it: the kit's pins (its provenance.json) of the files that make
 * them, and nothing else. The choir's Chimera engine as the work's render.json chooses it (its own `choir.engine`, else
 * the kit's `chimera`, as the archive's library does: render/engine-selection.js) with the library's files that load and
 * run it; where it has an orchestra, FluidSynth with the library's files that run it, and the soundfonts its parts name
 * (as its fetched.json pins them). Their SHA-256 together, path and pin sorted by path: another engine added to the kit,
 * or one changed that this work doesn't use, leaves it as it was.
 */
export function madeEngineOf(kit: string, dir: string): { pin: string; files: [path: string, sha256: string][]; missing: string[] } {
  const read = <T>(f: string, or: T): T => (existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as T) : or);
  const prov = read<{ files?: { path: string; sha256: string }[] }>(join(kit, "provenance.json"), {});
  const pinOf = new Map((prov.files ?? []).map((f) => [f.path, f.sha256]));
  const engines = read<Record<string, { wasm?: string; js?: string }>>(join(kit, "engine", "engines.json"), {});
  const render = read<{ choir?: { parts?: unknown[]; engine?: { wasm?: string } }; orchestra?: { parts?: unknown[] } }>(join(dir, "render.json"), {});
  const fetched = read<{ soundfonts?: { file: string; sha256: string }[] }>(join(dir, "fetched.json"), {});
  const want: string[] = [];
  if (render.choir?.parts?.length) {
    const wasm = render.choir.engine?.wasm ?? engines.chimera?.wasm;
    want.push(wasm ? `engine/${wasm}` : "engine/(the chimera engine engines.json names)", "render/chimera-engine.js", "render/chimera-worker.js");
  }
  const files: [string, string][] = [];
  if (render.orchestra?.parts?.length) {
    const f = engines.fluidsynth;
    want.push(f?.js ? `engine/${f.js}` : "engine/(fluidsynth's js)", f?.wasm ? `engine/${f.wasm}` : "engine/(fluidsynth's wasm)", "render/fluid-core.js", "render/fluid-worker.js");
    for (const sf of fetched.soundfonts ?? []) if (sf.file.endsWith(".sf2")) files.push([sf.file, sf.sha256]);
  }
  const missing = want.filter((p) => !pinOf.has(p));
  for (const p of want) if (pinOf.has(p)) files.push([p, pinOf.get(p)!]);
  files.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { pin: sha(new TextEncoder().encode(JSON.stringify({ madeBy: files }))), files, missing };
}

/** The made parts, or their pieces, that aren't as parts.json pins them. */
function partsNotAsPinned(dir: string, made: MadeParts): MadePart[] {
  return made.parts.filter((p) => {
    const at = join(dir, p.file);
    if (!existsSync(at)) return true;
    const b = new Uint8Array(readFileSync(at));
    if (b.length !== p.bytes || sha(b) !== p.sha256) return true;
    // Its pieces, where it has them: each as pinned.
    let from = 0;
    return !!p.pieces?.some((x) => sha(b.subarray(from, (from += x.bytes))) !== x.sha256);
  });
}

/** What a made parts.json says is wrong with the parts beside it: their files, and whether the work or engine changed since. */
export function madePartsProblems(id: string, world: string, kit: string | null): string[] {
  const dir = join(world, "music", id);
  const file = join(dir, "parts.json");
  if (!existsSync(file)) return [];
  const read = parseMadeParts(JSON.parse(readFileSync(file, "utf8")));
  if (!read.ok) return [`music/${id}/parts.json: ${read.errors.map((e) => e.message).join(" ")}`];
  const made = read.value;
  const out: string[] = [];
  const bad = partsNotAsPinned(dir, made);
  if (bad.length) out.push(`music/${id}: made parts not as pinned: ${bad.map((p) => p.file).join(", ")}. Make them again: nswp music make ${id}`);
  const pins = JSON.parse(readFileSync(join(dir, "fetched.json"), "utf8")) as { files: { file: string; sha256: string }[] };
  const pin = (f: string) => pins.files.find((p) => p.file === f)?.sha256 ?? "";
  const engine = kit && existsSync(join(kit, "provenance.json")) ? madeEngineOf(kit, dir) : null;
  if (made.from.render !== pin("render.json") || made.from.data !== pin("data.json")) out.push(`music/${id}: its made parts are from an earlier copy of the work. Make them again: nswp music make ${id}`);
  else if (engine?.missing.length) out.push(`music/${id}: the music kit carries none of ${engine.missing.join(", ")}, which make its parts.`);
  else if (engine && made.from.engine !== engine.pin) out.push(`music/${id}: its made parts are from another version of the music engine (${engine.files.map((f) => f[0]).join(", ")}). Make them again: nswp music make ${id}`);
  return out;
}

/**
 * `nswp music make <work> --repin`: a work's made parts pinned to what makes them as this kit pins it (`madeEngineOf`), without
 * making them again. For parts made before `from.engine` pinned only those files (it was the whole kit's
 * provenance.json): the builder says it only where the files that made them are, byte for byte, the kit's today. It
 * refuses unless the work's files and every part (and each of its pieces) are as pinned.
 */
export function musicRepin(id: string, where: string, kitDir?: string): MusicAddResult {
  if (!/^[a-z0-9-]{3,120}$/.test(id)) return { ok: false, said: ["Name a work by its id, as its folder in music/ is named."] };
  const world = resolve(where);
  const dir = join(world, "music", id);
  const file = join(dir, "parts.json");
  if (!existsSync(file)) return { ok: false, said: [`music/${id}: no made parts to pin (no parts.json).`] };
  const pinned = musicCheck(id, world);
  if (!pinned.ok) return pinned;
  const read = parseMadeParts(JSON.parse(readFileSync(file, "utf8")));
  if (!read.ok) return { ok: false, said: [`music/${id}/parts.json: ${read.errors.map((e) => e.message).join(" ")}`] };
  const made = read.value;
  const bad = partsNotAsPinned(dir, made);
  if (bad.length) return { ok: false, said: [`music/${id}: made parts not as pinned: ${bad.map((p) => p.file).join(", ")}. Nothing was changed: make them again, nswp music make ${id}`] };
  const pins = JSON.parse(readFileSync(join(dir, "fetched.json"), "utf8")) as { files: { file: string; sha256: string }[] };
  const pin = (f: string) => pins.files.find((p) => p.file === f)?.sha256 ?? "";
  if (made.from.render !== pin("render.json") || made.from.data !== pin("data.json")) return { ok: false, said: [`music/${id}: its made parts are from an earlier copy of the work. Nothing was changed: make them again, nswp music make ${id}`] };
  const kit = kitDir ? resolve(kitDir) : musicKitFor(world);
  if (!kit || !existsSync(join(kit, "provenance.json"))) return { ok: false, said: ["No music kit found: a world from the template has it at vendor/nswp/music/; else say where with --kit <folder>."] };
  const engine = madeEngineOf(kit, dir);
  if (engine.missing.length) return { ok: false, said: [`music/${id}: the music kit carries none of ${engine.missing.join(", ")}, which make its parts. Nothing was changed.`] };
  const files = `${engine.files.map(([p, h]) => `${p} ${h.slice(0, 12)}`).join(", ")}`;
  if (made.from.engine === engine.pin) return { ok: true, said: [`music/${id}: already pinned to what makes it: ${files}.`] };
  const raw = JSON.parse(readFileSync(file, "utf8")) as MadeParts;
  raw.from.engine = engine.pin;
  writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`);
  return { ok: true, said: [`music/${id}: ${made.parts.length} made parts, each as pinned, now pinned to what makes them: ${files}. Nothing was made again.`] };
}

/**
 * `nswp music check`: its files as pinned, every performer heard (none silent unless it rests), whether it fits the
 * first served work's cast, and the made parts too where there are any.
 */
export function musicCheckAll(id: string, world: string): MusicAddResult {
  const checked = musicCheck(id, world);
  if (!checked.ok) return checked;
  // Every performer heard: none silent unless it says it rests.
  const heard = musicPerformersHeard(id, world);
  if (!heard.ok) return { ok: false, said: [...checked.said, ...heard.said] };
  const pins = { ok: true, said: [...checked.said, ...heard.said] };
  const cast = musicCastFit(id, world);
  if (cast && !cast.ok) return { ok: false, said: [...pins.said, ...cast.said] };
  const r = cast ? { ok: true, said: [...pins.said, ...cast.said] } : pins;
  if (!existsSync(join(world, "music", id, "parts.json"))) return r;
  const problems = madePartsProblems(id, world, musicKitFor(world));
  if (problems.length) return { ok: false, said: [...r.said, ...problems] };
  const made = JSON.parse(readFileSync(join(world, "music", id, "parts.json"), "utf8")) as MadeParts;
  return { ok: true, said: [...r.said, `music/${id}: ${made.parts.length} made parts, each as pinned, from this copy of the work and engine.`] };
}

/**
 * How far a part decoded back is from what was made, in samples (0: it starts at the work's second 0; less than 0:
 * earlier), as the page `nswp music make` makes parts in measures it (its own source is put into the page). Over the
 * part's loudest half seconds, `LAG_WINDOWS` of them, each made window against the decoded part shifted by each lag
 * within a tenth of a second, the correlation normalised by both sides' energy, summed: the lag that fits best. One
 * window, unnormalised, slipped a whole period on a held note growing louder (the Rose's A3: 85, its true 24 early
 * plus an alto's 109-sample period), the louder decoded half second outweighing the closer fit.
 */
export function lagOf(made: Float32Array, back: Float32Array): number {
  const win = 24000;
  const reach = 2400;
  const most = 6;
  const step = 4;
  const wins: { at: number; e: number }[] = [];
  for (let i = reach; i + win + reach < made.length; i += win) {
    let e = 0;
    for (let k = 0; k < win; k += 8) e += made[i + k]! * made[i + k]!;
    wins.push({ at: i, e });
  }
  wins.sort((x, y) => y.e - x.e);
  const loud = wins.slice(0, most).filter((w) => w.e > 0);
  // Whole windows and none with sound (a silent part): nothing to measure by, so it is where it was made.
  if (wins.length && !loud.length) return 0;
  // A part too short for a whole window: what there is of it, within the reach.
  const n = loud.length ? win : Math.max(0, made.length - 2 * reach);
  if (!loud.length) loud.push({ at: reach, e: 0 });
  if (n <= 0) return 0;
  // Each window's own loudness, the same at every lag: summed once, not once a lag.
  const own = loud.map((w) => {
    let mm = 0;
    for (let k = 0; k < n; k += step) mm += made[w.at + k]! * made[w.at + k]!;
    return mm;
  });
  let best = 0;
  let bestScore = -Infinity;
  for (let lag = -reach; lag <= reach; lag++) {
    let score = 0;
    for (let j = 0; j < loud.length; j++) {
      const at = loud[j]!.at;
      const mm = own[j]!;
      let c = 0;
      let bb = 0;
      for (let k = 0; k < n; k += step) {
        const x = made[at + k]!;
        const y = back[at + k + lag] ?? 0;
        c += x * y;
        bb += y * y;
      }
      score += mm > 0 && bb > 0 ? c / Math.sqrt(mm * bb) : 0;
    }
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  // Nothing to measure by (a silent part): it is where it was made.
  return bestScore > 0 ? best : 0;
}

/** The page the parts are made in: the library's own steps, as the kit's `makeSingerParts` takes them (packages/sdk/src/music-make-parts.ts). */
export const MAKE_PAGE_SCRIPT = `
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
async function encode(samples, rate, bitrate) {
  const packets = [];
  let head = null;
  let failed = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      packets.push({ t: chunk.timestamp, data: b64(data) });
      const d = meta && meta.decoderConfig && meta.decoderConfig.description;
      if (d && !head) head = b64(d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
    },
    error: (e) => (failed = e),
  });
  enc.configure({ codec: "opus", sampleRate: rate, numberOfChannels: 1, bitrate, opus: { application: "audio" } });
  for (let i = 0; i < samples.length; i += rate) {
    const part = samples.slice(i, Math.min(samples.length, i + rate));
    const data = new AudioData({ format: "f32-planar", sampleRate: rate, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round((i / rate) * 1e6), data: part });
    enc.encode(data);
    data.close();
  }
  await enc.flush();
  enc.close();
  if (failed) throw failed;
  return { head, packets };
}
const lagOf = ${lagOf.toString()};
window.makeParts = async (work, bitrate, workers) => {
  const base = "/music/kit/render/";
  const [lib, core, pool, store] = await Promise.all([import(base + "renderer.js"), import(base + "core.js"), import(base + "pool.js"), import(base + "store.js")]);
  const r = await lib.Renderer.open({ workBase: "/music/" + work + "/", engineBase: "/music/kit/engine/", store: await store.StemStore.open({ memory: true }) });
  const ctx = r._ctx(undefined, r.choirParts.map((p) => p.id));
  const most = Math.max(0, ...r.choirParts.map((p) => p.singerList.length));
  const singers = [];
  for (let i = 0; i < most; i++) for (const part of r.choirParts) if (i < part.singerList.length) singers.push({ s: part.singerList[i], section: part.id, voice: part.voice });
  // The instruments first (the organ, the strings): quick, by FluidSynth with the soundfonts the work names, as a
  // visitor's device would make them (makeInstrumentParts), each folded to mono.
  const orch = r.events ? r.orchParts : [];
  await window.handOrder([...orch.map((p) => ({ singer: p.id, section: p.id, kind: "instrument" })), ...singers.map((x) => ({ singer: x.s.id, section: x.section }))]);
  if (orch.length) {
    const fluid = new pool.WorkerPool(1);
    try {
      const wasm = await r._fluidWasm();
      let first = true;
      const sent = new Set();
      for (const p of orch) {
        const begun = performance.now();
        const sf2s = await Promise.all(p.instruments.map((i) => r._sf2(i)));
        const ev = r.events.parts[p.evIndex];
        const res = await fluid.run("fluid", () => {
          const sf2 = {};
          p.instruments.forEach((i, k) => { if (!sent.has(i)) { sf2[i] = sf2s[k]; sent.add(i); } });
          const msg = { engineJs: r.engineBase + r.engines.fluidsynth.js, sf2, instruments: p.instruments, events: ev.events, nFrames: r.events.n_frames, rate: r.rate, synth: (r.render.orchestra && r.render.orchestra.synth) || {} };
          if (first) { msg.wasm = wasm; first = false; }
          return { msg };
        });
        const mono = new Float32Array(res.stem.length >> 1);
        for (let i = 0; i < mono.length; i++) mono[i] = 0.5 * (res.stem[2 * i] + res.stem[2 * i + 1]);
        const made = Math.round((performance.now() - begun) / 1000);
        const { head, packets } = await encode(mono, r.rate, bitrate);
        const file = await window.handPart({ singer: p.id, section: p.id, kind: "instrument", rate: r.rate, frames: mono.length, head, packets, made });
        const bytes = await (await fetch("/music/" + work + "/" + file, { cache: "no-store" })).arrayBuffer();
        const back = (await new OfflineAudioContext(1, 1, r.rate).decodeAudioData(bytes)).getChannelData(0);
        await window.handCheck({ singer: p.id, frames: mono.length, decoded: back.length, lag: lagOf(mono, back) });
      }
    } finally { fluid.cancel(); }
  }
  if (!singers.length) return;
  const mod = await r._chimeraModule();
  const workerPool = new pool.WorkerPool(workers);
  let next = 0;
  const one = async () => {
    while (next < singers.length) {
      const { s, section, voice } = singers[next++];
      const begun = performance.now();
      const inp = await r._input(s);
      const jsonText = core.applyOverrides(inp.text, inp.json, ctx.voice);
      const res = await workerPool.run("chimera", (wm) => { const msg = { jsonText, voice }; if (!wm.module) { msg.module = mod; wm.module = true; } return { msg }; });
      const made = Math.round((performance.now() - begun) / 1000);
      const { head, packets } = await encode(res.samples, res.rate, bitrate);
      const file = await window.handPart({ singer: s.id, section, rate: res.rate, frames: res.samples.length, head, packets, made });
      const bytes = await (await fetch("/music/" + work + "/" + file, { cache: "no-store" })).arrayBuffer();
      const back = (await new OfflineAudioContext(1, 1, res.rate).decodeAudioData(bytes)).getChannelData(0);
      await window.handCheck({ singer: s.id, frames: res.samples.length, decoded: back.length, lag: lagOf(res.samples, back) });
    }
  };
  try { await Promise.all(Array.from({ length: Math.max(1, workers) }, one)); } finally { workerPool.cancel(); }
};
document.title = "ready";
`;

/** playwright-core: the world's own (the template has it), else one beside this command. */
async function playwright(world: string): Promise<{ chromium: { launch(o: object): Promise<Browser> } } | null> {
  for (const from of [join(resolve(world), "package.json"), fileURLToPath(import.meta.url)]) {
    try {
      const at = createRequire(from).resolve("playwright-core");
      const m = (await import(pathToFileURL(at).href)) as { chromium?: unknown; default?: { chromium?: unknown } };
      const chromium = (m.chromium ?? m.default?.chromium) as { launch(o: object): Promise<Browser> } | undefined;
      if (chromium) return { chromium };
    } catch {
      /* the next */
    }
  }
  return null;
}

interface Route {
  request(): { url(): string };
  fulfill(o: { status: number; body?: Buffer | string; headers?: Record<string, string> }): Promise<void>;
}
interface Page {
  route(url: string, handler: (r: Route) => Promise<void>): Promise<void>;
  exposeFunction(name: string, fn: (...a: never[]) => unknown): Promise<void>;
  goto(url: string): Promise<unknown>;
  waitForFunction(fn: string): Promise<unknown>;
  evaluate<T>(fn: string): Promise<T>;
  on(event: "console" | "pageerror", fn: (x: { text?(): string; message?: string }) => void): void;
}
interface Browser {
  newPage(): Promise<Page>;
  close(): Promise<void>;
}

/**
 * `nswp music make <work> --pieces`: pins the parts already made in pieces, from their files as they are (each checked
 * against its pin first), without making them again, so a visitor's device plays each part's opening while the rest
 * comes. Only parts.json changes.
 */
export function musicPieces(id: string, o: { world: string }): MusicAddResult {
  if (!/^[a-z0-9-]{3,120}$/.test(id)) return { ok: false, said: ["Name a work by its id, as its folder in music/ is named."] };
  const dir = join(resolve(o.world), "music", id);
  const file = join(dir, "parts.json");
  if (!existsSync(file)) return { ok: false, said: [`music/${id} has no made parts to pin in pieces. Make them: nswp music make ${id}`] };
  const read = parseMadeParts(JSON.parse(readFileSync(file, "utf8")));
  if (!read.ok) return { ok: false, said: [`music/${id}/parts.json: ${read.errors.map((e) => e.message).join(" ")}`] };
  const parts: MadePart[] = [];
  for (const p of read.value.parts) {
    const at = join(dir, p.file);
    const b = existsSync(at) ? new Uint8Array(readFileSync(at)) : null;
    if (!b || b.length !== p.bytes || sha(b) !== p.sha256) return { ok: false, said: [`music/${id}/${p.file} is not as pinned. Make the parts again: nswp music make ${id}. Nothing was changed.`] };
    const { pieces: _was, ...rest } = p;
    const pieces = piecesOf(b);
    parts.push({ ...rest, ...(pieces ? { pieces } : {}) });
  }
  const made: MadeParts = { ...read.value, parts };
  const check = parseMadeParts(made);
  if (!check.ok) return { ok: false, said: [`music/${id}: ${check.errors.map((e) => e.message).join(" ")} Nothing was changed.`] };
  writeFileSync(file, `${JSON.stringify(made, null, 2)}\n`);
  const counts = parts.map((p) => p.pieces?.length ?? 1);
  return { ok: true, said: [`music/${id}/parts.json: ${parts.length} parts pinned in pieces (${Math.min(...counts)}–${Math.max(...counts)} a part, the first the header and 10 s), from their files as they are. A visitor's device plays each from its opening while the rest comes.`] };
}

/** Makes every instrument's and singer's part of `id` into `music/<id>/parts/`, and pins them in parts.json. */
export async function musicMake(id: string, o: MusicMakeOptions): Promise<MusicAddResult> {
  const said: string[] = [];
  const say = o.say ?? (() => {});
  if (!/^[a-z0-9-]{3,120}$/.test(id)) return { ok: false, said: ["Name a work by its id, as its folder in music/ is named."] };
  const world = resolve(o.world);
  const dir = join(world, "music", id);
  const pinned = musicCheck(id, world);
  if (!pinned.ok) return { ok: false, said: [...pinned.said, `Bring it in first: nswp music add ${id}`] };
  const kit = o.kit ? resolve(o.kit) : musicKitFor(world);
  if (!kit || !existsSync(join(kit, "render", "renderer.js"))) return { ok: false, said: ["No music kit found: a world from the template has it at vendor/nswp/music/ (kit 0.136.0 on); else say where with --kit <folder>."] };
  const engineMissing = madeEngineOf(kit, dir).missing;
  if (engineMissing.length) return { ok: false, said: [`music/${id}: the music kit carries none of ${engineMissing.join(", ")}, which make its parts.`] };
  const bitrate = o.bitrate ?? MADE_PARTS_BITRATE.usual;
  if (!Number.isInteger(bitrate) || bitrate < MADE_PARTS_BITRATE.least || bitrate > MADE_PARTS_BITRATE.most) return { ok: false, said: [`The bit rate is ${MADE_PARTS_BITRATE.least} to ${MADE_PARTS_BITRATE.most} bits a second.`] };
  const workers = Math.max(1, Math.min(8, o.workers ?? 4));
  const pw = await playwright(world);
  if (!pw) return { ok: false, said: ["This needs playwright-core, as `npm run preview` does: npm install playwright-core"] };

  let browser: Browser;
  try {
    browser = await pw.chromium.launch({ channel: "chrome", headless: true });
  } catch {
    try {
      browser = await pw.chromium.launch({ headless: true });
    } catch (e) {
      return { ok: false, said: [`No Chrome to make the parts in (Google Chrome, or the Chromium playwright keeps): ${String(e).split("\n")[0]}`] };
    }
  }
  const out = join(dir, "parts");
  const fresh = join(dir, `parts.making-${process.pid}`);
  rmSync(fresh, { recursive: true, force: true });
  mkdirSync(fresh, { recursive: true });
  const fontDir = join(world, "music", "kit", "engine", "instruments");
  const serve = (path: string): string | null => {
    const p = normalize(decodeURIComponent(path));
    const inside = (base: string, rest: string) => {
      const f = join(base, rest);
      return f.startsWith(base + sep) && existsSync(f) ? f : null;
    };
    if (p.startsWith("/music/kit/engine/instruments/")) return inside(fontDir, p.slice("/music/kit/engine/instruments/".length)) ?? inside(kit, p.slice("/music/kit/".length));
    if (p.startsWith("/music/kit/")) return inside(kit, p.slice("/music/kit/".length));
    if (p.startsWith(`/music/${id}/parts/`)) return inside(fresh, p.slice(`/music/${id}/parts/`.length));
    if (p.startsWith(`/music/${id}/`)) return inside(dir, p.slice(`/music/${id}/`.length));
    return null;
  };
  const parts = new Map<string, MadePart>();
  let order: { singer: string; section: string; kind?: "instrument" }[] = [];
  const bad: string[] = [];
  const begun = Date.now();
  try {
    const page = await browser.newPage();
    page.on("pageerror", (e) => bad.push(`the page: ${e.message ?? ""}`));
    await page.route(`${PAGE}/**`, async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/make.html") return route.fulfill({ status: 200, body: '<!doctype html><meta charset="utf-8"><title>making</title><script type="module" src="/make.js"></script>', headers: { "content-type": TYPES[".html"]! } });
      if (path === "/make.js") return route.fulfill({ status: 200, body: MAKE_PAGE_SCRIPT, headers: { "content-type": TYPES[".js"]! } });
      const file = serve(path);
      if (!file) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ status: 200, body: readFileSync(file), headers: { "content-type": TYPES[extname(file)] ?? "application/octet-stream" } });
    });
    await page.exposeFunction("handOrder", ((list: { singer: string; section: string; kind?: "instrument" }[]) => {
      order = list;
      const players = list.filter((x) => x.kind === "instrument");
      const singing = list.filter((x) => x.kind !== "instrument");
      say(`${players.length ? `${players.length} instrument part${players.length === 1 ? "" : "s"} to make first (${players.map((x) => x.singer).join(" ")}), then ` : ""}${singing.length} singers (${singing.map((x) => x.singer).join(" ")}), ${workers} at once`);
    }) as never);
    await page.exposeFunction("handPart", ((p: { singer: string; section: string; kind?: "instrument"; rate: number; frames: number; head: string | null; packets: { t: number; data: string }[]; made: number }) => {
      if (p.rate !== MADE_PARTS_CODEC.rate) throw new Error(`${p.singer} was made at ${p.rate} Hz, not ${MADE_PARTS_CODEC.rate}`);
      const name = p.singer.replace(/[^A-Za-z0-9_.-]/g, "_");
      const bytes = webmOpus({ head: p.head ? Buffer.from(p.head, "base64") : null, channels: 1, rate: p.rate, frames: p.frames, packets: p.packets.map((x) => ({ timestamp: x.t, data: Buffer.from(x.data, "base64") })), writer: `nswp music make (kit ${KIT_VERSION})` });
      writeFileSync(join(fresh, `${name}.webm`), bytes);
      const pieces = piecesOf(bytes);
      parts.set(p.singer, { singer: p.singer, section: p.section, ...(p.kind === "instrument" ? { kind: "instrument" as const } : {}), file: `parts/${name}.webm`, bytes: bytes.length, sha256: sha(bytes), seconds: Math.round((p.frames / p.rate) * 1000) / 1000, ...(pieces ? { pieces } : {}) });
      say(`${p.singer}: made in ${p.made} s, ${(bytes.length / 1e6).toFixed(2)} MB`);
      return `parts/${name}.webm`;
    }) as never);
    await page.exposeFunction("handCheck", ((c: { singer: string; frames: number; decoded: number; lag: number }) => {
      // Decoded back, it is as long as what was made (within an Opus frame or two at its end) and starts where it did.
      if (Math.abs(c.decoded - c.frames) > 2 * 960 || Math.abs(c.lag) > 48) bad.push(`${c.singer}: decoded back ${c.decoded} samples, made ${c.frames}, ${c.lag} samples off its start`);
    }) as never);
    await page.goto(`${PAGE}/make.html`);
    await page.waitForFunction("document.title === 'ready'");
    await page.evaluate(`window.makeParts(${JSON.stringify(id)}, ${bitrate}, ${workers})`);
  } catch (e) {
    bad.push(String(e instanceof Error ? e.message : e).split("\n")[0]!);
  } finally {
    await browser.close();
  }
  if (bad.length || parts.size !== order.length || !order.length) {
    rmSync(fresh, { recursive: true, force: true });
    return { ok: false, said: [`music/${id}: the parts weren't made${bad.length ? `: ${bad.slice(0, 4).join("; ")}` : "."} Nothing was changed.`] };
  }
  const pins = JSON.parse(readFileSync(join(dir, "fetched.json"), "utf8")) as { files: { file: string; sha256: string }[] };
  const pin = (f: string) => pins.files.find((p) => p.file === f)?.sha256 ?? "";
  const made: MadeParts = {
    format: MADE_PARTS_FORMAT,
    work: id,
    ...MADE_PARTS_CODEC,
    bitrate,
    from: { render: pin("render.json"), data: pin("data.json"), engine: madeEngineOf(kit, dir).pin },
    kit: KIT_VERSION,
    parts: order.map((x) => parts.get(x.singer)!),
  };
  const check = parseMadeParts(made);
  if (!check.ok) {
    rmSync(fresh, { recursive: true, force: true });
    return { ok: false, said: [`music/${id}: ${check.errors.map((e) => e.message).join(" ")}`] };
  }
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(fresh)) writeFileSync(join(out, f), readFileSync(join(fresh, f)));
  rmSync(fresh, { recursive: true, force: true });
  writeFileSync(join(dir, "parts.json"), `${JSON.stringify(made, null, 2)}\n`);
  const total = made.parts.reduce((n, p) => n + p.bytes, 0);
  said.push(`music/${id}/parts/: ${made.parts.length} parts, Opus at ${bitrate / 1000} kbit/s in WebM, ${(total / 1e6).toFixed(1)} MB in all (${(Math.min(...made.parts.map((p) => p.bytes)) / 1e6).toFixed(2)}–${(Math.max(...made.parts.map((p) => p.bytes)) / 1e6).toFixed(2)} MB a part), made in ${Math.round((Date.now() - begun) / 1000)} s.`);
  said.push(`Each decoded back with Web Audio and starts at the work's second 0. Pinned in music/${id}/parts.json. A visitor's device fetches them in place of making them.`);
  return { ok: true, said };
}
