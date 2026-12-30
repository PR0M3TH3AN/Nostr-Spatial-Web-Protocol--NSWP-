// The client has the menu, both ends together (docs/plans/the-clients-menu.md, step 1; protocol/02-doors.md, "The
// client has the menu"): a stand-in client that draws the visitor's menu, from this checkout's kit, above this
// checkout's own Gallery in a frame.
//
// What is real: the Gallery's build (sites/gallery/dist, so run `npm run build` first), the menu and both ends of
// its port as built from this checkout, a real Chrome, and a real mouse and keyboard at places on the screen. What
// is a stand-in: the client (trials/stand-in-client/main.ts: no sign-in, no bag, a way home and Display), the names
// of every site, the Gallery's own rules about who may frame it (left off so this page may), a world that never
// answers (a page that says `here` and nothing else), a page that doesn't speak the words, and "home". Three rows
// are added to the Gallery through its test hook, since nothing in it for a guest is typed into or copies. For the
// visitor's own music the file is a minute of one note, made here and removed, and this script chooses it at the
// browser's chooser. Nothing is fetched from anywhere else; the Gallery reaching for its sign-in address is refused.
//
// Presses and keys here are a mouse and a keyboard at places on the screen: where a thing is, is read from the page
// (reading moves no keys), and then the mouse is sent there. Nothing is clicked by asking the page to click it.
//
// Each visit is a fresh browser context that stands alone, so any can be run without the others:
//
//   npm run build && node trials/menu-client.mjs      every visit, in order: about two minutes
//   node trials/menu-client.mjs music file            only those
//   node trials/menu-client.mjs --list                the visits, what each is, and about how long each takes
//   node trials/menu-client.mjs file --times          also says, as it goes, how long each check and step waited
//   node trials/menu-client.mjs --software            Chrome draws without the graphics card: about three and a
//                                                     half minutes (nine, once, on a busier machine), and a fair
//                                                     stand-in for a slow device. Wanted before a kit version is
//                                                     cut, beside the ordinary run
//
// The result is printed whole at the end. As it goes, each visit's beginning and end are said apart from it (on
// stderr), with its count and its seconds, so a log that simply ends was cut off and shows where.
//
// A run that is stopped from outside (a time limit, Ctrl-C), or whose browser goes away, says STOPPED: which
// visits ran to their end, which didn't, and the command that runs those alone. It reports no failed check for
// the stop, and its exit code is the signal's (143 for a time limit's SIGTERM) or 3 for a browser that went away:
// never 1, which is a failed check.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const CLIENT = "https://client.test";
const WORLD = "https://gallery.test";
const STUCK = "https://stuck.test";
const PLAIN = "https://plain.test";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".woff2": "font/woff2", ".txt": "text/plain" };

// The visits, in the order they are run: about how long each takes, in seconds, and what it is. The times were
// measured on a laptop of eight threads that was busy throughout (a load of 17 to 22), with Chrome drawing on its
// graphics card: 106 seconds in all. Drawn without one (`--software`) they were 52, 15, 8, 22, 71 and 46: about
// three and a half minutes, at a load of 15 to 18.
const ABOUT = {
  main: [34, "one menu, the client's, over the Gallery: the keys, the rows, the tabs both fill, Home"],
  launch: [11, "\"Enter VR\" above and \"Launch\" in the world, with a made-up headset; settings carried to the next world"],
  vrway: [45, "BitLogin inside VR, in a client: only BitLogin's question goes up, first, answered by a press in the menu above; in a made-up headset the world's own menu has Wallet, Files and the question, and each works"],
  bag: [5, "the kit's Bag in the client's page, over a stand-in relay and file host; a thing taken up and put away"],
  log: [75, "one fault log in Help, the world's and the client's: read, copied, cleared and turned off together, at a desk and in a made-up headset"],
  question: [17, "the one-time question on moving at a desk, asked once by the client and never by the world"],
  music: [20, "the visitor's own music in the client's page: its controls, the world stepping back, through a door"],
  file: [24, "a file handed down, a picture handed up and saved, a slow device's picture waited for, and the word for it going before the drawing"],
  show: [20, "the menu brought up on a tab at a world's asking: from the view, from a row pressed in the menu, never against the visitor"],
  often: [25, "a world that speaks often: a press in the client's menu is still a press, and a world saying the same thing again has nothing drawn again"],
  covers: [13, "the view clear of the menu: the world told what of its view the client's bar, marks and sheet cover, at a desk's width and a phone's"],
  again: [12, "a place that comes up after a page that said nothing (one that didn't load, then \"Try again\"): it has its menu, and keeps it through its own load"],
};
const asked = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const unknown = asked.filter((n) => !ABOUT[n]);
if (process.argv.includes("--list") || unknown.length) {
  if (unknown.length) console.error(`No visit is called ${unknown.map((n) => `"${n}"`).join(" or ")}. The visits:`);
  console.log(Object.keys(ABOUT).map((n) => `${n.padEnd(9)} about ${String(ABOUT[n][0]).padStart(3)} s  ${ABOUT[n][1]}`).join("\n"));
  process.exit(unknown.length ? 2 : 0);
}
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
mkdirSync(SHOTS, { recursive: true });

// The stand-in client's own code, built from this checkout's kit as a client would build its copy.
const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/" allow="xr-spatial-tracking *; microphone *; autoplay *; gamepad *; clipboard-write *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;
const said = (words) => `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#123;color:#fff;font:16px sans-serif">${words}<script>parent.postMessage(${words.includes("stuck") ? '{ nswp: "here", at: "/", menu: 1 }' : '{ nswp: "here", at: "/" }'}, "*"); let n = 0; addEventListener("keydown", () => (window.keysHeard = ++n));</script>`;

const results = {};
const fail = [];
/** When each failed check was recorded: one recorded in the moment a run was stopped is the stop, not the kit. */
const failedAt = new Map();
// A thing that could not be judged: the page it asks about was too slow for the answer to mean anything. It is
// counted and printed as that. It is never a pass, and never a failure a reader has to explain away.
const unjudged = [];
const notJudged = (name, why, saw) => {
  if (TIMES) note(`  ${String(((Date.now() - lastCheck) / 1000).toFixed(1)).padStart(6)} s  NOT JUDGED  ${name}`);
  lastCheck = Date.now();
  results[name] = { "not judged": why, saw: saw ?? null };
  unjudged.push(name);
};
// For showing what a page too slow to judge reads as: `--slow-own-page=N` slows the processor N times for the one
// page that is a whole world drawn by itself (the music visit's "controls/on the world's own page").
const SLOW_OWN_PAGE = Number(process.argv.find((a) => a.startsWith("--slow-own-page="))?.split("=")[1] ?? 0);
// Said as it goes, apart from the result (which is printed whole at the end): a log that simply ends was cut off.
const note = (text) => process.stderr.write(`${text}\n`);
/** With `--times`, each check is said as it is made, with how long it was since the one before: where the time goes. */
const TIMES = process.argv.includes("--times");
let lastCheck = Date.now();
/** With `--times`, a step between two checks is said too, with how long it took: which press or wait the time is in. */
let lastLap = Date.now();
const lap = (what) => {
  if (TIMES) note(`        ${String(((Date.now() - lastLap) / 1000).toFixed(1)).padStart(6)} s  ${what}`);
  lastLap = Date.now();
};
const check = (name, ok, got) => {
  if (TIMES) note(`  ${String(((Date.now() - lastCheck) / 1000).toFixed(1)).padStart(6)} s  ${ok ? "ok" : "FAILED"}  ${name}`);
  lastCheck = Date.now();
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) {
    fail.push(name);
    failedAt.set(name, Date.now());
  }
};

// Chrome draws with this machine's graphics card, as a visitor's does. Left alone a scripted Chrome draws without
// one, and a world then manages a frame or two a second: everything else on its page waits behind those frames, a
// press by the scripting tool takes six seconds or more, and on a busy machine it can pass its limit and never be
// made. `--software` draws that way, which is a fair stand-in for a slow device and how two faults in the kit were
// first met; what they showed is now asked directly, in the `file` visit, however the pages are drawn.
const SOFTWARE = process.argv.includes("--software");
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(SOFTWARE ? [] : ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"])] });
// What in fact drew the pages, asked of the browser: a machine with no card to use draws without one whatever is asked.
{
  const probe = await browser.newPage();
  results["what drew the pages"] = await probe
    .evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "no WebGL at all";
    })
    .catch((e) => `not known: ${String(e).slice(0, 80)}`);
  await probe.close();
  // Chrome falls back to drawing without the card and doesn't say so. Said here, plainly, and not failed for: the
  // run is then a slower one, as with `--software`, and its times are not the card's.
  const without = /swiftshader|llvmpipe|software|softpipe/i.test(results["what drew the pages"]);
  results["drawn without the graphics card"] = SOFTWARE ? "yes, as asked (--software)" : without ? "YES, THOUGH THE CARD WAS ASKED FOR: this machine gave Chrome none" : "no";
  note(`drawn by: ${results["what drew the pages"]}`);
  if (SOFTWARE) note("drawn without the graphics card, as asked (--software)");
  else if (without) note("NOT DRAWN WITH THE GRAPHICS CARD, though it was asked for: this machine gave Chrome none. The run goes on, slower, as with --software.");
}

// What every visit is served by: these sites and no others, with every WebSocket answered here. What was asked for
// is kept, to be listed.
const fetched = [];
const refused = new Set();
const sockets = new Set();
/**
 * Every address answered here. `answerSockets: false` leaves the pages' WebSockets unanswered, for a visit about presses:
 * any `routeWebSocket` makes the page that opened the socket count as pressed, with no input at all (trials/README),
 * and the room opens its relays as a world arrives (0c1e2d81). The seal keeps them off the network.
 */
const serve = async (ctx, { answerSockets = true, client = CLIENT } = {}) => {
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === client) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : url.pathname === "/home.html" ? fulfill(route, { status: 200, contentType: TYPES[".html"], body: said("home") }) : fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage });
    if (url.origin === STUCK) return fulfill(route, { status: 200, contentType: TYPES[".html"], body: said("a world that is stuck") });
    // As a page whose code never came: it loads, and says nothing.
    if (url.origin === PLAIN && url.pathname === "/silent") return fulfill(route, { status: 200, contentType: TYPES[".html"], body: "<!doctype html><title>silent</title><p>nothing came" });
    if (url.origin === PLAIN) return fulfill(route, { status: 200, contentType: TYPES[".html"], body: said("a page that doesn't speak the words") });
    // "The next world", where a visit needs one: the same build under another site's name.
    if (url.origin === WORLD || url.origin === "https://grove.test") {
      fetched.push(url.pathname);
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })(url.pathname), body: readFileSync(on) });
    }
    refused.add(url.origin);
    return route.abort();
  });
  if (!answerSockets) return;
  // No relay is reached: every WebSocket is answered here, with nothing, and its address kept to be listed.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    sockets.add(new URL(ws.url()).host);
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    });
  });
};

/**
 * One press with the mouse on something in a menu, as a person makes it: where the thing is, once it has stopped
 * moving and is what the mouse would land on. Its place is read, read again a moment later, and pressed when the
 * two agree: pressed once. A thing out of sight is scrolled to. It answers when the press was made, or 0 where it
 * never could be: a press that wasn't made must never pass for one that did nothing.
 *
 * A line said for a moment never lies over anything that can be pressed (it has a strip of the sheet's own). If
 * one is ever found over the thing this wants, that is counted, and the run fails for it by name at its end.
 */
const linesOver = [];
const pressWhenOnTop = async (page, thing, ms = 20000) => {
  let last = null;
  for (const end = Date.now() + ms; Date.now() < end; ) {
    const now = await thing
      .evaluate((el) => {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const top = r.width && r.height ? el.getRootNode().elementFromPoint(x, y) : null;
        const hit = !!top && (top === el || el.contains(top));
        // A row down a long list may be scrolled out of sight, and its place then falls on whatever is below the
        // list (the strip a said line is in). That is not a line lying over it: it is a row to scroll to, as a
        // person would. Only a thing whose middle is within what can be seen of its list can be lain over.
        const list = el.closest(".rows, .tabs")?.getBoundingClientRect();
        const inSight = !list || (x > list.left && x < list.right && y > list.top && y < list.bottom);
        const line = !hit && inSight && top?.closest?.(".say") ? `"${top.closest(".say").textContent.slice(0, 60)}" over "${el.textContent.trim().slice(0, 40)}"` : "";
        if (!hit && !line) el.scrollIntoView({ block: "nearest", inline: "nearest" });
        return { x, y, hit, line };
      }, null, { timeout: 4000 })
      .catch(() => null);
    if (now?.line && !linesOver.includes(now.line)) linesOver.push(now.line);
    if (now?.hit && last?.hit && now.x === last.x && now.y === last.y) {
      await page.mouse.click(now.x, now.y);
      return Date.now();
    }
    last = now;
    await page.waitForTimeout(150);
  }
  return 0;
};

// Each visit is a fresh browser context, and stands alone: it can be run without the others.
const VISITS = {};

