// The same six pieces of the Library in the guard room, in Ferry Inn and in a world made new, each picture from the same distance.
// node trials/forge-same-look.mjs <a build with --quest-tour --library --library-furniture> <pictures> [guard|guard-level|ferry|new …]
// "guard" is the room as Dev Worlds opens it, "guard-level" the same room opened as an ordinary level. It judges nothing: it writes the
// pictures and what each place gives its models, so that a difference has a name.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,SEALED} from "./lib.mjs";
import {origin,serveForge} from "./forge-seat-page.mjs";

const [dist,out,...asked]=process.argv.slice(2);
assert.ok(dist&&out,"Expected <dist> <pictures>");
mkdirSync(out,{recursive:true});
const pieces=["armchair","table","locker","barrel","crate","lamp"];
/** Where the row stands (its middle, and which way it runs) and where the eye is, in meters. */
const places={
  guard:{path:"tour=guard",row:[5,5.1],eye:[5,7.35],yaw:0,spread:.72},
  "guard-level":{path:"recipe=/tour-guard.json",row:[5,5.1],eye:[5,7.35],yaw:0,spread:.72},
  ferry:{path:"",ferry:true,row:[0,-11.2],eye:[0,-8.4],yaw:0,spread:.85},
  // The same two with "Light that fills rooms" on: what changes on the pieces is what they don't get without it.
  "guard-level-lit":{path:"recipe=/tour-guard.json",row:[5,5.1],eye:[5,7.35],yaw:0,spread:.72,lit:true},
  "ferry-lit":{path:"",ferry:true,row:[0,-11.2],eye:[0,-8.4],yaw:0,spread:.85,lit:true},
  new:{path:"recipe=/new.json",row:[0,-2],eye:[0,.8],yaw:0,spread:.85},
};
const report={},start=Date.now();
setTimeout(()=>{console.error("Over 170 seconds");process.exit(2);},170000).unref();
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try{
  for(const name of asked.length?asked:Object.keys(places)){
    const p=places[name],errors=[],ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:720}});
    await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
    await serveForge(ctx,resolve(dist));
    const page=await ctx.newPage(),ev=(f,a)=>page.evaluate(f,a);
    page.setDefaultTimeout(40000);
    page.on("pageerror",e=>errors.push(e.message));
    const settled=()=>page.waitForFunction(()=>{const f=window.__forge?.theForge();return window.__nswpTest?.state["forge-ready"]&&f?.ready&&!f.pending&&!f.transitioning&&!f.switching;});
    await page.goto(origin+"/"+(p.path&&name!=="new"?"?"+p.path:""),{timeout:45000});await settled();
    if(p.ferry){await ev(()=>window.__nswpTest.controls.run("fg-ferry"));await page.waitForTimeout(1500);await settled();}
    if(name==="new")report.newWorld=await ev(()=>window.__nswpTest.state["forge-open"]);
    // On foot, where the picture is taken from: that floor is the pieces' floor, too.
    if(await ev(()=>window.__forge.theForge().view.active)){await ev(()=>window.__forge.theForge().toggleView(false));await page.waitForFunction(()=>!window.__forge.theForge().view.active);await settled();}
    await ev(([e,indoors])=>{if(indoors)window.__forge.theForge().groundOffset=0;window.__nswpTest.teleport(...e);},[p.eye,name.startsWith("guard-level")]);await page.waitForTimeout(1200);
    const put=await ev(async({pieces,row,spread})=>{
      const floor=window.__forge.theForge().localEye.y-1.6;
      const f=window.__forge.theForge(),s=structuredClone(f.blockout.state);
      const canon=v=>Array.isArray(v)?"["+v.map(canon).join(",")+"]":v&&typeof v==="object"?"{"+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+":"+canon(v[k])).join(",")+"}":JSON.stringify(v);
      s.models??=[];
      // What stood in the row's way: a clear floor in each place. Lamps under a ceiling stay.
      s.models=s.models.map(a=>({...a,poses:a.poses.filter(q=>q.y>1500||q.z/1000<row[1]-1||q.z/1000>row[1]+2.6||Math.abs(q.x/1000-row[0])>2.6)})).filter(a=>a.poses.length);
      const bodies=new Set(s.models.map(a=>a.hash));
      if(s.effects)s.effects=s.effects.filter(e=>!e.studioBody);
      for(const [i,id] of pieces.entries()){
        const model=await (await fetch("./shelf/"+id+".json")).json(),bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canon(model))));
        const hash=[...bytes].map(b=>b.toString(16).padStart(2,"0")).join(""),x=row[0]+(i-(id==="lamp"?3.6:2.5))*spread,z=row[1]+(id==="lamp"?.8:i%2?-.35:.2);
        const pose={x:Math.round(x*1000),z:Math.round(z*1000),y:Math.round(floor*20)*50,yaw:0,scale:100};
        const there=s.models.find(a=>a.hash===hash);
        if(there)there.poses.push(pose);else s.models.push({hash,model,poses:[pose]});
      }
      await f.change(s);
      return {floor,refused:f.refused.why,count:f.blockout.state.models?.reduce((n,a)=>n+a.poses.length,0),kinds:bodies.size};
    },{pieces,row:p.row,spread:p.spread});
    await settled();
    await ev(({eye,yaw})=>{window.__nswpTest.teleport(...eye);window.__nswpTest.face(yaw,-14);window.__nswpTest.console?.setOpen?.(false);},p);
    // The tools away, as somebody who visits sees it.
    if(await ev(()=>!window.__forge.theForge().exploring&&!!window.__nswpTest.controls.has?.("fg-explore")||!window.__forge.theForge().exploring))await ev(()=>window.__nswpTest.controls.run("fg-explore"));
    if(p.lit)await ev(()=>window.__nswpTest.controls.run("fg-access-room-light"));
    // Until the room's light has come and nothing is being made any more.
    await page.waitForTimeout(9000);await settled();
    report[name]={put,errors,...await ev(()=>{
      const f=window.__forge.theForge(),b=f.blockout,c=b.coatings,rooms=c.shade.rooms,a=b.state.atmosphere??{};
      const seen=[];
      f.group.traverse(o=>{if(o.isInstancedMesh&&/Oak|Cloth|Iron|Steel|Enamel|Old brass/.test(o.material?.name??"")&&seen.length<12&&!seen.some(m=>m.finish===o.material.name))
        seen.push({finish:o.material.name,attributes:Object.keys(o.geometry.attributes),program:o.material.customProgramCacheKey?.().slice(0,80),casts:o.castShadow,takes:o.receiveShadow});});
      return {format:f.recipe().format,sun:b.state.sun,fill:b.state.fill,minutes:a.minutes,haze:a.haze,shadows:a.shadows,roomLight:{on:rooms.enabled,running:rooms.running,bounce:rooms.bounce,place:rooms.place?.mood??null,placeReady:rooms.place?.ready??false},
        wallsCloseUp:!!c.fine,lamps:b.state.lights?.length??0,seen};
    })};
    await page.screenshot({path:join(out,"same-look-"+name+".png")});
    await ctx.close();
  }
}finally{
  writeFileSync(join(out,"same-look.json"),JSON.stringify({ms:Date.now()-start,...report},null,2));
  await browser.close();
}
console.log(JSON.stringify(report,null,1).slice(0,9000));
