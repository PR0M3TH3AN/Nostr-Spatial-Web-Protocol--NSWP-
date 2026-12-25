// From a comment to a finished house, in a made-up headset by its ray and trigger: "may build here", the agent's figure, words
// back and forth, Pause, Undo all of it, a page that was closed, Send away. BitLogin, the computer, the agent and the relay are
// made up here; nothing reaches a real one, and there is no outside network. The page keeps this shut until it is said to open,
// so the trial opens it for itself. After building Forge:
//   node --import tsx trials/forge-agent-seat.mjs [headset] [desk]     (DIST=<folder>, SHOTS=<folder>, --vulkan)
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";
import { finalizeEvent, getConversationKey, getPublicKey, nip44Decrypt, nip44Encrypt, readBuildInvitation, verifyEvent } from "@nswp/core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS, SEAT = "wss://seat.trial.test/";
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2).filter((a) => !a.startsWith("--")), modes = asked.length ? asked : ["headset", "desk"];
setTimeout(() => { console.error("forge-agent-seat: over 8 minutes"); process.exit(2); }, 480000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
const now = () => Math.floor(Date.now() / 1000), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)?.slice(0, 900)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 12000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await sleep(100); } };

// ---- The relay both ends use, with BitRelay's rules: sign in, an open inbox before a message is taken, all of it again after a new line.
const tag = (e, k) => e.tags.find((t) => t[0] === k)?.[1];
const relay = { events: [], inboxes: new Map(), lines: new Set(), hears: () => {} };
relay.put = (e) => { relay.events.push(e); for (const l of relay.lines) if (l.who === tag(e, "p")) l.say("EVENT", "seat", e); relay.hears(e); };
const serve = (ws) => {
  const line = { who: "", say: (...m) => ws.send(JSON.stringify(m)) }, challenge = randomBytes(8).toString("hex");
  ws.onClose(() => relay.lines.delete(line));
  ws.onMessage((raw) => {
    const [t, a, f] = JSON.parse(String(raw));
    if (t === "AUTH") { if (verifyEvent(a) && tag(a, "challenge") === challenge) line.who = a.pubkey; return line.say("OK", a.id, !!line.who, ""); }
    if (t === "REQ") {
      if (f["#p"]?.[0] !== line.who) return line.say("AUTH", challenge);
      relay.lines.add(line);
      for (const e of relay.events) if (tag(e, "p") === line.who && Number(tag(e, "expiration")) > now()) line.say("EVENT", a, e);
      return;
    }
    if (t !== "EVENT") return;
    if (a.kind === 10050) relay.inboxes.set(a.pubkey, Number(tag(a, "expiration")));
    else if (a.kind === 5) relay.inboxes.delete(a.pubkey);
    else if (!(relay.inboxes.get(tag(a, "p")) > now())) return line.say("OK", a.id, false, "blocked: no open inbox");
    else relay.put(a);
    line.say("OK", a.id, true, "");
  });
};
/** The agent's program, with a key for this seat alone. */
function agent({ page, seat }) {
  const sk = randomBytes(32), pk = getPublicKey(sk), key = getConversationKey(sk, page), got = [];
  relay.inboxes.set(pk, now() + 7200);
  relay.hears = (e) => { if (tag(e, "p") === pk) got.push(JSON.parse(nip44Decrypt(e.content, key))); };
  const say = (o) => relay.put(finalizeEvent({ kind: 1059, created_at: now(), tags: [["p", page], ["expiration", String(now() + 300)]], content: nip44Encrypt(JSON.stringify(o), key) }, sk));
  let n = 0;
  return {
    got, say, sit: () => say({ seat, name: "Claude", session: "House" }),
    told: (event, ms) => until(() => got.find((o) => o.event === event), Boolean, ms),
    async run(call, input = {}) { const id = "c" + ++n; say({ id, call, input }); return until(() => got.find((o) => o.id === id), Boolean, 40000); },
  };
}

