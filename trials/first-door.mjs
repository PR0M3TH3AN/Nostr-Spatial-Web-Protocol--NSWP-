// The card at somebody's first door (core `firstDoorWords`), in the reference Airlock, on a phone: two sentences, the
// address and the two ways, with the rest under "More"; the second door goes straight through. Nothing leaves this
// machine: the Airlock and the world behind the door are both answered here, the world announced by a throwaway key.
//   node scripts/build-sites.mjs airlock && node trials/first-door.mjs
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";
import { buildAirlockUrl, buildWorldEvent, encodeNaddr, finalizeEvent, WORLD_KIND } from "../packages/core/dist/index.js";
import { fulfill, ROOT, SEALED, SHOTS, siteRules } from "./lib.mjs";

const AIRLOCK = "https://airlock.first-door.test";
const WORLD = "https://cathedral.bitblocks.network";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
let failed = 0;
const check = (what, ok, seen = "") => (console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `: ${seen}`}`), ok || failed++);

const browser = await chromium.launch({ channel: "chrome", args: SEALED() });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const dist = join(ROOT, "sites/airlock/dist");
const rules = siteRules(dist);
await ctx.route(`${AIRLOCK}/**`, (route) => {
  const { pathname } = new URL(route.request().url());
  let file = join(dist, pathname);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) return fulfill(route, { status: 404, body: "" });
  return fulfill(route, { status: 200, headers: rules(pathname), contentType: TYPES[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
});
const world = (warning) => finalizeEvent(buildWorldEvent({ d: "cathedral", title: "The Cathedral", summary: "A nave to walk in.", url: `${WORLD}/`, modes: ["inline-3d", "immersive-vr"], ...(warning ? { contentWarning: warning } : {}) }), KEY);
const KEY = new Uint8Array(randomBytes(32));
let note = world();
const manifest = { schema: "nswp/manifest/0.3", publishers: { [note.pubkey]: { worlds: ["cathedral"] } }, worlds: { cathedral: { entry: { url: `${WORLD}/`, modes: ["inline-3d", "immersive-vr"] } } } };
// The world itself isn't what is tried here: its page is a blank one.
await ctx.route(`${WORLD}/**`, (route) =>
  new URL(route.request().url()).pathname === "/.well-known/nswp.json"
    ? fulfill(route, { status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify(manifest) })
    : fulfill(route, { status: 200, contentType: "text/html", body: "<title>There</title>" }),
);
await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
  ws.onMessage((raw) => {
    const [t, id] = JSON.parse(String(raw));
    if (t !== "REQ") return;
    ws.send(JSON.stringify(["EVENT", id, note]));
    ws.send(JSON.stringify(["EOSE", id]));
  }),
);

const door = buildAirlockUrl(`${AIRLOCK}/`, { naddr: encodeNaddr({ kind: WORLD_KIND, pubkey: note.pubkey, identifier: "cathedral", relays: [] }), url: `${WORLD}/` });
const page = await ctx.newPage();
await page.goto(door);
await page.locator("#continue").waitFor({ timeout: 30_000 });
const shown = await page.locator("section.card:not(#landing)").innerText();
check("two sentences: where it goes, and who they go as", shown.includes("This door goes to The Cathedral, at cathedral.bitblocks.network. You go as a guest."), shown);
check("the address stands by itself too", (await page.locator(".host").innerText()) === "cathedral.bitblocks.network");
const lines = await page.locator(".host").evaluate((host) => {
  const range = document.createRange();
  const out = [];
  const texts = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n; (n = texts.nextNode()); ) for (let i = 0; i < n.data.length; i++) {
    range.setStart(n, i), range.setEnd(n, i + 1);
    const top = Math.round(range.getBoundingClientRect().top);
    if (!out.length || out.at(-1).top !== top) out.push({ top, text: "" });
    out.at(-1).text += n.data[i];
  }
  return out.map((l) => l.text);
});
check("and where it takes two lines, it goes on after a dot", lines.length > 1 && lines.slice(0, -1).every((l) => l.endsWith(".")), lines.join(" / "));
check("the way in is Go in, beside Go back", (await page.locator(".actions").innerText()).replace(/\s+/g, " ") === "Go back Go in", await page.locator(".actions").innerText());
check("nothing else is in the way", !/Verified|Anonymous|Ask at each door|Checked in/.test(shown), shown);
check("it all fits on a phone", (await page.locator("section.card:not(#landing)").boundingBox()).height < 500);
await page.screenshot({ path: join(SHOTS, "first-door-1.png") });
await page.locator("#more summary").click();
const all = await page.locator("section.card:not(#landing)").innerText();
check("More has the rest, and where to be asked at every door", /After this one, doors that check out/.test(all) && /Verified for this site/.test(all) && /Ask at each door/.test(all), all);
await page.screenshot({ path: join(SHOTS, "first-door-2.png"), fullPage: true });
await page.locator("#continue").click();
await page.waitForURL(`${WORLD}/**`, { timeout: 15_000 });
check("Go in goes in", true);
await page.goto(door).catch(() => {});
await page.waitForURL(`${WORLD}/**`, { timeout: 15_000 }).then(() => check("the second door goes straight through", true), () => check("the second door goes straight through", false, page.url()));

// A world with a content warning, for somebody new: the warning is on the card itself, not under "More".
note = world("loud noises");
await page.goto(`${AIRLOCK}/`);
await page.evaluate(() => localStorage.clear());
await page.goto("about:blank");
await page.goto(door);
await page.locator("#continue").waitFor({ timeout: 30_000 });
check("a content warning stays in sight", (await page.locator("section.card:not(#landing)").innerText()).includes("Content warning: loud noises"));
await page.screenshot({ path: join(SHOTS, "first-door-3.png") });
await browser.close();
console.log(failed ? `first-door: ${failed} failed` : "first-door: all passed");
process.exit(failed ? 1 : 0);
