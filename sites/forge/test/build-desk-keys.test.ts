import { afterEach, expect, it, vi } from "vitest";
import { buildDesk } from "../src/build-desk.js";
import { buildMode, chooseMode } from "../src/build-mode.js";
import { letGo } from "../src/list-keys.js";
import { buildPage } from "./build-page.js";
vi.hoisted(() => vi.stubGlobal("__buildMode", true));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

// A field or a list, as far as a key press asks about it.
class El extends EventTarget {
  dataset = {}; isContentEditable = false; opened = false; gone = 0;
  constructor(public tag: string) { super(); }
  get tagName() { return this.tag.toUpperCase(); }
  matches(q: string) { return q === ":open" ? this.opened : q.split(",").includes(this.tag); }
  closest(q: string) { return this.matches(q) ? this : null; }
  blur() { this.gone++; this.dispatchEvent(new Event("blur")); }
}

async function desk() {
  const p = await buildPage(), heard: ((e: unknown) => void)[] = [];
  vi.stubGlobal("HTMLElement", El);
  vi.stubGlobal("window", { addEventListener: (type: string, fn: (e: unknown) => void) => { if (type === "keydown") heard.push(fn); } });
  const any = document.createElement("div") as any;
  const host = new Proxy({ hidden: false, hasAttribute: () => false }, { get: (t: any, k) => k in t ? t[k] : any[k] });
  buildDesk(p.f, { editorCovered: () => false } as never, host, any, { matches: true, media: "all", addEventListener() {} } as never, any, new Map());
  chooseMode(p.f, "Build");
  p.f.setMode("off", "select");
  const s = buildMode(p.f);
  /** Whether the desk took the key for one of Build's parts. */
  const press = (at: El, code: string) => {
    let took = false;
    for (const fn of heard) fn({ code, composedPath: () => [at], preventDefault() { took = true; }, stopImmediatePropagation() {} });
    return took;
  };
  return { s, press };
}

it("gives 1 to 4 back to Build's parts once a list worked with the mouse is done", async () => {
  const { s, press } = await desk(), list = letGo(new El("select") as unknown as HTMLSelectElement) as unknown as El;
  const select = vi.spyOn(s, "select");
  list.dispatchEvent(new Event("pointerdown"));
  // Open, a figure looks for a choice in it.
  list.opened = true;
  expect(press(list, "Digit2")).toBe(false);
  // Shut again with the choice it had, which no event tells.
  list.opened = false;
  expect(press(list, "Digit2")).toBe(true);
  expect(select).toHaveBeenCalledOnce();
  expect(list.gone).toBe(1);
});

it("leaves them to a list worked with the keyboard and to a field", async () => {
  const { press } = await desk();
  expect(press(letGo(new El("select") as unknown as HTMLSelectElement) as unknown as El, "Digit2")).toBe(false);
  expect(press(new El("input"), "Digit2")).toBe(false);
  expect(press(new El("button"), "Digit2")).toBe(true);
});
