// From the whole map to a doorknob, a look at it from both sides, and back: with the three buttons alone, then with two fingers alone.
// Nothing may be drawn, placed or moved on the way, whatever tool is in hand, and a mouse has to do exactly what it did in an older Forge.
// node --import tsx trials/forge-touchpad-long.mjs [reach] [tools] [edges] [mouse]     (after building Forge; mouse wants OLDER=<folder of an older build>)
// DIST=<folder> another build, SHOTS=<folder> pictures. Each part takes about a minute. Sealed.
import { goTo, pressTool, reveal } from "./forge-tools.mjs";
import { browser, check, errors, open, pose, shaders, turned, off, until, bad } from "./forge-touchpad-page.mjs";

const parts = process.argv.slice(2), wanted = (p) => !parts.length || parts.includes(p), OLDER = process.env.OLDER;
setTimeout(() => { console.error("forge-touchpad-long: over 5 minutes"); process.exit(2); }, 300000).unref();
const size = { width: 1366, height: 768 }, X = size.width / 2, Y = size.height / 2;

/** Fingers as a touchpad sends them: they start slowly, run and come to rest, sixty times a second. */
const slide = async (d, dx, dy, { x = X, y = Y, ctrl = false, steps = 14 } = {}) => {
  await d.ev(async ([dx, dy, x, y, ctrl, steps]) => {
    const share = Array.from({ length: steps }, (_, i) => Math.sin((i + .5) / steps * Math.PI)), all = share.reduce((a, b) => a + b, 0);
    let from = [0, 0], sum = 0;
    for (const s of share) {
      sum += s / all;
      // Whole points, like the browser's.
      const to = ctrl ? [dx * sum, dy * sum] : [Math.round(dx * sum), Math.round(dy * sum)], deltaX = to[0] - from[0], deltaY = to[1] - from[1];
      from = to;
      if (deltaX || deltaY) {
        const e = new WheelEvent("wheel", { deltaX, deltaY, clientX: x, clientY: y, ctrlKey: ctrl, bubbles: true, cancelable: true, composed: true });
        const ticks = { wheelDeltaX: Math.round(-3 * deltaX), wheelDeltaY: ctrl ? -120 * Math.sign(deltaY) : Math.round(-3 * deltaY) };
        for (const [k, value] of Object.entries(ticks)) Object.defineProperty(e, k, { value });
        document.elementFromPoint(x, y).dispatchEvent(e);
      }
      await new Promise(requestAnimationFrame);
    }
  }, [dx, dy, x, y, ctrl, steps]);
  await d.page.waitForTimeout(240);
};
const drag = async (page, from, to, options) => { await page.mouse.move(...from); await page.mouse.down(options); await page.mouse.move(...to, { steps: 8 }); await page.mouse.up(options); };
const chosen = async (d, kind) => { const b = d.page.locator(`[data-steer=${kind}]`); if (await b.getAttribute("aria-pressed") !== "true") await b.click(); };

