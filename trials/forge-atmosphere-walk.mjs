// The guard room in the evening, in a window of this machine's Chrome, to walk round in until it is closed.
//
//   WALK=only sh trials/forge-atmosphere.sh
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { guardRoom } from "./forge-atmosphere-page.mjs";
import { resolve } from "node:path";

const browser = await chromium.launch({ channel: "chrome", headless: false, args: [...SEALED(), ...GRAPHICS, "--start-maximized"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: null });
  const { page } = await guardRoom(ctx, resolve(process.argv[2] ?? "sites/forge/dist"));
  await page.evaluate(() => { window.__forge.theForge().group.userData.evening.on = true; });
  console.log("The room is open. W, A, S and D or the arrows walk, the mouse looks round.");
  console.log("Open the menu and choose Travel for the switches. Close the window when you're done.");
  await page.waitForEvent("close", { timeout: 0 });
} finally { await browser.close(); }
