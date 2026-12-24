import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanMenuWorld } from "@nswp/core";
import { configure } from "../src/index.js";
import { describeWorld } from "../src/menu-above.js";
import type { MenuDrawing } from "../src/menu-drawing.js";
import { pressMenu } from "../src/menu-press.js";
import type { WorldSigner } from "../src/signer.js";
import { agentsAction, AGENTS_ROW } from "../src/ui/agents-row.js";
import { addAgentsTab, addOwnAppTabs } from "../src/ui/app-tabs.js";
import { APP_TABS } from "../src/ui/apps.js";
import { signerAction, useWorldSigner } from "../src/ui/identity.js";
import { createLentTab } from "../src/ui/lent-tab.js";
import { createControls } from "../src/ui/model.js";
import { hostVrAside } from "../src/ui/vr-aside.js";

/**
 * Wallet, Files and BitAgents side by side in every world's menu, and what each does where the visitor is
 * (docs/plans/files-money-and-agents-everywhere.md; ui/app-tabs.ts).
 */
const PAGE = "https://signin.example/connect/";
let presenting = false;
let windows = false;
let payment = false;
const opened = vi.fn((..._a: unknown[]) => null);
const kept = new Map<string, string>();
const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };

const setUp = (with_: Partial<WorldSigner> = {}) => {
  const signer = { state: "unlocked", guest: false, pubkey: "ab".repeat(32), host: "signin.example", page: PAGE, panel: false, vr: [], more: [], offers: null, asking: false, unanswered: false, confirming: null, paymentFirst: () => payment, want: () => true, unlock: vi.fn(() => true), onChange: () => () => {}, onRefusedWords: () => () => {}, dispose() {}, ...with_ };
  useWorldSigner(signer as unknown as WorldSigner);
  const controls = createControls({ title: "A world" });
  const xr = { presenting: () => presenting };
  const end = vi.fn(async () => {});
  hostVrAside(controls, { presenting: () => presenting, end, back: vi.fn(), openFromHere: vi.fn() });
  // A world's own rows first, so that the tabs' place is the menu's and not the order they were added in.
  controls.add({ id: "chair", section: "room", label: "Sit down", act: () => {} }, { id: "door", section: "travel", label: "A door", act: () => {} });
  controls.add(signerAction(controls, xr));
  addOwnAppTabs(controls, xr);
  addAgentsTab(controls, agentsAction(controls), xr);
  const tab = (id: string) => controls.view().sections.find((s) => s.id === id);
  return { controls, signer, end, tab, say: vi.spyOn(controls, "say"), tabs: () => controls.view().sections.map((s) => s.id).filter((id) => id !== "look"), rows: (id: string) => tab(id)?.items.map((i) => i.id) ?? [] };
};
const soon = () => new Promise((done) => setTimeout(done, 0));

