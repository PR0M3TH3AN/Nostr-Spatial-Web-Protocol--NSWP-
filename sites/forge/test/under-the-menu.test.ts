// In a headset the menu lies in front of every line, dot and shade that helps with building, so its buttons can be read.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { MENU_ORDER } from "../../../packages/sdk/src/console.js";

it("no helper of the Forge is drawn over the headset's menu", () => {
  // Over it on purpose: what covers the whole view, the open sky (solid, so drawn before all that is see-through), the test's own load, and the words on the hands' buttons.
  const covers = ["added-load.ts", "atmosphere.ts", "dark-moment.ts", "empty-room.ts", "hand-names.ts", "preview-opening.ts"];
  const src = join(import.meta.dirname, "../src"), files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith(".ts"))
    .map((f) => [f, readFileSync(join(src, f), "utf8")] as const);
  const named = new Map(files.flatMap(([, text]) => [...text.matchAll(/const ([A-Z_]+) ?= ?(-?[\d.e]+);/g)].map((m) => [m[1]!, Number(m[2])] as const)));
  const orders = files.flatMap(([f, text]) => [...text.matchAll(/renderOrder ?= ?([\w.-]+);/g)].map((m) => [f, named.get(m[1]!) ?? Number(m[1])] as const));
  expect(orders.length).toBeGreaterThan(40);
  expect([...new Set(orders.filter(([, order]) => order >= MENU_ORDER).map(([f]) => f))].sort()).toEqual(covers);
});
