// People and animals put into a level, as a person does it: chosen from the pictures, put down, dragged, turned with the ring, told what to
// do, deleted, and each of it taken back with one Undo. Then walked beside in Explore, and opened again.
//   node trials/forge-cast.mjs <dist built with --cast> <out> desk|phone|headset [library]
// With "library" (a build with --library too): found in the Library instead, turned in hand, made larger, and copied.
// The mouse, a finger or the made-up headset's hand does the pressing. Nothing is published, and every other host is refused.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve,join } from "node:path";
import { chromium } from "playwright-core";
import { SEALED,GRAPHICS } from "./lib.mjs";
import { origin,headset,serveForge } from "./forge-seat-page.mjs";

const [folder,pictures,mode,part]=process.argv.slice(2);
assert(folder&&pictures&&["desk","phone","headset"].includes(mode),"Give dist, out and desk, phone or headset");
const dist=resolve(folder),out=resolve(pictures),xr=mode==="headset",phone=mode==="phone";
mkdirSync(out,{recursive:true});
const label=mode+(part?"-"+part:"");
const report={mode,part,ok:false,errors:[],shots:[],stages:{},started:Date.now()};
const write=()=>writeFileSync(join(out,label+"-results.json"),JSON.stringify({...report,ms:Date.now()-report.started},null,2));
const timer=setTimeout(()=>{report.errors.push("Time limit");write();process.exit(2);},300000);
let browser,page;
try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",isMobile:phone,hasTouch:phone,viewport:phone?{width:390,height:844}:{width:1500,height:930}});
  await ctx.routeWebSocket(/^wss?:\/\//,socket=>socket.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,dist);
  page=await ctx.newPage();
  page.setDefaultTimeout(12000);
  const touch=phone?await ctx.newCDPSession(page):null;
  page.on("pageerror",e=>report.errors.push(e.message));
  page.on("console",m=>{
    if(m.type()==="error"||/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))
      report.errors.push(m.text().slice(0,600));
  });
  const ev=(fn,arg)=>page.evaluate(fn,arg);
  const until=(fn,arg,timeout=12000)=>page.waitForFunction(fn,arg,{timeout});
  const frames=async(n=2)=>{
    const before=await ev(()=>window.__nswpTest.framesDrawn());
    await until(last=>window.__nswpTest.framesDrawn()>=last,before+n);
  };
  const ready=()=>until(()=>{
    const f=window.__forge?.theForge?.();
    return window.__nswpTest?.state["forge-ready"]&&f?.ready&&!f.switching&&!f.transitioning&&!!f.camera;
  },null,36000);
  const state=()=>ev(()=>window.__forge.theForge().cast.stats());
  const shot=async name=>{
    await frames();
    const path=join(out,label+"-"+name+".png");
    report.stages[name]=await state();
    await page.screenshot({path});report.shots.push(path);write();
  };
  const toolbar=page.getByLabel("Forge workspace",{exact:true});
  const panel=page.getByLabel("Forge inspector",{exact:true});
  const wrist=async id=>{
    await until(id=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id===id)),id);
    assert(await ev(id=>window.__nswpTest.controls.run(id),id),id);
  };
  const hit=async spot=>{if(phone)await spot.tap();else await spot.click();await frames();};
  const key=async name=>{
    if(xr)await wrist("arm-"+name.toLowerCase());
    else await hit(toolbar.locator('[data-tool="'+name+'"]'));
    await frames();
  };
  // On a phone the panel lies over the map. A press on the character opens it.
  const act=async suffix=>{
    const id="fg-cast-"+suffix;
    if(xr)await wrist(id);
    else{
      if(phone&&!await panel.isVisible())await tapDog();
      await hit(panel.locator('button[data-id="'+id+'"]'));
      if(phone&&await panel.isVisible())await hit(panel.getByRole("button",{name:/^(Done|Close)/}).first());
    }
    await frames();
  };
  const count=async n=>until(n=>{
    const f=window.__forge.theForge(),s=f.cast.stats();
    return f.ready&&!f.switching&&s.characters.length===n&&(s.count??0)===n&&
      (!n||s.members.every(m=>!m.hidden&&!m.planning));
  },n,22000);
  async function arm(up){
    if(!xr)return;
    await ev(up=>{
      const t=window.__nswpTest,l=window.__xr.controllers.left;
      if(up){
        l.position.set(.17,1.24,-.43);
        l.quaternion.set(-.270598,-.653281,.270598,.653281);
        if(!t.console.section)t.controls.signal("show:forge");
      }else{
        l.position.set(-.36,.75,-.15);l.quaternion.set(0,0,0,1);
      }
    },up);
    await frames(4);
  }
  // Every place is asked for in the picture as it is now. The headset's hand is placed from the camera that has a parent: the scene's
  // first camera, and the kit's head, stand beside it by half the distance of the eyes.
  const spot=(x,z,h=0)=>ev(({x,z,h})=>{
    const f=window.__forge.theForge();
    return f.group.localToWorld(f.group.position.clone().set(x,f.recipe().terrain.baseMm/1000+h,z)).toArray();
  },{x,z,h});
  let finger,down=false;
  async function aim(world){
    const pixel=await ev(({world,xr})=>{
      const f=window.__forge.theForge();
      if(!xr){
        const p=f.group.position.clone().set(...world).project(f.camera),r=f.renderer.domElement.getBoundingClientRect();
        return [r.x+(1+p.x)*r.width/2,r.y+(1-p.y)*r.height/2];
      }
      let root=f.group,camera;
      while(root.parent)root=root.parent;
      root.traverse(o=>{if(!camera&&o.isPerspectiveCamera&&o.parent&&o.parent!==root)camera=o;});
      const rig=camera.parent,h=window.__xr.controllers.right;
      rig.updateMatrixWorld(true);
      const from=rig.worldToLocal(camera.getWorldPosition(camera.position.clone()).add(camera.position.clone().set(.15,-.25,-.24).applyQuaternion(camera.getWorldQuaternion(camera.quaternion.clone()))));
      const dir=rig.worldToLocal(from.clone().set(...world)).sub(from).normalize();
      const q=camera.quaternion.clone().setFromUnitVectors(dir.clone().set(0,0,-1),dir);
      h.position.set(from.x,from.y,from.z);h.quaternion.set(q.x,q.y,q.z,q.w);
    },{world,xr});
    if(phone){
      finger=pixel;
      if(down)await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:pixel[0],y:pixel[1]}]});
    }else if(pixel)await page.mouse.move(...pixel,{steps:3});
    await frames(3);
  }
  const point=async(x,z)=>aim(await spot(x,z));
  const press=async on=>{
    if(xr)await ev(v=>window.__xr.controllers.right.updateButtonValue("trigger",v),Number(on));
    else if(phone)await touch.send("Input.dispatchTouchEvent",{type:on?"touchStart":"touchEnd",touchPoints:on?[{x:finger[0],y:finger[1]}]:[]});
    else if(on)await page.mouse.down();else await page.mouse.up();
    down=on;
    await frames(3);
  };
  // Aim at the actual painted workspace after it settles over the wrist.
  // A missing or clipped target must fail here, even if its action exists.
  async function wristRay(label){
    await until(label=>!!window.__nswpTest.console.sheet?.whereIs(label),label);
    let previous,stable=0;
    for(let n=0;n<24&&stable<2;n++){
      const spot=await ev(label=>{
        const con=window.__nswpTest.console,at=con.sheet.whereIs(label);
        if(!at)return null;
        let root=con.group,camera;
        while(root.parent)root=root.parent;
        root.traverse(o=>{if(!camera&&o.isPerspectiveCamera&&o.parent&&o.parent!==root)camera=o;});
        const rig=camera.parent,right=window.__xr.controllers.right;
        rig.updateMatrixWorld(true);
        const eye=camera.getWorldPosition(camera.position.clone());
        const hand=rig.worldToLocal(eye.clone().set(eye.x+.2,eye.y-.2,eye.z-.1));
        const dir=rig.worldToLocal(eye.clone().set(...at)).sub(hand).normalize();
        const q=camera.quaternion.clone().setFromUnitVectors(eye.set(0,0,-1),dir);
        right.position.set(hand.x,hand.y,hand.z);
        right.quaternion.set(q.x,q.y,q.z,q.w);
        return at;
      },label);
      assert(spot,"Missing wrist target "+label);
      stable=previous&&Math.hypot(...spot.map((v,i)=>v-previous[i]))<.002?stable+1:0;
      previous=spot;
      await frames(3);
    }
    assert(stable===2,"Wrist still moving at "+label);
    await press(true);await press(false);
  }
  async function drag(from,to,preview=false){
    await arm(false);
    await point(...from);
    if(preview&&!phone){
      await until(()=>!!window.__forge.theForge().cast.stats().preview);
      const at=(await state()).preview;
      assert(Math.hypot(at.x/1000-from[0],at.z/1000-from[1])<.35,"the hand points where it is meant to: "+JSON.stringify(at));
      await shot("preview");
    }
    await press(true);
    await until(()=>window.__forge.theForge().cast.dragging);
    await point(...to);
    if(preview)await shot("turning");
    await press(false);
    await until(()=>!window.__forge.theForge().cast.dragging);
    await ready();
    await arm(true);
  }
  /** Where a character is now, in the middle of its body. */
  const body=async i=>{const s=await state(),m=s.members[i];return [m.x,m.z];};
  async function tapDog(){
    await point(...await body(0));await press(true);await press(false);
    await panel.waitFor({state:"visible"});
  }
  /** The Forge's own ring around what is chosen, taken in front and pulled a quarter of the way round. */
  async function turnIt(){
    if(!xr)await hit(page.locator('[data-grip="rotate"]'));
    await arm(false);
    const at=a=>ev(a=>{
      const f=window.__forge.theForge(),h=f.handles,s=h.root.children[0].scale.x*1.22;
      const up=f.group.position.clone().copy(h.root.position);up.x+=s*Math.cos(a);up.z+=s*Math.sin(a);
      return f.group.localToWorld(up).toArray();
    },a);
    await until(()=>window.__forge.theForge().handles.visible);
    await aim(await at(Math.PI/4));await press(true);
    await until(()=>window.__forge.theForge().handles.dragging);
    for(const a of [.1,-.3,-Math.PI/4])await aim(await at(a));
    await shot("ring-turns");
    await press(false);
    await until(()=>!window.__forge.theForge().handles.dragging);
    await ready();await arm(true);
  }
  await page.goto(origin+"/");
  await ready();
  assert(await ev(()=>window.__forge.theForge().cast?.writable),"Use a --cast build");
  if(xr){
    await ev(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
    await until(()=>window.__nswpTest.state.xr==="presenting");
    await frames(6);
    await arm(true);
  }else{
    const start=page.getByRole("button",{name:/^(Start creating|Continue on mobile)$/});
    await page.waitForTimeout(1300);
    if(await start.isVisible())await start.click();
  }
  await ev(()=>{const c=window.__forge.theForge().kit.controls,say=c.say.bind(c);window.__said=[];c.say=s=>{window.__said.push(String(s));return say(s);};});
  const everybody=()=>until(()=>{const l=window.__forge.theForge().library;return l?.active&&l.people.length&&l.people.every(p=>!p||p.drawn);},null,25000);
  async function fromLibrary(){
    const shelf=page.getByLabel("Forge Library",{exact:true}),card=who=>shelf.locator('[data-card="character-'+who+'"]').first();
    await key("Library");
    await everybody();await shot("front");
    if(xr)await wristRay("Characters");else await hit(shelf.getByRole("button",{name:"Characters",exact:true}));
    await everybody();await shot("characters");
    assert.equal(await ev(()=>window.__forge.theForge().library.page.total),9);
    if(xr)await wristRay("Villager");else await hit(card("villager"));
    await until(()=>window.__forge.theForge().cast.stats().ready);
    assert.equal(await ev(()=>window.__forge.theForge().library.active),false,"the Library makes room");
    await arm(false);await point(-3,1);
    if(!phone)await until(()=>!!window.__forge.theForge().cast.stats().preview);
    await shot("in-hand");
    if(!phone&&!xr){
      const was=(await state()).preview.turn;
      await page.keyboard.press("r");await frames();
      assert.equal((await state()).preview.turn,(was+15)%360,"R turns whoever is in hand");
      await page.keyboard.press("Shift+R");
    }
    await press(true);await press(false);await count(1);await ready();await arm(true);
    const first=(await state()).characters[0];
    assert.equal(first.who,"villager");
    assert(Math.hypot(first.x/1000+3,first.z/1000-1)<.35,"it stands where it was put");
    if(!xr)await until(id=>window.__forge.theForge().cast.stats().pins.includes(id),first.id);
    await shot("placed");
    const choices=async()=>{if(phone&&!await panel.isVisible())await tapDog();};
    await choices();await shot("choices");
    await act("mode-stay");await until(()=>window.__forge.theForge().recipe().studio.cast[0].mode==="stay");
    // Larger, by its slider.
    if(xr)assert(await ev(()=>window.__nswpTest.controls.run("fg-cast-size","20")));
    else{await choices();await panel.locator('input[type=range][data-id="fg-cast-size"]').evaluate(i=>{i.value="20";i.dispatchEvent(new Event("input",{bubbles:true}));i.dispatchEvent(new Event("change",{bubbles:true}));});}
    await until(()=>window.__forge.theForge().recipe().studio.cast[0].size===150);await ready();await count(1);
    await shot("larger");
    await act("copy");
    await drag([2,2],[2,2]);await count(2);
    const [one,two]=(await state()).characters;
    assert.deepEqual([two.who,two.size,two.mode],[one.who,150,"stay"],"a copy is like the first");
    await shot("copied");
    await key("Undo");await count(1);await key("Undo");await count(1);
    assert.equal((await state()).characters[0].size,100);
    await key("Redo");await key("Redo");await count(2);
    await shot("end");
  }
  if(part==="library"){
    await fromLibrary();
    assert.deepEqual(report.errors,[]);
    report.ok=true;
  }else{
  await key("Characters");
  await until(()=>!!window.__forge.theForge().cast.stats().pictures,null,25000);
  await page.waitForTimeout(600);
  await shot("shelf");
  if(xr)await wristRay("Dog");
  else await hit(panel.locator('button[data-id="fg-cast-character-moving-dog"]'));
  if(phone)assert(!await panel.isVisible(),"the panel makes room for the map");
  await until(()=>window.__forge.theForge().cast.stats().ready);
  await drag([-4,0],[-1,0],true);
  await count(1);
  const placed=(await state()).characters[0];
  assert.equal(placed.who,"dog");assert.equal(placed.mode,"roam");
  assert(Math.hypot(placed.x/1000+4,placed.z/1000)<.35,"it stands where it was put");
  assert(Math.abs(placed.turn-90)<15,"drag faces right");
  await shot("walking");
  await key("Undo");await count(0);
  await key("Redo");await count(1);
  assert.deepEqual((await state()).characters,[placed]);
  // Farther: its ring, where it lies on the ground.
  await arm(false);await point(...await body(0));await press(true);await press(false);await arm(true);
  if(phone)await hit(panel.getByRole("button",{name:/^(Done|Close)/}).first());
  const home=[placed.x/1000,placed.z/1000];
  // On its far left, where no arrow lies over it, while the dog is on the right: over the map its pin would be pressed instead.
  const along=m=>[home[0]-m,home[1]];
  await until(x=>window.__forge.theForge().cast.stats().members[0].x>x+1.2,home[0],40000);
  await drag(along(3),along(5));
  await count(1);
  assert((await state()).characters[0].ring>4100,"the ring is wider");
  await shot("wider");
  await key("Undo");await count(1);
  assert.equal((await state()).characters[0].ring,3000,"one Undo takes the ring back");
  await key("Redo");await count(1);
  const tell=async mode=>{
    if(xr&&mode==="stay")await wristRay("Stays here");
    else await act("mode-"+mode);
    await until(m=>window.__forge.theForge().recipe().studio.cast[0].mode===m,mode);await count(1);
  };
  await arm(false);await point(...await body(0));await press(true);await press(false);await arm(true);
  if(phone)await hit(panel.getByRole("button",{name:/^(Done|Close)/}).first());
  await tell("stay");
  const before=(await state()).characters[0],at=await body(0);
  await drag(at,[at[0]-1,at[1]-3]);await count(1);
  const moved=(await state()).characters[0];
  assert(Math.hypot(moved.x/1000-before.x/1000+1,moved.z/1000-before.z/1000+3)<.5,"a drag moves it: "+JSON.stringify([before,moved]));
  await shot("moved");
  await key("Undo");await count(1);assert.deepEqual((await state()).characters[0],before);
  await key("Redo");await count(1);
  await turnIt();await count(1);
  const turned=(await state()).characters[0];
  assert(Math.abs(Math.abs(turned.turn-moved.turn)-90)<=15,"the ring turns it: "+moved.turn+" to "+turned.turn);
  await key("Undo");await count(1);assert.deepEqual((await state()).characters[0],moved);
  await key("Redo");await count(1);
  await tell("follow");
  // A second one, deleted with the Forge's own Delete and brought back.
  if(xr)await wrist("fg-cast-back");
  else if(!phone)await act("back");
  else{await tapDog();await hit(panel.locator('button[data-id="fg-cast-back"]'));}
  await shot("in-this-world");
  if(xr)await wrist("fg-cast-character-standing-mara");
  else await hit(panel.locator('button[data-id="fg-cast-character-standing-mara"]'));
  await until(()=>window.__forge.theForge().cast.stats().ready);
  await drag([3,-1],[3,1]);
  await count(2);
  assert.equal((await state()).characters[1].mode,"stay");
  await key("Delete");await count(1);
  await key("Undo");await count(2);
  const saved=(await state()).characters;
  assert.equal(saved[0].mode,"follow");
  // With Select in hand, a press on one opens its choices.
  await key("Select");
  assert.equal((await state()).active,false);
  await arm(false);await point(...await body(1));await press(true);await press(false);await arm(true);
  assert.deepEqual([(await state()).active,(await state()).selected],[true,saved[1].id],"Select takes a character");
  await until(()=>window.__forge.theForge().displayed.saved);
  if(phone&&await panel.isVisible()){await shot("choices");await hit(panel.getByRole("button",{name:/^(Done|Close)/}).first());}
  await shot("two");
  await key("Explore");
  await until(()=>{const f=window.__forge.theForge();return f.playing&&!f.view.active&&!f.transitioning;});
  await until(()=>{
    const s=window.__forge.theForge().cast.stats(),dog=s.members[0],a=s.characters[0];
    return Math.hypot(dog.x-a.x/1000,dog.z-a.z/1000)>.5;
  });
  await shot("following");
  if(xr)await ev(()=>window.__forge.theForge().renderer.xr.getSession().end());
  await page.goto(origin+"/?resume=1");
  await ready();await count(2);
  assert.deepEqual((await state()).characters,saved);
  assert.equal(await ev(id=>window.__forge.theForge().cast.followed(id),saved[0].id),false);
  const dog=(await state()).members[0];
  assert(Math.hypot(dog.x-saved[0].x/1000,dog.z-saved[0].z/1000)<.01);
  await shot("returned");
  assert.deepEqual(report.errors,[]);
  report.ok=true;
  }
}catch(e){
  report.errors.push(String(e));
  if(page&&!page.isClosed()){
    await page.screenshot({path:join(out,label+"-failure.png"),timeout:4000}).catch(()=>{});
    report.says=await page.evaluate(()=>window.__said).catch(()=>null);
    report.last=await page.evaluate(()=>window.__forge?.theForge?.()?.cast?.stats()).catch(()=>null);
  }
  throw e;
}finally{
  write();await browser?.close();clearTimeout(timer);
}
