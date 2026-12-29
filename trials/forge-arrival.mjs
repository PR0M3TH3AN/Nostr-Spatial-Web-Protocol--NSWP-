// Regression for the Forge editor through a headset crossing, before any flat-screen interaction.
import { wristWay } from "./forge-tools.mjs";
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
        overview: t.state.forge.overview,
        scale: t.state.forge.scale,
        figure: t.state.forge.scaleGuide,
        doors: t.doors().length,
        mainDoor: t.state.mainDoor,
      };
    });
  await page.waitForFunction(() => window.__nswpTest.state.forge.overview, null, { timeout: 5000 });
  const start = await state();
  check("table comes within reach after the chamber clears" + (worlds ? " after offer" : ""), await v.until(() => ev(() => {
    let scene = window.__nswpTest.console.group;
    while (scene.parent) scene = scene.parent;
    const m = scene.getObjectByName("forge-terrain").matrixWorld.toArray();
    const [x,z] = window.__nswpTest.where();
    return m.slice(0,12).every((n,i) => n === window.__tableAtDoor?.[i]) &&
      Math.abs(Math.hypot(m[12]-x,m[14]-z)-.86) < .015;
  }), 4000));
  if (process.env.FORGE_PREVIEW) await page.screenshot({path:"/tmp/forge-tabletop.png"});
  check("no kit door on the table" + (worlds ? " after offer" : ""), start.mainDoor === null, start.mainDoor);
  check("headset tabletop, no doors or walking", start.scale === 0.017 && start.figure && !start.doors && !start.stand, start);
  if (!worlds) {
    const tableDistance = () => ev(() => {
      let scene = window.__nswpTest.console.group;
      while (scene.parent) scene = scene.parent;
      const m = scene.getObjectByName("forge-terrain").matrixWorld.elements;
      const [x,z] = window.__nswpTest.where();
      return Math.hypot(m[12]-x,m[14]-z);
    });
    const waitFrames = async () => {
      const frame = await ev(() => window.__nswpTest.framesDrawn());
      await page.waitForFunction(n => window.__nswpTest.framesDrawn() >= n + 6, frame, { timeout: 5000 });
    };
    await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, .95));
    await waitFrames();
    await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0));
    const distance = await tableDistance();
    check("left stick no longer drags the miniature", Math.abs(distance-.86) < .015, distance);
    await ev(() => {
      const hand = window.__xr.controllers.right;
      hand.position.set(.25,1.1,-.5);
      hand.updateButtonValue("squeeze",1);
    });
    await waitFrames();
    await ev(() => window.__xr.controllers.right.position.set(.25,1.1,-.3));
    const reached = await v.until(async () => (await tableDistance()) < .76, 2500);
    await ev(() => window.__xr.controllers.right.updateButtonValue("squeeze",0));
    await waitFrames();
    const pulled = await state();
    check("pulling the table leaves the visitor, scale and world unchanged", reached &&
      pulled.at.every((x,i) => x===start.at[i]) && pulled.scale===start.scale &&
      pulled.root===start.root, pulled);
    await ev(() => {
      window.__xr.quaternion.set(-Math.sin(Math.PI/12),0,0,Math.cos(Math.PI/12));
      const l = window.__xr.controllers.left;
      l.position.set(-.06,1.3,-.32);
      l.quaternion.set(0,0,Math.SQRT1_2,Math.SQRT1_2);
    });
    // The open sheet occupies the compass position. Check the new
    // arrival state first, then the unobstructed compass on dismissal.
    check("Forge palette opens on the wrist after crossing",await v.until(async()=>{
      const {menu}=await state();
      return menu.open && menu.mount==="wrist" && menu.section==="forge";
    },4500), (await state()).menu);
    await ev(() => window.__nswpTest.console.pressLabelled("Close"));
    check("XYZ follows the raised forearm above the arch", await v.until(() => ev(() => {
      const t = window.__nswpTest.console;
      const dial = t.group.getObjectByName("forge-wrist-axes");
      return t.describe().arm==="left" && dial?.isSprite && dial.visible && dial.parent.visible &&
        dial.parent.parent.name === "nswp-on-arm" && dial.parent.position.y > .05;
    }),4500));
    if (process.env.FORGE_PREVIEW) await page.screenshot({path:"/tmp/forge-wrist-compass.png"});
    await ev(() => {
      window.__xr.quaternion.set(0,0,0,1);
      const l = window.__xr.controllers.left;
      l.position.set(-.3,.95,-.2);
      l.quaternion.set(0,0,0,1);
    });
    await page.waitForTimeout(600);
  }
  if (worlds) {
    await ev(() => window.__nswpTest.controls.signal("show:my-worlds"));
    check("My Worlds available", await v.until(async () => (await state()).menu.section === "my-worlds", 4000), (await state()).menu);
    await ev(() => window.__nswpTest.console.pressLabelled("Close"));
    await page.waitForTimeout(400);
  }
  await ev(() => window.__nswpTest.controls.signal("show:forge"));
  check("Forge available", await v.until(async () => (await state()).menu.section === "forge", 4000), (await state()).menu);
  const original = (await state()).root;
  const capture = async (name) => {
    if (!process.env.FORGE_PREVIEW) return;
    const data = await ev(() => window.__nswpTest.console.group.getObjectByName("sheet").material.map.image.toDataURL());
    (await import("node:fs")).writeFileSync("/tmp/forge-vr-" + name + ".png", Buffer.from(data.split(",")[1], "base64"));
  };
  await page.waitForTimeout(400);
  await capture("home");
  const clipped = await ev(() => ["Worlds","Comments","Team","HUD","Preview","Explore","Select","Wall","Room","Floor","Path","Raise","Dig","Smooth","Erode","Water","Paint","Plant","Nature","Surfaces","Materials","Sky","Light","Entities","Signs","Volumes","Kits","Studio","Settings","Done","Ground","Fit","Tilt","Walk","XYZ","Pan"]
    // Build has one row for walls, rooms and floors, and Studio in its menu.
    .filter(label => !window.__nswpTest.console.sheet.whereIs(label) && !(window.__nswpTest.console.sheet.whereIs("World ▾") && ["Wall","Room","Floor","Studio"].includes(label))));
  check("home tools and view actions visible without scrolling" + (worlds ? " after offer" : ""), !clipped.length, clipped);
  for(const shown of [false,true]) {
    await ev(() => window.__nswpTest.controls.run("forge-reference"));
    const view = await state();
    check("toggle scale figure and axes " + shown, view.figure === shown && original === view.root, view);
  }
  await ev(() => window.__nswpTest.console.pressLabelled("Ground"));
  check("headset returns to walkable ground", await v.until(async () => (await state()).stand, 4000), await state());
  check("scale guide hidden at ground level", !(await state()).figure, await state());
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
  for (const label of ["Forge", "Room", "Raise"]) {
    let pressed = true;
    for (const one of await wristWay(page, label)) {
      pressed = await ev((label) => window.__nswpTest.console.pressLabelled(label), one) && pressed;
      await page.waitForTimeout(330);
    }
    const { menu, tool, mode, root } = await state();
    check("wrist " + label, pressed && menu.open && menu.mount === "wrist" && root === original, menu);
    if (label === "Room") check("Room selected", tool === "room" && await ev(()=>!!window.__nswpTest.console.sheet.whereIs("Wall height@0.5")), tool);
    if (label === "Raise") check("Raise selected", mode === "add", mode);
    await capture(label);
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
  const drawing = await state();
  check("wrist stays open while painting with a lowered arm", drawing.menu.open && drawing.menu.arm==="left" && drawing.menu.section==="forge", drawing.menu);
  await ev(() => window.__nswpTest.console.pressLabelled("Close"));
  check("dismiss keeps the brush active", !(await state()).menu.open && (await state()).mode === "add", await state());
  check("no errors", !v.errors.length, v.errors);
}
