import { describe, expect, it } from "vitest";
import { menuKeySaid } from "../src/ui/menu-key.js";

/** The key on the corner of the menu's button while the page holds the mouse (ui/menu-key.ts). */
const view = (menu: string | null, toggle = false) => ({ keys: { menu, hotbar: true, chat: null }, world: toggle ? { toggle: true } : null }) as unknown as Parameters<typeof menuKeySaid>[0];
const held = { mouse: true, open: false, up: false };

describe("the menu's key while the page holds the mouse", () => {
  it("is the menu's own, whichever the visitor's page gave it", () => {
    expect(menuKeySaid(view("m"), held)).toEqual({ menu: "M", quiet: "~" });
    expect(menuKeySaid(view("p"), held).menu).toBe("P");
  });
  it("is Esc where the menu has no key, and ~ where Escape is the game's own", () => {
    expect(menuKeySaid(view(null), held).menu).toBe("Esc");
    expect(menuKeySaid(view(null, true), held).menu).toBe("~");
    expect(menuKeySaid(view(null, true), { ...held, up: true }).menu).toBe("");
  });
  it("is not there with a free pointer, nor while the menu is up", () => {
    expect(menuKeySaid(view("m"), { ...held, mouse: false })).toEqual({ menu: "", quiet: "" });
    expect(menuKeySaid(view("m"), { ...held, open: true })).toEqual({ menu: "", quiet: "" });
  });
});
