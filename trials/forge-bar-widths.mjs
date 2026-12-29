// The Forge's top bar and its column of tools in windows from 941 to 1440 px wide, in a browser whose scroll bars take room: nothing in
// the bar is cut off or scrolls, also while a save needs a press. The line of help below is never a narrow column. And a page that becomes wider is filled at once, also when it draws nothing.
// BARS=1 node --import tsx trials/forge-bar-widths.mjs      (after building Forge; DIST=<folder> for another build). About a minute.
process.env.BARS = "1";
const trial = await import("./forge-touchpad-page.mjs"), { browser, check, errors, open } = trial;
setTimeout(() => { console.error("forge-bar-widths: over 4 minutes"); process.exit(2); }, 240000).unref();
const { page, ev, pic, settled } = await open("/near.json", { size: { width: 1440, height: 800 } });
const bar = `(() => { const root = [...document.querySelectorAll("*")].map((e) => e.shadowRoot).find((r) => r?.querySelector(".top")), top = root.querySelector(".top");
  return { top, rail: root.querySelector(".rail"), now: root.querySelector(".now"), where: root.querySelector(".where"), vr: top.querySelector("[data-tool=VR]") }; })()`;
/** As in a browser that knows a headset, and with a save that needs a press. */
const stage = async (save) => { await page.evaluate(`{ const { now, where, vr } = ${bar}; vr.hidden = false; where.hidden = false; now.hidden = ${!save}; now.textContent = ${JSON.stringify(save)}; }`); await page.waitForTimeout(60); };
const read = () => page.evaluate(`(() => {
  const { top, rail, now, where, vr } = ${bar}, over = (e) => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight], look = (e) => getComputedStyle(e).scrollbarColor;
  const seen = [...top.querySelectorAll("button")].filter((b) => b.offsetWidth && b.dataset.tool), name = where.querySelector("b");
  return { top: over(top), high: top.offsetHeight, rail: over(rail), bars: [look(top), look(rail)], where: where.offsetWidth, cut: name.scrollWidth > name.clientWidth, name: name.clientWidth, pressCut: !now.hidden && Math.ceil(now.getBoundingClientRect().right - where.getBoundingClientRect().right), staged: !vr.hidden && !now.hidden,
    unsaid: seen.filter((b) => !b.title && !b.getAttribute("aria-label")).map((b) => b.dataset.tool), words: seen.filter((b) => parseFloat(getComputedStyle(b).fontSize) > 0).map((b) => b.dataset.tool).join(" ") };
})()`);
const sizes = []; for (let w = 941; w <= 1440; w += 20) sizes.push(w); sizes.push(1211, 1159, 1161, 1279, 1281, 1379, 1381);
for (const above of [false, true]) {
  await ev((above) => { const f = window.__forge.it(); if (f.view.active !== above) f.toggleView(above); }, above); await settled();
  for (const save of ["", "Save it here instead"]) {
    const red = [];
    for (const width of sizes.sort((a, b) => a - b)) {
      await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(60); await stage(save);
      const g = await read();
      if (process.env.SAY) console.log(width, above, save, JSON.stringify(g));
      if (g.top[0] > 0 || g.top[1] > 0 || g.rail[0] > 0 || g.unsaid.length || g.pressCut > 0 || g.name < 30) red.push([width, g.top, g.rail, g.where, g.unsaid, g.pressCut, g.name]);
    }
    check("nothing scrolls sideways, " + (above ? "from above" : "on foot") + (save ? ", while a save needs a press" : ""), !red.length, red);
  }
}
// The line below the picture, with a long name and a long hint, with nothing chosen and with a path chosen: the hint is three lines at most
// and covers neither the axes nor Move, Scale and Rotate.
const help = `(() => { const root = [...document.querySelectorAll("*")].map((e) => e.shadowRoot).find((r) => r?.querySelector("output strong")); return { root, out: root.querySelector("output") }; })()`;
for (const chosen of [false, true]) {
  await ev((on) => { const f = window.__forge.it(); f.setMode("off", "select"); f.blockout.pick = on ? { index: 0, light: false } : null; f.blockout.highlight(); }, chosen); await page.waitForTimeout(400);
  const red = [];
  for (const width of sizes) {
    await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(80);
    const g = await page.evaluate(`(() => {
      const { root, out } = ${help}, o = out.cloneNode(true), box = (e) => e.getBoundingClientRect(); out.style.display = "none"; out.after(o);
      o.querySelector("strong").textContent = "1∶200 · Silver Birch · 12.4 m"; o.querySelector("span").textContent = "Editing one Silver Birch · Choose a species to plant again";
      const b = box(o), hint = box(o.querySelector("span")), beside = [".grips", ".compass", ".rail"].map((q) => root.querySelector(q)).filter((e) => e?.offsetWidth).filter((e) => { const r = box(e); return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; }).map((e) => e.className);
      o.remove(); out.style.display = ""; return { hint: [hint.width, hint.height].map(Math.round), wide: Math.round(b.width), beside, grips: !!root.querySelector(".grips")?.offsetWidth }; })()`);
    if (g.hint[1] > 51 || g.beside.length || g.grips !== chosen) red.push([width, g]);
  }
  check("the line of help is no column and covers nothing" + (chosen ? ", with a path chosen" : ""), !red.length, red);
}
if (process.env.PICS) for (const w of process.env.PICS.split(",").map(Number)) { await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(500); await pic("bar-" + w); }
await page.setViewportSize({ width: 1211, height: 330 }); await page.waitForTimeout(300);
const low = await read(); check("where the tools have to scroll, the bar is dark", low.rail[1] > 0 && low.bars.every((c) => /^rgb\((\d+), .*(transparent|rgba\(0, 0, 0, 0\))$/.test(c)), low);
await settled();
// The page's own pictures stand still, as in a window nobody sees.
const size = () => ev(() => { const c = document.querySelector("canvas"); return [c.clientWidth, c.clientHeight, innerWidth, innerHeight]; });
await page.setViewportSize({ width: 1024, height: 800 }); await page.waitForTimeout(300);
await ev(() => { window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; });
await page.setViewportSize({ width: 1366, height: 768 }); await page.waitForTimeout(400);
const still = await size(); check("a wider page is filled though it draws nothing", still[0] === still[2] && still[1] === still[3], still);
await page.context().close();
// The window changes while they are in the headset.
const { headset } = await import("./forge-seat-page.mjs"), v = await open("/near.json", { size: { width: 1024, height: 800 }, before: headset });
const state = (want) => v.page.waitForFunction((want) => window.__nswpTest.state.xr === want, want, { timeout: 20000 });
await v.ev(() => window.__nswpTest.controls.run("vr")); await state("presenting");
await v.page.setViewportSize({ width: 1366, height: 768 }); await v.page.waitForTimeout(300);
await v.ev(() => window.__nswpTest.controls.run("vr")); await state("ended"); await v.page.waitForTimeout(500);
const after = await v.ev(() => { const c = document.querySelector("canvas"), f = window.__forge.it(); return [c.clientWidth, c.clientHeight, Math.round(f.camera.aspect * 1000)]; });
check("after VR the picture fills the window as it is now", JSON.stringify(after) === JSON.stringify([1366, 768, 1779]), after);
check("no faults on the page", !errors.length, errors);
await browser.close(); console.log(trial.bad ? trial.bad + " red" : "all green"); process.exit(trial.bad ? 1 : 0);
