// Buying a thing where it stands: the price on it, and one card from "Buy" to "It's yours" (packages/sdk/src/buy-card.ts,
// price-sign.ts). At a desk, on an upright phone, and as a headset sees it (a Quest 3's dots, one eye):
//
//   - in the headset two presses, "Buy" and "Pay", on the same spot: a press in the first 0.9 seconds after the question
//     comes does nothing, and the one after it pays;
//   - on a flat screen no "Pay" of the card's: it says that the sign-in address is asking;
//   - the card stands still from the first to the last, all of it on the page, and beside the thing where there is room;
//   - on their arm the question is the same card, alone, over the room; with the arm down there is nothing in front of
//     them, and the thing's sign says where to look;
//   - "It's yours" is heard and felt once;
//   - its buttons are at least 6 cm high in a headset, and it stands to the side of the hand that is free;
//   - pictures of every card and sign, to SHOTS/buy-card/, to look at.
//
// Real: the kit's panels, card and sign from this checkout's source, a real Chrome and its mouse. Made up: the page and
// the shopkeeper behind it (buy-card-entry.ts). Nothing is paid, and nothing leaves the machine.
//
//   npm run build -w @nswp/core && npm run trial -- trials/buy-card.mjs
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, SOFTWARE, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const WORLD = "https://world.localhost";
const shots = join(SHOTS, "buy-card");
mkdirSync(shots, { recursive: true });
const js = (await build({ entryPoints: [join(NSWP, "trials", "buy-card-entry.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP })).outputFiles[0].text;
const results = {};
const fail = [];
const errors = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => (console.error("buy-card: out of time"), process.exit(2)), 150_000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...SOFTWARE] });
const visit = async (viewport, more = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport, ...more });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/app.js") return fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: js });
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1"><title>A stand</title><body><script type="module" src="/app.js"></script>' });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${WORLD}/`, { timeout: 20000 });
  await page.waitForFunction(() => !!window.trial, null, { timeout: 20000 }).catch(() => {
    throw new Error(`the page didn't come up: ${errors.join("; ")}`);
  });
  return { page, shot: (name, full = false) => page.screenshot({ path: join(shots, `${name}.png`), fullPage: full }), end: () => ctx.close() };
};
const near = (a, b, by) => a.every((v, i) => Math.abs(v - b[i]) <= by);

