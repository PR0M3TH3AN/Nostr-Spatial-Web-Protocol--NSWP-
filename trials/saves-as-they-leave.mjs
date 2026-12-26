// A save reaches the visitor's account as they leave (packages/sdk/src/saves.ts): in a real Chrome, with a relay that is
// 150 ms away. A save goes to relays at most every five minutes, so what matters is the way out:
//   1. the first save of a visit goes at once, and one a moment later waits;
//   2. leaving by a door (the kit's own way out) sends the one waiting, before the page is gone;
//   3. going to another address, or closing the tab: the one waiting gets out where the relay's connection is still
//      open (30 s after it was last used). Where it was let go there is no time to open one: this device has the save,
//      and another is behind until the world is next opened here;
//   4. a crash loses nothing on this device: the world opened again has it, and sends it when it is due.
// What is real: the kit's saves, relay book and doors, from this checkout, Chrome's own unloading and its storage. Made
// up: the relay (kept in this process, on this machine), the way home, and the signer, with a key of its own.
//
//   npm run trial -- trials/saves-as-they-leave.mjs
import { createServer } from "node:https";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ROOT, HOST, SEALED } from "./lib.mjs";
const pw = await import(`${ROOT}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${ROOT}/node_modules/esbuild/lib/main.js`);
const { WebSocketServer } = await import(`${ROOT}/node_modules/ws/wrapper.mjs`);
setTimeout(() => (console.error("saves-as-they-leave: stopped after 5 minutes"), process.exit(2)), 300_000).unref();

const AWAY_MS = 150;
// The kit dials no relay whose address is a number, so the one here has a name, which only this browser knows.
const RELAY = "relay.trial.test";
const page = await build({
  stdin: {
    resolveDir: ROOT,
    contents: `
      import { finalizeEvent, getConversationKey, getPublicKey, openSave, saveAddress, sealSave } from "./packages/core/src/index.ts";
      import { createSaves } from "./packages/sdk/src/saves.ts";
      import { portal } from "./packages/sdk/src/index.ts";
      const KEY = new Uint8Array(32).fill(7), me = getPublicKey(KEY), mine = getConversationKey(KEY, me), world = "https://world.example";
      const signer = {
        state: "unlocked", pubkey: me,
        save: async (slot, data) => finalizeEvent(sealSave({ conversationKey: mine, world, slot, data, now: Date.now() / 1000 }), KEY),
        find: async (slot) => saveAddress(mine, world, slot),
        open: async (event) => openSave(event, { conversationKey: mine, pubkey: me, world }),
      };
      window.trial = { saves: createSaves({ signer, relays: ["wss://${RELAY}:" + location.port + "/relay"] }), home: () => portal.home({ airlock: location.origin + "/airlock" }) };
    `,
    loader: "ts",
  },
  bundle: true,
  write: false,
  format: "iife",
  logLevel: "error",
});
const { getConversationKey, getPublicKey, openSave } = await import(`${ROOT}/packages/core/dist/index.js`);
const KEY = new Uint8Array(32).fill(7);
const me = getPublicKey(KEY);
/** What the relay holds, newest first, opened. */
let kept = [];
const inAccount = () => {
  const newest = [...kept].sort((a, b) => b.created_at - a.created_at)[0];
  return newest ? openSave(newest, { conversationKey: getConversationKey(KEY, me), pubkey: me, world: "https://world.example" })?.data : null;
};
const tls = join(homedir(), ".config", "nswp", "dev-https");
const server = createServer({ key: readFileSync(join(tls, "key.pem")), cert: readFileSync(join(tls, "cert.pem")) }, (req, res) => {
  const script = req.url === "/page.js";
  res.writeHead(200, { "content-type": script ? "text/javascript" : "text/html", "cache-control": "no-store" });
  res.end(script ? page.outputFiles[0].text : req.url === "/" ? `<!doctype html><title>world</title><script src="/page.js"></script>` : "<!doctype html><title>elsewhere</title>");
});
const later = (fn) => setTimeout(fn, AWAY_MS);
const relay = new WebSocketServer({ noServer: true });
server.on("upgrade", (req, socket, head) => later(() => !socket.destroyed && relay.handleUpgrade(req, socket, head, (ws) => {
  ws.on("message", (raw) => {
    const [type, a] = JSON.parse(String(raw));
    // Half the way there and half back: an event is held once it has come, whether or not anyone waits to hear so.
    setTimeout(() => {
      if (type === "EVENT") {
        kept.push(a);
        ws.send(JSON.stringify(["OK", a.id, true, ""]));
      } else if (type === "REQ") {
        const kinds = JSON.parse(String(raw)).slice(2).flatMap((f) => f.kinds ?? []);
        for (const e of kept.filter((k) => kinds.includes(k.kind))) ws.send(JSON.stringify(["EVENT", a, e]));
        ws.send(JSON.stringify(["EOSE", a]));
      }
    }, AWAY_MS / 2);
  });
})));
await new Promise((ok) => server.listen(Number(process.env.PORT ?? 4391), "0.0.0.0", ok));
const SITE = `https://${HOST}:${server.address().port}`;

