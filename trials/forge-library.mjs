// One library for everything that can go into a level: from opening it to the thing standing there, and one Undo.
// node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --library --library-destination
// node trials/forge-library.mjs <dist> <out> desk|phone|headset
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,SEALED,releaseRead} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

const [dist,out,device]=process.argv.slice(2);
assert.ok(dist&&out&&["desk","phone","headset"].includes(device),"Expected <dist> <out> desk|phone|headset");
mkdirSync(out,{recursive:true});
const xr=device==="headset",phone=device==="phone",start=Date.now();
/** `ways`: what was pressed for each thing, from the editor until it stood in the level. */
const result={device,errors:[],pictures:[],ways:{}};
const file=name=>join(out,"library-"+device+"-"+name);
const record=()=>writeFileSync(file("results.json"),JSON.stringify({...result,ms:Date.now()-start},null,2));
const deadline=setTimeout(()=>{result.errors.push("Over 115 seconds");record();process.exit(2);},115000);
let browser;
try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:phone?{width:375,height:812}:{width:1280,height:800},
    ...(phone?{hasTouch:true,isMobile:true}:{})});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage(),ev=(f,arg)=>page.evaluate(f,arg);
  page.setDefaultTimeout(12000);
  page.on("pageerror",e=>result.errors.push(e.message));
  page.on("console",m=>{
    if(m.type()==="error"||/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))result.errors.push(m.text().slice(0,500));
  });
  const dock=page.getByLabel("Forge workspace",{exact:true}),panel=page.getByRole("dialog",{name:"Library",exact:true});
  const key=name=>dock.locator('[data-tool="'+name+'"]');
  let way=[];
  async function settle(){
    await page.waitForTimeout(180);
    await page.waitForFunction(()=>{
      const f=window.__forge?.theForge();
      return window.__nswpTest?.state["forge-ready"]&&f?.ready&&!f.pending&&!f.transitioning&&!f.refining&&!f.switching&&!f.library?.choosing;
    },null,{timeout:35000});
  }
  async function enter(query){
    await page.goto(origin+"/?"+query,{timeout:45000});
    await settle();
    if(xr){
      await ev(()=>window.__xr.position.set(0,1.6,0));
      if(!await ev(()=>window.__nswpTest.state.xr==="presenting"))await key("VR").click();
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    if(phone)await page.getByRole("button",{name:"Continue on mobile",exact:true}).tap();
    await ev(()=>{
      window.__forge.theForge().groundOffset=.1;
      window.__nswpTest.teleport(-2,-1.25);
      window.__nswpTest.face(90,-22);
    });
    await settle();
  }
  let view=[90,-22];
  const look=()=>ev(v=>window.__nswpTest.face(...v),view);
  const gaze=()=>ev(()=>{const c=window.__forge.theForge().camera;return Math.round(Math.asin(c.getWorldDirection(c.position.clone()).y)*180/Math.PI);});
  async function shot(name){
    await page.waitForTimeout(300);
    await page.screenshot({path:file(name+".png")});result.pictures.push(name);
  }
  /** The cards' pictures come one after the other, plants last of all. */
  async function pictured(){
    await page.waitForFunction(()=>{const l=window.__forge.theForge().library;return l.visible.every((c,i)=>l.picture(c,i)?.dataset?.loaded!=="false");},null,{timeout:20000}).catch(()=>{});
    await page.waitForTimeout(200);
  }
  const hit=locator=>phone?locator.tap():locator.click();
  async function press(label,tool=false){
    if(xr){
      await page.waitForFunction(l=>window.__nswpTest.console.sheet?.whereIs(l),label);
      assert.ok(await ev(l=>window.__nswpTest.console.pressLabelled(l),label),label);
    }else if(tool)await hit(key(label));
    else await hit(panel.getByRole("button",{name:label,exact:true}).first());
    way.push(label);
    await settle();
  }
  async function workspace(){
    if(xr)await ev(()=>{
      const l=window.__xr.controllers.left;
      l.position.set(.17,1.24,-.43);l.quaternion.set(-.270598,-.653281,.270598,.653281);
      window.__nswpTest.controls.signal("show:forge");
    });
  }
  async function open(){
    way=[];
    await workspace();
    await press("Library",true);
    await page.waitForFunction(()=>window.__forge.theForge().library?.active);
    if(!xr)await panel.waitFor();
  }
  async function find(query){
    if(xr)assert.ok(await ev(q=>window.__nswpTest.controls.run("fg-library-search",q),query));
    else await panel.getByRole("searchbox").fill(query);
    way.push("type “"+query+"”");
    await settle();
  }
  const rows=()=>ev(()=>window.__forge.theForge().library.page.items.map(c=>c.title));
  const state=pick=>ev(p=>{const s=window.__forge.theForge().blockout.state;return p==="skins"?s.blocks[0].skins?.some(k=>k.tint===0xa45c46)??false:
    p==="weather"?s.climate?.kind??"Clear":p==="models"?s.models?.reduce((n,a)=>n+a.poses.length,0)??0:s[p]?.length??0;},pick);
  /** Every card whole, and nothing of the page over the panel's own buttons. */
  async function layout(columns){
    await pictured();
    const metrics=await panel.locator("[data-card]").evaluateAll(nodes=>{
      const rect=n=>n.getBoundingClientRect(),r=rect(nodes[0]);
      const broken=nodes.filter(node=>{
        const title=node.querySelector("strong"),label=rect(title),figure=rect(node.querySelector("figure")),canvas=node.querySelector("canvas");
        return !canvas||!canvas.width||!canvas.height||!title.textContent.trim()||figure.height<95||
          rect(node).height<figure.height+28||label.top<figure.bottom-1||label.bottom>rect(node).bottom+1;
      });
      return {columns:nodes.filter(n=>rect(n).top===r.top).length,height:r.height,broken:broken.map(n=>n.dataset.card)};
    });
    assert.equal(metrics.columns,columns);
    assert.deepEqual(metrics.broken,[]);
    const covered=await ev(()=>{
      const host=document.querySelector('[aria-label="Forge Library"]'),root=host.shadowRoot;
      return [...root.querySelectorAll("header button,header input,nav:not([hidden]) button")].filter(b=>{
        const r=b.getBoundingClientRect(),shown=b.closest("nav,header").getBoundingClientRect();
        // The middle and all four corners: a finger lands anywhere on it. What a row still hides at its end is no fault.
        return r.right<=shown.right&&[[.5,.5],[.08,.08],[.92,.08],[.08,.92],[.92,.92]].some(([u,v])=>document.elementFromPoint(r.left+u*r.width,r.top+v*r.height)!==host);
      }).map(b=>b.textContent||b.getAttribute("aria-label"));
    });
    assert.deepEqual(covered,[],"covered by something else");
    return metrics;
  }
  /** A press in the level itself. */
  async function place(point){
    if(!xr){
      const xy=await ev(p=>{
        const f=window.__forge.theForge(),r=f.renderer.domElement.getBoundingClientRect();
        const v=f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
        return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2];
      },point);
      const over=await ev(([x,y])=>{const e=document.elementFromPoint(x,y);return e?.tagName+" "+(e?.className||e?.id||"");},xy);
      assert.match(over,/^CANVAS/,"the level is covered at "+xy+" by "+over);
      if(phone)await page.touchscreen.tap(...xy);
      else{await page.mouse.move(...xy);await page.waitForTimeout(250);await page.mouse.click(...xy);}
    }else{
      await aim(point);
      await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",1));
      await releaseRead(page,"right");
    }
    way.push("the level");
    await settle();
  }
  async function aim(point){
    await ev(p=>{
      const group=window.__forge.theForge().group;
      let top=group,cam=null;while(top.parent)top=top.parent;
      top.traverse(o=>{if(!cam&&o.isPerspectiveCamera&&o.parent&&o.parent!==top)cam=o;});
      const rig=cam.parent;
      rig.updateMatrixWorld(true);
      const eyes=cam.getWorldPosition(cam.position.clone()),from=eyes.clone().set(eyes.x+.25,eyes.y-.25,eyes.z);
      const a=rig.worldToLocal(from),d=rig.worldToLocal(group.localToWorld(eyes.clone().set(...p))).sub(a).normalize();
      const w=1-d.z,n=Math.hypot(d.y,d.x,w)||1,r=window.__xr.controllers.right;
      r.position.set(a.x,a.y,a.z);r.quaternion.set(d.y/n,-d.x/n,0,w/n);
    },point);
    await page.waitForTimeout(350);
  }
  /** Out of the way for a picture of the level. */
  async function lower(){if(xr){await ev(()=>window.__nswpTest.controls.signal("hide:forge"));await page.waitForTimeout(400);}}
  async function undo(){await workspace();await press("Undo",true);}
  /** Choose it, put it down, look, and take it away with one Undo. */
  async function through(name,what,choose,at,expected){
    const before=await state(what);
    // Every edit at a desk or on a phone brings the view back level, with the Library or without it (seen in r72, too).
    // So look down again each time, and keep in the results what it was before and after.
    if(!xr)await look();
    const looked=await gaze();
    await open();
    await choose();
    if(at){assert.equal(await state(what),before,name+" waits for the press in the level");await place(at);}
    result.ways[name]={presses:way.length,way:[...way]};
    const after=await state(what);
    if(expected===undefined)assert.ok(after>before,name+" stands in the level");else assert.equal(after,expected);
    await lower();await shot("placed-"+name);
    await undo();
    assert.equal(await state(what),before,"one Undo takes the "+name+" away");
    if(!xr)result.gaze={...result.gaze,[name]:[looked,await gaze()]};
  }

  await enter("example=cabin-cuts");
  await open();
  const first=await rows();
  assert.equal(new Set(await ev(()=>window.__forge.theForge().library.page.items.map(c=>c.section))).size,6,"the first page shows some of each section: "+first);
  if(!xr)result.layout=await layout(phone?2:4);else await pictured();
  await shot("front");
  if(device==="desk"){
    // A narrow window and a phone on its side: BitPortal's arch stands over the panel's corner there, too.
    for(const [width,height] of [[900,640],[844,390]]){
      await page.setViewportSize({width,height});await settle();await layout(4);await shot("front-"+width);
    }
    await page.setViewportSize({width:1280,height:800});await settle();
  }
  if(phone){
    const leftmost=await dock.locator("nav [data-tool]").evaluateAll(all=>all.filter(n=>n.getBoundingClientRect().width)
      .sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left)[0]?.dataset.tool);
    assert.equal(leftmost,"Library");
  }
  await press(xr?"All tools":"Close Library");

  const floor=[-4.1,0,-1.6],wall=[-4.8,1.2,-1.25];
  await through("model","models",async()=>{await press("Models");await pictured();await shot("models");await press("Oak seat");},floor);
  await through("light","lights",async()=>{await press("Lights");await press("Light without a lamp");},[-4.8,.63,-1.65]);
  await through("effect","effects",async()=>{await press("Effects");await pictured();await shot("effects");await press("Fire");},floor);
  await through("material","skins",async()=>{await press("Materials");await pictured();await shot("materials");await press("Brick");},wall);
  // Outside, on the ground: a sky is seen there.
  await ev(()=>window.__nswpTest.teleport(12,12));view=[0,0];await look();
  await through("sky","weather",async()=>{await press("Sky and weather");await pictured();await shot("sky");await press("Fog");},undefined,"Fog");

  // The kinds of plants, a page further, one planted, and the same page again.
  // All three plant in the same clear spot. A phone sees less to the side, so it stands nearer to it.
  const stand=phone?13:12;
  await ev(x=>{window.__nswpTest.teleport(x,12);window.__nswpTest.face(0,-25);},stand);
  await settle();
  await open();
  await press("Plants");await press("Trees");await press("Next");
  const trees=await rows();
  await pictured();await shot("trees");
  await press(trees[2]);
  const ahead=await ev(side=>{
    const f=window.__forge.theForge();let top=f.group,cam=null;while(top.parent)top=top.parent;
    top.traverse(o=>{if(!cam&&o.isPerspectiveCamera&&o.parent&&o.parent!==top)cam=o;});
    cam??=f.camera;
    const e=cam.getWorldPosition(cam.position.clone()),d=cam.getWorldDirection(cam.position.clone());
    // Four meters ahead and a little to the right, on the ground they stand on.
    const n=Math.hypot(d.x,d.z),p=f.group.worldToLocal(e.clone().set(e.x+(4*d.x-side*d.z)/n,e.y-1.6,e.z+(4*d.z+side*d.x)/n));
    return [p.x,p.y,p.z];
  },13.5-stand);
  const plants=await state("marks")+await state("plants");
  await place(ahead);
  assert.equal(await state("marks")+await state("plants"),plants+1,"one planting");
  result.ways.plant={presses:way.length,way:[...way]};
  // A planting that is only counted is no tree: it has to be drawn. Then step back, for it is ten meters tall.
  await page.waitForFunction(()=>{const g=window.__forge.theForge().blockout.planting.generated;return g.ready.size>0&&[...g.current.keys()].every(k=>g.ready.has(k));},null,{timeout:30000});
  await lower();
  await ev(()=>{window.__nswpTest.teleport(12,21);window.__nswpTest.face(0,8);});
  await page.waitForTimeout(1800);await shot("placed-plant");
  await ev(x=>{window.__nswpTest.teleport(x,12);window.__nswpTest.face(0,-25);},stand);
  await open();
  assert.deepEqual(await rows(),trees,"the same page after planting");
  await press(xr?"All tools":"Close Library");
  await undo();
  assert.equal(await state("marks")+await state("plants"),plants,"one Undo takes the planting away");

  // By a word.
  await open();
  const found={};
  for(const [word,best] of [["brick","Brick"],["lamp","Light without a lamp"],["oak","English Oak"]]){
    await find(word);
    found[word]=(await rows()).slice(0,6);
    assert.equal(found[word][0],best);
  }
  result.found=found;
  await pictured();await shot("search");
  if(xr)assert.ok(await ev(()=>!!window.__nswpTest.console.sheet?.whereIs("English Oak")),"the panel is still on the arm");
  await press("All");
  result.recent=await ev(()=>window.__forge.theForge().library.page.recent.map(c=>c.title));
  assert.equal(result.recent[0],trees[2]);assert.equal(result.recent.length,4);
  await pictured();await shot("last-used");
  await press("See our models, characters and rooms · Look around only");
  await page.waitForTimeout(500);await shot("dev-worlds");
  // Not only gone from the Library: the list of our worlds is in front of them.
  if(xr)assert.ok(await ev(()=>!!window.__nswpTest.console.sheet?.whereIs("Walk through the halls")),"the list of our worlds is on the arm");
  else await page.getByRole("button",{name:"Walk through the halls",exact:true}).first().waitFor({state:"visible"});
  assert.deepEqual(result.errors,[]);
  result.passed=true;
}catch(e){
  result.failure=String(e.stack??e);
  process.exitCode=1;
}finally{
  await browser?.close();clearTimeout(deadline);record();console.log(JSON.stringify(result,null,1));
}
