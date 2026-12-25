// A room only signed-in people talk in (packages/sdk/src/room.ts `talk`; protocol/06-rooms.md, "A world's own rules"; the
// owner's switch in a public Home, protocol/07-homes.md). Three visitors, each in a browser of their own, over a real
// Chrome's WebRTC between them: Ada and Ben are signed in, and Gus is a guest whose own kit keeps no rule at all, as an
// older or a changed one would: he sends his voice and writes all the same. Everyone's microphone is Chrome's made-up one
// (a beep every second), and what Ben hears of each of them is measured as sound. What should hold:
//   A. Ben sees all of them here, Ada signed in, Gus a guest;
//   B. Ben hears Ada and reads her, and hears nothing of Gus and reads nothing of his;
//   C. the owner turns the switch off: Ben hears and reads Gus from then on;
//   D. the owner turns it on again: Gus is silent again, and Ada still heard;
//   E. a guest whose kit keeps the rule sends no words, and is told so.
// What is real: the kit's room, Chrome, its connections and its sound. Made up: the relay, the microphones, the keys.
//
//   npm run trial -- trials/only-signed-in-talk.mjs
import { ROOT as NSWP, NO_ICE, SEALED } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);
const { generateSecretKey, getPublicKey, finalizeEvent } = await import(`${NSWP}/node_modules/nostr-tools/lib/esm/pure.js`);
const { buildRoomPass } = await import(`${NSWP}/packages/core/dist/index.js`);

setTimeout(() => {
  console.error("only-signed-in-talk: over three minutes, stopped: something waited with no end");
  process.exit(2);
}, 3 * 60 * 1000).unref();

const PAGE = "https://home.localhost";
const js = (
  await build({ stdin: { contents: `export { RoomSession } from "${NSWP}/packages/sdk/src/room.ts";`, loader: "ts", resolveDir: NSWP }, bundle: true, format: "iife", globalName: "__room", target: "es2022", write: false, logLevel: "warning" })
).outputFiles[0].text;

const fail = [];
const check = (name, ok, got) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
  if (!ok) fail.push(name);
};
const until = async (ask, ms = 30000) => {
  for (const end = Date.now() + ms; ; await new Promise((r) => setTimeout(r, 200))) {
    const got = await ask();
    if (got || Date.now() > end) return got;
  }
};

// The stand-in relay: one for everyone here, nothing reaching anywhere.
const relay = [];
const subs = new Set();
const matches = (f, e) =>
  (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) &&
  Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const answer = (ws) => ws.onMessage((raw) => {
  const m = JSON.parse(String(raw));
  if (m[0] === "EVENT") {
    const e = m[1];
    if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
    ws.send(JSON.stringify(["OK", e.id, true, ""]));
    for (const s of subs) if (s.filters.some((f) => matches(f, e))) s.ws.send(JSON.stringify(["EVENT", s.id, e]));
  } else if (m[0] === "REQ") {
    const filters = m.slice(2);
    subs.add({ ws, id: m[1], filters });
    for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
    ws.send(JSON.stringify(["EOSE", m[1]]));
  } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
});

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
/** Someone in the room: `signedIn` with a throwaway key, and `talk` as their own kit holds the rule. */
const visitor = async (name, { signedIn, talk }) => {
  const ctx = await browser.newContext({ permissions: ["microphone"] });
  await ctx.addInitScript(NO_ICE);
  await ctx.routeWebSocket(/^wss?:\/\//, answer);
  await ctx.route("**/*", (r) => (r.request().url() === `${PAGE}/` ? r.fulfill({ contentType: "text/html", body: "<!doctype html><title>home</title>" }) : r.abort()));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  await page.goto(`${PAGE}/`);
  await page.addScriptTag({ content: js });
  const session = generateSecretKey();
  const identity = signedIn
    ? { sessionKey: Buffer.from(session).toString("hex"), pass: finalizeEvent(buildRoomPass({ session: getPublicKey(session), origin: PAGE, name, createdAt: Math.floor(Date.now() / 1000) }), generateSecretKey()) }
    : undefined;
  const self = await page.evaluate(async ({ identity, talk }) => {
    const s = new window.__room.RoomSession({ relays: ["wss://relay.localhost"], iceServers: [], talk, ...(identity ? { identity } : {}) });
    const ears = {};
    const said = [];
    const sound = new AudioContext();
    await sound.resume();
    s.on("said", (m, l) => said.push([m.pubkey, l.text]));
    s.on("audio", async (m, stream) => {
      // A far stream gives sound to a page's own graph only while an element plays it.
      const player = new Audio();
      player.srcObject = stream;
      player.muted = true;
      await player.play().catch(() => {});
      const ear = sound.createAnalyser();
      ear.fftSize = 2048;
      sound.createMediaStreamSource(stream).connect(ear);
      ears[m.pubkey] = ear;
    });
    s.start();
    // Standing still, as a page says it: a member heard nothing of for a while is taken to be gone.
    setInterval(() => s.sendPose({ head: { position: [0, 1.6, 0], quaternion: [0, 0, 0, 1] } }), 500);
    await s.setMicrophone((await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })).getAudioTracks()[0]);
    /** The loudest heard of each of `who` in `ms`, listened to over the same stretch. */
    const hears = async (who, ms) => {
      const most = who.map(() => 0);
      const buf = new Float32Array(2048);
      for (const end = performance.now() + ms; performance.now() < end; await new Promise((r) => setTimeout(r, 20)))
        who.forEach((k, i) => {
          if (!ears[k]) return;
          ears[k].getFloatTimeDomainData(buf);
          for (const v of buf) most[i] = Math.max(most[i], Math.abs(v));
        });
      return most.map((v) => Math.round(v * 1000) / 1000);
    };
    window.__here = { s, said, ears, hears };
    return s.self.pubkey;
  }, { identity, talk });
  return { name, self, page, ev: (fn, arg) => page.evaluate(fn, arg) };
};

