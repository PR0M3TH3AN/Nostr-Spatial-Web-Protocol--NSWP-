// What every trial here shares: where this repository is, and this machine's address on its own network, which is
// where the local sites are served (scripts/serve-local.mjs --lan --https). Nothing in a trial names a machine.
import { dirname, join } from "node:path";
import { isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";
import { anyAddress, lanAddress } from "../scripts/lan-address.mjs";
import { headersOf, withLocal } from "../scripts/site-headers.mjs";

/** The repository's own folder. */
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/**
 * This machine's address on its network: LOCAL_HOST if given, else the one the local sites are served at, chosen the
 * same way (scripts/lan-address.mjs: a private address, never a VPN's).
 */
export const HOST = process.env.LOCAL_HOST ?? lanAddress() ?? anyAddress() ?? "127.0.0.1";
/** Where screenshots go: a folder git doesn't keep. */
export const SHOTS = process.env.SHOTS ?? join(ROOT, ".shots");

/**
 * The content rules and other headers a built site's own host sends, for each path (`siteRules(dist)(url.pathname)`),
 * read from what its build wrote (scripts/site-headers.mjs, as the local server sends them). Every trial that serves
 * a site itself sends them, so it meets the rules the live site has: a trial that met none passed while every
 * Docent's body went undrawn on the live sites (PR 788).
 *
 * `standIns` maps a real address the rules name to the trial's stand-in for it (`{ "https://portal.bitblocks.network":
 * CLIENT }`): the stand-in is named beside the real one, as the local server names its local copies, and nothing else
 * in the rules changes.
 */
const rulesRead = new Map();
export const siteRules = (dist, standIns = {}) => {
  const key = `${dist}\n${JSON.stringify(standIns)}`;
  if (!rulesRead.has(key)) {
    const read = headersOf(dist);
    rulesRead.set(key, (path) => withLocal(read(path), standIns));
  }
  return rulesRead.get(key);
};

/**
 * Answer a routed request the way a host does: a HEAD gets the headers alone. Playwright's `route.fulfill` hands the
 * page whatever body it is given, HEAD or not (tried on Playwright 1.65: a 1.4 MB body came through a HEAD whole),
 * and the kit's freshness check (sdk `fresh.ts`) asks for the page and its script with HEAD a moment after a world
 * starts. Every trial that serves a site through a route answers with this. (A Node server needs nothing: it sends no
 * body to a HEAD, whatever is written.)
 */
export const fulfill = (route, answer = {}) => {
  if (route.request().method() !== "HEAD") return route.fulfill(answer);
  const { body: _body, path: _path, json, ...rest } = answer;
  return route.fulfill({ ...(json !== undefined && !rest.contentType ? { contentType: "application/json" } : {}), ...rest, body: "" });
};

/**
 * The dart blaster's note for a trial: its signed note (sites/items/dart-blaster.event.json) while that names the model
 * sites/items/items.json describes. When the description names a newer model, not signed yet (the official key signs
 * at the owner's word, after the release that carries the file), the description is signed here by a stand-in key
 * made from `who`, and the trial says so: so a trial always meets the model this checkout serves. Nothing is published.
 */
export async function blasterNote(who) {
  const { readFileSync } = await import("node:fs");
  const signed = JSON.parse(readFileSync(join(ROOT, "sites", "items", "dart-blaster.event.json"), "utf8"));
  const described = JSON.parse(readFileSync(join(ROOT, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
  const signedModel = signed.tags.find((t) => t[0] === "model")?.[3];
  if (!described || signedModel === described.model.sha256) return signed;
  const core = await import(`${ROOT}/packages/core/dist/index.js`);
  const { createHash } = await import("node:crypto");
  const standIn = new Uint8Array(createHash("sha256").update(`${who} stand-in maker`).digest());
  console.log(`The blaster's signed note names model ${signedModel?.slice(0, 8)}…, and items.json ${described.model.sha256.slice(0, 8)}…, not signed yet: this trial signs items.json's description with a stand-in key.`);
  return core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), standIn);
}

/**
 * In the room, as a visitor is now on arriving (protocol/06-rooms.md, "Arriving in the room"): for a page's own
 * `evaluate`, in a page of the kit's own worlds. It waits for the world's own join on arrival (some seconds at most),
 * and presses Join only where that didn't happen: a press while already in the room would leave it.
 */
export const JOIN_ROOM = async () => {
  for (let i = 0; i < 40 && !window.__nswpTest?.state?.room; i++) await new Promise((done) => setTimeout(done, 250));
  if (!window.__nswpTest?.state?.room) window.__nswpTest.controls.run("room-join");
};

/**
 * Chrome's switches for drawing with this computer's own graphics card, and for drawing without one. Not Chrome's own
 * `Vulkan` feature: without a window it fails to start, and the page loses its drawing context as it opens
 * (docs/backlog/headset-lost-context.md). WebGL goes through Vulkan all the same. But on the laptop each picture then takes longer, so a
 * trial that judges times against fixed ones adds the feature back, and opens a plain page first: trials/forge-empty-room.mjs.
 */
export const GRAPHICS = ["--enable-gpu", "--use-angle=vulkan", "--ignore-gpu-blocklist"];
export const SOFTWARE = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

/**
 * A sealed browser's arguments: no name resolves but the hosts given, the ones a trial serves for real (`HOST`,
 * `127.0.0.1`), Chrome asks nothing of anywhere in the background, and WebRTC offers this machine's own addresses,
 * not mDNS names a sealed browser can't look up. A trial that routes its page (`ctx.route`) gives no host: nothing is
 * resolved for a routed page. A page served on `127.0.0.1` without it there doesn't load at all (nswp-agents D286).
 * Every browser a trial launches is sealed (scripts/check-trials-sealed.mjs, run by `npm test`). A trial with
 * `--disable-features` of its own names WebRtcHideLocalIpsWithMdns in it too: Chrome may keep only one.
 */
export const SEALED = (...hosts) => [
  `--host-resolver-rules=MAP * ~NOTFOUND${hosts.map((h) => `, EXCLUDE ${h}`).join("")}`,
  "--disable-background-networking",
  "--disable-features=WebRtcHideLocalIpsWithMdns",
];
/**
 * A launch's options sealed for whichever engine `type` is (a Playwright `chromium`, `firefox` or `webkit`): Chrome
 * by `SEALED`; Firefox and WebKit, which take no resolver rules, by a proxy that isn't there (port 9 on this machine),
 * so whatever the trial's own routes don't answer, a socket included, fails, but the hosts given; Firefox looks up
 * no names ahead either.
 */
export const SEALED_LAUNCH = (type, opts = {}, ...hosts) =>
  type.name() === "chromium"
    ? { ...opts, args: [...SEALED(...hosts), ...(opts.args ?? [])] }
    : {
        ...opts,
        proxy: { server: "http://127.0.0.1:9", ...(hosts.length ? { bypass: hosts.join(",") } : {}) },
        ...(type.name() === "firefox" ? { firefoxUserPrefs: { "network.dns.disablePrefetch": true, "network.predictor.enabled": false, "network.prefetch-next": false, ...(opts.firefoxUserPrefs ?? {}) } } : {}),
      };
/** Names that never leave this machine: its own addresses, loopback, and the reserved names trials serve by route. */
const ON_MACHINE = new Set(["127.0.0.1", "localhost", "[::1]", "::1", HOST, ...Object.values(networkInterfaces()).flat().map((i) => i?.address).filter(Boolean)]);
export const onMachine = (url) => {
  try {
    const u = new URL(url);
    if (u.protocol === "data:" || u.protocol === "blob:") return true;
    const h = u.hostname.replace(/^\[|\]$/g, "");
    return ON_MACHINE.has(h) || ON_MACHINE.has(u.hostname) || /^127\./.test(h) || /\.(localhost|test|invalid)$/.test(h);
  } catch {
    return false;
  }
};
/**
 * Whether a launch leads every address there is to one port on this machine: its one resolver rule sends all names
 * there, with nothing excepted, and no proxy stands between. A trial that serves real names from its own server
 * launches so (trials/own-folder.mjs). It holds for that one browser, and is read from its launch as it is made, never
 * from a name, a list or a switch a trial can set: then a socket to any name ends here, whatever it carries.
 */
export const allLeadHere = ({ args = [], proxy } = {}) => {
  // As Chrome reads them: spaces around one don't count, one dash does as well as two, and after "--" none is read.
  const said = args.map((a) => String(a).trim());
  const rules = said.filter((a) => /^--?host-(resolver-)?rules\b/i.test(a));
  return rules.length === 1 && /^--host-resolver-rules=MAP \* 127\.0\.0\.1:\d+$/.test(rules[0]) && !proxy && said.includes("--no-proxy-server") && !said.some((a) => a === "--" || /^--?proxy-/i.test(a));
};
/** An address by its name, not in figures: only a name is led anywhere by a resolver rule. */
const byName = (url) => {
  try {
    const h = new URL(url).hostname.replace(/^\[|\]$/g, "");
    return h !== "" && !isIP(h);
  } catch {
    return false;
  }
};
/** The sockets a page asked for off this machine, which the seal left nowhere to go: said when the trial ends. */
export const sealedSockets = { refused: new Set(), here: new Set() };
process.on("exit", () => {
  if (sealedSockets.here.size) console.error(`sealed: sockets to real names, every one led to this machine: ${[...sealedSockets.here].join(", ")}`);
  if (sealedSockets.refused.size) console.error(`sealed: sockets asked for off this machine, and refused by the seal: ${[...sealedSockets.refused].join(", ")}`);
});
const guardPage = (page, here) =>
  page.on("websocket", (ws) => {
    if (onMachine(ws.url())) return;
    let origin = ws.url();
    try {
      origin = new URL(ws.url()).origin;
    } catch {}
    if (here && byName(ws.url())) return void sealedSockets.here.add(origin);
    sealedSockets.refused.add(origin);
    // Asked for is not gone out: under the seal an off-machine name finds no address. One that carries a frame has.
    const out = () => {
      console.error(`sealed: FAILED: a WebSocket to ${ws.url()} got past the seal and carried a frame; stopped`);
      process.exit(3);
    };
    ws.once("framesent", out);
    ws.once("framereceived", out);
  });
/**
 * Every context a trial's browser makes is watched as it is made (Playwright's own `chromium`, `firefox` and
 * `webkit`, patched once when this file is imported; every trial that launches a browser imports `SEALED` from it).
 * A WebSocket a page opens to anywhere off this machine that carries a frame, one opened in a worker (which
 * `routeWebSocket` doesn't see: nswp-agents' finding, 2026-12-11) included, stops the trial at once, exit 3. Those
 * the seal refused are listed when the trial ends. A socket the trial's own `routeWebSocket` answers never reaches
 * the network, and isn't seen here. In a browser whose launch leads every address to this machine (`allLeadHere`)
 * a socket to a name can't get out, and is only listed at the end; one to an address in figures is judged as ever.
 *
 * Nothing here answers a socket: any `routeWebSocket` on a context makes the page that opened the socket count as
 * pressed (`navigator.userActivation`), with no input at all, so a stand-in on every context would press every page
 * of every trial before the trial does (menu-client's launch, 2026-12-11). A trial about presses routes no socket of
 * the page it presses in: the seal keeps them off the network.
 */
export async function sealContext(ctx, here = false) {
  for (const page of ctx.pages()) guardPage(page, here);
  ctx.on("page", (page) => guardPage(page, here));
  return ctx;
}
const watchBrowser = (browser, here) => {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => sealContext(await newContext(options), here);
  browser.newPage = async (options) => {
    const ctx = await browser.newContext(options);
    const page = await ctx.newPage();
    page.once("close", () => void ctx.close().catch(() => {}));
    return page;
  };
  return browser;
};
{
  const pw = await import(`${ROOT}/node_modules/playwright-core/index.mjs`);
  for (const type of [pw.chromium, pw.firefox, pw.webkit]) {
    if (type.__nswpWatched) continue;
    type.__nswpWatched = true;
    const launch = type.launch.bind(type);
    const persistent = type.launchPersistentContext.bind(type);
    type.launch = async (options) => {
      const here = type === pw.chromium && allLeadHere(options);
      return watchBrowser(await launch(options), here);
    };
    type.launchPersistentContext = async (dir, options) => {
      const here = type === pw.chromium && allLeadHere(options);
      return sealContext(await persistent(dir, options), here);
    };
  }
}
/**
 * Set before a page's own scripts (`ctx.addInitScript(NO_ICE)`): its rooms ask nowhere for TURN servers (room.ts,
 * `ICE_FROM`), so a sealed trial can say nothing at all was asked of anywhere. Read only on a local address.
 */
export const NO_ICE = "window.__nswpTrial = Object.assign(window.__nswpTrial ?? {}, { iceFrom: null });";
/** Below this many frames a second a page's motion is too coarse to judge (two pages in software draw 4 to 5). */
export const MOTION_FPS = 20;
/** How many frames a second a world's page draws now, over `ms` (`__nswpTest.framesDrawn`). */
export const drawRate = async (page, ms = 2000) => {
  const a = await page.evaluate(() => window.__nswpTest.framesDrawn());
  const t = Date.now();
  await page.waitForTimeout(ms);
  const b = await page.evaluate(() => window.__nswpTest.framesDrawn());
  return Math.round(((b - a) * 10000) / (Date.now() - t)) / 10;
};

/**
 * Page frames, `count` of them, run in the page. A made-up headset (iwer) runs one headset frame for each of the page's
 * own animation frames, and reads its controllers' buttons and dispatches `selectstart`, `select` and `selectend` then:
 * three page frames hold at least two headset frames. A page that draws no frames (hidden) is waited on for a second.
 */
export const headsetFrames = (page, count = 3) =>
  page.evaluate(
    (count) =>
      new Promise((done) => {
        setTimeout(() => done(null), 1000);
        const step = () => (--count <= 0 ? done(null) : requestAnimationFrame(step));
        requestAnimationFrame(step);
      }),
    count,
  );

/**
 * Let go of a made-up controller's trigger, held let go until the headset has read it: its `select` is dispatched then,
 * from where that hand points. The pull is read first (headset frames before letting go), and nothing that comes next
 * (turning the hand to the next target, pulling again) can land before the release is read. Waiting a while alone
 * let a release and the next pull fall between two headset frames on a busy machine: no press, and the select came
 * later from where the hand pointed next (arm-menu-still's B and C, about half its runs, 2026-12-16).
 */
export async function releaseRead(page, side = "right") {
  await headsetFrames(page);
  await page.evaluate((side) => window.__xr.controllers[side].updateButtonValue("trigger", 0), side);
  // A press that leaves the page (a door taken) ends it here: the release was read.
  await headsetFrames(page).catch(() => null);
}

/**
 * The headset's menu opened as a visitor opens it (docs/backlog/headset-menu-on-the-arm.md): no controller button opens
 * it since the owner's word of 2026-12-09 ("Worlds should have access to all the face buttons"); the head tipped down
 * 30 degrees to the left forearm, its palm turned up ahead (the arch shows on it), the arch found by its words
 * (`console.sheet.whereIs("Menu")`) and pressed with the right trigger from beside the eyes. As trials/arm-menu-still.mjs
 * and trials/talk.mjs. The head and the left hand are left as they are, so the menu stays on the arm; the right hand is
 * left pointing at the arch. Answers the console's `describe()` once it is open on the arm, or what it was at the end.
 */
export async function openArmMenu(page, { waitMs = 5000 } = {}) {
  // The eyes' camera, found from the console's group (no eval: the worlds' content rules refuse it).
  await page.evaluate(() => {
    window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12));
    let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
    const rig = c.parent;
    rig.updateMatrixWorld(true);
    const eyes = c.getWorldPosition(c.position.clone());
    const at = rig.worldToLocal(eyes.clone().set(eyes.x - 0.06, eyes.y - 0.3, eyes.z - 0.32));
    const l = window.__xr.controllers.left;
    l.position.set(at.x, at.y, at.z);
    l.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);
  });
  const until = async (fn, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const v = await fn();
      if (v || Date.now() > end) return v;
      await page.waitForTimeout(150);
    }
  };
  const arch = await until(() => page.evaluate(() => window.__nswpTest.console.sheet?.whereIs("Menu") ?? null), waitMs);
  if (arch) {
    // Held a moment palm up, as the arch keeps to an arm turned up a moment (arm-up.ts).
    await page.waitForTimeout(400);
    await page.evaluate(
      (arch) => {
        let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
        const rig = c.parent;
        rig.updateMatrixWorld(true);
        const eyes = c.getWorldPosition(c.position.clone());
        const p = rig.worldToLocal(eyes.clone().set(eyes.x + 0.2, eyes.y - 0.2, eyes.z - 0.1));
        const d = rig.worldToLocal(eyes.clone().set(...arch)).sub(p).normalize();
        const w = 1 - d.z;
        const n = Math.hypot(d.y, -d.x, 0, w) || 1;
        const r = window.__xr.controllers.right;
        r.position.set(p.x, p.y, p.z);
        r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      },
      arch,
    );
    await headsetFrames(page);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(150);
    await releaseRead(page);
  }
  const open = await until(() => page.evaluate(() => { const d = window.__nswpTest.console.describe(); return d.open && d.mount === "wrist" ? d : null; }), waitMs);
  return open ?? { ...(await page.evaluate(() => window.__nswpTest.console.describe())), arch };
}
