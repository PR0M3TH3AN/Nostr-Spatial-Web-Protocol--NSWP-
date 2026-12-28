// Draws the ground's real shader on a made-up hilly terrain. ROOT picks the checkout, CASES what to paint.
import { context, png } from "./gl.ts";
const R = process.env.ROOT ?? process.cwd() + "/";
export const T = await import((process.env.MODULES ?? R) + "node_modules/three/build/three.module.js");
export const S = R + "sites/forge/src/";
export function setup(W: number, H: number) {
  const gl = context(W, H);
  (globalThis as any).document ??= { createElementNS: () => gl.canvas, baseURI: "http://localhost/" }; (globalThis as any).self ??= globalThis;
  const r = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }); r.setSize(W, H, false);
  r.debug.onShaderError = (g: any, p: any, v: any, f: any) => { console.log("ERR", g.getProgramInfoLog(p), g.getShaderInfoLog(v), g.getShaderInfoLog(f)); process.exit(1); };
  return { gl, r };
}
export function hills(m: any, span = 160, n = 400, top = 26, wear?: (x: number, z: number) => number, paint?: (x: number, z: number) => number[]) {
  const g = new T.PlaneGeometry(span, span, n, n).rotateX(-Math.PI / 2), p = g.attributes.position, c = p.count;
  const f = (x: number, z: number) => { let y = top * Math.exp(-(((x - 15) ** 2 + (z + 25) ** 2) / 620)) + top * .55 * Math.exp(-(((x + 38) ** 2 + (z + 42) ** 2) / 420)) + 2.2 * Math.sin(x * .09) * Math.cos(z * .11);
    for (let o = 1, a = 1.5; o < 6; o++, a *= .52) y += a * Math.sin(x * .13 * 2 ** o + o * 1.7 + Math.sin(z * .07 * 2 ** o)) * Math.sin(z * .12 * 2 ** o + o * .6) * Math.min(1, y / top + .25); return y; };
  const W = new Uint8Array(c), L = new Uint8Array(c * 4);
  for (let i = 0; i < c; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, f(x, z)); W[i] = 255 * (wear?.(x, z) ?? 0); const q = paint?.(x, z); if (q) L.set(q.map((v) => v * 255), 4 * i); }
  g.computeVertexNormals(); g.setAttribute("exposureMask", new T.BufferAttribute(W, 1, true)); g.setAttribute("landWeights", new T.BufferAttribute(L, 4, true)); g.setAttribute("landLayers", new T.BufferAttribute(new Uint8Array(c * 4), 4, true));
  return new T.Mesh(g, m);
}
export function light(scene: any) { scene.background = new T.Color(0x9dbbd6); scene.add(new T.HemisphereLight(0xbfd8ff, 0x7a6a55, 1.7)); const s = new T.DirectionalLight(0xfff2dd, 3.1); s.position.set(-40, 55, 35); scene.add(s); scene.fog = new T.Fog(0x9dbbd6, 120, 320); }
export { png };
