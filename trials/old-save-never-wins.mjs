// A save from an older device never replaces a newer one (packages/sdk/src/saves.ts; docs/backlog/
// saves-kept-by-more-relays.md): two devices (two browser contexts, each with its own storage) in a real Chrome, a relay
// that can go away, and the kit's own menu, pressed with a real mouse.
//
//   1. played on A, then further on B; A opened with the relay away: it plays from A's copy and says so; the relay comes
//      back and A leaves: what B did is still what the account has;
//   2. A plays on while the relay is away, and is opened again once it is back: A's goes up, B's is kept, and the menu
//      says so and offers it under You;
//   3. that row, pressed twice: the world opens again with B's, the account has it, and A's is offered in its place.
//
// What is real: the kit's saves, relay book and menu, from this checkout, Chrome's storage and its reload. Made up: the
// relay (kept in this process), and the signer, with a key of its own. A picture of the row goes to SHOTS.
//
//   npm run trial -- trials/old-save-never-wins.mjs
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, SEALED, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${ROOT}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${ROOT}/node_modules/esbuild/lib/main.js`);
const { getConversationKey, getPublicKey, openSave } = await import(`${ROOT}/packages/core/dist/index.js`);
setTimeout(() => (console.error("old-save-never-wins: over 4 minutes, stopped"), process.exit(2)), 240_000).unref();
mkdirSync(SHOTS, { recursive: true });

const SITE = "https://world.test";
const bundle = await build({
  stdin: {
    resolveDir: ROOT,
    loader: "ts",
    contents: `
      import { finalizeEvent, getConversationKey, getPublicKey, openSave, saveAddress, sealSave } from "./packages/core/src/index.ts";
      import { createSaves } from "./packages/sdk/src/saves.ts";
      import { addSavesControls } from "./packages/sdk/src/ui/identity.ts";
      import { createControls } from "./packages/sdk/src/ui/model.ts";
      import { mountHud } from "./packages/sdk/src/ui/hud.ts";
      const KEY = new Uint8Array(32).fill(7), me = getPublicKey(KEY), mine = getConversationKey(KEY, me), world = "${SITE}";
      const signer = {
        state: "unlocked", pubkey: me,
        save: async (slot, data) => finalizeEvent(sealSave({ conversationKey: mine, world, slot, data, now: Date.now() / 1000 }), KEY),
        find: async (slot) => saveAddress(mine, world, slot),
        open: async (event) => openSave(event, { conversationKey: mine, pubkey: me, world }),
      };
      const controls = createControls({ title: "The world" });
      const said = [];
      controls.onSay((t) => said.push(t));
      const saves = createSaves({ signer, relays: ["wss://relay.test"], onNews: (words) => controls.say(words) });
      addSavesControls(controls, { saves: () => saves });
      mountHud(controls);
      window.trial = { saves, controls, said, opened: saves.load() };
    `,
  },
  bundle: true, write: false, format: "iife", target: "es2022", logLevel: "error",
});

const KEY = new Uint8Array(32).fill(7);
const me = getPublicKey(KEY);
let held = null; // the relay keeps the newest, as a relay does
let away = false;
const account = () => (held ? openSave(held, { conversationKey: getConversationKey(KEY, me), pubkey: me, world: SITE })?.data : null);

const checks = [];
const check = (name, ok, saw) => (checks.push(!!ok), console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` · ${JSON.stringify(saw)}`}`));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const until = async (ask, ms = 25_000) => {
  for (const end = Date.now() + ms; ; await sleep(150)) {
    const got = await Promise.resolve().then(ask).catch(() => null);
    if (got || Date.now() > end) return got;
  }
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED()] });
const errors = [];
const device = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    if (away || !ws.url().startsWith("wss://relay.test")) return void ws.close();
    ws.onMessage((raw) => {
      if (away) return;
      const [type, a, ...rest] = JSON.parse(String(raw));
      if (type === "EVENT") {
        if (a.kind === 37304 && (!held || a.created_at > held.created_at)) held = a;
        ws.send(JSON.stringify(["OK", a.id, true, ""]));
      } else if (type === "REQ") {
        if (held && rest.some((f) => f.kinds?.includes(37304))) ws.send(JSON.stringify(["EVENT", a, held]));
        ws.send(JSON.stringify(["EOSE", a]));
      }
    });
  });
  await ctx.route("**/*", (route) => {
    const at = new URL(route.request().url());
    if (at.origin !== SITE) return route.abort();
    return at.pathname === "/page.js"
      ? fulfill(route, { status: 200, contentType: "text/javascript", body: bundle.outputFiles[0].text })
      : fulfill(route, { status: 200, contentType: "text/html", body: `<!doctype html><meta charset="utf-8"><title>world</title><style>html,body{margin:0;height:100%;background:#1c2733}</style><script src="/page.js" defer></script>` });
  });
  return {
    open: async () => {
      const page = await ctx.newPage();
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
      await page.goto(`${SITE}/`);
      const got = await page.evaluate(() => window.trial.opened);
      return { page, got };
    },
  };
};
const save = (page, text) => page.evaluate((t) => window.trial.saves.save(t, undefined, { now: true }), text);
const said = (page) => page.evaluate(() => window.trial.said);
const rows = (page) => page.evaluate(() => (window.trial.controls.view().sections.find((s) => s.id === "you")?.items ?? []).filter((i) => i.id.startsWith("other-save")).map((i) => i.label));

