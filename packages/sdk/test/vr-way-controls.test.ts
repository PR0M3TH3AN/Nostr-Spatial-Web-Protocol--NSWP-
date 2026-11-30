import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The VR way in a place with an identity section of its own (BitPortal's room): it hands the kit its signer
 * (`useWorldSigner`) and adds the VR way's tabs (`addVrWayControls`). They show where the signer's state has `vr`,
 * and not where it hasn't. And a signer handed over late is still the one everything uses.
 */
type Fake = ReturnType<typeof fakeSigner>;
function fakeSigner(vr: string[] = []) {
  const watchers = new Set<() => void>();
  return {
    state: "unlocked" as string,
    pubkey: "ab".repeat(32),
    host: "bitlogin.network",
    panel: false,
    guest: null as boolean | null,
    vr,
    confirming: null,
    disposed: 0,
    onChange(fn: () => void) {
      watchers.add(fn);
      return () => watchers.delete(fn);
    },
    onRefusedWords() {
      return () => {};
    },
    walletState: vi.fn(async () => ({ balance: 21, mints: [] })),
    filesList: vi.fn(async () => []),
    dispose() {
      this.disposed++;
    },
    change(next: string[]) {
      this.vr = next;
      for (const fn of [...watchers]) fn();
    },
  };
}
const flush = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

let identity: typeof import("../src/ui/identity.js");
let three: { addVrWayControls: typeof import("../src/ui/vr-way-controls.js").addVrWayControls };
let createControls: typeof import("../src/ui/model.js").createControls;
beforeEach(async () => {
  vi.resetModules();
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("location", { origin: "https://portal.example", pathname: "/", search: "", hash: "", href: "https://portal.example/" });
  identity = await import("../src/ui/identity.js");
  three = await import("../src/ui/vr-way-controls.js");
  ({ createControls } = await import("../src/ui/model.js"));
});
afterEach(() => vi.unstubAllGlobals());

function place(signer: Fake) {
  identity.useWorldSigner(signer as never);
  const controls = createControls({ title: "A room" });
  // Its own identity section, not the kit's.
  controls.addSection({ id: "you", label: "You" });
  controls.add({ id: "own-sign-in", section: "you", label: "Signed in, the room's own way", act: () => {} });
  three.addVrWayControls(controls);
  // The model's own Look tab is there in any menu; what is looked at is the rest.
  const tabs = () => controls.view().sections.map((s) => s.id).filter((id) => id !== "look");
  const you = () => controls.view().sections.find((s) => s.id === "you")?.items.map((i) => i.id) ?? [];
  return { controls, tabs, you };
}

describe("the VR way in a place with an identity section of its own", () => {
  it("adds no tab, and nothing under You, where the signer's state has no vr", () => {
    const p = place(fakeSigner([]));
    expect(p.tabs()).toEqual(["you"]);
    expect(p.you()).toEqual(["own-sign-in"]);
  });

  it("adds the Wallet and Files tabs, and its row under You, once the signer's state has vr", async () => {
    const signer = fakeSigner([]);
    const p = place(signer);
    signer.change(["wallet", "files", "buy", "post", "lists"]);
    await flush();
    expect(p.tabs()).toEqual(["you", "bitlogin-wallet", "bitlogin-files"]);
    expect(p.you()).toContain("vr-way");
    expect(p.controls.view().sections.find((s) => s.id === "bitlogin-wallet")?.card?.title).toBe("21 sats");
    expect(signer.walletState).toHaveBeenCalled();
    // Only the parts chosen.
    signer.change(["buy"]);
    expect(p.tabs()).toEqual(["you"]);
  });

  it("puts its rows under the place's own identity tab, whatever it is called", () => {
    const signer = fakeSigner(["wallet"]);
    identity.useWorldSigner(signer as never);
    const controls = createControls({ title: "A room" });
    controls.addSection({ id: "me", label: "Me" });
    three.addVrWayControls(controls, { section: "me" });
    expect(controls.view().sections.find((s) => s.id === "me")?.items.map((i) => i.id)).toContain("vr-way");
    expect(controls.view().sections.find((s) => s.id === "you")).toBeUndefined();
  });
});

describe("a signer handed over", () => {
  it("is what worldSigner() is, and one handed over later is what everything already holding it uses", () => {
    const first = fakeSigner([]);
    identity.useWorldSigner(first as never);
    const held = identity.worldSigner();
    let told = 0;
    held.onChange(() => told++);
    expect(held.vr).toEqual([]);
    const second = fakeSigner(["files"]);
    identity.useWorldSigner(second as never);
    // The same face, now the second: its listeners moved across, and told of the change.
    expect(held.vr).toEqual(["files"]);
    expect(told).toBe(1);
    second.change(["wallet"]);
    expect(told).toBe(2);
    first.change(["wallet"]);
    expect(told).toBe(2);
    // One handed over is left to whoever made it.
    expect(first.disposed).toBe(0);
  });
});
