// Goes once through forge-real-house.mjs with a stand-in agent, over a relay in this program with BitRelay's rules: it sits, reads the
// ground, builds a hut, speaks, hears an answer, and is done. Then the pictures, from its door and from above, as after a real one.
// Nothing outside this machine is reached. After building Forge:
//   SHOTS=<folder> node --import tsx trials/forge-real-house-check.mjs --vulkan
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { WebSocket, WebSocketServer } from "ws";
import { finalizeEvent, getConversationKey, getPublicKey, nip44Decrypt, nip44Encrypt, readCommentBuild, verifyEvent } from "@nswp/core";
import { ROOT } from "./lib.mjs";
import { startRealPage } from "./forge-real-house.mjs";

const shots = resolve(process.env.SHOTS ?? "forge-real-house"), now = () => Math.floor(Date.now() / 1000), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-real-house-check: over 6 minutes"); process.exit(2); }, 360000).unref();
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)?.slice(0, 700)); if (!ok) bad++; };
const until = async (what, ms = 20000) => { const end = Date.now() + ms; for (;;) { const got = await what(); if (got || Date.now() > end) return got; await sleep(50); } };
const tag = (e, k) => e.tags.find((t) => t[0] === k)?.[1];

/** Sign in, an open inbox before a message is taken, and all that hasn't ended again after a new line. */
async function startRelay() {
  const server = new WebSocketServer({ port: 0, host: "127.0.0.1" }), events = [], inboxes = new Map(), all = new Set();
  await new Promise((r) => server.on("listening", r));
  server.on("connection", (ws) => {
    const c = { who: "", on: "", challenge: randomBytes(16).toString("hex"), say: (...m) => ws.readyState === 1 && ws.send(JSON.stringify(m)) };
    all.add(c);
    ws.on("close", () => all.delete(c));
    ws.on("message", (raw) => {
      const [t, a, f] = JSON.parse(String(raw));
      if (t === "AUTH") { const good = a.kind === 22242 && verifyEvent(a) && tag(a, "challenge") === c.challenge; if (good) c.who = a.pubkey; return c.say("OK", a.id, good, good ? "" : "auth-required: wrong"); }
      if (t === "REQ") {
        if (!c.who || f["#p"]?.[0] !== c.who) { c.say("AUTH", c.challenge); return c.say("CLOSED", a, "auth-required: sign in as the inbox's own key"); }
        c.on = a;
        for (const e of events) if (tag(e, "p") === c.who && Number(tag(e, "expiration")) > now()) c.say("EVENT", a, e);
        return c.say("EOSE", a);
      }
      if (t !== "EVENT") return;
      if (!verifyEvent(a)) return c.say("OK", a.id, false, "invalid: signature");
      if (a.kind === 10050) inboxes.set(a.pubkey, Number(tag(a, "expiration")));
      else if (a.kind === 5) inboxes.delete(a.pubkey);
      else if (!(inboxes.get(tag(a, "p")) > now())) return c.say("OK", a.id, false, "blocked: the recipient has no open inbox");
      else if (!events.some((e) => e.id === a.id)) { events.push(a); for (const o of all) if (o.on && o.who === tag(a, "p")) o.say("EVENT", o.on, a); }
      c.say("OK", a.id, true, "");
    });
  });
  return { url: "ws://127.0.0.1:" + server.address().port, stop: () => server.close() };
}
/** The agent's end: a key for this seat alone. */
async function sit(url, invitation) {
  const sk = randomBytes(32), me = getPublicKey(sk), key = getConversationKey(sk, invitation.page), got = [], ws = new WebSocket(url);
  const sign = (kind, tags, content = "") => finalizeEvent({ kind, created_at: now(), tags, content }, sk), send = (...m) => ws.send(JSON.stringify(m));
  const say = (o) => send("EVENT", sign(1059, [["p", invitation.page], ["expiration", String(now() + 300)]], nip44Encrypt(JSON.stringify(o), key)));
  let ready;
  const open = new Promise((r) => (ready = r));
  ws.on("open", () => send("REQ", "in", { kinds: [1059], "#p": [me] }));
  ws.on("message", (raw) => {
    const [t, a, b] = JSON.parse(String(raw));
    if (t === "AUTH") { send("AUTH", sign(22242, [["relay", url], ["challenge", a]])); send("EVENT", sign(10050, [["relay", url], ["expiration", String(invitation.until)]])); send("REQ", "in", { kinds: [1059], "#p": [me] }); }
    else if (t === "EOSE") ready();
    else if (t === "EVENT" && b.pubkey === invitation.page) got.push(JSON.parse(nip44Decrypt(b.content, key)));
  });
  await open;
  say({ seat: invitation.seat, name: "Claude", session: "A house" });
  let n = 0;
  return { got, say, close: () => ws.close(), run: (call, input) => { const id = "c" + ++n; say({ id, call, input }); return until(() => got.find((o) => o.id === id), 40000); } };
}