// ---- main: one menu, the client's, over the Gallery; the keys, the rows, the tabs both fill, Home.
VISITS.main = async () => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: CLIENT });
  await serve(ctx);
  const page = await ctx.newPage();
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${CLIENT}/?home=${encodeURIComponent(`${CLIENT}/home.html`)}`, { timeout: 60000 });
  const world = () => page.frames().find((f) => f.url().startsWith(WORLD));
  const inFrame = () => page.frames().find((f) => f !== page.mainFrame());
  const hud = page.locator("nswp-hud");
  // A real mouse at the middle of something (`pressWhenOnTop`, above). The sheet slides up as it opens, and a press
  // sent to where a row was a moment ago lands outside the sheet, which closes the menu and presses nothing; and a
  // row may be gone for a moment while the menu is drawn again. Both are waited out.
  const press = async (locator) => {
    if (!(await pressWhenOnTop(page, locator))) throw new Error(`nothing there to press in 20 s: ${String(locator).slice(0, 120)}`);
  };
  const client = (fn, arg) => page.evaluate(fn, arg);

  // ---- One menu, the client's, over the Gallery.
  check("the menu is there before the world is", await until(() => client(() => document.querySelectorAll("nswp-hud").length === 1)));
  await until(() => world()?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await until(() => client(() => window.__client.below.world?.sections.length > 0));
  check("the client's menu is headed by the world's name and the address the browser gave", await client(() => { const v = window.__client.below.port.view(); return v.title === "The Gallery" && v.address === "gallery.test"; }), await client(() => { const v = window.__client.below.port.view(); return [v.title, v.address]; }));
  check("there is one menu, and it is the client's: the world drew none", (await world().evaluate(() => document.querySelectorAll("nswp-hud").length)) === 0 && (await client(() => document.querySelectorAll("nswp-hud").length)) === 1);
  check("the world never fetched the menu", !fetched.some((p) => /\/chunks\/menu-.*\.js$/.test(p)), fetched.filter((p) => p.includes("menu")));
  const tabs = await client(() => window.__client.below.port.view().sections.map((s) => s.id));
  check("the menu has the client's own tabs and the world's", ["travel", "room", "look"].every((t) => tabs.includes(t)), tabs);
  results["the tabs, as drawn"] = tabs;

  // Three rows of the world's own, added through its test hook: a plain one, one typed into, one that copies.
  await world().evaluate(() => {
    window.__got = [];
    let keys = 0;
    addEventListener("keydown", () => (window.__keys = ++keys), true);
    window.__keys = 0;
    const c = window.__nswpTest.controls;
    c.add({ id: "trial-plain", section: "room", label: "A row of the world's", hotbar: true, short: "Trial", act: () => void window.__got.push(["plain"]) });
    // In the keeper's tab: a row typed into may stand only there and in a world's own tabs.
    c.add({ id: "trial-field", section: "guests", kind: "field", label: "Add someone by key", act: (typed) => void window.__got.push(["field", typed]) });
    c.add({ id: "trial-copy", section: "room", kind: "copy", copy: "npub1trialkey", label: "Copy the room's key", act: () => void window.__got.push(["copy"]) });
  });
  await until(() => client(() => window.__client.below.port.view().hotbar.some((i) => i.id === "world:trial-plain")));
  await page.screenshot({ path: join(SHOTS, "menu-client-1-bar.png") });

  // ---- Who has the keys (section 17.2), with the sheet down.
  await page.mouse.click(550, 300);
  await page.mouse.wheel(0, -100);
  check("a wheel step in the world highlights a key in the client without executing it",
    await until(() => client(() => document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".hotbar .key[aria-current=true]").length === 1)) &&
      await world().evaluate(() => window.__got.length === 0));
  await page.keyboard.press("KeyW");
  const keysBefore = await until(() => world().evaluate(() => window.__keys > 0 && window.__keys));
  check("a key pressed on the world reaches the world", keysBefore > 0, keysBefore);
  await press(hud.getByRole("button", { name: /A row of the world.s/ }).first());
  check("a press on a bar key of the world's reaches the world as a word", await until(() => world().evaluate(() => window.__got.some((g) => g[0] === "plain"))), await world().evaluate(() => window.__got));
  await page.waitForTimeout(300);
  check("after a press on the client's bar, the frame has the keys again", await client(() => document.activeElement?.tagName === "IFRAME"), await client(() => document.activeElement?.tagName));
  await page.keyboard.press("KeyW");
  check("and the world goes on hearing keys with no press on the view", await until(() => world().evaluate((n) => window.__keys > n, keysBefore)), [keysBefore, await world().evaluate(() => window.__keys)]);

  // ---- The summons, pressed with the world holding the keys, brings the client's menu up.
  await page.keyboard.press("Backquote");
  check("the summons in the world brings the client's menu up", await until(() => client(() => window.__client.menu.open === true)));
  check("the world is told the menu is up", await until(() => world().evaluate(() => window.__nswpTest.hud.open === true)));
  check("with the menu up the client has the keys", await client(() => document.activeElement?.tagName !== "IFRAME"), await client(() => document.activeElement?.tagName));
  await client(() => window.__client.menu.setOpen(true, "guests"));
  const box = hud.getByRole("textbox", { name: "Add someone by key" });
  await until(() => box.isVisible());
  check("a row typed into says it goes to the world, by the world's name", ((await hud.locator(".field .to").textContent()) ?? "") === "What you type here goes to The Gallery.", await hud.locator(".field .to").textContent());

  // ---- Typed in the client's box: the world hears no key, and gets the text only at the press.
  const keysAt = await world().evaluate(() => window.__keys);
  await press(box);
  await page.keyboard.type("npub1 typed above", { delay: 30 });
  await page.waitForTimeout(400);
  check("nothing typed into the menu is heard by the world", (await world().evaluate(() => window.__keys)) === keysAt, [keysAt, await world().evaluate(() => window.__keys)]);
  check("nothing typed reaches the world before the press", !(await world().evaluate(() => window.__got.some((g) => g[0] === "field"))));
  await page.screenshot({ path: join(SHOTS, "menu-client-2-typed.png") });
  await page.keyboard.press("Enter");
  check("at the press the world's row is given what was typed", await until(() => world().evaluate(() => JSON.stringify(window.__got.find((g) => g[0] === "field")) === JSON.stringify(["field", "npub1 typed above"]))), await world().evaluate(() => window.__got));

  // ---- A row that copies is copied by the client, at the press on the client's page.
  await client(() => window.__client.menu.setOpen(true, "room"));
  await until(() => hud.getByRole("button", { name: "Copy the room's key" }).isVisible());
  await press(hud.getByRole("button", { name: "Copy the room's key" }));
  check("a row that copies is copied by the client's page", await until(() => client(() => navigator.clipboard.readText().then((t) => t === "npub1trialkey"))), await client(() => navigator.clipboard.readText().catch((e) => String(e))));
  check("and the world is told of the press", await until(() => world().evaluate(() => window.__got.some((g) => g[0] === "copy"))));

  // ---- A setting changed in the client's menu reaches the world.
  await client(() => window.__client.controls.setTheme({ scale: 1.3 }, true));
  check("a setting changed in the client's menu is the world's at once", await until(() => world().evaluate(() => window.__nswpTest.controls.theme.scale === 1.3)));

  // ---- The rows that change a setting the visitor carries are the client's own, inside the tabs the world fills.
  const SWITCHES = ["people-pictures", "people-models", "room-chat-show", "fov"];
  const worldSays = await client(() => window.__client.below.world.sections.flatMap((s) => s.rows.map((r) => r.id)));
  check("the world leaves the visitor's switches out of what it describes", !worldSays.some((id) => SWITCHES.includes(id)), worldSays);
  const inTabs = await client(() => Object.fromEntries(window.__client.below.port.view().sections.map((s) => [s.id, s.items.map((i) => i.id)])));
  check("the client draws them itself, first in the world's People and Room", inTabs.people?.[0] === "people-pictures" && inTabs.room?.[0] === "room-chat-show", { people: inTabs.people, room: inTabs.room });
  results["the client's own rows in the world's tabs"] = Object.fromEntries(Object.entries(inTabs).map(([tab, ids]) => [tab, ids.filter((id) => !id.startsWith("world:"))]).filter(([, ids]) => ids.length));
  await client(() => window.__client.menu.setOpen(true, "people"));
  const pictures = hud.getByRole("button", { name: /Profile pictures: on/ });
  await until(() => pictures.isVisible());
  await press(pictures);
  const offInWorld = () => world().evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "people")?.items.find((i) => i.id === "people-pictures")?.on === false);
  check("people's pictures turned off in the client's menu are off in the world at once", await until(offInWorld));
  check("and the client's row says so", await until(() => hud.getByRole("button", { name: /Profile pictures: off/ }).isVisible()));
  await page.screenshot({ path: join(SHOTS, "menu-client-4-switches.png") });

  // ("Load people's files from anywhere", the world's own row the client never said, is gone since 832a0e31: an
  // item's files come from where its maker keeps them, and "Only load files from hosts I use" travels, as a client's.)

  // ---- A world's part of a tab both fill is under the world's name, below the client's own.
  check("in People, the world's rows stand under the world's name, below the client's own switches", await until(() => client(() => {
    const kids = [...document.querySelector("nswp-hud").shadowRoot.querySelector(".rows").children];
    const name = kids.findIndex((k) => k.classList.contains("from") && k.textContent === "The Gallery");
    const own = kids.findIndex((k) => /Profile pictures/.test(k.textContent));
    return own !== -1 && name > own && kids.length > name + 1;
  })));

  // ---- Sound and Help: tabs both fill.
  const both = await client(() => {
    const view = window.__client.below.port.view();
    const tab = (id) => view.sections.find((s) => s.id === id);
    return {
      sound: tab("sound")?.items.map((i) => [i.id, i.from ?? null]),
      help: { note: tab("help")?.note, said: tab("help")?.said ?? null, rows: tab("help")?.items.map((i) => [i.id, i.from ?? null]) },
      hum: window.__client.below.world.state.hum,
    };
  });
  results["sound and help, as the client's menu has them"] = both;
  const ownSound = both.sound?.filter(([, from]) => !from).map(([id]) => id) ?? [];
  const worldSound = both.sound?.filter(([, from]) => from).map(([id]) => id) ?? [];
  check("Sound has the client's own volumes and music first", ["sound-all", "sound-effects", "sound-music", "sound-voices", "juke-add"].every((id) => ownSound.includes(id)) && both.sound.findIndex(([, from]) => from) === (worldSound.length ? ownSound.length : -1), both.sound);
  // The piece the place is playing, and the room's own switch for hearing music other people share.
  check("and of the world's, only what is the world's: never a volume or the visitor's music", worldSound.every((id) => ["world:sound-piece", "world:sound-hear"].includes(id)), worldSound);
  check("the switch for the room's hum is the client's, shown where the world says it has one", ownSound.includes("sound-hum") === (both.hum === true), { hum: both.hum, ownSound });
  check("Help has the client's own words on how to move as its own", /Drag to look around/.test(both.help.note ?? "") && /This menu is the same in every world\. Home always takes you home, whatever a world does\./.test(both.help.note ?? ""), both.help.note);
  check("and the world's sentence about itself after them, under the world's name", both.help.said?.from === "The Gallery" && both.help.said.note.length > 0 && !/Drag to look around/.test(both.help.said.note), both.help.said);
  await client(() => window.__client.menu.setOpen(true, "help"));
  check("the menu draws the world's words apart, with the world's name before them", await until(() => client(() => {
    const root = document.querySelector("nswp-hud").shadowRoot;
    const own = root.querySelector(".note:not(.said)");
    const said = root.querySelector(".note.said");
    return !!own && !!said && !said.hidden && said.querySelector("b")?.textContent === "The Gallery" && (own.compareDocumentPosition(said) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  })));
  await page.screenshot({ path: join(SHOTS, "menu-client-7-help.png") });

  // ---- Moving is a tab both fill: how the visitor moves is the client's to switch, and the world moves them so.
  const moving = await client(() => window.__client.below.port.view().sections.find((s) => s.id === "moving")?.items.map((i) => [i.id, i.from ?? null, i.label]) ?? []);
  results["moving, as the client's menu has it"] = moving;
  const ownMoving = moving.filter(([, from]) => !from).map(([id]) => id);
  const worldMoving = moving.filter(([, from]) => from).map(([id]) => id);
  check("Moving has the client's own switches first: how they move at a desk, and how fast they look", ownMoving.includes("fps") && ownMoving.includes("look-speed") && (worldMoving.length === 0 || moving.findIndex(([, from]) => from) === ownMoving.length), moving);
  check("and of the world's, only what the world does for them: never how they move", worldMoving.every((id) => id === "world:jump"), worldMoving);
  const worldsWay = () => world().evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "moving")?.items.find((i) => i.id === "fps")?.label);
  check("the world moves them the intense way to begin with", (await worldsWay()) === "Desk controls: intense", await worldsWay());
  await client(() => window.__client.menu.setOpen(true, "moving"));
  const switchFrom = async (way) => {
    const desk = hud.getByRole("button", { name: `Desk controls: ${way}` });
    await until(() => desk.isVisible());
    await press(desk);
  };
  await switchFrom("intense");
  check("switched to casual in the client's menu, the world moves them the casual way at once", await until(async () => (await worldsWay()) === "Desk controls: casual"), await worldsWay());
  await switchFrom("casual");
  check("and back to intense", await until(async () => (await worldsWay()) === "Desk controls: intense"), await worldsWay());
  // The rest of this visit is in the casual way: the intense way takes the pointer at a press on the view.
  await switchFrom("intense");
  await until(async () => (await worldsWay()) === "Desk controls: casual");

  // ---- One sound for one press: the client's page makes the menu's own sounds, and the world doesn't make them too.
  await client(() => { window.__cues = []; const s = window.__client.sounds; const play = s.play.bind(s); s.play = (cue, from) => { window.__cues.push(cue); return play(cue, from); }; });
  await world().evaluate(() => { window.__cues = []; const s = window.__nswpTest.sounds; const play = s.play.bind(s); s.play = (cue, from) => { window.__cues.push(cue); return play(cue, from); }; });
  await client(() => window.__client.menu.setOpen(true, "room"));
  await until(() => hud.getByRole("button", { name: "A row of the world's" }).first().isVisible());
  await press(hud.getByRole("button", { name: "A row of the world's" }).first());
  await until(() => world().evaluate(() => window.__got.filter((g) => g[0] === "plain").length >= 2));
  await page.waitForTimeout(400);
  const cues = { client: await client(() => window.__cues), world: await world().evaluate(() => window.__cues) };
  check("a press on a world's row is heard once, from the client's page", cues.client.filter((c) => c === "press").length === 1 && !cues.world.includes("press"), cues);
  check("and the menu coming up is heard from the client's page, not the world's", !cues.world.some((c) => c === "menuOpen" || c === "menuClose"), cues);

  // ---- You is the client's own: the world says where signing in stands as a fact, and the words are the menu's.
  // The Gallery names a sign-in address, which this trial refuses. Until the kit has waited on it the fact is "none"
  // (nothing to press yet); then it is "unanswered". Which of the two a run met used to depend on how fast the
  // machine was, and the press below was only tried in the second. So the fact is waited for.
  check("the world's fact for signing in becomes one that can be pressed, once its sign-in address has not answered", await until(() => client(() => window.__client.below.world.state.signIn !== "none"), 40000), await client(() => window.__client.below.world.state.signIn));
  const signing = await client(() => {
    const row = window.__client.below.port.view().sections.find((s) => s.id === "you")?.items.find((i) => i.id === "world-sign-in");
    return { fact: window.__client.below.world.state.signIn, named: window.__client.below.world.state.named, row: row ? [row.label, row.from ?? null] : null, worldsRowsInYou: (window.__client.below.world.sections.find((s) => s.id === "you")?.rows ?? []).length };
  });
  results["signing in, as the world says it and the client words it"] = signing;
  const WORDS = { ready: "Sign in to The Gallery", asking: "Asking your sign-in address…", unanswered: "Your sign-in address didn't answer. Press to try again." };
  check("the world says where signing in stands as one of four facts, and puts no row in You", ["none", "ready", "asking", "unanswered"].includes(signing.fact) && signing.worldsRowsInYou === 0, signing);
  check("the client words its own row from that fact", signing.fact !== "none" && signing.row?.[0] === WORDS[signing.fact] && signing.row[1] === null, signing);
  {
    await client(() => window.__client.menu.setOpen(true, "you"));
    const signIn = hud.getByRole("button", { name: WORDS[signing.fact] ?? "no such row" });
    await until(() => signIn.isVisible(), 5000);
    if (await signIn.isVisible()) await press(signIn);
    check("pressing it asks the client to open its sign-in, and says nothing to the world", await until(() => client(() => window.__client.asked.length === 1), 5000));
  }

  // ---- A picture of the world's crosses as a bitmap, and the client draws it.
  await world().evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const g = canvas.getContext("2d");
    g.fillStyle = "#c02010";
    g.fillRect(0, 0, 512, 512);
    window.__nswpTest.controls.add({ id: "trial-tile", section: "camera", kind: "tile", label: "A photo (trial)", picture: () => canvas, act: () => {} });
  });
  await client(() => window.__client.menu.setOpen(true, "camera"));
  const tileAbove = () => client(() => {
    const picture = window.__client.below.port.view().sections.find((s) => s.id === "camera")?.items.find((i) => i.id === "world:trial-tile")?.picture?.();
    return picture instanceof ImageBitmap ? [picture.width, picture.height] : null;
  });
  const sizeAbove = await until(tileAbove);
  check("a tile's picture crosses to the client as a bitmap, no bigger than the limit", JSON.stringify(sizeAbove) === "[256,256]", sizeAbove);
  check("and the client's menu draws it", await until(() => client(() => {
    // A world's tile is named as the world's (e1b55f41): "A photo (trial), from The Gallery".
    const canvas = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".tile")].find((t) => t.getAttribute("aria-label")?.startsWith("A photo (trial)"))?.querySelector("canvas");
    if (!canvas) return false;
    const [r, g, b] = canvas.getContext("2d").getImageData(96, 96, 1, 1).data;
    return r > 150 && g < 80 && b < 80;
  })));
  await page.screenshot({ path: join(SHOTS, "menu-client-5-picture.png") });

  // ---- The menu goes: the world is told, and has the keys.
  await page.keyboard.press("Escape");
  check("Escape puts the client's menu away", await until(() => client(() => window.__client.menu.open === false)));
  check("the world is told it went", await until(() => world().evaluate(() => window.__nswpTest.hud.open === false)));
  check("and the frame has the keys again", await until(() => client(() => document.activeElement?.tagName === "IFRAME")));

  // ---- The keys at the sheet's closing, with the menu brought up as a visitor brings it up: by a press on the
  // client's own Menu mark. (Above, it was brought up by this script, with the frame holding the keys, and the keys
  // went back to the frame. A real client found what that hid: brought up from the mark, the menu gave the keys to
  // the frame as it closed and took them back to the mark two milliseconds later, and the visitor could not walk
  // until they pressed on the view.) So each is looked at a moment after, not at once, and a key is then pressed.
  const mark = hud.locator("button.menu");
  const keysNow = () => world().evaluate(() => window.__keys);
  const stillTheWorlds = async () => {
    await page.waitForTimeout(600);
    const at = await client(() => document.activeElement?.tagName);
    const before = await keysNow();
    await page.keyboard.press("KeyW");
    const heard = await until(async () => (await keysNow()) > before, 3000);
    return { at, heard: !!heard };
  };
  await press(mark);
  await until(() => client(() => window.__client.menu.open === true));
  await page.waitForTimeout(500);
  const heldUp = await keysNow();
  await page.keyboard.press("KeyW");
  await page.waitForTimeout(300);
  check("with the menu up, brought up from its mark, the world hears no key", (await keysNow()) === heldUp, [heldUp, await keysNow()]);
  await page.keyboard.press("Escape");
  await until(() => client(() => window.__client.menu.open === false));
  let after = await stillTheWorlds();
  check("closed by Escape: a moment later the keys are still the world's, and a key walks", after.at === "IFRAME" && after.heard, after);
  await press(mark);
  await until(() => client(() => window.__client.menu.open === true));
  await page.waitForTimeout(500);
  await press(hud.getByRole("button", { name: "Close", exact: true }));
  await until(() => client(() => window.__client.menu.open === false));
  after = await stillTheWorlds();
  check("closed by its own Close: the same", after.at === "IFRAME" && after.heard, after);
  await press(mark);
  await until(() => client(() => window.__client.menu.open === true));
  await page.waitForTimeout(500);
  await press(mark);
  await until(() => client(() => window.__client.menu.open === false));
  after = await stillTheWorlds();
  check("closed by a second press on the mark: the same", after.at === "IFRAME" && after.heard, after);

  // ---- A press outside the sheet closes the menu, and is nothing else. Without it the press went to the frame:
  // the menu stayed up and the world heard keys with it up.
  await press(mark);
  await until(() => client(() => window.__client.menu.open === true));
  await page.waitForTimeout(500);
  await world().evaluate(() => { window.__pressed = []; for (const type of ["pointerdown", "pointerup", "click"]) addEventListener(type, () => window.__pressed.push(type), true); });
  const sheetAt = await hud.locator("section.sheet").boundingBox();
  check("the press is outside the sheet: to its left, over the world", !!sheetAt && sheetAt.x > 80, sheetAt);
  await page.mouse.click(40, 300);
  check("a press outside the sheet closes the client's menu", await until(() => client(() => window.__client.menu.open === false), 3000));
  check("and the world is told it went", await until(() => world().evaluate(() => window.__nswpTest.hud.open === false), 3000));
  check("it is nothing else: no part of the press reached the world", JSON.stringify(await world().evaluate(() => window.__pressed)) === "[]", await world().evaluate(() => window.__pressed));
  after = await stillTheWorlds();
  check("and a moment later the keys are the world's, and a key walks", after.at === "IFRAME" && after.heard, after);
  await page.mouse.click(40, 300);
  check("with the menu down, the same press is the world's again", await until(() => world().evaluate(() => window.__pressed.includes("pointerdown")), 3000), await world().evaluate(() => window.__pressed));

  // ---- Nothing of the visitor's own tabs was ever said down.
  results["refused, as everything but these sites is"] = [...refused];
  results["relays asked for, and answered here with nothing"] = [...sockets];

  // ---- The chat's pane: the world's own until a client runs chat itself (section 15, "The chat's pane").
  // Since the room is joined on arrival (0c1e2d81), only a visitor who arrives unseen has nothing to write to: tried
  // in a page of its own, arriving so. (Here, the world has its room already, and with it the chat's pane.)
  {
    const quiet = await ctx.newPage();
    const from = fetched.length;
    await quiet.goto(`${CLIENT}/?unseen=1`, { timeout: 60000 });
    const quietWorld = () => quiet.frames().find((f) => f.url().startsWith(WORLD));
    await until(() => quietWorld()?.evaluate(() => window.__nswpTest?.state?.ready === true));
    await quiet.waitForTimeout(1500);
    check("a world with nothing to write to (arrived unseen) draws nothing at all, and hasn't fetched the menu", (await quietWorld().evaluate(() => document.querySelectorAll("nswp-hud").length)) === 0 && !fetched.slice(from).some((p) => /\/chunks\/menu-.*\.js$/.test(p)));
    await quiet.close();
  }
  // A stand-in for joining a room: somewhere to write, and a row of the world's that opens the chat.
  await world().evaluate(() => {
    window.__chatSent = [];
    const c = window.__nswpTest.controls;
    c.chat.attach((text) => void window.__chatSent.push(text), { title: "Room chat" });
    c.add({ id: "trial-chat", section: "room", label: "Chat (trial)", act: () => c.signal("toggle:chat") });
  });
  check("once there is a room to write to, the world draws the chat's pane itself", await until(() => world().evaluate(() => window.__nswpTest.chatPane() === true && document.querySelectorAll("nswp-hud.chat-only").length === 1)));
  const shownInWorld = await world().evaluate(() => {
    const root = document.querySelector("nswp-hud").shadowRoot;
    return [".low", ".menu", ".quiet", ".sheet", ".id", ".says", ".full"].filter((sel) => { const el = root.querySelector(sel); return el && getComputedStyle(el).display !== "none"; });
  });
  check("and nothing else of a menu: no bar, no mark, no sheet", shownInWorld.length === 0, shownInWorld);
  check("the pane says whose it is, at its head: the world's name", (await world().evaluate(() => document.querySelector("nswp-hud").shadowRoot.querySelector(".chat .whose")?.textContent)) === "The Gallery", await world().evaluate(() => document.querySelector("nswp-hud").shadowRoot.querySelector(".chat .whose")?.textContent));
  check("there is still one menu, the client's", (await client(() => document.querySelectorAll("nswp-hud:not(.chat-only)").length)) === 1);
  // Opened from the row the world described, pressed in the client's menu while it is up.
  await client(() => window.__client.menu.setOpen(true, "room"));
  await until(() => hud.getByRole("button", { name: "Chat (trial)" }).isVisible());
  await press(hud.getByRole("button", { name: "Chat (trial)" }));
  check("the row the world described opens the chat's pane in the world", await until(() => world().evaluate(() => document.querySelector("nswp-hud").shadowRoot.querySelector(".chat")?.getAttribute("data-state") === "open")));
  check("the client's menu goes as the chat comes up: one thing at a time", await until(() => client(() => window.__client.menu.open === false)));
  check("and the frame has the keys, to write with", await until(() => client(() => document.activeElement?.tagName === "IFRAME")));
  // The world puts the keys in its box once its page is handed them, which is a moment later, and on a page that
  // draws slowly a longer one. Waited for by asking the box, not by a fixed time: typed too soon, the words go to
  // the world's view and not into the box. (That happened here, drawn without a graphics card, at a fixed 300 ms.)
  check("and the world's box to write in has them", await until(() => world().evaluate(() => { const at = document.querySelector("nswp-hud").shadowRoot.activeElement; return !!at && (at.tagName === "INPUT" || at.tagName === "TEXTAREA"); }), 20000), await world().evaluate(() => { const at = document.querySelector("nswp-hud").shadowRoot.activeElement; return at ? `${at.tagName}.${at.className}` : "nothing in the menu has them"; }));
  await page.keyboard.type("hello room", { delay: 30 });
  await page.keyboard.press("Enter");
  check("what is written in the pane is said by the world, to its room", await until(() => world().evaluate(() => JSON.stringify(window.__chatSent) === JSON.stringify(["hello room"]))), await world().evaluate(() => window.__chatSent));
  await page.screenshot({ path: join(SHOTS, "menu-client-3-chat.png") });
  await page.keyboard.press("Escape");
  check("Escape puts the chat's pane away", await until(() => world().evaluate(() => document.querySelector("nswp-hud").shadowRoot.querySelector(".chat")?.getAttribute("data-state") !== "open")));

  // ---- A page that doesn't speak the words: the client draws no menu over it, and the Gallery's tabs are gone.
  await client((to) => (document.getElementById("view").src = to), `${PLAIN}/`);
  check("a description is gone when the frame loads another page", await until(() => client(() => window.__client.below.world === null && window.__client.below.port.view().title !== "The Gallery")));
  check("over a page that doesn't speak the words the client draws no menu", await until(() => client(() => document.querySelector("nswp-hud").hidden === true)));

  // ---- Home as a guarantee: a world that says it speaks the words and then answers nothing.
  await client((to) => (document.getElementById("view").src = to), `${STUCK}/`);
  await until(() => client(() => window.__client.below.speaks === true));
  // Its own tabs, and none of a world's: the switches for people's pictures and for chat stand only where a world
  // fills People and Room.
  check("the menu is back over a page that speaks the words, with only the client's own tabs", await client(() => document.querySelector("nswp-hud").hidden === false && window.__client.below.port.view().sections.every((s) => ["travel", "look", "moving", "view", "sound", "help"].includes(s.id))), await client(() => window.__client.below.port.view().sections.map((s) => s.id)));
  const saidHome = [];
  await client(() => { window.__said = []; window.__client.below.port.onSay((t) => window.__said.push(t)); });
  const startedAt = Date.now();
  await press(hud.getByRole("button", { name: "Home" }).first());
  const homeAt = await until(() => Promise.resolve(inFrame()?.url().startsWith(`${CLIENT}/home.html`) ? Date.now() : null), 5000);
  check("Home takes the visitor home though the world never answers", !!homeAt, inFrame()?.url());
  results["how long Home took with a world that never answers, in ms"] = homeAt ? homeAt - startedAt : null;
  check("within a second and a bit", !!homeAt && homeAt - startedAt < 2500, homeAt && homeAt - startedAt);
  check("and says what was in hand was left behind", (await client(() => window.__said)).some((t) => /left behind/.test(t)), await client(() => window.__said));
  void saidHome;
  await ctx.close();
};

// ---- "Enter VR" in the client's menu, then "Launch" in the world (the owner, 2026-11-23: two presses, each with
// its own name). A fresh visit, with a made-up headset in the world's page (iwer): it starts a session whenever
// asked, so what is tried is the kit's own rule, which asks the browser whether the press was in this page.
// Nothing is run inside the world's page before the press on the client's menu: a scripted call into a page
// counts there as a press (trials/README.md), and this is about exactly that.
VISITS.launch = async () => {
  {
    const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
    const ctx2 = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    // In the next world, what its client first says to it is kept by the page, to be read here.
    await ctx2.addInitScript(`if (location.origin === "https://grove.test") addEventListener("message", (e) => { if (e.data && e.data.nswp === "menu" && e.data.has === true) window.__has = e.data.settings; });`);
    await ctx2.addInitScript(`if (location.origin === ${JSON.stringify(WORLD)}) { ${IWER}; new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }).installRuntime({ forceInstall: true }); }`);
    // The world's page says for itself, as the word reaches it, whether its browser counted it as pressed. It is
    // said on its console and read from outside, because **nothing may be run inside the world's page until the
    // world has heard the word**: a scripted call into a page counts there as a press, and a world that has been
    // pressed starts the session at once. This script used to read the world's page straight after the press above,
    // and on a busy machine the reading got there before the word: the world then went straight in, and two checks
    // failed by this script's own hand. (Made to happen on demand, by running something there just before the press.)
    // Nor are the world's sockets answered in this visit: an answered socket presses its page too (`serve`).
    await ctx2.addInitScript(`if (location.origin === ${JSON.stringify(WORLD)}) addEventListener("message", (e) => { if (e.data && e.data.nswp === "menu" && e.data.press === "vr") console.log("NSWP-TRIAL heard-vr " + JSON.stringify({ pressedHere: navigator.userActivation ? navigator.userActivation.isActive : null })); }, true);`);
    await serve(ctx2, { answerSockets: false });
    const page2 = await ctx2.newPage();
    const heardVr = [];
    page2.on("console", (m) => { const t = m.text(); if (t.startsWith("NSWP-TRIAL heard-vr ")) heardVr.push(JSON.parse(t.slice(20))); });
    const until2 = async (ask, ms = 30000) => {
      const end = Date.now() + ms;
      for (;;) {
        const got = await Promise.resolve().then(ask).catch(() => null);
        if (got || Date.now() > end) return got;
        await page2.waitForTimeout(100);
      }
    };
    await page2.goto(`${CLIENT}/?home=${encodeURIComponent(`${CLIENT}/home.html`)}`, { timeout: 60000 });
    const hud2 = page2.locator("nswp-hud");
    // Read from the client's page only: the world says it can start a headset session, and describes the row.
    const described = await until2(() => page2.evaluate(() => {
      const w = window.__client.below.world;
      const row = w?.sections.find((s) => s.id === "view")?.rows.find((r) => r.id === "vr");
      return row && w.state.headset.supported ? { label: row.label, bar: row.bar === true, presenting: w.state.headset.presenting } : null;
    }), 60000);
    check("launch/the world says it can start a headset session, and its row says Enter VR", described?.label === "Enter VR" && described.presenting === false, described);
    // Left a while with nothing pressed anywhere, so that no earlier press could count for the world.
    await page2.waitForTimeout(6000);
    const key = hud2.getByRole("button", { name: /Enter VR/ }).first();
    // Pressed where the key is once it has stopped moving (the bar is laid out again as the world says more), with
    // nothing run in any page for it: its place is read twice from the client's page, and the mouse sent there.
    let box = await key.boundingBox();
    for (let i = 0; box && i < 40; i++) {
      await page2.waitForTimeout(150);
      const now = await key.boundingBox();
      if (now && now.x === box.x && now.y === box.y) break;
      box = now;
    }
    await page2.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    // Not a thing is asked of the world's page until it has said, itself, that the word reached it.
    const heard = await until2(() => heardVr[0] ?? null, 20000);
    check("launch/the press on Enter VR above reached the world, as a word", !!heard, heardVr);
    check("launch/and when it did, the world's own page had not been pressed: nothing but the word could start a session", heard?.pressedHere === false, heard);
    const world2 = () => page2.frames().find((f) => f.url().startsWith(WORLD));
    const launchShown = await until2(() => world2().evaluate(() => {
      const scrim = document.getElementById("nswp-enter");
      return scrim ? { button: document.getElementById("nswp-enter-vr")?.textContent, hint: document.getElementById("nswp-enter-hint")?.textContent, label: scrim.getAttribute("aria-label") } : null;
    }), 15000);
    check("launch/a press on Enter VR above brings the world's own press up, and it says Launch", launchShown?.button === "Launch", launchShown);
    results["launch/the world's screen, as shown"] = launchShown;
    check("launch/no session started from the press above", (await world2().evaluate(() => window.__nswpTest.state.xr)) !== "presenting", await world2().evaluate(() => window.__nswpTest.state.xr));
    await page2.screenshot({ path: join(SHOTS, "menu-client-6-launch.png") });
    // The second press, in the world's own page, with a real mouse on its view (clear of the client's bar and marks,
    // which are over the world at the bottom and the top).
    await page2.mouse.click(550, 320);
    check("launch/a press on the world's view starts the session", await until2(() => world2().evaluate(() => window.__nswpTest.state.xr === "presenting"), 20000), await world2().evaluate(() => window.__nswpTest.state.xr));
    check("launch/and the world says so upward", await until2(() => page2.evaluate(() => window.__client.below.world?.state.headset.presenting === true), 10000));
    check("launch/its screen has gone", (await world2().evaluate(() => !document.getElementById("nswp-enter"))) === true);

    // ---- What they change in the headset is theirs afterwards, and in the next world. Inside a headset only the
    // world can draw the console, so it is there that they change how they move. The world says a change back,
    // by name, and the client keeps it. The made-up headset has no hands to press with, so the row is pressed
    // through the world's own controls, as its in-headset console does.
    const before = await page2.evaluate(() => window.__client.settings());
    const rowsInHeadset = await world2().evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "moving")?.items.map((i) => i.id) ?? []);
    results["headset/the world's own rows for how they move, while in the headset"] = rowsInHeadset;
    check("headset/the client had no word on the fade before", before.fade === undefined, before);
    await world2().evaluate(() => window.__nswpTest.controls.run("move-fade"));
    const after = await until2(async () => { const now = await page2.evaluate(() => window.__client.settings()); return typeof now.fade === "boolean" ? now : null; }, 15000);
    check("headset/a change made in the headset is the client's afterwards", typeof after?.fade === "boolean", after);
    results["headset/the client's settings afterwards"] = after;
    // A world's report can never turn a privacy switch on, or say what they hold: tried with a forged one.
    await world2().evaluate(() => parent.postMessage({ nswp: "menu", settings: { filesAnywhere: true, holding: { item: "37303:" + "ab".repeat(32) + ":x" }, full: true, turn: 90 } }, "*"));
    const forged = await until2(async () => { const now = await page2.evaluate(() => window.__client.settings()); return now.turn === 90 ? now : null; }, 10000);
    check("headset/a report takes only comfort and layout: never a privacy switch, what is held, or the screen", !!forged && forged.filesAnywhere === undefined && forged.holding === undefined && forged.full === undefined, forged);
    // The next world: what its client first says to it carries the change.
    await page2.evaluate(() => (document.getElementById("view").src = "https://grove.test/"));
    const told = await until2(() => page2.frames().find((f) => f.url().startsWith("https://grove.test"))?.evaluate(() => window.__has ?? null), 60000);
    check("headset/and it reaches the next world, with the client's first word to it", !!told && told.fade === after?.fade && told.turn === 90 && told.filesAnywhere === undefined, told);
    await ctx2.close();
  }
};

// ---- BitLogin inside VR in a client (the orchestrator, 2026-12-01, on shape A). The world's signer is a stand-in
// for BitLogin's that says the visitor chose it (`state.vr`), answers the wallet and files, and puts a careful ask
// as a question. On a flat screen the client's menu is above: the world's Wallet and Files are the visitor's and are
// not sent up, and BitLogin's question is, first, and is answered there. In a made-up headset the world draws its
// own menu: Wallet, Files and the question are all in it, and each is used. The made-up headset has no hands, so in
// it a row is pressed through the world's own controls, as its menu in the headset does.
VISITS.vrway = async () => {
  const SIGN_IN = "https://bitlogin.network";
  const signerPage = `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(WORLD)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
