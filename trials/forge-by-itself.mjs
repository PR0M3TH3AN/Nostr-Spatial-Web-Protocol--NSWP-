// The Forge saving by itself, with BitLogin's own built pages, frame, worker and window beside it (bitlogin-here.mjs): the
// folder's question, what a no does, signing out in the middle, a headset signed in from the phone, two pages at once, and a
// page closed in the middle of a send. No account of anybody's, and nothing outside this machine.
//
// The switch in sites/forge/src/streamed.ts is opened in the served copy alone, and the waits in stream-pace.ts are shorter
// there (`QUICK`). All else is the build as it is.
// `row` is the exception: there the switch is shut, as built, and opened for one visit by the row in My Worlds.
//
//   npm run -s build -w @nswp/core && node sites/forge/build.mjs
//   BITLOGIN=<checkout> [ONLY=yes,no,out,phone,bare,row,pages,closed] [SHOTS=<folder>] node --import tsx trials/forge-by-itself.mjs
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { answer, beforeFile, BITLOGIN, browser, byPhone, check, close, context, ELSEWHERE, errors, failures, files, FORGE, goes, held, person, say, serveSite, strange, TYPES, until, watch, windowOf, windowsOf } from "./bitlogin-here.mjs";
import { ROOT, SHOTS as ALL_SHOTS, siteRules } from "./lib.mjs";

