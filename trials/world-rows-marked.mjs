// A world's rows marked as the world's in the menu its client draws (ui/port-below.ts, `mergeView`; ui/hud.ts): the
// stand-in client (trials/stand-in-client) framing a world of a few lines, speaking the menu's words by hand, whose rows
// say what a client's own might: "Sign in" and "Pay" on the bar and in Travel, "Wallet" in the Room tab, and "Pay" in a
// Shop of its own. At a desk and on an upright phone, what should hold:
//   - every row and key of the world's is drawn as the world's (its own look, `world`) and says whose it is to a screen
//     reader ("Sign in, from A world");
//   - the client's own keys are never so marked, and the world's keys stand after all of them on the bar, behind a line;
//   - in a tab both fill, the world's rows stand below the client's own, under the world's name;
// and pictures of the bar and the Travel tab, for the orchestrator.
// What is real: the kit's menu as the stand-in client draws it, in a real Chrome. The world is a stand-in. No name
// resolves but these, which are served here.
//
//   npm run trial -- trials/world-rows-marked.mjs
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const CLIENT = "https://client.localhost";
const WORLD = "https://world.localhost";
const NAME = "A world";
const shots = join(SHOTS, "world-rows-marked");
mkdirSync(shots, { recursive: true });
const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#203040}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/"></iframe>
<script type="module" src="/app.js"></script>`;
// The world: the menu's words alone, by hand, as any page may say them. Said until the client answers.
const row = (id, label, more = {}) => ({ id, label, short: label, kind: "button", ...more });
const worldPage = `<!doctype html><meta charset="utf-8"><title>${NAME}</title><body style="margin:0;background:#2a4a2a"><script>
const world = { title: ${JSON.stringify(NAME)}, level: "full", corner: "top-left", keys: true, state: {}, target: [], loading: null, sections: [
  { id: "travel", label: "Travel", icon: "door", rows: [${[row("fake-sign", "Sign in", { icon: "you", bar: true }), row("fake-pay", "Pay", { bar: true })].map((r) => JSON.stringify(r)).join(",")}] },
  { id: "room", label: "Room", icon: "room", rows: [${JSON.stringify(row("fake-wallet", "Wallet"))}] },
  { id: "shop", label: "Shop", icon: "save", rows: [${JSON.stringify(row("shop-pay", "Pay"))}] },
] };
addEventListener("message", (e) => {
  if (e.source !== parent || e.data?.nswp !== "menu") return;
  if (e.data.has === true) { clearInterval(again); parent.postMessage({ nswp: "menu", world }, "*"); }
});
const here = () => parent.postMessage({ nswp: "here", at: "/", menu: 1 }, "*");
const again = setInterval(here, 300);
here();
</script>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("world-rows-marked: over five minutes, stopped: something waited with no end");
  process.exit(2);
}, 5 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND"] });
const look = async (name, viewport) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport, ...(viewport.width < 600 ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === CLIENT) return url.pathname === "/app.js" ? fulfill(route, { status: 200, contentType: "text/javascript", body: clientJs }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: "text/html", body: clientPage }) : fulfill(route, { status: 404, body: "" });
    if (url.origin === WORLD && url.pathname === "/") return fulfill(route, { status: 200, contentType: "text/html", body: worldPage });
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${CLIENT}/`, { timeout: 60000 });
  // Up once the world's keys are on the client's bar.
  const signKey = page.getByRole("button", { name: `Sign in, from ${NAME}` }).first();
  await signKey.waitFor({ timeout: 30000 }).catch(() => {});
  // The bar: every key in order, whose it is, and where the line between theirs falls.
  const bar = await page.locator("nswp-hud").first().evaluate((hud) => {
    const root = hud.shadowRoot ?? hud;
    const nav = root.querySelector(".hotbar");
    return nav ? [...nav.children].map((c) => (c.tagName === "I" ? "|" : `${c.getAttribute("aria-label")}${c.classList.contains("world") ? " [world]" : ""}`)) : null;
  }, null, { timeout: 5000 }).catch(() => null);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shots, `${name}-bar.png`) });
  // The Travel tab: the menu up on it, by the client's own button for the menu.
  await page.getByRole("button", { name: "Menu" }).first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(800);
  const travelTab = page.getByRole("tab", { name: /Travel/ }).first();
  if (await travelTab.isVisible({ timeout: 2000 }).catch(() => false)) await travelTab.click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const rows = await page.locator("nswp-hud").first().evaluate((hud) => {
    const root = hud.shadowRoot ?? hud;
    return [...root.querySelectorAll(".from, button.row")].map((b) => (b.tagName === "P" ? `# ${b.textContent}` : `${b.getAttribute("aria-label") ?? b.textContent?.trim()}${b.classList.contains("world") ? " [world]" : ""}`));
  }, null, { timeout: 5000 }).catch(() => null);
  await page.screenshot({ path: join(shots, `${name}-travel.png`) });
  await ctx.close();
  return { name, bar, rows, errors };
};

const desk = await look("desk", { width: 1100, height: 700 });
const phone = await look("phone", { width: 390, height: 844 });
results.seen = [desk, phone];
for (const v of [desk, phone]) {
  const bar = v.bar ?? [];
  const keys = bar.filter((k) => k !== "|");
  const firstWorld = keys.findIndex((k) => k.endsWith("[world]"));
  check(`${v.name}: the world's keys are marked as the world's and say whose they are`, keys.some((k) => k === `Sign in, from ${NAME} [world]`) && keys.some((k) => k === `Pay, from ${NAME} [world]`), bar);
  check(`${v.name}: the client's own keys are never marked, and stand before all of the world's, a line between`, firstWorld > 0 && keys.slice(0, firstWorld).every((k) => !k.endsWith("[world]")) && keys.slice(firstWorld).every((k) => k.endsWith("[world]") || !k.includes(NAME)) && bar.indexOf("|") === bar.indexOf(keys[firstWorld]) - 1, bar);
  const rows = v.rows ?? [];
  const nameAt = rows.indexOf(`# ${NAME}`);
  check(`${v.name}: in Travel, the world's rows stand below the client's own, under its name, each marked`, nameAt > 0 && rows.slice(0, nameAt).every((r) => !r.endsWith("[world]")) && rows.slice(nameAt + 1).filter((r) => !r.startsWith("#")).every((r) => r.endsWith("[world]")) && rows.includes(`Sign in, from ${NAME} [world]`), rows);
  check(`${v.name}: no page errors`, v.errors.length === 0, v.errors);
}
await browser.close();
console.log(JSON.stringify(results, null, 1));
console.log(`pictures: ${["desk", "phone"].flatMap((n) => [join(shots, `${n}-bar.png`), join(shots, `${n}-travel.png`)]).join(" ")}`);
if (fail.length) {
  console.error(`world-rows-marked: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("world-rows-marked: as expected");
