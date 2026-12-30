// "Reflections in water": how each kind of device opens, whose choice stands, and that a test only borrows it.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WaterReflections } from "../src/water-reflections.js";

const quest = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 OculusBrowser/40.0 Chrome/138.0 VR Safari/537.36";
let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});
afterEach(() => { vi.unstubAllGlobals(); });
const at = (o: { xr?: boolean; computer?: boolean; agent?: string } = {}) => new WaterReflections(() => !!o.xr, o.computer ?? true, o.agent ?? "");
/** Seconds of pictures, each this many ms after the one before. */
const pictures = (w: WaterReflections, ms: number, seconds: number) => { for (let t = 1000; t < 1000 + seconds * 1000; t += ms) w.drawn(t); };

it("opens with trees and shore on every device: at a desk, on a phone and in a headset, in VR or on its flat page", () => {
  expect([at().shows, at({ computer: false }).shows, at({ xr: true }).shows, at({ computer: false, agent: quest }).shows]).toEqual(["shore", "shore", "shore", "shore"]);
  expect(at().row().label()).toBe("Reflections in water: Trees and shore · This device");
  expect(at({ xr: true }).row().label()).toBe("Reflections in water: Trees and shore · This device");
  expect(kept.size).toBe(0);
});

it("switches with one press, remembers it, and keeps a headset's choice apart from the computer it is plugged into", () => {
  const w = at({ xr: true });
  w.row().act();
  expect([w.shows, w.row().on(), at({ xr: true }).shows, at().shows]).toEqual(["sky", false, "sky", "shore"]);
  w.row().act();
  at().row().act();
  expect([at().shows, at({ xr: true }).shows]).toEqual(["sky", "shore"]);
  expect(Object.fromEntries(kept)).toEqual({ "forge.waterReflectionsVR": "1", "forge.waterReflections": "0" });
});

it("goes back to the sky on a phone that is too slow for it, remembers that, and leaves a choice and a computer alone", () => {
  const phone = at({ computer: false });
  pictures(phone, 1000 / 60, 8);
  expect(phone.shows).toBe("shore");
  pictures(phone, 50, 12);
  expect([phone.shows, at({ computer: false }).shows]).toEqual(["sky", "sky"]);
  // One press stands above it, from then on too.
  phone.row().act();
  pictures(phone, 50, 12);
  expect([phone.shows, at({ computer: false }).shows]).toEqual(["shore", "shore"]);
  kept.clear();
  const desk = at();
  pictures(desk, 50, 12);
  expect([desk.shows, kept.size]).toEqual(["shore", 0]);
});

it("says so where trees and shore can't be drawn, keeps what was chosen, and tries again on a press", () => {
  const w = at({ xr: true });
  w.broken = true;
  expect([w.shows, w.shore, w.row().on(), kept.size]).toEqual(["sky", false, false, 0]);
  expect(w.row().label()).toBe("Reflections in water: Sky only · Trees and shore didn't work. Press to try again");
  w.row().act();
  expect([w.shows, w.broken, w.row().label()]).toEqual(["shore", false, "Reflections in water: Trees and shore · This device"]);
  // On a new page nothing is held against it.
  expect(at({ xr: true }).shows).toBe("shore");
});

it("is only lent to a test: as the device opens, nothing written, and the choice is back", () => {
  kept.set("forge.waterReflectionsVR", "0");
  const w = at({ xr: true }), s = w.lent();
  expect(s.now()).toBe(false);
  s.set(s.opens);
  expect([w.shows, s.now()]).toEqual(["shore", undefined]);
  s.set(false);
  expect([w.shows, kept.size]).toEqual(["sky", 1]);
  // Chosen, but the same as the device opens with: nothing is switched.
  kept.set("forge.waterReflections", "1");
  expect(at().lent().now()).toBeUndefined();
});