/** The two ways to get around. Each takes points of the picture; a zoom above 1 comes nearer. */
const ways = {
  buttons: (d) => ({
    move: async (dx, dy) => { await chosen(d, "move"); await drag(d.page, [X - dx / 2, Y - dy / 2], [X + dx / 2, Y + dy / 2]); },
    turn: async (dx, dy) => { await chosen(d, "turn"); await drag(d.page, [X - dx / 2, Y - dy / 2], [X + dx / 2, Y + dy / 2]); },
    zoom: async (ratio) => { await chosen(d, "zoom"); const far = Math.max(-420, Math.min(420, Math.log(ratio) / .006)) / 2; await drag(d.page, [X - far / 2, Y + far / 2], [X + far / 2, Y - far / 2]); },
  }),
  fingers: (d) => ({
    move: async (dx, dy) => { await d.page.keyboard.down("Space"); await slide(d, -dx, -dy); await d.page.keyboard.up("Space"); },
    turn: (dx, dy) => slide(d, -dx, -dy),
    zoom: (ratio) => slide(d, 0, -Math.max(-60, Math.min(60, Math.log(ratio) * 100)), { ctrl: true }),
  }),
};
const clamp = (v, m) => Math.max(-m, Math.min(m, v));
/** What the map holds, and how far one can undo. */
const kept = (d) => d.ev(() => { const f = window.__forge.it(); return JSON.stringify([f.recipe(), f.canUndo ?? null]); });
/** How far the eye is from a place of the map, and whether it sees it. */
const eyeOn = (d, at) => d.ev((at) => {
  const f = window.__forge.it(), V = f.camera.position.constructor; f.group.updateMatrixWorld(true); f.camera.updateMatrixWorld(true);
  const eye = f.camera.getWorldPosition(new V()), to = f.group.localToWorld(new V(...at)), hit = f.sight(eye, to.clone().sub(eye).normalize()), own = f.group.worldToLocal(eye.clone());
  return { away: own.distanceTo(new V(...at)), sees: !!hit && hit.distanceTo(new V(...at)) < .05, eye: own.toArray(), tilt: f.view.inclination, size: f.group.scale.x };
}, at);
/** Where a straight look from one place of the map to another ends. */
const meets = (d, a, b) => d.ev(([a, b]) => { const f = window.__forge.it(), V = f.camera.position.constructor; f.group.updateMatrixWorld(true); const from = f.group.localToWorld(new V(...a)), to = f.group.localToWorld(new V(...b)); return f.sight(from, to.sub(from).normalize())?.toArray() ?? null; }, [a, b]);
const cdp = async (d) => d.cdp ??= await d.ctx.newCDPSession(d.page);

