import { spawnSync } from "node:child_process";
import { readFileSync,writeFileSync } from "node:fs";
import { aggregate,compare,predict } from "./comparison.mjs";
import { fieldComparison } from "./field-comparison.mjs";

const [mode,...args]=process.argv.slice(2);
function read(path){
  try{return JSON.parse(readFileSync(path,"utf8"));}
  catch{throw Error("Could not read benchmark or report JSON");}
}
const usage=[
  "record profile output.json [seconds]",
  "aggregate output.json run1.json run2.json [...]",
  "compare baseline.json candidate.json [--gate]",
  "predict candidate.json desktop.json headset.json [...]",
  "report reviewed-v2.json [reviewed-v2.json]",
].join("\n");
if(mode==="record"){
  const [profile,out,seconds="3"]=args;
  if(args.length>3||!/^[A-Za-z0-9_-]{1,48}$/.test(profile??"")||!out||!Number.isInteger(+seconds)||+seconds<1||+seconds>30)throw Error(usage);
  const r=spawnSync(process.execPath,["trials/forge.mjs","--stress640","--vulkan","--timing-only"],
    {stdio:"inherit",env:{...process.env,FORGE_BENCH_PROFILE:profile,FORGE_BENCH_OUT:out,FORGE_BENCH_SECONDS:seconds}});
  if(r.status!==0)throw Error("Benchmark failed");
  const run=read(out);
  compare(run,run);
  if(!run.verifiedGpu||run.profile!==profile||run.seconds!==+seconds)throw Error("Missing verified desktop output");
}else if(mode==="aggregate"&&args.length>=3){
  const [out,...inputs]=args;
  if(new Set(inputs).size!==inputs.length)throw Error("Supply independent repeats");
  const result=aggregate(inputs.map(read));
  writeFileSync(out,JSON.stringify(result)+"\n",{flag:"wx",mode:0o600});
  console.table(result.rows.map(({name,p95Ms,transitionPeakMs,worstGapMs,worstSwapMs})=>({name,p95Ms,transitionPeakMs,worstGapMs,worstSwapMs})));
}else if(mode==="compare"&&(args.length===2||(args.length===3&&args[2]==="--gate"))){
  const baseline=read(args[0]),candidate=read(args[1]);
  const rows=compare(baseline,candidate);
  if(!baseline.verifiedGpu)console.warn("GPU unverified. For local comparisons only.");
  console.table(rows.map(({warnings,...r})=>({...r,review:warnings.join(", ")})));
  if(args[2]==="--gate" && rows.some(r=>r.warnings.length))process.exitCode=1;
}else if(mode==="predict"&&args.length%2===1){
  const candidate=read(args.shift()),pairs=[];
  while(args.length)pairs.push([read(args.shift()),read(args.shift())]);
  console.table(predict(pairs,candidate));
}else if(mode==="report"&&args.length>=1&&args.length<=2){
  const rows=fieldComparison(args.map(read));
  console.log("30-second observations only. Route and build unknown. Excluded from calibration.");
  console.table(rows);
}else throw Error(usage);