beforeEach(() => {
  presenting = windows = payment = false;
  opened.mockClear();
  kept.clear();
  vi.stubGlobal("nswp", { can: (name: string) => name === "windows" && windows });
  vi.stubGlobal("window", { open: opened, sessionStorage: store, addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal("sessionStorage", store);
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("location", { origin: "https://world.example", hostname: "world.example", pathname: "/w/", href: "https://world.example/w/", assign: vi.fn() });
  configure({ defaultAirlock: "https://portal.example/go/", defaultSigner: null, trustedClients: null });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  configure({ defaultSigner: null, trustedClients: null });
});

describe("the visitor's own apps, as tabs", () => {
  it("stand side by side after You, in one order, whatever a world added first", () => {
    const m = setUp();
    expect(m.tabs()).toEqual(["travel", "you", "bl-wallet", "bl-files", "agents", "room"]);
    expect(APP_TABS.map((t) => m.tab(t.id)!.label)).toEqual(["Wallet", "Files", "BitAgents"]);
    // Each is one button. Neither You nor Travel has a second way to the same thing.
    expect(APP_TABS.map((t) => m.rows(t.id))).toEqual([["wallet"], ["files"], ["agents"]]);
    expect([m.rows("travel"), m.rows("you")]).toEqual([["door"], ["signer"]]);
  });

  it("say to sign in, with the button for it, to whoever isn't", async () => {
    const m = setUp({ state: "locked" } as Partial<WorldSigner>);
    for (const id of ["bl-wallet", "bl-files"]) expect(m.rows(id)).toEqual([`sign-in-${id}`]);
    expect(m.tab("bl-files")!.note).toBe("Sign in to open your files, here and in every world.");
    m.controls.run("sign-in-bl-files");
    await soon();
    expect(m.signer.unlock).toHaveBeenCalledTimes(1);
  });

  it("aren't there where nobody can sign in, or where the page names no client", () => {
    kept.set("nswp:return-airlock", "https://elsewhere.example/go/");
    expect(setUp({ state: "none", page: null } as Partial<WorldSigner>).tabs()).toEqual(["travel", "room"]);
  });

  it("offer a guest what the client's panel can open, and to secure the account", () => {
    const framed = setUp({ guest: true, panel: true } as Partial<WorldSigner>);
    expect(framed.rows("bl-wallet")).toEqual(["sign-in-bl-wallet", "wallet"]);
    expect(framed.tab("bl-wallet")!.items[0]!.label).toBe("Secure this account");
    // No page outside the client can see this guest: said, and no button that would open an empty one.
    const alone = setUp({ guest: true } as Partial<WorldSigner>);
    expect(alone.rows("bl-wallet")).toEqual(["sign-in-bl-wallet"]);
    expect(alone.tab("bl-wallet")!.note).toContain("from BitPortal's own menu");
  });

  it("at a desk: a tab of its own, with the page's own head, and the world left as it is", async () => {
    const m = setUp();
    expect(m.tab("bl-files")!.note).toBe("Opens your files in a tab of its own, at signin.example.");
    m.controls.run("files");
    await soon();
    expect(opened.mock.calls).toEqual([[`${PAGE}#files`, "_blank", "noopener"]]);
    expect(m.say).toHaveBeenCalledWith("Your files are opening in a tab of their own.");
  });

  it("in a headset's other browsers: the line says it leaves VR, and the button does", async () => {
    vi.useFakeTimers();
    presenting = true;
    const m = setUp();
    expect(m.tab("bl-wallet")!.note).toBe("Opens your wallet on signin.example, out of VR for a moment. Back into VR brings you back here.");
    expect(m.tab("agents")!.note).toBe(AGENTS_ROW.room);
    // The tab alone opens nothing here: it is the button that leaves.
    m.controls.signal("tab:bl-wallet");
    await vi.advanceTimersByTimeAsync(5000);
    expect(opened).not.toHaveBeenCalled();
    m.controls.run("wallet");
    await vi.advanceTimersByTimeAsync(5000);
    expect(opened.mock.calls).toEqual([[`${PAGE}#wallet`, "_blank", "noopener"]]);
    expect(m.end).toHaveBeenCalledTimes(1);
  });
});

describe("in a headset whose browser shows windows over the world", () => {
  const press = (controls: ReturnType<typeof createControls>, id: string) => {
    let up = "travel";
    pressMenu(controls, {} as MenuDrawing, id, { measure: () => 0, section: () => up, setSection: (to) => void (up = to) });
    return () => up;
  };
  beforeEach(() => void (presenting = windows = true));

  it("one press on the tab opens the app, in the strip and on the bar alike", async () => {
    const m = setUp();
    for (const [id, address] of [["bl-wallet", `${PAGE}?in=menu#wallet`], ["bl-files", `${PAGE}?in=menu#files`], ["agents", "https://portal.example/agents/"]])
      for (const from of ["tab:", "bar:tab:"]) {
        opened.mockClear();
        const up = press(m.controls, `${from}${id}`);
        await soon();
        expect(opened.mock.calls, from + id).toEqual([[address, "_blank", "noopener"]]);
        expect(up()).toBe(id);
      }
    expect(m.end).not.toHaveBeenCalled();
    expect(m.tab("bl-files")!.note).toBe("Opens over this world. You stay in VR.");
  });

  it("opens nothing at a press on any other tab, while a payment is open, or signed out", async () => {
    const m = setUp();
    press(m.controls, "tab:room");
    payment = true;
    press(m.controls, "tab:bl-wallet");
    await soon();
    payment = false;
    press(setUp({ state: "locked" } as Partial<WorldSigner>).controls, "tab:bl-files");
    await soon();
    expect(opened).not.toHaveBeenCalled();
  });

  it("has BitAgents once: the window has all of it, so what the client lends is left out", () => {
    const m = setUp();
    createLentTab(m.controls, () => {}).take({ id: "agents", label: "BitAgents", rows: [{ id: "a", label: "Ada", kind: "button" }] });
    expect(m.tabs().filter((id) => id.includes("agents"))).toEqual(["agents"]);
  });
});

describe("beside a client", () => {
  it("a lent BitAgents tab stands in this one's place, and this one comes back after", () => {
    presenting = true;
    const m = setUp({ guest: true, panel: true } as Partial<WorldSigner>);
    const lent = createLentTab(m.controls, () => {});
    lent.take({ id: "agents", label: "BitAgents", rows: [{ id: "a", label: "Ada", kind: "button" }] });
    expect(m.tabs()).toEqual(["travel", "you", "bl-wallet", "bl-files", "lent:agents", "room"]);
    lent.take(null);
    expect(m.tabs()).toEqual(["travel", "you", "bl-wallet", "bl-files", "agents", "room"]);
  });

  it("a world never says them upward; a page of the client's own may fill BitAgents, as it did", () => {
    const { controls } = setUp();
    const said = (own: boolean) => cleanMenuWorld(describeWorld(controls.view(), {}, "", own), { own })!.sections.map((s) => s.id);
    expect(said(false).filter((id) => APP_TABS.some((t) => t.id === id))).toEqual([]);
    expect(said(true)).toContain("agents");
  });
});