try {
  if (wanted("reach")) for (const [name, way] of Object.entries(ways)) {
    if (["buttons", "fingers"].some((n) => parts.includes(n)) && !parts.includes(name)) continue;
    const d = await open("/wide.json", { size }), go = way(d);
    await d.ev(() => { const f = window.__forge.it(); if (!f.view.active) f.toggleView(true); }); await d.settled();
    await d.ev(() => { const f = window.__forge.it(); f.view.fit(f.camera, false); f.keepNear(); }); await d.settled();
    // A knob on both faces of the free wall.
    const knob = [await meets(d, [-1, 5, 6], [-1, 5, 0]), await meets(d, [-1, 5, -6], [-1, 5, 0])];
    check(name + ": the wall has two sides", knob[0] && knob[1] && knob[0][2] > knob[1][2] && knob[0][2] - knob[1][2] < .6, knob);
    const before = await kept(d), first = await eyeOn(d, knob[0]); let gestures = 0;
    await d.pic(name + "-1-whole-map");
    /** Brings a place to the middle and comes as near as asked, one gesture after another, as a person would. */
    const reach = async (at, far) => {
      for (let i = 0; i < 40; i++) {
        const [x, y] = await d.spot(at), dx = X - x, dy = Y - y, now = await eyeOn(d, at);
        if (Math.hypot(dx, dy) > 25) { await go.move(clamp(dx, 500), clamp(dy, 300)); gestures++; continue; }
        if (now.away < far * 1.15 && now.away > far / 1.15) return now;
        await go.zoom(now.away / far); gestures++;
      }
      return eyeOn(d, at);
    };
    /** Turns until the eye stands on this side of the wall, about as high as wanted. */
    const face = async (at, side, tilt) => {
      for (let i = 0; i < 24; i++) {
        const { eye, tilt: now } = await eyeOn(d, at), angle = Math.atan2(eye[0] - at[0], (eye[2] - at[2]) * side);
        if (Math.abs(angle) < .15 && Math.abs(now - tilt) < .12) return true;
        await go.turn(clamp(angle * side / .007, 420), clamp((now - tilt) / .006, 200)); gestures++;
        const next = await eyeOn(d, at), after = Math.atan2(next.eye[0] - at[0], (next.eye[2] - at[2]) * side);
        if (process.env.STEPS) console.log("     turned", [angle, after, now, next.tilt, next.away, ...next.eye].map((n) => +n.toFixed(2)).join(" "), "scale", next.size);
      }
      return false;
    };
    for (const [i, side] of [1, -1].entries()) {
      await reach(knob[i], 8);
      check(`${name}: turned to face side ${i + 1}`, await face(knob[i], side, 1.2), await eyeOn(d, knob[i]));
      await reach(knob[i], .5); await d.settled();
      const now = await eyeOn(d, knob[i]);
      check(`${name}: the knob of side ${i + 1}, half a metre away and seen`, now.away < .65 && now.sees, now); await d.pic(`${name}-${2 + i}-knob-side-${i + 1}`);
      // A look from a little to the left and the right, still on the knob.
      for (const by of [90, -180, 90]) { await go.turn(by, 0); gestures++; const s = await eyeOn(d, knob[i]); check(`${name}: turned by ${by}, the knob is still there`, s.sees && Math.abs(s.away - now.away) < .12, s.away); }
      if (!i) await reach(knob[i], 8);
    }
    for (let i = 0; i < 12 && (await eyeOn(d, knob[1])).away < first.away * .9; i++) { await go.zoom(.05); gestures++; }
    await d.settled(); const last = await eyeOn(d, knob[1]); check(name + ": and back to the whole map", last.away > first.away * .85, [first.away, last.away]); await d.pic(name + "-4-back");
    check(name + ": nothing was built or moved", await kept(d) === before); console.log("     " + name + ": " + gestures + " gestures there and back");
    await d.ctx.close();
  }

  if (wanted("tools")) {
    const d = await open("/near.json", { size }), { page } = d, b = (k) => page.locator(`[data-steer=${k}]`);
    for (const tool of ["Raise", "Dig", "Smooth", "Erode", "Paint", "Wall", "Room", "Floor", "Path", "Water", "Nature", "Select"]) {
      await d.from([-5, 4.04, 7], .4, .9, 30);
      const inHand = await reveal(page.getByLabel("Forge workspace", { exact: true }), tool), at = page.locator(`[data-tool="${tool}"]:visible, .bm.rack [data-build="${tool}"]:visible`).first(); if (!inHand && !await at.isVisible()) { console.log("     not in the menu: " + tool); continue; }
      if (!inHand) await at.click();
      await d.settled();
      if (tool === "Select") { await d.ev(() => { const f = window.__forge.it(); f.blockout.tool = "select"; f.blockout.pick = { light: false, index: 3 }; f.blockout.highlight(); f.kit.controls.add(); }); await d.settled(); }
      const before = await kept(d), start = await pose(d); await page.mouse.move(X, Y);
      await slide(d, 60, 30); await slide(d, 0, -20, { ctrl: true });
      await page.keyboard.down("Space"); await slide(d, 40, 20); await page.keyboard.up("Space");
      for (const kind of ["move", "zoom", "turn"]) {
        const r = await b(kind).boundingBox(); await drag(page, [r.x + 18, r.y + 18], [r.x - 160, r.y + 90]);
        await b(kind).click(); await drag(page, [X - 60, Y], [X + 60, Y + 30]);
        // Two short presses in a row, as a double-click, and one without moving.
        await page.mouse.dblclick(X, Y); await page.mouse.click(X + 20, Y);
        // Ended in the middle of a drag: the rest of it draws nothing.
        await page.mouse.move(X, Y); await page.mouse.down(); await page.mouse.move(X + 30, Y, { steps: 3 }); await page.keyboard.press("Escape"); await page.mouse.move(X + 120, Y + 20, { steps: 4 }); await page.mouse.up();
        if (await b(kind).getAttribute("aria-pressed") === "true") await b(kind).click();
      }
      await page.waitForTimeout(150); await d.settled();
      const now = await pose(d);
      check(tool + " in hand: the view moved, and nothing was made", await kept(d) === before && (turned(now, start) > .01 || off(now, start) > .01) && await d.ev(() => window.__forge.it().view.active));
      if (tool === "Raise") { // So that this check can fail: the same drag without a button is a stroke.
        await at.click(); await d.settled(); if (await at.getAttribute("aria-pressed") !== "true") { await at.click(); await d.settled(); }
        await drag(page, [X - 60, Y], [X + 60, Y + 30]); await page.waitForTimeout(400); await d.settled();
        check("Raise by itself still draws", await until(async () => await kept(d) !== before));
      }
      await page.keyboard.press("Escape");
    }
    await d.ctx.close();
  }

  if (wanted("edges")) {
    const d = await open("/near.json", { size }), { page } = d, session = await cdp(d);
    await d.from([-5, 4.04, 7], .4, .9, 30);
    for (const [kind, words] of [["move", "Move the view · Space and drag"], ["zoom", "Zoom · wheel, or spread two fingers"], ["turn", "Turn the view · right drag, or two fingers"]])
      check("pointed at, " + kind + " says its name and its other way", await page.locator(`[data-steer=${kind}]`).getAttribute("title") === words);
    // The browser's own touchpad, as far as it can be made up from outside: real events on their real way to the page.
    const pinch = (x, y, scaleFactor) => session.send("Input.synthesizePinchGesture", { x, y, scaleFactor, gestureSourceType: "mouse" });
    const page1 = () => d.ev(() => [visualViewport.scale, devicePixelRatio, innerWidth]);
    await d.ev(() => { window.__seen = []; addEventListener("wheel", (e) => window.__seen.push([e.deltaX, e.deltaY, e.wheelDeltaX, e.wheelDeltaY, e.deltaMode, e.ctrlKey, e.isTrusted]), true); });
    const seen = () => d.ev(() => window.__seen.splice(0)), whole = await page1();
    await page.mouse.move(X, Y); let was = await pose(d); await pinch(X, Y, 1.6); await page.waitForTimeout(250); let now = await pose(d), told = await seen();
    check("the browser's own spread over the map: nearer, and the page stays", (now.size !== was.size || off(now, was) > .01) && turned(now, was) < 1e-3 && told.length > 0 && JSON.stringify(await page1()) === JSON.stringify(whole), told.slice(0, 3));
    await pressTool(page.getByLabel("Forge workspace", { exact: true }), "Nature"); await d.settled();
    const over = await d.ev(() => { for (const x of [150, 250, innerWidth - 150]) for (const y of [300, 400, 500]) if (document.elementFromPoint(x, y)?.tagName !== "CANVAS") return [x, y]; return null; });
    check("there is a panel to try it over", !!over, over);
    was = await pose(d); await seen(); await pinch(...over, 1.6); await page.waitForTimeout(250); now = await pose(d); told = await seen();
    check("a spread over a panel leaves the page and the map as they are", told.length > 0 && JSON.stringify(await page1()) === JSON.stringify(whole) && turned(now, was) < 1e-6 && now.size === was.size, [told.slice(0, 2), await page1()]);
    // A slide by the browser, over the map and on into a panel.
    await seen(); was = await pose(d);
    await session.send("Input.synthesizeScrollGesture", { x: X, y: Y, xDistance: -60, yDistance: -20, speed: 400, gestureSourceType: "mouse", preventFling: true }); await page.waitForTimeout(250);
    now = await pose(d); told = await seen(); console.log("     the browser's own slide:", JSON.stringify(told.slice(0, 3)), "turned", turned(now, was), "size", now.size / was.size);
    was = await pose(d); await slide(d, 30, 0); let mid = await pose(d); check("a slide over the map turns", turned(mid, was) > .1);
    // Its first half over the map, its second over the panel, without a rest between.
    const halves = (a, b) => d.ev(async ([a, b]) => { const out = []; for (let i = 0; i < 12; i++) { const [x, y] = i < 6 ? a : b, e = new WheelEvent("wheel", { deltaX: 0, deltaY: 4, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true }); Object.defineProperty(e, "wheelDeltaY", { value: -12 }); document.elementFromPoint(x, y).dispatchEvent(e); out.push(e.defaultPrevented); await new Promise(requestAnimationFrame); } return out; }, [a, b]);
    was = await pose(d); let took = await halves([X, Y], over); await page.waitForTimeout(250); mid = await pose(d);
    check("begun on the map and ended over the panel: the view goes on, the panel's list doesn't", took.every(Boolean) && Math.abs(turned(mid, was) - 48 * .006) < .02, [took, turned(mid, was)]);
    was = mid; took = await halves(over, [X, Y]); await page.waitForTimeout(250); mid = await pose(d);
    check("begun on the panel and ended over the map: the map stays", took.slice(0, 6).every((t) => !t) && turned(mid, was) < 1e-6 && mid.size === was.size, took);
    // A mouse, then fingers, then the mouse, a quarter of a second apart.
    await page.mouse.move(X, Y); was = await pose(d); await page.mouse.wheel(0, -100); await page.waitForTimeout(260); now = await pose(d); check("the wheel first: nearer", now.size !== was.size || off(now, was) > 1e-3);
    was = now; await slide(d, 0, 24); now = await pose(d); check("then two fingers: they turn from their first scroll on", Math.abs(turned(now, was) - 24 * .006) < .02 && Math.abs(now.size / was.size - 1) < 1e-6, turned(now, was));
    was = now; await page.mouse.wheel(0, -100); await page.waitForTimeout(260); now = await pose(d); check("then the wheel: nearer again, and nothing turns", turned(now, was) < 1e-3 && (now.size !== was.size || off(now, was) > 1e-3));
    // Letters go to the field that has them.
    const field = await d.ev(() => { const walk = (root) => { for (const el of root.querySelectorAll("*")) { if (el.matches("input:not([type]),input[type=text],input[type=search],input[type=number],textarea") && el.checkVisibility({ visibilityProperty: true })) return el; const inner = el.shadowRoot && walk(el.shadowRoot); if (inner) return inner; } }; let el = walk(document); const own = !el; if (own) { el = document.createElement("input"); el.style.cssText = "position:fixed;left:0;bottom:0;z-index:9"; document.body.append(el); } el.focus(); window.__field = el; el.value = ""; return { own, name: el.getAttribute("aria-label") ?? el.placeholder }; });
    was = await pose(d); await page.keyboard.down("Space"); await slide(d, 30, 0); await page.keyboard.up("Space"); now = await pose(d);
    check("Space in a text field writes, and the slide turns as without it", await d.ev(() => window.__field.type === "number" || window.__field.value === " ") && turned(now, was) > .1, field);
    await d.ev(() => window.__field.blur()); was = await pose(d); await slide(d, 30, 0); check("and Space isn't still held afterwards", turned(await pose(d), was) > .1);
    // The way out.
    await page.keyboard.press("Escape"); await pressTool(page.getByLabel("Forge workspace", { exact: true }), "Settings"); await d.settled();
    const row = page.getByText("Two fingers on a touchpad", { exact: false }).first(); await row.scrollIntoViewIfNeeded(); await d.pic("row"); await row.click(); await page.waitForTimeout(300);
    was = await pose(d); await slide(d, 0, -30); now = await pose(d); check("set to Zoom, two fingers zoom", turned(now, was) < 1e-3 && (now.size !== was.size || off(now, was) > 1e-3)); await row.click(); await page.waitForTimeout(300);
    was = await pose(d); await slide(d, 0, 30); check("and set back, they turn", turned(await pose(d), was) > .05);
    await d.ctx.close();
  }

  if (wanted("mouse")) {
    check("an older Forge to compare with (OLDER=<folder>)", !!OLDER);
    const runs = [];
    for (const [name, dist] of [["now", undefined], ["older", OLDER]]) {
      const d = await open("/near.json", { size, ...dist && { dist } }), { page } = d, out = [], shots = [];
      const session = await cdp(d);
      const note = async (step) => { await page.waitForTimeout(120); const p = await pose(d); out.push([step, ...p.at, ...p.turn, p.size, await d.ev(() => { const f = window.__forge.it(); return [f.radiusM, f.camera.near, f.view.inclination]; })].flat()); };
      const wheel = async (dy, dx = 0) => { await page.mouse.wheel(dx, dy); await page.waitForTimeout(60); };
      await d.from([-5, 4.04, 7], .4, .9, 30); await note("start");
      for (const at of [[X, Y], [X - 200, Y + 80], [X + 150, Y - 40]]) { await page.mouse.move(...at); for (const dy of [-100, -100, -120, -300, 100, 53]) await wheel(dy); await note("wheel at " + at); }
      for (const dy of [-12, -24, -30]) await session.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: X, y: Y, deltaX: 0, deltaY: dy }); await note("a wheel with small steps");
      await wheel(0, 100); await note("wheel tipped aside");
      await drag(page, [X, Y], [X + 170, Y + 60], { button: "right" }); await note("right drag");
      await drag(page, [X, Y], [X - 120, Y + 40], { button: "middle" }); await note("middle drag");
      await page.keyboard.down("Space"); await drag(page, [X, Y], [X + 90, Y - 50]); await page.keyboard.up("Space"); await note("Space and drag");
      await drag(page, [X - 300, Y + 150], [X - 220, Y + 120]); await note("plain drag");
      await page.keyboard.down("Control"); await wheel(-100); await wheel(100); await wheel(-100); await page.keyboard.up("Control"); await note("Ctrl and wheel");
      await d.settled(); shots.push(await page.screenshot({ path: `${process.env.SHOTS ?? ".shots"}/touch-mouse-${name}-1.png` }));
      await pressTool(page.getByLabel("Forge workspace", { exact: true }), "Raise"); await d.settled(); await page.mouse.move(X, Y);
      await page.keyboard.down("Shift"); await wheel(-100); await wheel(-100); await wheel(100); await page.keyboard.up("Shift"); await note("Shift and wheel: the brush");
      await wheel(-100); await note("wheel with a brush"); await drag(page, [X, Y], [X + 80, Y + 10]); await page.waitForTimeout(500); await d.settled(); await note("a stroke");
      out.push(["the ground after it", await d.ev(() => JSON.stringify(window.__forge.it().recipe().edits.map(({ id, ...e }) => e)))]);
      await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
      for (let i = 0; i < 14; i++) await wheel(100); await note("all the way out");
      await d.settled(); await page.mouse.move(X, Y + 200); shots.push(await page.screenshot({ path: `${process.env.SHOTS ?? ".shots"}/touch-mouse-${name}-2.png` }));
      await goTo(page, "Studio"); await page.locator('aside[aria-label="Studio"] .shelf').waitFor(); await page.waitForTimeout(700);
      const bench = async (step) => out.push([step, ...await d.ev(() => { const { yaw, pitch, zoom, offset } = window.__forge.it().bench; return [yaw, pitch, zoom, ...offset.toArray()]; })]);
      await page.mouse.move(X, Y); await wheel(-100); await wheel(-100); await wheel(100); await bench("Studio, wheel"); await drag(page, [X - 250, Y - 150], [X - 150, Y - 120]); await bench("Studio, drag"); await drag(page, [X, Y], [X + 60, Y + 30], { button: "right" }); await bench("Studio, right drag"); await drag(page, [X, Y], [X + 60, Y + 30], { button: "middle" }); await bench("Studio, middle drag");
      runs.push({ out, shots }); if (name === "older") {
        // Compared in the page itself: every pixel but the corner with the three buttons.
        for (const i of [0, 1]) { const far = await d.ev(async ([a, b]) => { const read = async (s) => { const image = new Image(); image.src = "data:image/png;base64," + s; await image.decode(); const c = new OffscreenCanvas(image.width, image.height), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(image, 0, 0); return g.getImageData(0, 0, c.width, c.height); }, p = await read(a), q = await read(b); let all = 0, other = 0, most = 0; for (let y = 160; y < p.height - 90; y++) for (let x = 330; x < p.width - 330; x++) { const k = (y * p.width + x) * 4, n = Math.max(...[0, 1, 2].map((c) => Math.abs(p.data[k + c] - q.data[k + c]))); all++; if (n > 12) other++; most = Math.max(most, n); } return { share: other / all, most }; }, runs.map((r) => r.shots[i].toString("base64"))); check("the same picture as in the older Forge, " + (i ? "from far" : "close by"), far.share < .002, far); }
      }
      await d.ctx.close();
    }
    const [now, older] = runs.map((r) => r.out);
    now.forEach((row, i) => { const other = older[i], same = row.every((v, k) => typeof v === "number" ? Math.abs(v - other[k]) < 1e-9 : v === other[k]); check("mouse as before: " + row[0], same, same ? undefined : [row, other]); });
  }
  check("no errors on the page", !errors.length, errors); check("no shader errors", !shaders.length, shaders);
} finally { await browser.close(); }
console.log(bad ? bad + " red" : "all green");
process.exit(bad ? 1 : 0);
