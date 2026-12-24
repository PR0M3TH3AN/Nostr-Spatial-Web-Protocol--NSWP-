// Moonshine Tiny, whole clips, over a folder of recordings, in a real Chrome (sites/shared/moonshine.ts). It writes the same JSON
// as `hear` in BitBrowser's tools/speech-compare/compare.py, so that its `table` shows it beside the other models.
//
//   node trials/hear-moonshine.mjs DIR --at MODEL --ort ENGINE --out FILE [--sentences FILE] [--threads N]
//
// DIR holds 01.wav, 02.wav ... (16 kHz, one channel, 16 bit) and its sentences.json; without one, name it with --sentences.
// MODEL holds onnx/encoder_model_quantized.onnx, onnx/decoder_model_merged_quantized.onnx, tokenizer.json and config.json.
// ENGINE holds onnxruntime-web's ort.wasm.min.mjs, ort-wasm-simd-threaded.mjs and ort-wasm-simd-threaded.wasm.
//
// It begins once a clip has ended, so `last` holds the quiet kept after the speech too, and `behind` is always 0. `work` is the
// time spent on the clip alone. Processor time and memory are those of the page's whole process. One thread, as a world's page has,
// unless --threads says more. Nothing here uses the network: the page is answered from these folders, and everything else is refused.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { ROOT as NSWP, SEALED } from "./lib.mjs";

const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { at: { type: "string" }, ort: { type: "string" }, out: { type: "string" }, sentences: { type: "string" }, threads: { type: "string", default: "1" } } });
const dir = positionals[0];
if (!dir || !o.at || !o.ort || !o.out) {
  console.error("node trials/hear-moonshine.mjs DIR --at MODEL --ort ENGINE --out FILE [--sentences FILE] [--threads N]");
  process.exit(2);
}
const threads = Number(o.threads);
const RATE = 16000;
const PAGE = "https://speak.localhost";
const list = o.sentences ?? join(dir, "sentences.json");
if (!existsSync(list)) throw new Error(`${list} isn't there: name the list with --sentences`);
const { names, sentences } = JSON.parse(readFileSync(list, "utf8"));
const clips = readdirSync(dir).filter((f) => /^\d\d\.wav$/.test(f)).sort();
if (clips.length !== sentences.length) throw new Error(`${clips.length} recordings for ${sentences.length} sentences`);

/** The samples of a WAV file, whatever other parts it has. */
function samples(file) {
  const b = readFileSync(file);
  let at = 12;
  let right = false;
  while (at + 8 <= b.length) {
    const [kind, size] = [b.toString("latin1", at, at + 4), b.readUInt32LE(at + 4)];
    if (kind === "fmt ") right = b.readUInt16LE(at + 10) === 1 && b.readUInt32LE(at + 12) === RATE && b.readUInt16LE(at + 22) === 16;
    if (kind === "data") {
      if (!right) throw new Error(`${file}: needs 16 kHz, one channel, 16 bit`);
      return Buffer.from(b.subarray(at + 8, Math.min(b.length, at + 8 + size)));
    }
    at += 8 + size + (size % 2);
  }
  throw new Error(`${file}: no sound in it`);
}
/** When somebody begins and ends to speak, in seconds, found as compare.py finds it. */
function speech(pcm) {
  const n = pcm.length >> 1;
  const step = RATE / 10;
  const loud = [];
  for (let i = 0; i + step <= n; i += step) {
    let sum = 0;
    for (let k = i; k < i + step; k++) sum += Math.abs(pcm.readInt16LE(k * 2));
    loud.push(sum / step);
  }
  const limit = Math.max(120, Math.min(...loud) * 3);
  const said = loud.flatMap((x, i) => (x > limit ? [i] : []));
  return said.length ? [said[0] * 0.1, (said.at(-1) + 1) * 0.1] : [0, n / RATE];
}

const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);
const bundle = async (contents, format, more = {}) => (await build({ stdin: { contents, loader: "ts", resolveDir: NSWP }, bundle: true, format, target: "es2022", write: false, logLevel: "warning", ...more })).outputFiles[0].text;
const js = await bundle(`export { createMoonshine } from "${NSWP}/sites/shared/moonshine.ts";`, "iife", { globalName: "__moonshine" });
const { speakScore } = await import(`data:text/javascript;base64,${Buffer.from(await bundle(`export { speakScore } from "${NSWP}/sites/shared/speak-trial.ts";`, "esm", { platform: "neutral" })).toString("base64")}`);

