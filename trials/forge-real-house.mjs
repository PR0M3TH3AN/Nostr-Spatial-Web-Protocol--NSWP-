// The Forge's own page, in a made-up headset, for an agent's program that is tried from outside: a comment is made and sent, "Let Claude
// build here" is pressed, and what the page then sends as its invitation is handed over. Whoever answers it builds in this very page.
// The sign-in is made up here, the relay is the one on this machine that is named, and nothing else can be reached.
//   import { startRealPage } from ".../trials/forge-real-house.mjs";     after building Forge
//   const page = await startRealPage({ relay: "ws://127.0.0.1:…" });      SHOTS=<folder> for pictures of every change
//   page.invitation, page.world.state().blocks, page.world.page.recipe(), page.world.page.ground(x, z), page.words("…"), page.close()
//   page.stop(), page.takeBack(): their own presses on the wrist, by the ray and the trigger, and back once the page has taken them
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { readCommentBuild } from "@nswp/core";
import { ROOT, SEALED, GRAPHICS } from "./lib.mjs";
import { headset, inPage, origin, serveForge } from "./forge-seat-page.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";

const SEAT = "wss://seat.trial.test/", now = () => Math.floor(Date.now() / 1000), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, says, ms = 30000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (got) return got; if (Date.now() > end) throw Error("The Forge's page: " + says); await sleep(100); } };