const state = (id) => ({ t: "state", ...(id ? { id } : {}), unlocked: true, pubkey: "${"ab".repeat(32)}", name: "Ada", vr: ["wallet", "files", "buy", "post", "lists"] });
let n = 0;
const put = new Map();
addEventListener("message", (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  window.__asked?.(d.t, d.t === "confirmed" ? { yes: d.yes, after: put.has(d.confirm) ? performance.now() - put.get(d.confirm).at : null } : null);
  if (d.t === "state") return say(state(d.id));
  if (d.t === "walletState") return say({ t: "wallet-state", id: d.id, balance: 1200, mints: [{ mint: "https://mint.example", sats: 1200 }] });
  if (d.t === "walletReceive") return say({ t: "invoice", id: d.id, invoice: "lnbc1u1pjexampleinvoicefortrial", quote: "q1", sats: d.sats });
  if (d.t === "walletClaim") return say({ t: "wallet-state", id: d.id, balance: 1200, mints: [], claimed: false });
  if (d.t === "filesList") return say({ t: "files", id: d.id, files: [{ id: "f1", name: "notes.txt", size: 11, type: "text/plain", private: true, folder: "Notes" }] });
  if (d.t === "fileOpen") return say({ t: "file", id: d.id, name: "notes.txt", type: "text/plain", bytes: new TextEncoder().encode("hello world") });
  if (d.t === "file-save") {
    const confirm = (++n).toString(16).padStart(24, "0");
    put.set(confirm, { at: performance.now(), name: d.name, size: d.bytes?.length ?? 0 });
    return say({ t: "confirm", id: d.id, confirm, what: "save", name: d.name, size: d.bytes?.length ?? 0, private: true });
  }
  if (d.t === "confirmed") {
    const p = put.get(d.confirm);
    put.delete(d.confirm);
    if (!p || !d.yes) return say({ t: "refused", id: d.id, words: "Nothing was done." });
    return say({ t: "file-saved", id: d.id, name: p.name, size: p.size, private: true });
  }
  say({ t: "refused", id: d.id });
});
say({ t: "ready" });
say(state());
</script>`;
  const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
  const ctx2 = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx2.addInitScript(`if (location.origin === ${JSON.stringify(WORLD)}) { ${IWER}; new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }).installRuntime({ forceInstall: true }); }`);
  const asked = [];
  await ctx2.exposeFunction("__asked", (what, more) => void asked.push({ t: what, ...(more ?? {}) }));
  await serve(ctx2);
  // BitLogin's signer, stood in: routed after the rest, so it is this that answers its address.
  await ctx2.route(`${SIGN_IN}/**`, (route) => fulfill(route, { status: 200, contentType: TYPES[".html"], body: new URL(route.request().url()).pathname === "/signer/" ? signerPage : "<!doctype html><title>stand-in BitLogin</title>" }));
  const page2 = await ctx2.newPage();
  const until2 = async (ask, ms = 30000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page2.waitForTimeout(100);
    }
  };
  await page2.goto(`${CLIENT}/?home=${encodeURIComponent(`${CLIENT}/home.html`)}`, { timeout: 60000 });
  const world2 = () => page2.frames().find((f) => f.url().startsWith(WORLD));
  await until2(() => page2.evaluate(() => !!window.__client.below.world), 60000);
  const chose = await until2(() => world2()?.evaluate(() => (window.__nswpTest?.signer?.()?.vr ?? []).length === 5), 30000);
  check("vrway/the world's signer says the visitor chose BitLogin inside VR", !!chose, await world2()?.evaluate(() => window.__nswpTest?.signer?.()?.vr ?? null));
  const keptAbove = () => page2.evaluate(() => window.__client.below.world?.sections.map((s) => s.id) ?? []);
  const above = await keptAbove();
  check("vrway/flat: the client's menu has no VR Wallet or Files from the world: they are the visitor's", !above.includes("bl-wallet") && !above.includes("bl-files"), above);
  results["vrway/flat: the world's tabs the client keeps"] = above;

  // ---- A question on a flat screen: it goes up first, and is answered in the client's menu with a real press.
  await world2().evaluate(() => { window.__saved = window.__nswpTest.signer().saveFile({ name: "notes.txt", type: "text/plain", bytes: new Uint8Array([1, 2, 3]), private: true }); });
  const withAsk = await until2(async () => { const ids = await keptAbove(); return ids.includes("bl-asks") ? ids : null; }, 10000);
  check("vrway/flat: BitLogin's question arrives in the client's menu, said first", withAsk?.[0] === "bl-asks", withAsk ?? (await keptAbove()));
  const yes = page2.locator("nswp-hud").getByRole("button", { name: "Save it" }).first();
  // A yes in its first 0.9 s isn't taken, and says so; the one after it is.
  await page2.waitForTimeout(1300);
  const pressedAt = await pressWhenOnTop(page2, yes, 20000);
  check("vrway/flat: its press, Save it, is in the client's menu and is pressed there", !!pressedAt, await keptAbove());
  const press = await until2(() => asked.find((a) => a.t === "confirmed") ?? null, 10000);
  check("vrway/flat: the press above reaches the world's signer as a yes, no sooner than 0.9 s after the question", press?.yes === true && typeof press.after === "number" && press.after >= 900, press);
  const saved = await until2(() => world2().evaluate(() => window.__saved), 10000);
  check("vrway/flat: and what was asked for is done", saved?.name === "notes.txt", saved);
  const askGone = await until2(async () => ((await keptAbove()).includes("bl-asks") ? null : true), 5000);
  check("vrway/flat: the question's tab goes once it is answered", askGone === true, await keptAbove());
  await page2.screenshot({ path: join(SHOTS, "menu-client-vrway-flat.png") });

  // ---- In a made-up headset: the world's own menu, with Wallet, Files and the question.
  await world2().evaluate(() => window.__nswpTest.controls.run("vr"));
  const launch = await until2(() => world2().evaluate(() => (window.__nswpTest.state.xr === "presenting" ? "in" : document.getElementById("nswp-enter-vr") ? "launch" : null)), 20000);
  if (launch === "launch") await page2.mouse.click(550, 320);
  const inVr = () => world2().evaluate(() => window.__nswpTest.state.xr === "presenting");
  check("vrway/headset: a session starts in the made-up headset", await until2(inVr, 20000), await world2().evaluate(() => window.__nswpTest.state.xr));
  const tabs = () => world2().evaluate(() => window.__nswpTest.controls.view().sections.map((s) => s.id));
  const own = await until2(async () => { const ids = await tabs(); return ids.includes("bl-wallet") && ids.includes("bl-files") ? ids : null; }, 10000);
  check("vrway/headset: the world's own menu has Wallet and Files", !!own, await tabs());
  const card = (id) => world2().evaluate((id) => { const s = window.__nswpTest.controls.view().sections.find((x) => x.id === id); return s?.card ? { title: s.card.title, text: s.card.text } : null; }, id);
  check("vrway/headset: Wallet shows what it holds", (await until2(async () => ((await card("bl-wallet"))?.title === "1,200 sats" ? true : null), 10000)) === true, await card("bl-wallet"));
  asked.length = 0;
  await world2().evaluate(() => { window.__saved2 = window.__nswpTest.signer().saveFile({ name: "photo.txt", type: "text/plain", bytes: new Uint8Array([4]), private: true }); });
  check("vrway/headset: BitLogin's question is in the world's own menu", !!(await until2(async () => ((await tabs()).includes("bl-asks") ? true : null), 10000)), await tabs());
  // With the menu away it waits at the wrist until it is opened (ui/vr-way.ts).
  await world2().evaluate(() => window.__nswpTest.console?.setOpen(true, "here"));
  await page2.waitForTimeout(1200);
  const drawnYes = await world2().evaluate(() => window.__nswpTest.console?.sheet?.whereIs("Save it") ?? null);
  check("vrway/headset: its press is drawn in the headset's menu", Array.isArray(drawnYes), drawnYes);
  await world2().evaluate(() => window.__nswpTest.controls.run("bitlogin-asks-yes"));
  const press2 = await until2(() => asked.find((a) => a.t === "confirmed") ?? null, 10000);
  check("vrway/headset: answered there, the signer hears a yes", press2?.yes === true, asked);
  check("vrway/headset: and what was asked for is done", (await until2(() => world2().evaluate(() => window.__saved2), 10000))?.name === "photo.txt");
  await world2().evaluate(() => window.__nswpTest.controls.run("wallet-receive", "100"));
  check("vrway/headset: Wallet's Receive makes an invoice to scan", (await until2(async () => ((await card("bl-wallet"))?.title === "Receive 100 sats" ? true : null), 10000)) === true, await card("bl-wallet"));
  await world2().evaluate(() => window.__nswpTest.controls.run("files-0"));
  check("vrway/headset: Files opens a file on its card", (await until2(async () => ((await card("bl-files"))?.text === "hello world" ? true : null), 10000)) === true, await card("bl-files"));
  check("vrway/headset: and nothing left VR", await inVr(), await world2().evaluate(() => window.__nswpTest.state.xr));
  await ctx2.close();
};

// ---- The kit's own Bag, run in the client's page, which isn't a world; and what is taken up there reaching the
// framed world (the orchestrator, 2026-11-23, to take the risk out of step 2). A fresh visit. The visitor is
// someone made up whose bag holds one real item, the dart blaster, by its own signed description: the client's
// page has a stand-in bag (`?bag=` and the item's address), and so has the world (`__nswpTrial.has`, which a world takes only on this
// machine: so the world is served here under a name that is this machine's). No real relay is asked: this script
// is the stand-in relay, and answers the request for the blaster's description with it. Its files are served from
// the Grove's own build, as a stand-in file host. The client's page is told only the item's address: what it is,
// it looks up through the kit's own item store, taken from `nswp-sdk/bag`.
VISITS.bag = async () => {
  {
    const WORLD3 = "https://gallery.localhost";
    // The next world, through a door: the Grove's build, where the visitor's (stand-in) bag has the blaster too.
    const NEXT3 = "https://grove.localhost";
    const ITEMS = "https://grove.bitblocks.network";
    const GROVE = join(NSWP, "sites", "grove", "dist");
    const BLASTER = JSON.parse(readFileSync(join(NSWP, "sites", "items", "dart-blaster.event.json"), "utf8"));
    const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:${BLASTER.tags.find((t) => t[0] === "d")[1]}`;
    const ctx3 = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    await ctx3.addInitScript(`if (location.origin === ${JSON.stringify(WORLD3)} || location.origin === ${JSON.stringify(NEXT3)}) window.__nswpTrial = { has: [${JSON.stringify(COORD)}] };`);
    const refused3 = new Set();
    const serveFrom = (route, root, pathname) => {
      const on = normalize(join(root, pathname.endsWith("/") ? `${pathname}index.html` : pathname));
      if (!on.startsWith(root) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(root, { "https://portal.bitblocks.network": CLIENT })(pathname), "access-control-allow-origin": "*" }, body: readFileSync(on) });
    };
    await ctx3.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage.replace(`${WORLD}/`, `${WORLD3}/`) });
      if (url.origin === WORLD3) return serveFrom(route, DIST, url.pathname);
      if (url.origin === NEXT3) return serveFrom(route, GROVE, url.pathname);
      if (url.origin === ITEMS && url.pathname.startsWith("/items/")) return serveFrom(route, GROVE, url.pathname);
      refused3.add(url.origin);
      return route.abort();
    });
    const askedOfRelay = new Map();
    await ctx3.routeWebSocket(/^wss?:\/\//, (ws) => {
      ws.onMessage((m) => {
        let msg;
        try { msg = JSON.parse(String(m)); } catch { return; }
        if (msg[0] !== "REQ") return;
        const [, sub, ...filters] = msg;
        if (filters.some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) {
          askedOfRelay.set(ws.url(), (askedOfRelay.get(ws.url()) ?? 0) + 1);
          ws.send(JSON.stringify(["EVENT", sub, BLASTER]));
        }
        ws.send(JSON.stringify(["EOSE", sub]));
      });
    });
    const page3 = await ctx3.newPage();
    const until3 = async (ask, ms = 30000) => {
      const end = Date.now() + ms;
      for (;;) {
        const got = await Promise.resolve().then(ask).catch(() => null);
        if (got || Date.now() > end) return got;
        await page3.waitForTimeout(150);
      }
    };
    await page3.goto(`${CLIENT}/?bag=${encodeURIComponent(COORD)}`, { timeout: 60000 });
    const world3 = () => page3.frames().find((f) => f.url().startsWith(WORLD3));
    const hud3 = page3.locator("nswp-hud");
    await until3(() => world3()?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
    await until3(() => page3.evaluate(() => window.__client.below.world?.sections.length > 0));
    const bagTab = () => page3.evaluate(() => window.__client.below.port.view().sections.find((s) => s.id === "bag")?.items.map((i) => [i.id, i.label, i.from ?? null]) ?? null);
    const rows0 = await until3(async () => { const r = await bagTab(); return r && r.length ? r : null; });
    check("bag/the kit's own Bag runs in the client's page, with the visitor's item in it", !!rows0 && rows0.some(([, label]) => /blaster/i.test(label)) && rows0.every(([, , from]) => from === null), rows0);
    // The client's page has only the item's address. Its name is in the row, so the item's description came through
    // the kit's item store from the stand-in relay, and was really signed: the store keeps nothing that isn't.
    results["bag/relays asked for the item's description, and how often"] = Object.fromEntries(askedOfRelay);
    check("bag/the client's item store asked the stand-in relay it was given, which only the client's page knows of", (askedOfRelay.get("wss://relay.stand-in.test/") ?? 0) > 0, [...askedOfRelay.keys()]);
    check("bag/the item's own name is in the row, from its signed description", rows0?.some(([, label]) => /Dart blaster/.test(label)) === true, rows0);
    check("bag/the world says nothing of the Bag: it is the client's alone", (await page3.evaluate(() => window.__client.below.world.sections.some((s) => s.id === "bag"))) === false);
    check("bag/nothing is in hand to begin with, by the world's word", (await page3.evaluate(() => window.__client.below.world.state.holding)) === "");
    // Taken up with one press on it, with a real mouse in the client's menu (the owner, 2026-11-30: "too many steps
    // to equip an item"). The menu brought up on the Bag is the first press: the visitor's own, on the bar or its mark.
    let presses = 1;
    await page3.evaluate(() => window.__client.menu.setOpen(true, "bag"));
    // Pressed with a real mouse where the thing is, once it has stopped moving, and pressed again only if a good
    // while passes with nothing to show for it (the Bag's rows are drawn again whenever the world says anything, and
    // a press may find nothing). A good while, because a press on the thing does something each time: pressed
    // again too soon, a held thing would be put away again.
    const pressUntil = async (target, shows) => {
      for (let i = 0; i < 3; i++) {
        await pressWhenOnTop(page3, target, 20000);
        if (await until3(() => shows(), 25000)) return true;
      }
      return false;
    };
    const tile = hud3.getByRole("button", { name: /blaster/i }).first();
    await until3(() => tile.isVisible());
    let box;
    // One press on the thing takes it in hand. The blaster does things of its own: that press says so first, on the
    // button in its card, and holds nothing until their yes.
    const letIt = hud3.getByRole("button", { name: /^Let it run, and hold/ }).first();
    const askedFirst = await pressUntil(tile, () => letIt.isVisible());
    if (askedFirst) presses++;
    results["bag/the client's Bag rows once the thing is pressed"] = (await bagTab()).map(([, label]) => label);
    check("bag/one press on the thing: one with logic of its own is asked about first, by the client's own Bag, and nothing is held yet", askedFirst && (await page3.evaluate(() => window.__client.below.world.state.holding)) === "", (await bagTab()).map(([, label]) => label));
    if (await pressUntil(letIt, () => page3.evaluate((c) => window.__client.below.world.state.holding === c, COORD))) presses++;
    check("bag/taken up in the client's Bag, the world says it is in hand", await until3(() => page3.evaluate((c) => window.__client.below.world.state.holding === c, COORD), 30000), await page3.evaluate(() => window.__client.below.world.state.holding));
    // From the menu closed to the thing in hand: the menu, the thing, and the yes its own logic asks for (a thing with
    // none needs no yes). It was four: the menu, choosing the thing, Hold, and the yes.
    results["bag/presses from the menu closed to the blaster in hand"] = presses;
    check("bag/three presses from the menu closed to the blaster in hand, its yes among them", presses === 3, presses);
    // Read in the world's own page: its own controls, which it draws for nobody here, now offer to put the thing away.
    const worldsBag = () => world3().evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items.map((i) => i.label) ?? []);
    check("bag/and it is in hand in the world itself", await until3(async () => (await worldsBag()).some((l) => /^Put .* away/i.test(l)), 10000), await worldsBag());
    await page3.screenshot({ path: join(SHOTS, "menu-client-8-bag.png") });
    // Kept on their bar, from its card in the client's Bag, and the Bag tab pinned there too (the owner: "user pinned
    // items traveling across worlds seamlessly"). Both pressed with the mouse.
    const keep = hud3.getByRole("button", { name: /^Keep this on your bar/ }).first();
    check("bag/the thing's card offers to keep it on the bar", await until3(() => keep.isVisible(), 15000), (await bagTab()).map(([, label]) => label));
    await pressUntil(keep, () => page3.evaluate((c) => (window.__client.settings().pinnedItems ?? []).includes(c), COORD));
    const keptKey = hud3.getByRole("button", { name: /kept on your bar/ }).first();
    check("bag/kept: it is a key on the client's bar, and in the settings that travel", (await until3(() => keptKey.isVisible(), 10000)) === true && (await page3.evaluate((c) => window.__client.settings().pinnedItems, COORD))?.includes(COORD) === true, await page3.evaluate(() => window.__client.settings().pinnedItems ?? null));
    const pinTab = hud3.getByRole("button", { name: /^Keep this tab on your bar/ }).first();
    if (await until3(() => pinTab.isVisible(), 8000)) await pressUntil(pinTab, () => page3.evaluate(() => (window.__client.settings().pins ?? []).includes("bag")));
    // After all of a place's own keys, the client's and the world's: the things they keep there are theirs.
    const barOrder = await page3.evaluate(() => window.__client.menu ? window.__client.below.port.view().hotbar.map((i) => [i.id, i.kept === true]) : null);
    results["bag/the bar's keys, in order"] = barOrder;
    check("bag/the thing they keep comes after every key of the client's and the world's", !!barOrder && barOrder.length > 1 && barOrder.at(-1)[1] === true && barOrder.slice(0, -1).every(([, kept]) => !kept), barOrder);
    check("bag/and the Bag tab pinned there too", await until3(() => page3.evaluate(() => (window.__client.settings().pins ?? []).includes("bag")), 8000), await page3.evaluate(() => window.__client.settings().pins ?? null));
    await page3.screenshot({ path: join(SHOTS, "menu-client-8-bag-kept-on-bar.png") });
    // Through to the next world, as a client takes a visitor on past its Airlock: it loads the next world, and its
    // first word to it carries their settings, what they hold among them. The next world takes it up because it is
    // in the visitor's own bag there too (protocol/17-items.md: never otherwise, since a link is anyone's to write).
    await page3.evaluate((u) => (document.getElementById("view").src = u), `${NEXT3}/`);
    const next3 = () => page3.frames().find((f) => f.url().startsWith(NEXT3));
    await until3(() => next3()?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
    check("bag/through to the next world, the blaster is still in hand there, as soon as it is up", await until3(() => next3()?.evaluate((c) => window.__nswpTest.state.holding === c, COORD), 30000), await next3()?.evaluate(() => window.__nswpTest.state.holding ?? null));
    check("bag/and the client says it is in hand there", await until3(() => page3.evaluate((c) => window.__client.below.world?.state.holding === c, COORD), 15000), await page3.evaluate(() => window.__client.below.world?.state.holding ?? null));
    await page3.screenshot({ path: join(SHOTS, "menu-client-8-bag-next-world.png") });
    // What they keep on their bar went with them: the next world was told, in the client's first word to it.
    check("bag/the next world knows what they keep on their bar: the thing, and the tab", await until3(() => next3()?.evaluate((c) => window.__nswpTest.controls.view().hotbar.some((i) => i.kept === true && i.label.includes("kept on your bar")) && window.__nswpTest.controls.pins.includes("bag"), COORD), 15000), await next3()?.evaluate(() => ({ hotbar: window.__nswpTest.controls.view().hotbar.map((i) => i.id), pins: window.__nswpTest.controls.pins })));
    // One press on the thing's key on the client's bar puts it away there; another holds it again.
    await pressUntil(keptKey, () => page3.evaluate(() => window.__client.below.world?.state.holding === ""));
    check("bag/one press on its key on the bar puts it away in the next world", await until3(() => next3()?.evaluate(() => window.__nswpTest.state.holding === null || window.__nswpTest.state.holding === ""), 15000), await next3()?.evaluate(() => window.__nswpTest.state.holding ?? null));
    await pressUntil(keptKey, () => page3.evaluate((c) => window.__client.below.world?.state.holding === c, COORD));
    check("bag/and another holds it again", await until3(() => next3()?.evaluate((c) => window.__nswpTest.state.holding === c, COORD), 15000), await next3()?.evaluate(() => window.__nswpTest.state.holding ?? null));
    // Put away again from the client's Bag.
    const away = hud3.getByRole("button", { name: /Put .*away|Put it away/i }).first();
    if (await until3(() => away.isVisible(), 8000)) {
      box = await away.boundingBox();
      await page3.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      check("bag/put away in the client's Bag, it is out of hand in the world", await until3(() => page3.evaluate(() => window.__client.below.world.state.holding === ""), 15000));
    } else check("bag/the client's Bag offers to put it away", false, (await bagTab()).map(([, label]) => label));
    results["bag/refused, as everything but these sites is"] = [...refused3];
    await ctx3.close();
  }
};

// ---- The one-time question, "how you move at a desk" (the owner, 2026-11-21): asked by whoever draws the console,
// which here is the client. A fresh visit by someone who has never said. A scripted browser is never asked
// unless the page's address says so (`?ask=moving`), so the client's address does; and the worlds' addresses say
// so too, to show that a world whose client has the menu doesn't ask. "The next world" is the same build of the
// Gallery under another name: another site, as the next world is.
// One fault log (protocol/02-doors.md, "The fault log"). The client is at the address the Gallery itself names as its
// client's, since a world lets only such a page, or one on its own site, clear its log or show it one.
const logVisit = async (tag, at) => {
  const CLIENT_SITE = new URL(at).origin;
  const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 760 }, permissions: ["clipboard-read", "clipboard-write"] });
  await ctx.addInitScript(() => {
    window.__nswpTrial = { gate: true };
    window.__down = [];
    addEventListener("message", (e) => e.data?.nswp === "menu" && window.__down.push(JSON.stringify(e.data)));
  });
  await ctx.addInitScript(`if (window !== top && location.origin === ${JSON.stringify(WORLD)}) { ${IWER}; new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }).installRuntime({ forceInstall: true }); }`);
  await serve(ctx, CLIENT_SITE === WORLD ? {} : { client: CLIENT_SITE });
  if (CLIENT_SITE === WORLD) {
    // The client's own page and its script, on the world's own site: asked before the world's files (the last route wins).
    await ctx.route((url) => url.href.startsWith(at), (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/app.js")) return fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs });
      return fulfill(route, { status: 200, contentType: TYPES[".html"], body: path.endsWith("/home.html") ? said("home") : clientPage.replace('src="/app.js"', `src="${at}app.js"`) });
    });
  }
  const page = await ctx.newPage();
  const until = async (ask, ms = 30000) => {
    for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
    }
  };
  await page.goto(`${at}?log=1&home=${encodeURIComponent(`${at}home.html`)}`, { timeout: 60000 });
  const world = () => page.frames().find((f) => f.parentFrame() === page.mainFrame() && f.url().startsWith(WORLD));
  let presses = 0;
  const help = () => page.evaluate(() => window.__client.below.port.view().sections.find((s) => s.id === "help").items.map((i) => (i.from ? `${i.from}: ${i.label}` : i.label)));
  const logRows = async () => (await help()).filter((l) => /fault log$/.test(l));
  const worldRows = () => world().evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "help").items.map((i) => i.label));
  // A switch's name ends with how it stands: "Keep a fault log On".
  const row = (name) => page.locator("nswp-hud").getByRole("button", { name: new RegExp(`^${name}( On| Off)?$`) });
  const press = async (name) => check(`${tag}/pressed: ${name} (${++presses})`, !!((await until(() => row(name).isVisible(), 10000)) && (await pressWhenOnTop(page, row(name)))));
  check(`${tag}/the world says it keeps one`, await until(() => page.evaluate(() => window.__client.below.world?.log?.open === false), 90000), await page.evaluate(() => window.__client.below.world?.log ?? null));
  await until(() => world().evaluate(() => window.__nswpTest?.state?.ready === true), 90000);
  await world().evaluate(() => window.__nswpTest.breakWorldUpdate(true));
  await page.waitForTimeout(1500);
  await world().evaluate(() => window.__nswpTest.breakWorldUpdate(false));
  await page.evaluate(() => window.__client.menu.setOpen(true, "help"));
  check(`${tag}/Help has one row to read it and one switch, for both`, JSON.stringify(await logRows()) === JSON.stringify(["Read the fault log", "Keep a fault log"]), await logRows());
  await press("Read the fault log");
  await until(async () => (await help()).some((l) => /stopped world-code/.test(l)));
  const read = await help();
  results[`${tag}/Help, read`] = read;
  const theirs = read.findIndex((l) => /^Stand-in: .*door · step asked/.test(l));
  check(`${tag}/one press opens both: the world's lines under its name, the client's last, under its own`, theirs > read.findIndex((l) => /stopped world-code/.test(l)) && read.slice(theirs - 1).every((l) => l.startsWith("Stand-in: ")), read);
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(SHOTS, `menu-client-${tag}.png`) });
  await press("Copy the fault log");
  await page.waitForTimeout(400);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check(`${tag}/Copy takes both`, /^world · [\s\S]*stopped world-code[\s\S]*\n\nStand-in\nshell · [\s\S]*panel · state open/.test(copied), copied);
  check(`${tag}/nothing of the client's went down to the world`, !(await world().evaluate(() => window.__down.join("\n"))).includes("shell"));
  await press("Clear the fault log");
  await page.waitForTimeout(800);
  await press("Read the fault log");
  await page.waitForTimeout(800);
  const cleared = await help();
  check(`${tag}/Clear empties both`, !cleared.some((l) => /world-code|door · step/.test(l)) && cleared.includes("Stand-in: Nothing has been noted yet."), cleared);
  await press("Keep a fault log");
  check(`${tag}/the one switch turns off both`, await until(async () => !(await worldRows()).includes("Read the fault log")) && (await page.evaluate(() => window.__client.shellLog.on)) === false, { world: await worldRows(), client: await help() });
  // ---- In a headset the world draws the menu, and asks. Its rows are pressed through its own controls: the made-up
  // headset has no hands.
  await press("Keep a fault log");
  await until(() => page.evaluate(() => window.__client.shellLog.on));
  // Left open at the desk: the headset begins with it closed, and reads both parts.
  await press("Read the fault log");
  await until(async () => (await worldRows()).includes("Close the fault log"));
  await page.evaluate(() => {
    window.__client.shellLog.add("door", { step: "open" });
    window.__client.shellLog.add("panel", { state: "open" });
    window.__client.menu.setOpen(false);
  });
  await pressWhenOnTop(page, page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first());
  await page.waitForTimeout(1500);
  if (await world().evaluate(() => !!document.getElementById("nswp-enter"))) await page.mouse.click(550, 320);
  check(`${tag}/a session runs in the made-up headset`, await until(() => page.evaluate(() => window.__client.below.world?.state.headset.presenting === true), 30000));
  const took = await world().evaluate(async () => {
    const help = () => window.__nswpTest.controls.view().sections.find((s) => s.id === "help").items;
    const from = performance.now();
    window.__nswpTest.controls.run("log-read");
    while (performance.now() - from < 4000 && !help().some((i) => i.label.startsWith("From "))) await new Promise((ok) => setTimeout(ok, 5));
    return { ms: Math.round(performance.now() - from), rows: help().map((i) => i.label), copy: help().find((i) => i.id === "log-copy")?.copy };
  });
  results[`${tag}/how long the client's lines took to come, in the headset (ms)`] = took.ms;
  check(`${tag}/in the headset the world shows the client's lines, under its address`, took.rows.includes(`From ${new URL(at).host}:`) && took.rows.some((l) => /door · step open/.test(l)), took.rows);
  check(`${tag}/without what is only for the client's own page`, !JSON.stringify(took).includes("panel"), took.copy);
  await world().evaluate(() => window.__nswpTest.controls.run("log-on"));
  check(`${tag}/and turned off there, the client's is off too`, await until(() => page.evaluate(() => window.__client.shellLog.on === false), 5000));
  await ctx.close();
};
VISITS.log = async () => {
  await logVisit("log", "https://portal.bitblocks.network/");
  // As a client's own room is: on its client's own site, which this world doesn't name.
  await logVisit("log-own-site", `${WORLD}/stand-in/`);
};

VISITS.question = async () => {
  {
    const NEXT = "https://grove.test";
    const ctx4 = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    // A desk, also where the browser finds no mouse of its own (trials/mouse-note.mjs).
    await ctx4.addInitScript(() => {
      const media = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
    });
    const refused4 = new Set();
    await ctx4.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
    await ctx4.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage.replace(`${WORLD}/"`, `${WORLD}/?ask=moving"`) });
      if (url.origin === WORLD || url.origin === NEXT) {
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
        return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })(url.pathname), body: readFileSync(on) });
      }
      refused4.add(url.origin);
      return route.abort();
    });
    const page4 = await ctx4.newPage();
    const until4 = async (ask, ms = 30000) => {
      const end = Date.now() + ms;
      for (;;) {
        const got = await Promise.resolve().then(ask).catch(() => null);
        if (got || Date.now() > end) return got;
        await page4.waitForTimeout(150);
      }
    };
    const hud4 = page4.locator("nswp-hud");
    const frameAt = (origin) => page4.frames().find((f) => f.url().startsWith(origin));
    const worldUp = (origin) => until4(() => frameAt(origin)?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
    const worldsWay4 = (origin) => frameAt(origin).evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "moving")?.items.find((i) => i.id === "fps")?.label);
    const worldAsking = (origin) => frameAt(origin).evaluate(() => (window.__nswpTest.controls.view().sections.find((s) => s.id === "how-you-move-desk")?.items ?? []).length > 0);
    const clientAsking = () => page4.evaluate(() => ({ open: window.__client.menu.open, rows: window.__client.below.port.view().sections.find((s) => s.id === "how-you-move-desk")?.items.map((i) => i.label) ?? [] }));

    await page4.goto(`${CLIENT}/?ask=moving`, { timeout: 60000 });
    await worldUp(WORLD);
    const asked = await until4(async () => { const a = await clientAsking(); return a.open && a.rows.length === 2 ? a : null; }, 15000);
    check("question/a first-time visitor is asked by the client, with the kit's own words", JSON.stringify(asked?.rows) === JSON.stringify(["Casual: click to walk, drag to look", "Intense: the mouse looks, keys walk"]), await clientAsking());
    await page4.waitForTimeout(2500);
    // The world may keep its chat pane under a client (menu-keeper.ts), mounted as its room is joined on arrival
    // (0c1e2d81): drawing nothing until it is used. It draws no menu, bar or mark of its own.
    check("question/the world doesn't ask too, though its own address says it may", (await worldAsking(WORLD)) === false && (await frameAt(WORLD).evaluate(() => [...document.querySelectorAll("nswp-hud")].every((h) => [...h.shadowRoot.querySelectorAll(".bar, .sheet, .menu, .key")].every((e) => { const b = e.getBoundingClientRect(); return !(b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== "hidden"); })))) === true);
    await page4.screenshot({ path: join(SHOTS, "menu-client-9-question.png") });
    const intenseRow = hud4.getByRole("button", { name: "Intense: the mouse looks, keys walk" });
    const at = await intenseRow.boundingBox();
    await page4.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    check("question/answered intense, the world moves them the intense way", await until4(async () => (await worldsWay4(WORLD)) === "Desk controls: intense", 15000), await worldsWay4(WORLD));
    check("question/and the question is gone", (await clientAsking()).rows.length === 0, await clientAsking());

    // The client's page loaded again: the answer is kept on the client's own site.
    await page4.reload({ timeout: 60000 });
    await worldUp(WORLD);
    await page4.waitForTimeout(4000);
    const again = await clientAsking();
    check("question/never asked again in this world", again.open === false && again.rows.length === 0, again);
    check("question/which still moves them the intense way, told by the client as it arrives", await until4(async () => (await worldsWay4(WORLD)) === "Desk controls: intense", 15000), await worldsWay4(WORLD));

    // The next world.
    await page4.evaluate((to) => (document.getElementById("view").src = to), `${NEXT}/?ask=moving`);
    await worldUp(NEXT);
    await page4.waitForTimeout(4000);
    const next = await clientAsking();
    check("question/nor in the next world, by the client or by that world", next.open === false && next.rows.length === 0 && (await worldAsking(NEXT)) === false, next);
    check("question/and the next world moves them the intense way from the start", await until4(async () => (await worldsWay4(NEXT)) === "Desk controls: intense", 15000), await worldsWay4(NEXT));
    // ---- The mouse taken by the world in the frame: the client's page hears nothing of it from the browser, and its
    // own button names its own key by the world's word (ui/menu-key.ts).
    const keySaid4 = () => page4.evaluate(() => {
      const root = document.querySelector("nswp-hud").shadowRoot;
      const tag = root.querySelector("button.menu kbd.num");
      if (matchMedia("(hover: none)").matches && !window.__deskKeys) {
        window.__deskKeys = true;
        const sheet = new CSSStyleSheet();
        sheet.replaceSync("kbd.num:not(:empty) { display: block; }");
        root.adoptedStyleSheets.push(sheet);
      }
      return tag.getBoundingClientRect().width ? tag.textContent : "";
    });
    const held4 = () => frameAt(NEXT).evaluate(() => !!document.pointerLockElement);
    check("mouse/the client's button names no key while the pointer is free", (await held4()) === false && (await keySaid4()) === "", await keySaid4());
    // Looking up at the air, so the click presses nothing.
    await frameAt(NEXT).evaluate(() => window.__nswpTest.face?.(0, 60));
    const view4 = await page4.locator("#view").boundingBox();
    await page4.mouse.move(view4.x + view4.width / 2, view4.y + view4.height / 2);
    await page4.mouse.down();
    await page4.mouse.up();
    const taken4 = await until4(held4, 10000);
    check("mouse/a click in the world takes the mouse, and the client's button names its key", !!taken4 && !!(await until4(async () => (await keySaid4()) === "M", 5000)), { taken: taken4, key: await keySaid4() });
    await page4.screenshot({ path: join(SHOTS, "menu-client-10-mouse-held.png") });
    await page4.keyboard.press("m");
    check("mouse/that key brings the client's menu up, the mouse is free and the button names no key", !!(await until4(async () => (await clientAsking()).open && !(await held4()) && (await keySaid4()) === "", 10000)), { open: (await clientAsking()).open, held: await held4(), key: await keySaid4() });
    results["question/refused, as everything but these sites is"] = [...refused4];
    await ctx4.close();
  }
};

// ---- The visitor's own music (section 15, "Four more presses"): Sound is a tab the client fills, so the client's
// page opens the chooser at the press on its own row, keeps the file on its own site, and plays it itself. The
// world is told nothing of it, and it doesn't stop at a door. The file is a minute of one note, made here and
// removed; this script chooses it at the browser's chooser, as a person would. Nobody listens: what is checked is
// that the client's page says it is playing.
VISITS.music = async () => {
  {
    const NEXT = "https://grove.test";
    const tune = join(SHOTS, "Night drive.wav");
    const tune2 = join(SHOTS, "Low tide.wav");
    {
      const rate = 8000, n = rate * 60, head = Buffer.alloc(44);
      head.write("RIFF", 0); head.writeUInt32LE(36 + n, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
      head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate, 28); head.writeUInt16LE(1, 32); head.writeUInt16LE(8, 34); head.write("data", 36); head.writeUInt32LE(n, 40);
      for (const [file, note] of [[tune, 220], [tune2, 165]]) writeFileSync(file, Buffer.concat([head, Buffer.from(Array.from({ length: n }, (_, i) => 128 + Math.round(20 * Math.sin((i * 2 * Math.PI * note) / rate))))]));
    }
    const ctx5 = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    const refused5 = new Set();
    await ctx5.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
    await ctx5.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage });
      if (url.origin === WORLD || url.origin === NEXT) {
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
        return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })(url.pathname), body: readFileSync(on) });
      }
      refused5.add(url.origin);
      return route.abort();
    });
    // Every word that reaches a world, kept in that world's page from its first moment.
    await ctx5.addInitScript(() => { if (window === window.top) return; window.__told = []; addEventListener("message", (e) => { try { window.__told.push(JSON.stringify(e.data)); } catch { /* not words */ } }); });
    const page5 = await ctx5.newPage();
    const until5 = async (ask, ms = 30000) => {
      const end = Date.now() + ms;
      for (;;) {
        const got = await Promise.resolve().then(ask).catch(() => null);
        if (got || Date.now() > end) return got;
        await page5.waitForTimeout(150);
      }
    };
    const choosers = [];
    page5.on("filechooser", (c) => { choosers.push(c.page() === page5 && c.element() ? "opened" : "opened elsewhere"); void c.setFiles([tune, tune2]); });
    const hud5 = page5.locator("nswp-hud");
    const frameAt5 = (origin) => page5.frames().find((f) => f.url().startsWith(origin));
    const worldUp5 = (origin) => until5(() => frameAt5(origin)?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
    // A press at where the row is once it has stopped moving: the sheet slides up as it opens, and a press sent to
    // where a row was a moment ago misses it.
    const press5 = async (name) => !!(await pressWhenOnTop(page5, hud5.getByRole("button", { name }).first(), 12000));
    const juke = () => page5.evaluate(() => { const j = window.__client.sounds.jukebox; return { songs: j.list().map((x) => x.title), playing: j.playing, current: j.current?.title ?? null, page: window.__sameSince }; });
    try {
      await page5.goto(`${CLIENT}/`, { timeout: 60000 });
      await worldUp5(WORLD);
      await page5.evaluate(() => { window.__sameSince = Math.random(); window.__client.menu.setOpen(true, "sound"); });
      const first = (await juke()).page;
      check("music/the client's own row opens the browser's chooser, at a press on the client's page", (await press5("Add music from this device")) && (await until5(() => choosers.length > 0, 8000)) && choosers[0] === "opened", choosers);
      check("music/the chosen files are kept by the client's page, named from their files", await until5(async () => JSON.stringify((await juke()).songs) === '["Night drive","Low tide"]', 10000), await juke());
      const title = (await juke()).songs[0];
      await until5(() => hud5.getByRole("button", { name: "Play your music" }).first().boundingBox(), 5000);
      await press5("Play your music");
      check("music/and played by it", await until5(async () => (await juke()).playing === true, 10000), await juke());
      const told = await frameAt5(WORLD).evaluate(() => window.__told ?? []);
      // What a world is told: that the visitor's own music is playing, in a word that carries nothing else, so
      // that its own music steps back and the two aren't heard on top of one another.
      const playingTold = (where) => frameAt5(where).evaluate(() => (window.__told ?? []).filter((w) => w.includes('"playing"')));
      const steppedBack = (where) => frameAt5(where).evaluate(() => window.__nswpTest.sounds.steppedBack);
      check("playing/the world is told that their own music is playing, once, in a word carrying nothing else", JSON.stringify(await playingTold(WORLD)) === JSON.stringify(['{"playing":true,"nswp":"menu"}']), await playingTold(WORLD));
      check("playing/and steps its own music back", await until5(() => steppedBack(WORLD), 5000), await steppedBack(WORLD));
      check("music/the world is told nothing else of it", told.length > 0 && !told.some((w) => w.includes(title) || /song-|juke/.test(w)), told.filter((w) => w.includes(title) || /song-|juke/.test(w)).map((w) => w.slice(0, 200)));
      check("music/and keeps none of it", (await frameAt5(WORLD).evaluate(() => window.__nswpTest.sounds.jukebox.list().length)) === 0);

      // ---- Playback controls (docs/backlog/own-music-everywhere.md): the menu's own rows in Sound. What is playing
      // with a bar to move along and the time, the song before and after, a little way back and on, how it goes, and
      // play and pause on the bar where the visitor says. Presses are a real mouse at places on the screen.
      const place = () =>
        page5.evaluate(() => {
          const bar = document.querySelector("nswp-hud").shadowRoot.querySelector(".slide");
          const j = window.__client.sounds.jukebox;
          return bar ? { name: bar.querySelector(".name").textContent, time: bar.querySelector(".time").textContent, max: Number(bar.querySelector("input").max), at: j.position, long: j.duration, playing: j.playing, same: window.__bar ? window.__bar === bar : null } : null;
        });
      const at = async () => (await place())?.at ?? -1;
      const p0 = await until5(async () => { const p = await place(); return p && p.long > 0 ? p : null; }, 10000);
      check("controls/what is playing is named, with a bar to move along and the time", p0?.name === `Your music: ${title}` && /^0:\d\d of 1:00$/.test(p0.time) && p0.max === 60, p0);
      await page5.evaluate(() => { window.__bar = document.querySelector("nswp-hud").shadowRoot.querySelector(".slide"); });
      await page5.waitForTimeout(2300);
      const p1 = await place();
      check("controls/the time runs, and nothing is drawn again for it: the bar is the same one", p1.at > p0.at + 1.5 && p1.time !== p0.time && p1.same === true, [p0, p1]);
      const rowsNow = await page5.evaluate(() => window.__client.below.port.view().sections.find((x) => x.id === "sound").items.filter((i) => i.id.startsWith("juke-") || i.id.startsWith("song-")).map((i) => i.id.startsWith("song-") ? "a song" : i.id));
      check("controls/the rows: what is playing, before, play, after, back, on, shuffle, repeat, the bar, adding, taking out, the songs", JSON.stringify(rowsNow) === JSON.stringify(["juke-place", "juke-previous", "juke-play", "juke-next", "juke-back", "juke-forward", "juke-shuffle", "juke-repeat", "juke-bar", "juke-add", "juke-remove", "a song", "a song"]), rowsNow);
      await press5("Forward 15 seconds");
      check("controls/forward moves on a little way", await until5(async () => (await at()) >= p1.at + 14, 5000), await at());
      // The Sound tab is longer than the sheet at this size, and the bar can sit below what is in sight: it is wheeled
      // into view first, as a person would, with the mouse over the rows.
      const before = await hud5.locator(".slide input").boundingBox();
      const rowsBox = await hud5.locator("section.sheet .rows").boundingBox();
      const under = rowsBox.y + rowsBox.height - (before.y + before.height);
      if (under < 8) {
        await page5.mouse.move(rowsBox.x + 20, rowsBox.y + rowsBox.height / 2);
        await page5.mouse.wheel(0, Math.ceil(8 - under + rowsBox.height / 3));
        await until5(async () => { const now = await hud5.locator(".slide input").boundingBox(); return now.y + now.height <= rowsBox.y + rowsBox.height - 4 && now.y >= rowsBox.y ? now : null; }, 3000);
      }
      const range = await hud5.locator(".slide input").boundingBox();
      await page5.mouse.click(range.x + range.width * 0.75, range.y + range.height / 2);
      check("controls/a press along the bar moves to that place in the song", await until5(async () => Math.abs((await at()) - 45) < 5, 5000), await at());
      await press5("Back 15 seconds");
      check("controls/back moves a little way back", await until5(async () => Math.abs((await at()) - 31) < 5, 5000), await at());
      await page5.waitForTimeout(700);
      await page5.screenshot({ path: join(SHOTS, "menu-client-10-music.png") });
      await press5("Previous song");
      const again = await until5(async () => { const p = await place(); return p && p.at < 3 ? p : null; }, 5000);
      check("controls/previous, well into a song, goes to its start, still playing", again?.playing === true && again.name === `Your music: ${title}`, await place());
      await press5("Next song");
      check("controls/next goes to the song after", await until5(async () => (await place())?.name === "Your music: Low tide", 5000), await place());
      await press5("Previous song");
      check("controls/and previous, in a song's first seconds, to the song before", await until5(async () => (await place())?.name === `Your music: ${title}`, 5000), await place());
      await press5("Shuffle: off");
      check("controls/shuffle is turned on, and what is playing doesn't change", (await until5(() => page5.evaluate(() => window.__client.sounds.jukebox.how.shuffle === true), 3000)) && (await place())?.name === `Your music: ${title}`, await place());
      await press5("Shuffle: on");
      await press5("Repeat: all your songs");
      check("controls/what happens at the end goes round: all, this one, off", await until5(() => page5.evaluate(() => window.__client.sounds.jukebox.how.repeat === "one"), 3000) && (await press5("Repeat: this song")) && (await until5(() => page5.evaluate(() => window.__client.sounds.jukebox.how.repeat === "off"), 3000)), await page5.evaluate(() => window.__client.sounds.jukebox.how));
      await press5("Repeat: off");
      await page5.waitForTimeout(400);

      // Play and pause on the bar: a "now playing" at a glance, with the menu put away.
      await press5("Play and pause on your bar: off");
      const key = () => page5.evaluate((name) => { const k = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".hotbar button.key")].find((b) => b.querySelector(".name")?.textContent === name); const r = k?.getBoundingClientRect(); return r && r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, title);
      check("controls/play and pause go on the bar where the visitor says, named for what is playing", !!(await until5(key, 5000)), await page5.evaluate(() => window.__client.below.port.view().hotbar.map((i) => [i.id, i.short])));
      // The rest of the tab, scrolled to: how it goes, the bar's switch, adding, taking out, and the songs.
      await hud5.getByRole("button", { name: "Low tide" }).first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => undefined);
      await page5.waitForTimeout(500);
      await page5.screenshot({ path: join(SHOTS, "menu-client-10b-music-the-rest.png") });
      await page5.evaluate(() => window.__client.menu.setOpen(false));
      await page5.waitForTimeout(600);
      await page5.screenshot({ path: join(SHOTS, "menu-client-13-music-bar.png") });
      // The bar is laid out afresh as things change, so the key is looked for until it is there.
      let k = await until5(key, 8000);
      await page5.mouse.click(k.x, k.y);
      check("controls/pressed on the bar, it pauses", await until5(async () => (await juke()).playing === false, 5000), await juke());
      check("playing/paused, the world is told, and brings its own music up again", (await until5(async () => (await steppedBack(WORLD)) === false, 5000)) && (await playingTold(WORLD)).at(-1) === '{"playing":false,"nswp":"menu"}', [await steppedBack(WORLD), await playingTold(WORLD)]);
      await page5.waitForTimeout(300);
      k = await until5(key, 8000);
      await page5.mouse.click(k.x, k.y);
      check("controls/and pressed again, it plays on", await until5(async () => (await juke()).playing === true, 5000), await juke());
      check("playing/playing again, the world steps its music back again", (await until5(() => steppedBack(WORLD), 5000)) && (await playingTold(WORLD)).at(-1) === '{"playing":true,"nswp":"menu"}', [await steppedBack(WORLD), await playingTold(WORLD)]);
      // Every song before and after, every move within one, and it was said only as it started and stopped.
      results["playing/every word of it the first world was told"] = await playingTold(WORLD);
      check("controls/none of it reached the world", !(await frameAt5(WORLD).evaluate(() => window.__told ?? [])).some((w) => w.includes(title) || /song-|juke/.test(w)));

      // The same rows in a world's own menu (the fallback: this Gallery opened as a page of its own, no client). Its
      // songs are its own site's: the file is chosen again there.
      ownPage: {
        lap("(before the world's own page)");
        const own = await ctx5.newPage();
        if (SLOW_OWN_PAGE > 1) await (await ctx5.newCDPSession(own)).send("Emulation.setCPUThrottlingRate", { rate: SLOW_OWN_PAGE });
        own.on("filechooser", (c) => void c.setFiles([tune, tune2]));
        // A page that never comes up, or a world in it that is never ready, is a page too slow to ask anything of:
        // said as that, and the rest of this section left alone. It is not the menu's failing, and not a pass.
        const cameUp = await own.goto(`${WORLD}/`, { timeout: 60000 }).then(() => true, () => false);
        lap("the world's own page asked for");
        const ready = cameUp && !!(await until5(() => own.evaluate(() => window.__nswpTest?.state?.ready === true), 60000));
        lap("the world ready");
        if (!ready) {
          notJudged("controls/on the world's own page", `the page was too slow for this to mean anything: ${cameUp ? "its world was not ready in a minute" : "it did not come up in a minute"}`);
          await own.close().catch(() => undefined);
          break ownPage;
        }
        const ownHud = own.locator("nswp-hud");
        // A press with the mouse where the thing is, once it is there, has stopped moving, and is what the mouse would
        // land on: its place is read, read again a moment later, and pressed when the two agree. A tab along the
        // strip or a row down the list is brought into sight first, as a person would scroll to it, and again if the
        // menu moved it back (it brings the chosen tab into sight once, a frame after it comes up).
        // Not the scripting tool's own press, which waits for the page to draw several frames first: on a page that
        // draws without a graphics card that took six to twelve seconds a press, and on a busy machine it passed its
        // limit and the press was never made, with nothing said. Each press here says whether it was made.
        const pressOwn = async (role, name) => {
          const thing = ownHud.getByRole(role, { name }).first();
          // One answer from such a page can itself take seconds: it waits its turn behind a frame. So each is given time.
          const look = () =>
            thing
              .evaluate((el) => {
                const r = el.getBoundingClientRect();
                const x = r.left + r.width / 2;
                const y = r.top + r.height / 2;
                const top = r.width && r.height ? el.getRootNode().elementFromPoint(x, y) : null;
                const hit = !!top && (top === el || el.contains(top));
                if (!hit) el.scrollIntoView({ block: "nearest", inline: "center" });
                return { x, y, hit };
              }, null, { timeout: 10000 })
              .catch(() => null);
          let last = null;
          for (const end = Date.now() + 60000; Date.now() < end; ) {
            const now = await look();
            if (now?.hit && last?.hit && now.x === last.x && now.y === last.y) {
              await own.mouse.click(now.x, now.y);
              return true;
            }
            last = now;
            await own.waitForTimeout(150);
          }
          return false;
        };
        // Each press and each wait by its own name, in order, and the first that isn't so stops the rest: a press
        // this script never made is said as that, and never shows up later as a row that isn't there.
        //
        // This page is a whole world drawn by itself. Drawn without a graphics card on a busy machine it can be too
        // slow for a press to be made at all, and then a step that is "not so" says nothing about the menu. So how
        // fast the page is, is measured: how many frames it draws in two seconds, and how long it takes to answer
        // once. A step that is not so on a page drawing fewer than two frames a second, or taking over three
        // seconds to answer, is NOT JUDGED, with those numbers; on a page faster than that it has FAILED.
        const pace = async () => {
          const asked = Date.now();
          const frames = await own.evaluate(() => new Promise((done) => { let n = 0; const f = () => { n++; requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => done(n), 2000); }), null, { timeout: 30000 }).catch(() => null);
          return { frames, answerMs: Math.max(0, Date.now() - asked - 2000) };
        };
        const tooSlow = (p) => p.frames === null || p.frames < 4 || p.answerMs > 3000;
        const said = (p) => `${p.frames === null ? "no answer in thirty seconds" : `${p.frames} frames in two seconds`}, ${p.answerMs} ms to answer`;
        const first = await pace();
        results["controls/on the world's own page: how fast that page is, before anything is pressed"] = said(first);
        let stoppedAt = "";
        const step = async (name, does) => {
          if (stoppedAt) return void (results[`controls/on the world's own page, ${name}`] = `not tried: ${stoppedAt}`);
          const ok = !!(await does());
          lap(`${name}: ${ok}`);
          if (ok) return check(`controls/on the world's own page, ${name}`, true);
          const now = await pace();
          // The slower of how the page was before the steps and how it is now: a page can be slow only while it loads.
          const slow = tooSlow(now) ? now : tooSlow(first) ? first : null;
          if (slow) notJudged(`controls/on the world's own page, ${name}`, `the page was too slow for this to mean anything: ${said(slow)}`, { before: said(first), now: said(now) });
          else check(`controls/on the world's own page, ${name}`, false, { "the page was fast enough to judge": said(now) });
          stoppedAt = `${name} was ${slow ? "not judged" : "not so"}`;
        };
        await step("the press on Menu was made", () => pressOwn("button", "Menu"));
        await step("the press on the Sound tab was made", () => pressOwn("tab", "Sound"));
        await step('the press on "Add music from this device" was made', () => pressOwn("button", "Add music from this device"));
        // The files are read and kept by the page, behind whatever else it is doing: long enough for a busy one.
        await step("the two songs chosen were kept", () => until5(() => own.evaluate(() => window.__nswpTest.sounds.jukebox.list().length === 2), 30000));
        await step('the press on "Play your music" was made', () => pressOwn("button", "Play your music"));
        await step("the song played, with a length", () => until5(() => own.evaluate(() => window.__nswpTest.sounds.jukebox.playing && window.__nswpTest.sounds.jukebox.duration > 0), 20000));
        if (stoppedAt) {
          // Not the kit's to answer for: the rows are those of a page nothing was added to.
          results["controls/a world's own menu has the same rows, where no client draws it"] = `not looked at: ${stoppedAt}`;
          results["controls/and draws the same bar"] = `not looked at: ${stoppedAt}`;
        } else {
          const ownRows = await own.evaluate(() => window.__nswpTest.controls.view().sections.find((x) => x.id === "sound").items.filter((i) => i.id.startsWith("juke-") || i.id.startsWith("song-")).map((i) => (i.id.startsWith("song-") ? "a song" : i.id)));
          check("controls/a world's own menu has the same rows, where no client draws it", JSON.stringify(ownRows) === JSON.stringify(rowsNow), ownRows);
          const ownBar = await until5(() => own.evaluate(() => { const bar = document.querySelector("nswp-hud").shadowRoot.querySelector(".slide"); return bar && /of 1:00$/.test(bar.querySelector(".time").textContent) ? bar.querySelector(".name").textContent : null; }), 8000);
          check("controls/and draws the same bar", ownBar === `Your music: ${title}`, ownBar);
        }
        await own.waitForTimeout(600);
        // On a page too slow to judge these can take longer than they are given, and are not what is asked about.
        await own.screenshot({ path: join(SHOTS, "menu-client-14-music-own-menu.png"), timeout: 20000 }).catch(() => undefined);
        await own.evaluate(() => window.__nswpTest.sounds.jukebox.pause()).catch(() => undefined);
        await own.close().catch(() => undefined);
      }

      // Through a door: the next world comes into the frame, and the client's page stays.
      await page5.evaluate((to) => (document.getElementById("view").src = to), `${NEXT}/`);
      await worldUp5(NEXT);
      await page5.waitForTimeout(2000);
      const after = await juke();
      // The songs are a minute long, so by now it may have gone on to the other one: what matters is that it never stopped.
      check("music/it doesn't stop at a door: the client's page is the same one, still playing", after.playing === true && after.songs.includes(after.current) && after.page === first, after);
      // The next world was never told it started: it is told once as it comes up, after the client says it has the menu.
      const toldNext = await frameAt5(NEXT).evaluate(() => window.__told ?? []);
      const hasAt = toldNext.findIndex((w) => w.includes('"has":true'));
      const playingAt = toldNext.findIndex((w) => w.includes('"playing"'));
      check("playing/the next world is told once as it comes up, after the client says it has the menu", hasAt >= 0 && playingAt > hasAt && toldNext.filter((w) => w.includes('"playing"')).join() === '{"playing":true,"nswp":"menu"}', toldNext.map((w) => w.slice(0, 60)));
      check("playing/and steps its own music back too", await until5(() => steppedBack(NEXT), 8000), await steppedBack(NEXT));
      check("music/and the next world is told nothing else of it either", !(await frameAt5(NEXT).evaluate(() => window.__told ?? [])).some((w) => w.includes(title) || /song-|juke/.test(w)));
      results["music/refused, as everything but these sites is"] = [...refused5];
    } catch (e) {
      // Said with everything else, so that what was seen before it is not lost.
      check("music/the visit ran to its end", false, String(e).slice(0, 300));
    } finally {
      rmSync(tune, { force: true });
      rmSync(tune2, { force: true });
      await ctx5.close();
    }
  }
};

