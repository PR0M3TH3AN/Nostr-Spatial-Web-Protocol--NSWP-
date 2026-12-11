/**
 * `whenSessionGranted` (ui/headset.ts), exported from `nswp-sdk/three` for pages with their own way into VR: the kit
 * listens for `sessiongranted` from the moment it is loaded, so a page asking after the event came is answered at once,
 * and for as long as the page lives: BitBrowser says it again when a sign-in window it opened in VR closes itself.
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

  it("waits for the browser's word, then runs what was waiting, once for each word", async () => {
    const xr = new EventTarget();
    vi.stubGlobal("navigator", { xr, userAgent: "a headset" });
    const { whenSessionGranted } = await import("../src/ui/headset.js");
    const ran = vi.fn();
    whenSessionGranted(ran);
    expect(ran).not.toHaveBeenCalled();
    xr.dispatchEvent(new Event("sessiongranted"));
    expect(ran.mock.calls).toEqual([[false]]);
  });

  it("a second word after a door's, as when a sign-in window over the world closes: run again, as again", async () => {
    const xr = new EventTarget();
    vi.stubGlobal("navigator", { xr, userAgent: "a headset" });
    const { whenSessionGranted } = await import("../src/ui/headset.js");
    const ran = vi.fn();
    const stop = whenSessionGranted(ran);
    // Through a door: the session carried on.
    xr.dispatchEvent(new Event("sessiongranted"));
    // Later, on the same page: VR ended for a sign-in window, which closed itself, and the browser gives it back.
    xr.dispatchEvent(new Event("sessiongranted"));
    expect(ran.mock.calls).toEqual([[false], [true]]);
    stop();
    xr.dispatchEvent(new Event("sessiongranted"));
    expect(ran).toHaveBeenCalledTimes(2);
  });

  it("runs at once when the word came before it was asked", async () => {
    const xr = new EventTarget();
    vi.stubGlobal("navigator", { xr, userAgent: "a headset" });
    const { whenSessionGranted } = await import("../src/ui/headset.js");
    xr.dispatchEvent(new Event("sessiongranted"));
    const ran = vi.fn();
    whenSessionGranted(ran);
    expect(ran.mock.calls).toEqual([[false]]);
    // And again at the next word.
    xr.dispatchEvent(new Event("sessiongranted"));
    expect(ran.mock.calls).toEqual([[false], [true]]);
  });
});
