// From a comment to a finished house, in a made-up headset by its ray and trigger: Send, "Let Claude build here" before the comment has
// arrived, the agent's figure, its question and the Answer, Stop, Go on, a page that was closed, the headset off for ten minutes, taking all
// of it back and bringing it back, Send away, and an hour that ends while it builds. BitLogin, the computer, the agent and the relay are made
// up here; nothing reaches a real one, and there is no outside network. The page keeps this shut until it is said to open, so the trial
// opens it for itself. After building Forge:
//   node --import tsx trials/forge-agent-seat.mjs [headset] [desk]     (DIST=<folder>, SHOTS=<folder>, --vulkan)
// With --new: "Build here with a new Claude" instead, from the press to the first thing built; two at work already, the same chat for the next
// comment, a computer that is off, and a leave that brought nobody and ends before a new Claude gets one. Then somebody who allowed comments
// before chats could be started: BitLogin's window straight from the press, no and yes; and a headset that can show no window.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";
import { finalizeEvent, getConversationKey, getPublicKey, nip44Decrypt, nip44Encrypt, readCommentBuild, verifyEvent } from "@nswp/core";
import { ROOT, SEALED, GRAPHICS } from "./lib.mjs";
import { headset, inPage, origin, serveForge } from "./forge-seat-page.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), shots = process.env.SHOTS, SEAT = "wss://seat.trial.test/";
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2).filter((a) => !a.startsWith("--")), modes = asked.length ? asked : ["headset", "desk"];
setTimeout(() => { console.error("forge-agent-seat: over 14 minutes"); process.exit(2); }, 840000).unref();
/** So far ahead (s) everybody's clock is: ten minutes without the headset, and the hour, in a moment. */
let later = 0, arrived = true;
const now = () => Math.floor(Date.now() / 1000) + later, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
const sent = [], fresh = process.argv.includes("--new");
/** With --new: the chats this computer has, whether it can start one, and why it doesn't. `open`: a page's inbox that must be shut by the next send. */
const FORGE = "1".repeat(32), HOUSE = "2".repeat(32), START = "3".repeat(32), desk = { chats: [], on: true, why: "", first: "", shut: undefined, ask: false, asked: [], answer: undefined };
const begins = () => Object.assign(desk, { ask: false, asked: [], answer: undefined, chats: [{ id: FORGE, name: "Forge", builds: "no" }], on: true, why: "", first: "", shut: undefined });
const started = (d, say) => {
  if (d.t === "agents") return { t: "agents", asOf: now(), count: 1, computers: [{ name: "Desktop", heard: now() - (desk.on ? 3 : 86400), starts: [{ id: START, kind: "claude", ...(desk.ask ? { ask: true } : {}) }],
    sessions: desk.chats.map((c, n) => ({ kind: "claude", state: "idle", lastUsed: now() - 60 - n, ...c })) }] };
  if (d.t === "agentsComments") return { t: "agents-comments", comments: sent.filter((s) => s.step && d.ids.includes(s.comment.id)).map((s) => ({ id: s.comment.id, step: s.step, ...(s.build ? { build: true } : {}), ...(s.to === START ? { session: HOUSE } : {}) })) };
  if (d.t === "agentsAllow") {
    desk.asked.push(d);
    if (!desk.ask) return { t: "agents-allowed" };
    // BitLogin's own window is up now, and its answer comes under the same id. Until then nothing may have gone out.
    desk.answer = (yes) => { desk.ask = !yes; return say(yes ? { t: "agents-allowed", id: d.id } : { t: "refused", id: d.id, why: "declined" }); };
    return { t: "asking" };
  }
  if (d.t !== "agentsSend") return { t: "refused", why: "not-allowed" };
  if (d.to === START && desk.ask) return { t: "refused", why: "not-allowed" };
  if (d.build && !readCommentBuild(d.build, now())) return { t: "refused", why: "build" };
  const { to } = d, step = desk.why ? "limited" : "given";
  if (desk.first) desk.shut = !relay.inboxes.has(desk.first);
  sent.push({ ...d, to, step });
  return { t: "agents-sent", comment: { id: d.comment.id, step, ...(desk.why ? { why: desk.why } : { ...(d.build ? { build: true } : {}), ...(to === START ? { session: HOUSE } : {}) }) } };
};
kept.agents = (d, say) => {
  if (fresh) return started(d, say);
  if (d.t === "agents") return { t: "agents", asOf: now(), count: 1, computers: [{ name: "Desktop", heard: now() - 3, sessions: [{ id: "1".repeat(32), name: "Claude", kind: "claude", state: "idle", lastUsed: now() - 60 }] }] };
  if (d.t === "agentsComments") return { t: "agents-comments", comments: sent.filter((s) => d.ids.includes(s.comment.id)).map((s) => ({ id: s.comment.id, step: arrived ? "given" : "sent", ...(s.build ? { build: true } : {}) })) };
  if (d.t !== "agentsSend") return { t: "refused", why: "not-allowed" };
  // As BitLogin does it, with the same reader: one part too many, and neither the leave nor the comment goes.
  if (d.build && !readCommentBuild(d.build, now())) return { t: "refused", why: "build" };
  sent.push(d);
  return { t: "agents-sent", comment: { id: d.comment.id, step: arrived ? "given" : "sent", ...(d.build ? { build: true } : {}) } };
};
/** `older`: somebody who allowed comments before chats could be started. "window": BitLogin's window can be shown, "none": it can't. */
async function visit(mode, browser, older) {
  sent.length = relay.events.length = later = 0;
  relay.inboxes.clear();
  const xr = mode === "headset", name = (words) => mode + ": " + words, errors = [];
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(inPage, SEAT);
  if (xr) await headset(ctx);
  // As BitBrowser says it: a window of the page's is shown over the world.
  if (xr && older === "window") await ctx.addInitScript(() => { window.nswp = { can: (what) => what === "windows" }; });
  await serveForge(ctx, dist);
  await simulateAccount(ctx);
  await ctx.routeWebSocket(SEAT, serve);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  let n = 0;
  const picture = (what) => shots && page.screenshot({ path: join(shots, (fresh ? "new-" : "seat-") + mode + (older ? "-older-" + older : "") + "-" + ++n + "-" + what + ".png") });
  const ahead = async (s) => { later += s; await ev((s) => window.__later(s), later); };
  /** BitLogin says that something changed at the computers. */
  const news = () => page.frames().find((f) => f.url().includes("bitlogin.network"))?.evaluate((o) => parent.postMessage({ nswp: "nswp-signer", v: 1, t: "agents-changed" }, o), origin);
  /** What stands on the wrist, as its own picture. */
  const wrist = async (what) => {
    if (!shots || !xr) return picture(what);
    await ev(() => { if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge"); });
    await sleep(600);
    const url = await ev(() => { let best; window.__nswpTest.console.group.traverse((o) => { const c = o.material?.map?.image; if (c?.toDataURL && (!best || c.width * c.height > best.width * best.height)) best = c; }); return best?.toDataURL("image/png"); });
    if (url) (await import("node:fs")).writeFileSync(join(shots, (fresh ? "new-" : "seat-") + mode + (older ? "-older-" + older : "") + "-" + ++n + "-" + what + ".png"), Buffer.from(url.split(",")[1], "base64"));
  };
  const rows = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => /^fg-(comment|agent|wrist-tools)/.test(i.id) && !is(i.hidden)).map((i) => [i.id.slice(3), String(is(i.label) ?? ""), String(is(i.detail) ?? "")]); });
  const row = async (id) => (await rows()).find(([i]) => i === id)?.slice(1) ?? [];
  const says = async (id, words, what, ms) => { const got = await until(() => row(id), (r) => r?.[0] === words, ms); check(name(what), got?.[0] === words, { want: words, got: await rows() }); };
  /** What the state's rows say, as one text. */
  const stands = async () => (await rows()).filter(([i]) => i.startsWith("agent-state")).map(([, l]) => l).join(" ");
  const state = async (words, what, ms) => { const got = await until(stands, (s) => words.test(s), ms); check(name(what), words.test(got ?? ""), got); };
  const BUILDS = /^Claude may build until \d\d:\d\d\.$/;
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
  /** `again`: the page was closed, and has so many blocks: its world comes back by itself. */
  async function open(again) {
    await page.goto(origin + "/");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    await until(() => ev(() => window.__forge.theForge().guest.allowed.open));
    await until(() => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).every((i) => i.id !== "fg-login" || (typeof i.hidden === "function" ? i.hidden() : i.hidden))));
    if (again) check(name("the world with its work opens by itself"), await until(blocks, (n) => n === again, 30000) === again, await blocks());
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
  /** While it builds, one press reaches Stop: at the desk and on a phone from every panel, in the headset from pages behind any tool. */
  async function stopFromEverywhere(a) {
    const run = (id) => ev((id) => window.__nswpTest.controls.run(id), id), missed = [];
    const paused = () => a.got.filter((o) => o.event === "paused").length, resumed = () => a.got.filter((o) => o.event === "resumed").length;
    const stops = async (where, pressStop) => {
      const n = paused(), m = resumed();
      await pressStop();
      if (await until(paused, (now) => now > n, 5000) === n) return void missed.push(where);
      if (xr) await ev(() => window.__forge.theForge().wrist.home()); else await run("fg-tab-comments");
      await until(() => row("agent-resume"), (r) => r?.length, 5000);
      await run("fg-agent-resume");
      if (await until(resumed, (now) => now > m, 5000) === m) missed.push("go on after " + where);
    };
    if (xr) {
      for (const [tab, deep, what] of [["fg-tab-terrain", "fg-wrist-plants", "stop-behind-plants"], ["fg-tab-build", "fg-wrist-guides", "stop-behind-the-grid"]]) {
        await ev(() => window.__forge.theForge().wrist.home());
        await run(tab); await sleep(200); await run(deep); await sleep(700);
        await wrist(what);
        await stops(tab + " " + deep, async () => { if (await aim("Stop")) { await sleep(450); await button("trigger", 1); await sleep(180); await button("trigger", 0); await sleep(500); } });
      }
      check(name("Stop is first behind any tool too, and a press on it stops"), !missed.length, missed);
      return;
    }
    const line = page.locator('[data-id="forge-building"]'), places = {}, tabs = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "forge").items.map((i) => i.id).filter((id) => id.startsWith("fg-tab-")));
    for (const [form, width, height] of [["desk", 1280, 900], ["phone", 375, 812]]) {
      await page.setViewportSize({ width, height });
      await sleep(600);
      places[form] = new Set();
      await page.getByLabel("Forge workspace").locator('[data-tool="Comments"]').click({ timeout: 5000 }).catch(() => missed.push(form + " Comments"));
      for (const tab of [...tabs, "worlds"]) {
        if (tab === "worlds") {
          if (form === "phone") { await inspector.getByRole("button", { name: "Close", exact: true }).click({ timeout: 5000 }).catch(() => missed.push("phone Done")); await sleep(300); }
          await page.getByLabel("Forge workspace").locator('[data-tool="Worlds"]').click({ timeout: 5000 }).catch(() => missed.push(form + " Worlds"));
        } else await run(tab);
        await sleep(250);
        const box = await line.boundingBox({ timeout: 3000 }).catch(() => null);
        if (!box || box.x < 0 || box.x + box.width > width || box.y < 0 || box.y + box.height > height) missed.push([form, tab, box]);
        else if (tab !== "worlds") places[form].add(Math.round(box.x + box.width) + "," + Math.round(box.y));
        if (tab === "fg-tab-terrain" || tab === "worlds") await picture("stop-on-the-" + form + "-" + tab.replace("fg-tab-", ""));
        await stops(form + " " + tab, () => line.locator(".stop").click({ timeout: 3000 }).catch(() => {}));
        if (tab === "worlds") await page.getByLabel("Forge worlds").getByRole("button", { name: "Close", exact: true }).click({ timeout: 2000 }).catch(() => {});
      }
    }
    check(name("Stop stands in every panel, on a phone too, and a press on it stops"), !missed.length && tabs.length > 8, [missed, tabs]);
    check(name("and always in the same place"), places.desk.size === 1 && places.phone.size === 1, [[...places.desk], [...places.phone]]);
    // The world's name and where it is kept stand on the left of the same row (kept-bar.ts), also in a narrow window.
    const kept = page.getByLabel("Forge workspace").locator(".kept"), over = [];
    for (const width of [1280, 960]) {
      await page.setViewportSize({ width, height: 900 });
      await run("fg-tab-build");
      await sleep(500);
      const a = await line.boundingBox({ timeout: 3000 }).catch(() => null), b = await kept.boundingBox({ timeout: 3000 }).catch(() => null);
      if (!a || !b || (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height)) over.push([width, a, b]);
      await picture("beside-the-name-" + width);
    }
    check(name("and it doesn't lie over the world's name"), !over.length, over);
    await run("fg-tab-build");
    await sleep(300);
    await line.locator(".words").click({ timeout: 3000 }).catch(() => {});
    check(name("a press on its words leads to the comments"), await until(() => ev(() => window.__nswpTest.state.forge.panel === "comments")), "");
    await page.setViewportSize({ width: 1280, height: 900 });
    await sleep(600);
  }
  async function newClaude() {
    begins();
    const NEW = "Build here with a new Claude", LETS = "Send, and let Claude build here", who = async () => (await rows()).filter(([i]) => i.startsWith("comment-who-"));
    const chooses = async (id) => { await press("comment-other"); await until(who, (r) => r?.length > 1, 8000); await sleep(600); if (id) await press(id); };
    const sits = sat;
    await open();
    await comment("Build a hut here with a door.");
    await says("comment-to-agent", "Send to: Forge", "a plain Send is still for an ordinary chat");
    await chooses();
    const list = await who();
    check(name("building with a new Claude is the first in the list"), list[0]?.[1] === NEW && list[0][2] === "On Desktop. Knows this world, not your other chats.", list);
    await wrist("the-list");
    await press("comment-who-new");
    await says("comment-to-agent", LETS, "Send then says what it does");
    const about = (await rows()).filter(([i]) => /^comment-let-in-\d/.test(i)).map(([, l]) => l).join(" ");
    check(name("with the words of the yes under it"), /^In .* only, for one hour\. It can also change or remove what's there\. .* is kept as it is now, so you can go back\. Claude can't save or publish\.$/.test(about), about);
    await sleep(1500);
    check(name("and choosing it has sent nothing"), !sent.length, sent);
    await wrist("send-and-let-it-build");
    const before = await blocks();
    desk.why = "building";
    await press("comment-to-agent");
    await says("comment-sent", "Enough agents are building already. Send one away in the world it builds in, or wait until it's done.", "two at work already: it says why no chat was started");
    await sleep(2000);
    check(name("nobody is awaited, and it doesn't go again by itself"), sent.length === 1 && !(await rows()).some(([i, l]) => i.startsWith("agent-") && l), [sent.length, await rows()]);
    await wrist("two-at-work");
    desk.why = "";
    const from = performance.now();
    await press("comment-to-agent");
    const { a, it: i } = await sits(1);
    check(name("one press: the comment and the leave go together to a new chat"), sent.length === 2 && sent[1].to === START && !i.of && sent[1].comment.id === sent[0].comment.id && sent[1].comment.text === "Build a hut here with a door.", sent);
    check(name("this version was kept first"), await ev(() => JSON.stringify(Object.entries(localStorage)).includes(" before Claude")));
    await state(BUILDS, "it is here, and it says how long it may build");
    const { x, z } = i.place, ground = await a.run("ground", { x, z: z - 6, w: 8, d: 8 }), y = Math.ceil((ground?.result?.highest ?? 0) * 100) / 100 + 0.05;
    const hut = { do: "place", kind: "room", set: { x, z: z - 6, w: 5, d: 4, h: 3, y, door: "+Z", style: "timber", roof: "gable" } };
    const built = await a.run("build", { job: "hut", steps: [hut] });
    check(name("the first thing stands"), built?.ok && await blocks() === before + 1, built);
    console.log("     " + name("from the press to the first thing built, with an agent that answers at once: " + Math.round(performance.now() - from) + " ms"));
    await wrist("is-building");
    if (xr) { await ev(() => window.__nswpTest.console.setOpen(false)); await sleep(900); await picture("the-hut"); }
    if (xr) { await ev(() => window.__nswpTest.controls.signal("show:forge")); await press("agent-stop"); } else await page.locator('[data-id="forge-building"] .stop').click({ timeout: 5000 }).catch(() => {});
    check(name("Stop reaches a chat begun this way"), !!await a.told("paused"), a.got.slice(-3));
    const no = await a.run("build", { job: "more", steps: [{ ...hut, set: { ...hut.set, x: x + 9 } }] });
    check(name("and nothing more is built"), no?.error === "paused" && await blocks() === before + 1, no);
    await wrist("stopped");
    await press("agent-away");
    check(name("Send Claude away: it is told, and what it built stays"), !!await a.told("sent-away") && await blocks() === before + 1, a.got.slice(-3));

    // The next comment: the same chat, which knows what was built. The computer says for which world it was started.
    desk.chats.unshift({ id: HOUSE, name: "House", builds: "yes", buildsIn: { site: origin, name: sent[1].comment.world?.name ?? i.world, ...(sent[1].comment.world?.id ? { id: sent[1].comment.world.id } : {}) } });
    await news();
    await comment("Now a small tower here.");
    if (xr) await ev(() => window.__nswpTest.controls.signal("show:forge"));
    await chooses();
    check(name("the chat that built here comes first, and a new one last"), /^Claude · builds in /.test((await who())[0]?.[1] ?? "") && (await who()).some(([, l]) => l === NEW), await who());
    await wrist("the-same-chat-again");
    await press("comment-who-new");
    await says("comment-to-agent", LETS, "it is let in by the same press");
    await press("comment-to-agent");
    const second = await sits(2);
    check(name("and it is that chat, with a leave of its own"), sent[2].to === HOUSE && second.it.seat !== i.seat, sent[2]);
    await state(BUILDS, "it builds again");
    if (xr) await press("agent-stop"); else await page.locator('[data-id="forge-building"] .stop').click({ timeout: 5000 }).catch(() => {});
    await press("agent-away");
    await second.a.told("sent-away");

    // The computer is off.
    desk.on = false;
    await news();
    await comment("And a bench here.");
    if (xr) await ev(() => window.__nswpTest.controls.signal("show:forge"));
    await chooses();
    check(name("a computer that is off offers nobody to build"), !(await who()).some(([, l]) => /build/i.test(l)) && (await who()).some(([, l]) => l === "Forge"), await who());
    await wrist("the-computer-is-off");
    desk.on = true;

    // An ordinary chat is let in and never comes.
    desk.chats = [{ id: FORGE, name: "Forge" }];
    await news();
    await until(who, (r) => r?.some(([, l]) => l === NEW), 8000);
    await press("comment-who-1");
    await says("comment-to-agent", "Send to: Forge", "a plain Send again");
    await press("comment-to-agent");
    await says("comment-let-in", "Let Forge build here", "it may be let in");
    await press("comment-let-in");
    const none = readCommentBuild((await until(() => sent[4], Boolean, 15000))?.build, now());
    if (!none) throw Error("no leave for the ordinary chat");
    desk.first = none.page;
    check(name("its leave is open"), await until(() => relay.inboxes.has(none.page)) === true, [...relay.inboxes.keys()].length);
    await ahead(62);
    await says("comment-let-new", "Let a new Claude build here", "after a minute a new one can come instead");
    await wrist("it-has-not-come");
    await press("comment-let-new");
    const last = await sits(5);
    check(name("the first leave had ended before the second went out"), desk.shut === true && last.it.page !== none.page && last.it.of === sent[3].comment.id && sent[5].to === START, [desk.shut, sent.slice(3)]);
    await state(BUILDS, "and the new one is here");
    agent(none).sit();
    await sleep(2500);
    check(name("the first can't come in any more"), sent.length === 6 && last.a.got.every((o) => o.event !== "closed"), last.a.got.slice(-3));
    await wrist("the-new-one-is-here");
    check(name("no page errors"), !errors.length, errors);
  }
  /** Their yes is from before chats could be started: BitLogin asks about that once, at the press that starts one. */
  async function olderYes() {
    begins();
    desk.ask = true;
    const LETS = "Send, and let Claude build here", NO = "Not allowed, so no new chat was started.", before = () => ev(() => JSON.stringify(Object.entries(localStorage)).includes(" before Claude"));
    let windows = 0;
    ctx.on("page", () => windows++);
    const quiet = async () => !sent.length && !relay.inboxes.size && !(await before());
    await open();
    await comment("Build a hut here with a door.");
    await press("comment-other"); await until(rows, (r) => r?.some(([i]) => i === "comment-who-new"), 8000); await sleep(600);
    await press("comment-who-new");
    await says("comment-to-agent", LETS, "an older yes: the button says the same");
    check(name("and choosing opens no window"), !desk.asked.length && !windows, [desk.asked, windows]);
    if (older === "none") {
      await press("comment-to-agent");
      await until(() => row("comment-other"), (r) => r?.[0] === "Leave VR to allow it", 8000);
      check(name("no window can open here: it says where to allow it, and the way out of VR stands beside it"), (await row("comment-other"))[0] === "Leave VR to allow it" && /on your phone, under Sites you allowed/.test((await row("comment-sent"))[0] ?? ""), await rows());
      check(name("the comment waits, and nothing was kept, made or sent"), await quiet() && !windows && !desk.asked.length, [sent, windows, desk.asked]);
      await wrist("no-window-here");
      desk.ask = false;
      await press("comment-to-agent");
      const { it } = await sat(0);
      check(name("allowed on the phone: the same press sends, and nobody asks again"), sent.length === 1 && sent[0].to === START && !!it && !desk.asked.length, [sent, desk.asked]);
      await state(BUILDS, "and it is here");
      check(name("no page errors"), !errors.length, errors);
      return;
    }
    const opens = async (nth) => {
      await press("comment-to-agent");
      await until(() => desk.asked.length === nth && desk.answer, Boolean, 8000);
      check(name("the press opens BitLogin's window, and asks about new chats"), desk.asked.length === nth && desk.asked.at(-1).start === true && windows === nth, [desk.asked, windows]);
      await sleep(3000);
      check(name("while they read, nothing is kept, made or sent"), await quiet(), [sent, [...relay.inboxes.keys()]]);
    };
    const answers = async (yes) => { const say = desk.answer; desk.answer = undefined; await say(yes); /* BitLogin closes its own window. */ for (const p of ctx.pages()) if (p !== page) await p.close(); };
    await opens(1);
    await wrist("the-window-is-up");
    await answers(false);
    await says("comment-sent", NO, "no: one quiet line");
    check(name("and the comment is still here, unsent, with the same button"), await quiet() && (await row("comment-to-agent"))[0] === LETS, await rows());
    await wrist("they-said-no");
    await opens(2);
    const from = performance.now();
    await answers(true);
    await until(() => sent[0], Boolean, 15000);
    await until(stands, (s) => !!s, 5000);
    await wrist("on-its-way");
    const { a, it } = await sat(0);
    check(name("yes: the comment and the leave go by themselves, once"), sent.length === 1 && sent[0].to === START && !it.of && desk.asked.length === 2 && await before(), [sent, desk.asked]);
    check(name("and its hour began only after the yes"), it.until - now() > 3540, it.until - now());
    await state(BUILDS, "it is here");
    const { x, z } = it.place, ground = await a.run("ground", { x, z: z - 6, w: 8, d: 8 }), y = Math.ceil((ground?.result?.highest ?? 0) * 100) / 100 + 0.05, had = await blocks();
    const built = await a.run("build", { job: "hut", steps: [{ do: "place", kind: "room", set: { x, z: z - 6, w: 5, d: 4, h: 3, y, door: "+Z", style: "timber", roof: "gable" } }] });
    check(name("the first thing stands, from that one press"), built?.ok && await blocks() === had + 1, built);
    console.log("     " + name("from their yes to the first thing built, pictures included: " + Math.round(performance.now() - from) + " ms"));
    await wrist("is-building");
    if (xr) { await ev(() => window.__nswpTest.console.setOpen(false)); await sleep(900); await picture("the-hut"); }
    check(name("no page errors"), !errors.length, errors);
  }
  const sat = async (n) => {
    const it = readCommentBuild((await until(() => sent[n], Boolean, 15000))?.build, now());
    if (!it) throw Error("no invitation in send " + n + " of " + sent.length);
    const a = agent(it); a.sit(); await until(() => a.got.find((o) => o.commands));
    return { a, it };
  };
  try {
    if (older) return await olderYes();
    if (fresh) return await newClaude();
    await open();
    await comment("Build a hut here with a door.");
    await says("comment-to-agent", "Send to: Claude", "there is one Send");
    check(name("and nothing beside it that lets anybody build"), !(await rows()).some(([, l]) => /build here/.test(l)), await rows());
    await wrist("one-send");
    // Their computer takes its time with the comment.
    arrived = false;
    await press("comment-to-agent");
    await says("comment-let-in", "Let Claude build here", "where Send stood they can let it build");
    const said = await rows(), about = said.filter(([i]) => i.startsWith("comment-let-in")).flatMap(([i, l, d]) => (i === "comment-let-in" ? [d] : [l])).join(" ");
    check(name("it says what a plain comment does"), said.some(([, l]) => /^(On its way|Sent) to Claude\.$/.test(l)) && said.some(([, l]) => l === "It can answer, but not build."), said);
    check(name("and what the yes is to"), /^In .* only, for one hour\. It can also change or remove what's there\. .* is kept as it is now, so you can go back\. Claude can't save or publish\.$/.test(about), about);
    check(name("a plain comment has no invitation"), sent.length === 1 && !sent[0].build, sent);
    await wrist("let-it-build");
    const before = await blocks();
    await press("comment-let-in");
    await state(/^Claude is let in as soon as it has your comment\.$/, "pressed before the comment has arrived: it says what it waits for");
    await sleep(2500);
    check(name("and no invitation goes yet"), sent.length === 1, sent.length);
    await wrist("waits-for-the-comment");
    arrived = true;
    await news();
    const went = await until(() => sent[1], Boolean, 15000), i = readCommentBuild(went?.build);
    check(name("one press: the invitation goes, and names the comment it has"), sent.length === 2 && !!i && i.of === sent[0].comment.id && went.comment.id !== i.of, went);
    check(name("this version was kept first"), await ev(() => { const l = JSON.stringify(Object.entries(localStorage)); return l.includes(" before Claude"); }));
    await state(/^Claude is on its way\. You can walk on\.$/, "the wait has its words");
    await wrist("on-its-way");
    if (!i) throw Error("no invitation");
    const a = agent(i);
    a.sit();
    const hello = await until(() => a.got.find((o) => o.commands));
    check(name("it sits, and is told what it can do"), hello?.ok && hello.commands.some((c) => c.name === "build"), a.got);
    await state(BUILDS, "and it says how long it may build");
    const { x, z } = i.place, ground = await a.run("ground", { x, z: z - 6, w: 8, d: 8 }), y = Math.ceil((ground?.result?.highest ?? 0) * 100) / 100 + 0.05;
    const hut = { do: "place", kind: "room", set: { x, z: z - 6, w: 5, d: 4, h: 3, y, door: "+Z", style: "timber", roof: "gable" } };
    const built = await a.run("build", { job: "hut", steps: [hut] });
    check(name("the hut goes up"), built?.ok && await blocks() === before + 1, built);
    if (xr) {
      await ev(() => { window.__nswpTest.console.setOpen(false); });
      await sleep(300);
      await ev(() => window.__nswpTest.controls.signal("show:forge"));
      await until(() => row("wrist-tools"), (r) => r.length);
      const first = (await rows()).map(([i]) => i).filter((i) => !/^agent-(state|words)/.test(i)).sort();
      check(name("the wrist opens on Stop, with one way to the tools"), first.join() === "agent-stop,wrist-tools", first);
      await wrist("is-building");
    }
    await stopFromEverywhere(a);
    await a.run("say", { text: "The hut stands. Shall the door be wider?" });
    await says("agent-state", "Claude asks:", "a question is one");
    await says("agent-words", "The hut stands. Shall the door be wider?", "and stands under it in its own words");
    await wrist("asks");
    if (xr) await ev(() => window.__nswpTest.console.setOpen(false));
    await sleep(900);
    await picture("the-hut-and-its-question");
    await press("agent-answer");
    check(name("Answer opens the comments"), await until(() => ev(() => window.__nswpTest.state.forge.panel === "comments")));
    check(name("the comment that brought it isn't offered to it again"), !(await row("comment-to-agent")).length, await rows());

    await comment("Yes, much wider please.");
    await says("comment-to-agent", "Tell Claude", "the next words go straight to it");
    await press("comment-to-agent");
    const words = await a.told("words");
    check(name("one press, and it has them with their place"), words?.text === "Yes, much wider please." && Number.isFinite(words.place?.x) && sent.length === 2, [words, sent.length]);
    check(name("answered: it asks no more"), !(await rows()).some(([i]) => /^agent-(answer|words)/.test(i)) && !/asks/.test(await stands()), await rows());
    a.say({ event: "heard", id: words?.id });
    await says("comment-sent", "Claude has heard it.", "and says that it heard them");

    const paused = () => a.got.filter((o) => o.event === "paused").length, pauses = paused();
    if (xr) await press("agent-stop"); else await page.locator('[data-id="forge-building"] .stop').click({ timeout: 5000 }).catch(() => {});
    check(name("Stop stops it"), await until(paused, (n) => n > pauses) > pauses, a.got.slice(-3));
    const no = await a.run("build", { job: "hut", steps: [{ do: "change", piece: built?.result?.pieces[0], set: { w: 7 } }] });
    check(name("stopped: nothing is built"), no?.error === "paused", no);
    const stopped = (await rows()).map(([i]) => i);
    await state(/^Claude has stopped\. What it built stays\.$/, "and it says so");
    check(name("then come Go on, Take back and Send away"), ["agent-resume", "agent-undo", "agent-away"].every((id) => stopped.includes(id)), stopped);
    await wrist("stopped");
    await press("agent-resume");
    await a.told("resumed");
    const wide = await a.run("build", { job: "hut", steps: [{ do: "change", piece: built?.result?.pieces[0], set: { w: 7 } }] });
    check(name("and goes on"), wide?.ok, wide);

    // The page is closed and opened again.
    await sleep(3000);
    await open(before + 1);
    await state(/^What Claude built is here\. Let it go on\?$/, "a page that was closed asks", 20000);
    // After a reload no comment is chosen: look at the one it had heard.
    await ev(() => window.__nswpTest.controls.run("fg-comment-next"));
    await until(() => row("comment-sent"), (r) => r?.length);
    check(name("not offered again, after a reload, what it had heard"), !(await row("comment-to-agent")).length && (await row("comment-sent"))[0] === "Sent to Claude.", await rows());
    await wrist("let-it-go-on");
    await press("agent-go-on");
    await a.told("back");
    const tower = await a.run("build", { job: "tower", steps: [{ ...hut, set: { ...hut.set, x: x - 9, w: 3, d: 3, h: 5 } }] });
    check(name("and it builds on"), tower?.ok && await blocks() === before + 2, tower);
    let all = before + 2;
    if (xr) {
      // The headset comes off in the middle of the work, for ten minutes.
      await ev(() => window.__xr.updateVisibilityState("hidden"));
      await sleep(600);
      await ev(() => { window.__off = true; });
      const shed = a.run("build", { job: "shed", steps: [{ ...hut, set: { ...hut.set, x: x + 9, w: 3, d: 3 } }] });
      await sleep(4000);
      check(name("the headset is off: nothing goes up"), await blocks() === all, await blocks());
      await ahead(600);
      await ev(() => { window.__xr.updateVisibilityState("visible"); window.__on(); });
      check(name("on again after ten minutes: it hears so"), !!await until(() => a.got.filter((o) => o.event === "back").length > 1), a.got.slice(-3));
      const up = await shed;
      check(name("and what was asked meanwhile goes up, once"), up?.ok && await until(blocks, (b) => b === all + 1) === all + 1, [up, await blocks()]);
      all++;
      await state(BUILDS, "the same hour goes on");
    }
    a.say({ event: "asleep" });
    await state(/^Claude is done\. Kept in your account as .+\.$/, "done: a version is kept by itself, and it says where", 60000);
    await wrist("done");
    await press("agent-undo");
    check(name("one press takes all of it back, what it built before the page closed too"), await until(blocks, (b) => b === before, 30000) === before, await blocks());
    await state(/^Taken back\./, "and says so");
    await wrist("taken-back");
    await press("agent-bring");
    check(name("it can be brought back"), await until(blocks, (b) => b === all, 30000) === all, await blocks());
    await press("agent-undo");
    check(name("and taken back again"), await until(blocks, (b) => b === before, 30000) === before, await blocks());
    await press("agent-away");
    check(name("sent away, it is told"), !!await a.told("sent-away"));
    await state(/^Taken back\.|^Claude has left\./, "and the wrist says so");
    const late = await Promise.race([a.run("build", { job: "late", steps: [hut] }), sleep(3000)]);
    check(name("and nothing it sends is built"), !late && await blocks() === before, late);

    // Another comment, and the hour ends while it builds.
    await comment("Now a small tower here.");
    await press("comment-to-agent");
    await press("comment-let-in");
    const next = readCommentBuild((await until(() => sent[3], Boolean, 15000))?.build, now());
    check(name("let in again by a press of its own"), !!next && next.seat !== i.seat && next.of === sent[2]?.comment.id, sent.slice(2));
    if (!next) throw Error("no second invitation");
    const b = agent(next);
    b.sit();
    await until(() => b.got.find((o) => o.commands));
    const first = await b.run("build", { job: "tower", steps: [hut] });
    check(name("it builds"), first?.ok && await blocks() === before + 1, first);
    await ahead(3600 - 170);
    await state(/^Claude's hour is almost over\. Let it finish\?$/, "shortly before the hour is over it asks");
    await wrist("almost-over");
    b.say({ id: "last", call: "build", input: { job: "tower", steps: [1, 2, 3, 4].map((n) => ({ ...hut, set: { ...hut.set, x: x + 7 * n, w: 3, d: 3 } })) } });
    await sleep(150);
    await ahead(175);
    await state(/^Claude has left\. What it built stays\.$/, "no answer: the hour ends while it builds");
    await sleep(3000);
    const stood = await blocks();
    b.say({ id: "after", call: "build", input: { job: "more", steps: [hut] } });
    await sleep(3000);
    check(name("nothing more is built after it, and what stands is whole"), await blocks() === stood && [before + 1, before + 5].includes(stood), [stood, await blocks()]);
    await wrist("the-hour-is-over");
    await press("agent-undo");
    check(name("and all of it can still be taken back"), await until(blocks, (n) => n === before, 30000) === before, await blocks());
    check(name("no page errors"), !errors.length, errors);
  } catch (e) {
    check(name("got to the end"), false, String(e.message ?? e).slice(0, 600));
    await picture("stopped");
  } finally {
    await ctx.close();
  }
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try { for (const mode of modes) { await visit(mode, browser); if (fresh) for (const older of mode === "headset" ? ["window", "none"] : ["window"]) await visit(mode, browser, older); } } finally { await browser.close(); }
console.log(bad ? `forge-agent-seat: ${bad} FAILED` : "forge-agent-seat: all checks passed");
process.exit(bad ? 1 : 0);
