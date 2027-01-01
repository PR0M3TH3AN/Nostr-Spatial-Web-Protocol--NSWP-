// Compare four results.json files from forge-x10-laptop.mjs --pace.
// Run in A B B A order to expose warmup and drift. Deltas are always B minus A.
// Desktop samples can reveal regressions. Only a headset measures XR delivery.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const views = ["desk","control","flooded","road","mountain","yard"];
export function compare(runs) {
  assert.equal(runs.length,4,"Expected four results.json files in A B B A order");
  const [a,b] = runs;
  assert.ok(a.build && b.build && a.build !== b.build,"Need two distinct builds");
  assert.deepEqual(runs.map(r=>r.build),[a.build,b.build,b.build,a.build],"Use A B B A order");
  assert.ok(a.profile && a.hardware.renderer && a.hardware.views.length === 2,"Missing profile or GPU");
  for (const r of runs) {
    assert.equal(r.profile,a.profile,"Profile changed");
    assert.deepEqual(r.hardware,a.hardware,"Renderer or eye size changed");
    assert.deepEqual(r.rows.map(row=>row.spot),views,"Incomplete or reordered tour");
  }
  return views.map((spot,i)=>{
    const rows = runs.map(r=>r.rows[i]);
    function metric(key) {
      const values = rows.map(r=>r[key]);
      const valid = values.every(n=>Number.isFinite(n) && n>0);
      if (key==="gpu" && (!valid || !rows.every(r=>r.samples>0))) return null;
      assert.ok(valid,spot+" missing "+key);
      const [a1,b1,b2,a2] = values;
      return {before:(a1+a2)/2, after:(b1+b2)/2, deltas:[b1-a1,b2-a2]};
    }
    return {spot, fps:metric("fps"), p95:metric("p95"), cpu:metric("cpu"), gpu:metric("gpu"),
      draws:metric("draws"), triangles:metric("triangles")};
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const runs = process.argv.slice(2).map(path=>JSON.parse(readFileSync(path,"utf8")));
  const rows = compare(runs);
  console.log("Laptop",runs[0].profile,runs[0].build,"→",runs[1].build);
  console.log("Before → after means. Parentheses give both B − A differences in run order.");
  function format(m) {
    if (!m) return "unavailable";
    return m.before.toFixed(2)+" → "+m.after.toFixed(2)+" ("+m.deltas.map(n=>n.toFixed(2)).join(", ")+")";
  }
  console.table(rows.map(({spot,...rest})=>({spot,...Object.fromEntries(
    Object.entries(rest).map(([k,m])=>[k,format(m)]))})));
}