try {
  const ben = await visitor("Ben", { signedIn: true, talk: "signed-in" });
  const ada = await visitor("Ada", { signedIn: true, talk: "signed-in" });
  const gus = await visitor("Gus", { signedIn: false, talk: null });
  const both = [ada.self, gus.self];
  const seen = () => ben.ev((who) => window.__here.s.members.filter((m) => who.includes(m.pubkey) && window.__here.ears[m.pubkey]).map((m) => [m.name, !!m.identity]), both);
  await until(async () => { const l = await seen(); return l.length === 2 && l.some(([, id]) => id); });
  const here = await seen();
  check("A: Ben sees both here, Ada signed in and the other a guest", here.length === 2 && here.some(([n, id]) => n === "Ada" && id) && here.some(([n, id]) => n.startsWith("Guest") && !id), here);

  /** What Ben hears and reads of the two over the next while, once each has written `text`. */
  const round = async (text) => {
    await ada.ev((x) => window.__here.s.say(x), text);
    await gus.ev((x) => window.__here.s.say(x), text);
    await ben.page.waitForTimeout(1500); // the words are sent a few times over, and what was on its way is heard out
    const loud = await ben.ev((who) => window.__here.hears(who, 3500), both);
    const read = await ben.ev(([who, x]) => who.map((k) => window.__here.said.some(([from, l]) => from === k && l === x)), [both, text]);
    return { loud, read };
  };
  const heard = (v) => v > 0.02;
  const on = await round("one");
  check("B: Ben hears Ada and reads her", heard(on.loud[0]) && on.read[0], on);
  check("B: Ben hears nothing of the guest, whose own kit sends all the same, and reads nothing", on.loud[1] === 0 && !on.read[1], on);

  await ben.ev(() => window.__here.s.setTalk(null));
  const off = await round("two");
  check("C: with the switch off, Ben hears and reads both", off.loud.every(heard) && off.read.every(Boolean), off);
  check("C: what the guest wrote while it was on isn't shown afterwards", !(await ben.ev((k) => window.__here.said.some(([from, l]) => from === k && l === "one"), gus.self)), null);

  await ben.ev(() => window.__here.s.setTalk("signed-in"));
  const again = await round("three");
  check("D: on again, the guest is silent again and Ada still heard", heard(again.loud[0]) && again.read[0] && again.loud[1] === 0 && !again.read[1], again);

  await gus.ev(() => window.__here.s.setTalk("signed-in"));
  check("E: a guest whose kit keeps the rule sends no words, and is told", (await gus.ev(() => [window.__here.s.mayTalk(), window.__here.s.say("four")])).join() === "false,guests", null);
  check("no page errors", errors.length === 0, errors);
  console.log(`heard of Ada and the guest: on ${on.loud}, off ${off.loud}, on again ${again.loud}`);
} finally {
  await browser.close();
}
if (fail.length) {
  console.error(`only-signed-in-talk: ${fail.length} failed`);
  process.exit(1);
}
console.log("only-signed-in-talk: all as expected");