const checks = [];
const check = (name, ok, saw) => (checks.push({ name, ok: !!ok }), console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` · ${JSON.stringify(saw)}`}`));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Sealed as every trial is, with the relay's one name ahead of the rule that sends every other name nowhere.
const named = (arg) => arg.replace("--host-resolver-rules=", `--host-resolver-rules=MAP ${RELAY} ${HOST}, `);
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST).map(named)] });
/** A visit with one save sent and a newer one waiting, `quietMs` after it: past 30 s the relay's connection is let go. */
const visit = async (context, quietMs = 0) => {
  kept = [];
  const p = await context.newPage();
  await p.goto(`${SITE}/`);
  const first = await p.evaluate(() => window.trial.saves.save("one"));
  await sleep(Math.max(1100, quietMs));
  const second = await p.evaluate(() => window.trial.saves.save("two"));
  return { p, first, second };
};
const fresh = () => browser.newContext({ ignoreHTTPSErrors: true });
try {
  let c = await fresh();
  let v = await visit(c);
  check("1. the first save goes to their account at once", v.first.kept === "account", v.first);
  check("1. one a moment later waits, and says so", v.second.kept === "device" && v.second.later === true && inAccount() === "one", { ...v.second, account: inAccount() });

  for (const [how, quiet] of [["a moment after it", 0], ["with the relay's connection long let go", 32_000]]) {
    v = await visit(c = await fresh(), quiet);
    const from = Date.now();
    await v.p.evaluate(() => void window.trial.home());
    await v.p.waitForURL(/airlock/, { timeout: 10_000 });
    const took = Date.now() - from;
    await sleep(500);
    check(`2. by a door, ${how}: the newest is in their account`, inAccount() === "two", { account: inAccount(), took });
    check(`2. by a door, ${how}: they are held up for a second at most`, took < 2000, { took });
    await c.close();
  }

  const said = {};
  for (const [how, quiet, go] of [
    ["another address", 0, (p) => p.goto(`${SITE}/elsewhere`)],
    ["the tab closed", 0, (p) => p.close()],
    ["another address, connection let go", 32_000, (p) => p.goto(`${SITE}/elsewhere`)],
    ["the tab closed, connection let go", 32_000, (p) => p.close()],
  ]) {
    v = await visit(c = await fresh(), quiet);
    await go(v.p);
    await sleep(1500);
    said[how] = inAccount() === "two" ? "sent" : "not sent: this device has it";
    if (!quiet) check(`3. ${how}: the newest is in their account`, inAccount() === "two", inAccount());
    // Either way this device has it.
    const again = await c.newPage();
    await again.goto(`${SITE}/`);
    const back = await again.evaluate(() => window.trial.saves.load());
    check(`3. ${how}: opened again here, nothing is lost`, back?.data === "two", back);
    await c.close();
  }
  console.log(`3. reached their account: ${JSON.stringify(said)}`);

  v = await visit(c = await fresh());
  const cdp = await c.newCDPSession(v.p);
  // The page is gone before it can answer, so its answer isn't waited for.
  void cdp.send("Page.crash").catch(() => {});
  await sleep(1000);
  check("4. a crash: their account has the one before", inAccount() === "one", inAccount());
  const again = await c.newPage();
  await again.goto(`${SITE}/`);
  const back = await again.evaluate(() => window.trial.saves.load());
  check("4. a crash: opened again here, nothing is lost", back?.data === "two" && back.from === "device", back);
  await again.evaluate(() => void window.trial.home());
  await again.waitForURL(/airlock/, { timeout: 10_000 });
  await sleep(500);
  check("4. a crash: and it reaches their account when they next leave", inAccount() === "two", inAccount());
} finally {
  await browser.close();
  server.close();
}
const bad = checks.filter((k) => !k.ok).length;
console.log(bad ? `saves-as-they-leave: ${bad} of ${checks.length} failed` : `saves-as-they-leave: all ${checks.length} checks passed`);
process.exit(bad ? 1 : 0);