export async function startRealPage({ relay, text = "Put a small house here, with a door and a window.", dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), shots = process.env.SHOTS }) {
  if (!/^ws:\/\/127\.0\.0\.1:\d+/.test(relay)) throw Error("Only a relay on this machine.");
  const WebSocket = globalThis.WebSocket ?? createRequire(import.meta.url)("ws").WebSocket, sent = [], errors = [];
  if (shots) mkdirSync(shots, { recursive: true });
  kept.agents = (d) => {
    if (d.t === "agents") return { t: "agents", asOf: now(), count: 1, computers: [{ name: "Desktop", heard: now() - 3, sessions: [{ id: "1".repeat(32), name: "Claude", kind: "claude", state: "idle", lastUsed: now() - 60 }] }] };
    if (d.t === "agentsComments") return { t: "agents-comments", comments: sent.filter((s) => d.ids.includes(s.comment.id)).map((s) => ({ id: s.comment.id, step: "given", ...(s.build ? { build: true } : {}) })) };
    if (d.t !== "agentsSend") return { t: "refused", why: "not-allowed" };
    if (d.build && !readCommentBuild(d.build)) return { t: "refused", why: "build" };
    sent.push(d);
    return { t: "agents-sent", comment: { id: d.comment.id, step: "given", ...(d.build ? { build: true } : {}) } };
  };
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
  try {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(inPage, SEAT);
    await headset(ctx);
    await serveForge(ctx, dist);
    await simulateAccount(ctx);
    // The page's own rules let it speak to wss alone, so its line is carried on from here to the relay on this machine, word for word.
    await ctx.routeWebSocket(SEAT, (page) => {
      const line = new WebSocket(relay), early = [];
      line.addEventListener("open", () => { for (const m of early.splice(0)) line.send(m); });
      line.addEventListener("message", (e) => page.send(String(e.data)));
      line.addEventListener("close", () => page.close());
      line.addEventListener("error", () => {});
      page.onMessage((m) => (line.readyState === 1 ? line.send(String(m)) : early.push(String(m))));
      page.onClose(() => line.close());
    });
    const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => void d.accept().catch(() => {}));
    let n = 0;
    const picture = async (what) => { if (shots) await page.screenshot({ path: join(shots, "house-" + String(++n).padStart(2, "0") + "-" + what + ".png") }).catch(() => {}); };
    const wrist = async (what) => {
      if (!shots) return;
      await ev(() => { if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge"); });
      await sleep(600);
      const url = await ev(() => { let best; window.__nswpTest.console.group.traverse((o) => { const c = o.material?.map?.image; if (c?.toDataURL && (!best || c.width * c.height > best.width * best.height)) best = c; }); return best?.toDataURL("image/png"); });
      if (url) writeFileSync(join(shots, "house-" + String(++n).padStart(2, "0") + "-" + what + ".png"), Buffer.from(url.split(",")[1], "base64"));
      await ev(() => window.__nswpTest.console.setOpen(false));
    };
    const row = (id) => ev((id) => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.flatMap((s) => s.items).some((i) => i.id === id && !is(i.hidden)); }, id);
    const press = async (id) => { await until(() => row(id), "the row " + id + " never came"); await sleep(600); await ev((id) => window.__nswpTest.controls.run(id), id); };
    const button = (v, id = "a-button") => ev(([id, v]) => window.__xr.controllers.right.updateButtonValue(id, v), [id, v]);
    /** The right hand's ray on these words of the wrist's page. False: they aren't on it. */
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
    /** No picture is taken while they press: that holds the page up. */
    let pressing = false;
    /** The wrist opens, the ray goes to the row, the trigger is pulled. It counts once `taken` says so. `first`: right before the trigger. */
    const pull = async (id, taken, first) => {
      const label = () => ev((id) => { const is = (v) => (typeof v === "function" ? v() : v), i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id && !is(i.hidden)); return i && String(is(i.label)); }, id);
      const words = await until(label, "the row " + id + " never came");
      pressing = true;
      try {
        await ev(() => { if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge"); });
        const there = () => ev((w) => !!window.__nswpTest.console.sheet?.whereIs(w), words);
        const end = Date.now() + 1500;
        while (!(await there()) && Date.now() < end) await sleep(50);
        // Further down the page than the wrist shows at once.
        for (let i = 0; i < 14 && !(await there()); i++) {
          await ev((d) => window.__xr.controllers.right.updateAxes("thumbstick", 0, d), i < 7 ? .6 : -.6); await sleep(300);
          await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0)); await sleep(200);
        }
        // The page may still be coming up to the eyes: aimed once more before the trigger.
        for (let i = 0; i < 2; i++) { if (!(await aim(words))) throw Error("The Forge's page: \"" + words + "\" isn't on the wrist"); await sleep(300); }
        await first?.();
        await button(1, "trigger"); await sleep(180); await button(0, "trigger");
        await until(taken, "the press on \"" + words + "\" wasn't taken", 5000);
      } finally { pressing = false; }
    };
    /** Pointed at the ground, said while A is held, let go. */
    const say = async (words) => {
      await ev((w) => { window.__says = w; window.__nswpTest.console.setOpen(false); const r = window.__xr.controllers.right; r.position.set(.2, 1.35, -.3); r.quaternion.set(-.2, 0, 0, .98); }, words);
      await sleep(700);
      await button(1); await sleep(1100); await button(0); await sleep(800);
    };
    await page.goto(origin + "/");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    await until(() => ev(() => window.__forge.theForge().guest.allowed.open), "the seat isn't open");
    await until(async () => !(await row("fg-login")), "nobody is signed in");
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await ev(() => window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
    await sleep(2000);
    await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
    await ev(() => window.__nswpTest.controls.run("fg-tab-comments"));
    await say(text);
    await press("fg-comment-to-agent");
    await press("fg-comment-let-in");
    const invitation = (await until(() => sent.find((s) => s.build), "no invitation went")).build;
    await wrist("on-its-way");
    /** What stands in the page now, read four times a second: whoever asks needn't wait. */
    let at = { state: { blocks: [] }, recipe: null, said: "" }, over = false, had = "", drawn = 0;
    const read = async () => {
      const got = await ev(() => { const r = window.__forge.theForge().recipe(), is = (v) => (typeof v === "function" ? v() : v); return { recipe: r, state: r.studio ?? { blocks: [] }, said: window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => /^fg-agent-(state|words)/.test(i.id) && !is(i.hidden)).map((i) => is(i.label)).join(" ") }; });
      at = got;
      const is = JSON.stringify(got.state) + got.said;
      if (is !== had && !pressing && Date.now() - drawn > 4000) { had = is; drawn = Date.now(); await sleep(400); await picture("builds"); }
    };
    await read();
    const loop = (async () => { while (!over) { await read().catch(() => {}); await sleep(250); } })();
    const { x, z } = invitation.place, ground = await ev(([x, z]) => window.__forge.theForge().blockout.terrain(Math.round(x * 1000), Math.round(z * 1000)) / 1000, [x, z]);
    return {
      // The relay by the name it has for the one who comes; the invitation is the page's own in everything else.
      invitation: { v: invitation.v, page: invitation.page, relays: [relay], seat: invitation.seat, place: invitation.place, world: invitation.world, until: invitation.until },
      comment: sent[0].comment, errors, said: () => at.said,
      world: { state: () => at.state, page: { ground: (a, b) => { if (a !== x || b !== z) throw Error("Only at the comment's own place."); return ground; }, recipe: () => at.recipe } },
      /** Their next words, by the same press as theirs. */
      words: async (more) => {
        // Answer where something is asked. Else the pen, which lies behind Stop once the wrist was opened.
        if (await row("fg-agent-answer")) await press("fg-agent-answer");
        else { if (await row("fg-wrist-tools")) await press("fg-wrist-tools"); await ev(() => window.__nswpTest.controls.run("fg-tab-comments")); }
        await say(more); await press("fg-comment-to-agent");
      },
      /** While it builds: waits for the row if nobody is building at that moment. */
      stop: (first) => pull("fg-agent-stop", () => ev(() => window.__forge.theForge().guest.halted), first),
      goOn: () => pull("fg-agent-resume", () => ev(() => !window.__forge.theForge().guest.halted)),
      /** The light shapes of what comes next are showing, and not all of them yet: nothing of it stands. */
      preparing: () => ev(() => { const f = window.__forge.theForge().builder?.figure; return !!f && f.shapes.count > 0 && !f.built(); }),
      /** All of it, also while it is stopped. `said()` tells when it is done: "One moment…" stands there until then. */
      takeBack: () => pull("fg-agent-undo", () => ev(() => /^(One moment…|Taken back\.|Not all of it)/.test(window.__forge.theForge().guest.state()))),
      picture, wrist,
      async close() {
        over = true;
        await loop;
        await wrist("at-the-end").catch(() => {});
        await picture("at-the-end");
        await browser.close();
        if (errors.length) console.log("FAILED  the Forge's page had errors: " + errors.join(" | ").slice(0, 600));
      },
    };
  } catch (e) { await browser.close(); throw e; }
}