const relay = await startRelay();
let page;
try {
  page = await startRealPage({ relay: relay.url, shots });
  check("the page's own invitation, in the kit's form", !!readCommentBuild({ ...page.invitation, relays: ["wss://relay.bitblocks.network"] }), page.invitation);
  const a = await sit(relay.url, page.invitation), hello = await until(() => a.got.find((o) => o.commands));
  check("it sits, and is told what it can do", !!hello?.ok, a.got);
  const { x, z } = hello.place, high = page.world.page.ground(page.invitation.place.x, page.invitation.place.z);
  check("the ground under the comment is known", Number.isFinite(high), high);
  const flat = await a.run("ground", { x, z: z - 6, w: 8, d: 8 });
  const hut = { do: "place", kind: "room", set: { x, z: z - 6, w: 5, d: 4, h: 3, y: Math.ceil((flat?.result?.highest ?? high) * 100) / 100 + 0.05, door: "+Z", style: "timber", roof: "gable" } };
  const built = await a.run("build", { job: "house", steps: [hut] });
  check("the house goes up", !!built?.ok && !!await until(() => page.world.state().blocks.length === 1), [built, page.world.state().blocks.length]);
  await a.run("say", { text: "The house stands. Is the door right?" });
  check("its question stands on the wrist", !!await until(() => /Claude asks: The house stands\. Is the door right\?/.test(page.said())), page.said());
  await page.words("That's good, thank you.");
  const words = await until(() => a.got.find((o) => o.event === "words"));
  check("and their answer reaches it", words?.text === "That's good, thank you.", a.got.slice(-3));
  a.say({ event: "heard", id: words?.id });
  a.say({ event: "asleep" });
  check("done: it says where the work is kept", !!await until(() => /Claude is done\. Kept/.test(page.said()), 60000), page.said());
  const file = join(shots, "world.json");
  writeFileSync(file, JSON.stringify(page.world.page.recipe()) + "\n");
  // Then a whole street, one house after the other, and their hand comes between.
  const lists = (s) => JSON.stringify(Object.entries(s).filter(([, v]) => Array.isArray(v) && v.length)), blocks = () => page.world.state().blocks.length;
  a.say({ event: "working" });
  const answers = [];
  const street = (async () => {
    for (let n = 0; n < 18 && answers.at(-1) !== "paused"; n++) {
      const got = await a.run("build", { job: "street", steps: [{ ...hut, set: { ...hut.set, x: x + 6 * ((n % 6) - 4), z: z - 12 - 6 * Math.floor(n / 6), w: 3, d: 3 } }] });
      answers.push(got?.ok ? "ok" : got?.error ?? "nothing");
      await sleep(500);
    }
  })();
  await until(() => blocks() > 2);
  const asked = Date.now();
  await page.stop();
  console.log("      Stop took " + (Date.now() - asked) + " ms, from opening the wrist to standing still");
  check("Stop stops it, and it hears so", !!await until(() => a.got.find((o) => o.event === "paused")), a.got.slice(-3));
  check("and the page says so", !!await until(() => /^Claude has stopped\. What it built stays\.$/.test(page.said())), page.said());
  await street;
  check("it came in the middle: what followed was refused", answers.at(-1) === "paused" && answers.slice(0, -1).every((r) => r === "ok"), answers);
  await sleep(1000);
  const stood = blocks();
  await sleep(4000);
  check("nothing more is built, and what stood still stands", stood > 2 && blocks() === stood, [stood, blocks()]);
  await page.picture("stopped-in-the-middle");
  await page.takeBack();
  check("Take back takes it, though it is stopped", !!await until(() => /^Taken back\.$/.test(page.said()), 40000), page.said());
  check("every list is as it was before it came", !!await until(() => lists(page.world.state()) === "[]"), lists(page.world.state()));
  // One command with eight houses, and Stop while its light shapes show: none of the eight goes up, and Go on lets it come again.
  await page.goOn();
  check("Go on: it hears so", !!await until(() => a.got.find((o) => o.event === "resumed")), a.got.slice(-3));
  const eight = { job: "eight", steps: Array.from({ length: 8 }, (_, n) => ({ ...hut, set: { ...hut.set, x: x + 6 * ((n % 4) - 2), z: z - 12 - 6 * Math.floor(n / 4), w: 3, d: 3 } })) };
  let going, seen = false;
  await page.stop(async () => { going = a.run("build", eight); seen = !!await until(page.preparing); });
  const cut = await going;
  check("Stop came while all eight were being prepared", seen, cut);
  check("the command is answered as paused", cut?.error === "paused", cut);
  await sleep(4000);
  check("none of the eight went up", blocks() === 0, blocks());
  await page.picture("stopped-before-eight");
  await page.goOn();
  const again = await a.run("build", eight);
  check("let go on, the same command puts up all eight", !!again?.ok && !!await until(() => blocks() === 8), [again, blocks()]);
  check("no page errors", !page.errors.length, page.errors);
  a.close();
  await page.close();
  page = undefined;
  const drawn = spawnSync(process.execPath, [join(ROOT, "trials/forge-spot-pictures.mjs"), file, shots, "--vulkan"], { stdio: "inherit", timeout: 240000 });
  check("three pictures: at the door, from above, and from a hill", drawn.status === 0 && ["1-door", "2-above", "3-from-a-hill"].every((p) => existsSync(join(shots, p + ".png"))), drawn.status);
} catch (e) { check("got to the end", false, String(e?.stack ?? e).slice(0, 700)); }
finally { await page?.close().catch(() => {}); relay.stop(); }
console.log(bad ? `forge-real-house-check: ${bad} FAILED` : "forge-real-house-check: all checks passed");
process.exit(bad ? 1 : 0);
