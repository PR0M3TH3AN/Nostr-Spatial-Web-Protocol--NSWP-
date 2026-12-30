// Writing in the menu on the arm (packages/sdk/src/console.ts, console-sheet.ts, keyboard.ts; docs/backlog/one-vr-keyboard.md).
// The owner, 2026-12-30: "for anything that requires entering text in the menu itself [it] should have an integrated keyboard
// that works reliably", and not "some large panel in front of me".
//
// In a made-up Quest 3 (iwer), the kit's menu opened on the left arm, everything pressed with the right hand's trigger while
// the left arm, held across the body as to read a watch, trembles by four millimetres either way:
//   late     the keyboard's file isn't asked for before the headset's session. Here that first fetch is made to fail, which
//            nobody is told; the press on the field asks again, the file takes two seconds, and until then nothing is put up and
//            the menu stays as it is; then the keys are there for that same press;
//   own      a row that is typed into: the keys are on the menu's sheet, the menu stays on the arm at its own width, no key is
//            under 2.5 degrees from 45 cm, every key is drawn, and every letter struck is the letter written;
//   lowered  the arm goes down in the middle of a word: nothing in sight, nothing ended; raised, it goes on in the same place;
//   panel    a page's own panel, as large as BitPortal's BitAgents tab: it keeps its place and its size with the field and the
//            keys over its lower part, is told what is left above them, and stays pressable there; a second field pressed ends the
//            first, whose words come first;
//   long     3,000 characters in it: the caret is in sight, and the keys are where they were;
//   closed   the menu closed in the middle of a word: the words are the page's;
//   row      a plain row whose press asks through `xrConsole.ask`: on the same sheet;
//   and never a keyboard standing in the room.
//
// What is real: the kit's menu, keyboard and pointing, three.js, Chrome's WebXR and WebGL. Made up: the headset and its hands,
// the panel's words. It measures no times, so it draws in software. Pictures go to SHOTS/keys-on-the-arm. Nothing is fetched.
//
//   npm run trial -- trials/keys-on-the-arm.mjs
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { fulfill, headsetFrames, openArmMenu, releaseRead, ROOT as NSWP, SEALED, SHOTS, SOFTWARE } from "./lib.mjs";

