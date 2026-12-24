// The chat panel at a desk has one box for three sides: the room, the public feed and a private conversation. What is
// typed goes to whom it was typed for, or to nobody.
//
//   - Each side has its own words again as they turn back to it.
//   - The conversation goes away, or another comes in its place, in the middle of a word: what they go on typing, and
//     Enter, reach nobody and walk nobody anywhere, and the panel says what happened. Escape still puts it away.
//   - Enter in the very moment of the change sends nothing either.
//   - Somebody signs out: no word of theirs is left in the box.
//
// Real: the kit's flat controls from this checkout's source, a real Chrome and its own keys. Made up: the page, and the
// room, the feed, the conversations and the signer behind it (chat-sides-entry.ts). Nothing leaves the machine.
//
//   npm run build -w @nswp/core && npm run trial -- trials/chat-sides.mjs
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const WORLD = "https://world.localhost";
mkdirSync(SHOTS, { recursive: true });
const js = (await build({ entryPoints: [join(NSWP, "trials", "chat-sides-entry.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP })).outputFiles[0].text;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED()] });
const timer = setTimeout(() => { console.error("chat-sides: out of time"); process.exit(2); }, 90000);
timer.unref();
const errors = [];
/** A page of its own for each part, signed in, in a room, with a feed and a conversation with one Ada. */
const visit = async () => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/app.js") return fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: js });
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: '<!doctype html><title>A world</title><body style="background:#223"><script type="module" src="/app.js"></script>' });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${WORLD}/`, { timeout: 20000 });
  await page.waitForFunction(() => !!window.trial, null, { timeout: 10000 });
  const box = page.locator(".chat input");
  const run = async (fn, arg) => {
    const got = await page.evaluate(fn, arg);
    await page.waitForTimeout(80);
    return got;
  };
  await run(() => (trial.room("the room"), trial.feed(), trial.letter("Ada", "ada-1"), trial.open("open:letters")));
  await box.waitFor({ state: "visible", timeout: 5000 });
  return {
    page, box, run,
    write: async (words) => (await box.click(), await page.keyboard.type(words)),
    side: async (name) => (await page.locator(".chat .tab", { hasText: name }).click(), await page.waitForTimeout(80)),
    keys: async (words, ...then) => {
      await page.keyboard.type(words);
      for (const key of then) await page.keyboard.press(key);
      await page.waitForTimeout(80);
    },
    now: () => page.evaluate(() => {
      const panel = trial.hud.element.shadowRoot.querySelector(".chat");
      const at = trial.hud.element.shadowRoot.activeElement;
      return { went: [...trial.went], heard: [...trial.heard], holds: panel.querySelector("input").value, writing: at === panel.querySelector("input"), says: panel.querySelector(".tells, .hint")?.textContent, state: panel.dataset.state, side: panel.dataset.tab, seen: panel.innerText };
    }),
    end: () => ctx.close(),
  };
};
/** One part. A part that can't be got through is a failure of it, and the others are still tried. */
const part = async (name, fn) => {
  const v = await visit().catch((e) => (check(`${name}: the page came up`, false, String(e).slice(0, 200)), null));
  if (!v) return;
  await fn(v, (what, ok, got) => check(`${name}: ${what}`, ok, got)).catch((e) => check(`${name}: went through`, false, String(e).slice(0, 200)));
  await v.end();
};

try {
  await part("their own press", async (v, is) => {
    await v.write("for Ada alone");
    await v.side("My public feed");
    let at = await v.now();
    is("the feed's box is empty", at.side === "feed" && at.holds === "", at);
    await v.write("for everyone");
    await v.side("Room chat");
    at = await v.now();
    is("the room's box is empty", at.side === "room" && at.holds === "", at);
    await v.side("Ada");
    at = await v.now();
    is("Ada's words are there again", at.holds === "for Ada alone", at);
    await v.keys("", "Enter");
    await v.side("My public feed");
    at = await v.now();
    is("Ada has hers, and the post still waits", at.holds === "for everyone" && at.went.join() === "letter to ada-1: for Ada alone", at);
    await v.box.press("Escape");
    await v.run(() => trial.open("open:letters"));
    at = await v.now();
    is("put away and opened on another side, its box is empty", at.state === "open" && at.side === "letters" && at.holds === "", at);
  });

  await part("the conversation goes away", async (v, is) => {
    await v.write("only you may ");
    const before = (await v.now()).heard.length;
    await v.run(() => trial.close());
    let at = await v.now();
    await v.page.screenshot({ path: join(SHOTS, "chat-sides-closed.png") });
    is("the panel says so, and the box is empty and has no keys", at.state === "open" && !at.writing && at.holds === "" && /conversation was closed/i.test(at.seen), at);
    await v.keys("know this", "Enter");
    at = await v.now();
    is("what they go on typing reaches nobody, and walks nobody", at.went.length === 0 && at.holds === "" && at.heard.length === before && at.state === "open", at);
    await v.write("hello all");
    await v.keys("", "Enter");
    at = await v.now();
    is("a press on the box, and they write to the side that is up", at.went.length === 1 && /^(the room|post): hello all$/.test(at.went[0]), at);
    await v.run(() => (trial.letter("Ada", "ada-1"), trial.open("open:letters")));
    at = await v.now();
    is("with her again, her words are there", at.side === "letters" && at.holds === "only you may ", at);
    await v.box.click();
    await v.run(() => trial.close());
    await v.keys("", "Escape");
    at = await v.now();
    is("Escape puts the panel away from there", at.state !== "open", at);
  });

  await part("another Ada", async (v, is) => {
    await v.write("only you may ");
    await v.run(() => trial.letter("Ada", "ada-2"));
    await v.keys("know this", "Enter");
    const at = await v.now();
    is("hears nothing of it, and the panel says another conversation is open", at.went.length === 0 && at.holds === "" && !at.writing && /another conversation/i.test(at.seen), at);
  });

  await part("Enter in the same moment", async (v, is) => {
    for (const [name, turn] of [["another", () => trial.letter("Ada", "ada-2")], ["none", () => trial.close()]]) {
      await v.run(() => trial.letter("Ada", "ada-1"));
      await v.box.fill("only you");
      await v.run(`(${turn})(); trial.hud.element.shadowRoot.querySelector(".chat form").requestSubmit();`);
      const at = await v.now();
      is(`${name} in her place: nothing went`, at.went.length === 0 && at.holds === "", at);
    }
  });

  await part("signing out", async (v, is) => {
    await v.write("only you may know");
    await v.side("Room chat");
    await v.write("and here");
    await v.run(() => trial.as(null));
    await v.page.waitForTimeout(500);
    let at = await v.now();
    is("the box is emptied", at.holds === "" && at.went.length === 0, at);
    await v.side("Ada");
    at = await v.now();
    is("and so is the one behind it", at.side === "letters" && at.holds === "", at);
  });
  await part("a line that couldn't be sent", async (v, is) => {
    await v.run(() => (trial.controls.chat.attach(() => "That is a lot at once."), trial.open("toggle:chat")));
    await v.write("hello");
    await v.keys("", "Enter");
    const at = await v.now();
    is("says why, where they can read it, and stays in the box", at.holds === "hello" && /a lot at once/.test(at.seen), at);
  });
  check("no error on the page", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`\nchat-sides: ${fail.length} failed\n  ${fail.join("\n  ")}`);
  process.exit(1);
}
console.log(`\nchat-sides: all ${Object.keys(results).length} checks passed`);
