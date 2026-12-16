// Regression for the Forge editor through a headset crossing, before any flat-screen interaction.
export async function checkForge(v, check, worlds = false) {
  const { page, ev } = v;
  await page.waitForFunction(() => window.__nswpTest.state["forge-ready"], null, { timeout: 15000 });
  const state = () =>
    ev(() => {
      const t = window.__nswpTest;
      return {
        at: t.where(),
        input: t.input(),
        menu: t.console.describe(),
        mode: t.state.forge.mode,
        tool: t.state.forge.tool,
        root: t.state.forge.root,
        stand: window.__forge.canStand(0, 3.8),
      };
    });
  const start = await state();
  // Use a real simulated trigger for the two cards.
  await ev(
    (x) => {
      const c = window.__xr.controllers.right;
      c.position.set(x, window.__xr.position.y - 0.16, -0.3);
      c.quaternion.set(0, 0, 0, 1);
    },
    worlds ? 0.49 : -0.49,
  );
  await page.waitForTimeout(500);
  await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
  await page.waitForTimeout(450);
  await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
  const tab = worlds ? "my-worlds" : "forge";
  check("trigger opens " + tab, await v.until(async () => (await state()).menu.section === tab, 4000), (await state()).menu);
  await ev(() => window.__nswpTest.console.pressLabelled("Close"));
  await page.waitForTimeout(400);
  if (worlds) {
    // On the second arrival, also exercise step locomotion on the blank floor.
    await ev(() => {
      window.__nswpTest.controls.run("move-mode");
      const c = window.__xr.controllers.left;
      c.position.set(-0.2, 1.2, -0.3);
      c.quaternion.set(-Math.sin(0.32), 0, 0, Math.cos(0.32));
      c.updateAxes("thumbstick", 0, -0.98);
    });
    check("aim for a step", await v.until(async () => (await state()).input.aiming.length > 0, 4500), await state());
    await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0));
    check("step after crossing", await v.until(async () => start.at[1] - (await state()).at[1] > 0.5, 4500), await state());
    return;
  }
  await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, -0.98));
  const moved = await v.until(async () => Math.abs((await state()).at[1] - start.at[1]) > 0.1, 3500);
  await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0));
  check("walk after crossing", moved, (await state()).at);
  await ev(() => window.__xr.controllers.right.position.set(0.35, 0.75, -0.1));
  await ev(() => {
    window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12));
    const l = window.__xr.controllers.left;
    l.position.set(-0.06, 1.3, -0.32);
    l.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);
  });
  // The closed console retains its last mount. The raised wrist exposes the tile first.
  check(
    "wrist tile visible",
    await v.until(async () => {
      const { menu } = await state();
      return menu.arm === "left" && menu.buttons.includes("Forge");
    }, 3500),
    (await state()).menu,
  );
  for (const label of ["Forge", "Terrain", "Add ground", "Close"]) {
    const pressed = await ev((label) => window.__nswpTest.console.pressLabelled(label), label);
    await page.waitForTimeout(330);
    const { menu } = await state();
    check("wrist " + label, pressed && menu.mount === "wrist", menu);
  }
  await ev(() => {
    window.__xr.quaternion.set(0, 0, 0, 1);
    const l = window.__xr.controllers.left;
    l.position.set(-0.3, 0.95, -0.2);
    l.quaternion.set(0, 0, 0, 1);
    const c = window.__xr.controllers.right;
    c.position.set(0.1, 1.2, -0.3);
    c.quaternion.set(-Math.sin(0.32), 0, 0, Math.cos(0.32));
  });
  await page.waitForTimeout(550);
  await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
  await page.waitForTimeout(600);
  await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
  check(
    "sculpt after immersive entry",
    await v.until(async () => {
      const { root, mode } = await state();
      return mode === "add" && root && root !== start.root;
    }, 8500),
    await state(),
  );
  check("no errors", !v.errors.length, v.errors);
}
