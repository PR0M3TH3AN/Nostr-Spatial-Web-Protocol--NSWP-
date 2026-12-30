import { expect, it } from "vitest";
import { studioStyle } from "../src/studio-panel.js";
import { style } from "../src/studio-shell.js";

/** How much a selector weighs: classes, attributes and states first, then elements. None here has an id. */
const weight = (selector: string) => {
  const s = selector.replace(/:not\(([^)]*)\)/g, "$1");
  return 1000 * (s.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) ?? []).length + (s.match(/(^|[\s>+~])[a-z]\w*/g) ?? []).length;
};
/** Every rule that colours a number's entry, with its place on the page. */
const colours = [...(style + studioStyle).matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body], at) => {
  const colour = /(?:^|;)color:([^;]+)/.exec(body)?.[1];
  return colour ? selectors.split(",").map((s) => s.trim()).filter((s) => /input(\[type=number\])?$/.test(s)).map((s) => ({ s, at, colour })) : [];
});

it("shows a number of the desk's Studio once: its entry is clear while the readout lies over it", () => {
  const plain = colours.filter((r) => r.colour !== "transparent"), clear = colours.filter((r) => r.colour === "transparent");
  expect(plain.length).toBeGreaterThan(0);
  // One for a number at rest and one for a number that is being dragged.
  expect(clear).toHaveLength(2);
  for (const c of clear) for (const p of plain) expect(weight(c.s) * 1000 + c.at, c.s + " over " + p.s).toBeGreaterThan(weight(p.s) * 1000 + p.at);
});