const served = {
  "/": ["text/html", () => "<!doctype html><title>speech</title>"],
  ...Object.fromEntries(["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs"].map((f) => [`/ort/${f}`, ["text/javascript", () => readFileSync(join(o.ort, f))]])),
  "/ort/ort-wasm-simd-threaded.wasm": ["application/wasm", () => readFileSync(join(o.ort, "ort-wasm-simd-threaded.wasm"))],
  "/encoder": ["application/octet-stream", () => readFileSync(join(o.at, "onnx/encoder_model_quantized.onnx"))],
  "/decoder": ["application/octet-stream", () => readFileSync(join(o.at, "onnx/decoder_model_merged_quantized.onnx"))],
  "/tokenizer": ["application/json", () => readFileSync(join(o.at, "tokenizer.json"))],
  "/config": ["application/json", () => readFileSync(join(o.at, "config.json"))],
};
// Several threads need a page that is closed off from others. One needs nothing, as in a world.
const headers = threads > 1 ? { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" } : {};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED()] });
try {
  const context = await browser.newContext();
  await context.route("**/*", (r) => {
    const url = new URL(r.request().url());
    const it = url.origin === PAGE ? served[url.pathname] : undefined;
    return it ? r.fulfill({ contentType: it[0], headers, body: it[1]() }) : r.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => console.error("in the page:", e.message));
  await page.goto(`${PAGE}/`);
  await page.addScriptTag({ content: js });
  const cdp = await browser.newBrowserCDPSession();
  const pages = async () => (await cdp.send("SystemInfo.getProcessInfo")).processInfo.filter((p) => p.type === "renderer");
  const memory = (pid, key) => Number(new RegExp(`^${key}:\\s+(\\d+)`, "m").exec(readFileSync(`/proc/${pid}/status`, "utf8"))[1]) / 1024;
  const before = new Map((await pages()).map((p) => [p.id, { cpu: p.cpuTime, rss: memory(p.id, "VmRSS") }]));

  const load = await page.evaluate(async (threads) => {
    const from = performance.now();
    const bytes = async (path) => new Uint8Array(await (await fetch(path)).arrayBuffer());
    const json = async (path) => (await fetch(path)).json();
    const ort = await import("/ort/ort.wasm.min.mjs");
    ort.env.wasm.wasmPaths = `${location.origin}/ort/`;
    ort.env.wasm.numThreads = threads;
    window.__model = await window.__moonshine.createMoonshine(ort, { encoder: await bytes("/encoder"), decoder: await bytes("/decoder"), tokenizer: await json("/tokenizer"), config: await json("/config") });
    return (performance.now() - from) / 1000;
  }, threads);
  // The page's own process: the one that has worked the most since.
  const mine = (await pages()).sort((a, b) => b.cpuTime - (before.get(b.id)?.cpu ?? 0) - (a.cpuTime - (before.get(a.id)?.cpu ?? 0)))[0].id;
  const cpuNow = async () => (await pages()).find((p) => p.id === mine).cpuTime;

  const hear = async (pcm) => {
    const seconds = pcm.length / 2 / RATE;
    const cpu = await cpuNow();
    // As in use: the page has the sound as it is spoken, and begins once it has ended.
    const { text, cut, work } = await page.evaluate(async ({ sound, seconds }) => {
      const bytes = Uint8Array.from(atob(sound), (c) => c.charCodeAt(0));
      await new Promise((d) => setTimeout(d, seconds * 1000));
      const from = performance.now();
      const heard = await window.__model.hear(new Int16Array(bytes.buffer));
      return { ...heard, work: (performance.now() - from) / 1000 };
    }, { sound: pcm.toString("base64"), seconds });
    return { text, cut, work, seconds, cpu: (await cpuNow()) - cpu };
  };
  await hear(samples(join(dir, clips[0]))); // once without counting: something may still be read in
  const out = [];
  for (const [i, file] of clips.entries()) {
    const pcm = samples(join(dir, file));
    const [begins, ends] = speech(pcm);
    const h = await hear(pcm);
    const done = h.seconds + h.work;
    const { words, right, wrong, missing, added, names: ours, namesRight } = speakScore(sentences[i], h.text, names);
    out.push({ file, read: sentences[i], heard: h.text, words, right, wrong, missing, added, names: ours, namesRight, seconds: h.seconds, cpu: h.cpu, behind: 0, first: h.text ? done - begins : null, last: h.text ? done - ends : null, work: h.work, ...(h.cut ? { cut: true } : {}) });
    console.log(`${file}  ${h.text}${h.cut ? "  (stopped by the limit)" : ""}`);
  }
  writeFileSync(o.out, JSON.stringify({ model: "moonshine-tiny-whole", voice: basename(resolve(dir)), threads, load, memory: memory(mine, "VmHWM") - (before.get(mine)?.rss ?? 0), sentences: out }, null, 1));
} finally {
  await browser.close();
}
