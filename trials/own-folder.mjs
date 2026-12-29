// A site's own folder among its visitor's files (protocol/10-identity.md, "A site's own folder"), both halves together:
// the kit's calls (packages/sdk/src/own-files.ts) against BitLogin's own built pages, frame, worker and window. Each
// site answers with its own headers: BitLogin's from its vercel.json, the Forge's from its build. So the content rules
// are the real ones, which neither half's own tests have for the other.
//
// The stand-ins and BitLogin's pages are bitlogin-here.mjs's.
// Made up: the relays, the file server, a page at the Forge's address with the kit's signer and some buttons, and
// throwaway accounts made at the local copy's pages.
//
//   desk   signed in first and asked at Save: a no, a window closed, then a yes; versions, an older one, a full server; taken back
//   phone  asked with the sign-in, and allowed by the phone's one Allow; then two devices from one version
//   vr     in VR no window opens: the way is said, and once it is allowed on the phone, Save saves
//   early  only when named: Save pressed while the sign-in's window is still up, and BitLogin's page 3 s in coming. It
//          needs a BitLogin whose window stops its countdown to closing when the next question loads into it
//
// It needs BitLogin's checkout with `npm run build:demo` done (the packages and the demo), and the Forge's build:
//   npm run -s build -w @nswp/core && node sites/forge/build.mjs
//   BITLOGIN=<checkout> [ONLY=desk,phone,vr,early] node --import tsx trials/own-folder.mjs
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { answer, BITLOGIN, browser, byPhone as pairs, check, close, context, errors, failures, files, FORGE, goes, holdWindow, person, say, serveSite, sitesOf, strange, TYPES, until, watch, windowOf, windowsOf } from "./bitlogin-here.mjs";
import { ROOT, SHOTS as ALL_SHOTS, siteRules } from "./lib.mjs";

