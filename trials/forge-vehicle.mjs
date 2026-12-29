// node trials/forge-vehicle.mjs .shots/forge-cuts .shots/vehicle desk|headset [views|detail]
// Headset here is a repeatable two-eye projection at 64 mm, not hardware.
import {chromium} from "playwright-core";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {SEALED,GRAPHICS,siteRules} from "./lib.mjs";
const [dist,output,device,part="all"]=process.argv.slice(2);
if(!dist||!output||!["desk","headset"].includes(device)||!["all","views","detail"].includes(part))
  throw Error("Give built Forge, picture folder, desk or headset and optionally views or detail.");
const origin="http://127.0.0.1",folder=join(output,device);
const started=Date.now(),limit=part==="all"?99000:59000;
mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const guard=setTimeout(()=>{console.error("Picture time exceeded. Run views and detail separately.");process.exitCode=1;void browser.close();},limit);
try{
  const stereo=device==="headset",ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:stereo?1920:1280,height:stereo?660:880}});
  const rules=siteRules(dist),errors=[],results=[];
  await ctx.routeWebSocket(/^wss?:/,s=>s.close());
  await ctx.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin||!/^\/(?:vehicle-(?:entry|worker|page)\.js|mark\.svg)?$/.test(u.pathname))return route.abort();
    const file=u.pathname==="/"?"index.html":u.pathname.slice(1);
    return route.fulfill({status:200,body:readFileSync(join(dist,file)),headers:rules(u.pathname),
      contentType:file.endsWith(".html")?"text/html":file.endsWith(".svg")?"image/svg+xml":"text/javascript"});
  });
  const page=await ctx.newPage();
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(/THREE\.WebGLProgram|shader error|GL_INVALID|context lost/i.test(m.text()))errors.push(m.text());});
  await page.goto(origin+"/?vehicle=1",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.vehicle,undefined,{timeout:43000});
  await page.evaluate(stereo=>window.vehicle.review(stereo),stereo);
  const edit=cmd=>page.evaluate(c=>window.vehicle.edit(c),cmd);
  async function shot(label,view=label,hour=0,style=0){
    const read=await page.evaluate(async args=>{
      const v=window.vehicle;await v.show(...args);
      await new Promise(requestAnimationFrame);
      return v.stats();
    },[view,hour,style]);
    if(errors.length)throw Error(errors.join("\n"));
    const limit=view==="30m"?1500:view==="10m"?9000:30000;
    if(read.triangles>limit||read.samplers>16||read.draws>(limit===1500?1:3))throw Error(JSON.stringify(read));
    console.log(label,read);results.push({label,...read});
    await page.screenshot({path:join(folder,label+".png")});
  }
  if(part!=="detail"){
    for(const name of ["front","side","rear","10m","30m","48m"])await shot(name);
    await shot("evening","front",1);await shot("night","front",2);
    await shot("clay","front",0,1);await shot("wire","front",0,2);
  }
  if(part!=="views"){
    for(const name of ["sill","lamp","glass","driver","cab"])await shot(name);
    for(const look of ["Clean","Rain","Broken"]){
      await edit({do:"Glass",look});await shot("glass-"+look,"glass");
    }
    await edit({do:"Glass",look:"Broken",tempered:true});await shot("tempered","glass");
    for(const site of ["inn","cabin"]){
      await edit({do:"Inspect",site});
      for(const look of ["Clean","Dusty","Cracked"]){
        await edit({do:"Glass",look,tempered:false});await shot(site+"-"+look,site);
      }
    }
    for(const [i,name] of ["colour","normals","rough-metal-occlusion"].entries()){
      const data=await page.evaluate(i=>window.vehicle.sheet(i),i);
      writeFileSync(join(folder,name+".png"),Buffer.from(data.split(",")[1],"base64"));
    }
  }
  writeFileSync(join(folder,part+".json"),JSON.stringify(results,null,2));
  await ctx.close();
  console.log(device,part,(Date.now()-started)/1000,"seconds");
}finally{
  clearTimeout(guard);await browser.close();
}