// ---- A file handed down, and a picture handed up (section 15, "Four more presses"; protocol/02-doors.md, "A file
// going down, and something to save going up"). A press on the client's menu is no press in the world's page, and
// a browser shows its chooser, and may keep its save, for the page that was pressed. So the client's page opens
// the chooser and hands the chosen file down, and the world hands its picture up for the client's page to save.
// The files are a one-dot picture and a line of text, made here and removed; this script chooses them at the
// browser's chooser, as a person would. Every chooser and every save is counted in the page that made it.
VISITS.file = async () => {
  {
    const dot = join(SHOTS, "menu-client-a-dot.png");
    const text = join(SHOTS, "menu-client-not-a-picture.txt");
    writeFileSync(dot, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64"));
    writeFileSync(text, "not a picture");
    const ctx6 = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 }, acceptDownloads: true });
    const refused6 = new Set();
    await ctx6.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
    await ctx6.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: clientJs }) : fulfill(route, { status: 200, contentType: TYPES[".html"], body: clientPage });
      if (url.origin === WORLD) {
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
        return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })(url.pathname), body: readFileSync(on) });
      }
      refused6.add(url.origin);
      return route.abort();
    });
    // In every page, from its first moment: each chooser it opened, each save it made, and (in the world) each word
    // that reached it, with a file written as what it is.
    await ctx6.addInitScript(() => {
      window.__choosers = 0;
      window.__saves = [];
      // A slow device, when the trial says so: a picture's file takes this much longer to make (`__slowMs`).
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (done, ...rest) { const wait = window.__slowMs || 0; return wait ? void setTimeout(() => toBlob.call(this, done, ...rest), wait) : toBlob.call(this, done, ...rest); };
      // Where the world's drawing goes, counted: to the screen, or to something of its own (a picture's target).
      window.__drawn = { screen: 0, elsewhere: 0 };
      for (const GL of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
        if (!GL) continue;
        const bind = GL.prototype.bindFramebuffer;
        GL.prototype.bindFramebuffer = function (target, to) { if (target !== this.READ_FRAMEBUFFER) this.__to = to; return bind.call(this, target, to); };
        for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"]) {
          const draw = GL.prototype[name];
          if (!draw) continue;
          GL.prototype[name] = function (...args) { window.__drawn[this.__to ? "elsewhere" : "screen"]++; return draw.apply(this, args); };
        }
      }
      // A slow device's drawing, when the trial says so: reading the picture back takes this much longer
      // (`__slowDrawMs`), with the page's script busy throughout, as it is while a picture is drawn. When the
      // drawing was done is kept, by the clock both pages share.
      for (const GL of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
        if (!GL) continue;
        const read = GL.prototype.readPixels;
        GL.prototype.readPixels = function (...args) {
          const got = read.apply(this, args);
          if (window.__slowDrawMs) {
            const until = Date.now() + window.__slowDrawMs;
            while (Date.now() < until);
            window.__drewAt = Date.now();
          }
          return got;
        };
      }
      // In the client's page: each word about something being made that reached it from the frame, and when.
      if (window === window.top) { window.__making = []; addEventListener("message", (e) => { if (e.data && e.data.nswp === "menu" && e.data.making !== undefined) { window.__making.push(JSON.stringify(e.data)); window.__makingAt = Date.now(); } }); }
      const open = HTMLInputElement.prototype.click;
      HTMLInputElement.prototype.click = function () { if (this.type === "file") window.__choosers++; return open.call(this); };
      const save = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute("download")) window.__saves.push(this.download); return save.call(this); };
      if (window === window.top) return;
      window.__told = [];
      addEventListener("message", (e) => { try { window.__told.push(JSON.stringify(e.data, (_k, v) => (v instanceof Blob ? `[a file: ${v.name ?? "no name"}, ${v.size} bytes, ${v.type}]` : v))); } catch { /* not words */ } });
    });
    const page6 = await ctx6.newPage();
    const until6 = async (ask, ms = 30000) => {
      const end = Date.now() + ms;
      for (;;) {
        const got = await Promise.resolve().then(ask).catch(() => null);
        if (got || Date.now() > end) return got;
        await page6.waitForTimeout(150);
      }
    };
    const choosers6 = [];
    let choose = text;
    page6.on("filechooser", async (c) => { choosers6.push((await c.element().ownerFrame()) === page6.mainFrame() ? "the client's page" : "the world's page"); void c.setFiles(choose); });
    const saved6 = [];
    page6.on("download", (d) => { saved6.push(d.suggestedFilename()); void d.cancel().catch(() => undefined); });
    const hud6 = page6.locator("nswp-hud");
    const world6 = () => page6.frames().find((f) => f.url().startsWith(WORLD));
    // A press at where the row is once it has stopped moving: the sheet slides up as it opens, and a press sent to
    // where a row was a moment ago misses it.
    // A press with the mouse where the row is, once it has stopped moving and is what the mouse would land on: its
    // place is read, read again a moment later, and pressed when the two agree and the row is on top there. It says
    // whether the press was made: a press that wasn't must never pass for one that did nothing.
    const press6 = (name) => pressWhenOnTop(page6, hud6.getByRole("button", { name }).first(), 15000);
    // A press, and what shows it took. The menu is drawn again whenever the world says anything, and a press that
    // falls as a row is being replaced presses nothing: so a press with nothing to show for it in ten seconds is
    // made again, and only then (each of these is a press that does nothing twice if the first did nothing). It
    // answers when the press that took was made, or 0 where none did.
    const again6 = [];
    const pressUntil6 = async (name, took) => {
      for (let i = 0; i < 3; i++) {
        const at = await press6(name);
        if (at && (await until6(took, 10000))) return at;
        again6.push(`${name}: ${at ? "pressed, and nothing came of it" : "nothing to press"}`);
      }
      return 0;
    };
    /** How many times the world has been told of a press on this row. */
    const toldOf = async (id) => (await world6().evaluate(() => window.__told ?? [])).filter((w) => w.includes(`"press":"${id}"`)).length;
    const said6 = () => page6.evaluate(() => window.__said);
    const told6 = () => world6().evaluate(() => window.__told ?? []);
    try {
      await page6.goto(`${CLIENT}/`, { timeout: 60000 });
      await until6(() => world6()?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
      // The world's Panels tab is in the client's menu only once the client has heard the world describe it, which
      // is a moment after the world is ready. A menu brought up on a tab it doesn't have yet falls back to its first
      // tab and stays there (as the kit is today), and every check after this then waited thirty seconds for a row
      // on a tab that wasn't up: one run in four did, on 2026-11-24. So the tab is waited for first.
      await until6(() => page6.evaluate(() => window.__client.below.port.view().sections.some((x) => x.id === "panels")), 30000);
      await page6.evaluate(() => { window.__said = []; window.__client.below.port.onSay((t) => window.__said.push(t)); window.__client.menu.setOpen(true, "panels"); });
      const row = await until6(() => page6.evaluate(() => { const i = window.__client.below.port.view().sections.find((s) => s.id === "panels")?.items.find((x) => x.id === "world:panel-file"); return i ? { kind: i.kind, accept: i.accept, from: i.from ?? null, label: i.label } : null; }), 15000);
      check("file/the world's row that takes a file is in the client's Panels, under the world's name, with the kinds it takes", row?.kind === "file" && JSON.stringify(row.accept) === '["image","video"]' && row.from === "The Gallery", row);
      const line = await until6(() => page6.evaluate(() => document.querySelector("nswp-hud").shadowRoot.querySelector(".takes .to")?.textContent ?? null), 30000);
      check("file/and under it the client says which world gets the file", line === "The file you choose goes to The Gallery.", line);

      // A file of a kind the row didn't ask for: the chooser offers only pictures and video, but a person can choose
      // anything. The client refuses it, and says why; nothing reaches the world.
      // These wait for a thing to happen, and give it time: on a busy machine drawing without a graphics card the
      // browser's chooser came up later than the eight seconds it was first given, and three checks failed for it.
      await pressUntil6("Hang a picture or video from this device", () => choosers6.length >= 1);
      check("file/the browser's chooser is opened by the client's page, at the press on the client's menu", (await until6(() => choosers6.length === 1, 30000)) && choosers6[0] === "the client's page", choosers6);
      check("file/a file of another kind is not handed over, and the client says why", await until6(async () => (await said6()).includes("Only pictures and video can go here."), 30000), await said6());
      check("file/and the world heard nothing of it", !(await told6()).some((w) => w.includes("a file:") || w.includes('"press"')), (await told6()).filter((w) => w.includes("press")));

      // A picture: handed down as the file it is, with its own name, and hung by the world.
      choose = dot;
      const before = await world6().evaluate(() => window.__nswpTest.panels.list().length);
      await pressUntil6("Hang a picture or video from this device", () => choosers6.length >= 2);
      const word = await until6(async () => (await told6()).find((w) => w.includes("a file:")), 30000);
      check("file/a picture goes down with the press, as the file it is and under its own name", word === JSON.stringify({ press: "panel-file", file: "[a file: menu-client-a-dot.png, 70 bytes, image/png]", nswp: "menu" }), word);
      check("file/the world hangs it", await until6(async () => (await world6().evaluate(() => window.__nswpTest.panels.list().length)) === before + 1, 15000), await world6().evaluate(() => window.__nswpTest.panels.list().length));
      check("file/and says so, under its own name in the client's menu", await until6(async () => (await said6()).includes("The Gallery: Hung in front of you."), 30000), await said6());
      check("file/the world opened no chooser of its own, either time", (await world6().evaluate(() => window.__choosers)) === 0 && choosers6.every((c) => c === "the client's page") && choosers6.length === 2, { world: await world6().evaluate(() => window.__choosers), choosers6 });
      await page6.screenshot({ path: join(SHOTS, "menu-client-11-file.png") });

      // A picture taken from the client's menu: the world takes it and hands it up, and the client's page saves it.
      await page6.evaluate(() => { window.__said.length = 0; window.__client.menu.setOpen(true, "camera"); });
      const camera = await until6(() => page6.evaluate(() => window.__client.below.port.view().sections.find((s) => s.id === "camera")?.items.filter((x) => x.kind === "save").map((x) => x.id)), 15000);
      check("save/the world's camera rows are rows that save, in the client's menu", JSON.stringify(camera) === '["world:camera-picture","world:camera-selfie","world:camera-clip"]', camera);
      await pressUntil6("Take a picture", async () => (await toldOf("camera-picture")) >= 1);
      check("save/the picture is saved, under a name of the client's own making", (await until6(() => saved6.length === 1, 20000)) && /^the-gallery-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d\.jpg$/.test(saved6[0]), saved6);
      const saves = { client: await page6.evaluate(() => window.__saves), world: await world6().evaluate(() => window.__saves) };
      check("save/by the client's page: the world's own page saved nothing", saves.client.length === 1 && saves.world.length === 0 && saves.client[0] === saved6[0], saves);
      check("save/the world did take it", (await world6().evaluate(() => { const last = window.__nswpTest.camera.last(); return last ? [last.kind, last.blob.type, last.blob.size > 1000] : null; }))?.join() === "picture,image/jpeg,true");
      const after = await said6();
      check("save/the client says what it saved and from which world, and the world doesn't claim to have saved it", after.includes("A picture from The Gallery was saved to this device.") && !after.some((t) => /Picture saved to this device/.test(t)), after);
      await page6.screenshot({ path: join(SHOTS, "menu-client-12-save.png") });
      check("making/a picture made at once is said to be being made too, once: the world can't know how long it will take", JSON.stringify((await page6.evaluate(() => window.__making)).map((w) => Object.entries(JSON.parse(w)).sort())) === '[[["making","camera-picture"],["nswp","menu"]]]', await page6.evaluate(() => window.__making));

      // ---- A slow device. The picture's file takes twelve seconds to make, which is longer than a press is held
      // open for unsaid (ten). The world says at once that it is making it; the client holds that one press open
      // for longer, tells the visitor, and saves the picture when it comes.
      const SLOW = 12000;
      const MAKING_LINE = "The Gallery is making it. It will be saved when it is ready.";
      await world6().evaluate((ms) => { window.__slowMs = ms; }, SLOW);
      await page6.evaluate(() => { window.__said.length = 0; window.__making.length = 0; });
      // What this press did is judged by itself: the saves and the world's presses counted from here, and of what
      // the client says only its own lines about this picture. An earlier picture's save can land late or twice (a
      // press made again when nothing showed for it), and other lines (the arrival's) can be said meanwhile.
      const savedBefore = saved6.length;
      const toldBefore = await toldOf("camera-picture");
      const pressedAt = (await pressUntil6("Take a picture", async () => (await toldOf("camera-picture")) > toldBefore)) || Date.now();
      const ofThisPicture = async () => (await said6()).filter((t) => t === MAKING_LINE || /^Nothing came from The Gallery to save|^A picture from The Gallery was saved/.test(t));
      const MAKING = MAKING_LINE;
      // Told well within the ten seconds. How soon the word itself goes is timed further down, against the
      // drawing and not against a clock: a busy machine is slow at everything, and that isn't the kit's.
      check("making/the world says at once that it is making it, and the client tells the visitor", await until6(async () => (await said6()).includes(MAKING), 9000), { said: await said6(), after: Date.now() - pressedAt });
      await page6.screenshot({ path: join(SHOTS, "menu-client-15-making.png") });
      // While the file is being made the world goes on drawing its own frames, and they go to the screen. (They
      // went into the picture, every one, until the file was made: the view stood still for as long.) Counted in
      // the world's page, between now and the look at ten seconds, with the file still seconds from made.
      const drawnThen = await world6().evaluate(() => ({ ...window.__drawn }));
      // Looked at again just past the ten seconds: nothing has come yet, and nothing has been said to have failed.
      await page6.waitForTimeout(Math.max(0, 10500 - (Date.now() - pressedAt)));
      check("making/ten seconds on, nothing has come and nothing is said to have failed", saved6.length === savedBefore && (await ofThisPicture()).join("|") === MAKING, { savedBefore, saved6, ofThisPicture: await ofThisPicture(), said: await said6() });
      const drawnNow = await world6().evaluate(() => ({ ...window.__drawn }));
      const meanwhile = { toTheScreen: drawnNow.screen - drawnThen.screen, elsewhere: drawnNow.elsewhere - drawnThen.elsewhere };
      results["making/what the world drew while the file was being made: draws to the screen, and elsewhere"] = meanwhile;
      check("making/while the file is being made, the world's own frames still go to the screen", meanwhile.toTheScreen > 0, meanwhile);
      const came = await until6(() => saved6.length === savedBefore + 1, 30000);
      const took = Date.now() - pressedAt;
      check("making/the picture is saved when it comes, more than ten seconds after the press", came && took > 10000 && /^the-gallery-[0-9-]+\.jpg$/.test(saved6[savedBefore] ?? ""), { savedBefore, saved6, took });
      results["making/how long after the press the slow picture was saved, in ms"] = took;
      check("making/and the client says so", await until6(async () => (await said6()).includes("A picture from The Gallery was saved to this device."), 5000), await said6());
      check("making/said once for the press, by the world", JSON.stringify((await page6.evaluate(() => window.__making)).map((w) => Object.entries(JSON.parse(w)).sort())) === '[[["making","camera-picture"],["nswp","menu"]]]', await page6.evaluate(() => window.__making));
      check("making/the world's own page saved nothing", (await world6().evaluate(() => window.__saves)).length === 0);
      await world6().evaluate(() => { window.__slowMs = 0; });

      // ---- The word goes before the drawing, not after it. Drawing a picture is one long piece of the world's
      // script, and a page's word to the page above leaves only when the script that said it has finished. So a
      // world that said "making" and went straight on to draw would be heard only once the drawing was done: on a
      // slow device, nothing for seconds after the press. Here the drawing is made to take three seconds, and the
      // word is timed against the drawing's end by the clock the two pages share.
      await until6(async () => saved6.length === 2 && (await said6()).length > 0, 5000);
      // Each mark is nothing until it is made: a mark never made says so, and is never a number that reads as a time.
      await world6().evaluate(() => { window.__slowDrawMs = 3000; window.__drewAt = null; });
      await page6.evaluate(() => { window.__said.length = 0; window.__making.length = 0; window.__makingAt = null; });
      const pressed2 = await pressUntil6("Take a picture", async () => (await toldOf("camera-picture")) >= 3);
      const pressedForIt = pressed2 > 0;
      // The press is a check of its own, by name: one that was never made, or that the world never heard of, is
      // that, and not a word that came late.
      check('making/the press on "Take a picture" was made and reached the world, for the drawing made to take longer', pressedForIt, { told: await toldOf("camera-picture") });
      const ORDER = "making/the word reaches the client before the picture is drawn, not after";
      const TOLD = "making/and the visitor is told while it is still being drawn, a moment after the press";
      if (!pressedForIt) {
        results[ORDER] = 'not looked at: the press on "Take a picture" was never made';
        results[TOLD] = 'not looked at: the press on "Take a picture" was never made';
      } else {
        await until6(() => saved6.length === 3, 30000);
        const marks = { making: await page6.evaluate(() => window.__makingAt), drawn: await world6().evaluate(() => window.__drewAt) };
        const since = (at) => (typeof at === "number" ? at - pressed2 : "never marked");
        const order = { making: since(marks.making), drawn: since(marks.drawn) };
        results["making/after the press, in ms: when the word reached the client, and when the drawing was done"] = order;
        check("making/the world's word was marked as it reached the client, and its drawing as it ended", typeof marks.making === "number" && typeof marks.drawn === "number", order);
        check(ORDER, typeof order.making === "number" && typeof order.drawn === "number" && order.making > -1000 && order.drawn > 2500 && order.making < order.drawn - 2000, order);
        check(TOLD, (await said6()).includes(MAKING), await said6());
      }
      await world6().evaluate(() => { window.__slowDrawMs = 0; });
      results["file/refused, as everything but these sites is"] = [...refused6];
      // Said, so that a press lost to the menu being drawn again is seen and not only survived.
      results["file/presses that had to be made again, nothing having come of the first"] = again6;
    } catch (e) {
      check("file/the visit ran to its end", false, String(e).slice(0, 300));
    } finally {
      rmSync(dot, { force: true });
      rmSync(text, { force: true });
      await ctx6.close();
    }
  }
};

