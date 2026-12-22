/**
 * What an engine's page (Godot's) says of the visitor to a client that has the menu above it: where signing in stands
 * and whether it has their name, as a Three.js world does, so the client's own rows are there to press (NSWP-02,
 * `state`). Before the engine has asked for its menu it says neither.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanMenuWorld } from "@nswp/core";
import type { MenuAboveOptions } from "../src/menu-above.js";
import { createControls } from "../src/ui/model.js";
import { signInRows } from "../src/ui/port-below.js";
import { configure } from "../src/index.js";
import type { WorldSigner } from "../src/signer.js";
import { signInFacts, useWorldSigner } from "../src/ui/identity.js";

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

const rows = async (said: object) => {
  const real = await vi.importActual<typeof import("../src/menu-above.js")>("../src/menu-above.js");
  const world = cleanMenuWorld(real.describeWorld(createControls({ title: "The Foundry" }).view(), { ...said, signOut: !!given?.signOut }))!;
  const c = createControls({ title: "The portal" });
  c.add(...signInRows({ world, signOut: () => {} } as never, { ask: () => {}, secure: () => {} }));
  return (c.view().sections.find((s) => s.id === "you")?.items ?? []).map((i) => i.id);
};

it("before the engine asks for its menu: no name and no signing in", async () => {
  const { earlyMenu } = await import("../src/engine-menu.js");
  earlyMenu({ title: "The Foundry", home: () => true });
  expect(given).not.toBeNull();
  const said = given!.state!();
  expect("named" in said || "signIn" in said).toBe(false);
  expect(await rows(said)).toEqual([]);
  // Nothing signs for anybody here yet: the client's own press does nothing, and breaks nothing.
  expect(() => given!.signOut!()).not.toThrow();
});

it("where signing in stands, from what signs for the visitor here", async () => {
  configure({ defaultAirlock: "https://portal.example/go/", defaultSigner: null });
  try {
    expect(signInFacts()).toEqual({ named: false, guest: false, signIn: "none" });
    configure({ defaultSigner: "https://sign.example/" });
    const signer = (has: object) => useWorldSigner({ state: "locked", pubkey: null, name: "", asking: false, unanswered: false, guest: null, onChange: () => () => {}, dispose: () => {}, ...has } as unknown as WorldSigner);
    signer({});
    expect(signInFacts()).toEqual({ named: false, guest: false, signIn: "ready" });
    signer({ asking: true });
    expect(signInFacts().signIn).toBe("asking");
    signer({ state: "none", unanswered: true });
    expect(signInFacts().signIn).toBe("unanswered");
    signer({ state: "unlocked", pubkey: "ab".repeat(32) });
    expect(signInFacts()).toEqual({ named: true, guest: false, signIn: "ready" });
    signer({ state: "unlocked", pubkey: "ab".repeat(32), guest: true });
    expect(signInFacts()).toEqual({ named: true, guest: true, signIn: "ready" });
  } finally {
    configure({ defaultSigner: null });
  }
});
