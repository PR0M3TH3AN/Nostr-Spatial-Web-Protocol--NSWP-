import { afterEach, expect, it, vi } from "vitest";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "../src/forge.js";
import { inspector } from "../src/inspector.js";
import { Small, smallPage } from "./small-dom.js";

afterEach(() => { vi.unstubAllGlobals(); });

/** What a sheet asks of its page beyond a panel's. */
class Part extends Small {
  querySelectorAll() { return []; }
  get childNodes() { return this.children; }
  get options() { return this.children; }
  get lastChild() { return this.children.at(-1); }
  before(it: Small) { this.parent!.children.splice(this.parent!.children.indexOf(this), 0, it); it.parent = this.parent; }
}

/** The Studio's sheet as it is drawn, with a page and an editor that say only what it asks for. */
function sheet(wide: boolean) {
  const page = smallPage(), any = (o: object = {}): any => new Proxy(o, { get: (t: any, k) => k in t ? t[k] : undefined });
  for (const [k, v] of Object.entries(page.globals)) vi.stubGlobal(k, v);
  vi.stubGlobal("document", { ...page.globals.document, createElement: (tag: string) => new Part(tag), querySelector: () => null, addEventListener() {} });
  vi.stubGlobal("window", page.globals);
  const run = vi.fn(() => true), past: string[] = [], future: string[] = [];
  const f = any({
    panel: "studio", mode: "off", blockout: any({ tool: null, state: {} }), pen: any({ enabled: false, reviews: any(), current: () => undefined }),
    elevation: any(), bench: any({ active: true }),
    get canUndo() { return !!past.length; }, get canRedo() { return !!future.length; },
    historyHint: (redo = false) => (redo ? "Redo" : "Undo") + " model edit",
  }) as Forge;
  const kit = { controls: { view: () => ({ sections: [{ id: "forge", title: "Forge", items: [] }] }), run, subscribe() {}, say() {}, add() {} } } as unknown as WorldKit;
  const it = inspector(kit, f, new Small("aside") as unknown as HTMLElement, { media: "(min-width:900px)", matches: wide, addEventListener() {} } as unknown as MediaQueryList);
  const root = (it.host as unknown as Small).shadowRoot!;
  return { open: () => it.open(), run, past, future, named: (words: string) => root.all.filter((b) => b.tag === "button" && b.textContent === words) };
}

it("has Undo and Redo on a phone's Studio sheet, which covers the tools below it", () => {
  const { open, run, past, future, named } = sheet(false);
  open();
  // They are there from the start and keep their places. With nothing to take back they rest.
  expect([named("Undo"), named("Redo")].map((b) => b.map((x) => x.disabled))).toEqual([[true], [true]]);
  past.push("moved");
  open();
  const [undo] = named("Undo");
  expect([undo.disabled, undo.title, named("Redo")[0].disabled]).toEqual([false, "Undo model edit", true]);
  undo.press();
  expect(run).toHaveBeenLastCalledWith("forge-undo");
  future.push(past.pop()!);
  open();
  expect([named("Undo")[0].disabled, named("Redo")[0].disabled]).toEqual([true, false]);
  named("Redo")[0].press();
  expect(run).toHaveBeenLastCalledWith("forge-redo");
});

it("leaves them to the toolbar where that stays beside the sheet", () => {
  const { open, named } = sheet(true);
  open();
  expect(named("Undo")).toEqual([]);
});
