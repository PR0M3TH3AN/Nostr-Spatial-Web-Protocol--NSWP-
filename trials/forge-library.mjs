// One library for everything that can go into a level: from opening it to the thing standing there, and one Undo.
// node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --library --library-destination
// node trials/forge-library.mjs <dist> <out> desk|phone|headset [models|full|build|van]
// With "models": put models down, open the world again, and choose, move, size and delete one of them. And the 65th.
// With "full" (a build with --library-furniture): the three things a level can be too full of, each said at the card.
// With "van" (a build with --survey-van): the van from its card, chosen, moved, turned, deleted, there after a reload, and the fourth one.
// With "build" (desk, a build with --build-mode too): from the Build tab's tools.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,SEALED,releaseRead} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

import {pathToFileURL} from "node:url";

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await runLibrary(process.argv[5]);

export async function runLibrary(part,walk){
const [dist,out,device]=process.argv.slice(2);
assert.ok(dist&&out&&["desk","phone","headset"].includes(device),"Expected <dist> <out> desk|phone|headset");
mkdirSync(out,{recursive:true});
const xr=device==="headset",phone=device==="phone",start=Date.now();
/** `ways`: what was pressed for each thing, from the editor until it stood in the level. */
const result={device,errors:[],pictures:[],ways:{}};
const file=name=>join(out,"library-"+device+"-"+(part?part+"-":"")+name);
const record=()=>writeFileSync(file("results.json"),JSON.stringify({...result,ms:Date.now()-start},null,2));
const seconds=walk?185:115;
const deadline=setTimeout(()=>{result.errors.push("Over "+seconds+" seconds");record();process.exit(2);},seconds*1000);
let browser,page;
try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:phone?{width:375,height:812}:{width:1280,height:800},
    ...(phone?{hasTouch:true,isMobile:true}:{})});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(dist));
  page=await ctx.newPage();const ev=(f,arg)=>page.evaluate(f,arg);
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
    if(phone)await page.getByRole("button",{ name: /^(Start creating|Continue on mobile)$/ }).tap();
    // Said once for 20 seconds after the first change, over the floor that is pressed here. Whoever comes by hand waits or presses beside it.
    const told=dock.locator(".told");
    if(await told.count())await told.evaluate(el=>el.style.setProperty("display","none","important"));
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
    // No edit and no Undo moves the view: they look where they looked before (trials/forge-view-stays.mjs has it to the hundredth).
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
    if(!xr){result.gaze={...result.gaze,[name]:[looked,await gaze()]};assert.equal(await gaze(),looked,name+" leaves the view where it was");}
  }

  /** The plain seat makes room for the real chair where our furniture is on the shelf. */
  const seat=async()=>(await rows()).includes("Oak seat")?"Oak seat":"Spindle chair";
  /** Everything about models that stand in a level, as somebody does it by hand. */
  async function models(){
    const poses=()=>ev(()=>(window.__forge.theForge().blockout.state.models??[]).flatMap(a=>a.poses).map(p=>[p.x,p.z,p.yaw,p.scale]));
    const mode=()=>ev(()=>{const f=window.__forge.theForge();return f.mode+" "+(f.blockout.tool??"");});
    const spots=[[-4.1,0,-1.6],[-3.4,0,-1.0]];
    await enter("example=cabin-cuts");
    /** Down at the floor, with the mouse or the head. */
    const down=()=>xr?ev(()=>{const a=16*Math.PI/180;window.__xr.quaternion.set(-Math.sin(a),0,0,Math.cos(a));}):look();
    await down();
    await open();
    if(!xr){
      const typing=await ev(()=>document.querySelector('[aria-label="Forge Library"]').shadowRoot.activeElement?.type==="search");
      assert.equal(typing,!phone,"the search has the keys at a desk, and leaves a phone's keyboard down");
    }
    if(device==="desk"){
      // Keys: what is typed goes into the search and nowhere else, and Escape closes the Library, not what lies under it.
      const was=await mode();
      await page.keyboard.press("b");await page.keyboard.press("e");
      assert.equal(await panel.getByRole("searchbox").inputValue(),"be");
      await panel.getByRole("button",{name:"Models",exact:true}).focus();
      await page.keyboard.press("b");await page.keyboard.press("Delete");
      assert.equal(await mode(),was,"no key reached the level");
      await page.keyboard.press("Escape");await settle();
      assert.equal(await ev(()=>!!window.__forge.theForge().library?.active),false);
      // In the overview the toolbar has keys of its own: with a section of the Library focused they stay out of it, too.
      const over=on=>ev(async on=>{const f=window.__forge.theForge();if(f.view.active!==on)await f.toggleView(on);},on);
      await over(true);await page.waitForFunction(()=>window.__forge.theForge().view.active&&!window.__forge.theForge().transitioning);
      const above=await mode();
      await open();
      for(const key of ["b","v","h","e"]){
        await panel.getByRole("button",{name:"Models",exact:true}).focus();
        await page.keyboard.press(key);
        assert.equal(await mode(),above,key+" reached the toolbar in the overview");
      }
      assert.equal(await ev(()=>!!window.__forge.theForge().library?.active),true);
      await page.keyboard.press("Escape");await settle();
      await over(false);await page.waitForFunction(()=>!window.__forge.theForge().view.active&&!window.__forge.theForge().transitioning);
      await down();
      await open();
    }
    if(xr){
      // The menu put away with the Library on it: the trigger works in the level again.
      await ev(()=>window.__nswpTest.controls.signal("hide:forge"));
      await page.waitForFunction(()=>!window.__forge.theForge().library.active);
      await open();
    }
    await press("Models");await press(result.card=await seat());
    result.said=await ev(()=>window.__nswpTest.state.said??window.__nswpTest.console?.said??null);
    const start=await poses();
    const yaw=()=>ev(()=>window.__forge.theForge().placing.yaw),first=await yaw();
    if(phone){assert.equal((await key("Turn").textContent()).trim(),"Turn");await hit(key("Turn"));await settle();assert.equal(await yaw(),(first+45)%360,"Turn turns what is in hand");await shot("in-hand");}
    if(device==="desk"){await page.keyboard.press("r");assert.equal(await yaw(),(first+15)%360);}
    if(xr){
      const heading=()=>ev(()=>{const f=window.__forge.theForge();let top=f.group,cam=null;while(top.parent)top=top.parent;
        top.traverse(o=>{if(!cam&&o.isPerspectiveCamera&&o.parent&&o.parent!==top)cam=o;});return cam.parent.rotation.y;});
      const facing=await heading();
      for(let i=0;i<2;i++){
        await ev(()=>window.__xr.controllers.right.updateAxes("thumbstick",1,0));await page.waitForTimeout(400);
        await ev(()=>window.__xr.controllers.right.updateAxes("thumbstick",0,0));await page.waitForTimeout(300);
      }
      assert.equal(await yaw(),(first+30)%360,"two pushes are thirty degrees");
      assert.ok(Math.abs(await heading()-facing)<.001,"and the person stays as they are");
      await lower();
    }
    for(const at of spots)await place(at);
    assert.equal((await poses()).length,start.length+2,"two seats stand there");
    const kept=await poses();
    await shot("two-placed");
    /** Put away, and opened again. */
    async function again(those){
      if(xr)await workspace();
      await press("Clear",true);
      await page.waitForTimeout(1500);
      await enter("resume=1");
      assert.deepEqual(await poses(),those,"both are there after the reload");
      await down();
    }
    // Pressed while it is in hand, Select is put away, as every tool is. A copy that was put away gives it back already.
    const select=async()=>{if(await ev(()=>window.__forge.theForge().blockout.tool)!=="select")await press("Select",true);
      assert.equal(await ev(()=>window.__forge.theForge().blockout.tool),"select","Select is in hand");};
    async function choose(){
      if(xr)await workspace();
      await select();await lower();
      // On the seat, as high as it is now: between the legs one presses the floor behind.
      const [x,z,,scale]=(await poses()).at(-1);
      await place([x/1000,(result.card==="Oak seat"?.25:.44)*scale/100,z/1000]);
      assert.equal(await ev(()=>window.__forge.theForge().blockout.copy?.copy),kept.length-start.length-1,"the second one is chosen, not the first");
      await page.waitForFunction(()=>window.__forge.theForge().handles.visible);
    }
    await again(kept);
    await choose();
    await shot("chosen");
    // By a grip: along the floor by its arrow, one step of the grid, and larger by its cube.
    const grip=way=>ev(([op,by])=>{
      const f=window.__forge.theForge(),h=f.handles,s=h.source;
      return f.group.worldToLocal(s.parent.localToWorld(s.center.clone().addScaledVector(h.directions[op],h.span*.7+by))).toArray();
    },way);
    const clear=await ev(()=>({...window.__forge.theForge().handles.clear})),axis=clear.x>clear.z?"x":"z",i=kept.length-1;
    async function drag(op,by){
      // Where the grips are in this very picture: they follow the eye.
      const from=await grip([op,op==="size"?await ev(()=>window.__forge.theForge().handles.span*.14):0]),to=await grip([op,by]);
      if(xr){
        await aim(from);
        await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",1));await page.waitForTimeout(250);
        await aim(to);await releaseRead(page,"right");
      }else{
        const at=p=>ev(p=>{const f=window.__forge.theForge(),b=f.renderer.domElement.getBoundingClientRect(),v=f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
          return [b.left+(v.x+1)*b.width/2,b.top+(1-v.y)*b.height/2];},p),a=await at(from),b=await at(to);
        if(phone){
          const c=await ctx.newCDPSession(page),touch=(type,p)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:p?[{x:p[0],y:p[1]}]:[]});
          await touch("touchStart",a);for(let k=1;k<=6;k++){await touch("touchMove",[a[0]+(b[0]-a[0])*k/6,a[1]+(b[1]-a[1])*k/6]);await page.waitForTimeout(40);}
          await touch("touchEnd");
        }else{await page.mouse.move(...a);await page.waitForTimeout(150);await page.mouse.down();await page.mouse.move(...b,{steps:6});await page.waitForTimeout(100);await page.mouse.up();}
      }
      await settle();
    }
    await drag(axis,.55);
    const moved=await poses();
    assert.notDeepEqual(moved[i],kept[i],"it moved");
    assert.deepEqual(moved.slice(0,i),kept.slice(0,i),"and nothing else did");
    result.moved=[kept[i],moved[i]];
    await shot("moved");
    await undo();
    assert.deepEqual(await poses(),kept,"one Undo puts it back");
    // Larger, one Undo back, and Redo again.
    await lower();
    // At a desk and on a phone the grips are for one thing at a time; a hand has them all.
    const way=async name=>{const b=dock.getByRole("button",{name,exact:true}).filter({visible:true}).first();if(!xr&&await b.count()){await hit(b);await settle();}};
    await way("Scale");
    await drag("size",.25);
    const sized=await poses();
    assert.ok(sized[i][3]>kept[i][3],"it is larger: "+sized[i]);
    assert.deepEqual([sized[i].slice(0,3),sized.slice(0,i)],[kept[i].slice(0,3),kept.slice(0,i)],"where it stood, and nothing else is");
    result.sized=[kept[i],sized[i]];
    await shot("sized");
    await undo();
    assert.deepEqual(await poses(),kept,"one Undo makes it as large as it was");
    if(xr)await workspace();
    await press("Redo",true);
    assert.deepEqual(await poses(),sized,"and Redo larger again");
    await way("Move");
    // As large as it was made, it is still there after the next reload.
    await again(sized);
    await choose();
    // Once more, as large and turned as it stands: the same press as from the Library puts it down, until it is put away.
    if(xr){await workspace();await press("Duplicate model",true);await lower();}else await way("Duplicate");
    assert.equal(await ev(()=>window.__forge.theForge().placing?.scale),sized[i][3],"the duplicate is in hand");
    await shot("duplicate-in-hand");
    await place([-3.15,0,-1.6]);
    const twice=await poses();
    assert.equal(twice.length,sized.length+1,"one press, one more: "+await ev(()=>window.__forge.theForge().refused.why));
    assert.deepEqual(twice.at(-1).slice(2),sized[i].slice(2),"turned and sized like the first");
    result.twice=twice.at(-1);
    if(xr)await workspace();
    await press("Clear",true);
    assert.deepEqual(await ev(()=>{const b=window.__forge.theForge().blockout;return [b.tool,b.copy?.copy];}),["select",i-start.length],
      "with the duplicate put away, what it was made from is chosen again");
    await lower();await shot("duplicated");
    await undo();
    assert.deepEqual(await poses(),sized,"one Undo takes it back");
    await lower();
    if(device==="desk"){
      // In the overview by its keys, as in the Studio.
      const over=on=>ev(async on=>{const f=window.__forge.theForge();if(f.view.active!==on)await f.toggleView(on);},on);
      await over(true);await page.waitForFunction(()=>window.__forge.theForge().view.active&&!window.__forge.theForge().transitioning);
      await select();
      await ev(k=>{const f=window.__forge.theForge(),a=f.blockout.state.models.at(-1);f.blockout.copy={hash:a.hash,copy:k};f.blockout.highlight();},i-start.length);
      await settle();await page.keyboard.press("Shift+D");await settle();
      assert.equal(await ev(()=>window.__forge.theForge().placing?.scale),sized[i][3],"Shift and D duplicate it");
      await page.keyboard.press("Escape");await settle();
      assert.equal(await ev(()=>!!window.__forge.theForge().placing),false);
      if(walk){
        await page.waitForFunction(()=>window.__forge.theForge().handles.visible);
        assert.deepEqual(await ev(()=>{const b=window.__forge.theForge().blockout;return [b.tool,b.copy?.copy];}),["select",i-start.length]);
        await shot("escape-source");
        const axis=await ev(()=>{const h=window.__forge.theForge().handles;return h.clear.x>h.clear.z?"x":"z";});
        await page.keyboard.down("Shift");
        try{await drag(axis,await ev(()=>window.__forge.theForge().handles.span*.45));}
        finally{await page.keyboard.up("Shift");}
        assert.notDeepEqual((await poses())[i],sized[i],"precision drag reached the model");
        await undo();assert.deepEqual(await poses(),sized);
      }
      await over(false);await page.waitForFunction(()=>!window.__forge.theForge().view.active&&!window.__forge.theForge().transitioning);
      await down();
    }
    await choose();
    if(xr)await workspace();
    await press("Delete",true);
    assert.deepEqual(await poses(),kept.slice(0,i),"only that one is gone");
    await lower();await shot("deleted");
    await undo();
    assert.deepEqual(await poses(),sized,"one Undo brings it back");
    if(walk)return;
    // 63 more go in at once, and the next press by hand is the 65th.
    await ev(async()=>{
      const f=window.__forge.theForge(),s=structuredClone(f.blockout.state),a=s.models.at(-1),n=64-s.models.reduce((k,m)=>k+m.poses.length,0);
      for(let k=0;k<n;k++)a.poses.push({...a.poses[0],x:9000+700*(k%8),z:9000+700*Math.floor(k/8)});
      await f.change(s);
    });
    await settle();
    const full=await poses();
    assert.equal(full.length,64);
    if(!xr)await look();
    await ev(()=>{const f=window.__forge.theForge();window.__model=f.blockout.state.models.at(-1).model;f.setMode("off");f.placeModel(window.__model,0,100,false,true);});
    await lower();
    await place(spots[0]);
    result.full=await ev(()=>window.__forge.theForge().refused?.why);
    assert.equal(result.full,"This world holds 64 models already. Remove one first.");
    assert.equal((await poses()).length,64);
    await shot("full");
  }
  /** A card pressed in a level that can't take one more: nothing goes in hand, and why is said in words. */
  async function tooFull(){
    const total=()=>state("models"),said=()=>ev(()=>window.__forge.theForge().refused?.why);
    await enter("example=cabin-cuts");
    /** Fills the level with pieces of the shelf, `[id, copies]`, as a level somebody has built. */
    const fill=list=>ev(async list=>{
      const f=window.__forge.theForge(),s=structuredClone(f.blockout.state);
      delete s.models;const models=[];let k=0;
      for(const [id,copies] of list){
        const model=await (await fetch("./shelf/"+id+".json")).json(),bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(window.__canon(model))));
        models.push({hash:[...bytes].map(b=>b.toString(16).padStart(2,"0")).join(""),model,poses:Array.from({length:copies},()=>({x:6000+2500*(k%8),z:6000+2500*Math.floor(k++/8),y:0,yaw:0,scale:100}))});
      }
      await f.change({...s,models});
    },list);
    // The same words as in the saved file: keys in order.
    await ev(()=>{const c=v=>Array.isArray(v)?"["+v.map(c).join(",")+"]":v&&typeof v==="object"?"{"+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+":"+c(v[k])).join(",")+"}":JSON.stringify(v);window.__canon=c;});
    async function refused(name,card,words){
      const before=await total();
      await open();await press("Models");await find(card.split(" ").at(-1));await press(card);
      assert.equal(await said(),words,name);
      assert.deepEqual([await total(),await ev(()=>!!window.__forge.theForge().placing)],[before,false],name+": nothing in hand, nothing in the level");
      result.said={...result.said,[name]:words};
      // What is said stands low in a headset: the picture looks down at it.
      const tilt=deg=>xr&&ev(a=>window.__xr.quaternion.set(-Math.sin(a),0,0,Math.cos(a)),deg*Math.PI/360);
      await tilt(24);await shot(name);await tilt(0);
      await press(xr?"All tools":"Close Library");
    }
    // As many different ones as every Forge with the Library reads.
    await fill("chair table bar barrel stool lantern tankard bottles lamp rug stove trestle bench sign chandelier bottle bookshelf mug firewood clock picture coat trunk desk locker bunk crate radio cart well gate fence".split(" ").map(id=>[id,1]));await settle();
    assert.equal(await total(),32);
    await refused("kinds","Oak bed","This world holds 32 different models already. Use one of those again, or remove all copies of one.");
    // One of those goes in still.
    await open();await press("Models");await find("chair");await press("Spindle chair");await lower();
    if(!xr)await look();
    await place([-3.4,0,-1]);assert.equal(await total(),33,"another chair goes in");
    if(xr)await workspace();
    await press("Clear",true);
    await fill([["bunk",41]]);await settle();
    assert.equal(await total(),41);
    await refused("detail","Steel bunk","The models in this world have as much detail as it can hold. Remove one first, or choose a simpler one.");
    await fill([["bench",64]]);await settle();
    assert.equal(await total(),64);
    await refused("count","Long bench","This world holds 64 models already. Remove one first.");
  }
  /** The van: no Studio model, but the same card, the same press and the same grips. */
  async function van(){
    const vans=()=>ev(()=>(window.__forge.theForge().blockout.state.vans??[]).map(v=>[v.x,v.z,v.yaw])),spot=[11,0,3];
    const outside=async()=>{
      await ev(()=>{const f=window.__forge.theForge();window.__nswpTest.teleport(3,9);window.__nswpTest.face(...f.inXR?[-53,0]:[-53,-12]);});
      view=[-53,-12];await settle();
    };
    await enter("example=cabin-cuts");await outside();
    spot[1]=await ev(([x,,z])=>window.__forge.theForge().workshopPage().ground(x,z),spot);
    await open();await press("Models");await find("truck");await pictured();await shot("card");
    await press("Survey van");
    assert.equal(await ev(()=>!!window.__forge.theForge().placing?.own),true,"the van is in hand");
    await lower();
    if(!xr)await look();
    if(device==="desk"){await page.mouse.move(700,430);await page.waitForTimeout(500);await shot("in-hand");}
    await place(spot);
    const one=await vans();
    assert.equal(one.length,1,"it stands there: "+await ev(()=>window.__forge.theForge().refused.why));
    if(xr)await workspace();
    await press("Clear",true);await page.waitForTimeout(3500);await lower();await shot("stands");
    await enter("resume=1");await outside();
    assert.deepEqual(await vans(),one,"and after a reload");
    if(xr)await workspace();
    await press("Select",true);await lower();
    await place([spot[0],spot[1]+1.2,spot[2]]);
    assert.deepEqual(await ev(()=>window.__forge.theForge().blockout.copy),{hash:"van",copy:0},"a press chooses it");
    await page.waitForFunction(()=>window.__forge.theForge().handles.visible);
    await page.waitForTimeout(2500);await shot("chosen");
    const axes=await ev(()=>window.__forge.theForge().handles.source.axes);assert.equal(axes,"xzr");
    // By its own arrow. The pointer's drag is the same one as for every model (part "models").
    await ev(()=>{const s=window.__forge.theForge().handles.source;s.commit("x",2000);});await settle();
    const moved=await vans();assert.deepEqual(moved,[[one[0][0]+2000,one[0][1],one[0][2]]]);
    await ev(()=>{const s=window.__forge.theForge().handles.source;s.commit("turn",45);});await settle();
    assert.equal((await vans())[0][2],(one[0][2]+45)%360);
    await undo();await undo();assert.deepEqual(await vans(),one,"two steps, two Undos");
    if(xr)await workspace();
    await press("Delete",true);assert.deepEqual(await vans(),[]);
    await undo();assert.deepEqual(await vans(),one,"Undo brings it back");
    // Two more stand there, and the fourth card says why not.
    await ev(async()=>{const f=window.__forge.theForge(),s=structuredClone(f.blockout.state),[v]=s.vans;s.vans.push({...v,x:v.x-22000},{...v,z:v.z+12000});await f.change(s);});await settle();
    assert.equal((await vans()).length,3);
    await open();await press("Models");await find("truck");await press("Survey van");
    result.said=await ev(()=>window.__forge.theForge().refused.why);
    assert.equal(result.said,"This world holds three vans already. Remove one first.");
    assert.equal(await ev(()=>!!window.__forge.theForge().placing),false);
    await shot("full");
  }
  /** The same Library from the Build tab's tools, for a build with --build-mode as well. At a desk. */
  async function inBuild(){
    const tool=name=>dock.locator('.bm.rack [data-build="'+name+'"]');
    const now=()=>ev(()=>{const f=window.__forge.theForge(),b=f.blockout;return {building:b.building,tool:b.tool,pick:b.pick?.index,copy:b.copy?.copy,placing:!!f.placing,library:!!f.library?.active};});
    const pressed=name=>tool(name).getAttribute("aria-pressed");
    await enter("example=cabin-cuts");
    await dock.locator(".mode-pick").click();await dock.locator('.bm.menu [data-build="Build"]').click();await settle();
    await tool("Select").click();await settle();
    // Further down than in World: Build's own bar stands along the lower edge.
    view=[90,-36];await look();
    const start=await state("models");
    await tool("Library").click();await panel.waitFor();await settle();
    assert.deepEqual([(await now()).library,await pressed("Library"),await pressed("Select")],[true,"true","false"]);
    await shot("open");
    await press("Models");await press(await seat());
    assert.deepEqual(await now(),{building:true,tool:null,pick:undefined,copy:undefined,placing:true,library:false});
    await place([-4.1,0,-1.6]);
    await place([-3.4,0,-1]);
    assert.equal(await state("models"),start+2);
    await shot("in-hand");
    await page.keyboard.press("Escape");await settle();
    assert.deepEqual([(await now()).placing,(await now()).tool,await pressed("Select")],[false,"select","true"],"Select is there again");
    await place([-3.4,.25,-1]);
    assert.equal((await now()).copy,1,"the pressed one is chosen");
    await page.waitForFunction(()=>window.__forge.theForge().handles.visible);
    await shot("chosen");
    await key("Delete").click();await settle();
    assert.equal(await state("models"),start+1);
    await key("Undo").click();await settle();
    assert.equal(await state("models"),start+2);
    // A finish waits for the wall they press.
    await tool("Library").click();await panel.waitFor();
    await press("Materials");await press("Brick");
    assert.equal(await state("skins"),false);
    await place([-4.8,1.2,-1.25]);
    assert.equal(await state("skins"),true);
    await shot("brick");
    result.skins=await ev(()=>window.__forge.theForge().blockout.state.blocks[0].skins.filter(k=>k.tint===0xa45c46).map(k=>[k.on,k.side]));
    assert.equal(result.skins.length,1,"on one wall, and only there");
    // Close by its own button: the tool stays.
    await tool("Wall").click();await settle();
    await tool("Library").click();await panel.waitFor();
    await press("Close Library");
    assert.deepEqual([(await now()).tool,await pressed("Wall")],["wall","true"]);
  }
  if(walk){
    await walk({models,through,press,enter,shot,page,open,settle,place,lower,rows,state,undo,panel});
    assert.deepEqual(result.errors,[]);
    result.passed=true;
  }else if(part==="build"){
    await inBuild();
    assert.deepEqual(result.errors,[]);
    result.passed=true;
  }else if(part==="van"){
    await van();
    assert.deepEqual(result.errors,[]);
    result.passed=true;
  }else if(part==="full"){
    await tooFull();
    assert.deepEqual(result.errors,[]);
    result.passed=true;
  }else if(part==="models"){
    await models();
    assert.deepEqual(result.errors,[]);
    result.passed=true;
  }else{
  await enter("example=cabin-cuts");
  await open();
  const first=await rows();
  // Characters is a section of its own where the build places them.
  const sections=await ev(()=>window.__forge.theForge().cast?.writable?7:6);
  assert.equal(new Set(await ev(()=>window.__forge.theForge().library.page.items.map(c=>c.section))).size,sections,"the first page shows some of each section: "+first);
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
  await through("model","models",async()=>{await press("Models");await pictured();await shot("models");await press(await seat());},floor);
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
  await find("chair");
  const furnished=(await rows()).includes("Spindle chair");
  for(const [word,best] of [["brick","Brick"],["lamp",furnished?"Oil lamp":"Light without a lamp"],["oak","English Oak"]]){
    await find(word);
    found[word]=(await rows()).slice(0,6);
    assert.equal(found[word][0],best);
  }
  // The real lamp comes first where our furniture is on the shelf, and the bare light stands right behind it.
  assert.equal(found.lamp[furnished?1:0],"Light without a lamp");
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
  }
}catch(e){
  result.failure=String(e.stack??e);
  await page?.screenshot({path:file("failure.png")}).catch(()=>{});
  process.exitCode=1;
}finally{
  await browser?.close();clearTimeout(deadline);record();console.log(JSON.stringify(result,null,1));
}
}
