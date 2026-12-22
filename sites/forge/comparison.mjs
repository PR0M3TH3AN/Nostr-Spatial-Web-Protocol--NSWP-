// Offline only. Nothing here reads the BitPulse inbox or transmits any results.
import stops from "./src/benchmark-route.json" with {type:"json"};
const names=stops.map(([name])=>name);
const ms=1000/72;
const round=n=>Math.round(n*100)/100;
const delta=(x,y)=>round(100*(y-x)/x);
function median(xs){
  xs.sort((a,b)=>a-b);
  return (xs[(xs.length-1)>>1]+xs[xs.length>>1])/2;
}
function assert(ok,hint){if(!ok)throw Error(hint);}
const source=r=>r.refreshSource??(r.hz===null?"unknown":"session");
const decimal=(n,limit)=>Number.isFinite(n)&&n>0&&n<=limit;
const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
function check(run,device){
  assert(run?.version===1 && run.route==="bellwater640-1" && run.device===device &&
    typeof run.profile==="string" && /^[a-z0-9_-]{1,48}$/i.test(run.profile) &&
    typeof run.build==="string" && /^[0-9a-f]{32}$/.test(run.build) &&
    integer(run.seconds,30)&&run.seconds>=1,"Wrong benchmark, profile or build");
  const desktop=device==="desktop-stereo";
  if(desktop){
    assert(["vulkan","software"].includes(run.backend) &&
      typeof run.browser==="string" && /^\d+(?:\.\d+){1,4}$/.test(run.browser) &&
      (run.verifiedGpu===undefined || run.verifiedGpu===false || (run.verifiedGpu===true&&run.backend==="vulkan")),
      "Missing or invalid desktop backend or browser");
  }else{
    assert(device==="quest_3s" && (source(run)==="unknown"?run.hz===null:
      ["declared","measured","session"].includes(source(run))&&decimal(run.hz,500)), "Invalid headset refresh rate");
  }
  const views=desktop?[...names,"overview"]:names;
  assert(Array.isArray(run.rows)&&run.rows.length===views.length,"Incomplete benchmark");
  for(const [i,r] of run.rows.entries()){
    assert(r?.name===views[i] && integer(r.frames,12000) && r.frames>=3 &&
      ["p50Ms","p95Ms","peakMs","transitionPeakMs"].every(k=>decimal(r[k],60000)) &&
      r.p50Ms<=r.p95Ms && r.p95Ms<=r.peakMs &&
      integer(r.calls,1000000) && r.calls && integer(r.triangles,100000000) && r.triangles &&
      Number.isFinite(r.slowPct)&&r.slowPct>=0&&r.slowPct<=100 &&
      (desktop?r.failures===0:!r.failures),"Invalid benchmark stop "+views[i]);
    if(desktop){
      assert(decimal(r.workMs,60000) && decimal(r.workP95Ms,60000) && r.workP95Ms>=r.workMs &&
        integer(r.trackedBytes,Number.MAX_SAFE_INTEGER) &&
        typeof r.rgb==="string"&&/^[A-Za-z0-9+/]{9216}$/.test(r.rgb),"Missing work, memory or image data");
    }
  }
}
function hardware(a,b){
  assert(a.profile===b.profile && a.backend===b.backend && a.browser===b.browser &&
    a.seconds===b.seconds && !!a.verifiedGpu===!!b.verifiedGpu &&
    a.hz===b.hz && source(a)===source(b),
    "Use the same profile, verified backend, browser, refresh source, rate and duration");
}
function pixelError(a,b){
  const x=Buffer.from(a,"base64"), y=Buffer.from(b,"base64");
  let n=0;
  for(let i=0;i<x.length;i++)n+=Math.abs(x[i]-y[i]);
  return round(100*n/(x.length*255));
}

