// The guard room in the evening with its close-up detail, in a window of this machine's Chrome, to walk round in until it is closed.
//
//   WALK=only sh trials/forge-close-up.sh
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { guardRoom } from "./forge-atmosphere-page.mjs";
import { resolve } from "node:path";

const browser = await chromium.launch({ channel: "chrome", headless: false, args: [...SEALED(), ...GRAPHICS, "--start-maximized"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: null });
  const { page } = await guardRoom(ctx, resolve(process.argv[2] ?? "sites/forge/dist"));
  await page.evaluate(() => {
    const f = window.__forge.theForge();
    f.blockout.coatings.shade.rooms.sharp = true;
    f.group.userData.evening.on = f.group.userData.close.on = true;
  });
  console.log("The room is open. W, A, S and D or the arrows walk, the mouse looks round.");
  console.log("The evening's light comes in after about half a minute. Then walk up to the broken wall over the desk.");
  console.log("For the switches press Menu, then BitPortal, then Travel, then Close-up detail. Close the window when you're done.");
  await page.waitForEvent("close", { timeout: 0 });
} finally { await browser.close(); }
