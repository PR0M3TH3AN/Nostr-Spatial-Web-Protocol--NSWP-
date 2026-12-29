// The Forge's own controls, as a hand uses them. The tools at the left of a wide screen stand in groups, and only the groups there is
// room for are open. The Build tools' panel keeps what is seldom needed in dropdowns. Sliders have no arrows: they are dragged, stepped
// with the arrow keys or typed. A move, a turn and a size are widgets, and the arrow keys once something is chosen.

/** Through the menu of the three modes, where the build has one. */
async function mode(dock, name) {
  await dock.locator(".mode-pick").click({ timeout: 5000 });
  await dock.locator('.bm.menu [data-build="' + name + '"]').click({ timeout: 5000 });
}

/** Opens the group of tools that holds this one, if it is shut. A phone has no groups, and neither has an older Forge.
 *  With a menu of modes, Wall and Floor stand in Build only, and what Build hasn't stands in World. */
export async function reveal(dock, name) {
  await dock.first().waitFor({ state: "attached" });
  if (await dock.locator(".mode-pick").count() && !await dock.getByRole("button", { name, exact: true }).count()) {
    const build = await dock.locator(".bm.rack").isVisible();
    if (!build && ["Wall", "Floor"].includes(name)) await mode(dock, "Build");
    else if (build && await dock.locator('.rail [data-tool="' + name + '"]').count()) await mode(dock, "World");
  }
  const fold = dock.locator('.rail section[data-shut]:has([data-tool="' + name + '"]) .fold');
  if (await fold.count()) await fold.first().click({ timeout: 5000 });
}

/** Presses a tool, wherever it stands. */
export async function pressTool(dock, name, options = { timeout: 5000 }) {
  await reveal(dock, name);
  await dock.locator('[data-tool="' + name + '"]:visible, .bm.rack [data-build="' + name + '"]:visible').first().click(options);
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

/** A page of a chosen room: a dropdown at a desk, a tab on a phone. */
export async function roomPage(panel, name, phone = false) {
  if (phone) return panel.locator(".build-tabs").getByText(name, { exact: true }).tap({ timeout: 5000 });
  const fold = panel.locator('.folds [data-page="' + name + '"]');
  if (await fold.getAttribute("aria-expanded", { timeout: 5000 }) !== "true") await fold.click({ timeout: 5000 });
}

/** Move, scale or rotate: the small toolbar beside the axes, then its key on the chosen thing. */
export async function transform(page, dock, grip, key) {
  await dock.locator('[data-grip="' + grip + '"]').click({ timeout: 5000 });
  if (key) await page.keyboard.press(key);
}
