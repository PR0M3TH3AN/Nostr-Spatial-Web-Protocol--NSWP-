import { expect, it, vi } from "vitest";
import { ProbeSolver } from "../src/probe-solve.js";
import { across, bytes, fieldAt, type ProbeJob } from "../src/probe-field.js";
import * as sky from "../src/room-sky.js";

function fixture(): ProbeJob {
  return {
    id: 1, probes: fieldAt(0,0,0,1), heights: new Float32Array(2 * across * across).fill(-1),
    // A roof, floor and one open side with stained glass.
    walls: Float32Array.from([0,3,0, 2,.1,2, 1,0, .8,.7,.5, 0,-.1,0, 2,.1,2, 1,0, .7,.3,.2]),
    rooms: [{x:-2000,y:0,z:-2000,w:4000,h:3000,d:4000}],
    light: { sun:[1,1,.9], axis:[0,1,0], sky:[.5,.6,.7], terrain:[.3,.5,.2],
      lamps:[{x:0,y:2,z:0,rgb:[1,.6,.4],range:6}],
      day:{horizon:[.8,.7,.6],zenith:[.5,.5,1],soil:[.3,.4,.2]},
      glass:{planes:[0,1.5,-2,1,0,.25,.333], scale:3, lead:.03, seed:4, strength:1, tint:[.8,.7,.6]} },
  };
}

const original = {giPacking:false, skyReuse:false};

// Preserve both grids before marking open cells, including the seventh slab.
function watch(solver: ProbeSolver) {
  const target = solver as unknown as {clear(data:Uint8Array,level:number):void};
  const clear = target.clear.bind(solver), raw = new Uint8Array(bytes);
  target.clear = (data,level) => {
    const offset=level*bytes/2;
    raw.set(data.subarray(offset, offset+bytes/2),offset);
    clear(data,level);
  };
  return (job:ProbeJob) => {
    const {data, fresh, live} = solver.solve(job);
    const result={fresh,live,raw:Buffer.from(raw),data:Buffer.from(data)};
    // A worker transfers its result. No cached daylight can refer to that buffer.
    structuredClone(data,{ transfer:[data.buffer] });
    return result;
  };
}

it("packs exactly the same sight, light and open cells on cold, warm, mixed, buried and empty grids", () => {
  const reference=watch(new ProbeSolver(original)), packed=watch(new ProbeSolver({...original,giPacking:true}));
  const job=fixture();
  const check=()=>{
    const a=reference(job), b=packed(job);
    expect(b.raw.equals(a.raw) && b.data.equals(a.data)).toBe(true);
    expect([b.fresh,b.live]).toEqual([a.fresh,a.live]);
    return b.fresh;
  };
  expect(check()).toBe(4096);
  delete job.walls; delete job.rooms;
  expect(check()).toBe(0);
  job.probes=fieldAt(1,0,-1,1);
  expect(check()).toBe(31*8);
  job.heights.fill(100);
  check();
  job.heights.fill(NaN);
  job.walls=new Float32Array();
  check();
},30000);

it("reuses indoor sky only on lamp changes, never across changed inputs or newly buried sites", () => {
  const calls=vi.spyOn(sky,"roomSkyLight");
  const reference=watch(new ProbeSolver(original)), reused=watch(new ProbeSolver({...original,skyReuse:true}));
  const job=fixture(), lamp=job.light.lamps[0]!, day=job.light.day!, walls=job.walls!, rooms=job.rooms!;
  const check=(expectReuse=false)=>{
    calls.mockClear();
    const a=reference(job), total=calls.mock.calls.length;
    calls.mockClear();
    const b=reused(job);
    expect([b.fresh,b.live]).toEqual([a.fresh,a.live]);
    expect(b.data.equals(a.data) && b.raw.equals(a.raw)).toBe(true);
    if (expectReuse) expect(total).toBeGreaterThan(0);
    expect(calls.mock.calls.length).toBe(expectReuse ? 0 : total);
    return total;
  };
  try {
    const count=check();
    expect(count).toBeGreaterThan(0);
    delete job.walls; delete job.rooms;
    expect(check()).toBe(0);
    lamp.x=.75; check(true);
    lamp.rgb[1]=1.3; check(true);
    job.heights.fill(10); check();
    job.heights.fill(-1); check();
    job.light.glass!.planes[2]=-1.8; check();
    day.zenith[2]=.7; check();
    job.walls=walls; job.rooms=rooms;
    walls[8]=.25; check();
    delete job.walls; delete job.rooms;
    job.probes=fieldAt(1,0,0,1); check();
    job.probes=fieldAt(1,0,0,.75); check();
    delete job.light.day; check();
    job.light.day=day; check();
    console.log("Sky integrations skipped per lamp change", count);
  } finally {calls.mockRestore();}
},30000);

it("compares complete worker results for warm and lamp-only jobs, without a timing threshold", () => {
  const job=fixture();
  const solvers=[new ProbeSolver(original), new ProbeSolver({...original,giPacking:true}), new ProbeSolver({giPacking:true,skyReuse:true})];
  for (const solver of solvers) solver.solve(job);
  delete job.walls; delete job.rooms;
  for (const relight of [false,true]) {
    const times:number[][]=[[],[],[]];
    for(let i=0;i<7;i++){
      if(relight)job.light.lamps[0]!.x=i%2?.4:-.4;
      let first:Buffer|undefined;
      for(let j=0;j<3;j++){
        const at=(i+j)%3, result=solvers[at]!.solve(job);
        if(i)times[at]!.push(result.workerMs);
        first??=Buffer.from(result.data);
        expect(first.equals(result.data)).toBe(true);
      }
    }
    console.log(relight?"Relight":"Warm", "worker ms (reference, packing, both)",
      times.map(row=>{row.sort((a,b)=>a-b);return ((row[2]!+row[3]!)/2).toFixed(2);}));
  }
},30000);
