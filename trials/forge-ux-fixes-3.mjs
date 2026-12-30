// node trials/forge-ux-fixes-3.mjs <dist> <out> desk|phone|headset
// Build with --library --speed-tests. Library, Undo and Speed use the running engine. The marked trial
// sheet puts the remaining presses in reach without a real account or peer.
// Run beside the matching sources. No fixture is sent or saved as a world.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {build} from "esbuild";
import {chromium} from "playwright-core";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";
import {SEALED,GRAPHICS,ROOT} from "./lib.mjs";
import {reveal} from "./forge-tools.mjs";

const [dir,out,device]=process.argv.slice(2);
assert(dir&&out&&["desk","phone","headset"].includes(device));
const xr=device==="headset",phone=device==="phone",folder=resolve(out,device);
mkdirSync(folder,{recursive:true});
const log={device,checks:[],errors:[]};
const save=()=>writeFileSync(join(folder,"results.json"),JSON.stringify(log,null,2)+"\n");
const timer=setTimeout(()=>{log.errors.push("190 s limit");save();process.exit(2);},190000);

// Import production handlers, including those for builds whose writers aren't live yet.
const hooks=await build({stdin:{resolveDir:join(ROOT,"sites/forge/src"),contents:`
  export {roomOffer} from "./room.ts";
  export {whichOnes} from "./older.ts";
  export {studio,layout} from "./voxel/studio.ts";
  export {shared,fitThrough} from "./build-openings.ts";
  export {ChrLevel} from "./character-level.ts";
  export {treeTools} from "./tree-tools.ts";
  export {original} from "./catalog.ts";
  export {suggest} from "./library-list.ts";
  export {StoryPlay} from "./story-play.ts";
`},bundle:true,write:false,format:"iife",globalName:"uxCases",define:{
  __forgeCast:"true",__treeGenWrite:"true",__buildMode:"true"
}});
let browser;
try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",...(phone?{hasTouch:true,isMobile:true,viewport:{width:390,height:844}}:{viewport:{width:1280,height:900}})});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  await serveForge(ctx,resolve(dir));
  if(xr)await headset(ctx);
  await ctx.addInitScript({content:hooks.outputFiles[0].text});
  const page=await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror",e=>log.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")log.errors.push(m.text().slice(0,400));});
  const press=el=>phone?el.tap():el.click();
  async function shot(name){
    await page.waitForTimeout(300);
    const path=join(folder,name+".png");
    if(!xr)return page.screenshot({path,timeout:6000});
    const data=await page.evaluate(()=>{
      let best;
      window.__nswpTest.console.group.traverse(o=>{
        const c=o.material?.map?.image;
        if(o.visible&&c?.toDataURL&&(!best||c.width*c.height>best.width*best.height))best=c;
      });
      return best?.toDataURL();
    });
    assert(data,"wrist texture");
    writeFileSync(path,Buffer.from(data.split(",")[1],"base64"));
  }
  await page.goto(origin,{timeout:35000});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"]&&window.__forge?.theForge()?.ready,null,{timeout:40000});
  const start=page.getByRole("button",{name:/^(Start creating|Continue on mobile)$/}).first();
  if(await start.isVisible())await press(start);
  if(xr){
    await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    await page.evaluate(()=>{
      const l=window.__xr.controllers.left;
      l.position.set(.17,1.24,-.43);l.quaternion.set(-.270598,-.653281,.270598,.653281);
      const t=window.__nswpTest;t.console.setOpen(true);t.controls.signal("show:forge");
    });
    await page.evaluate(()=>{const c=window.__nswpTest.controls;c.run("fg-first-close");window.__forge.theForge().library.open();});
  }else{
    const dock=page.getByLabel("Forge workspace",{exact:true});
    if(!await reveal(dock,"Library"))await press(dock.locator('[data-tool="Library"]'));
  }
  await page.waitForFunction(()=>window.__forge.theForge().library?.active);
  await page.evaluate(()=>window.__forge.theForge().library.filter("Models","bench"));
  await shot("01-library");
  await page.evaluate(async()=>{
    const l=window.__forge.theForge().library,card=l.page.items.find(i=>i.piece);
    if(!card)throw Error("Bench missing");
    const pending=l.choose(card);
    if(!l.choosing)throw Error("Model did not start loading");
    l.filter("All","dog");
    await pending;
    if(!l.active||l.browse.query!=="dog")throw Error("A late model stole the hand");
  });
  log.checks.push("Library · bench to dog before load");
  await shot("02-dog");
  await page.evaluate(()=>{
    const f=window.__forge.theForge(),t=window.__nswpTest,c=t.controls,h=window.uxCases;
    f.library.close();
    const noop=()=>{},check=(ok,msg)=>{if(!ok)throw Error(msg);};
    const saves=[{event:"a",world:"1",name:"Garden"},{event:"b",world:"1",name:"Garden"}];
    const approved=h.roomOffer(saves,false);
    const tests=[
      ["Let 2 older versions go",()=>{
        saves[1]={...saves[1],event:"c"};
        check(h.roomOffer(saves,false)!==approved,"Same count, different saves accepted");
        return "Review changed saves first.";
      }],
      ["Which ones?",()=>{
        const words=h.whichOnes(saves,true);
        check(words.includes("earlier days can go")&&!words.includes("each of 5"),words);
        return words;
      }],
      ["Undo ground layer",async()=>{
        const old=f.wrist.groundUndo,before=f.recipe(),cursor=f.cursor;
        let pending=true;
        f.wrist.groundUndo=press=>{if(press)pending=false;return true;};
        try{
          check(f.canUndo,"Missing Undo");
          await (f.inXR?f.undoByHand():f.undo());
          check(!pending&&before===f.recipe()&&cursor===f.cursor,"Wrong Undo");
          return "Ground preview undone. World untouched.";
        }finally{f.wrist.groundUndo=old;}
      }],
      ["Remove round window",()=>{
        const room=(x,z)=>({type:"room",x,y:4000,z,w:6000,d:8000,h:3200,thickness:200,finish:"gray",roof:true});
        const s=h.layout({...h.studio(),blocks:[room(0,0),room(6000,1000)]});
        s.blocks=h.fitThrough(s,0,{wall:"+X",width:1200,height:1200,offset:1800,sill:900}).blocks;
        const ours=s.blocks[0].openings[0];ours.top="circle";
        check(!h.shared(s,0,ours)&&h.fitThrough(s,0,undefined,0).blocks[1].openings?.length===1,"Lost adjacent opening");
        return "The rectangular opening next door remains.";
      }],
      ["Roam, then pick another dog",async()=>{
        const cast=[1,2].map(id=>({id,who:"dog",mode:"stay",x:id*3000,y:0,z:0,turn:0,ring:3000,size:100}));
        let r={...f.recipe(),studio:{...h.studio(),cast}};
        const page={busy:noop,ground:()=>0,recipe:()=>r,take:async studio=>{await Promise.resolve();r={...r,studio};}};
        const a=new h.ChrLevel({controls:{add:noop,say:noop}},{gameSession:1,recipe:page.recipe,workshopPage:()=>page});
        page.cast={floor:()=>0,visit:a.visit};
        const rows=[];a.actions(row=>rows.push(row));a.active=true;
        const act=id=>rows.find(row=>row.id==="fg-cast-"+id&&!row.hidden?.()).act();
        act("pick-0");const done=act("mode-roam");act("back");act("pick-1");await done;
        check(r.studio.cast[0].mode==="roam"&&a.stats().selected===2,"Selection changed while waiting");
        return "First dog roams. Second dog still selected.";
      }],
      ["Remove tree from shelf",async()=>{
        const state={...h.studio(),paint:{...h.original,garden:{treeB:{yaw:17}}}};
        const tools={panel:"terrain",mode:"off",blockout:{state,tool:"plant",seed:"treeB"},coverPreview:{},inXR:true};
        const rows=[];let moved=false;
        h.treeTools(tools,r=>rows.push(r),noop,async()=>{},()=>{moved=true;},noop,noop,noop);
        await rows.find(r=>r.id==="fg-plant-forget"&&!r.hidden()).act();
        check(!moved,"Refused removal moved the selection");
        return "Host refusal keeps the tree selected.";
      }],
      ["Ask for a dog",()=>{
        const dog=h.suggest(h.studio(),true,"dog",0).items.find(i=>i.id==="character-dog");
        check(dog?.requires==="The cast command"&&!dog.step,"Unrelated agent step");
        return dog.requires;
      }],
      ["Listen, then climb 100 m",()=>{
        const scene={id:1,at:1,when:"press",lines:[{id:1,by:1,text:"Here"},{id:2,by:1,text:"Next"}]};
        const p=new h.StoryPlay([scene],[],()=>({x:0,y:0,z:0})),eye={x:0,y:2,z:0};
        p.begin(0);check(p.heard(eye),"No nearby line");eye.y+=100;p.step(1,eye);
        check(!p.heard(eye)&&!p.speaking.length,"Distant voice continued");
        return "Out of earshot.";
      }],
    ];
    // One case at a time so a single hand can reach it without scrolling.
    const state=window.uxWalk={index:0,words:"Local examples only. Nothing will be sent."};
    const section="ux-examples";
    c.addSection({id:section,label:"UX trial · examples",icon:"play"});
    c.add({section,id:"ux-step",label:()=>tests[state.index]?.[0]??"Finished",act:async()=>{
      try{state.words=await tests[state.index][1]();state.index++;}catch(e){state.error=String(e);}
      c.add();
    }},{section,id:"ux-result",kind:"line",label:()=>state.words,act:noop});
    if(f.inXR)t.console.setOpen(true);
    c.signal("show:"+section);
  });
  for(let i=0;i<8;i++){
    const label=await page.evaluate(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="ux-examples").items.find(r=>r.id==="ux-step").label);
    if(xr){
      await page.waitForFunction(l=>window.__nswpTest.console.sheet?.whereIs(l),label);
      assert(await page.evaluate(l=>window.__nswpTest.console.pressLabelled(l),label),label);
    }else await press(page.locator('nswp-hud [data-row="ux-step"]'));
    await page.waitForFunction(n=>window.uxWalk.error||window.uxWalk.index>n,i);
    const state=await page.evaluate(()=>window.uxWalk);
    assert(!state.error,label+" · "+state.error);
    log.checks.push([label,state.words]);
    await shot(String(i+3).padStart(2,"0")+"-example");
  }
  // On the actual Speed page leave New world at the landscape gallery, then
  // return to Speed tests. No benchmark or replacement world should start.
  await page.goto(origin+"/?speed=1",{timeout:30000});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"]&&window.__forge?.theForge()?.speedCommand);
  if(await start.isVisible())await press(start);
  if(xr){
    await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    await page.evaluate(()=>{
      const l=window.__xr.controllers.left;
      l.position.set(.17,1.24,-.43);l.quaternion.set(-.270598,-.653281,.270598,.653281);
      window.__nswpTest.console.setOpen(true);
    });
  }
  await page.evaluate(()=>{
    const c=window.__nswpTest.controls;
    c.signal("show:my-worlds");
    if(!c.run("fg-flat"))throw Error("New world unavailable");
    c.signal("show:forge-speed");
  });
  await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(r=>r.id==="fg-speed-sculpt")));
  if(xr)assert(await page.evaluate(()=>window.__nswpTest.controls.run("fg-speed-sculpt")));
  else await press(page.locator('nswp-hud [data-row="fg-speed-sculpt"]'));
  await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(r=>r.id==="fg-speed-problem"&&r.label.includes("My Worlds"))));
  log.checks.push("Speed · finish My Worlds task first");
  await shot("11-speed");
  assert.deepEqual(log.errors,[]);
  console.log(device,log.checks.length,"cases passed");
}finally{save();await browser?.close();clearTimeout(timer);}
