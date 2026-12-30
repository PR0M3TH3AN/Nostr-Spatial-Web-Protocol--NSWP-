// A comment straight to one of the person's own sessions, by real presses alone: a made-up headset's ray and trigger first,
// then a mouse and a finger. BitLogin, its computers and its answers are made up here (docs/agents-comment.md in BitLogin's
// repository says what the real ones answer); nothing reaches a real session, and there is no outside network.
// The card is shut in the Forge until it is said to open, so this page opens it for itself. After building Forge:
// node --import tsx trials/forge-comment-to-session.mjs [headset] [desk] [phone]     (DIST=<folder>, SHOTS=<folder>)
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { readSpatialComment } from "@nswp/core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2), modes = asked.length ? asked : ["headset", "desk", "phone"];
setTimeout(() => { console.error("forge-comment-to-session: over 8 minutes"); process.exit(2); }, 480000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 12000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 150)); } };

// ---- BitLogin's half, and a computer behind it.
// No session has a name that a button of the Forge has too: a press goes by the words.
const now = () => Math.floor(Date.now() / 1000), handle = (n) => String(n).repeat(32).slice(0, 32);
const line = {};
const fresh = () => Object.assign(line, { allowed: false, yes: false, heard: 3, computers: true, sessions: [["Forge", 1, "working"], ["Pond house", 2, "idle"]], answer: "sent", asks: [], sent: [], steps: new Map(), whys: new Map() });
kept.agents = (d) => {
  line.asks.push(d.t);
  if (d.t === "agentsAllow") return line.yes ? ((line.allowed = true), { t: "agents-allowed" }) : { t: "refused", why: "not-allowed" };
  if (!line.allowed) return { t: "refused", why: "not-allowed" };
  if (d.t === "agents") return { t: "agents", asOf: now(), count: line.sessions.length, computers: line.computers ? [{ name: "Desktop", heard: now() - line.heard,
    sessions: line.sessions.map(([name, n, state], i) => ({ id: handle(n), name, kind: "claude", state, lastUsed: now() - 60 * (i + 1) })) }] : [] };
  if (d.t === "agentsComments") return { t: "agents-comments", comments: d.ids.filter((id) => line.steps.has(id)).map((id) => ({ id, step: line.steps.get(id), ...(line.whys.has(id) ? { why: line.whys.get(id) } : {}) })) };
  line.sent.push(d);
  if (line.answer.refused) return { t: "refused", why: line.answer.refused };
  line.steps.set(d.comment.id, line.answer);
  return { t: "agents-sent", comment: { id: d.comment.id, step: line.answer } };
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
  fresh();
  const errors = [], name = (words) => mode + ": " + words, xr = mode === "headset";
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(mode === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  await ctx.addInitScript(inPage);
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  let opened = 0;
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    let body = readFileSync(file);
    if (file.endsWith("/app.js")) opened += (body.toString("utf8").match(/agentCard:!0/g) ?? []).length;
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body });
  });
  await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  let n = 0;
  const picture = (what) => shots && page.screenshot({ path: join(shots, "session-" + mode + "-" + ++n + "-" + what + ".png") });
  const rows = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => i.id.startsWith("fg-comment-") && !is(i.hidden)).map((i) => [i.id.slice(11), String(is(i.label)), String(is(i.detail) ?? "")]); });
  const row = async (id) => (await rows()).find(([i]) => i === id)?.slice(1) ?? [];
  const says = async (id, words, what, ms) => { const got = await until(() => row(id), (r) => r?.[0] === words, ms); check(name(what), got?.[0] === words, { want: words, got: await rows() }); };
  const news = () => page.frames().find((f) => f.url().includes("bitlogin.network"))?.evaluate((o) => parent.postMessage({ nswp: "nswp-signer", v: 1, t: "agents-changed" }, o), origin);
  const inspector = page.getByLabel("Forge inspector");
  const hand = {
    spot: (words) => ev((w) => { const s = window.__nswpTest.console.sheet?.whereIs(w); return s ? [...s] : null; }, words),
    aim: (words) => ev((words) => {
      const con = window.__nswpTest.console, at = con.sheet?.whereIs(words);
      if (!at) return false;
      let top = con.group; while (top.parent) top = top.parent;
      let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
      const rig = c.parent; rig.updateMatrixWorld(true);
      const eyes = c.getWorldPosition(c.position.clone()), p = rig.worldToLocal(eyes.clone().set(eyes.x + .2, eyes.y - .2, eyes.z - .1));
      const d = rig.worldToLocal(eyes.clone().set(...at)).sub(p).normalize(), w = 1 - d.z, l = Math.hypot(d.y, -d.x, 0, w) || 1, r = window.__xr.controllers.right;
      r.position.set(p.x, p.y, p.z); r.quaternion.set(d.y / l, -d.x / l, 0, w / l);
      return true;
    }, words),
    button: (id, v) => ev(([id, v]) => window.__xr.controllers.right.updateButtonValue(id, v), [id, v]),
    async press(words) {
      for (let i = 0; i < 14 && !(await this.spot(words)); i++) {
        await ev((d) => window.__xr.controllers.right.updateAxes("thumbstick", 0, d), i < 7 ? .6 : -.6);
        await page.waitForTimeout(300);
        await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0));
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(700);
      if (!(await this.aim(words))) return false;
      await page.waitForTimeout(450);
      await this.button("trigger", 1); await page.waitForTimeout(180);
      await this.button("trigger", 0); await page.waitForTimeout(600);
      return true;
    },
  };
  /** The row itself is pressed, as a person does it. */
  async function press(id, what) {
    const [words] = await until(() => row(id), (r) => r?.length, 6000) ?? [];
    let ok = false;
    if (xr) {
      await ev(() => { if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge"); });
      ok = !!words && await hand.press(words);
    } else {
      const b = inspector.locator('[data-id="fg-comment-' + id + '"]');
      await page.waitForTimeout(600);
      ok = await b.scrollIntoViewIfNeeded({ timeout: 5000 }).then(() => (mode === "phone" ? b.tap() : b.click())).then(() => true, () => false);
      await page.waitForTimeout(300);
    }
    if (!ok) check(name(what ?? id + " is there and pressed"), false, await rows());
  }
  async function open() {
    await page.goto(origin + "/");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    await until(() => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).every((i) => i.id !== "fg-login" || (typeof i.hidden === "function" ? i.hidden() : i.hidden))));
    if (!xr) {
      const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
      if (await begin.isVisible().catch(() => false)) await (mode === "phone" ? begin.tap() : begin.click());
      const b = page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true });
      return mode === "phone" ? b.tap() : b.click();
    }
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await ev(() => window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
    await page.waitForTimeout(2000);
    await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
    await ev(() => window.__nswpTest.controls.run("fg-tab-comments"));
    await page.waitForFunction(() => window.__nswpTest.state.forge.panel === "comments");
  }
  /** In a headset the spot is pointed at and the words are said while A is held. `line`: drawn with the trigger first. */
  async function comment(words, drawn = false) {
    if (xr) {
      await ev((w) => { window.__says = w; }, words);
      await ev(() => { window.__nswpTest.console.setOpen(false); const r = window.__xr.controllers.right; r.position.set(.2, 1.35, -.3); r.quaternion.set(-.2, 0, 0, .98); });
      await page.waitForTimeout(700);
      if (drawn) {
        await hand.button("trigger", 1); await page.waitForTimeout(250);
        for (const x of [.24, .28, .32, .36]) { await ev((x) => window.__xr.controllers.right.position.set(x, 1.37, -.32), x); await page.waitForTimeout(120); }
        await hand.button("trigger", 0); await page.waitForTimeout(400);
      }
      await hand.button("a-button", 1); await page.waitForTimeout(1100);
      await hand.button("a-button", 0); await page.waitForTimeout(800);
    } else {
      const { width, height } = page.viewportSize(), x = Math.round(width * .4), y = Math.round(height * .505);
      if (await inspector.isVisible() && mode === "phone") await inspector.getByRole("button", { name: "Close", exact: true }).tap();
      if ((await row("resume")).length) await ev(() => window.__nswpTest.controls.run("fg-comment-resume"));
      if (mode === "phone") {
        await page.touchscreen.tap(x, y); await page.waitForTimeout(400);
        if (!(await inspector.isVisible())) await page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true }).tap();
      } else if (drawn) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 12, { steps: 8 }); await page.mouse.up(); }
      else await page.mouse.click(x, y);
      const field = inspector.locator('[data-id="fg-comment-save"]');
      await field.waitFor({ timeout: 8000 }); await field.fill(words); await field.press("Enter");
    }
    const all = await until(rows, (r) => r?.some(([i, l]) => i === "status" && l.includes(words)), 6000);
    check(name('"' + words + '" is kept in the list'), !!all?.some(([i, l]) => i === "status" && l.includes(words)), all);
  }
  try {
    await open();
    check(name("the panel is open in this build"), opened === 1, opened);

    // Not allowed.
    await comment("The path is too steep here", true);
    await says("to-agent", "Send to an agent", "before their yes nobody is named");
    await press("to-agent");
    if (xr) {
      await says("sent", "Allow the Forge on your phone, under Sites you allowed. Then press again.", "with no window the phone is named");
      check(name("BitLogin isn't asked for it there"), !line.asks.includes("agentsAllow"), line.asks);
      await says("other", "Leave VR to allow it", "leaving VR is offered beside it");
      await picture("not-allowed");
      line.allowed = true;
    } else {
      await says("sent", "Not allowed yet, so nothing went. Press again to be asked.", "a no sends nothing");
      await picture("not-allowed");
      line.yes = true;
      await press("to-agent");
    }
    if (xr) await news();
    await says("to-agent", "Send to: Forge", "allowed, the button names who gets it");
    check(name("nothing has gone yet"), !line.sent.length, line.sent.length);
    await picture("who-gets-it");

    // Allowed: another is chosen, then sent.
    await page.waitForTimeout(700);
    await press("other");
    await says("who-2", "Pond house", "the list names both sessions");
    await picture("the-list");
    await press("who-2");
    await says("to-agent", "Send to: Pond house", "the one chosen is on the button");
    check(name("choosing sent nothing"), !line.sent.length, line.sent.length);
    await page.waitForTimeout(700);
    await press("to-agent");
    await says("sent", "On its way to Pond house.", "it says that it is on its way");
    const got = line.sent[0], c = got?.comment;
    check(name("the session has the words, the drawing and the site"), got?.to === handle(2) && c?.text === "The path is too steep here" && c.site === origin && (mode === "phone" || c.marks.some((m) => m.pointsMm.length > 1)) &&
      JSON.stringify(readSpatialComment(c)) === JSON.stringify(c), got);
    check(name("no press is left that would send it twice"), !(await row("to-agent")).length, await rows());
    line.steps.set(c?.id, "waiting"); await news();
    await says("sent", "Waiting its turn in Pond house.", "waiting is said");
    line.steps.set(c?.id, "given"); await news();
    await says("sent", "Sent to Pond house.", "that it has it is said");
    await picture("sent");

    // The computer is off.
    line.heard = 3 * 86400; await news();
    await comment("A bridge over there");
    await until(() => row("to-agent"), (r) => r?.[1].includes("3 days ago"));
    check(name("a computer that is off is said to be"), (await row("to-agent"))[1] === "Desktop · last heard 3 days ago", await rows());
    await page.waitForTimeout(700);
    await press("to-agent");
    await says("sent", "Your computer is off. It gets there when it's back on.", "it waits for the computer");
    const off = line.sent.at(-1).comment.id;
    await picture("off");

    // After a reload it is known where it stands, and it isn't offered again.
    await page.waitForTimeout(500); await open();
    await says("sent", "Your computer is off. It gets there when it's back on.", "after a reload it still says so");
    check(name("and offers no second Send"), !(await row("to-agent")).length, await rows());
    line.heard = 3; line.steps.set(off, "given"); await news();
    await says("sent", "Sent to Pond house.", "days later it arrives");

    // Taken for on its way, and only then refused: why decides what is said, and the comment may be sent again.
    // The page was loaded again above, so the button names the first session once more.
    await comment("A bench by the pond");
    await says("to-agent", "Send to: Forge", "after a reload the button names the first session");
    await page.waitForTimeout(700); await press("to-agent");
    await says("sent", "On its way to Forge.", "the next one is on its way to the one the button named");
    const many = line.sent.at(-1).comment.id;
    line.whys.set(many, "many"); line.steps.set(many, "limited"); await news();
    await says("sent", "That's many comments at once. Try again in a minute.", "refused later for too many, it says so");
    await says("to-agent", "Send to: Forge", "and it can be sent again, to the same one");
    await picture("too-many");

    // Too many at once, then the session is gone, then nobody at all.
    await comment("A lamp by the door");
    line.answer = { refused: "slow" };
    await page.waitForTimeout(700); await press("to-agent");
    await says("sent", "That's many comments at once. Try again in a minute.", "slow is said");
    line.answer = { refused: "no-session" }; line.sessions = [["Pond house", 2, "idle"]];
    await page.waitForTimeout(700); await press("to-agent");
    await says("sent", "That session is gone. Choose another.", "a session that is gone is said");
    await says("to-agent", "Choose who gets it", "and nobody is chosen for them");
    await picture("gone");
    line.computers = false; line.answer = "sent"; await news();
    await until(() => row("to-agent"), (r) => r?.[0] === "Send to an agent");
    await page.waitForTimeout(700); await press("to-agent");
    await says("sent", "No computers found. If you've added one, open BitPortal once.", "no computers is said at their press");
    await page.waitForTimeout(700); await press("other"); await page.waitForTimeout(700);
    await picture("nobody");
    const before = (await kept.comments()).length;
    await press("who-leave");
    const laid = await until(() => kept.comments(), (all) => all?.length > before, 20000);
    check(name("BitAgents still takes it, as before"), laid?.at(-1)?.text === "A lamp by the door" || laid?.some((x) => x.text === "A lamp by the door"), laid?.map((x) => x.text));
    check(name("five presses on Send, and five askings to send"), line.sent.length === 5, line.sent.map((d) => d.comment.text));
    // Somebody who moves the way that holds the mouse: with the panel up it is free, and exploring has it back at one press.
    if (mode === "desk") {
      const holds = () => ev(() => document.pointerLockElement !== null), { width, height } = page.viewportSize();
      const bar = page.getByLabel("Forge workspace"), forge = () => ev(() => window.__nswpTest.state.forge);
      check(name("with the panel up the mouse is free"), await inspector.isVisible() && !await holds(), await forge());
      for (const round of ["", ", again after coming back to it"]) {
        await bar.getByRole("button", { name: "Explore", exact: true }).click();
        await until(forge, (f) => f.exploring && f.ready && !f.overview);
        // Only here can it be read: while somebody builds, the kit says no whatever they chose.
        if (!await ev(() => window.__nswpTest.fps.enabled)) { await ev(() => window.__nswpTest.controls.run("fps")); await page.waitForTimeout(500); }
        check(name("(they move the way that holds the mouse" + round + ")"), await ev(() => window.__nswpTest.fps.enabled));
        if (await holds()) await ev(() => document.exitPointerLock());
        await page.waitForTimeout(800); await page.mouse.click(width * .4, height * .6);
        check(name("exploring after it, one press on the world has the mouse" + round), !!await until(holds), await forge());
        await page.keyboard.press("F2");
        await until(forge, (f) => !f.exploring && f.ready);
        await bar.getByRole("button", { name: "Comments", exact: true }).click();
        check(name("and the panel has it free" + round), !!await until(async () => await inspector.isVisible() && !await holds()), await forge());
      }
    }
    check(name("no page errors"), !errors.length, errors);
  } catch (e) {
    check(name("got to the end"), false, String(e.message ?? e).slice(0, 600));
    await picture("stopped");
  } finally {
    await ctx.close();
  }
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  for (const mode of modes) await visit(mode, browser);
} finally {
  await browser.close();
}
console.log(bad ? `forge-comment-to-session: ${bad} FAILED` : "forge-comment-to-session: all checks passed");
process.exit(bad ? 1 : 0);
