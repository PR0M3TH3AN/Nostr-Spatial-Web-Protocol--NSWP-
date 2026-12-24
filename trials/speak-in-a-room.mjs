// Speaking to the keyboard in a room (packages/sdk/src/speech.ts, speak-room.ts; docs/backlog/the-keyboard-in-vr.md): the
// words' listener hears the visitor, and the room doesn't, until they have finished, however that comes about.
//
// One page. The browser's made-up microphone (a beep every second) goes to "the room": the far end of a real
// RTCPeerConnection in the same page, where its loudness is read. The kit's own Speak key is pressed, with a listener
// written here that measures what it is given. A microphone left hushed, or a room that hears a private word, fails it.
//   A. with the room's microphone open: the listener hears beeps, the room hears nothing meanwhile, and hears them again
//      after a second press; as much sound comes as time went by (within a tenth);
//   B. the same, but called off (the keyboard closed); C. the listener fails, and there is no other;
//   D. with no microphone open in the room: Speak opens one of its own, and lets it go.
// What is real: the kit's code, Chrome, its connection and its sound. Stand-ins: the microphone, the listener, the room.
//
//   npm run trial -- trials/speak-in-a-room.mjs
import { ROOT as NSWP, SEALED } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);
const PAGE = "https://speak.localhost";
const KIT = `${NSWP}/packages/sdk/src`;
const js = (
  await build({
    stdin: { contents: `export { createVoice } from "${KIT}/speech.ts"; export { createRoomMic } from "${KIT}/speak-room.ts";`, loader: "ts", resolveDir: NSWP },
    bundle: true, format: "iife", globalName: "__speak", target: "es2022", write: false, logLevel: "warning",
  })
).outputFiles[0].text;

const inPage = async () => {
  const { createVoice, createRoomMic } = window.__speak;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const room = createRoomMic();
  const opened = [];
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { const s = await real(c); opened.push(...s.getTracks()); return s; };
  const plain = { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } };
  room.take((await navigator.mediaDevices.getUserMedia(plain)).getTracks()[0]);
  const [near, far] = [new RTCPeerConnection(), new RTCPeerConnection()];
  near.onicecandidate = (e) => far.addIceCandidate(e.candidate ?? undefined).catch(() => {});
  far.onicecandidate = (e) => near.addIceCandidate(e.candidate ?? undefined).catch(() => {});
  const arrives = new Promise((done) => (far.ontrack = (e) => done(new MediaStream([e.track]))));
  near.addTrack(room.track());
  await near.setLocalDescription(await near.createOffer());
  await far.setRemoteDescription(near.localDescription);
  await far.setLocalDescription(await far.createAnswer());
  await near.setRemoteDescription(far.localDescription);
  const stream = await arrives;
  // A far stream gives sound to a page's own graph only while an element plays it.
  const player = new Audio();
  player.srcObject = stream;
  player.muted = true;
  await player.play();
  const ctx = new AudioContext();
  await ctx.resume();
  const ear = ctx.createAnalyser();
  ear.fftSize = 2048;
  ctx.createMediaStreamSource(stream).connect(ear);
  const buf = new Float32Array(ear.fftSize);
  /** The loudest the room hears in `ms`. */
  const roomHears = async (ms) => {
    let most = 0;
    for (const until = performance.now() + ms; performance.now() < until; await wait(20)) {
      ear.getFloatTimeDomainData(buf);
      for (const v of buf) most = Math.max(most, Math.abs(v));
    }
    return Math.round(most * 1000) / 1000;
  };
  const once = async (how) => {
    const got = { samples: 0, loudest: 0, typed: [], said: [] };
    let end;
    const voice = createVoice({ lang: "en", storage: null, headset: false, browser: Promise.resolve(null) });
    voice.room = room;
    voice.add({
      name: "the trial", stays: "here", ready: async () => ({ is: "yes" }),
      start: (o) => ((end = o.onEnd), {
        give(s) { got.samples += s.length; for (const v of s) got.loudest = Math.max(got.loudest, Math.abs(v)); o.onWords({ n: 0, text: "", settled: false, upTo: got.samples }); },
        finish() { o.onWords({ n: 0, text: "a word", settled: true, upTo: got.samples }); o.onEnd({ is: "done" }); },
        cancel() {},
      }),
    });
    const press = () => voice.toggle({ onText: (t) => got.typed.push(t), say: (m) => got.said.push(m) });
    const tracks = opened.length;
    const from = performance.now();
    press();
    await wait(700); // what was on its way to the room before the press
    const during = await roomHears(2500);
    const lasted = (performance.now() - from) / 1000;
    if (how === "press") press();
    if (how === "closed") voice.cancel();
    if (how === "fails") { press(); await wait(20); end({ is: "failed", why: "broken" }); }
    await wait(700);
    const after = await roomHears(2500);
    return { ...got, during, after, lasted, state: voice.state, own: opened.slice(tracks).map((t) => t.readyState) };
  };
  const out = { before: await roomHears(2500) };
  out.press = await once("press");
  out.closed = await once("closed");
  out.fails = await once("fails");
  room.take(null);
  out.alone = await once("press");
  return out;
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const fail = [];
const check = (name, ok, got) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
  if (!ok) fail.push(name);
};
try {
  const context = await browser.newContext({ permissions: ["microphone"] });
  await context.route("**/*", (r) => (r.request().url() === `${PAGE}/` ? r.fulfill({ contentType: "text/html", body: "<!doctype html><title>speak</title>" }) : r.abort()));
  const page = await context.newPage();
  page.on("pageerror", (e) => check("no fault in the page", false, e.message));
  await page.goto(`${PAGE}/`);
  await page.addScriptTag({ content: js });
  const r = await Promise.race([page.evaluate(inPage), new Promise((_done, no) => setTimeout(() => no(new Error("the page took over a minute")), 60_000))]);
  console.log(JSON.stringify(r, null, 1));
  const LOUD = 0.02;
  const QUIET = 0.002;
  check("the room hears the microphone before", r.before > LOUD, r.before);
  for (const how of ["press", "closed", "fails"]) {
    const x = r[how];
    check(`${how}: the listener hears them`, x.loudest > LOUD * 32767, x.loudest);
    check(`${how}: the room doesn't, meanwhile`, x.during < QUIET, x.during);
    check(`${how}: the room hears them again after`, x.after > LOUD, x.after);
    check(`${how}: the room's own microphone was used`, x.own.length === 0, x.own);
    check(`${how}: it said the room can't hear`, x.said.some((s) => s.includes("The room can't hear you now.")), x.said);
  }
  check("as much sound came as time went by", Math.abs(r.press.samples / 16000 / r.press.lasted - 1) < 0.1, [r.press.samples / 16000, r.press.lasted]);
  check("a second press gives the words", r.press.typed.join() === "a word" && r.press.state === "idle", [r.press.typed, r.press.state]);
  check("called off gives none", !r.closed.typed.length && r.closed.state === "idle", [r.closed.typed, r.closed.state]);
  check("alone: Speak opens a microphone of its own, and lets it go", r.alone.own.join() === "ended" && r.alone.loudest > LOUD * 32767, [r.alone.own, r.alone.loudest]);
  check("alone: nothing is said of a room", !r.alone.said.some((s) => s.includes("room")), r.alone.said);
} finally {
  await browser.close();
}
console.log(fail.length ? `${fail.length} failed` : "all passed");
process.exit(fail.length ? 1 : 0);
