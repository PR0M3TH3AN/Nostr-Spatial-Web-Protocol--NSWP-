import { afterEach, expect, it, vi } from "vitest";
import { visitorVR } from "../src/visitor-vr.js";

afterEach(() => vi.unstubAllGlobals());

function page(supported?: boolean) {
  const made: any[] = [], hears = new Set<() => void>();
  const createElement = (tag: string) => {
    const e = Object.assign(new EventTarget(), { tag, blur: vi.fn(), setAttribute() {} });
    made.push(e);
    return e;
  };
  const root = { querySelector: () => ({}), append: vi.fn() };
  vi.stubGlobal("document", { createElement, querySelector: () => ({ shadowRoot: root }) });
  vi.stubGlobal("getComputedStyle", () => ({ width: "60px" }));
  const xr = Object.assign(new EventTarget(), { isPresenting: false }), run = vi.fn();
  const kit = {
    editorXR: () => xr,
    controls: {
      run, has: () => supported !== undefined, subscribe: (f: () => void) => { hears.add(f); return () => hears.delete(f); },
      view: () => ({ sections: [{ id: "view", items: supported ? [{ id: "vr" }] : [] }] }),
    },
  };
  visitorVR(kit as never);
  const button = made.find((e) => e.tag === "button");
  return { button, xr, run, hears, answer(yes: boolean) { supported = yes; [...hears].forEach((f) => f()); } };
}

it("shows once the browser has said it offers VR, goes in VR, and comes back after", () => {
  const { button, xr, run, hears, answer } = page();
  expect(button.hidden).toBe(true);
  answer(true);
  expect([button.hidden, hears.size]).toEqual([false, 0]);
  button.dispatchEvent(new Event("click"));
  expect(run.mock.calls).toEqual([["vr"]]);
  expect(button.blur).toHaveBeenCalled();
  xr.isPresenting = true;
  xr.dispatchEvent(new Event("sessionstart"));
  expect(button.hidden).toBe(true);
  xr.isPresenting = false;
  xr.dispatchEvent(new Event("sessionend"));
  expect(button.hidden).toBe(false);
});

it("never shows where the browser has no VR", () => {
  const { button, answer, xr } = page();
  answer(false);
  xr.dispatchEvent(new Event("sessionend"));
  expect(button.hidden).toBe(true);
});