const PAGE = "https://keys.test";
const OUT = join(SHOTS, "keys-on-the-arm");
mkdirSync(OUT, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const fail = [];
const check = (name, ok, got) => {
  console.log(`${ok ? "ok    " : "FAILED"} ${name}: ${JSON.stringify(got ?? null).slice(0, 600)}`);
  if (!ok) fail.push(name);
};
setTimeout(() => (console.error("keys-on-the-arm: over 8 minutes, stopped"), process.exit(2)), 480_000).unref();
const work = mkdtempSync(join(tmpdir(), "keys-on-the-arm-"));
let browser;
try {
  await build({ entryPoints: [join(NSWP, "trials", "keys-on-the-arm", "page.ts")], bundle: true, format: "esm", splitting: true, target: "es2022", outdir: work, logLevel: "warning", alias: { "@nswp/core": join(NSWP, "packages", "core", "src", "index.ts") } });
  /** The keyboard's own file: each time it was asked for, and what is done then. */
  const late = [];
  let whenLate = "fail";
  browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...SOFTWARE] });
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 1000 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  let page;
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== PAGE) return route.abort();
    if (/^\/[\w-]+\.js$/.test(url.pathname)) {
      if (url.pathname.startsWith("/keyboard-")) {
        late.push({ search: url.search, inHeadset: await page.evaluate(() => window.__t?.presenting() ?? false).catch(() => null) });
        if (whenLate === "fail") return route.abort();
        await new Promise((ok) => setTimeout(ok, 2000));
      }
      return fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: readFileSync(join(work, url.pathname.slice(1))) });
    }
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: '<!doctype html><title>keys</title><style>body{margin:0;overflow:hidden}</style><body><button id="go" style="position:fixed;z-index:9">Enter</button><script type="module" src="/page.js"></script>' });
  });
  page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
  await page.goto(`${PAGE}/`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30_000 });
  await page.evaluate(() => (document.getElementById("go").onclick = () => (document.getElementById("go").remove(), window.__t.enter())));
  await page.waitForTimeout(3000);
  check("late: on the page before VR, the keyboard's file isn't asked for", late.length === 0, late);
  await page.click("#go");
  await page.waitForFunction(() => window.__t.presenting(), null, { timeout: 30_000 });

  const now = () => page.evaluate(() => window.__t.now());
  const state = () => page.evaluate(() => window.__t.state);
  const until = async (ask, ms = 12_000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await ask();
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(60);
    }
  };
  const shot = (name) => page.screenshot({ path: join(OUT, `${name}.png`) });
  const shake = (by) => page.evaluate((b) => window.__t.shake(b), by);
  /** The right hand, below and beside the eyes, its ray on a point of the room. The rig stands at the room's middle. */
  const aim = (at) =>
    page.evaluate((to) => {
      const p = { x: 0.24, y: 1.36, z: -0.02 };
      const d = { x: to[0] - p.x, y: to[1] - p.y, z: to[2] - p.z };
      const n = Math.hypot(d.x, d.y, d.z);
      const [x, y, z] = [d.x / n, d.y / n, d.z / n];
      const w = 1 - z;
      const m = Math.hypot(y, -x, w);
      const r = window.__xr.controllers.right;
      r.position.set(p.x, p.y, p.z);
      r.quaternion.set(y / m, -x / m, 0, w / m);
    }, at);
  const pull = async (find) => {
    const at = await until(find);
    if (!at) return false;
    await aim(at);
    await headsetFrames(page, 3);
    // Where it is now: the arm has trembled on since.
    const then = await find();
    if (then) await aim(then);
    await headsetFrames(page, 2);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await releaseRead(page);
    await headsetFrames(page, 2);
    return true;
  };
  const thing = (label) => page.evaluate((l) => window.__nswpTest.console.sheet.whereIs(l), label);
  const key = (id) => page.evaluate((k) => window.__t.key(k), id);
  const press = (label) => pull(() => thing(label));
  /** Every letter, space and the ending key, each with the trigger. A capital comes by itself as a sentence begins. */
  const type = async (words) => {
    for (const c of words) if (!(await pull(() => key(c === " " ? "space" : c.toLowerCase())))) return false;
    return true;
  };
  const arm = (up) =>
    page.evaluate((u) => {
      const l = window.__xr.controllers.left;
      if (u) {
        // Across the body, the palm to the eyes: the menu's words are upright, and all of it is in the picture.
        l.position.set(0.12, 1.22, -0.4);
        l.quaternion.set(-0.2041, -0.6314, 0.3183, 0.677);
      } else {
        l.position.set(-0.25, 0.85, -0.1);
        l.quaternion.set(0, 0, 0, 1);
      }
    }, up);
  const value = () => page.evaluate(() => window.__t.value());
  /** Large enough on an arm held as one reads it, 45 cm off; this one is held further out, to be all in the picture. */
  const large = (k) => !!k && Math.min(k.w, k.h) * (k.far / 0.45) >= 2.5;
  /** Every key in the picture itself: one that takes a press and isn't drawn is found by nobody. */
  const drawn = async (when) => {
    const undrawn = await page.evaluate(() => window.__t.undrawn());
    check(`${when}: every key is drawn`, Array.isArray(undrawn) && undrawn.length === 0, undrawn);
  };

  // ---------------------------------------------------------------- own
  const opened = await openArmMenu(page);
  await arm(true);
  await page.waitForTimeout(800);
  // The row is on the Play tab, and the menu opened on the tab the page added: a press for it there found nothing.
  await page.evaluate(() => window.__t.controls.signal("show:play"));
  const played = await until(async () => (await now()).section === "play" && !!(await thing("Search the songs")));
  await page.waitForTimeout(1200);
  const before = await now();
  check("the menu opens on the arm, and shows the row that is typed into", opened?.mount === "wrist" && before.open && before.mount === "wrist" && !!played, before);
  await shot("0-the-menu");
  // The menu's own hint ("Look at your wrist…") may stand meanwhile: only what the keyboard says is looked at.
  const ofKeys = async () => (await state()).said.filter((line) => /keyboard/i.test(line));
  await until(() => late.length);
  await page.waitForTimeout(300);
  check("late: it is asked for in the headset, before any press, and failing then is nobody's business", late.length === 1 && late[0].inHeadset && (await ofKeys()).length === 0, { late, said: (await state()).said });
  whenLate = "slow";
  await press("Search the songs");
  await until(() => late.length > 1);
  await page.waitForTimeout(1000);
  const wait = await now();
  check("late: a press asks for it again, and nothing is put up until it is here", late.length === 2 && !!late[1].search && wait.open && wait.mount === "wrist" && !wait.keys && !wait.alone && wait.section === "play", { late, wait });
  check("late: it says that it is loading", (await ofKeys()).join() === "One moment, the keyboard is loading…", (await state()).said);
  await shot("0-the-keys-are-coming");
  await until(async () => (await now()).keys);
  check("late: the keys come up for that same press", (await now()).keys && late.length === 2, { now: await now(), late });
  await page.waitForTimeout(500);
  check("late: the line about loading is taken back as they come", (await state()).back.join() === "One moment, the keyboard is loading…", (await state()).back);
  const own = await now();
  check("own: the keys are on the menu's own sheet, on the arm, and none stands in the room", own.mount === "wrist" && own.inMenu && !own.alone && Math.abs(own.far - before.far) < 0.12, { own, before: before.far });
  check("own: no key is under 2.5 degrees from 45 cm", large(own.key), own.key);
  await drawn("own");
  await shot("1-own-field");
  await shake(0.004);
  await type("wave");
  await headsetFrames(page, 2);
  check("own: each press is the letter meant, with the arm trembling", (await value()) === "wave", await value());

  // ------------------------------------------------------------ lowered
  await shake(0);
  await arm(false);
  await until(async () => (await now()).lowered);
  const low = await now();
  check("lowered: out of sight, and nothing is ended", low.lowered && low.open && low.section === own.section && !low.keys && low.inMenu && !low.alone && (await state()).ran.length === 0, low);
  await shot("2-arm-lowered");
  await arm(true);
  await until(async () => (await now()).keys);
  await page.waitForTimeout(400);
  check("lowered: raised again, the words are there and it is on the arm", (await value()) === "wave" && (await now()).mount === "wrist" && !(await now()).alone, { value: await value(), now: await now() });
  await shot("3-arm-raised-again");
  await type("lake");
  await pull(() => key("done"));
  await until(async () => (await state()).ran.length);
  check("own: the ending key hands the words to the row, once", JSON.stringify((await state()).ran) === '["wavelake"]', (await state()).ran);

  // -------------------------------------------------------------- panel
  await page.waitForTimeout(1000);
  await press("BitAgents");
  await until(async () => (await now()).section === "agents");
  await page.waitForTimeout(1000);
  await shot("4-panel");
  const find = await thing("Find");
  await press("Message");
  await until(async () => (await now()).keys);
  await page.waitForTimeout(500);
  const on = await now();
  const findNow = await thing("Find");
  check("panel: the keys are on its own sheet, on the arm, and it hasn't moved", on.mount === "wrist" && on.inMenu && !on.alone && !!findNow && Math.hypot(...findNow.map((n, i) => n - find[i])) < 0.004, { on, find, findNow });
  check("panel: it is told what is left above the field, at least 220 of its 738 units", on.room >= 220 && on.room < 400, on.room);
  check("panel: no key is under 2.5 degrees from 45 cm", large(on.key), on.key);
  await drawn("panel");
  await shake(0.004);
  await type("a bench there");
  await headsetFrames(page, 2);
  check("panel: each press is the letter meant, and it hears every change", (await value()) === "A bench there" && (await state()).heard.at(-1) === "A bench there", { value: await value(), heard: (await state()).heard.length });
  await shake(0);
  await shot("5-panel-written-in");
  await press("Find");
  await until(async () => (await state()).order.includes("press find"));
  await until(async () => (await now()).keys);
  const st = await state();
  check("panel: a second field pressed ends the first, whose words come first", JSON.stringify(st.order.slice(-3)) === '["press message","answer message","press find"]' && st.answers.at(-1)?.by === "left" && st.answers.at(-1)?.text === "A bench there", { order: st.order, answers: st.answers });
  await page.waitForTimeout(500);
  await shot("6-panel-second-field");
  await type("oak");
  await pull(() => key("done"));
  await until(async () => (await state()).answers.length === 2);
  check("panel: the ending key says so", JSON.stringify((await state()).answers.at(-1)) === '{"text":"Oak","by":"done"}' || JSON.stringify((await state()).answers.at(-1)) === '{"text":"oak","by":"done"}', (await state()).answers.at(-1));
  check("panel: all of it is there again", (await until(async () => (await now()).room === null)) === true, (await now()).room);

  // --------------------------------------------------------------- long
  await page.evaluate(() => (window.__t.fields.message = "The lamps along the bridge are lit from dusk on. ".repeat(62).slice(0, 2999)));
  await page.waitForTimeout(1200);
  await press("Message");
  await until(async () => (await now()).keys);
  await page.waitForTimeout(500);
  const g = await key("g");
  await type("ok");
  await headsetFrames(page, 2);
  const g2 = await key("g");
  check("long: 3,000 characters and two more, the keys where they were", (await value()).length === 3001 && (await value()).endsWith("ok") && Math.hypot(...g.map((n, i) => n - g2[i])) < 0.004, { length: (await value()).length, end: (await value()).slice(-12), room: (await now()).room });
  await drawn("long");
  await shot("7-panel-3000-characters");

  // ------------------------------------------------------------- closed
  await page.evaluate(() => window.__nswpTest.console.setOpen(false));
  await until(async () => (await state()).answers.length === 3);
  await headsetFrames(page, 3);
  const last = (await state()).answers.at(-1);
  check("closed: the words are the page's, and no keyboard is left in the room", last?.by === "left" && last.text.length === 3001 && !(await now()).alone && !(await now()).keys, { by: last?.by, length: last?.text.length, now: await now() });

  // ---------------------------------------------------------------- row
  await page.waitForTimeout(1200);
  await arm(false);
  await page.waitForTimeout(900);
  await openArmMenu(page);
  await arm(true);
  await page.evaluate(() => window.__t.controls.signal("show:play"));
  await until(async () => (await now()).section === own.section);
  await page.waitForTimeout(1200);
  await press("Write answer");
  await until(async () => (await now()).keys);
  await page.waitForTimeout(500);
  const row = await now();
  check("row: a page's question is asked on the menu's sheet, on the arm", (await state()).order.at(-1) === "asked" && row.mount === "wrist" && row.inMenu && !row.alone, { row, order: (await state()).order.at(-1) });
  await type("beside it");
  await headsetFrames(page, 2);
  await drawn("row");
  await shot("8-a-row-that-asks");
  await pull(() => key("done"));
  await until(async () => (await state()).answers.length === 4);
  check("row: and it has its answer", JSON.stringify((await state()).answers.at(-1)) === '{"text":"Beside it","by":"done"}', (await state()).answers.at(-1));

  // The one file that was made to fail is the browser's to report.
  const others = errors.filter((e) => !/Failed to load resource: net::ERR_FAILED/.test(e));
  check("the page has no error", others.length === 0 && errors.length - others.length <= 1, errors);
} catch (e) {
  check("the trial runs to its end", false, String(e).slice(0, 400));
} finally {
  await browser?.close();
  rmSync(work, { recursive: true, force: true });
}
console.log(fail.length ? `keys-on-the-arm: ${fail.length} failed` : "keys-on-the-arm: all ok");
process.exit(fail.length ? 1 : 0);
