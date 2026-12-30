// What trials/program-limits.mjs tells of a page's programs: one the chip refused is told, and a lamp counts as lit by what is drawn.
import { afterEach, expect, it, vi } from "vitest";
import { LIMITS, watch } from "../../../trials/program-limits.mjs";

afterEach(() => vi.unstubAllGlobals());
const page = () => {
  const failed = new Set<unknown>(), gone = new Set<unknown>();
  class Context {
    VERTEX_SHADER = 1; FRAGMENT_SHADER = 2; SHADER_TYPE = 3; LINK_STATUS = 4; ACTIVE_UNIFORMS = 5; UNIFORM_BLOCK_INDEX = 6;
    shaderSource() {} attachShader() {} detachShader() {} linkProgram() {} useProgram() {} viewport() {}
    deleteProgram(p: unknown) { gone.add(p); }
    getShaderParameter(a: { kind: number }) { return a.kind; }
    getProgramParameter(p: unknown, what: number) { return what === this.LINK_STATUS ? !failed.has(p) : 0; }
    getProgramInfoLog() { return "too many"; }
    getActiveUniforms() { return []; }
    isProgram(p: unknown) { return !gone.has(p); }
    isContextLost() { return false; }
  }
  const w = {} as { __limits: { (): { name: string; torch: boolean; shown: boolean }[]; fresh(): void; unlinked(): { name: string; log: string }[] } };
  vi.stubGlobal("window", w); vi.stubGlobal("WebGL2RenderingContext", Context);
  (watch as (o: object) => void)({ limits: LIMITS, refuse: false });
  const gl = new Context() as unknown as Record<string, (...a: unknown[]) => void>;
  const make = (name: string, body = "", links = true) => {
    const p = { name }; if (!links) failed.add(p);
    for (const kind of [1, 2]) { const a = { kind }; gl.shaderSource!(a, `#define SHADER_NAME ${name}\n${kind === 2 ? body : ""}`); gl.attachShader!(p, a); }
    gl.linkProgram!(p);
    return p;
  };
  return { gl, make, limits: () => w.__limits };
};
const torch = (lamps: number) => `#define LAMPS ${lamps}\n#if LAMPS > 0\nvoid fgTorchLight(const in SpotLight a){}\n#endif\nvoid main(){\n#if LAMPS > 0\nfgTorchLight( spotLight, b );\n#endif\n}`;

it("tells of every program that didn't link, also once it is thrown away", () => {
  const p = page(); p.make("wall"); const door = p.make("door", "", false); p.make("floor", "", false);
  expect([p.limits()().map((r) => r.name), p.limits().unlinked().map((r) => r.name).sort()]).toEqual([["wall"], ["door", "floor"]]);
  p.gl.deleteProgram!(door);
  expect(p.limits().unlinked().map((r) => [r.name, r.log]).sort()).toEqual([["door", "too many"], ["floor", "too many"]]);
});

it("calls a lamp lit where a picture is drawn with a program that has its light, not where one is only tried out", () => {
  const p = page(), off = p.make("off", torch(0)), on = p.make("on", torch(3)), lit = () => p.limits()().filter((r) => r.torch && r.shown).map((r) => r.name);
  expect(p.limits()().map((r) => r.torch)).toEqual([false, true]);
  p.gl.viewport!(0, 0, 1, 1); p.gl.useProgram!(on); p.gl.viewport!(0, 0, 1000, 700); p.gl.useProgram!(off);
  expect(lit()).toEqual([]);
  p.gl.useProgram!(on);
  expect(lit()).toEqual(["on"]);
  p.limits().fresh();
  expect(lit()).toEqual([]);
});