// ---- The view clear of the menu (docs/plans/the-clients-menu.md, section 15; `covers`). The client's menu is over
// the world's view, and the world is told what of it is covered: the edges for what is always there (the marks,
// the bar), a box for the sheet while it is up. The world answers that through the two calls its own menu has.
// Measured here on both pages: what the world says is covered, against where the client's bar, marks and sheet in
// fact are over the frame. At a desk's width and at a phone's.
VISITS.covers = async () => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await serve(ctx);
  const page = await ctx.newPage();
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${CLIENT}/?home=${encodeURIComponent(`${CLIENT}/home.html`)}`, { timeout: 60000 });
  const world = () => page.frames().find((f) => f.url().startsWith(WORLD));
  await until(() => world()?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await until(() => page.evaluate(() => window.__client.below.world?.sections.length > 0));
  check("covers: there is one menu, and it is the client's", (await world().evaluate(() => document.querySelectorAll("nswp-hud").length)) === 0 && (await page.evaluate(() => document.querySelectorAll("nswp-hud").length)) === 1);
  // Every word of it the world's page is sent from now on, kept there to be counted.
  await world().evaluate(() => { window.__covers = []; addEventListener("message", (e) => { if (e.data && e.data.nswp === "menu" && e.data.covers !== undefined) window.__covers.push(e.data.covers); }); });
  /** Where the client's menu in fact is over the frame, measured on the client's page, in the frame's own pixels. */
  const measured = () => page.evaluate(() => {
    const root = document.querySelector("nswp-hud").shadowRoot;
    const f = document.querySelector("iframe").getBoundingClientRect();
    const box = (sel) => { const e = root.querySelector(sel); const r = e?.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 && !e.hidden ? r : null; };
    const [marks, bar, sheet] = [box(".id"), box(".bar"), box("section.sheet")];
    const within = (n, most) => Math.round(Math.max(0, Math.min(n, most)));
    return {
      frame: [Math.round(f.width), Math.round(f.height)],
      top: marks ? within(marks.bottom - f.top, f.height) : 0,
      bottom: bar ? within(f.bottom - bar.top, f.height) : 0,
      sheet: sheet ? { x: Math.round(Math.max(sheet.left, f.left) - f.left), y: Math.round(Math.max(sheet.top, f.top) - f.top), width: Math.round(Math.min(sheet.right, f.right) - Math.max(sheet.left, f.left)), height: Math.round(Math.min(sheet.bottom, f.bottom) - Math.max(sheet.top, f.top)) } : null,
    };
  });
  const said = () => world().evaluate(() => ({ cover: window.__nswpTest.hud.cover(), bounds: window.__nswpTest.hud.bounds(), view: [innerWidth, innerHeight], words: window.__covers.length }));
  const near = (a, b) => Math.abs(a - b) <= 1;
  const sameBox = (a, b) => !!a && !!b && near(a.x, b.x) && near(a.y, b.y) && near(a.width, b.width) && near(a.height, b.height);

  for (const [at, width, height] of [["a desk's width", 1100, 700], ["a phone's width", 390, 760]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(900);
    const is = await measured();
    const told = await until(async () => { const t = await said(); return near(t.cover.top, is.top) && near(t.cover.bottom, is.bottom) ? t : null; }, 4000) ?? (await said());
    check(`covers, at ${at}: the world's view is the frame, to the pixel`, told.view[0] === is.frame[0] && told.view[1] === is.frame[1], { world: told.view, frame: is.frame });
    check(`covers, at ${at}: the client's bar is over the world's view, so there is something to say`, is.bottom > 20, is);
    check(`covers, at ${at}: the world knows how much of its view the client's marks and bar cover`, near(told.cover.top, is.top) && near(told.cover.bottom, is.bottom) && told.cover.left === 0 && told.cover.right === 0, { told: told.cover, measured: is });
    results[`covers, at ${at}: what the world says is covered, and its view`] = { cover: told.cover, view: told.view };

    // The sheet comes up: the world is told of it as a box, and the edges don't move.
    await page.evaluate(() => window.__client.menu.setOpen(true, "room"));
    await page.waitForTimeout(1200);
    const up = await measured();
    const toldUp = await until(async () => { const t = await said(); return t.bounds.some((b) => sameBox(b, up.sheet)) ? t : null; }, 4000) ?? (await said());
    check(`covers, at ${at}: with the sheet up the world is told where it is, as a box`, !!up.sheet && toldUp.bounds.some((b) => sameBox(b, up.sheet)), { told: toldUp.bounds, measured: up.sheet });
    check(`covers, at ${at}: and the edges are as they were: a view moved clear of them stays still`, toldUp.cover.top === told.cover.top && toldUp.cover.bottom === told.cover.bottom, { before: told.cover, up: toldUp.cover });
    // What a world keeps clear of: a caption standing just above the bar is clear of the bar, and it can tell
    // whether it is under the sheet.
    const caption = { x: Math.round(toldUp.view[0] / 2) - 60, y: toldUp.view[1] - toldUp.cover.bottom - 40, width: 120, height: 32 };
    const over = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    const barBox = toldUp.bounds.find((b) => b.y + b.height === toldUp.view[1]);
    check(`covers, at ${at}: a caption put just above what the world is told is covered is clear of the client's bar as measured`, !!barBox && !over(caption, barBox) && caption.y + caption.height <= toldUp.view[1] - up.bottom + 1, { caption, barBox, measuredBottom: up.bottom });
    results[`covers, at ${at}: whether that caption is under the sheet, as the world can tell`] = toldUp.bounds.some((b) => sameBox(b, up.sheet) && over(caption, b));

    await page.evaluate(() => window.__client.menu.setOpen(false));
    await page.waitForTimeout(1200);
    const down = await until(async () => { const t = await said(); return t.bounds.length < toldUp.bounds.length ? t : null; }, 4000) ?? (await said());
    check(`covers, at ${at}: with the sheet down the world is told it has gone`, down.bounds.length === toldUp.bounds.length - 1 && down.cover.bottom === told.cover.bottom, { down: down.bounds, up: toldUp.bounds });
  }

  // Nothing crosses while nothing changes: three seconds of the world running under the client's menu.
  const before = (await said()).words;
  await page.waitForTimeout(3000);
  const after = (await said()).words;
  check("covers: nothing crosses while nothing changes, in three seconds", after === before, { before, after });
  // And not much crossed at all: two widths, the sheet up and down at each.
  results["covers: how many times the world was told, in the whole visit"] = after;
  check("covers: the world was told a few times in all, and not at every frame", after >= 4 && after <= 16, after);
  await ctx.close();
};

