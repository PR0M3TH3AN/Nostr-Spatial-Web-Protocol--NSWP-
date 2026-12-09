/**
 * `whenSessionGranted` (ui/headset.ts), exported from `nswp-sdk/three` for pages with their own way into VR: the kit
 * listens for `sessiongranted` from the moment it is loaded, so a page asking after the event came is answered at once.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("whenSessionGranted", () => {
  it("is the kit's own, from nswp-sdk/three", async () => {
    const three = await import("../src/three.js");
    const headset = await import("../src/ui/headset.js");
    expect(three.whenSessionGranted).toBe(headset.whenSessionGranted);
  }, 60_000);

  it("waits for the browser's word, then runs what was waiting, once", async () => {
    const xr = new EventTarget();
    vi.stubGlobal("navigator", { xr, userAgent: "a headset" });
    const { whenSessionGranted } = await import("../src/ui/headset.js");
    const ran = vi.fn();
    whenSessionGranted(ran);
    expect(ran).not.toHaveBeenCalled();
    xr.dispatchEvent(new Event("sessiongranted"));
    xr.dispatchEvent(new Event("sessiongranted"));
    expect(ran).toHaveBeenCalledTimes(1);
  });

  it("runs at once when the word came before it was asked", async () => {
    const xr = new EventTarget();
    vi.stubGlobal("navigator", { xr, userAgent: "a headset" });
    const { whenSessionGranted } = await import("../src/ui/headset.js");
    xr.dispatchEvent(new Event("sessiongranted"));
    const ran = vi.fn();
    whenSessionGranted(ran);
    expect(ran).toHaveBeenCalledTimes(1);
  });
});