const FORGE_DIST = join(ROOT, "sites", "forge", "dist");
const ONLY = (process.env.ONLY ?? "desk,phone,vr").split(",");
if (!existsSync(join(FORGE_DIST, "vercel.json"))) {
  console.error("own-folder: not run, it needs\n  the Forge's build: node sites/forge/build.mjs");
  process.exit(2);
}
const SHOTS = join(ALL_SHOTS, "own-folder");
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => {
  console.error("own-folder: gave up after 9 minutes");
  process.exit(2);
}, 9 * 60_000).unref();
const forgeRules = siteRules(FORGE_DIST);
const script = (await build({ entryPoints: [join(ROOT, "trials", "own-folder-entry.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: ROOT })).outputFiles[0].text;
const page = '<!doctype html><meta charset="utf-8"><title>The Forge, a stand-in</title><body><script type="module" src="/trial.js"></script>';
serveSite((path) => path === "/" ? { status: 200, headers: { ...forgeRules("/"), "content-type": TYPES[".html"] }, body: page }
  : path === "/trial.js" ? { status: 200, headers: { ...forgeRules(path), "content-type": TYPES[".js"] }, body: script } : { status: 404, headers: {} });

const site = async (ctx, query, who) => {
  const p = watch(await ctx.newPage(), who);
  await p.goto(`${FORGE}/${query}`);
  await p.waitForFunction(() => window.trial && window.trial.signer.state !== "none", null, { timeout: 60_000 });
  return p;
};
const how = (p) => p.evaluate(() => window.trial.how());
const put = (p, seed, size, more = {}) => p.evaluate((a) => window.trial.put(...a), [seed, size, more]);
const list = (p) => p.evaluate(() => window.trial.list());
const same = (p, file, seed, size) => p.evaluate((a) => window.trial.same(...a), [file, seed, size]);
const signedIn = (h) => h.state === "unlocked" && h.guest !== true;
const signIn = async (ctx, p, atCard = async () => {}, stays = false) => {
  const win = await windowOf(ctx, p, "#in"), allow = win.locator("#allow-family:visible, #allow:visible").first();
  await allow.waitFor({ timeout: 60_000 });
  await atCard(win);
  await win.waitForTimeout(1200);
  await allow.click();
  const now = await until(() => how(p), signedIn, 60_000);
  // Its window counts down to going from here on: a press in that moment is the part `early`, on purpose.
  if (!stays) await goes(win, "signed in");
  return now;
};
const byPhone = (phone, headset, p, atAsk) => pairs(phone, headset, p, atAsk, "#phone", () => until(() => how(p), signedIn, 60_000));

const parts = {
  async desk() {
    const ctx = await person(), p = await site(ctx, "", "desk");
    const h = await signIn(ctx, p, async (win) => check("desk: not asked for yet, so the sign-in says nothing of a folder", !(await win.locator("#own-folder").isVisible())));
    check("desk: signed in, the folder can be had and isn't allowed", signedIn(h) && h.own && h.allowed === false, h);
    const early = await put(p, 1, 900);
    check("desk: a save before the yes is refused, and nothing is sent", early.why === "not-allowed" && files.uploads === 0, early);
    const saidOfSave = () => p.evaluate(() => window.trial.saved);
    await answer(await windowOf(ctx, p, "#save"), "no", join(SHOTS, "question.png"));
    const no = await saidOfSave();
    check('desk: Save, and "Not now": told as their no', no.is === "refused" && no.why === "not-allowed", no);
    await p.click("#save");
    const after = await saidOfSave();
    check("desk: Save again after it: no window in this visit", after.why === "not-allowed" && (await windowsOf(ctx, p)).length === 0, after);
    // The next visit.
    await p.reload();
    await until(() => how(p), (h) => signedIn(h) && h.own, 60_000);
    await answer(await windowOf(ctx, p, "#save"), "close");
    const nobody = await saidOfSave();
    check("desk: Save, and the window closed: nobody answered, and nothing is sent", nobody.why === "unanswered" && files.uploads === 0, nobody);
    await answer(await windowOf(ctx, p, "#save"), "yes");
    const first = await p.evaluate(() => window.trial.saved);
    check("desk: Save again: the question once more, yes, and the same press's save goes on and is kept", first.is === "saved" && first.listed, first);
    check("desk: and it is allowed", (await how(p)).allowed === true, await how(p));
    const second = await put(p, 2, 2000, { base: first.file }), third = await put(p, 3, 3000, { base: second.file, uses: [first.file, second.file] });
    check("desk: two more, each from the one before, with no question", second.is === "saved" && third.is === "saved" && ctx.pages().length === 1, [second, third]);
    const l = await list(p);
    check("desk: the list has the three, and says which is the newest", l.is === "done" && l.versions.length === 3 && l.newest === third.file, l);
    check("desk: with where each came from and what it uses", l.versions?.find((v) => v.file === third.file)?.base === second.file && l.versions.find((v) => v.file === third.file).uses?.length === 2, l);
    check("desk: all three come back whole", (await Promise.all([same(p, first.file, 1, 900), same(p, second.file, 2, 2000), same(p, third.file, 3, 3000)])).every(Boolean));
    const older = await put(p, 4, 700, { base: first.file });
    check("desk: from an older version: newer, with the newest one's id", older.why === "newer" && older.files?.[0] === third.file, older);
    const gone = await put(p, 5, 700, { base: third.file, uses: ["0123456789abcdef"] });
    check("desk: naming a file that isn't there: missing, with its id", gone.why === "missing" && gone.files?.length === 1, gone);
    files.room = [...files.blobs.values()].reduce((n, b) => n + b.bytes.length, 0) + 3000;
    const full = await put(p, 6, 40_000, { base: third.file });
    check("desk: a full server: full, with the room there is", full.why === "full" && full.room?.of === files.room, full);
    files.room = null;
    check("desk: and nothing listed has gone", (await list(p)).versions?.length === 3, await list(p));
    const later = await put(p, 6, 40_000, { base: third.file });
    check("desk: room again: the same bytes are kept", later.is === "saved" && later.listed, later);
    await (await sitesOf(ctx)).takeBack();
    const t = Date.now(), ended = await until(() => put(p, 7, 300, { base: later.file }), (r) => r.why === "not-allowed", 60_000);
    check(`desk: taken back on the person's page of sites: not-allowed (${Math.round((Date.now() - t) / 1000)} s after)`, ended.why === "not-allowed", ended);
    check("desk: and the page knows", (await how(p)).allowed === false, await how(p));
    await ctx.close();
  },
  async phone() {
    const phone = await person(), headset = await context(), p = await site(headset, "?own", "headset");
    const h = await byPhone(phone, headset, p, async (pair) => {
      check("phone: its one Allow names the folder", await pair.locator("#ask-folder").isVisible());
      await pair.screenshot({ path: join(SHOTS, "phone.png"), fullPage: true });
    });
    check("phone: signed in by it", signedIn(h), h);
    const yes = await until(() => how(p), (h) => h.allowed === true, 95_000);
    check("phone: and allowed, with nothing more pressed", yes.allowed === true, yes);
    const desk = await site(phone, "?own", "desk");
    if (!signedIn(await until(() => how(desk), signedIn, 15_000))) await signIn(phone, desk);
    const d = await until(() => how(desk), (h) => h.allowed === true, 30_000);
    check("phone: the same person elsewhere is allowed too", d.allowed === true, d);
    const one = await put(p, 1, 3000);
    check("phone: the headset saves", one.is === "saved" && one.listed, one);
    const l = await until(() => list(desk), (l) => l.newest === one.file);
    check("phone: the other device finds it as the newest, and opens it", l.newest === one.file && (await same(desk, one.file, 1, 3000)), l);
    const two = await put(desk, 2, 3100, { base: one.file }), three = await put(p, 3, 3200, { base: one.file });
    check("phone: it saves from that one", two.is === "saved", two);
    check("phone: the headset, still at the first: newer, with the other's id", three.why === "newer" && three.files?.[0] === two.file, three);
    await Promise.all([phone.close(), headset.close()]);
  },
  async vr() {
    const phone = await person(), headset = await context(), p = await site(headset, "", "headset");
    const h = await byPhone(phone, headset, p, async (pair) => check("vr: not asked for yet: the phone's Allow says nothing of it", !(await pair.locator("#ask-folder").isVisible())));
    check("vr: signed in by the phone", signedIn(h), h);
    await p.evaluate(() => window.trial.vr(true));
    let opened = 0;
    headset.on("page", () => opened++);
    const no = await put(p, 1, 3000, { ask: true });
    check("vr: Save opens no window, and says the way", no.why === "in-headset" && /phone/.test(no.words ?? "") && !opened && headset.pages().length === 1, no);
    await (await sitesOf(phone)).allow();
    const saved = await until(() => put(p, 1, 3000, { ask: true }), (r) => r.is === "saved", 60_000);
    check("vr: allowed on the phone, Save saves, and still no window", saved.is === "saved" && !opened && headset.pages().length === 1, saved);
    check("vr: and it reads back whole", !!saved.file && (await same(p, saved.file, 1, 3000)));
    await Promise.all([phone.close(), headset.close()]);
  },
  async early() {
    const ctx = await person(), p = await site(ctx, "", "early");
    const h = await signIn(ctx, p, undefined, true), up = await windowsOf(ctx, p);
    holdWindow(3000);
    const win = await windowOf(ctx, p, "#save");
    // Not the question's fault, and nothing said about it: the window had gone, and this is the usual case.
    check("early: signed in, and Save pressed while the sign-in's window was still up", signedIn(h) && up.includes(win), { h, up: up.length });
    const asked = await win.locator("#confirm").waitFor({ state: "visible", timeout: 20_000 }).then(() => true, (e) => String(e).split("\n")[0]);
    check("early: the question comes in it, and isn't taken away with the sign-in's end", asked === true, asked);
    holdWindow(0);
    if (asked === true) {
      // Past the longest the sign-in's own window would have stayed.
      await win.waitForTimeout(5000);
      await answer(win, "yes", join(SHOTS, "early.png"));
    }
    const saved = await p.evaluate(() => window.trial.saved);
    check("early: and the press goes on to the save", saved.is === "saved" && saved.listed, saved);
    await ctx.close();
  },
};
try {
  for (const name of ONLY) {
    if (!parts[name]) throw new Error(`no part "${name}"`);
    files.uploads = 0;
    await parts[name]();
  }
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e));
  let n = 0;
  for (const c of browser.contexts()) for (const q of c.pages()) {
    say("     open:", q.url());
    await q.screenshot({ path: join(SHOTS, `end-${++n}.png`) }).catch(() => {});
  }
}
check("no page errors, and no content rule in the way", !errors.length, errors);
check("no file went to another server", ![...strange].some((s) => s.startsWith("PUT ")), [...strange]);
if (failures()) say("the file server was asked:", files.requests.slice(-8).join(" | "));
if (strange.size) say("asked of no stand-in:", [...strange].join(", "));
console.log(failures() ? `own-folder: ${failures()} FAILED` : "own-folder: all passed");
await close();
process.exit(failures() ? 1 : 0);