// ---- The menu on a tab, at a world's asking (`show`; docs/backlog/menu-opens-on-a-tab.md). A world's row that
// opened its own menu on a tab asks its client for the same, by the tab's id. It is not the visitor's summons: it
// never puts the menu away, it moves a menu that is up only in answer to a press of the world's own row, and the
// visitor's closing wins over it.
VISITS.show = async () => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await serve(ctx);
  const page = await ctx.newPage();
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${CLIENT}/?home=${encodeURIComponent(`${CLIENT}/home.html`)}`, { timeout: 60000 });
  const world = () => page.frames().find((f) => f.url().startsWith(WORLD));
  const hud = page.locator("nswp-hud");
  await until(() => world()?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await until(() => page.evaluate(() => window.__client.below.world?.sections.length > 0));
  /** The client's menu as it is: whether its sheet is up, and the tab it is on. */
  const menu = () => page.evaluate(() => { const root = document.querySelector("nswp-hud").shadowRoot; const sheet = root.querySelector("section.sheet"); const on = sheet.querySelector('[role="tab"][aria-selected="true"]'); return { up: window.__client.menu.open && !sheet.hidden, tab: (on?.textContent ?? "").trim() }; });
  // The sheet's own strip of tabs, and no other (the chat's pane has tabs of its own): by the tab's words, whole.
  const tabOf = async (name) => (await menu()).tab.toLowerCase() === name;
  // A row of the world's own, in Room, that asks for the menu on Sound: as "Change how you look" asks for Your look.
  await world().evaluate(() => { const c = window.__nswpTest.controls; c.add({ id: "trial-to-sound", section: "room", label: "Take me to Sound", act: () => c.signal("show:sound") }); });
  const sayShow = (tab) => world().evaluate((tab) => window.__nswpTest.hud.setOpen(true, tab), tab);

  check("show: the menu is down, and there is one, the client's", (await menu()).up === false && (await world().evaluate(() => document.querySelectorAll("nswp-hud").length)) === 0, await menu());
  // 1. From the world's view, with the menu down: it comes up on the tab named.
  await sayShow("sound");
  check("show: asked for from the world with the menu down, the client's menu comes up on that tab", !!(await until(async () => { const m = await menu(); return m.up && (await tabOf("sound")) ? m : null; }, 5000)), await menu());
  check("show: and the world is told the menu is up, as at a summons", !!(await until(() => world().evaluate(() => window.__nswpTest.hud.open === true), 3000)));
  // 2. With the menu up and nothing pressed, a world can't move the visitor about: they go to Room, and it asks for Sound.
  await page.evaluate(() => window.__client.menu.setOpen(true, "room"));
  await page.waitForTimeout(1500);
  check("show: the visitor goes to Room themselves", await tabOf("room"), await menu());
  for (let i = 0; i < 5; i++) { await sayShow("sound"); await page.waitForTimeout(150); }
  await page.waitForTimeout(500);
  check("show: with the menu up and nothing pressed, the world asking five times moves nothing: still Room", (await menu()).up && (await tabOf("room")), await menu());
  // 3. In answer to a press of the world's own row in the client's menu, it goes to the tab. A real mouse.
  const row = hud.getByRole("button", { name: /Take me to Sound/ }).first();
  const pressedAt = await pressWhenOnTop(page, row);
  check("show: the world's own row is in the client's menu, and is pressed with the mouse", !!pressedAt, null);
  check("show: at that press the menu goes to the tab the world's row asks for, and stays up", !!(await until(async () => { const m = await menu(); return m.up && (await tabOf("sound")) ? m : null; }, 5000)), await menu());
  // 4. It never puts the menu away: asked for the tab it is on, and for no tab, and for one nobody has.
  for (const tab of ["sound", "no-such-tab"]) { await sayShow(tab); await page.waitForTimeout(200); }
  check("show: asking again, and for a tab nobody has, never puts the menu away", (await menu()).up, await menu());
  // 5. The visitor's closing wins. They put it away; the world asks at once and is not heard; after the rest it is.
  await page.evaluate(() => window.__client.menu.setOpen(false));
  await until(async () => !(await menu()).up, 3000);
  const closedAt = Date.now();
  // Each asking, when it was made after the menu went, and whether the menu was up after it. The claim is about the
  // ones made inside the two seconds, so those are what is judged, however long the trial itself took to make them.
  // A slow page can make the six run past the two seconds; an asking made after them is rightly heard.
  const REST = 2000;
  const asks = [];
  for (let i = 0; i < 6; i++) {
    const at = Date.now() - closedAt;
    await sayShow("sound");
    await page.waitForTimeout(200);
    asks.push({ at, up: (await menu()).up });
  }
  const inside = asks.filter((x) => x.at < REST - 100);
  const overran = asks.some((x) => x.at >= REST - 100);
  const sixName = "show: for a while after the visitor puts the menu away, a world asking six times does not bring it back";
  const nextName = "show: after two seconds it is heard again, and the menu comes up on the tab named";
  if (!inside.length) notJudged(sixName, `none of the six askings was made inside the two seconds (made at ${asks.map((x) => x.at).join(", ")} ms), so nothing could be judged`, asks);
  else check(sixName, inside.every((x) => !x.up), { inside, all: asks });
  if (overran) {
    // An asking made after the two seconds may have brought the menu up, as it should: what follows would be read
    // against the wrong menu. Said, and the menu set back where the next step expects it.
    notJudged(nextName, `the six askings ran past the two seconds (the last at ${asks.at(-1).at} ms), so the menu may rightly be up already`, asks);
    await page.evaluate(() => window.__client.menu.setOpen(false));
    await until(async () => !(await menu()).up, 3000);
    await page.evaluate(() => window.__client.menu.setOpen(true, "room"));
    await page.waitForTimeout(300);
  } else {
    await page.waitForTimeout(Math.max(0, REST + 300 - (Date.now() - closedAt)));
    await sayShow("room");
    check(nextName, !!(await until(async () => { const m = await menu(); return m.up && (await tabOf("room")) ? m : null; }, 4000)), await menu());
  }
  // 6. A tab the client hasn't: the menu comes up where it last was.
  await page.evaluate(() => window.__client.menu.setOpen(false));
  await until(async () => !(await menu()).up, 3000);
  await page.waitForTimeout(4500);
  await sayShow("no-such-tab");
  check("show: a tab the client doesn't have brings the menu up where it last was", !!(await until(async () => { const m = await menu(); return m.up && (await tabOf("room")) ? m : null; }, 4000)), await menu());
  // 7. A tab of the world's own, asked for a moment before the client has heard of it: the world asks, and adds the
  // tab most of a second later. The client's menu comes up where it last was, before the tab is there, and goes to the tab as it arrives.
  // The steps before this put away menus that `show` had brought up, and each such putting away makes a world wait
  // longer before it may bring the menu up again. A menu the visitor brings up and puts away themselves sets that
  // back to two seconds, which is then waited out.
  await page.evaluate(() => window.__client.menu.setOpen(false));
  await until(async () => !(await menu()).up, 3000);
  await page.evaluate(() => window.__client.menu.setOpen(true, "room"));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__client.menu.setOpen(false));
  await until(async () => !(await menu()).up, 3000);
  await page.waitForTimeout(2400);
  await world().evaluate(() => {
    window.__nswpTest.hud.setOpen(true, "trial-early");
    setTimeout(() => { const c = window.__nswpTest.controls; c.addSection({ id: "trial-early", label: "Own early", icon: "save" }); c.add({ id: "trial-early-row", section: "trial-early", label: "A row of a tab the world added late", act: () => {} }); }, 800);
  });
  const cameUp = await until(async () => ((await menu()).up ? await menu() : null), 3000);
  check("show: asked for a tab of its own that the client hasn't heard of yet, the menu comes up at once, where it last was", !!cameUp && cameUp.tab.toLowerCase() === "room", cameUp);
  // The client says whose tab it is after the tab's own name ("Own early · The Gallery"), so the name is read from the start.
  check("show: and goes to that tab as the world's description of it arrives", !!(await until(async () => { const m = await menu(); return m.up && m.tab.toLowerCase().startsWith("own early") ? m : null; }, 4000)), { menu: await menu(), worldSaid: await page.evaluate(() => window.__client.below.world?.sections.map((x) => x.id)) });
  await ctx.close();
};

// ---- A world that speaks often (asked by the orchestrator, 2026-11-24, from BitPortal's finding: "the menu replaces
// its buttons whenever the world speaks, changed or not. A world speaking often could take a button from under a
// press."). Two things. A world whose description changes several times a second: a press in the client's menu
// with a real mouse is still a press, every time. And a world that says again what it said before: nothing in the
// client's menu is made anew for it.
VISITS.often = async () => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await serve(ctx);
  const page = await ctx.newPage();
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  // Every description the world says, kept on the client's page as it arrives: to count them, and to say one again.
  await page.addInitScript(() => { window.__worlds = []; addEventListener("message", (e) => { if (e.data && e.data.nswp === "menu" && e.data.world) window.__worlds.push(e.data); }); });
  await page.goto(`${CLIENT}/?home=${encodeURIComponent(`${CLIENT}/home.html`)}`, { timeout: 60000 });
  const world = () => page.frames().find((f) => f.url().startsWith(WORLD));
  const hud = page.locator("nswp-hud");
  await until(() => world()?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await until(() => page.evaluate(() => window.__client.below.world?.sections.length > 0));
  // Two rows of the world's own in Room: one to press, counted by the world; one whose words the world changes.
  await world().evaluate(() => {
    window.__often = { presses: 0, ticks: 0 };
    const c = window.__nswpTest.controls;
    c.add({ id: "trial-press", section: "room", label: "Press me while the world speaks", act: () => void window.__often.presses++ });
    c.add({ id: "trial-ticks", section: "room", label: () => `The world has spoken ${window.__often.ticks} times`, act: () => {} });
  });
  await page.evaluate(() => window.__client.menu.setOpen(true, "room"));
  const row = hud.getByRole("button", { name: /Press me while the world speaks/ }).first();
  await until(() => row.isVisible(), 8000);
  await row.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(900);
  const drawings = () => page.evaluate(() => { window.__rowsMade = 0; window.__rowsWere = []; window.__watch?.disconnect(); window.__watch = new MutationObserver((rs) => { window.__rowsMade += rs.some((r) => r.type === "childList") ? 1 : 0; for (const r of rs) window.__rowsWere.push(...[...r.addedNodes].map((n) => `+${n.textContent}`), ...[...r.removedNodes].map((n) => `-${n.textContent}`)); }); window.__watch.observe(document.querySelector("nswp-hud").shadowRoot.querySelector(".rows"), { childList: true }); });

  // 1. The world's description changes four times a second, then ten. Twenty presses with a real mouse at each.
  for (const [what, every] of [["four times a second", 250], ["ten times a second", 100]]) {
    await page.waitForTimeout(500);
    await drawings();
    const said0 = await page.evaluate(() => window.__worlds.length);
    const before = await world().evaluate((every) => { window.__often.timer = setInterval(() => { window.__often.ticks++; const c = window.__nswpTest.controls; c.setTheme({ scale: c.theme.scale }, true); }, every); return window.__often.presses; }, every);
    const began = Date.now();
    // Twenty presses made, counted as they are made: a row asked for in the instant it is being made anew has no
    // place to press, and that is asked again. It is not a press, and is not counted as one made or one lost.
    let made = 0;
    let noPlace = 0;
    // Where the mouse went down and came up, as the client's page saw it: on the row both times, or not.
    await page.evaluate(() => { window.__mouse = []; if (window.__mouseWatched) return; window.__mouseWatched = true; const root = document.querySelector("nswp-hud").shadowRoot; for (const type of ["pointerdown", "pointerup", "click"]) root.addEventListener(type, (e) => { const on = e.composedPath()[0]; window.__mouse.push([type, (on?.closest?.("button")?.textContent ?? on?.className ?? "").toString().trim().slice(0, 24)]); }, true); });
    for (let tries = 0; made < 20 && tries < 80; tries++) {
      const at = await row.boundingBox().catch(() => null);
      if (!at) { noPlace++; await page.waitForTimeout(30); continue; }
      await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(40 + (made % 4) * 40);
      await page.mouse.up();
      made++;
      await page.waitForTimeout(110);
    }
    const took = (Date.now() - began) / 1000;
    await page.waitForTimeout(500);
    const heard = (await world().evaluate(() => { clearInterval(window.__often.timer); return window.__often.presses; })) - before;
    const spoke = (await page.evaluate(() => window.__worlds.length)) - said0;
    const drawn = await page.evaluate(() => window.__rowsMade);
    const mouse = await page.evaluate(() => { const m = window.__mouse; const count = (t, on) => m.filter(([type, where]) => type === t && (on === undefined || on.test(where))).length; return { down: count("pointerdown"), downOnTheRow: count("pointerdown", /Press me/), up: count("pointerup"), upOnTheRow: count("pointerup", /Press me/), clicksOnTheRow: count("click", /Press me/), elsewhere: [...new Set(m.filter(([, where]) => !/Press me/.test(where)).map(([type, where]) => `${type} on ${where || "nothing"}`))].slice(0, 6) }; });
    // Judged on the presses made, as in menu-rows: each made is heard, once; none made is nothing to judge.
    const pressName = `often: with the world's description changing ${what}, twenty presses in the client's menu are twenty presses, heard by the world`;
    if (made === 0) notJudged(pressName, `no press could be made: the row had no place in all ${noPlace} tries`, { spoke, drawn });
    else check(pressName, heard === made, { made, heard, noPlace, mouse });
    check(`often: and the world did speak, and the client's rows were made anew, all the while (${what})`, spoke >= 8 && drawn >= 8, { spoke, drawn, seconds: took });
    results[`often, ${what}: descriptions said, drawings of the client's rows, presses made and heard, in seconds`] = { spoke, drawn, made, heard, noPlace, mouse, seconds: Math.round(took * 10) / 10 };
  }

  // 2. A world that says again what it said before, ten times a second for two seconds: nothing is made anew. The
  // very description it last said, said again from its own page, by hand: the kit's own world never repeats itself.
  // The world may still say a description of its own (it does after a change settles), and that is a change, rightly
  // drawn. So the last one is taken once the world has been silent for a second, and what is drawn is counted
  // against the descriptions that differed from the one before them, whoever said them.
  const quietFor = async (ms, most) => {
    const end = Date.now() + most;
    let n = await page.evaluate(() => window.__worlds.length);
    let since = Date.now();
    while (Date.now() < end) {
      await page.waitForTimeout(100);
      const now = await page.evaluate(() => window.__worlds.length);
      if (now !== n) { n = now; since = Date.now(); }
      else if (Date.now() - since >= ms) return true;
    }
    return false;
  };
  const quiet = await quietFor(1000, 10000);
  const last = await page.evaluate(() => window.__worlds.at(-1));
  await drawings();
  await page.evaluate(() => { const r = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".rows button")].find((b) => /Press me while the world speaks/.test(b.textContent)); r.__sameOne = true; });
  const saidBefore = await page.evaluate(() => window.__worlds.length);
  await world().evaluate((last) => new Promise((done) => { let n = 0; const t = setInterval(() => { parent.postMessage(last, "*"); if (++n >= 20) { clearInterval(t); setTimeout(done, 300); } }, 100); }), last);
  const same = await page.evaluate(([from, last]) => {
    const heard = window.__worlds.slice(from);
    const text = (w) => JSON.stringify(w.world);
    let prev = text(last);
    let differed = 0;
    for (const w of heard) { const t = text(w); if (t !== prev) differed++; prev = t; }
    const row = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".rows button")].find((b) => /Press me while the world speaks/.test(b.textContent));
    return { heard: heard.length, ours: heard.filter((w) => text(w) === text(last)).length, differed, made: window.__rowsMade, which: window.__rowsWere.slice(0, 8).map((t) => t.slice(0, 80)), stillTheSameRow: row?.__sameOne === true };
  }, [saidBefore, last]);
  const heardName = "often: the world said the same description twenty more times, and the client heard each";
  const madeName = "often: and nothing in the client's menu was made anew for it: the row is the very one that was there";
  if (!quiet) {
    notJudged(heardName, "the world never fell silent for a second in ten, so there was no last description to say again", same);
    notJudged(madeName, "as the one before", null);
  } else {
    check(heardName, same.ours >= 20, same);
    // Nothing made anew for a description said again; a drawing for each one that differed, no more.
    check(madeName, same.differed === 0 ? same.made === 0 && same.stillTheSameRow : same.made <= same.differed, same);
  }
  // And a press through it all is a press.
  {
    const before = await world().evaluate(() => window.__often.presses);
    await pressWhenOnTop(page, row);
    check("often: a press after that is a press", !!(await until(() => world().evaluate((n) => window.__often.presses === n + 1, before), 3000)));
  }
  await ctx.close();
};