try {
  const [A, B] = [await device(), await device()];
  // ---- 1.
  let a = await A.open();
  const first = await save(a.page, "from A");
  check("played on A: kept with the account", first.kept === "account" && account() === "from A", { first, account: account() });
  await a.page.close();
  await sleep(1100);
  const b = await B.open();
  check("B goes on from it", b.got?.data === "from A", b.got);
  await sleep(1100);
  await save(b.page, "further, on B");
  check("and further: the account has B's", account() === "further, on B", account());
  await b.page.close();

  away = true;
  a = await A.open();
  check("A, with the relay away: plays from its own copy, and says so", a.got?.data === "from A" && a.got.away === true && (await said(a.page)).some((t) => /couldn't be reached/.test(t)), { got: a.got, said: await said(a.page) });
  away = false;
  await a.page.evaluate(() => window.trial.saves.flush());
  await a.page.goto("about:blank");
  await sleep(1000);
  check("the relay back and A left: the account still has B's", account() === "further, on B", account());
  await a.page.close();

  // ---- 2.
  away = true;
  a = await A.open();
  const offline = await save(a.page, "and on, on A");
  check("A plays on with the relay away: kept on the device", offline.kept === "device", offline);
  await a.page.close();
  away = false;
  a = await A.open();
  check("opened again: A's own is used, and B's is offered", a.got?.data === "and on, on A" && (await rows(a.page)).length === 1, { got: a.got, rows: await rows(a.page) });
  check("and the menu says so", (await said(a.page)).some((t) => /from another device too/.test(t)), await said(a.page));
  // This slot went to the relay less than five minutes ago, so it would wait: sent now, as it is when the page is left.
  await a.page.evaluate(() => window.trial.saves.flush());
  check("A's goes up", await until(() => account() === "and on, on A"), account());

  // ---- 3.
  const { page } = a;
  await page.keyboard.press("m");
  await sleep(700);
  const tab = page.getByRole("tab", { name: "You" }).or(page.getByRole("button", { name: "You", exact: true })).first();
  await tab.click({ timeout: 5000 });
  const row = page.getByRole("button", { name: /Use your other save/ }).first();
  await row.waitFor({ timeout: 5000 });
  await sleep(500);
  await page.screenshot({ path: join(SHOTS, "old-save-row.png") });
  const press = async (it) => {
    const box = await it.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  await press(row);
  const sure = page.getByRole("button", { name: "Yes, use that save" }).first();
  await sure.waitFor({ timeout: 5000 });
  await sleep(300);
  await page.screenshot({ path: join(SHOTS, "old-save-row-sure.png") });
  check("one press only asks", account() === "and on, on A", account());
  await sleep(1100);
  await Promise.all([page.waitForEvent("load", { timeout: 20_000 }), press(sure)]);
  const now = await page.evaluate(() => window.trial.opened);
  check("pressed again: the world opens again with B's", now?.data === "further, on B", now);
  check("the account has it", account() === "further, on B", account());
  check("and A's is offered in its place", (await page.evaluate(() => window.trial.saves.others().map((o) => o.data))).join() === "and on, on A", await rows(page));
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
const bad = checks.filter((ok) => !ok).length;
console.log(bad ? `old-save-never-wins: ${bad} of ${checks.length} failed` : `old-save-never-wins: all ${checks.length} checks passed`);
process.exit(bad ? 1 : 0);
