// The live sites after a deploy, read-only: each is on the kit this repository is at (or WANT=<a version>),
// the page that keeps the screen is the way in, and BitLogin's real panel opens and closes. Read-only: nobody signs in, no account is made, and websockets are
// refused, so nothing reaches a relay. BitLogin's real panel is opened, looked at, and closed.
import { SEALED, ROOT as NSWP, HOST, SHOTS } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const WANT = process.env.WANT ?? (await import(`${NSWP}/packages/core/dist/index.js`)).KIT_VERSION;
const PORTAL = "https://portal.bitblocks.network", SIGNIN = "https://bitlogin.network";
const r = {}; const bad = [];
const want = (name, got, expected) => { r[name] = got; if (JSON.stringify(got) !== JSON.stringify(expected)) bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(expected)}`); };
r.marks = {};
for (const name of ["gallery", "grove", "tour", "arcade", "observatory", "workshop", "library", "cathedral", "starter", "foundry", "portal"]) {
  try {
    const res = await fetch(name === "portal" ? `${PORTAL}/walk/` : `https://${name}.bitblocks.network/`);
    const mark = /<meta name="nswp-built" content="([^"]*)">/.exec(await res.text())?.[1] ?? null;
    r.marks[name] = mark?.split(" ")[0] ?? `none (${res.status})`;
    if (!mark?.startsWith(WANT)) bad.push(`${name}: page mark ${mark}`);
  } catch (e) { r.marks[name] = String(e).slice(0, 80); bad.push(`${name}: ${r.marks[name]}`); }
}
const shellHeaders = await fetch(`${PORTAL}/shell/`).then((x) => x.headers.get("permissions-policy") ?? "");
want("0 the page that keeps the screen hands passkeys to the sign-in address", /publickey-credentials-get=\(self "https:\/\/bitlogin\.network"\)/.test(shellHeaders), true);
// Sealed to the two live addresses it reads, and nothing else.
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(new URL(PORTAL).hostname, new URL(SIGNIN).hostname), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const [name, opts, start] of [["desktop", { viewport: { width: 1440, height: 900 } }, "/walk/"], ["mobile", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36" }, "/shell/"]]) {
  const ctx = await browser.newContext(opts);
  await ctx.routeWebSocket(/^wss:\/\//, (ws) => ws.close());
  const page = await ctx.newPage();
  const popups = []; const errors = [];
  // How often the panel's own Close didn't close it, and a press outside had to. That press also puts the menu
  // away, so a check after it that wants the menu back says more about the trial than about the site.
  let closedOutside = 0;
  page.on("popup", (p) => popups.push(p.url()));
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
  // What the run sends that isn't a plain read: said, so a report can say this read-only trial stayed read-only.
  const sent = [];
  page.on("request", (q) => { if (!["GET", "HEAD", "OPTIONS"].includes(q.method())) sent.push(`${q.method()} ${new URL(q.url()).origin}${new URL(q.url()).pathname}`.slice(0, 120)); });
  await page.goto(`${PORTAL}${start}`, { timeout: 90000 });
  const frame = () => page.frames().find((f) => f.parentFrame() === page.mainFrame() && new URL(f.url()).origin !== SIGNIN);
  const until = async (fn, ms = 180000) => { const end = Date.now() + ms; while (Date.now() < end) { try { const g = await fn(); if (g) return g; } catch {} await page.waitForTimeout(400); } return null; };
  await until(() => frame()?.evaluate(() => window.__bitportalTest?.state?.ready === true));
  want(`${name} 1 the room is inside the page that keeps the screen`, [new URL(page.url()).pathname, frame() ? new URL(frame().url()).pathname : null], ["/shell/", "/walk/"]);
  const rowsOf = (t) => frame().evaluate((t) => window[t]?.controls?.view().sections.find((s) => s.id === "you")?.items.map((i) => i.label) ?? null, t);
  // The menu is the shell's own, in the top page, over the room and every world (BitPortal 251): which tab is up, or null.
  const sheet = async () => { const open = await page.locator(".shell-menu").getByRole("button", { name: "Close", exact: true }).isVisible().catch(() => false); return open ? ((await page.locator('.shell-menu [role="tab"][aria-selected="true"]:visible').first().innerText({ timeout: 1500 }).catch(() => "?")).trim()) : null; };
  // The shell keeps BitLogin's panel between openings, so that the next one is up at once: closed, its box stays,
  // marked `data-kept`. A kept box is a closed panel, and is read as one here. (It used to be read as open: the
  // trial then never saw the panel close, pressed outside to close it, and that press put the menu away.)
  const panel = () => page.evaluate(() => { const box = document.querySelector(".shell-panel"); if (!box || "kept" in box.dataset) return null; const b = box.getBoundingClientRect(); return { src: box.querySelector("iframe").src, waiting: "waiting" in box.dataset, size: [Math.round(b.left), Math.round(b.width), Math.round(innerHeight - b.bottom), Math.round(b.height)] }; });
  // What is left of a closed panel: nothing at all, or a kept box that can't be seen and takes no press. Asked of
  // the page as it is drawn: what the browser says of the box, and what is on top at the box's own middle.
  const closedPanel = () => page.evaluate(() => {
    const box = document.querySelector(".shell-panel");
    if (!box) return "gone";
    if (!("kept" in box.dataset)) return "still open";
    const style = getComputedStyle(box);
    const at = box.getBoundingClientRect();
    const top = at.width && at.height ? document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2) : null;
    const seen = style.visibility !== "hidden" && style.display !== "none";
    const pressed = style.pointerEvents !== "none" || (!!top && box.contains(top));
    return seen || pressed ? `kept, but ${[seen ? "it can be seen" : "", pressed ? "it takes presses" : ""].filter(Boolean).join(" and ")}` : "kept, unseen, taking no press";
  });
  const CLOSED = ["gone", "kept, unseen, taking no press"];
  const panelFrame = () => page.frames().find((f) => f.url().startsWith(`${SIGNIN}/connect/panel/`));
  // A row of You, pressed in the shell's own menu: its mark ("Menu" and more), its You tab, then the row.
  const openRow = async (_t, label) => { const menu = page.locator(".shell-menu"); if ((await sheet()) === null) { await menu.getByRole("button", { name: /^Menu/ }).first().click(); await page.waitForTimeout(700); } await menu.getByRole("tab", { name: /^You/ }).first().click(); await page.waitForTimeout(700); try { await menu.getByRole("button", { name: label }).first().click({ timeout: 10000 }); } catch (e) { console.log("You's rows, as the shell shows them:", JSON.stringify((await menu.locator("button:visible").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 40))); throw e; } const up = await until(async () => { const p = await panel(); return p && !p.waiting ? p : null; }, 12000); await page.waitForTimeout(3000); return up; };
  const closePanel = async () => { const pf = panelFrame(); const x = pf?.getByRole("button", { name: /close|×/i }).first(); if (x && (await x.count())) await pf.evaluate(() => void setTimeout(() => [...document.querySelectorAll("button")].find((b) => /close|×/i.test(b.getAttribute("aria-label") ?? b.textContent))?.click(), 0)).catch(() => null); if (!(await until(async () => (await panel()) === null, 4000))) { closedOutside++; await page.mouse.click(5, 5); await until(async () => (await panel()) === null, 4000); } await page.waitForTimeout(600); };
  const says = async () => (await panelFrame()?.evaluate(() => document.body.innerText.replace(/\s+/g, " ").trim().slice(0, 260)).catch(() => null)) ?? null;
  // ---- the room's Sign in: BitLogin's real panel, no window. The room inside the shell draws no menu of its own
  // (BitPortal 251): the visitor's menu is the shell's, in the top page (`.shell-menu`), and its You has the Sign in.
  const shellMenu = page.locator(".shell-menu");
  const shellRows = () => shellMenu.getByRole("button").allTextContents().catch(() => []);
  // The shell's mark is named "Menu" and more (its key, a hint): found as BitPortal's own trial finds it.
  const menuButton = shellMenu.getByRole("button", { name: /^Menu/ }).first();
  await until(async () => await menuButton.isVisible().catch(() => false), 40000);
  if (name === "desktop") {
    await menuButton.click();
    await page.waitForTimeout(700);
    await shellMenu.getByRole("tab", { name: /^You/ }).first().click();
    await page.waitForTimeout(700);
    r[`${name} shell rows`] = (await shellRows()).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
    await shellMenu.getByRole("button", { name: /^Sign in, at bitlogin\.network/ }).first().click();
    const up = await until(async () => { const p = await panel(); return p && !p.waiting ? p : null; }, 12000);
    await page.waitForTimeout(3000);
    want("desktop 2 the room's Sign in, in the shell's own menu, shows BitLogin's panel in the top page, and opens no window", [!!up, up?.src, popups.length], [true, `${SIGNIN}/connect/panel/`, 0]);
    r["desktop room panel says"] = await says();
    await page.screenshot({ path: `${SHOTS}/live-068-room-panel.png` });
    await closePanel();
    want("desktop 2b closed", await panel(), null);
    r["desktop room panel, once closed"] = await closedPanel();
    want("desktop 2c and what is left of the panel can't be seen or pressed", CLOSED.includes(r["desktop room panel, once closed"]), true);
    await page.keyboard.press("Escape");
  }
  // ---- into Cyberspace, as a visitor goes there: the bar's Cyberspace key, a real press. Since "the Room is home"
  // (BitPortal), a fresh guest's room has no doors (`__bitportalTest.doors()` is []): the starter set's doors stand in
  // Cyberspace's Feed hall.
  const press = async (x, y) => (name === "mobile" ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  /** Whether the page has settled: the shell's bar no longer coming in, the room ready and no crossing under way. */
  const settled = async () => !(await page.locator("nswp-hud.arriving").count().catch(() => 0)) && !!(await frame().evaluate(() => window.__bitportalTest?.state?.ready === true && (window.__bitportalTest.crossing?.() ?? "none") === "none").catch(() => false));
  const cyberKey = page.getByRole("button", { name: /^(Go to )?Cyberspace\b/ }).first();
  await until(async () => (await cyberKey.isVisible().catch(() => false)) && (await settled()), 40000);
  const feedGallery = () => frame().evaluate(() => window.__bitportalTest?.cyberspace?.()?.doorsAt?.find((d) => d.arm === "feed" && /Gallery/.test(d.title)) ?? null);
  const inCyberspace = async () => (new URL(frame().url()).pathname === "/walk/cyberspace/" && (await feedGallery())) || null;
  // A press, and if a minute later they are not in Cyberspace, a second: how many it took is said in the report, so a
  // press that went unanswered is seen for what it is (2026-12-04: 3 of 12 probes on the live site never got there
  // after one press at a busy hour, and 0 of 22 at a quiet one; why is not known).
  let inCyber = null;
  const keyPresses = [];
  for (let k = 0; k < 2 && !inCyber; k++) {
    const keyAt = await cyberKey.boundingBox().catch(() => null);
    if (!keyAt) break;
    await press(keyAt.x + keyAt.width / 2, keyAt.y + keyAt.height / 2);
    const t = Date.now();
    inCyber = await until(inCyberspace, k ? 120000 : 60000);
    keyPresses.push({ press: k + 1, there: !!inCyber, after: Math.round((Date.now() - t) / 100) / 10, path: new URL(frame().url()).pathname });
  }
  r[`${name} Cyberspace key presses`] = keyPresses;
  want(`${name} 2d the bar's Cyberspace key goes to Cyberspace, still inside the page that keeps the screen, and its Feed hall has a door to the Gallery`, [new URL(page.url()).pathname, keyPresses.length > 0, !!inCyber], ["/shell/", true, true]);
  // ---- through the Feed's door to the Gallery, as a visitor goes through one: stood 1.5 m in front of it, facing
  // it, and a real press (a tap on a phone) on its middle, once everything has settled: they stand where they were put
  // (three readings in a row), the hall has not been made again, and the door stands where it stood. Each try is said
  // in the report.
  let opened = false;
  const doorTries = [];
  const cyberNow = () => frame().evaluate(() => ({ where: window.__bitportalTest.where(), made: window.__bitportalTest.cyberspace?.()?.hallsMade ?? null }));
  // First, Cyberspace's halls made for good: once the room's first read of the relays is done it makes them again (as
  // BitPortal's own trials/hall-door-reach.mjs waits for), and while one is being made its doors are gone for a moment.
  if (inCyber) {
    await until(() => frame().evaluate(() => typeof window.__bitportalTest.state.relays === "number"), 30000);
    let made = null;
    let same = 0;
    await until(async () => {
      const now = await frame().evaluate(() => window.__bitportalTest.cyberspace?.()?.hallsMade ?? null);
      same = now !== null && now === made && (await feedGallery()) ? same + 1 : 0;
      made = now;
      return same >= 3;
    }, 30000);
  }
  for (let i = 0; i < 4 && inCyber && !opened; i++) {
    const d = await until(() => feedGallery(), 20000);
    if (!d) {
      doorTries.push({ door: null });
      continue;
    }
    const [x, z] = [d.x + d.fx * 1.5, d.z + d.fz * 1.5];
    await frame().evaluate(([x, z, a]) => { const h = window.__bitportalTest; h.teleport(x, z); h.face(a); }, [x, z, (Math.atan2(-(d.x - x), -(d.z - z)) * 180) / Math.PI]);
    let still = 0;
    let last = null;
    const steady = await until(async () => {
      const now = await cyberNow();
      const door = await feedGallery();
      const same = last && door && Math.hypot(now.where[0] - x, now.where[1] - z) < 0.3 && now.made === last.made && Math.hypot(door.x - d.x, door.z - d.z) < 0.01 && (await settled());
      still = same ? still + 1 : 0;
      last = now;
      return still >= 3 ? now : null;
    }, 20000);
    const at = await frame().evaluate(([t, x, z]) => window.__bitportalTest.gateOnScreen?.(t, [x, z]) ?? null, [d.title, d.x, d.z]).catch(() => null);
    const size = await frame().evaluate(() => [innerWidth, innerHeight]).catch(() => [0, 0]);
    const onScreen = !!at && at[0] >= 0 && at[1] >= 0 && at[0] <= size[0] && at[1] <= size[1];
    const tried = { steady: !!steady, at, where: steady?.where ?? last?.where ?? null, made: steady?.made ?? null };
    doorTries.push(tried);
    if (!steady || !onScreen) continue;
    const box = (await (await frame().frameElement()).boundingBox()) ?? { x: 0, y: 0 };
    await press(box.x + at[0], box.y + at[1]);
    opened = !!(await until(async () => new URL(frame().url()).pathname !== "/walk/cyberspace/" || (await frame().evaluate(() => !!window.__bitportalTest?.state?.leaving)), 8000));
    tried.opened = opened;
    if (!opened) tried.after = await cyberNow().catch(() => null);
  }
  r[`${name} Gallery door tries`] = doorTries;
  want(`${name} 2e a press on the Feed's Gallery door, from 1.5 m, opens it`, opened, true);
  await until(async () => { const f = frame(); const u = new URL(f.url()); if (/\/go\//.test(u.pathname)) await f.click("#continue", { timeout: 400 }).catch(() => null); return u.host === "gallery.bitblocks.network" && (await f.evaluate(() => !!window.__nswpTest?.controls && window.__nswpTest.crossing() === "none")); });
  await page.waitForTimeout(2500);
  await until(async () => (await rowsOf("__nswpTest"))?.some((l) => /^Your files, at bitlogin\.network$/.test(l)), 40000);
  const rows = await rowsOf("__nswpTest");
  // A fresh browser may now be the family's guest account (BitLogin's guests, live since 2026-11-25): then there is no
  // "Sign in" but its own row says who they are. Either way the account's and the files' rows are there.
  const signedRow = rows?.find((l) => /^(Sign in, at bitlogin\.network|Signed in as |You're a guest)/.test(l)) ?? null;
  want(`${name} 3 in the Gallery, still inside it, with its sign-in row and the account's and files' rows`, [new URL(page.url()).pathname, !!signedRow, ["Your account, at bitlogin.network", "Your files, at bitlogin.network"].map((l) => rows?.includes(l))], ["/shell/", true, [true, true]]);
  r[`${name} world sign-in row`] = signedRow;
  // BitLogin's panel over the world, from the shell's own You: its Sign in where nobody is signed in, or the account's own row.
  const up = await openRow("__nswpTest", /^(Sign in, at |Your account, at )/);
  want(`${name} 4 the shell's You shows BitLogin's panel over the world, and opens no window`, [!!up, up?.src?.startsWith(`${SIGNIN}/connect/panel/`), popups.length, await sheet()], [true, true, 0, null]);
  r[`${name} world panel`] = { size: up?.size, says: await says(), fits: await panelFrame()?.evaluate(() => [innerHeight, document.documentElement.scrollHeight]).catch(() => null) };
  await page.screenshot({ path: `${SHOTS}/live-068-world-panel-${name}.png` });
  await closePanel();
  want(`${name} 5 closed, and the world's menu is back`, [await panel(), await sheet()], [null, "You"]);
  r[`${name} world panel, once closed`] = await closedPanel();
  want(`${name} 5b and what is left of the panel can't be seen or pressed`, CLOSED.includes(r[`${name} world panel, once closed`]), true);
  if (name === "desktop") {
    const files = await openRow("__nswpTest", /^Your files, at /);
    want("desktop 6 Your files shows the panel too", [!!files, popups.length], [true, 0]);
    r["desktop files panel says"] = await says();
    await page.screenshot({ path: `${SHOTS}/live-068-files-panel.png` });
    await closePanel();
    r["desktop files panel, once closed"] = await closedPanel();
    want("desktop 6b closed, and what is left of it can't be seen or pressed", [await panel(), CLOSED.includes(r["desktop files panel, once closed"])], [null, true]);
  }
  r[`${name} closed by a press outside, the panel's own Close having done nothing`] = closedOutside;
  r[`${name} errors`] = errors.slice(0, 5);
  r[`${name} sent, not a read`] = [...new Set(sent)];
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(r, null, 1));
if (bad.length) { console.error("\nNOT AS WANTED\n" + bad.join("\n")); process.exit(1); }
console.log("\nall as wanted");
