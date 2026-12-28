// Makes src/blend-noise.ts: the order in which the pixels of a 64 by 64 tile change hands while one detail level blends into the next.
// Blue noise by void and cluster (Ulichney 1993): at every mix the dots are as even as they can be, with no rows and no clumps, and the
// tile repeats without a seam. The same numbers every time. node sites/forge/blend-noise.mjs
import { writeFileSync } from "node:fs";
const n = 64, cells = n * n, s2 = 2 * 1.5 ** 2;
const bell = Float64Array.from({ length: cells }, (_, i) => { const x = i % n, y = i / n | 0, dx = Math.min(x, n - x), dy = Math.min(y, n - y); return Math.exp(-(dx * dx + dy * dy) / s2); });
const field = () => {
  const on = new Uint8Array(cells), near = new Float64Array(cells);
  const set = (at, v) => { on[at] = v; const x = at % n, y = at / n | 0, by = v ? 1 : -1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) near[j * n + i] += by * bell[((j - y + n) % n) * n + (i - x + n) % n]; };
  const find = (v) => { let best = -1; for (let i = 0; i < cells; i++) if (on[i] === v && (best < 0 || (v ? near[i] > near[best] : near[i] < near[best]))) best = i; return best; };
  return { on, set, find };
};
let state = 20261228;
const random = () => (state = Math.imul(state, 48271) >>> 0) / 4294967296;
const start = field(), first = cells / 10 | 0;
for (let i = 0; i < first;) { const at = random() * cells | 0; if (!start.on[at]) { start.set(at, 1); i++; } }
for (;;) { const tight = start.find(1); start.set(tight, 0); const empty = start.find(0); start.set(empty, 1); if (empty === tight) break; }
const rank = new Uint16Array(cells), down = field();
for (let i = 0; i < cells; i++) if (start.on[i]) down.set(i, 1);
for (let i = first - 1; i >= 0; i--) { const at = down.find(1); rank[at] = i; down.set(at, 0); }
for (let i = first; i < cells; i++) { const at = start.find(0); rank[at] = i; start.set(at, 1); }
const bytes = Uint8Array.from(rank, (r) => r * 256 / cells | 0);
writeFileSync(new URL("./src/blend-noise.ts", import.meta.url), `// Made by sites/forge/blend-noise.mjs, which says what it is. Not written by hand.\nexport const noiseSide = ${n};\nexport const noise = "${Buffer.from(bytes).toString("base64")}";\n`);