// ---- again: a world in the frame after a page that loaded without a word. Nothing tells the client which page a `here`
// came from, so the world's is taken for the silent page's load, and its own load drops it: then the client asks.
// That is so only where the world speaks before its own load is over, as a page does whose pictures are still coming. A
// quick machine has the load first, and then nothing is lost, on any kit. So a picture in the world's page is held back
// here until the client has the world's menu, and the order it was heard in is a check of its own.
VISITS.again = async () => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await serve(ctx);
  let hold = false;
  await ctx.route(`${WORLD}/`, (route) => {
    if (!hold) return route.fallback();
    const html = readFileSync(join(DIST, "index.html"), "utf8").replace("</body>", '<img src="/held.svg" alt="" hidden></body>');
    return fulfill(route, { status: 200, contentType: TYPES[".html"], headers: siteRules(DIST, { "https://portal.bitblocks.network": CLIENT })("/"), body: html });
  });
  await ctx.route(`${WORLD}/held.svg`, async (route) => {
    await until(() => client(() => window.__order.includes("here") && window.__client.below.world?.title === "The Gallery"), 30000);
    results["again: the client had the world's menu while its page was still loading"] = await client(() => window.__client.below.world?.title ?? null);
    await fulfill(route, { status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' });
  });
  const page = await ctx.newPage();
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  const client = (fn, arg) => page.evaluate(fn, arg);
  const world = () => page.frames().find((f) => f.url().startsWith(WORLD));
  await page.goto(`${CLIENT}/?home=${encodeURIComponent(`${CLIENT}/home.html`)}`, { timeout: 60000 });
  await until(() => client(() => window.__client.below.world?.title === "The Gallery"), 60000);
  // What the client hears of its frame, in order: its loads, and each `here`. Heard after the kit's own ear.
  await client(() => {
    const view = document.getElementById("view");
    window.__order = [];
    window.__sizes = [];
    view.addEventListener("load", () => window.__order.push("load"));
    addEventListener("message", (e) => {
      if (e.source !== view.contentWindow) return;
      if (e.data?.nswp === "here") window.__order.push(e.data.again ? "here again" : "here");
      if (e.data?.nswp === "menu" && e.data.world) window.__sizes.push(new TextEncoder().encode(JSON.stringify(e.data.world)).length);
    });
  });
  const order = () => client(() => window.__order);
  await client((to) => (document.getElementById("view").src = to), `${PLAIN}/silent`);
  await until(async () => (await order()).length > 0);
  check("again: a page that says nothing has no menu", await client(() => window.__client.below.speaks === false && window.__client.below.world === null), await order());
  hold = true;
  await client((to) => (document.getElementById("view").src = to), `${WORLD}/`);
  await until(async () => (await order()).filter((o) => o === "load").length > 1, 60000);
  check("again: the world said it was here before its own load was over", (await order()).slice(0, 3).join(", ") === "load, here, load", await order());
  await until(() => world()?.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  const kept = await until(() => client(() => window.__client.below.speaks && window.__client.below.world?.title === "The Gallery"), 5000);
  results["again: what the client heard, in order"] = await order();
  check("again: the world after it has its menu, once its own load is over too", !!kept, await order());
  await page.waitForTimeout(1500);
  check("again: it was asked, and answered once for its one load", (await order()).filter((o) => o === "here again").length === 1, await order());
  results["again: how large each description was, in bytes"] = await client(() => window.__sizes);
  check("again: with its rows on the client's bar", !!(await until(() => client(() => window.__client.below.port.view().hotbar.some((i) => i.id.startsWith("world:"))), 5000)));
  check("again: and the world draws no menu of its own", (await world().evaluate(() => document.querySelectorAll("nswp-hud").length)) === 0);
  await page.screenshot({ path: join(SHOTS, "menu-client-16-again.png") });
  await client((to) => (document.getElementById("view").src = to), `${PLAIN}/silent`);
  check("again: a silent page after it has no menu, though it is asked", !!(await until(() => client(() => window.__client.below.speaks === false && window.__client.below.world === null))));
  await page.waitForTimeout(1500);
  check("again: and still none a moment later", await client(() => window.__client.below.speaks === false), await order());
  await ctx.close();
};

// ---- Which visits to run, and running them. With no name, all of them, in this order.
const names = Object.keys(VISITS).filter((n) => !asked.length || asked.includes(n));
const began = Date.now();
const seconds = (from) => Math.round((Date.now() - from) / 1000);
/** Each visit that ran to its end: how many checks passed and failed, and how long it took. */
const ran = [];
let at = "";
let atBegan = 0;
let closing = false;

/**
 * The run was stopped from outside (a time limit, Ctrl-C), or its browser went away. That is not a result, and is
 * not said as one: no check is reported as failed for it. What was seen before the stop is printed, each visit that
 * ran to its end with its own count, and the exit code is not the one a failed check gives (1).
 */
const stop = (why, code) => {
  if (closing) return;
  closing = true;
  // A check that failed in the moment of the stop failed because of it: a page that had gone, a wait cut short.
  for (const name of [...fail]) {
    if (Date.now() - failedAt.get(name) > 5000) continue;
    results[name] = "not seen: the run was stopped";
    fail.splice(fail.indexOf(name), 1);
  }
  console.log(JSON.stringify(results, null, 2));
  const done = ran.map((r) => `${r.name} (${r.failed ? `${r.failed} FAILED, ` : ""}${r.unjudged ? `${r.unjudged} NOT JUDGED, ` : ""}${r.ok} ok, ${r.seconds} s)`);
  console.error(`\nSTOPPED after ${seconds(began)} s${at ? `, ${seconds(atBegan)} s into the visit "${at}"` : ""}: ${why}.`);
  console.error("This is not a result. Nothing here says the kit failed or passed in the visits that didn't run to their end.");
  console.error(`Ran to their end: ${done.join(", ") || "none"}.`);
  console.error(`Not run to their end: ${names.filter((n) => !ran.some((r) => r.name === n)).join(", ")}.`);
  console.error(`To run those alone: node trials/menu-client.mjs ${names.filter((n) => !ran.some((r) => r.name === n)).join(" ")}`);
  if (fail.length) console.error(`\nFailed before the stop, in a visit that ran to its end or well before it was cut: ${fail.length}\n- ${fail.join("\n- ")}`);
  process.exit(code);
};
for (const [signal, code] of [["SIGTERM", 143], ["SIGINT", 130], ["SIGHUP", 129]]) process.on(signal, () => stop(`it was told to stop (${signal})`, code));
browser.on("disconnected", () => stop("its browser went away", 3));

for (const name of names) {
  at = name;
  atBegan = Date.now();
  const before = { ok: Object.values(results).filter((r) => r === "ok").length, failed: fail.length, unjudged: unjudged.length };
  note(`${name}: begun, ${seconds(began)} s in (about ${ABOUT[name][0]} s)`);
  try {
    await VISITS[name]();
  } catch (e) {
    // Said with everything else, so that what was seen before it is not lost.
    check(`${name}/the visit ran to its end`, false, String(e).slice(0, 300));
  }
  const now = { name, ok: Object.values(results).filter((r) => r === "ok").length - before.ok, failed: fail.length - before.failed, unjudged: unjudged.length - before.unjudged, seconds: seconds(atBegan) };
  ran.push(now);
  note(`${name}: ${now.failed ? `${now.failed} FAILED, ` : ""}${now.unjudged ? `${now.unjudged} NOT JUDGED, ` : ""}${now.ok} ok, in ${now.seconds} s`);
}
at = "";
closing = true;
await browser.close();

results["how long each visit took, in seconds"] = Object.fromEntries(ran.map((r) => [r.name, r.seconds]));
// A said line has a strip of the sheet's own, and never lies over a thing that can be pressed: across every press
// this trial made, none was found over the thing it wanted.
check("no said line lay over anything this trial went to press", linesOver.length === 0, linesOver);
console.log(JSON.stringify(results, null, 2));
// Not a pass and not a failure: said by name, with why, whatever else happened.
if (unjudged.length) console.error(`\nNOT JUDGED: ${unjudged.length}\n- ${unjudged.map((n) => `${n}: ${results[n]["not judged"]}`).join("\n- ")}`);
if (fail.length) {
  console.error(`\nFAILED: ${fail.length}\n- ${fail.join("\n- ")}`);
  process.exit(1);
}
console.log(`\nall ${Object.values(results).filter((r) => r === "ok").length} checks passed${unjudged.length ? `, ${unjudged.length} NOT JUDGED` : ""}${names.length < Object.keys(VISITS).length ? ` (only ${names.join(", ")})` : ""}`);
