import { expect, it } from "vitest";
import { controlHeld } from "../src/control-held.js";

const page = () => {
  const on = new Map<string, (e: object) => void>(), document = { addEventListener: (n: string, fn: (e: object) => void) => void on.set("document " + n, fn) };
  const held = controlHeld({ document, addEventListener: (n: string, fn: (e: object) => void) => void on.set(n, fn) } as never);
  const key = (type: string, code: string, ctrlKey = false, metaKey = false) => on.get(type)!({ type, code, ctrlKey, metaKey });
  return { held, key, tell: (n: string, e: object = {}) => on.get(n)!(e) };
};

it("isn't held after walking and firing", () => {
  const p = page();
  for (const code of ["KeyW", "ShiftLeft", "KeyR", "KeyF"]) { p.key("keydown", code); p.key("keyup", code); }
  p.tell("pointerdown", { ctrlKey: false, metaKey: false });
  expect(p.held()).toBe(false);
});

it("is held while Ctrl or Cmd is down, whatever else is pressed with it, and no longer", () => {
  const p = page();
  p.key("keydown", "ControlLeft", true); expect(p.held()).toBe(true);
  p.key("keydown", "KeyW", true); expect(p.held()).toBe(true);
  p.tell("pointerdown", { ctrlKey: true, metaKey: false }); expect(p.held()).toBe(true);
  p.key("keyup", "ControlLeft"); expect(p.held()).toBe(false);
  p.key("keydown", "MetaLeft", false, true); expect(p.held()).toBe(true);
  p.key("keyup", "MetaLeft"); expect(p.held()).toBe(false);
});

it("doesn't stick: forgotten with the window's keys, with the page out of sight, and at the next key, press or move without it", () => {
  const p = page(), down = () => { p.key("keydown", "ControlRight", true); expect(p.held()).toBe(true); };
  down(); p.tell("blur"); expect(p.held()).toBe(false);
  down(); p.tell("document visibilitychange"); expect(p.held()).toBe(false);
  down(); p.key("keydown", "KeyW"); expect(p.held()).toBe(false);
  down(); p.tell("pointerdown", { ctrlKey: false, metaKey: false }); expect(p.held()).toBe(false);
  down(); p.tell("pointermove", { ctrlKey: true, metaKey: false }); expect(p.held()).toBe(true);
  p.tell("pointermove", { ctrlKey: false, metaKey: false }); expect(p.held()).toBe(false);
});
