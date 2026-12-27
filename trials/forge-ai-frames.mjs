// Run on an existing trial report without launching Forge or a browser.
// node trials/forge-ai-frames.mjs pictures/forge-ai-headset-frames.json
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

export function slowPictures(report) {
  const spikes=[];
  const baseline=report.pageWork?.off?.medianMs??0;
  const byTime=(a,b)=>b[1]-a[1];
  for(const phase of ["quiet","off","building","on","inside"]){
    (report[phase]??[]).forEach((f,index)=>{
      if(!Number.isFinite(f.work))return;
      const landingMs=f.landingMs??0;
      if(f.work<=4 && f.work+landingMs<=baseline+4)return;
      // Nested probes overlap. Landing steps precede this picture. Never sum a parent and child.
      spikes.push({phase,index,pageMs:f.work,above4:f.work>4,landingMs,
        beforeRenderMs:f.beforeRender,renderMs:f.render,frameInterval:f.frameInterval,
        parts:Object.entries(f.parts??{}).sort(byTime),steps:Object.entries(f.steps??{}).sort(byTime)});
    });
  }
  return spikes;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const report=JSON.parse(readFileSync(process.argv[2],"utf8"));
  console.log(JSON.stringify(slowPictures(report),null,2));
}
