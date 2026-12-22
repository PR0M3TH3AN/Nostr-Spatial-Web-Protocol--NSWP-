/**
 * What an engine's page (Godot's) says of the visitor to a client that has the menu above it: never that it has their
 * name, so the client offers no "Sign out" there, which nothing in the engine's page would answer (NSWP-02, `state`).
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanMenuWorld } from "@nswp/core";
import type { MenuAboveOptions } from "../src/menu-above.js";
import { createControls } from "../src/ui/model.js";
import { signInRows } from "../src/ui/port-below.js";

let given: MenuAboveOptions | null = null;
vi.mock("../src/menu-above.js", async (actual) => ({
  ...(await actual<typeof import("../src/menu-above.js")>()),
  portAbove: (_controls: unknown, opts: MenuAboveOptions) => {
    given = opts;
    return { ready: new Promise(() => {}), has: true, onChange: () => () => {}, menu: { open: false, setOpen: () => {}, cover: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), bounds: () => [] }, dispose: () => {} };
  },
}));

beforeEach(() => {
  given = null;
  const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  vi.stubGlobal("window", { sessionStorage: store });
  vi.stubGlobal("sessionStorage", store);
  vi.stubGlobal("document", { documentElement: {}, addEventListener: () => {} });
  vi.stubGlobal("location", { origin: "https://world.example", hostname: "world.example", host: "world.example", pathname: "/", search: "", hash: "", href: "https://world.example/" });
});
afterEach(() => void vi.unstubAllGlobals());

it("an engine's page says no name and gives no signing out, and the client shows no Sign out over it", async () => {
  const { earlyMenu } = await import("../src/engine-menu.js");
  earlyMenu({ title: "The Foundry", home: () => true });
  expect(given).not.toBeNull();
  const said = given!.state!();
  expect("named" in said).toBe(false);
  expect(given!.signOut).toBeUndefined();
  const real = await vi.importActual<typeof import("../src/menu-above.js")>("../src/menu-above.js");
  const world = cleanMenuWorld(real.describeWorld(createControls({ title: "The Foundry" }).view(), { ...said, signOut: !!given!.signOut }))!;
  expect(world.state).toMatchObject({ named: false, signOut: false });
  const c = createControls({ title: "The portal" });
  c.add(...signInRows({ world, signOut: () => {} } as never, { ask: () => {} }));
  expect((c.view().sections.find((s) => s.id === "you")?.items ?? []).map((i) => i.id)).toEqual([]);
});
