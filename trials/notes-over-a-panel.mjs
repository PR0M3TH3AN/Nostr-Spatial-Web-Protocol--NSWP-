// A page's own panel on a narrow screen and the lines the kit says over the view (the Forge, 2026-12-25: with its Dialogue
// editor open on a phone, three notes lay over its lower part, and "Signed in as" over its tools). The kit's own menu
// alone, from this checkout's source, on a page with one panel and nothing else, in a real Chrome, 390 by 844:
//
//   unsaid    a panel the page says nothing of: three lines, as ever;
//   said      the same panel said with `addViewCover`: the newest line alone, and it stays the newest as more come;
//   apart     a panel said that the lines don't reach: three lines;
//   closed    the panel closed again: the lines that are still there show again;
//   who       "Signed in as" stands below the tools' whole box, their foot with no button in it too.
//
// Pictures go to SHOTS/notes-over-a-panel. KIT_SRC=<another checkout>/packages/sdk/src draws that one instead. Nothing is
// fetched.
//
//   npm run trial -- trials/notes-over-a-panel.mjs
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const SRC = process.env.KIT_SRC ?? join(NSWP, "packages", "sdk", "src");
const OUT = join(SHOTS, "notes-over-a-panel");
mkdirSync(OUT, { recursive: true });
const PAGE = "https://menu.test";
const bundle = await build({
  stdin: {
    contents: `import { createControls } from "./ui/model.js"; import { mountHud } from "./ui/hud.js"; import { addViewCover } from "./view-covers.js";
      const controls = createControls({ title: "Harbor", address: "forge.test" });
      const panel = document.getElementById("panel");
      let stop = null;
      window.kit = {
        controls,
        panel(box, said) {
          stop?.();
          stop = null;
          panel.hidden = !box;
          if (box) Object.assign(panel.style, { left: box.x + "px", top: box.y + "px", width: box.w + "px", height: box.h + "px" });
          if (box && said) stop = addViewCover(() => [panel.getBoundingClientRect()]);
        },
        who(title) { controls.addSection({ id: "you", label: "You", card: () => ({ title, tag: "By name", proven: true, sub: "npub1tri…", copy: "npub1trial", text: "", picture: "", color: "#7a5", now: [] }) }); },
      };
      window.hud = mountHud(controls);`,
    resolveDir: SRC,
    loader: "ts",
  },
  bundle: true, write: false, format: "iife", target: "es2022", logLevel: "error", nodePaths: [join(NSWP, "node_modules")],
});
const HTML = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>panel</title>
<style>html,body{margin:0;height:100%;background:#51606b}#panel{position:fixed;background:#222;color:#eee;font:14px system-ui;border-radius:12px;box-sizing:border-box;padding:12px}#panel[hidden]{display:none}</style>
<div id="panel" hidden><button>Done</button><p>Words in the panel's own foot</p></div><script src="/menu.js"></script>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => (console.error("notes-over-a-panel: over 2 minutes, stopped"), process.exit(2)), 120_000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED()] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route("**/*", (route) => {
    const at = new URL(route.request().url());
    if (at.origin !== PAGE) return route.abort();
    return at.pathname === "/menu.js" ? fulfill(route, { status: 200, contentType: "text/javascript", body: bundle.outputFiles[0].text }) : fulfill(route, { status: 200, contentType: "text/html", body: HTML });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const begin = async (box, said) => {
    await page.goto(`${PAGE}/`);
    await page.waitForTimeout(900);
    await page.evaluate(([b, s]) => window.kit.panel(b, s), [box, said]);
  };
  const say = (...words) => page.evaluate((w) => w.forEach((x) => window.kit.controls.say(x)), words);
  const lines = () => page.evaluate(() => [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".says .say")].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.textContent));
  const shot = (name) => page.screenshot({ path: join(OUT, `${name}.png`) });
  const THREE = ["Mira: Welcome to the spring. Refill your air at the station.", "Check All sound and Voices to hear the preview.", "Mira: Meet me at the spring."];
  const EDITOR = { x: 8, y: 8, w: 306, h: 650 };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await begin(EDITOR, false);
  await say(...THREE);
  await page.waitForTimeout(400);
  check("unsaid: a panel nothing is said of has all three lines, as ever", same(await lines(), THREE), await lines());
  await shot("unsaid");

  await begin(EDITOR, true);
  await say(...THREE);
  const atOnce = await lines();
  await page.waitForTimeout(400);
  check("said: the newest line alone, at once and after", same(atOnce, THREE.slice(-1)) && same(await lines(), THREE.slice(-1)), { atOnce, after: await lines() });
  await shot("said");
  await say("Saved.");
  await page.waitForTimeout(400);
  check("said: a new line takes its place", same(await lines(), ["Saved."]), await lines());
  await page.evaluate(() => window.kit.panel(null));
  await page.waitForTimeout(400);
  const back = await lines();
  check("closed: what is still said shows again", back.length > 1 && back.at(-1) === "Saved.", back);

  await begin({ x: 8, y: 8, w: 306, h: 240 }, true);
  await say(...THREE);
  await page.waitForTimeout(400);
  check("apart: a panel the lines don't reach leaves all three", same(await lines(), THREE), await lines());

  // Who they are signed in as, over tools whose foot has words and no button.
  const TOOLS = { x: 12, y: 12, w: 294, h: 238 };
  const who = () => page.evaluate(() => { const e = document.querySelector("nswp-hud").shadowRoot.querySelector(".as"); const r = e.getBoundingClientRect(); return e.classList.contains("shown") ? { top: Math.round(r.top), foot: Math.round(r.bottom) } : null; });
  for (const said of [false, true]) {
    await begin(TOOLS, said);
    await page.evaluate(() => window.kit.who("Trial"));
    await page.waitForTimeout(700);
    const at = await who();
    results[`who, ${said ? "said" : "unsaid"}`] = at;
    if (said) check("who: Signed in as stands below the whole of the tools", !!at && at.top >= TOOLS.y + TOOLS.h, at);
    else check("who: unsaid, it keeps clear of the button alone, as before", !!at && at.top < TOOLS.y + TOOLS.h, at);
    await shot(`who-${said ? "said" : "unsaid"}`);
  }
  check("no page error", !errors.length, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`notes-over-a-panel: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`notes-over-a-panel: all as expected`);