// Median of repeated runs at each stop, never a pooled percentile. Keep an
// actual frame from the run closest to median p95 and expose worst stalls too.
export function aggregate(runs){
  assert(runs.length>=2,"Supply two or more repeats");
  const first=runs[0];
  for(const run of runs){
    check(run,first?.device);
    hardware(first,run);
    assert(run.build===first.build && run.repeats===undefined,"Repeat one build using individual runs");
  }
  const desktop=first.device==="desktop-stereo";
  const fields=["frames","p50Ms","p95Ms","peakMs","slowPct","transitionPeakMs","calls","triangles"];
  if(desktop)fields.push("workMs","workP95Ms","trackedBytes","failures");
  const rows=first.rows.map(({name},i)=>{
    const samples=runs.map(r=>r.rows[i]), result={name};
    for(const key of fields){
      const mid=median(samples.map(r=>r[key]));
      result[key]=["frames","calls","triangles","trackedBytes"].includes(key)?Math.round(mid):round(mid);
    }
    result.worstGapMs=Math.max(...samples.map(r=>r.peakMs));
    result.worstSwapMs=Math.max(...samples.map(r=>r.transitionPeakMs));
    if(desktop)result.rgb=samples.reduce((best,r)=>Math.abs(r.p95Ms-result.p95Ms)<Math.abs(best.p95Ms-result.p95Ms)?r:best).rgb;
    return result;
  });
  const {version,route,device,build,profile,seconds,backend,browser,verifiedGpu,hz}=first;
  const platform=desktop?{backend,browser,verifiedGpu}:{hz,refreshSource:source(first)};
  const result={version,route,device,build,profile,seconds,...platform,repeats:runs.length,rows};
  check(result,device);
  return result;
}
export function compare(before,after){
  check(before,"desktop-stereo");check(after,"desktop-stereo");hardware(before,after);
  return after.rows.map((r,i)=>{
    const b=before.rows[i], pixelPct=pixelError(b.rgb,r.rgb);
    const warnings=[];
    // Check frame pacing independently of the CPU callback. Compare late
    // frames by percentage points so a zero baseline is meaningful.
    for(const [key,percent,floor] of [["calls",10,8],["triangles",15,10000],["workP95Ms",20,1.5],
      ["p95Ms",15,2],["transitionPeakMs",30,12],["trackedBytes",15,1048576]])
      if(r[key]-b[key]>floor && (!b[key]||delta(b[key],r[key])>percent))warnings.push(key);
    if(r.slowPct-b.slowPct>=5)warnings.push("slowPct");
    if(pixelPct>4)warnings.push("check image");
    return {name:r.name,calls:r.calls,drawPct:delta(b.calls,r.calls),triangles:r.triangles,trianglePct:delta(b.triangles,r.triangles),
      appP95:r.workP95Ms,appChangeMs:round(r.workP95Ms-b.workP95Ms),frameP95:r.p95Ms,slowPct:round(r.slowPct),
      swapPeak:r.transitionPeakMs,pixelPct,warnings};
  });
}

// A local screening estimate, never a headset pass. Estimate uncertainty by
// predicting omitted builds. A refresh-limited p95 conceals available headroom.
export function predict(pairs,candidate){
  check(candidate,"desktop-stereo");
  assert(candidate.backend==="vulkan"&&candidate.verifiedGpu===true,"Verified Vulkan desktop runs required");
  const unique=new Set();
  for(const [desk,quest] of pairs){
    check(desk,"desktop-stereo"); check(quest,"quest_3s"); hardware(candidate,desk);
    hardware(pairs[0][1],quest);
    assert(desk.build===quest.build&&desk.seconds===quest.seconds&&quest.hz===72&&desk.seconds>=3,
      "Unmatched build or missing 72 Hz refresh rate");
    assert(!unique.has(desk.build)&&candidate.build!==desk.build,"Require distinct calibration and evaluation builds");
    unique.add(desk.build);
  }
  const note=pairs.length && source(pairs[0][1])==="declared"?{caveat:"72 Hz declared, unverified"}:
    pairs.length && source(pairs[0][1])==="measured"?{caveat:"refresh rate worked out from the frame times"}:{};
  return candidate.rows.map((r,i)=>{
    const unknown=reason=>({name:r.name,reason,...note});
    if(i>=names.length)return unknown("No paired editor view");
    if(unique.size<3)return unknown("Need three matched builds");
    const examples=pairs.map(([a,b])=>[a.rows[i],b.rows[i]]);
    if([...examples.flat(),r].some(row=>row.frames<30))return unknown("Insufficient frame samples");
    if(examples.some(([d,h])=>Math.abs(delta(d.calls,h.calls))>25 ||Math.abs(delta(d.triangles,h.triangles))>25))
      return unknown("Different render workload");
    const similar=d=>["calls","triangles","workMs","workP95Ms","p95Ms"].every(k=>Math.abs(delta(d[k],r[k]))<=25);
    if(!examples.some(([d])=>similar(d)))return unknown("Outside calibrated range");
    if(examples.every(([,h])=>h.p95Ms<=ms*1.08))return unknown("Refresh limited, headset headroom unknown");
    // CPU and draw load each contribute, even when only one changes.
    const scale=(a,b)=>(a.workMs/b.workMs+a.workP95Ms/b.workP95Ms+a.calls/b.calls+a.triangles/b.triangles)/4;
    const estimate=(row,skip=-1)=>Math.max(ms,median(examples.flatMap(([d,h],j)=>j===skip?[]:[h.p95Ms*scale(row,d)])));
    const error=Math.max(...examples.map(([d,h],j)=>Math.abs(estimate(d,j)-h.p95Ms)/h.p95Ms));
    if(error>.15)return unknown("Held-out error above 15%");
    // A conservative noise allowance, not a statistical confidence interval.
    const margin=Math.max(.05,error);
    const p95=estimate(r);
    return {name:r.name,estimatedQuestP95Ms:round(p95),worstHeldOutPct:round(100*error),
      rangeMs:[round(Math.max(ms,p95/(1+margin))),round(p95/(1-margin))],
      risk:p95/(1-margin)>15?"review on device":"verify on device",...note};
  });
}