for (const [name, viewport, more] of [["desk", { width: 1280, height: 720 }, {}], ["phone", { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const v = await visit(viewport, more);
  const { page } = v;
  await page.evaluate(() => trial.stand(2.2, { fov: innerWidth < innerHeight ? 80 : 60 }));
  check(`${name}: the page is as wide as its screen`, (await page.evaluate(() => innerWidth)) === viewport.width, await page.evaluate(() => innerWidth));
  await v.shot(`${name}-1-price`);
  check(`${name}: the card opens`, await page.evaluate(() => trial.open({ is: "sale", tries: true })));
  await v.shot(`${name}-2-near`);
  check(`${name}: the sign steps back for the card`, !(await page.evaluate(() => trial.signUp())));
  const first = await page.evaluate(() => trial.box());
  const buy = await page.evaluate(() => (trial.after(1000), trial.at("buy")));
  const press = (at) => page.mouse.click(at[0], at[1]);
  if (name === "desk") {
    await page.mouse.move(buy[0], buy[1]);
    await v.shot(`${name}-2-near-pointed-at`);
  }
  await press(buy);
  check(`${name}: one press buys`, (await page.evaluate(() => trial.went.join())) === "buy", await page.evaluate(() => trial.went));
  await page.evaluate(() => trial.show(trial.shows[5]));
  await v.shot(`${name}-3-asking`);
  await page.evaluate(() => trial.after(2000));
  check(`${name}: the question isn't on the card, which says who is asking`, await page.evaluate(() => trial.card.showing === "asking" && !trial.at("pay")), await page.evaluate(() => trial.card.showing));
  const boxes = [first];
  for (const [i, n] of [[6, "5-paying"], [8, "6-paid"], [9, "7-yours"]]) {
    await page.evaluate((k) => (trial.show(trial.shows[k]), trial.after(400)), i);
    boxes.push(await page.evaluate(() => trial.box()));
    await v.shot(`${name}-${n}`);
  }
  check(`${name}: it never moved`, boxes.every((b) => near(b.foot, first.foot, 1e-3)), boxes.map((b) => b.foot));
  check(`${name}: heard and felt once`, (await page.evaluate(() => trial.heard.join())) === "notice,buzz 0.7 120", await page.evaluate(() => trial.heard));
  await page.evaluate(() => (trial.after(400), 0));
  await press(await page.evaluate(() => trial.at("close")));
  check(`${name}: Close puts it away, and the sign is back`, await page.evaluate(() => trial.card.showing === null && trial.signUp()));
  // Every card there is, from three places: whole, and on the page.
  const out = await page.evaluate(() => {
    const bad = [];
    for (const side of [-1.6, 0, 1.6]) {
      for (const s of trial.shows) {
        trial.card.close();
        trial.stand(2, { side, fov: innerWidth < innerHeight ? 80 : 60 });
        trial.open(s);
        trial.after(500);
        const b = trial.box().page;
        if (b.some(([x, y]) => x < 0 || y < 0 || x > innerWidth || y > innerHeight)) bad.push([s.is, side, b.map((p) => p.map(Math.round))]);
      }
    }
    return bad;
  });
  check(`${name}: every card is whole on the page`, out.length === 0, out.slice(0, 3));
  await v.end();
}

// One eye of a Quest 3: 25 dots to a degree. 60 degrees of it, looking level at the stand from 1.5 m.
{
  const v = await visit({ width: 1500, height: 1500 });
  const { page } = v;
  await page.evaluate(() => trial.stand(4, { fov: 60, level: true }));
  await v.shot("headset-1-price-from-4m");
  await page.evaluate(() => trial.stand(1.5, { fov: 60, level: true }));
  for (const free of ["right", "left"]) {
    await page.evaluate((f) => (trial.card.close(), trial.open({ is: "sale", tries: true }, { flat: false, free: f }), trial.after(1000)), free);
    const box = await page.evaluate(() => trial.box());
    const middle = (box.page[0][0] + box.page[1][0]) / 2;
    check(`headset: it stands to the ${free}, where the hand is free`, free === "right" ? middle > 750 : middle < 750, box.page);
    check(`headset: a button is at least 6 cm high (${free})`, box.button >= 0.06, box.button);
    await v.shot(`headset-2-near-free-${free}`);
  }
  await page.evaluate(() => (trial.card.close(), trial.open({ is: "sale", tries: true }, { flat: false, free: "right" }), trial.after(1000)));
  const buy = await page.evaluate(() => trial.at("buy"));
  await page.mouse.click(buy[0], buy[1]);
  await page.evaluate(() => trial.show(trial.shows[5]));
  await v.shot("headset-3-pay-waiting");
  await page.mouse.click(buy[0], buy[1]);
  await page.evaluate(() => trial.after(850));
  await page.mouse.click(buy[0], buy[1]);
  check("headset: pressed again in haste, nothing is paid", (await page.evaluate(() => trial.went.join())) === "buy", await page.evaluate(() => trial.went));
  await page.evaluate(() => trial.after(100));
  await v.shot("headset-3-pay");
  await page.mouse.click(buy[0], buy[1]);
  check("headset: the second press, on the same spot, pays", (await page.evaluate(() => trial.went.join())) === "buy,pay", await page.evaluate(() => trial.went));
  await page.evaluate(() => (trial.show(trial.shows[9]), trial.after(400)));
  await v.shot("headset-4-yours");
  // On their arm. Down first: nothing stands in front of them, and the sign over the thing says where it is.
  await page.evaluate(() => (trial.card.close(), (trial.went.length = trial.heard.length = 0), trial.stand(3.5, { fov: 60, level: true }), trial.onArm(false), trial.after(3000)));
  check("headset: with the arm down nothing of the question is up", await page.evaluate(() => trial.card.onArm && !trial.card.onArm.panel.group.visible && trial.card.showing === null && trial.signUp()));
  check("headset: that arm alone is buzzed, and is the card's", (await page.evaluate(() => [trial.heard.join(), trial.lent.join()].join("; "))) === "buzz 0.5 80 left; 0.27", await page.evaluate(() => [trial.heard, trial.lent]));
  await v.shot("headset-5-arm-down");
  await page.evaluate(() => (trial.arm(true), trial.after(100)));
  await v.shot("headset-5-on-the-arm-waiting");
  const pay = await page.evaluate(() => trial.at("pay"));
  await page.mouse.click(pay[0], pay[1]);
  check("headset: on the arm too, nothing is paid in haste", (await page.evaluate(() => trial.went.length)) === 0, await page.evaluate(() => trial.went));
  await page.evaluate(() => trial.after(850));
  await v.shot("headset-5-on-the-arm");
  await page.mouse.click(pay[0], pay[1]);
  check("headset: on the arm one press pays, and the arm is the menu's again", (await page.evaluate(() => [trial.went.join(), trial.lent.join(), trial.card.onArm].join("; "))) === "pay; 0.27,; ", await page.evaluate(() => [trial.went, trial.lent]));
  await v.end();
}
{
  const v = await visit({ width: 1500, height: 900 });
  await v.page.evaluate(() => (trial.signs(), trial.stand(4.6, { fov: 50 })));
  await v.shot("signs");
  await v.page.evaluate(() => trial.sheet());
  await v.page.setViewportSize({ width: 1780, height: 900 });
  await v.shot("every-card", true);
  await v.end();
}
check("no page errors", errors.length === 0, errors);
await browser.close();
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `buy-card: ${fail.length} failed` : "buy-card: all passed");
process.exit(fail.length ? 1 : 0);
