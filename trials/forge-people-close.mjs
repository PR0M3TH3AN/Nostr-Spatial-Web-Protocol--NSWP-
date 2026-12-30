// Build the comparison from the same checkout as dist. Both catalog geometry
// and wall sheets come from the supplied build, via its own workers.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED } from "./lib.mjs";
import { LIMITS, watch } from "./program-limits.mjs";

const [dist,out,mode]=process.argv.slice(2);
if(!dist||!out||!["desk","headset"].includes(mode))throw Error("Give <dist> <out> desk|headset.");
const stop=setTimeout(()=>{console.error("People close trial timed out");process.exit(2);},190000);
const dir=resolve(out,mode), origin="https://forge.bitblocks.network";
mkdirSync(dir,{recursive:true});
const files=new Map(["figure-worker.js","material-worker.js"].map(f=>["/"+f,readFileSync(join(dist,f))]));
const built=await build({entryPoints:[join(ROOT,"trials/forge-people-close-page.ts")],bundle:true,write:false,format:"esm",target:"es2022"});
files.set("/compare.js",built.outputFiles[0].contents);
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const report={mode,limits:LIMITS,shots:[],errors:[]},errors=report.errors;
try{
  const context=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:640},
    ...(mode==="headset"&&{userAgent:"Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36"})});
  await context.addInitScript(watch,{limits:LIMITS,refuse:true});
  await context.routeWebSocket(/^wss?:/,ws=>ws.close());
  await context.route("**/*",r=>{
    const url=new URL(r.request().url());
    if(url.origin!==origin)return r.abort();
    if(url.pathname==="/")return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Before and after</title><style>body{margin:0}</style><script type="module" src="/compare.js"></script>'});
    if(files.has(url.pathname))return r.fulfill({contentType:"application/javascript",body:files.get(url.pathname)});
    return r.fulfill({status:204,body:""});
  });
  const page=await context.newPage();
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/shader error|GL_INVALID|THREE.WebGLProgram/i.test(m.text()))errors.push(m.text().slice(0,900));});
  await page.goto(origin);
  await page.waitForFunction(()=>!!window.people);
  const cast=await page.evaluate(()=>window.people.ready);
  for(const id of cast){
    await page.evaluate(id=>window.people.choose(id),id);
    for(const light of ["day","flashlight"])for(const meters of [2,.5]){
      const name=id+"-"+meters+"m-"+light+".png";
      const shot=await page.evaluate(o=>window.people.walk(o),{light,meters});
      await page.screenshot({path:join(dir,name),timeout:8000});
      report.shots.push({name,...shot});
    }
  }
  const programs=await page.evaluate(()=>({all:window.__limits(),unlinked:window.__limits.unlinked()}));
  report.programs=programs.all.filter(p=>p.pictures.includes("chrPalette"));
  report.unlinked=programs.unlinked;
  if(report.unlinked.length||report.programs.some(p=>p.over.length))errors.push("Figure program failed to link or exceeded the headset limits.");
  for(const kind of ["cloth","fur","shell"])if(!report.programs.some(p=>p.name==="people_"+kind&&p.used&&p.torch))
    errors.push("Missing three-flashlight program for "+kind);
  if(cast.length!==9||report.shots.length!==36)errors.push("Incomplete catalog");
}finally{
  clearTimeout(stop);
  writeFileSync(join(dir,"people-close.json"),JSON.stringify(report,null,2));
  await browser.close();
}
if(errors.length)throw Error(errors.join("\n"));