const DIST = join(ROOT, "sites", "forge", "dist"), SHOTS = join(ALL_SHOTS, "forge-by-itself");
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-by-itself: gave up after 15 minutes"); process.exit(2); }, 15 * 60_000).unref();
const app = readFileSync(join(DIST, "app.js"), "utf8"), rules = siteRules(DIST);
/** Changed in one place exactly, or this trial isn't for this build. */
const change = (text, what, by) => {
  const n = text.match(new RegExp(what.source, "g"))?.length ?? 0;
  if (n !== 1) { console.error(`forge-by-itself: ${what} is ${n} times in this build`); process.exit(2); }
  return text.replace(what, by);
};
const QUICK = { record: 2000, recordSmall: 4000, version: 20_000, versionQuiet: 60_000, gather: 1000, first: 3000, pause: 1500, within: 20_000 };
const hooked = change(app, /groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
const quick = change(hooked, /\{record:[\de.*]+,recordSmall:[^{}]+?share:[^{}]+?\}/, (all) => Object.entries(QUICK).reduce((t, [k, v]) => change(t, new RegExp(`\\b${k}:[\\de.*]+`), `${k}:${v}`), all));
/** The same with a day of so few records. */
const short = change(quick, /dailySmall:[\de.*]+/, "dailySmall:4");
// The switch stands in a piece of its own, which the pages that load later share.
const piece = readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith(".js") && readFileSync(join(DIST, f), "utf8").includes("that this Forge can't read yet"));
if (piece.length !== 1) { console.error(`forge-by-itself: the switch is in ${piece.length} files of this build`); process.exit(2); }
const switched = change(readFileSync(join(DIST, piece[0]), "utf8"), /\{open:!1\}/, "{open:!0}");
/** Whether this visit's Forge has the switch open. "row": as it is built, and `may` is among those who may press the row (saving-test.ts). */
let open = true, may = "";
const NAMED = /MAY: readonly string\[\] = \["([0-9a-f]{64})"/.exec(readFileSync(join(ROOT, "sites/forge/src/saving-test.ts"), "utf8"))[1];
serveSite((path) => {
  const file = normalize(join(DIST, path.endsWith("/") ? path + "index.html" : path));
  if (!file.startsWith(DIST + "/") || !existsSync(file)) return { status: 404, headers: {} };
  return { status: 200, headers: { ...rules(path), "content-type": TYPES[extname(file)] ?? "application/octet-stream" }, body: path === "/app.js" ? (open === "short" ? short : open ? quick : hooked) : open && open !== "row" && path === "/" + piece[0] ? switched : open === "row" && may && file.endsWith(".js") && readFileSync(file, "utf8").includes(NAMED) ? readFileSync(file, "utf8").replace(NAMED, createHash("sha256").update("forge:saving-test:" + may).digest("hex")) : readFileSync(file) };
});
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");

const visit = async (ctx, who, at = FORGE) => {
  const p = watch(await ctx.newPage(), who);
  await p.goto(at + "/");
  await p.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90_000 });
  const begin = p.getByRole("button", { name: /^(Start creating|Start new)$/ }).first();
  await begin.click({ timeout: 2500 }).catch(() => {});
  return p;
};
const said = (p) => p.evaluate(() => { const s = window.__forge.theForge().keeping.said(); return s && { name: s.name, line: s.line, more: s.more, presses: s.presses }; });
const press = (p, what) => p.evaluate((what) => void window.__forge.theForge().keeping.press(what), what);
const lights = (p) => p.evaluate(() => window.__forge.theForge().blockout.state.lights.map((l) => l.x / 1000).sort((a, b) => a - b).join());
/** One more light, two metres further for each number. */
const build = async (p, n) => {
  await until(() => p.evaluate(() => window.__forge.theForge().ready));
  await p.evaluate((n) => { const f = window.__forge.theForge(), s = f.blockout.state; return f.change({ ...s, lights: [...s.lights, { x: n * 2000, y: 2500, z: 0, color: 0xffeecc, range: 8000, power: 20 }] }); }, n);
};
const upTo = (...n) => n.map((n) => n * 2).join();
const row = (p, id) => () => p.evaluate((id) => void window.__nswpTest.controls.run(id), id);
/** Signed in with an account: My Worlds counts what is in it. */
const signedIn = (p) => p.evaluate(() => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return /in your account/.test(String(typeof s.note === "function" ? s.note() : s.note)); });
const signIn = async (ctx, p, atCard = async () => {}) => {
  const win = await windowOf(ctx, p, row(p, "sign-in-other")), allow = win.locator("#allow-family:visible, #allow:visible").first();
  await allow.waitFor({ timeout: 60_000 });
  await atCard(win);
  await win.waitForTimeout(1200);
  await allow.click();
  check("signed in", (await until(() => signedIn(p), Boolean, 60_000)) === true, await said(p));
  await goes(win, "signed in");
};
const ALL = /^All saved/;
const saved = (p, ms = 60_000) => until(() => said(p), (s) => ALL.test(s?.line ?? ""), ms);
/** What the page keeps on this device about saving by itself. */
const notes = (p) => p.evaluate(() => Date.now() + " " + Object.entries(localStorage).filter(([k]) => /by-itself|unsent|filed|made-itself|last$/.test(k)).map(([k, v]) => k.split(":").at(-1) + "=" + v.slice(0, 700)).join("\n"));
/** What went to the relays under the person's names for a save. */
const records = () => [...held.values()].filter((e) => e.kind === 37304).length;
/** Opens the world from My Worlds, as on another device. */
const openFirst = async (p) => {
  await until(() => p.evaluate(() => { const i = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").items.find((i) => i.id === "fg-tile-0"); return !!i && !(typeof i.hidden === "function" ? i.hidden() : i.hidden); }), Boolean, 60_000);
  await p.evaluate(() => window.__nswpTest.controls.run("fg-tile-0"));
  await p.waitForTimeout(500);
  await p.evaluate(() => window.__nswpTest.controls.run("fg-open"));
};
/** What another device of theirs opens. */
const sees = async (ctx, words, want) => {
  const other = await context(), p = await visit(other, "another device");
  await byPhone(ctx, other, p, async () => {}, row(p, "signer"), () => until(() => signedIn(p), Boolean, 60_000));
  await openFirst(p);
  const got = await until(() => lights(p), (l) => l === want, 60_000);
  check(words, got === want, [got, await said(p)]);
  await other.close();
};

const parts = {
  /** Signed in since before there was a folder: the question in a pause, and a yes. */
  async yes() {
    const ctx = await person();
    open = false;
    const before = await visit(ctx, "before");
    await signIn(ctx, before, async (win) => check("yes: a Forge with the switch shut asks for no folder", !(await win.locator("#own-folder").isVisible())));
    await before.close();
    open = true;
    const p = await visit(ctx, "yes");
    check("yes: signed in from the last visit", (await until(() => signedIn(p), Boolean, 60_000)) === true);
    await build(p, 1);
    const ask = await until(() => said(p), (s) => s?.presses?.includes("by-itself"), 30_000);
    check("yes: in a pause it offers to save by itself", ask?.presses?.includes("by-itself"), ask);
    check("yes: no window of its own accord, and nothing sent", (await windowsOf(ctx, p)).length === 0 && files.uploads === 0 && records() === 0, [files.uploads, records()]);
    await p.screenshot({ path: join(SHOTS, "yes-asked.png") });
    await answer(await windowOf(ctx, p, () => press(p, "by-itself")), "yes", join(SHOTS, "yes-window.png"));
    const got = await saved(p);
    check("yes: and that is all: the world goes up, as one file", ALL.test(got?.line ?? "") && files.uploads === 1, [got, files.uploads]);
    await build(p, 2); await build(p, 3);
    await until(() => said(p), (s) => !ALL.test(s?.line ?? ""), 5000);
    check("yes: what comes after goes by itself, with no press", ALL.test((await saved(p))?.line ?? "") && (await until(records, (n) => n > 0, 20_000)) > 0, [await said(p), records()]);
    check("yes: no window came for that", (await windowsOf(ctx, p)).length === 0);
    await p.screenshot({ path: join(SHOTS, "yes-saved.png") });
    await sees(ctx, "yes: another device opens all of it", upTo(1, 2, 3));
    await ctx.close();
  },
  /** Asked with the sign-in, then a no at a later question. */
  async no() {
    const ctx = await person();
    open = false;
    const before = await visit(ctx, "before");
    await signIn(ctx, before);
    await before.close();
    open = true;
    const p = await visit(ctx, "no");
    await until(() => signedIn(p), Boolean, 60_000);
    await build(p, 1);
    await until(() => said(p), (s) => s?.presses?.includes("by-itself"), 30_000);
    await answer(await windowOf(ctx, p, () => press(p, "by-itself")), "no");
    await build(p, 2);
    await p.waitForTimeout(12_000);
    const now = await said(p);
    check("no: nothing goes by itself, and only a small button for it stays", files.uploads === 0 && records() === 0 && now.presses?.join() === "save,by-itself", [now, files.uploads, records()]);
    await press(p, "save");
    const kept = await until(() => said(p), (s) => /^In your account|^All saved/.test(s?.line ?? ""), 60_000);
    check("no: a press on Save saves to the account as ever", /^In your account|^All saved/.test(kept?.line ?? "") && files.uploads === 0, [kept, files.uploads]);
    await sees(ctx, "no: another device opens it", upTo(1, 2));
    await ctx.close();
  },
  /** Signed out while a file is on its way. */
  async out() {
    const ctx = await person(), p = await visit(ctx, "out");
    await signIn(ctx, p, async (win) => check("out: the sign-in's card names the folder", await win.locator("#own-folder").isVisible()));
    let stuck = 0, go;
    const until1 = new Promise((r) => { go = r; });
    beforeFile(async (req) => { if (req.method === "PUT") stuck++, await until1; });
    await build(p, 1); await build(p, 2);
    await until(() => stuck, Boolean, 40_000);
    check("out: a file is on its way", stuck > 0, await said(p));
    await row(p, "signer")();
    const gone = await until(async () => !(await signedIn(p)), Boolean, 60_000);
    say("     after signing out the line is", JSON.stringify(await said(p)));
    check("out: the Forge knows", gone === true, await said(p));
    await p.waitForTimeout(3000);
    check("out: a guest is not shown the account's world", (await lights(p)) === "", await lights(p));
    go(); beforeFile();
    await p.waitForTimeout(3000);
    await p.screenshot({ path: join(SHOTS, "out-after.png") });
    // Signed in once more, a little later.
    await signIn(ctx, p);
    const back = await until(() => lights(p), (l) => l === upTo(1, 2), 5000);
    say("     signed in again:", back, JSON.stringify(await said(p)));
    if (back !== upTo(1, 2)) {
      const on = p.getByRole("button", { name: /^Go on with/ }).first();
      if (await on.isVisible().catch(() => false)) await on.click(); else await openFirst(p);
    }
    const got = await saved(p, 90_000);
    check("out: signed in again, it goes up by itself", ALL.test(got?.line ?? ""), got);
    await sees(ctx, "out: another device opens all of it", upTo(1, 2));
    await ctx.close();
  },
  /** A headset, signed in with the phone: its one Allow gives the folder, too. */
  async phone() {
    const phone = await person(), headset = await context();
    await headset.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
    const p = await visit(headset, "headset");
    await byPhone(phone, headset, p, async (pair) => {
      check("phone: its one Allow names the folder", await pair.locator("#ask-folder").isVisible());
      await pair.screenshot({ path: join(SHOTS, "phone.png"), fullPage: true });
    }, row(p, "signer"), async () => check("phone: the headset is signed in", (await until(() => signedIn(p), Boolean, 60_000)) === true, await said(p)));
    await p.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await p.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30_000 });
    let opened = 0;
    headset.on("page", () => opened++);
    await build(p, 1); await build(p, 2);
    const got = await saved(p, 120_000);
    check("phone: built in VR, and it saved by itself in the folder", ALL.test(got?.line ?? "") && files.uploads > 0, [got, files.uploads]);
    check("phone: with no window over the world", opened === 0 && (await p.evaluate(() => window.__nswpTest.state.xr)) === "presenting", opened);
    const desk = await visit(phone, "desk");
    if (!(await until(() => signedIn(desk), Boolean, 15_000))) await signIn(phone, desk);
    await openFirst(desk);
    const there = await until(() => lights(desk), (l) => l === upTo(1, 2), 60_000);
    check("phone: the other device opens it", there === upTo(1, 2), [there, await said(desk)]);
    await Promise.all([phone.close(), headset.close()]);
  },
  /** No folder to be had, and the day's records are used up: what the line says, on a desk and a phone. */
  async bare() {
    const ctx = await person();
    open = "short";
    const p = await visit(ctx, "bare", ELSEWHERE);
    await signIn(ctx, p, async (win) => check("bare: no folder is spoken of", !(await win.locator("#own-folder").isVisible())));
    await build(p, 1);
    const ask = await until(() => said(p), (s) => s?.presses?.includes("by-itself"), 30_000);
    say("     asked:", JSON.stringify(ask));
    await press(p, "by-itself");
    await until(() => said(p), (s) => ALL.test(s?.line ?? ""), 60_000);
    say("     after the yes:", JSON.stringify(await said(p)), "· records", records());
    // The welcome card comes once, after a first sign-in, and nothing is told under it.
    const card = p.locator("#forge-welcome button");
    if (await card.isVisible()) await card.click();
    const words = p.locator("text=Today's automatic saves are used up >> visible=true").first();
    const told = words.waitFor({ timeout: 40_000 }).then(() => p.screenshot({ path: join(SHOTS, "bare-told.png") })).then(() => true, () => false);
    for (let n = 2; n < 6; n++) { await build(p, n); await p.waitForTimeout(4000); }
    check("bare: it is said once by itself, with no press", await told);
    const stood = records(), now = await said(p);
    say("     the day is used up:", JSON.stringify(now), "· records", stood);
    check("bare: in words of its own", now.line === "Kept on this device" && /^Today's automatic saves are used up\. They go on at .+\. Save still works\.$/.test(now.more), now);
    check("bare: the line says that it is kept here, and when it goes on", /kept on this device/i.test(now.line + " " + now.more) && /\d:\d\d/.test(now.line + now.more), now);
    for (const [name, size] of [["desk", { width: 1280, height: 800 }], ["phone", { width: 390, height: 844 }]]) {
      await p.setViewportSize(size); await p.waitForTimeout(800);
      const bar = p.getByLabel("Forge workspace").locator("button.kept");
      if (!(await words.isVisible()) && await bar.isVisible()) await bar.click();
      await p.waitForTimeout(500);
      await p.screenshot({ path: join(SHOTS, `bare-${name}.png`) });
    }
    await build(p, 6); await p.waitForTimeout(8000);
    check("bare: nothing more goes by itself", records() === stood, [stood, records()]);
    await press(p, "save");
    const got = await until(() => said(p), (s) => /^In your account|^All saved/.test(s?.line ?? ""), 60_000);
    check("bare: a press on Save goes all the same", /^In your account|^All saved/.test(got?.line ?? "") && records() > stood, [got, records()]);
    await ctx.close();
  },
  /** The row in My Worlds that opens it for one visit, on the build as it is: what it says, and that a world from before stays as it was. */
  async row() {
    open = "row"; may = "";
    const ctx = await person(), shows = (p, id) => p.evaluate((id) => { const a = window.__nswpTest.controls.view().sections.flatMap((s) => s.items ?? []).find((a) => a.id === id); return !a || (typeof a.hidden === "function" ? a.hidden() : a.hidden) ? "" : String(typeof a.label === "function" ? a.label() : a.label); }, id);
    /** Down where the row stands: in Dev Worlds, or under More in a build without that page. */
    const more = async (p) => {
      await p.waitForTimeout(1500);
      if (await shows(p, "fg-dev")) await row(p, "fg-dev")();
      else if (!(await shows(p, "fg-tour-back"))) await p.locator("summary", { hasText: /^More/ }).first().click({ timeout: 5000 }).catch((e) => say("     More didn't open:", String(e).slice(0, 200)));
      await p.getByText(/Test: worlds (that )?save by themselves|Start the test/).last().scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
      await p.waitForTimeout(600);
    };
    /** What the row says where it stands. A build with Dev Worlds has it there, under Games and tests. */
    const rowSays = async (p, id = "fg-saving") => {
      if (await shows(p, "fg-dev")) await row(p, "fg-dev")();
      return shows(p, id);
    };
    const myWorlds = async (p) => { if (await shows(p, "fg-tour-back")) await row(p, "fg-tour-back")(); };
    // How often the page asks who may, and how often it has its answer (saving-test.ts `mayTest`).
    await ctx.addInitScript(() => {
      const own = crypto.subtle.digest.bind(crypto.subtle), n = (window.__asked = { asked: 0, answered: 0 });
      crypto.subtle.digest = (kind, data) => {
        const got = own(kind, data);
        if (!new TextDecoder().decode(data).startsWith("forge:saving-test:")) return got;
        n.asked++;
        return got.then((d) => (n.answered++, d));
      };
    });
    let p = await visit(ctx, "row");
    await signIn(ctx, p, async (win) => check("row: nobody is asked for a folder", !(await win.locator("#own-folder").isVisible())));
    await build(p, 1);
    await p.waitForTimeout(1500);
    await press(p, "save");
    await until(() => said(p), (s) => /^In your account/.test(s?.line ?? ""), 60_000);
    may = await p.evaluate(() => Object.keys(localStorage).map((k) => /^forge:user:([0-9a-f]{64}):/.exec(k)?.[1]).find(Boolean));
    // With its list open on screen: only there does an answer draw all of it anew, and a page that asks without end stands still.
    const soon = (p, f) => Promise.race([p.evaluate(f), new Promise((r) => setTimeout(() => r("no answer in 2 s"), 2000))]);
    say("     with the list closed:", JSON.stringify(await soon(p, () => window.__asked)));
    // Signing in brings the welcome back, and it lies over everything.
    await p.getByRole("button", { name: /^(Start creating|Start new)$/ }).first().click({ timeout: 5000 }).catch(() => {});
    const opened = await p.getByLabel("Forge workspace").locator("[data-tool=Worlds]").click({ timeout: 5000 }).then(() => true, (e) => String(e).slice(0, 200));
    check("row: an account that isn't named opens My Worlds", opened === true, opened);
    await new Promise((r) => setTimeout(r, 2000));
    const asked = await soon(p, () => new Promise((r) => requestAnimationFrame(() => setTimeout(() => r({ ...window.__asked })))));
    check("row: an account that isn't named has it open, and two seconds later the page answers", typeof asked === "object", asked);
    if (typeof asked !== "object") throw Error("the page stands still");
    check("row: it got its no, and asked once", asked.asked === 1 && asked.answered === 1, asked);
    check("row: the list is on screen", await p.getByText("Your worlds", { exact: true }).first().isVisible());
    check("row: and it doesn't see the row", (await rowSays(p)) === "" && /^[0-9a-f]{64}$/.test(may) && may !== "");
    await new Promise((r) => setTimeout(r, 2000));
    const there = await soon(p, () => new Promise((r) => requestAnimationFrame(() => setTimeout(() => r(window.__asked.asked)))));
    check("row: nor where the row stands, and there, too, the page answers and has asked no more", there === 1 && (await shows(p, "fg-saving")) === "", there);
    const before = [...held.values()].map((e) => e.id);
    await p.close();
    p = await visit(ctx, "row, named");
    await until(() => signedIn(p), Boolean, 60_000);
    check("row: who may try it sees it", (await until(() => rowSays(p), Boolean, 20_000)) !== "", await shows(p, "fg-saving"));
    await row(p, "fg-saving")();
    say("     it says:", await shows(p, "fg-saving-what"), await shows(p, "fg-saving-safe"));
    await p.getByRole("button", { name: /^(My )?Worlds$/ }).first().click({ timeout: 5000 }).catch((e) => say("     the panel didn't open:", String(e).slice(0, 200)));
    await more(p);
    await p.screenshot({ path: join(SHOTS, "row-says.png") });
    // Who tries it has read the welcome long ago.
    await p.evaluate((id) => localStorage.setItem("forge:welcome:" + id, "1"), createHash("sha256").update("forge:welcome:" + may).digest("hex"));
    await Promise.all([p.waitForEvent("framenavigated", { timeout: 60_000 }), row(p, "fg-saving-go")()]);
    await p.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90_000 });
    await until(() => signedIn(p), Boolean, 60_000);
    // `kept` is written anew by every page: what the account itself says about older versions.
    // A frame of the same site has the browser's own store, which the test's page doesn't see.
    const store = () => p.evaluate(async () => {
      const w = document.body.appendChild(document.createElement("iframe")), { localStorage: all, indexedDB: large } = w.contentWindow;
      const kept = Object.entries(all).filter(([k]) => !k.startsWith("forge-saving-test:") && !k.startsWith("bitpulse.")).sort(([a], [b]) => (a < b ? -1 : 1));
      const names = (await large.databases()).map((d) => d.name).sort(), own = Object.keys(all).filter((k) => k.startsWith("forge-saving-test:")).length;
      w.remove();
      return { kept: JSON.stringify(kept), n: kept.length, names, own, seen: Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)) };
    });
    const stood = await store();
    check("row: what this browser kept isn't there for the test", stood.kept.includes("forge:user:" + may) && !stood.seen.some((k) => k.startsWith("forge:user:" + may) && !k.endsWith(":kept")), [stood.n, stood.seen]);
    check("row: the test is on", /^Test: worlds save by themselves here/.test(await until(() => shows(p, "fg-saving-on"), Boolean, 20_000)));
    check("row: no world from before is there", (await shows(p, "fg-tile-0")) === "" && (await lights(p)) === "", [await shows(p, "fg-tile-0"), await lights(p)]);
    await build(p, 5);
    const asks = await until(() => said(p), (s) => s?.presses?.includes("by-itself"), 30_000);
    say("     asked:", JSON.stringify(asks));
    await answer(await windowOf(ctx, p, () => press(p, "by-itself")), "yes");
    check("row: the test world goes up as one file", ALL.test((await saved(p, 60_000))?.line ?? "") && files.uploads === 1, [await said(p), files.uploads]);
    await build(p, 6);
    await until(() => records(), (n) => n > before.length, 30_000);
    check("row: and what comes after by itself", ALL.test((await saved(p, 60_000))?.line ?? ""), await said(p));
    check("row: nobody is welcomed anew", !(await p.locator("#forge-welcome").isVisible()));
    await p.screenshot({ path: join(SHOTS, "row-world.png") });
    await p.getByRole("button", { name: /^(My )?Worlds$/ }).first().click({ timeout: 5000 }).catch((e) => say("     the panel didn't open:", String(e).slice(0, 200)));
    await p.waitForTimeout(1500);
    await p.screenshot({ path: join(SHOTS, "row-on.png") });
    const stands = await store();
    check("row: what this browser kept stands as it was, letter for letter", stands.kept === stood.kept && stands.own > 0, [stood.n, stands.n, stands.own]);
    check("row: the test has a large store of its own", stands.names.includes("forge-saving-test:forge-device"), stands.names);
    // BitLogin keeps the yes and what is in the files in records of its own (30078). The Forge's are of the other kind.
    const after = [...held.values()], fresh = after.filter((e) => !before.includes(e.id) && e.kind === 37304);
    check("row: every record from before stands as it was", before.every((id) => after.some((e) => e.id === id)), [before.length, after.length]);
    check("row: and one new one, the test world's", new Set(fresh.map((e) => e.tags.find((t) => t[0] === "d")?.[1])).size === 1, fresh.map((e) => [e.kind, e.tags]));
    await p.reload();
    await p.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90_000 });
    await until(() => signedIn(p), Boolean, 60_000);
    check("row: the next visit is without it", (await until(() => rowSays(p), Boolean, 20_000)) !== "");
    await myWorlds(p);
    check("row: and doesn't say it is on", (await shows(p, "fg-saving-on")) === "");
    check("row: and has the world from before, alone", (await until(() => shows(p, "fg-tile-0"), Boolean, 30_000)) !== "" && (await shows(p, "fg-tile-1")) === "", [await shows(p, "fg-tile-0"), await shows(p, "fg-tile-1")]);
    await openFirst(p);
    check("row: just as it was", (await until(() => lights(p), (l) => l === upTo(1), 60_000)) === upTo(1), await lights(p));
    // What the test left can be taken away here, by BitLogin's own folder.
    // The row stands there again once the world has opened.
    await until(() => rowSays(p), Boolean, 20_000);
    await row(p, "fg-saving")();
    check("row: it finds what the test left", (await until(() => shows(p, "fg-saving-left"), Boolean, 40_000)) === "Delete the test world…", await shows(p, "fg-saving-left"));
    await row(p, "fg-saving-left")();
    await row(p, "fg-saving-delete")();
    check("row: and deletes it", (await until(() => shows(p, "fg-saving-left").then((l) => l === ""), Boolean, 60_000)) === true);
    await row(p, "fg-saving-no")();
    await row(p, "fg-saving")();
    await new Promise((r) => setTimeout(r, 6000));
    const tidy = await store();
    check("row: nothing of the test is left in the folder or in this browser", (await shows(p, "fg-saving-left")) === "" && !tidy.own && !tidy.names.some((n) => n.startsWith("forge-saving-test:")), [await shows(p, "fg-saving-left"), tidy.own, tidy.names]);
    await myWorlds(p);
    check("row: and the world from before still stands", tidy.kept.includes("forge:user:" + may) && (await shows(p, "fg-tile-0")) !== "" && before.every((id) => [...held.values()].some((e) => e.id === id)));
    await ctx.close();
  },
  /** One browser, two pages with the same world, and both build. */
  async pages() {
    const ctx = await person(), a = await visit(ctx, "page a");
    await signIn(ctx, a);
    await build(a, 1);
    await saved(a);
    const b = await visit(ctx, "page b");
    await until(() => signedIn(b), Boolean, 60_000);
    await openFirst(b);
    check("pages: the second page opens the world", (await until(() => lights(b), (l) => l === upTo(1), 60_000)) === upTo(1), await said(b));
    const was = files.uploads;
    for (const n of [2, 4, 6]) { await build(a, n); await build(b, n + 1); await a.waitForTimeout(1500); }
    await Promise.all([saved(a, 90_000), saved(b, 90_000)]);
    say("     page a:", await lights(a), JSON.stringify(await said(a)), "· page b:", await lights(b), JSON.stringify(await said(b)), "· files", files.uploads - was, "· records", records());
    await a.screenshot({ path: join(SHOTS, "pages-a.png") });
    await sees(ctx, "pages: another device has the strokes of both", upTo(1, 2, 3, 4, 5, 6, 7));
    await ctx.close();
  },
  /** Closed while the file, or the record, is on its way. */
  async closed() {
    const ctx = await person(), a = await visit(ctx, "closed");
    await signIn(ctx, a);
    let stuck = 0;
    beforeFile(async (req) => { if (req.method === "PUT") { stuck++; throw new Error("cut"); } });
    await build(a, 1); await build(a, 2);
    await until(() => stuck, Boolean, 40_000);
    check("closed: the file is on its way", stuck > 0, await said(a));
    await a.close();
    beforeFile();
    const b = await visit(ctx, "the next visit");
    await until(() => signedIn(b), Boolean, 60_000);
    const go = b.getByRole("button", { name: /^Go on with/ }).first();
    if (await go.isVisible().catch(() => false)) await go.click();
    else await openFirst(b);
    check("closed: the next visit has every stroke", (await until(() => lights(b), (l) => l === upTo(1, 2), 60_000)) === upTo(1, 2), await said(b));
    const got = await saved(b, 40_000);
    if (!ALL.test(got?.line ?? "")) say("     what the page notes:", await notes(b));
    check("closed: and it goes up by itself, once", ALL.test(got?.line ?? "") && files.uploads === 1, [got, files.uploads]);
    // The next small change, and the page closed right after it was built.
    await build(b, 3);
    await b.waitForTimeout(300);
    await b.close();
    const c = await visit(ctx, "the visit after");
    await until(() => signedIn(c), Boolean, 60_000);
    const on = c.getByRole("button", { name: /^Go on with/ }).first();
    if (await on.isVisible().catch(() => false)) await on.click();
    else await openFirst(c);
    check("closed: a stroke made just before closing is there", (await until(() => lights(c), (l) => l === upTo(1, 2, 3), 60_000)) === upTo(1, 2, 3), [await lights(c), await said(c)]);
    await saved(c, 90_000);
    await sees(ctx, "closed: and on another device, too", upTo(1, 2, 3));
    await ctx.close();
  },
};
const ONLY = (process.env.ONLY ?? Object.keys(parts).join()).split(",");
for (const name of ONLY) {
  if (!parts[name]) { check(`no part "${name}"`, false); continue; }
  files.uploads = 0; held.clear(); files.blobs.clear(); beforeFile(); open = true;
  try { await parts[name](); } catch (e) {
    check(`${name}: came through`, false, String(e?.stack ?? e));
    let n = 0;
    for (const c of browser.contexts()) {
      for (const q of c.pages()) { say("     open:", q.url()); await q.screenshot({ path: join(SHOTS, `${name}-end-${++n}.png`) }).catch(() => {}); }
      await c.close().catch(() => {});
    }
  }
}
check("no page errors, and no content rule in the way", !errors.length, errors);
check("no file went to another server", ![...strange].some((s) => s.startsWith("PUT ")), [...strange]);
console.log(failures() ? `forge-by-itself: ${failures()} FAILED` : "forge-by-itself: all passed");
await close();
process.exit(failures() ? 1 : 0);
