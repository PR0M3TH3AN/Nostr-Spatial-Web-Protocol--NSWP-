// Local sealed Chrome trial only. Never put adapter names in a benchmark file.
// A Vulkan command-line flag alone does not rule out a CPU rasterizer.
export function hardwareVulkan(renderer, gpu) {
  const valid = name => typeof name === "string" && /\bvulkan\b/i.test(name)
    && !/swiftshader|llvmpipe|lavapipe|softpipe|software|warp\b|microsoft basic|virtualbox|virgl|vmware/i.test(name);
  return valid(renderer) && valid(gpu?.auxAttributes?.glRenderer)
    && /^enabled(?:_|$)/.test(gpu?.featureStatus?.webgl ?? "")
    && !/software|disabled/.test(gpu?.featureStatus?.webgl2 ?? "");
}

export async function verifyGpu(browser) {
  const session = await browser.newBrowserCDPSession();
  const page = await browser.newPage();
  try {
    const renderer = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      const debug = gl?.getExtension("WEBGL_debug_renderer_info");
      return debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
    });
    const { gpu } = await session.send("SystemInfo.getInfo");
    if (!hardwareVulkan(renderer, gpu)) {
      throw Error("Could not verify hardware Vulkan in WebGL and Chrome. Do not calibrate on a software renderer.");
    }
    return true;
  } finally {
    await page.close();
    await session.detach();
  }
}
