// Two dumps of tmp-bytes.test.ts: every step, every key, every byte. node compare.mjs <a> <b>
import { readFileSync } from "node:fs";
const [a, b] = process.argv.slice(2).map((f) => readFileSync(f, "utf8").trim().split("\n"));
if (a.at(-1) !== "end" || b.at(-1) !== "end") { console.log("A run didn't come to its end."); process.exit(2); }
let bad = a.length !== b.length ? 1 : 0, keys = 0;
if (bad) console.log("Not as many steps:", a.length - 1, b.length - 1);
for (let i = 0; i < Math.min(a.length, b.length) - 1; i++) {
  const [x, y] = [a[i], b[i]].map((l) => JSON.parse(l));
  for (const where of ["small", "large", "account"]) {
    const [m, n] = [x[where], y[where]].map((l) => new Map(l));
    for (const k of new Set([...m.keys(), ...n.keys()])) { keys++; if (JSON.stringify(m.get(k)) !== JSON.stringify(n.get(k))) { bad++; console.log("DIFFERENT", x.step, x.what, where, k, "\n  ", JSON.stringify(m.get(k))?.slice(0, 300), "\n  ", JSON.stringify(n.get(k))?.slice(0, 300)); } }
  }
  if (JSON.stringify(x.signed) !== JSON.stringify(y.signed)) { bad++; console.log("DIFFERENT", x.step, x.what, "what was signed"); }
}
console.log(bad ? bad + " differences" : "the same", "in", a.length - 1, "steps,", keys, "values");
process.exit(bad ? 1 : 0);