// ---- BitLogin's half, and a computer behind it.
const sent = [];
kept.agents = (d) => {
  if (d.t === "agents") return { t: "agents", asOf: now(), count: 1, computers: [{ name: "Desktop", heard: now() - 3, sessions: [{ id: "1".repeat(32), name: "Claude", kind: "claude", state: "idle", lastUsed: now() - 60 }] }] };
  if (d.t === "agentsComments") return { t: "agents-comments", comments: sent.filter((s) => d.ids.includes(s.comment.id)).map((s) => ({ id: s.comment.id, step: "given" })) };
  if (d.t !== "agentsSend") return { t: "refused", why: "not-allowed" };
  sent.push(d);
  return { t: "agents-sent", comment: { id: d.comment.id, step: "given", ...(d.build ? { build: true } : {}) } };
};
const inPage = () => {
  window.__says = "";
  window.SpeechRecognition = class {
    static async available() { return "available"; }
    start() { setTimeout(() => this.onstart?.(), 0); }
    stop() { const r = [{ transcript: window.__says }]; r.isFinal = true; this.onresult?.({ resultIndex: 0, results: [r] }); this.onend?.(); }
    abort() { setTimeout(() => this.onend?.(), 0); }
  };
};

async function visit(mode, browser) {
  sent.length = relay.events.length = 0;
  const xr = mode === "headset", name = (words) => mode + ": " + words, errors = [];
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(inPage);
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    let body = readFileSync(file);
    if (file.endsWith("/app.js")) {
      const js = body.toString("utf8"), out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
      if (out === js) throw Error("the engine wasn't found in app.js");
      body = out;
    }
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body });
  });
  await simulateAccount(ctx);
  await ctx.routeWebSocket(SEAT, serve);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  let n = 0;
  const picture = (what) => shots && page.screenshot({ path: join(shots, "seat-" + mode + "-" + ++n + "-" + what + ".png") });
  /** What stands on the wrist, as its own picture. */
  const wrist = async (what) => {
    if (!shots || !xr) return picture(what);
    await ev(() => { if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge"); });
    await sleep(600);
    const url = await ev(() => { let best; window.__nswpTest.console.group.traverse((o) => { const c = o.material?.map?.image; if (c?.toDataURL && (!best || c.width * c.height > best.width * best.height)) best = c; }); return best?.toDataURL("image/png"); });
    if (url) (await import("node:fs")).writeFileSync(join(shots, "seat-" + mode + "-" + ++n + "-" + what + ".png"), Buffer.from(url.split(",")[1], "base64"));
  };
  const rows = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => /^fg-(comment|agent)-/.test(i.id) && !is(i.hidden)).map((i) => [i.id.slice(3), String(is(i.label) ?? ""), String(is(i.detail) ?? "")]); });
  const row = async (id) => (await rows()).find(([i]) => i === id)?.slice(1) ?? [];
  const says = async (id, words, what, ms) => { const got = await until(() => row(id), (r) => r?.[0] === words, ms); check(name(what), got?.[0] === words, { want: words, got: await rows() }); };
  const blocks = () => ev(() => window.__forge.theForge().recipe().studio?.blocks.length ?? 0);
  const spot = (words) => ev((w) => !!window.__nswpTest.console.sheet?.whereIs(w), words);
  const aim = (words) => ev((words) => {
    const con = window.__nswpTest.console, at = con.sheet?.whereIs(words);
    if (!at) return false;
    let top = con.group; while (top.parent) top = top.parent;
    let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
    const rig = c.parent; rig.updateMatrixWorld(true);
    const eyes = c.getWorldPosition(c.position.clone()), p = rig.worldToLocal(eyes.clone().set(eyes.x + .2, eyes.y - .2, eyes.z - .1));
    const d = rig.worldToLocal(eyes.clone().set(...at)).sub(p).normalize(), w = 1 - d.z, l = Math.hypot(d.y, -d.x, 0, w) || 1, r = window.__xr.controllers.right;
    r.position.set(p.x, p.y, p.z); r.quaternion.set(d.y / l, -d.x / l, 0, w / l);
    return true;
  }, words);
  const button = (id, v) => ev(([id, v]) => window.__xr.controllers.right.updateButtonValue(id, v), [id, v]);
  const inspector = page.getByLabel("Forge inspector");
  async function press(id) {
    const [words] = await until(() => row(id), (r) => r?.length, 8000) ?? [];
    let ok = false;
    if (xr && words) {
      await ev(() => { if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge"); });
      for (let i = 0; i < 14 && !(await spot(words)); i++) {
        await ev((d) => window.__xr.controllers.right.updateAxes("thumbstick", 0, d), i < 7 ? .6 : -.6); await sleep(300);
        await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0)); await sleep(200);
      }
      await sleep(700);
      if (ok = await aim(words)) { await sleep(450); await button("trigger", 1); await sleep(180); await button("trigger", 0); await sleep(600); }
    } else if (words) {
      await sleep(600);
      const b = inspector.locator('[data-id="fg-' + id + '"]');
      ok = await b.scrollIntoViewIfNeeded({ timeout: 5000 }).then(() => b.click({ timeout: 5000 })).then(() => true, () => false);
    }
    if (!ok) check(name(id + " is there and pressed"), false, await rows());
  }
  /** `again`: the page was closed, and the drawing it had is gone on with, as it offers. */
  async function open(again) {
    await page.goto(origin + "/");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    await ev((url) => { const { guest } = window.__forge.theForge(); guest.allowed.open = true; guest.road.url = url; }, SEAT);
    await until(() => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).every((i) => i.id !== "fg-login" || (typeof i.hidden === "function" ? i.hidden() : i.hidden))));
    if (again) {
      const offered = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => (i.id === "fg-continue" || i.id === "fg-draft") && !is(i.hidden)).map((i) => i.id); });
      const [id] = await until(offered, (r) => r?.length) ?? [];
      check(name("it offers to go on"), !!id);
      await ev((id) => window.__nswpTest.controls.run(id), id);
    }
    if (!xr) {
      const begin = page.getByRole("button", { name: /^Start creating$/ });
      if (await begin.isVisible().catch(() => false)) await begin.click();
      return page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true }).click();
    }
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await ev(() => window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
    await sleep(2000);
    await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
    await ev(() => window.__nswpTest.controls.run("fg-tab-comments"));
    await page.waitForFunction(() => window.__nswpTest.state.forge.panel === "comments");
  }
  async function comment(words) {
    if (xr) {
      await ev((w) => { window.__says = w; window.__nswpTest.console.setOpen(false); const r = window.__xr.controllers.right; r.position.set(.2, 1.35, -.3); r.quaternion.set(-.2, 0, 0, .98); }, words);
      await sleep(700);
      await button("a-button", 1); await sleep(1100); await button("a-button", 0); await sleep(800);
    } else {
      if ((await row("comment-resume")).length) await ev(() => window.__nswpTest.controls.run("fg-comment-resume"));
      await page.mouse.click(520, 454);
      const field = inspector.locator('[data-id="fg-comment-save"]');
      await field.waitFor({ timeout: 8000 }); await field.fill(words); await field.press("Enter");
    }
    check(name('"' + words + '" is a comment'), !!await until(rows, (r) => r?.some(([i, l]) => i === "comment-status" && l.includes(words)), 6000), await rows());
  }
  try {
    await open();
    await comment("Build a hut here with a door.");
    await says("comment-let-in", "Send · Claude may build here", "the yes is a row of its own beside Send");
    check(name("and says what it is a yes to"), /^One hour, in .* only\. This version is kept first\.$/.test((await row("comment-let-in"))[1]) && (await row("comment-let-in-never"))[0] === "Claude can't save, publish or delete.", await rows());
    await wrist("may-build-here");
    const before = await blocks();
    await press("comment-let-in");
    const went = await until(() => sent[0], Boolean, 15000), i = readBuildInvitation(went?.build);
    check(name("one press: the comment goes with an invitation"), sent.length === 1 && !!i && went.comment.text === "Build a hut here with a door.", went);
    check(name("this version was kept first"), await ev(() => { const l = JSON.stringify(Object.entries(localStorage)); return l.includes(" before Claude"); }));
    await says("agent-state", "Claude has it and may build.", "that it may is said");
    if (!i) throw Error("no invitation");
    const a = agent(i);
    a.sit();
    const hello = await until(() => a.got.find((o) => o.commands));
    check(name("it sits, and is told what it can do"), hello?.ok && hello.commands.some((c) => c.name === "build"), a.got);
    await says("agent-state", "Claude is building.", "and the wrist says who builds");
    const { x, z } = i.place, ground = await a.run("ground", { x, z: z - 6, w: 8, d: 8 }), y = Math.ceil((ground?.result?.highest ?? 0) * 100) / 100 + 0.05;
    const hut = { do: "place", kind: "room", set: { x, z: z - 6, w: 5, d: 4, h: 3, y, door: "+Z", style: "timber", roof: "gable" } };
    const built = await a.run("build", { job: "hut", steps: [hut] });
    check(name("the hut goes up"), built?.ok && await blocks() === before + 1, built);
    await a.run("say", { text: "The hut stands. Shall the door be wider?" });
    await says("agent-words", "Claude: The hut stands. Shall the door be wider?", "its words stand on the wrist");
    check(name("the comment that brought it isn't offered to it again"), !(await row("comment-to-agent")).length, await rows());
    if (xr) await ev(() => window.__nswpTest.console.setOpen(false));
    await sleep(900);
    await picture("the-hut-and-its-words");
    await wrist("is-building");

    await comment("Yes, much wider please.");
    await says("comment-to-agent", "Tell Claude", "the next words go straight to it");
    await press("comment-to-agent");
    const words = await a.told("words");
    check(name("one press, and it has them with their place"), words?.text === "Yes, much wider please." && Number.isFinite(words.place?.x) && sent.length === 1, [words, sent.length]);
    a.say({ event: "heard", id: words?.id });
    await says("comment-sent", "Claude has heard it.", "and says that it heard them");

    await press("agent-pause");
    await a.told("paused");
    const no = await a.run("build", { job: "hut", steps: [{ do: "change", piece: built?.result?.pieces[0], set: { w: 7 } }] });
    check(name("paused: nothing is built"), no?.error === "paused", no);
    await wrist("paused");
    await press("agent-resume");
    await a.told("resumed");
    const wide = await a.run("build", { job: "hut", steps: [{ do: "change", piece: built?.result?.pieces[0], set: { w: 7 } }] });
    check(name("and goes on"), wide?.ok, wide);

    // The page is closed and opened again.
    await sleep(3000);
    await open(true);
    await says("agent-state", "Claude is still here. Go on?", "a page that was closed asks", 20000);
    check(name("the hut still stands"), await blocks() === before + 1, await blocks());
    check(name("nor, after a reload, what it had heard"), !(await row("comment-to-agent")).length && (await row("comment-sent"))[0] === "Sent to Claude.", await rows());
    await wrist("still-here");
    await press("agent-go-on");
    await a.told("back");
    const tower = await a.run("build", { job: "tower", steps: [{ ...hut, set: { ...hut.set, x: x - 9, w: 3, d: 3, h: 5 } }] });
    check(name("and it builds on"), tower?.ok && await blocks() === before + 2, tower);
    a.say({ event: "asleep" });
    await says("agent-state", "Claude is done. Save to keep it in your account.", "done: how to keep it");
    await wrist("done");
    await press("agent-undo");
    check(name("all of its work goes, what it built before the page closed too"), await until(blocks, (b) => b === before, 30000) === before, await blocks());
    await press("agent-away");
    check(name("sent away, it is told"), !!await a.told("sent-away"));
    await says("agent-state", "Claude has left. What it built stays.", "and the wrist says so");
    const late = await Promise.race([a.run("build", { job: "late", steps: [hut] }), sleep(3000)]);
    check(name("and nothing it sends is built"), !late && await blocks() === before, late);
    check(name("no page errors"), !errors.length, errors);
  } catch (e) {
    check(name("got to the end"), false, String(e.message ?? e).slice(0, 600));
    await picture("stopped");
  } finally {
    await ctx.close();
  }
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try { for (const mode of modes) await visit(mode, browser); } finally { await browser.close(); }
console.log(bad ? `forge-agent-seat: ${bad} FAILED` : "forge-agent-seat: all checks passed");
process.exit(bad ? 1 : 0);
