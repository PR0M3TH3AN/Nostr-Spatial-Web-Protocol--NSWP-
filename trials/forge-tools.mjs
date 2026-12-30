// The Forge's own controls, as a hand uses them. The tools at the left of a wide screen stand in groups, and only the groups there is
// room for are open. The Build tools' panel keeps what is seldom needed in dropdowns. Sliders have no arrows: they are dragged, stepped
// with the arrow keys or typed. A move, a turn and a size are widgets, and the arrow keys once something is chosen.

/** Through the menu of the three modes, where the build has one. */
async function mode(dock, name) {
  await dock.locator(".mode-pick").click({ timeout: 5000 });
  await dock.locator('.bm.menu [data-build="' + name + '"]').click({ timeout: 5000 });
}

/** What Build has under another name, or a press further in. */
const IN_BUILD = {
  Snap: ['.bm.bar [data-build^="Grid"]', '.bm.menu [data-build="Off"]'],
  Inside: ['.bm.bar [data-build="View ▾"]', '.bm.menu [data-build="Look inside"]'],
  Roofs: ['.bm.bar [data-build="View ▾"]', '.bm.menu [data-build="Look inside"]'],
};
/** Whether what is drawn holds to the grid, as the button says. */
export const onGrid = async (dock) => await dock.locator('.bm.bar [data-build^="Grid"]:visible').getAttribute("aria-pressed", { timeout: 1000 }).catch(() => null) === "true" ||
  dock.getByRole("button", { name: "Snap", exact: true }).isVisible();

/** Opens the group of tools that holds this one, if it is shut. A phone has no groups, and neither has an older Forge.
 *  With a menu of modes, World's row "Walls and rooms" leads to Wall, Room and Floor, and what Build hasn't stands in World.
 *  True: the tool is in hand already, or the press is done. */
export async function reveal(dock, name) {
  await dock.first().waitFor({ state: "attached" });
  const pick = dock.locator(".mode-pick");
  if (await pick.count() && !await dock.getByRole("button", { name, exact: true }).count()) {
    const build = await pick.getAttribute("data-build") === "Build";
    if (!build && ["Wall", "Room", "Floor"].includes(name)) {
      await unfold(dock, "Room");
      await dock.getByRole("button", { name: "Walls and rooms", exact: true }).click({ timeout: 5000 });
      return name === "Room";
    }
    const way = build && IN_BUILD[name];
    if (way) {
      for (const at of way) await dock.locator(at).click({ timeout: 5000 });
      return true;
    }
    if (build && !await dock.locator('.bm.rack [data-build="' + name + '"]').count()) await mode(dock, "World");
  }
  await unfold(dock, name);
}

async function unfold(dock, name) {
  const fold = dock.locator('.rail section[data-shut]:has([data-tool="' + name + '"]) .fold');
  if (await fold.count()) await fold.first().click({ timeout: 5000 });
}

/** Presses a tool, wherever it stands. */
export async function pressTool(dock, name, options = { timeout: 5000 }) {
  if (await reveal(dock, name)) return;
  await dock.locator('[data-tool="' + name + '"]:visible, .bm.rack [data-build="' + name + '"]:visible').first().click(options);
}

/** After "Entities", which only opens the list: takes the entrance in hand by "Place start". An older Forge has it in hand already. */
export async function takeEntrance(page, phone = false) {
  // A few pictures first: pressed while the entrance is in hand, the row would put it away.
  const inHand = await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    return window.__nswpTest.state.forge?.tool === "spawn";
  });
  if (inHand) return;
  const row = page.getByLabel("Forge inspector", { exact: true }).locator('[data-id="fg-spawn"]');
  await (phone ? row.tap({ timeout: 5000 }) : row.click({ timeout: 5000 }));
  await page.waitForFunction(() => window.__nswpTest.state.forge?.tool === "spawn", null, { timeout: 5000 });
}

/** The same on the wrist: the labels to press for a tool, one after the other. */
export async function wristWay(page, name) {
  const has = (label) => page.evaluate((label) => !!window.__nswpTest.console.sheet.whereIs(label), label);
  if (["Wall", "Room", "Floor"].includes(name) && await has("Walls and rooms")) return name === "Room" ? ["Walls and rooms"] : ["Walls and rooms", name];
  return !await has(name) && await has("Build ▾") ? ["Build ▾", "World", name] : [name];
}

/** To World or Studio at a desk: through the menu of the three modes where the build has one, else by its own button. */
export async function goTo(page, name) {
  const dock = page.getByLabel("Forge workspace", { exact: true });
  if (await dock.locator(".mode-pick").count()) return mode(dock, name);
  await page.getByRole("button", { name, exact: true }).first().click({ timeout: 5000 });
}

/** Opens a dropdown of the Build tools' panel: "Size and angle", "Material" or "Drawing aids". */
export async function openPart(panel, title) {
  const part = panel.locator('details[data-section="' + title + '"]');
  if (await part.getAttribute("open", { timeout: 5000 }) === null) await part.locator("summary").click({ timeout: 5000 });
}

/** Presses a row of the Studio at a desk that waits in its fold "More". */
export async function inMore(studio, id) {
  const more = studio.locator("details", { has: studio.page().locator("summary", { hasText: /^More$/ }) });
  if (await more.getAttribute("open", { timeout: 5000 }) === null) await more.locator("summary").click({ timeout: 5000 });
  await more.locator('[data-id="' + id + '"]').click({ timeout: 5000 });
}

/** A page of a chosen room: a dropdown at a desk, a tab on a phone. */
export async function roomPage(panel, name, phone = false) {
  if (phone) return panel.locator(".build-tabs").getByText(name, { exact: true }).tap({ timeout: 5000 });
  const fold = panel.locator('.folds [data-page="' + name + '"]');
  if (await fold.getAttribute("aria-expanded", { timeout: 5000 }) !== "true") await fold.click({ timeout: 5000 });
}

/** Move, scale or rotate: the small toolbar beside the axes, or Build's bar. Then its key on the chosen thing. */
export async function transform(page, dock, grip, key) {
  await dock.locator('[data-grip="' + grip + '"]:visible, .bm.bar [data-build="' + grip[0].toUpperCase() + grip.slice(1) + '"]:visible').first().click({ timeout: 5000 });
  if (key) await page.keyboard.press(key);
}
