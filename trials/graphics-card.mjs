// Which graphics card a trial's page draws with, by the name WebGL gives, and how often a bare page loses its drawing context as it
// opens. With --old also with Chrome's own Vulkan feature, which the trials used before. Opens no address. Under half a minute.
// node trials/graphics-card.mjs [--old]
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
const TRIES = 5, sets = [["the trials' switches", GRAPHICS], ...(process.argv.includes("--old") ? [["with Chrome's Vulkan feature", [...GRAPHICS, "--enable-features=Vulkan"]]] : [])];
let bad = false;
for (const [name, args] of sets) {
  const cards = new Set();
  let lost = 0;
  for (let i = 0; i < TRIES; i++) {
    const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...args] });
    try {
      const page = await browser.newPage(), got = await page.evaluate(async () => {
        const canvas = document.body.appendChild(document.createElement("canvas"));
        let lost = false;
        canvas.addEventListener("webglcontextlost", () => { lost = true; });
        const gl = canvas.getContext("webgl2"), names = gl?.getExtension("WEBGL_debug_renderer_info");
        const card = names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : "no WebGL 2";
        await new Promise((done) => setTimeout(done, 700));
        return { card, lost };
      });
      cards.add(got.card);
      lost += +got.lost;
    } finally { await browser.close(); }
  }
  const real = [...cards].every((c) => /vulkan/i.test(c) && !/swiftshader|llvmpipe|lavapipe|software|no webgl/i.test(c));
  console.log(name + ":", [...cards].join(" / "), "| lost its context in " + lost + " of " + TRIES);
  if (args === GRAPHICS && (!real || lost)) bad = true;
}
console.log(bad ? "bad: not a real graphics card through Vulkan, or a lost context" : "all good");
process.exit(bad ? 1 : 0);
