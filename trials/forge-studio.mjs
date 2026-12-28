// Forge's Studio at a desk, from the last build of sites/forge/dist. There is no outside network.
//
//   node trials/forge-studio.mjs check <folder>   goes through its panels in a hidden Chrome, with pictures and a summary
//   node trials/forge-studio.mjs open <folder>    a window to model in. Files saved there land in the folder
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";

const [what = "check", folder = join(ROOT, ".shots/studio")] = process.argv.slice(2), out = resolve(folder), check = what === "check";
mkdirSync(out, { recursive: true });
const lines = [], errors = [];
let bad = 0;
const say = (words) => { console.log(words); lines.push(words); };
const test = async (name, f) => {
  let got;
  try { got = await f(); } catch (e) { got = String(e.message ?? e).split("\n")[0]; }
  if (got !== true) bad++;
  say((got === true ? "ok    " : "FAIL  ") + name + (got === true || got === undefined ? "" : " · " + JSON.stringify(got)));
};

const browser = await chromium.launch({ channel: "chrome", headless: check, args: [...SEALED(), ...GRAPHICS, "--mute-audio", ...(check ? [] : ["--start-maximized"])] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", acceptDownloads: true, viewport: check ? { width: 1504, height: 1003 } : null });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, join(ROOT, "sites/forge/dist"));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin + "/");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  const begin = page.getByRole("button", { name: "Start creating" });
  await begin.waitFor({ timeout: 5000 }).then(() => begin.click()).catch(() => {});
  await page.getByRole("button", { name: "Studio", exact: true }).first().click();
  const studio = page.locator('aside[aria-label="Studio"]');
  await studio.locator(".shelf").waitFor({ timeout: 20000 });

  if (!check) {
    page.on("download", async (d) => { const to = join(out, d.suggestedFilename()); await d.saveAs(to).then(() => console.log("Saved: " + to), () => console.log("That file could not be saved.")); });
    console.log("The Studio is open. Ctrl-click picks several things. 1 to 4 choose object, face, edge and point.");
    console.log("G, S and R move, scale and rotate. E, I and B extrude, inset and bevel: then drag the face, or type the distance.");
    console.log("Files you save there land in " + out + ". Close the window when you're done.");
    await page.waitForEvent("close", { timeout: 0 });
  } else {
    const press = (id) => studio.locator(`[data-id="fg-studio-${id}"]`).first().click();
    const model = () => page.evaluate(() => structuredClone(window.__forge.theForge().bench.draft.model));
    const handles = () => page.evaluate(() => { const h = window.__forge.theForge().handles; return h.visible ? h.source?.axes ?? "" : ""; });
    const picture = (name) => page.screenshot({ path: join(out, name + ".png") });
    const settle = () => page.waitForTimeout(350);
    await settle();
    await picture("1-objects");
    await test("the world's own panels are away", async () => !(await page.locator('aside[aria-label="Forge workspace"] .rail').isVisible()) && !(await page.locator('aside[aria-label="Forge inspector"]').isVisible()));
    await test("the list has the model and its parts", async () => (await studio.getByRole("treeitem").count()) > 5);
    await test("File, then a new model", async () => { await studio.getByRole("button", { name: "File ▾" }).click(); await press("new"); await settle(); return (await model()).parts.length === 1; });
    await test("the arrows stand on the part", async () => (await handles()) === "xyzrs");
    await test("face mode", async () => { await page.keyboard.press("2"); await settle(); return (await studio.locator('[data-id="fg-studio-mesh-Face"]').getAttribute("aria-pressed")) === "true"; });
    await test("the arrows stand on the face", async () => (await handles()).startsWith("xyz"));
    await test("E extrudes and shows the distance", async () => { await page.keyboard.press("e"); await settle(); return (await model()).parts[0].edits?.at(-1)?.[0] === "Extrude" && studio.locator('[id="fg-studio-mesh-step"]').isVisible(); });
    await test("a typed distance changes that same step", async () => {
      const field = studio.locator('[id="fg-studio-mesh-step"]');
      await field.fill("40"); await field.press("Enter"); await settle();
      const edits = (await model()).parts[0].edits;
      return (edits.length === 1 && edits[0][2] === 40) || edits;
    });
    await picture("2-faces");
    await test("S shows the scale cube", async () => { await page.keyboard.press("s"); await settle(); return page.evaluate(() => window.__forge.theForge().handles.usable === "scale"); });
    await page.keyboard.press("g");
    await test("a shape is added, and both make a group", async () => {
      await page.keyboard.press("1"); await press("new-Cylinder"); await settle();
      await studio.getByRole("treeitem").nth(1).click(); await studio.getByRole("treeitem").nth(2).click({ modifiers: ["Control"] });
      await page.keyboard.press("Control+g"); await settle();
      const parts = (await model()).parts;
      return (parts.length === 2 && parts.every((p) => p.path?.length === 1)) || parts.map((p) => p.path ?? null);
    });
    await picture("3-group");
    await test("a model file is saved", async () => {
      await studio.getByRole("button", { name: "File ▾" }).click();
      await picture("4-file-menu");
      const down = page.waitForEvent("download", { timeout: 10000 });
      await press("file-save");
      const d = await down;
      await d.saveAs(join(out, d.suggestedFilename()));
      return d.suggestedFilename().endsWith(".forge-model.json") || d.suggestedFilename();
    });
    await test("World goes back to the level", async () => { await page.getByRole("button", { name: "World", exact: true }).first().click(); await settle(); return !(await studio.isVisible()) && page.locator('aside[aria-label="Forge workspace"] .rail').isVisible(); });
    await test("no page errors", () => !errors.length || errors.slice(0, 5));
    say(bad ? bad + " of these failed" : "all good");
    writeFileSync(join(out, "summary.txt"), lines.join("\n") + "\n");
    console.log("Pictures and this list: " + out);
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
