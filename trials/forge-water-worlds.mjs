// The water of other worlds, from the bank nearest to where one arrives: along it, 45 degrees down, and once walked into.
//   sh scripts/heavy.sh node trials/forge-water-worlds.mjs <out> before=<dist> after=<dist>    ONLY=fern,dive,bellwater,palm,streams,basin,night,rain
import {mkdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import {origin,serveForge} from "./forge-seat-page.mjs";
const [out,...builds]=process.argv.slice(2),all={},only=process.env.ONLY?.split(",");
const pages=[["fern","?tour=fern-falls"],["dive","?tour=woodland-dive"],["bellwater","?tour=bellwater640"],["palm","?tour=palmbay640-2"],["streams","?tour=split-falls"],["basin","?tour=pump-house"],["night","?mirror=plane",{minutes:1380}],["rain","?mirror=plane",{rain:70}]];
await mkdir(out,{recursive:true});
for(const b of builds){
  const [name,dist]=b.split("="),browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const dog=setTimeout(()=>void browser.close(),265000);
  for(const [label,at,set] of pages){
    if(only&&!only.includes(label))continue;
    const said=all[label+"-"+name]={errors:[]},t0=Date.now();
    try{
      const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1100,height:760}});
      await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());await serveForge(ctx,resolve(dist));
      await ctx.addInitScript(()=>{if(window===top)localStorage.setItem("kit:seen","1");});
      const page=await ctx.newPage();page.setDefaultTimeout(30000);
      page.on("pageerror",e=>said.errors.push(e.message));
      page.on("console",m=>{if(/WebGLProgram|shader error|GL_INVALID|unavailable/i.test(m.text()))said.errors.push(m.text().slice(0,900));});
      await page.goto(origin+"/"+at);
      await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]&&window.__forge?.theForge()?.ready);
      said.at=await page.evaluate(async set=>{
        const f=window.__forge.theForge(),b=f.blockout,t=window.__nswpTest,w=b.water;t.console?.setOpen(false);f.kit.closeEditor?.();if(f.view.active)f.toggleView();
        const nap=ms=>new Promise(d=>setTimeout(d,ms));await nap(1500);
        if(set){const s=structuredClone(b.state);if(set.minutes)s.atmosphere={...s.atmosphere,minutes:set.minutes};if(set.rain)s.climate={kind:"Rain",amount:set.rain,sound:0,channel:0};await f.change(s);await nap(1000);}
        for(const el of document.body.querySelectorAll("*"))if(el!==f.renderer.domElement&&!el.contains(f.renderer.domElement))el.style.setProperty("visibility","hidden","important");
        const eye=f.localEye.clone(),y=(x,z)=>w.waterLevel(x*1000,z*1000)/1000,deep=(x,z)=>{const l=y(x,z);return Number.isFinite(l)?l-b.soil(Math.round(x*1000),Math.round(z*1000))/1000:-9;};
        let best;for(let r=1;r<140&&!best;r+=.5)for(let a=0;a<6.28;a+=.5/Math.max(1,r)){const x=eye.x+r*Math.cos(a),z=eye.z+r*Math.sin(a),d=deep(x,z);if(d>.45&&d<1.6){best={x,z,d,y:y(x,z)};break;}}
        if(!best)return "no water";
        // Look over the most water.
        let yaw=0,most=-1;for(let a=0;a<360;a+=15){let n=0;for(let r=1;r<14;r+=.5)if(deep(best.x-Math.sin(a*Math.PI/180)*r,best.z-Math.cos(a*Math.PI/180)*r)>.1)n++;if(n>most){most=n;yaw=a;}}
        const follow=f.follow.bind(f);let walk=0;const hold=best.y+.95; // eyes 1.6 m over the feet, in water to the thigh
        f.follow=(h,dt)=>{follow(h,dt);f.groundOffset=hold-h.y+.05;f.group.position.y=-f.groundOffset;};
        const back=2;let x=best.x+Math.sin(yaw*Math.PI/180)*back,z=best.z+Math.cos(yaw*Math.PI/180)*back;
        window.go=async(pitch,steps)=>{t.teleport(x,z);t.face(yaw,pitch);await nap(900);for(let i=0;i<steps;i++){x-=Math.sin(yaw*Math.PI/180)*.05;z-=Math.cos(yaw*Math.PI/180)*.05;t.teleport(x,z);await nap(40);}};
        return {...best,yaw,most};
      },set);
      if(said.at!=="no water")for(const [n,p,steps] of [["along",-10,0],["45",-48,0],["wade",-48,26]]){await page.evaluate(([p,s])=>window.go(p,s),[p,steps]);await page.screenshot({path:join(out,label+"-"+n+"-"+name+".jpg"),type:"jpeg",quality:88});}
      await ctx.close();
    }catch(e){said.errors.push(String(e).slice(0,400));}
    said.t=Date.now()-t0;
  }
  clearTimeout(dog);await browser.close().catch(()=>{});
}
await writeFile(join(out,"said.json"),JSON.stringify(all,null,1));console.log(JSON.stringify(all));
process.exit(Object.values(all).some(a=>a.errors.length)?1:0);
