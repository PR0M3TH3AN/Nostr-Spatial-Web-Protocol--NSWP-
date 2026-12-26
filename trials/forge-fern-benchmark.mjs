// Use the sealed Forge trial and the same built scene for both settings.
// This is desktop throughput. It does not simulate a Quest refresh rate.
export async function compareFern(h,check,rounds=4){
  const {ev,frames,shot}=h;
  const root=(await h.forge()).root;
  const rows=[];
  const where=await ev(()=>window.__nswpTest.where());
  console.log("Fern start",JSON.stringify(where),root);
  const views=["falls","woods","turn"];
  const face=async view=>ev(v=>window.__nswpTest.face(v==="falls"?0:v==="woods"?80:-65,-5),view);
  // Settle all designs, shader variants and neighbouring views before measuring.
  let current=true;
  async function toggle(on){
    if(current===on)return;
    const ok=await ev(()=>window.__nswpTest.controls.run("fg-access-middle-plants"));
    if(!ok)throw Error("Cannot toggle mid-range detail");
    current=on;
    await frames(8);
  }
  for(const on of [false,true]){
    await toggle(on);
    for(const view of views){await face(view);await frames(15);}
  }
  for(let round=0;round<rounds;round++){
    for(const view of views){
      for(const on of (round%2?[true,false,false,true]:[false,true,true,false])){
        await toggle(on);
        await face(view);
        await frames(14);
        const sample=await ev(view=>new Promise(resolve=>{
          let scene=window.__nswpTest.console.group;
          while(scene.parent)scene=scene.parent;
          // Limit the driver queue in uncapped Chrome. Block on one pixel
          // per four frames, outside Forge itself. Compare completed batches,
          // including the same synchronization overhead in both settings.
          const pixel=new Uint8Array(4);
          const prior=scene.onAfterRender,gaps=[],calls=[],tris=[],mid=[],near=[],cards=[];
          // ViewInstances restores .count after each colour draw, so capture
          // the culled count during the draw. A turn can add new batches.
          const hooks=new Map(),seen=[0,0,0];
          const watch=()=>scene.traverse(o=>{
            if(!/^forge-(tree|plant)[A-Z]$/.test(o.name)||hooks.has(o))return;
            const before=o.onBeforeRender;
            hooks.set(o,before);
            o.onBeforeRender=function(...args){
              before.apply(this,args);
              if(!args[0].getRenderTarget())seen[this.userData.detail]+=this.count;
            };
          });
          watch();
          const q=(xs,p)=>+xs.sort((a,b)=>a-b)[Math.ceil(p*xs.length)-1].toFixed(3);
          let start,last,width,height,n=-1;
          scene.onAfterRender=function(...args){
            prior.apply(this,args);
            const r=args[0];if(r.getRenderTarget())return;
            if(++n%4===0){
              const gl=r.getContext();
              gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
              if(!n){seen.fill(0);start=last=performance.now();width=r.domElement.width;height=r.domElement.height;return;}
              const t=performance.now();
              gaps.push((t-last)/4);last=t;
            }
            calls.push(r.info.render.calls);tris.push(r.info.render.triangles);
            near.push(seen[2]);mid.push(seen[1]);cards.push(seen[0]);seen.fill(0);
            if(view==="turn"){
              // Fixed sequence of poses in both runs, independent of GPU speed.
              if(n<360){if(n%12===0)watch();window.__nswpTest.face(-65+130*(1-Math.abs(n/180-1)),-5);return;}
            }else if(last-start<2100)return;
            scene.onAfterRender=prior;
            for(const [o,before] of hooks)o.onBeforeRender=before;
            resolve({width,height,frames:n,ms:+(last-start).toFixed(2),fps:+(1000*n/(last-start)).toFixed(2),
              p50:q(gaps,.5),p95:q(gaps,.95),p99:q(gaps,.99),peak:q(gaps,1),draws:q(calls,.5),triangles:q(tris,.5),
              near:q(near,.5),middle:q(mid,.5),cards:q(cards,.5),midMax:q(mid,1)});
          };
        }),view);
        const row={round,on,view,...sample};
        console.log("Fern sample",JSON.stringify(row));rows.push(row);
        if(!round && (rows.length-1)%4<2 && view!=="turn")await shot("fern-"+view+"-"+(on?"on":"off"));
      }
    }
  }
  await toggle(true);
  check("Same resolution and frame samples",rows.length===rounds*12 && rows.every(r=>r.width===rows[0].width&&r.height===rows[0].height&&r.frames>10&&r.triangles>0),rows.length);
  check("Only the enabled runs use middle geometry",rows.every(r=>r.on?r.midMax>0:r.midMax===0),rows.map(r=>r.midMax));
  check("Same world and spawn after comparison",root===(await h.forge()).root && JSON.stringify(where)===JSON.stringify(await ev(()=>window.__nswpTest.where())),root);
}
