// The page that compares listeners (sites/shared/speak-trial.ts; docs/backlog/the-keyboard-in-vr.md, "Speak"), in a real Chrome:
// twelve made-up sentences come out of the browser's made-up microphone, one press reads them all, and two stand-in listeners
// get the same sound.
//   A. twelve recordings from one press, each about as long as its sentence, and the microphone is let go after the last;
//   B. both listeners are given the same sound, at the pace it was spoken;
//   C. the figures say what the stand-ins did: one gets all right, the other one name wrong and is slower.
// What is real: the page's code, Chrome, its microphone path. Stand-ins: the voice (tones) and the listeners.
// Takes about two and a half minutes, as the sentences are given at their own pace.
//
//   npm run trial -- trials/speech-try.mjs
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT as NSWP, SEALED } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);
const PAGE = "https://speak.localhost";

// A voice: 1.5 s of a tone that goes up and down like syllables, then 1.6 s of quiet, over and over.
const RATE = 48000;
const [SPOKEN, REST] = [1.5, 1.6];
const samples = Math.round((SPOKEN + REST) * RATE);
const wav = Buffer.alloc(44 + samples * 2);
wav.write("RIFF", 0); wav.writeUInt32LE(36 + samples * 2, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(samples * 2, 40);
for (let i = 0; i < samples; i++) {
  const t = i / RATE;
  const loud = t < SPOKEN ? 0.35 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t)) : 0.0005;
  wav.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 220 * t) * loud * 32767), 44 + i * 2);
}
const dir = mkdtempSync(join(tmpdir(), "speech-try-"));
const voice = join(dir, "voice.wav");
writeFileSync(voice, wav);

const js = (
  await build({
    stdin: { contents: `export * from "${NSWP}/sites/shared/speak-trial.ts";`, loader: "ts", resolveDir: NSWP },
    bundle: true, format: "iife", globalName: "__try", target: "es2022", write: false, logLevel: "warning",
  })
).outputFiles[0].text;

const inPage = async () => {
  const { createSpeakTrial, resultLine, SPEAK_SENTENCES } = window.__try;
  const opened = [];
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => {
    const s = await real({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    opened.push(...s.getTracks());
    return s;
  };
  const listener = (name, late, spoil) => {
    const given = [];
    return {
      name, stays: "here", given, ready: async () => ({ is: "yes" }),
      start({ onWords, onEnd }) {
        const mine = { samples: 0, from: performance.now(), took: 0 };
        given.push(mine);
        const n = given.length - 1;
        return {
          give(s) { mine.samples += s.length; },
          finish() {
            mine.took = performance.now() - mine.from;
            setTimeout(() => {
              onWords({ n: 0, text: spoil(SPEAK_SENTENCES[Math.max(0, n - 1)]), settled: true, upTo: mine.samples });
              onEnd({ is: "done" });
            }, late);
          },
          cancel() {},
        };
      },
    };
  };
  const good = listener("the good one", 300, (t) => t);
  const poor = listener("the poor one", 1200, (t) => t.replace("BitPortal", "bit portal"));
  const trial = createSpeakTrial({ listeners: () => [good, poor] });
  const from = performance.now();
  await trial.start();
  let last = from;
  const beat = (now) => { trial.frame((now - last) / 1000); last = now; requestAnimationFrame(beat); };
  requestAnimationFrame(beat);
  const until = async (is, ms) => { for (const end = performance.now() + ms; performance.now() < end; await new Promise((d) => setTimeout(d, 100))) if (is()) return true; return false; };
  const all = await until(() => trial.state === "listening", 60_000);
  const readIn = performance.now() - from;
  const tracks = opened.map((t) => t.readyState);
  const done = await until(() => trial.state === "done", 180_000);
  return { all, readIn, tracks, done, read: trial.read, results: trial.results, lines: trial.results.map(resultLine), good: good.given, poor: poor.given };
};

const browser = await pw.chromium.launch({
  channel: "chrome", headless: true,
  args: [...SEALED(), "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${voice}`, "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
});
const fail = [];
const check = (name, ok, got) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
  if (!ok) fail.push(name);
};
try {
  const context = await browser.newContext({ permissions: ["microphone"] });
  await context.route("**/*", (r) => (r.request().url() === `${PAGE}/` ? r.fulfill({ contentType: "text/html", body: "<!doctype html><title>speech</title>" }) : r.abort()));
  const page = await context.newPage();
  page.on("pageerror", (e) => check("no fault in the page", false, e.message));
  await page.goto(`${PAGE}/`);
  await page.addScriptTag({ content: js });
  const r = await Promise.race([page.evaluate(inPage), new Promise((_done, no) => setTimeout(() => no(new Error("the page took over five minutes")), 300_000))]);
  for (const line of r.lines) console.log(line);
  const seconds = r.good.map((g) => g.samples / 16000);
  check("one press reads all twelve sentences", r.all && r.read === 12, r);
  check("each recording is its sentence with a little quiet around it", seconds.every((s) => s > SPOKEN + 0.5 && s < SPOKEN + REST + 0.4), seconds);
  check("the microphone is let go after the last one", r.tracks.length === 1 && r.tracks[0] === "ended", r.tracks);
  check("both are given the same sound", r.done && r.good.length === 13 && r.good.every((g, i) => g.samples === r.poor[i]?.samples), [r.good, r.poor]);
  check("at the pace it was spoken", r.good.every((g) => g.took > (g.samples / 16000 - 0.3) * 1000), r.good);
  const [a, b] = r.results;
  check("the good one has every word and every name right", a?.words > 70 && a.right === a.words && a.added === 0 && a.namesRight === a.names && a.names === 8, a);
  check("the poor one has a name wrong and no word", b?.right === b?.words && b?.namesRight === 7, b);
  check("and is the slower one, by what it took", a?.lastMs >= 290 && b?.lastMs - a?.lastMs > 700 && b?.lastMs - a?.lastMs < 1300, [a?.lastMs, b?.lastMs]);
  check("the world's frames were counted", typeof a?.slowFrames === "number", a);
} finally {
  await browser.close();
  rmSync(dir, { recursive: true });
}
console.log(fail.length ? `${fail.length} failed` : "all good");
process.exit(fail.length ? 1 : 0);
