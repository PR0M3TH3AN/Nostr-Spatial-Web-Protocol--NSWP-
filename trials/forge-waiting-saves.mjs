// Two real tabs of one Chrome whose small storage is full: the list of saves that wait for the account is never replaced by
// an older one from the other tab, and never thrown away. Only the Forge's storage code runs, on an empty page.
//
//   node trials/forge-waiting-saves.mjs [another device.ts, to compare]
import { createServer } from "node:http";
import { resolve } from "node:path";
import { ROOT, SEALED } from "./lib.mjs";
const pw = await import(`${ROOT}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${ROOT}/node_modules/esbuild/lib/main.js`);
setTimeout(() => (console.error("stopped after 90 seconds"), process.exit(2)), 90_000).unref();
const from = resolve(process.argv[2] ?? `${ROOT}/sites/forge/src/device.ts`);
const out = await build({ stdin: { resolveDir: ROOT, contents: `import * as d from ${JSON.stringify(from)}; window.device = d;`, loader: "ts" }, bundle: true, write: false, format: "iife", logLevel: "error" });
const server = createServer((req, res) => {
  const script = req.url === "/page.js";
  res.writeHead(200, { "content-type": script ? "text/javascript" : "text/html" });
  res.end(script ? out.outputFiles[0].text : `<!doctype html><title>tab</title><script src="/page.js"></script>`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const at = `http://127.0.0.1:${server.address().port}/`;
const browser = await pw.chromium.launch({ channel: "chrome", args: [...SEALED("127.0.0.1")] });
const KEY = `forge:user:${"a".repeat(64)}:sending`, FULL = "forge:" + "b".repeat(64);
let bad = 0;
const check = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); bad += ok ? 0 : 1; console.log(ok ? "ok  " : "RED ", name, ok ? "" : JSON.stringify(got) + " instead of " + JSON.stringify(want)); };
const open = async (ctx) => { const p = await ctx.newPage(); await p.goto(at); await p.evaluate(() => device.near.ready); return p; };
const say = (p, list) => p.evaluate(async ([k, v]) => { device.near.setItem(k, v); await device.near.done; }, [KEY, JSON.stringify(list)]);
const add = (p, one) => p.evaluate(async ([k, one]) => { device.near.setItem(k, JSON.stringify([...JSON.parse(device.near.getItem(k) ?? "[]"), one])); await device.near.done; }, [KEY, one]);
const here = (p) => p.evaluate((k) => JSON.parse(device.near.getItem(k) ?? "[]"), KEY);
/** What a tab that opens now finds. */
const found = async (ctx) => { const p = await open(ctx), v = await here(p); await p.close(); return v; };
/** One old drawing, and then the storage is filled to its last character. */
const fill = (p) => p.evaluate((k) => {
  localStorage.setItem(k, "x".repeat(900_000));
  let n = 1 << 20, i = 0;
  while (n) { try { localStorage.setItem("fill" + i, "y".repeat(n)); i++; } catch { n >>= 1; } }
  try { localStorage.setItem("one", "1"); return false; } catch { return true; }
}, FULL);
const makeRoom = (p) => p.evaluate(async () => { const done = await device.moveOld(() => true); await device.near.done; return done; });
const visit = async (name, work) => { const ctx = await browser.newContext(); try { console.log(name); await work(ctx); } catch (e) { bad++; console.log("RED ", String(e).slice(0, 300)); } finally { await ctx.close(); } };
await visit("An idle tab finds room later", async (ctx) => {
  const one = await open(ctx);
  check("the small storage is full", await fill(one), true);
  await say(one, ["first"]);
  const idle = await open(ctx);
  await add(one, "second");
  await makeRoom(idle);
  check("both saves still wait", await found(ctx), ["first", "second"]);
  check("the first tab knows both", await here(one), ["first", "second"]);
});
await visit("Both tabs add one", async (ctx) => {
  const one = await open(ctx);
  await fill(one);
  const other = await open(ctx);
  await add(one, "first"); await other.waitForTimeout(300);
  await add(other, "second"); await one.waitForTimeout(300);
  await add(one, "third"); await one.waitForTimeout(300);
  check("all three wait", await found(ctx), ["first", "second", "third"]);
  await makeRoom(one); await makeRoom(other);
  check("and after there is room", await found(ctx), ["first", "second", "third"]);
});
await visit("Twenty times both move at once", async (ctx) => {
  const one = await open(ctx), other = await open(ctx);
  let lost = 0;
  for (let i = 0; i < 20; i++) {
    await one.evaluate(() => localStorage.clear());
    await fill(one);
    await say(one, ["a" + i]); await other.waitForTimeout(40);
    await Promise.all([add(one, "b" + i), makeRoom(other), makeRoom(one)]);
    const now = await found(ctx);
    if (JSON.stringify(now) !== JSON.stringify(["a" + i, "b" + i])) lost++;
    await one.evaluate(async (k) => { device.near.removeItem(k); await device.near.done; }, KEY); await other.waitForTimeout(40);
  }
  check("lists that lost a save", lost, 0);
});
await browser.close(); server.close();
console.log(bad ? `RED ${bad}` : "GREEN");
process.exit(bad ? 1 : 0);
