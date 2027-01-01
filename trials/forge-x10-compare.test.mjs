// node --test trials/forge-x10-compare.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { compare } from "./forge-x10-compare.mjs";

const sample = (build, gpu, fps) => ({
  build, profile: "native", hardware: { renderer: "test", views: [[0,0,2,2],[2,0,2,2]] },
  rows: ["desk","control","flooded","road","mountain","yard"].map(spot =>
    ({spot, cpu: 9, gpu, fps, p95: 72, samples: 14, draws: 61, triangles: 400})),
});
const series = () => [sample("A",30,18),sample("B",22,23),sample("B",34,20),sample("A",32,19)];

test("an average gain can hide reversed GPU results",()=>{
  const [desk] = compare(series());
  assert.equal(desk.spot,"desk");
  assert.deepEqual(desk.gpu, {before:31, after:28, deltas:[-8,2]});
  assert.deepEqual(desk.fps.deltas,[5,1]);
});
test("missing GPU readings leave GPU comparison unavailable",()=>{
  const runs = series();
  runs[1].rows[0].samples=0;
  assert.equal(compare(runs)[0].gpu,null);
  assert.equal(compare(runs)[1].gpu.before,31);
});
test("reject different renderers, resolutions, settings, build order and incomplete tours",()=>{
  for (const mutate of [
    run=>run.hardware.renderer="sw",run=>run.hardware.views[1][2]--,run=>run.profile="72",
    run=>run.build="A",run=>run.rows.pop(),run=>run.rows.reverse(),run=>run.rows[0].fps=0,
  ]) {
    const runs=series();
    mutate(runs[2]);
    assert.throws(()=>compare(runs));
  }
});
