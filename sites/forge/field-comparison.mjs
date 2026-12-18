// Optional offline context from an explicitly supplied, reviewed v2 report.
// No location, nonce, receipt or profile is emitted or used for calibration.
const maps=["bellwater","bellwater640","highlands","pump-dusk","woodland","woodland-dive",
  "emberwick","signal-nine","afterlight","court-of-the-sun","switchyard"];
const areas=["falls","village","forest","fires","pass","other"];
const limits={fps:500,hz:500,peakMs:60000,triangles:100000000,calls:1000000,terrainPct:100,plantsPct:100};
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const exact=(o,keys)=>object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const readings=(o,bounds)=>exact(o,Object.keys(bounds))&&Object.entries(bounds).every(([k,max])=>
  o[k]===null||(Number.isSafeInteger(o[k])&&o[k]>=0&&o[k]<=max));
function summary(body){
  const {test,view,location,hardware,device,metrics,areas:zones}=body??{};
  if(!exact(body,["v","project","test","view","location","hardware","synthetic","nonce","device","seconds","metrics","areas"])||
     body.v!==2||body.project!=="forge"||body.synthetic!==false||body.seconds!==30||
     typeof body.nonce!=="string"||!/^[a-f0-9]{32}$/.test(body.nonce)||!maps.includes(test)||
     !["quest_3s","unspecified"].includes(device)||
     !exact(view,["mode","preview","scalePpm"])||!["editor","explore","player"].includes(view.mode)||
     !["game","neutral","wire"].includes(view.preview)||
     !Number.isSafeInteger(view.scalePpm)||view.scalePpm<1||view.scalePpm>100000000||
     !exact(location,["x","y","z"])||!Object.values(location).every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=32768)||
     !readings(hardware,{cpuMs:60000,gpuMs:60000,heapMiB:1048576})||
     !readings(metrics,limits)||metrics.peakMs===null||
     !object(zones)||!Object.entries(zones).every(([k,v])=>["bellwater","bellwater640"].includes(test)&&
       areas.includes(k)&&readings(v,{fps:500,peakMs:60000})))throw Error("Expected reviewed Forge v2 field report");
  return {test,device,...view,...metrics,...hardware};
}
export function fieldComparison(reports){
  const rows=reports.map(summary);
  const first=rows[0];
  if(rows.length>1&&rows.some(r=>["test","device","mode","preview","scalePpm","hz"].some(k=>r[k]!==first[k])))
    throw Error("Mismatched public map, device, mode, preview, scale or refresh rate");
  return rows;
}
