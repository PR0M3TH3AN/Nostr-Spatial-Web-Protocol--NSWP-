import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { countPublicVisit } from "../src/usage.js";

vi.mock("../src/usage-client.js", () => ({}));
const install = vi.fn();
const add = vi.fn();
const xr = { isPresenting: false };
const kit = { controls: { add, say: vi.fn() }, editorXR: () => xr } as unknown as Parameters<typeof countPublicVisit>[0];
const base = "https://forge.bitblocks.network/";
beforeEach(() => {
  const host = { top: {}, BitPulseUsage: { install } };
  host.top = host;
  vi.stubGlobal("window", host);
  vi.stubGlobal("document", { querySelector: () => null });
  vi.stubGlobal("localStorage", { getItem: () => null });
  vi.stubGlobal("location", { href: base + "woodland" });
  install.mockClear();
  add.mockClear();
  vi.mocked(kit.controls.say).mockClear();
  xr.isPresenting = false;
  let enabled = true;
  install.mockReturnValue({ enabled: () => enabled, setEnabled(value: boolean) { enabled = value; } });
});
afterEach(() => { vi.unstubAllGlobals(); });

it("names no world, rechecks the page, pauses immersive mode, and provides an in-menu opt out", () => {
  countPublicVisit(kit, "woodland", false);
  const options = install.mock.calls[0][0];
  expect(options).toEqual({ app: "forge", surface: "world", eligible: expect.any(Function) });
  expect(options.eligible()).toBe(true);
  expect(options.eligible()).toBe(true);
  expect(kit.controls.say).toHaveBeenCalledTimes(1);
  expect(kit.controls.say).toHaveBeenCalledWith("Public visits are counted", expect.stringContaining("View"));
  xr.isPresenting = true;
  expect(options.eligible()).toBe(false);
  xr.isPresenting = false;
  location.href = base + "?resume=1";
  expect(options.eligible()).toBe(false);
  const row = add.mock.calls[0][0];
  expect(row.on()).toBe(true);
  row.act();
  expect(row.on()).toBe(false);
});

it("only admits a direct visit to the dedicated stress fixture or a verified door", () => {
  countPublicVisit(kit, undefined, false);
  for (const path of ["", "?example=stress640", "?example=stress#private", "?example=stress&resume=1", "?seed=1", "?root=private"]) {
    location.href = base + path;
    countPublicVisit(kit, undefined, true);
  }
  location.href = base + "?example=stress";
  vi.stubGlobal("localStorage", { getItem: () => "1" });
  countPublicVisit(kit, undefined, true);
  expect(install).not.toHaveBeenCalled();
  vi.stubGlobal("localStorage", { getItem: () => null });
  countPublicVisit(kit, undefined, true);
  expect(install.mock.calls[0][0].surface).toBe("stress");
  vi.stubGlobal("window", { top: {}, BitPulseUsage: { install } });
  countPublicVisit(kit, undefined, true);
  expect(install).toHaveBeenCalledTimes(1);
});
