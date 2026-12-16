// The main door's one draw (main-door.ts `mainDoorMaterial`): the frame's alloy and hyperspace joined in one shader.
// Nothing here compiles GLSL, so this checks what a compiler would refuse first: every uniform the shaders use is
// declared once, and given a value. (2026-12-16: the joined shader used `uHyperTime` without declaring it, and the
// door drew nothing; only a real graphics card's log said so.)
import { describe, expect, it } from "vitest";
import { mainDoorMaterial } from "../src/main-door.js";

/** The uniforms named in a shader: `u` and a capital, as the kit names its own. */
const used = (src: string) => new Set(src.match(/\bu[A-Z]\w*/g) ?? []);
const declared = (src: string) => (src.match(/uniform\s+\w+\s+(u[A-Z]\w*)/g) ?? []).map((d) => d.split(/\s+/).pop()!);

describe("the main door's one draw", () => {
  for (const detail of ["full", "light"] as const) {
    it(`declares every uniform it uses, once, each with a value (${detail})`, () => {
      const m = mainDoorMaterial(detail);
      for (const [name, src] of [["vertex", m.vertexShader], ["fragment", m.fragmentShader]] as const) {
        const d = declared(src);
        const twice = d.filter((n, i) => d.indexOf(n) !== i);
        expect(twice, `${name}: declared twice`).toEqual([]);
        const missing = [...used(src)].filter((n) => !d.includes(n));
        expect(missing, `${name}: used, not declared`).toEqual([]);
        for (const n of d) expect(m.uniforms[n], `${name}: ${n} has no value`).toBeDefined();
      }
      expect(m.fragmentShader).toContain("vPart < 0.5 ? alloyColor() : hyperColor()");
      m.dispose();
    });
  }
});
