// node trials/forge-ux-fixes.mjs <dist> <out> desk|phone|headset
// No test model, account or build options. The shared guest run also checks
// the graphics failure exit, returning phone and unavailable world save line.
import { guest } from "./forge-ux-fixes-1.mjs";
import { reveal, transform } from "./forge-tools.mjs";
import { releaseRead } from "./lib.mjs";

await guest(async ({page,phone,xr,check,shot,settle,press,drag,state,openWrist})=>{
  const dock=page.getByLabel("Forge workspace",{exact:true});
  const panel=page.getByLabel("Forge inspector",{exact:true});
  const ev=(fn,arg)=>page.evaluate(fn,arg);
  const snap=name=>shot(name,xr);
  const spot=word=>ev(w=>window.__nswpTest.console.sheet?.whereIs(w),word);
  const row=id=>ev(id=>window.__nswpTest.controls.view().sections.find(s=>s.id==="forge")
    ?.items.find(i=>i.id===id)?.label,id);

  // Aim at the drawn button. Move parallel to the captured slider axis in
  // the rig's own meters, so a tilted wrist is as precise as a level one.
  async function trigger(label,mm=0,held){
    for(let i=0;i<16 && !await spot(label);i++){
      const stick=d=>ev(v=>window.__xr.controllers.right.updateAxes("thumbstick",0,v),d);
      await stick(i<8?.6:-.6);await page.waitForTimeout(210);await stick(0);await settle();
    }
    check("Visible on the wrist · "+label,!!await spot(label));
    let previous,stable=0,axis;
    for(let i=0;i<22 && stable<2;i++){
      const point=await ev(({label,mm})=>{
        const con=window.__nswpTest.console;
        let top=con.group,cam;
        while(top.parent)top=top.parent;
        top.traverse(o=>{if(!cam && o.isPerspectiveCamera && o.parent && o.parent!==top)cam=o;});
        const rig=cam.parent,r=window.__xr.controllers.right;
        rig.updateMatrixWorld(true);
        const eye=cam.getWorldPosition(cam.position.clone());
        const at=w=>rig.worldToLocal(eye.clone().set(...con.sheet.whereIs(w)));
        const hand=rig.worldToLocal(eye.clone().add(eye.clone().set(.25,-.25,0)));
        const target=at(label),q=cam.quaternion.clone().setFromUnitVectors(eye.set(0,0,-1),target.clone().sub(hand).normalize());
        r.position.set(...hand.toArray());r.quaternion.set(...q.toArray());
        return {target:target.toArray(),axis:mm?at(label+"@0.75").sub(at(label+"@0.25")).normalize().toArray():null};
      },{label,mm});
      axis=point.axis;
      stable=previous && Math.hypot(...point.target.map((x,j)=>x-previous[j]))<.002?stable+1:0;
      previous=point.target;
      await page.waitForTimeout(130);
    }
    check("Wrist settled · "+label,stable===2);
    await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",1));
    await settle();
    if(mm){
      await ev(({mm,axis})=>{
        const p=window.__xr.controllers.right.position;
        p.set(...[p.x,p.y,p.z].map((v,i)=>v+axis[i]*mm/1000));
      },{mm,axis});
      await settle();await held();
    }
    await releaseRead(page);await settle();
  }

  const button=name=>dock.locator('[data-tool="'+name+'"]:visible').first();
  async function tool(name){
    if(xr)return trigger(name);
    if(!await reveal(dock,name))await press(button(name));
  }
  if(xr){
    await openWrist();
    await ev(()=>{
      const l=window.__xr.controllers.left;
      l.position.set(.17,1.24,-.43);l.quaternion.set(-.270598,-.653281,.270598,.653281);
    });
    await settle();
    if(await row("fg-first-close"))await trigger("Got it");
    check("Tip clears from wrist",!await row("fg-first-close"));
  }
  const root=(await state()).root;
  await tool("Entities");
  const place=panel.locator('[data-id="fg-spawn"]:visible').first();
  check("1 · Entities opens without placing", (await state()).tool!=="spawn");
  check("2 · Place start is a separate choice",xr?await row("fg-spawn")==="Place start":/Place start/.test(await place.innerText()));
  await snap("chooser");
  if(xr)await trigger("Place start");else await press(place);
  const armed=await state();
  check("3 · Entrance is visible before moving",armed.tool==="spawn" && !!armed.entrance);
  await snap("marked");
  await tool(xr && await spot("Pan") ? "Pan" : "Clear");
  check("4 · Cancel keeps the original world",(await state()).root===root && (await state()).tool!=="spawn");

  if(xr){
    if(await spot("World ▾"))await trigger("World ▾");
    await trigger("Studio");
  }else if(await dock.locator(".mode-pick").isVisible()){
    await press(dock.locator(".mode-pick"));
    await press(dock.locator('.bm.menu [data-build="Studio"]'));
  }else if(await button("Studio").isVisible())await press(button("Studio"));
  else{
    await tool("Entities");
    await press(panel.locator('[data-id="fg-tab-studio"]:visible').first());
  }
  await page.waitForFunction(()=>!!window.__forge.theForge().bench?.view);
  await settle();
  const read=()=>ev(()=>{
    const d=window.__forge.theForge().bench.draft;
    return {x:d.part.x,past:d.past.length,model:JSON.stringify(d.model)};
  });
  const start=await read();
  const field=page.locator('input[data-id="fg-studio-adjust-x"]:visible').first();
  if(xr){
    await trigger(await row("fg-wrist-part") ?? "Move & resize ›");
    check("5 · Position X is on Move & resize",await row("fg-studio-adjust-x")==="Position X");
  }else{
    const fold=page.locator('details:not([open])').filter({has:page.locator('input[data-id="fg-studio-adjust-x"]')}).first();
    if(await fold.isVisible())await press(fold.locator("summary").first());
    await field.scrollIntoViewIfNeeded();
    check("5 · X is a number without a track",!await page.locator('[data-id="fg-studio-adjust-x-track"]').count());
  }
  if(!xr)check("A number at rest is drawn once",await field.evaluate(el=>getComputedStyle(el).color)==="rgba(0, 0, 0, 0)");
  await snap("position");
  async function scrub(id,name,by){
    const before=await read();
    const held=async()=>{
      check(name+" preview leaves the model and history alone",JSON.stringify(await read())===JSON.stringify(before));
      await snap(id+"-held");
    };
    if(xr)return trigger(name,by,held);
    const target=page.locator('input[data-id="fg-studio-adjust-'+id+'"]:visible').first();
    await target.scrollIntoViewIfNeeded();
    const b=await target.boundingBox();
    await drag(b.x+b.width/2,b.y+b.height/2,by,0,held);
  }
  await scrub("x","Position X",-12);
  const moved=await read();
  check("6 · Twelve steps move X by −12 mm",moved.x===start.x-12);
  check("7 · One drag adds one Undo",moved.past===start.past+1);
  async function history(name){
    // A phone's Studio sheet covers the tools, and has the two at its foot.
    const way=phone?panel.locator('footer [data-id="forge-'+name.toLowerCase()+'"]:visible'):button(name);
    const words=xr?await row("arm-"+name.toLowerCase()):await way.getAttribute("title");
    check("8 · "+name+" identifies the model",words===name+" model edit");
    // The wrist's button keeps its name too, whatever the last edit was.
    if(xr)await trigger(name);else await press(way);
  }
  await history("Undo");
  check("9 · Undo restores the whole model",(await read()).model===start.model);
  await snap("restored");
  await history("Redo");
  check("10 · Redo restores exactly that move",(await read()).model===moved.model);
  await snap("redone");
  await history("Undo");
  if(!xr){
    await press(field);
    check("A tap opens exact entry",await field.evaluate(el=>el.matches(":focus")));
    await field.fill(String(start.x+15));
    await field.press("Escape");await settle();
    check("Escape cancels typed motion and stays in Studio",(await read()).model===start.model && await field.isVisible());
    if(!phone){
      await page.keyboard.down("Shift");
      try { await scrub("x","Position X",-30); } finally { await page.keyboard.up("Shift"); }
      check("Shift moves one millimeter per ten pixels",(await read()).x===start.x-3);
      await history("Undo");
    }
  }
  if(phone||xr)await scrub("uniform","Scale by",10);
  else{
    // The Studio at a desk has no row for it: one takes Scale, beside the axes, and pulls the cube on the model.
    check("Scale by is left to the model's own cube",!await page.locator('[data-id="fg-studio-adjust-uniform"]:visible').count());
    await transform(page,dock,"scale");await settle();
    const [from,to]=await ev(()=>{
      const f=window.__forge.theForge(),h=f.handles,s=h.source,b=f.renderer.domElement.getBoundingClientRect();
      return [.84,1.2].map(k=>{
        const v=s.parent.localToWorld(s.center.clone().addScaledVector(h.directions.size,h.span*k)).project(f.camera);
        return [b.left+(v.x+1)*b.width/2,b.top+(1-v.y)*b.height/2];
      });
    });
    const before=await read();
    await drag(from[0],from[1],to[0]-from[0],to[1]-from[1],async()=>{
      check("The cube is held",await ev(()=>window.__forge.theForge().handles.dragging));
      check("Scale preview leaves the model and history alone",JSON.stringify(await read())===JSON.stringify(before));
      await snap("uniform-held");
    });
  }
  const scaled=await read();
  check("Relative scaling makes one edit",scaled.past===start.past+1 && scaled.model!==start.model);
  await snap("scaled");
  await history("Undo");
  check("Undo reverses the entire scaling gesture",(await read()).model===start.model);
});
