import { writeFileSync } from "node:fs";
// Uses the sealed Forge HUD harness and its disposable browser profiles.
import assert from "node:assert/strict";

export async function reviewTrial(page, mode, load, run, tools, inspector, hud, privateTrial) {
  const url = (mode === "desk" ? privateTrial?.invitePath : null) ?? "/?edit=woodland-dive";
  await load(url);
  if (privateTrial?.firstHeadset) await privateTrial.checkFirstLogin(page);
  const root = await page.evaluate(() => window.__nswpTest.state.forge.root);
  const book = () =>
    page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.includes(":comments:v1:"));
      return key && JSON.parse(localStorage.getItem(key));
    });
  const button = (id) => inspector.locator('[data-id="fg-comment-' + id + '"]');
  const open = async () => {
    await tools.getByRole("button", { name: "Comments", exact: true }).click();
    await inspector.getByText(/unencrypted/).waitFor();
  };
  const close = async () => inspector.getByRole("button", { name: "Close", exact: true }).click();
  if (mode === "xr") {
    await hud.getByRole("button", { name: "Menu", exact: true }).click();
    // On a busy machine the page can still be setting itself up here and shut the menu again: open it until the button stands.
    await page.waitForFunction(() => {
      const button = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll("button")].some((b) => /Enter VR/.test(b.textContent) && b.offsetParent);
      if (!button) window.__nswpTest.hud.setOpen(true, "look");
      return button;
    }, undefined, { timeout: 60000, polling: 500 });
    await hud
      .getByRole("button", { name: /Enter VR/ })
      .first()
      .click();
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    await run("fg-tab-comments");
    await page.waitForFunction(() => window.__nswpTest.state.forge.panel === "comments");
    await run("fg-comment-pen");
    await run("fg-comment-pen");
    await page.evaluate(() => {
      window.__nswpTest.console.setOpen(false);
      const hand = window.__xr.controllers.right;
      hand.position.set(0.14, 1.25, -0.32);
      hand.quaternion.set(0, 0, 0, 1);
    });
    await page.waitForTimeout(600);
    const trigger = (v) => page.evaluate((v) => window.__xr.controllers.right.updateButtonValue("trigger", v), v);
    await trigger(1);
    await page.waitForTimeout(350);
    await page.evaluate(() => window.__xr.controllers.right.position.set(0.29, 1.35, -0.34));
    await page.waitForTimeout(350);
    await trigger(0);
    await page.waitForTimeout(350);
    const line = (await book())?.draft?.marks[0];
    assert.equal(line?.mode, "tip");
    assert.ok(line.pointsMm.length > 1);
    const rightB = v => page.evaluate(v => window.__xr.controllers.right.updateButtonValue("b-button", v), v);
    await rightB(1);
    await page.waitForFunction(() => window.__nswpTest.console.section === "forge" && window.__nswpTest.console.describe().buttons.includes("Change stroke color"));
    await rightB(0);
    const press = async label => assert.ok(await page.evaluate(l => window.__nswpTest.console.pressLabelled(l), label), label);
    await press("Change stroke color");
    await page.waitForFunction(() => window.__nswpTest.console.describe().buttons.includes("Keep Aqua · Next"));
    await press("Keep Aqua · Next");
    await page.waitForFunction(() => window.__nswpTest.console.describe().buttons.includes("Dictate message"));
    assert.equal(await page.evaluate(() => window.__dictation.starts), 0);
    await press("Dictate message");
    await page.waitForFunction(() => window.__dictation.starts === 1);
    await press("Stop and review");
    await page.waitForFunction(() => window.__nswpTest.console.describe().buttons.includes("Save comment on device"));
    assert.equal((await book()).saved.length, 0);
    assert.equal((await book()).draft.ink, "Aqua");
    assert.ok(!(await page.evaluate(() => window.__nswpTest.panels.keyboard.info().open)));
    if (!privateTrial) {
      await press("Replace message");
      await page.waitForFunction(() => window.__nswpTest.panels.keyboard.info().open);
      for (const key of ["g", "r", "o", "v", "e", "enter"])
        await page.evaluate(k => window.__nswpTest.panels.keyboard.press("kb:" + k), key);
      await page.waitForFunction(() => !window.__nswpTest.panels.keyboard.info().open &&
        window.__nswpTest.console.describe().buttons.includes("Save comment on device"));
      assert.equal((await book()).saved.length, 0);
      await page.evaluate(() => { window.nswp = {can: name => name === "windows"}; window.__nswpTest.controls.add(); });
      const [popup] = await Promise.all([page.waitForEvent("popup"), run("fg-comment-step-native")]);
      const field = popup.getByLabel("Comment", {exact:true});
      await field.waitFor();
      await popup.waitForFunction(() => !document.querySelector("#draft").disabled);
      assert.equal(await field.inputValue(), "Grove");
      await field.fill("Light the grove from the left.");
      await popup.getByRole("button", {name:"Use draft"}).click();
      await page.waitForFunction(() => window.__nswpTest.console.describe().buttons.includes("Save comment on device"));
      assert.equal((await book()).saved.length, 0);
    }
    await press("Save comment on device");
    await page.waitForTimeout(200);
    assert.equal((await book()).saved[0].view.xr, true);
    assert.match((await book()).saved[0].text, privateTrial ? /grove/ : /from the left/);
    await page.evaluate(() => window.__nswpTest.console.setOpen(false));
  } else {
    await open();
    await button("ink").click();
    await button("weight").click();
    if (mode === "desk") await button("pen").click();
    await close();
    const { width, height } = page.viewportSize();
    const x = Math.round(width * 0.295),
      y = Math.round(height * 0.505);
    if (mode === "mobile") await page.touchscreen.tap(x, y);
    else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (const [dx, dy] of [
        [-32, -12],
        [3, -29],
        [86, -35],
        [110, -17],
        [66, 3],
        [2, 2],
      ])
        await page.mouse.move(x + dx, y + dy, { steps: 8 });
      await page.mouse.up();
    }
    const { draft } = await book();
    assert.equal(draft.ink, "Aqua");
    assert.equal(draft.marks[0].mode, mode === "desk" ? "plane" : "surface");
    assert.equal(draft.root, root);
    assert.ok(draft.world);
    assert.ok(draft.marks[0].pointsMm.length >= (mode === "mobile" ? 1 : 30));
    await load(url);
    await open();
    await button("undo").click();
    await button("redo").click();
    if (mode === "desk") {
      await button("mic").click();
      await close();
      await page.waitForFunction(() => window.__dictation.cancelled === 1);
      await open();
    }
    await button("mic").click();
    if (mode === "mobile") {
      await inspector.getByText(/may send your voice/).waitFor();
      assert.equal(await page.evaluate(() => window.__dictation.starts), 0);
      await button("mic").click();
    }
    await inspector.getByText("Stop and review").click();
    assert.equal(await button("save").inputValue(), "Welcome to the grove.");
    assert.equal((await book()).saved.length, 0);
    await button("save").fill("Face the porch toward the pond.");
    await button("save").press("Enter");
    await inspector.getByText(/Face the porch/).waitFor();
    const [download] = await Promise.all([page.waitForEvent("download"), button("export").click()]);
    const stream = await download.createReadStream();
    let data = "";
    for await (const chunk of stream) data += chunk;
    const review = JSON.parse(data);
    if (mode === "desk") writeFileSync("/tmp/forge-review-desk.json", data);
    assert.equal(review.root, root);
    assert.deepEqual(review.marks, draft.marks);
    assert.equal(review.text, "Face the porch toward the pond.");
    assert.ok(!data.includes("forge:user:"));
    const [photo] = await Promise.all([page.waitForEvent("download"), button("picture").click()]);
    const bytes = await photo.createReadStream();
    let size = 0;
    for await (const chunk of bytes) size += chunk.length;
    assert.ok(size > 10000);
    await photo.saveAs("/tmp/forge-review-" + mode + ".png");
    await page.screenshot({ path: "/tmp/forge-inspector-" + mode + ".png" });
    await close();
    await load(url);
    await open();
    await inspector.getByText(/Face the porch/).waitFor();
    await close();
  }
  if (privateTrial) await privateTrial.exerciseInbox(page, run, book, load, mode);
  assert.equal(await page.evaluate(() => window.__nswpTest.state.forge.root), root);
  await run("fg-explore");
  await page.waitForFunction(() => window.__nswpTest.state.forge.exploring);
  assert.equal(
    await page.evaluate(() =>
      window.__nswpTest.controls.view().sections.some((s) => s.items.some((r) => r.id === "fg-comment-status")),
    ),
    false,
  );
  console.log(mode, "Woodland Dive review checks passed");
}
