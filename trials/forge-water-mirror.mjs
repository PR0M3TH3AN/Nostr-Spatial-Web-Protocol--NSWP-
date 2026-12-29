// node trials/forge-water-mirror.mjs <dist> <out> desk|headset [lakes|sea]
// Local files only, at the Forge's own origin. Not for a build with --water-mirror=off.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";

const [site,folder,device,part="lakes"]=process.argv.slice(2);
if(site==="--cpu"){selfTest();process.exit(0);}
if(!site||!folder||!["desk","headset"].includes(device)||!["sea","lakes","inland"].includes(part))
  throw Error("node trials/forge-water-mirror.mjs <dist> <out> desk|headset [lakes|sea]");
// Keep the older material, wet film, tree edit and cube-size diagnostics
// available on request. The water runs each load a single world once.
const audit=part!=="sea"&&process.env.FORGE_MIRROR_AUDIT==="1";
const out=resolve(folder),xr=device==="headset",start=Date.now();
const results={device,part,audit,stereo:xr,shots:[],motion:[],timing:[],contacts:[],errors:[],checks:[]};
await mkdir(out,{recursive:true});
const save=()=>writeFile(join(out,device+"-mirror-"+part+(audit?"-audit":"")+".json"),JSON.stringify({...results,ms:Date.now()-start},null,2)+"\n");
const poses=[];
for(const [place,x,z,target] of [
  ["pond",-14,21.4,[-14,4.3,9.5]],["river",14.9,22,[15,4.38,13]],
  ["lake",-15.3,-2.8,[-16,4.15,-23]],["road",14.3,-10.1,[14,4.53,-19.6]],
])for(const [name,dx,h] of [["standing",0,1.62],["crouched",0,.76],["along",3,1.62]])
  poses.push({place,name,from:[x+dx,4+h,z],target});

poses.splice(3,0,
  {place:"finishes",name:"row",from:[-14,5.53,17.7],target:[-14,5.4,24.35]},
  {place:"finishes",name:"metal",from:[-6.4,5.55,20.2],target:[-8.15,5.55,24.35]},
  {place:"finishes",name:"glass",from:[-22,5.55,21.1],target:[-19.85,5.55,24.35]});

function instruments(host=window.bankTest){
  host.turn=i=>[false,true,true,false,true,false,false,true][i%8];
  // Find the strongest sustained row reversal below the bridge. One
  // sharp rail is not a band. Report the row for full-size inspection.
  host.stripes=(rgba,width,[left,top,w,h])=>{
    const x0=Math.round(left+.15*w),x1=Math.round(left+.65*w);
    const stride=4*width,n=24,rows=[];
    let peak=0,row=null,sum=0;
    for(let y=Math.round(top+.56*h);y<top+.92*h;y++){
      let total=0;
      for(let x=x0;x<x1;x++){
        const i=4*(y*width+x)+1;
        total+=Math.abs(2*rgba[i]-rgba[i-stride]-rgba[i+stride]);
      }
      rows.push(total/(x1-x0));
      sum+=rows.at(-1);
      if(rows.length>n)sum-=rows[rows.length-n-1];
      if(rows.length>=n&&sum>peak){peak=sum;row=y-n+1;}
    }
    return {row,rows:n,meanSecondDifference:peak/n};
  };
  // A projection locates the search area. The actual upright and its
  // lower edge come from the two images, separately for each eye.
  host.contact=({on,off,width,height,left,right,x,y,span})=>{
    const red=(a,k)=>a[k]-.5*(a[k+1]+a[k+2]);
    const median=a=>a.sort((u,v)=>u-v)[a.length>>1]??0;
    const range=Math.ceil(Math.max(6*span,48)),runs=[];
    const u0=Math.max(left,Math.floor(x-range)),u1=Math.min(right,Math.ceil(x+range));
    const v0=Math.max(0,Math.floor(y-range*1.7)),v1=Math.min(height,Math.ceil(y+range));
    let prior=[];
    // Prefer a tall continuous red column near the projection. An isolated
    // red pixel, a reflected streak or a low patch of shore cannot anchor it.
    for(let v=v0;v<v1;v++){
      const row=[];
      let start;
      for(let u=u0;u<=u1;u++){
        const k=4*(width*v+u);
        // Ochre soil joins the lower rows of the red post in both
        // pictures. Require the post's saturation, not just warm red.
        if(u<u1&&Math.min(red(on,k),red(off,k))>Math.max(18,.52*off[k])&&off[k+1]<.55*off[k]){
          start??=u;continue;
        }
        if(start===undefined)continue;
        const size=u-start,c=(start+u)*.5;
        start=undefined;
        if(size<Math.max(3,.7*span)||size>4*span)continue;
        const track=prior.find(a=>Math.abs(a.at(-1).x-c)<Math.max(2,.3*size))??[];
        if(!track.length)runs.push(track);
        track.push({x:c,row:v,width:size});
        row.push(track);
      }
      prior=row;
    }
    const score=r=>r.length-.5*Math.abs(r.at(-1).x-x)-.22*Math.abs(r.at(-1).row-y);
    const body=runs.filter(a=>a.length>=Math.max(6,span)).sort((a,b)=>score(b)-score(a))[0];
    const base={x,y,span,post:null,image:null,gap:null,missPx:null};
    if(!body)return {...base,reason:"upright missing",search:[u0,v0,u1,v1]};
    const widthPx=median(body.map(a=>a.width));
    const bottom=body.findLast(a=>a.width>=.62*widthPx);
    const lower=body.filter(a=>a.row<=bottom.row).slice(-4);
    const post={x:median(lower.map(a=>a.x)),row:bottom.row,width:median(lower.map(a=>a.width))};
    const diagnostic=[],images=[];
    const radius=post.width*.5;
    // Near the surface the paint turns pink. Follow only a continuous
    // red silhouette common to both frames, bounded by non-red flanks.
    // Ochre has a large green-blue difference, unlike the wet paint.
    const pink=(a,k)=>a[k]-a[k+1]>Math.max(18,2*Math.abs(a[k+1]-a[k+2]));
    for(let v=post.row+1;v<height;v++){
      let core=0,flanks=0;
      for(let u=Math.max(left,Math.floor(post.x-1.6*radius));u<Math.min(right,post.x+1.6*radius);u++){
        const k=4*(width*v+u),d=Math.abs(u+.5-post.x)/radius;
        if(!pink(on,k)||!pink(off,k)||Math.abs(red(on,k)-red(off,k))>4)continue;
        if(d<.8)core++;
        if(d>1.2)flanks++;
      }
      if(core<.6*post.width||flanks>.1*post.width)break;
      post.row=v;
    }
    for(let v=post.row+1;v<Math.min(height,post.row+Math.max(20,post.width+8));v++){
      const line=[];
      for(let u=Math.max(left,Math.floor(post.x-2.7*radius));u<Math.min(right,post.x+2.7*radius);u++){
        const k=4*(width*v+u);
        line.push({u,d:Math.abs(u+.5-post.x)/radius,gain:red(on,k)-red(off,k),paint:pink(on,k)});
      }
      // Remove the change on the neighbouring water before measuring
      // the post. This works even for red seen through a strong blue tint.
      const bg=median(line.filter(t=>t.d>1.7).map(t=>t.gain));
      const center=line.filter(t=>t.d<.65);
      const peak=median(center.map(t=>t.gain))-bg;
      // When the paint is visible in its own color, exclude adjacent
      // foliage. Retain gain alone through a strong water tint.
      const painted=center.filter(t=>t.paint).length>center.length*.5;
      const threshold=Math.max(5,.42*peak);
      let first,best;
      // Measure complete runs. A prefix of the shore or a side
      // highlight without a centre is not an image of this upright.
      for(let j=0;j<=line.length;j++){
        const t=line[j];
        if(t&&(!painted||t.paint)&&t.gain>=3&&t.gain-bg>=threshold){first??=t.u;continue;}
        if(first===undefined)continue;
        const w=line[j-1].u-first+1,c=first+w*.5;
        if(peak>=5&&w>=Math.max(2,.32*post.width)&&w<=1.65*post.width&&Math.abs(c-post.x)<1.6*radius&&(!best||w>best.width))
          best={x:c,row:v,width:w};
        first=undefined;
      }
      images.push(best);
      diagnostic.push([v,Math.round(bg),Math.round(peak),best?.x??null,best?.width??0]);
    }
    const image=images.find((a,j)=>a&&images[j+1]&&Math.abs(a.x-images[j+1].x)<=radius);
    if(!image)return {...base,post,diagnostic,reason:"reflection missing"};
    const gap=image.row-post.row-1,offset=image.x-post.x;
    return {x,y,span,post,image,gap,offset,missPx:Math.hypot(offset,gap),diagnostic:diagnostic.slice(0,gap+4)};
  };

}

function summarize(data){
  const {records,receiver,eyes,disjoint,plane}=data;
  const median=(a,q=.5)=>{
    if(!a.length)return null;
    const b=[...a].sort((a,b)=>a-b),k=q*(a.length-1);
    return b[Math.floor(k)]+(k%1)*(b[Math.ceil(k)]-b[Math.floor(k)]);
  };
  const spread=a=>a.length?median(a,.75)-median(a,.25):null;
  let missing=false;
  for(const row of records){
    const parts=row.parts;
    const captured=parts.filter(p=>p.kind==="camera").length;
    const count=new Set(parts.filter(p=>p.kind===receiver).map(p=>p.eye)).size;
    if((receiver==="rain"?!parts.some(p=>p.kind==="scene"):count!==eyes)||captured!==Number(plane&&row.on))missing=true;
    const sum=key=>parts.length&&parts.every(p=>Number.isFinite(p[key]))?parts.reduce((a,p)=>a+p[key],0):null;
    row.cpuMs=sum("cpuMs");row.gpuMs=disjoint?null:sum("gpuMs");
  }
  const summary=on=>{
    const a=records.filter(q=>q.on===on);
    const values=key=>a.map(r=>r[key]).filter(Number.isFinite);
    const gpu=values("gpuMs"),cpu=values("cpuMs");
    return {calls:median(values("calls")),planeCalls:median(values("planeCalls")),triangles:median(values("triangles")),
      gpuMs:median(gpu),gpuIqr:spread(gpu),cpuMs:median(cpu),cpuIqr:spread(cpu),samples:gpu.length};
  };
  const on=summary(true),off=summary(false);
  const valid=!missing&&!disjoint&&on.samples===40&&off.samples===40;
  const differences=[];
  if(valid)for(let i=0;i<80;i+=4){
    const block=records.slice(i,i+4);
    differences.push(block.reduce((s,t)=>s+(t.on?1:-1)*t.gpuMs,0)/2);
  }
  const difference=median(differences),uncertainty=spread(differences);
  const certain=valid&&Math.abs(difference)>=uncertainty;
  const reason=missing?"missing draw or eye":disjoint?"disjoint":!valid?"incomplete GPU samples":!certain?"spread exceeds difference":undefined;
  return {...data,on,off,difference,uncertainty,differences,reason,
    scope:receiver==="rain"?"whole scene":plane?"camera plus water":"receiver draws",
    deltaMs:certain?difference:null,verdict:certain?"measured":"can't tell",extraDraws:on.calls-off.calls};
}

// One GPU interval for the atlas plus the actual water draws from both
// eyes. Average adjacent frames to include every reuse, then pair each
// block with its reverse to cancel linear drift. Keep uncertain ranks open.
function costs({records,eyes,disjoint}){
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const styles=["off","reference","culled","smaller","normal"];
  const data={eyes,records,disjoint,rules:[],best:null};
  const totals={};
  for(const style of styles){
    const rows=records.filter(r=>r.style===style);
    const complete=rows.length===24&&rows.every(r=>
      new Set(r.parts.filter(p=>p.kind==="water").map(p=>p.eye)).size===eyes);
    const ok=complete&&!disjoint&&rows.every(r=>r.parts.every(p=>Number.isFinite(p.gpuMs)));
    const sum=(row,key)=>row.parts.reduce((x,p)=>x+p[key],0);
    const samples=[];
    if(ok)for(let i=0;i<12;i+=2)
      samples.push(mean([i,i+1,22-i,23-i].map(j=>sum(rows[j],"gpuMs"))));
    totals[style]=samples;
    data[style]={captures:rows.filter(r=>r.parts.some(p=>p.kind==="camera")).length,
      reused:rows.filter(r=>r.reused).length,width:rows[0]?.width,height:rows[0]?.height,
      calls:mean(rows.map(r=>r.planeCalls)),cpuMs:complete?mean(rows.map(r=>sum(r,"cpuMs"))):null,
      gpuMs:ok?mean(samples):null};
  }
  const difference=(a,b)=>{
    if(!a.length||!b.length)return {ms:null,spread:null};
    const d=a.map((x,i)=>x-b[i]),ms=mean(d);
    const spread=2*Math.sqrt(mean(d.map(x=>(x-ms)**2))/(d.length-1));
    return {ms:Math.abs(ms)>spread?ms:null,spread};
  };
  for(const [i,key] of styles.entries()){
    if(i===0)continue;
    const delta=difference(totals[key],totals.off);
    data[key].deltaMs=delta.ms;data[key].uncertainty=delta.spread;
    if(i>1&&(eyes===2||i===2))data.rules.push({rule:({culled:"culling",smaller:"size",normal:"reuse"})[key],...difference(totals[styles[i-1]],totals[key])});
  }
  const sorted=data.rules.slice().sort((a,b)=>b.ms-a.ms),first=sorted[0];
  if(first.ms>0&&sorted.slice(1).every(r=>r.spread!==null&&first.ms-first.spread>(r.ms??r.spread)+r.spread))
    data.best=first.rule;
  return data;
}

// No browser or world for these instrument checks.
function selfTest(){
  const tools={};instruments(tools);
  const width=480,height=200;
  const fill=(pixels,x,y,w,h,color)=>{
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)pixels.set(color,4*(j*width+i));
  };
  let checks=0;
  const band=new Uint8ClampedArray(width*height*4);
  fill(band,0,120,width,1,[0,100,0,255]);
  const rail=tools.stripes(band,width,[0,0,width,height]);
  for(let y=144;y<168;y+=2)fill(band,0,y,width,1,[0,100,0,255]);
  const stripes=tools.stripes(band,width,[0,0,width,height]);
  // The first row whose neighbors differ is just above the first stripe.
  assert.equal(stripes.row,143);
  assert.ok(stripes.meanSecondDifference>10*rail.meanSecondDifference);
  for(const left of [0,240])for(const [gap,dx,wet] of [[0,0],[4,0],[0,-4],[null,0],[0,0,true],[4,0,true],[0,-4,true]]){
    const off=new Uint8ClampedArray(width*height*4);
    fill(off,0,0,width,height,[52,91,118,255]);
    // The tan bank must not join the post and truncate its last nine rows.
    fill(off,left+40,91,110,9,[148,124,83,255]);
    fill(off,left+80,36,16,64,[165,42,22,255]);
    if(wet)fill(off,left+80,97,16,3,[154,116,107,255]);
    fill(off,left+44,104,5,2,[241,39,28,255]);
    const on=off.slice();
    if(gap!==null)fill(on,left+80+dx,100+gap,16,60,[88,100,110,255]);
    if(wet&&gap===0&&!dx){
      // A green leaf replacing blue sky can gain as much relative
      // red as the reflection. It should not shift a visibly red bar.
      fill(off,left+80,100,16,1,[180,90,93,255]);
      fill(on,left+80,100,16,1,[173,45,36,255]);
      fill(off,left+96,100,7,1,[199,226,253,255]);
      fill(on,left+96,100,7,1,[62,80,40,255]);
    }
    // Deliberately wrong by more than a post width on both axes.
    const hit=tools.contact({on,off,width,height,left,right:left+240,x:left+110,y:77,span:8});
    assert.equal(hit.post.x,left+88);
    assert.equal(hit.post.row,99);
    assert.equal(hit.gap,gap);
    assert.equal(hit.missPx,gap===null?null:Math.hypot(dx,gap));
    checks++;
  }
  function simulate({noise=false,missing=false,disjoint=false,plane=false}={}){
    const records=Array.from({length:80},(_,i)=>{
      const on=tools.turn(i);
      // Drift plus odd/even XR jitter. A fixed off-on order mistakes
      // the alternating load for part of the cost of water.
      const gpu=4+i*.06+(i%2)*8+(on?.25:0)+(noise&&on?(Math.floor(i/4)%5)-2:0);
      const parts=[0,1].map(eye=>({kind:"water",eye,gpuMs:gpu/2,cpuMs:.1}));
      if(plane&&on)parts.unshift({kind:"camera",gpuMs:1,cpuMs:.5});
      if(i===22&&missing)parts.pop();
      return {on,parts,calls:18,triangles:900,planeCalls:0};
    });
    return summarize({records,receiver:"water",eyes:2,plane,disjoint});
  }
  const clean=simulate();
  assert.equal(clean.on.samples,40);assert.equal(clean.off.samples,40);
  assert.ok(Math.abs(clean.deltaMs-.25)<1e-8);
  assert.ok(Math.abs(simulate({plane:true}).deltaMs-1.25)<1e-8);
  for(const args of [{missing:true},{disjoint:true},{noise:true}])assert.equal(simulate(args).deltaMs,null);
  const records=["off","reference","culled","smaller","normal"].flatMap((style,k)=>
    Array.from({length:24},(_,i)=>{
      const reused=k===4&&i%2===1;
      const parts=[0,1].map(eye=>({kind:"water",eye,gpuMs:2,cpuMs:.1}));
      if(k&&!reused)parts.push({kind:"camera",gpuMs:[0,2,1.9,1.8,1.8][k],cpuMs:.1});
      return {style,reused,parts,planeCalls:reused?0:5};
    }));
  const budget=costs({records,eyes:2});
  assert.ok(Math.abs(budget.normal.deltaMs-.9)<1e-8);
  assert.equal(budget.best,"reuse");
  assert.equal(costs({records,eyes:2,disjoint:true}).best,null);
  records.at(-1).parts.pop();
  assert.equal(costs({records,eyes:2}).normal.deltaMs,null);
  console.log({contacts:checks,blocks:clean.differences.length,knownDelta:clean.deltaMs,uncertain:"can't tell"});
}

function install(){
  const f=window.__forge.theForge(),r=f.renderer,scene=f.kit.scene,mirror=f.surroundings;
  const gl=r.getContext(),ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const before=scene.onBeforeRender,after=scene.onAfterRender;
  const wet=f.blockout.atmosphere.rain.mirror;
  let restore,drawing,skyOnly=false,held,snapshot;
  const main=c=>r.xr.isPresenting?c===r.xr.getCamera():!r.getRenderTarget();
  const waiting=[],pending=[],faces=[],planes=[];
  const hidden=f.previewExclusions();
  if(f.inXR)for(let i=0;i<2;i++)hidden.push(r.xr.getController(i),r.xr.getControllerGrip(i),r.xr.getHand(i));
  const plane=mirror?.plane;
  let planeRow;
  let query,tag,disjoint=false,frameIndex=0;
  const alreadyDrawn=mirror?.faces??0;
  const begin=row=>{
    if(row.start!==undefined)return;
    row.start=performance.now();
    if(!ext||query||gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))return;
    const q=gl.createQuery();
    if(q){query={q,row};gl.beginQuery(ext.TIME_ELAPSED_EXT,q);}
  };
  const end=row=>{
    if(query?.row===row){
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push(query);query=undefined;
    }
    row.cpuMs=performance.now()-row.start;
    delete row.start;
  };
  const read=()=>{
    if(!pending.length)return;
    if(gl.getParameter(ext.GPU_DISJOINT_EXT))disjoint=true;
    while(pending.length&&gl.getQueryParameter(pending[0].q,gl.QUERY_RESULT_AVAILABLE)){
      const {q,row}=pending.shift();
      row.gpuMs=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(q);
    }
  };
  if(mirror)mirror.observe=opening=>{
    if(opening){
      const row={face:mirror.faces,frame:frameIndex,side:mirror.status.side,bytes:mirror.bytes};
      faces.push(row);begin(row);
    }else if(faces.at(-1)?.start!==undefined)end(faces.at(-1));
  };
  // The camera draws before the main scene. Keep its own interval and
  // add it to the receiving water on the same turn, excluding the gap.
  if(plane)plane.observe=opening=>{
    if(opening){
      planeRow={frame:frameIndex,kind:"camera"};
      if(tag)tag.parts.push(planeRow);
      begin(planeRow);
    }else if(planeRow){
      end(planeRow);
      planes.push({...plane.status,measurement:planeRow});
      planeRow=undefined;
    }
  };
  scene.onBeforeRender=function(renderer,s,c,...rest){
    before.call(this,renderer,s,c,...rest);
    if(main(c))for(const item of hidden)item.visible=false;
    if(skyOnly&&main(c)){
      held=mirror.u.bankPlaneBlend.value.x;
      mirror.u.bankPlaneBlend.value.x=0;
    }
    if(tag&&main(c)){
      const u=mirror.u;
      const open=u.bankOpen.value,rain=wet.rainFrom.value.w;
      const share=u.bankPlaneBlend.value.x;
      if(!tag.on){
        if(tag.receiver==="materials")u.bankOpen.value=false;
        if(tag.receiver==="water")u.bankPlaneBlend.value.x=0;
        if(tag.receiver==="rain")wet.rainFrom.value.w=0;
      }
      tag.sampling=tag.receiver==="materials"?u.bankOpen.value:
        tag.receiver==="rain"?wet.rainFrom.value.w>0:u.bankPlaneBlend.value.x>0&&u.bankPlaneArea.value.w>0;
      restore=()=>{
        u.bankOpen.value=open;wet.rainFrom.value.w=rain;
        u.bankPlaneBlend.value.x=share;
      };
      drawing={target:r.getRenderTarget(),cameras:c.cameras??[c],start:performance.now()};
      // Wet film can be on every tile and wall. Retain a whole-view
      // comparison for it, labelled separately from isolated draws.
      if(tag.receiver==="rain"){
        const part={kind:"scene"};tag.parts.push(part);begin(part);
      }
    }
  };
  scene.onAfterRender=function(renderer,s,c,...rest){
    if(main(c)){
      frameIndex++;
      if(snapshot)snapshot();
      if(held!==undefined){mirror.u.bankPlaneBlend.value.x=held;held=undefined;}
      if(tag){
        if(tag.receiver==="rain")end(tag.parts.at(-1));
        tag.sceneCpuMs=performance.now()-drawing.start;
        drawing=undefined;
        restore();
        tag.planeCalls=plane?.calls??0;
        tag.calls=r.info.render.calls+(r.info.autoReset?tag.planeCalls:0);tag.triangles=r.info.render.triangles;
        tag=undefined;
      }
      read();
      for(const done of waiting.splice(0))done(performance.now());
    }
    after.call(this,renderer,s,c,...rest);
  };
  const frame=()=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error("Main view stopped")),4000);
    waiting.push(t=>{clearTimeout(timer);resolve(t);});
  });
  const ready=()=>f.ready&&!f.pending&&!f.settling&&!f.transitioning&&!f.switching&&
    !f.kit.crossingActive?.()&&!f.blockout.settling&&!f.blockout.planting.cards.taking&&!f.blockout.planting.generated.taking;
  const settle=async()=>{
    const t=performance.now();
    for(let i=0;i<3;){
      await frame();
      if(mirror?.status.error)throw Error("Capture failed");
      const live=!mirror||mirror.status.settled&&mirror.status.wanted.every((_,j)=>mirror.u.bankStrength.value.getComponent(j)>=.99);
      i=ready()&&live&&!mirror?.busy?i+1:0;
      if(performance.now()-t>25000)throw Error("View did not settle "+JSON.stringify(mirror?.status));
    }
  };
  const quantile=(a,q=.5)=>{
    if(!a.length)return null;
    const b=[...a].sort((a,b)=>a-b),k=q*(a.length-1);
    return b[Math.floor(k)]+(k%1)*(b[Math.ceil(k)]-b[Math.floor(k)]);
  };
  const spread=a=>a.length?quantile(a,.75)-quantile(a,.25):null;
  const compare=async(receiver="water",budget=false)=>{
    const records=[],initial=mirror.faces,direct=r.renderBufferDirect;
    // Wrap only existing receiver draws. Each XR eye uses its real
    // viewport and depth buffer, with no replay or extra drawing.
    const sheet=f.group.getObjectByName("Polished sheet");
    const waters=new Set(["forge-water","forge-ocean","forge-sea"]);
    if(receiver!=="rain")r.renderBufferDirect=function(camera,world,geometry,material,object,group){
      if(!drawing||world!==scene||r.getRenderTarget()!==drawing.target||
         !(receiver==="water"?waters.has(object.name):object===sheet))return direct.apply(this,arguments);
      const eye=drawing.cameras.indexOf(camera);
      if(eye<0)return direct.apply(this,arguments);
      const part={kind:receiver,eye,name:object.name,group:group?.materialIndex};
      tag.parts.push(part);
      begin(part);
      try{return direct.apply(this,arguments);}
      finally{end(part);}
    };
    try{
      if(budget){
        // Same view in both directions to balance warming. Keep consecutive
        // frames so the still-head rule can run at its natural cadence.
        const order=["off","reference","culled","smaller","normal"];
        for(const style of [...order,...order.slice().reverse()]){
          plane.enabled=style!=="off";
          plane.measure=style==="off"||style==="normal"?undefined:style;
          for(let i=-4;i<12;i++){
            const row={style,on:plane.enabled,receiver,parts:[]};
            tag=row;await frame();
            if(row.on!==row.sampling)throw Error("Water sampling did not switch");
            const n=row.parts.filter(p=>p.kind==="camera").length;
            if(n!==Number(row.on&&!plane.reused))throw Error("Unexpected mirror count for "+style);
            if(i>=0)records.push({...row,reused:plane.reused,width:plane.status.width,height:plane.status.height});
          }
        }
      }else{
        if(plane&&receiver==="water")plane.measure="smaller";
        // Discard two balanced turns. Reverse the order every four frames
        // to cancel a steady drift and avoid locking onto odd XR frames.
        for(let i=-8;i<80;i++){
          const row={on:window.bankTest.turn(i+8),receiver,parts:[]};
          if(plane&&receiver==="water")plane.enabled=row.on;
          tag=row;await frame();
          if(row.on!==row.sampling)throw Error(receiver+" sampling did not switch");
          if(i>=0)records.push(row);
        }
      }
    }finally{
      r.renderBufferDirect=direct;
      if(plane){plane.enabled=true;plane.measure=undefined;}
    }
    for(let n=0;n<16&&pending.length;n++)await frame();
    return {receiver,side:mirror.status.side,bytes:mirror.status.bytes,disjoint,
      eyes:f.inXR?2:1,plane:!!plane&&receiver==="water",recaptures:mirror.faces-initial,records};
  };
  const weather=async kind=>{
    const s=structuredClone(f.blockout.state);
    const wind=kind==="wind";
    if(wind)s.wind={heading:23,strength:84,gust:25};
    else delete s.wind;
    s.paint.waterFX.still=wind?{height:215,size:7,speed:82,noise:64,foam:0}:
      {height:0,size:5,speed:30,noise:30,foam:0};
    if(kind==="rain")s.climate={kind:"Rain",amount:100,sound:0,channel:0};
    else delete s.climate;
    await f.change(s);
    if(kind!=="rain")f.blockout.atmosphere.rain.reset();
    await settle();
    if(kind==="rain")for(let n=0;n<30&&!f.blockout.atmosphere.rain.enabled;n++)await frame();
    if(kind==="rain"&&!f.blockout.atmosphere.rain.enabled)throw Error("No rain");
  };
  const size=async side=>{
    mirror.trialSide=side;
    await frame();await settle();
    if(mirror.status.side!==(side??(f.inXR?256:512)))throw Error("Bank size did not switch");
    return mirror.status;
  };
  const slots=()=>{
    const types=new Set([gl.SAMPLER_2D,gl.SAMPLER_CUBE,gl.SAMPLER_3D,gl.SAMPLER_2D_ARRAY,
      gl.SAMPLER_2D_SHADOW,gl.SAMPLER_2D_ARRAY_SHADOW,gl.SAMPLER_CUBE_SHADOW,gl.INT_SAMPLER_2D,gl.UNSIGNED_INT_SAMPLER_2D]);
    const shaders=[];
    for(const item of r.info.programs??[]){
      const p=item.program;
      if(!p||!gl.isProgram(p)||!gl.getProgramParameter(p,gl.LINK_STATUS))continue;
      const names=[];
      let standard=false;
      for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
        const u=gl.getActiveUniform(p,i);
        if(u?.name==="metalness")standard=true;
        if(u&&types.has(u.type))for(let n=0;n<u.size;n++)names.push(u.name);
      }
      const kind=standard?"standard":names.includes("shoreMap")&&names.includes("grain")?"water":
        names.includes("rainMap")?(names.some(n=>n.startsWith("forgeBake")||n==="forgeLayers")?"ground":"wet"):"other";
      shaders.push({kind,slots:names.length,names});
    }
    const maximum=kind=>Math.max(0,...shaders.filter(s=>!kind||kind===s.kind).map(s=>s.slots));
    return {standard:maximum("standard"),water:maximum("water"),ground:maximum("ground"),wet:maximum("wet"),overall:maximum(),shaders};
  };
  const pose=async({from,target,place,name})=>{
    const g=f.group,c=f.camera,v=a=>g.position.clone().fromArray(a);
    f.view.stopArrival();
    const eye=v(from).setFromMatrixPosition(c.matrixWorld);
    const turn=c.matrixWorld.clone().lookAt(v(from),v(target),v([0,1,0]));
    g.scale.setScalar(1);
    g.quaternion.copy(c.getWorldQuaternion(g.quaternion.clone())).multiply(g.quaternion.clone().setFromRotationMatrix(turn).invert());
    g.position.copy(eye).sub(v(from).applyQuaternion(g.quaternion));
    g.updateMatrixWorld(true);
    await frame();await frame();
    await settle();
    if(place==="road"&&name==="standing"){
      // The new 32 m rain patch starts dry on teleport. Let the same
      // catchment run through 7.2 s of this world's rain before comparing.
      const b=f.blockout,rain=b.atmosphere.rain;
      for(let i=0;i<36;i++){
        if(i%3===0)await frame();
        rain.update(r,.2,f.kit.head,b.state.climate.amount/100,true,b.terrainRevision+"/"+b.structureRevision);
      }
      if(!rain.enabled)throw Error("No wet road");
      await settle();
    }
    return {eye:f.localEye.toArray(),status:mirror?.status};
  };
  const halfView=async previous=>{
    // Sample rays through the actual eye matrices against the level and
    // the settled ground. Adjust pitch until half the samples hit water.
    const cameras=f.inXR?r.xr.getCamera().cameras:[f.camera],g=f.group,b=f.blockout;
    const cover=cam=>{
      const start=g.worldToLocal(cam.getWorldPosition(f.localEye.clone()));
      const q=f.localEye.clone();
      let wet=0;
      for(let j=0;j<24;j++)for(let i=0;i<32;i++){
        q.set((i+.5)/16-1,(j+.5)/12-1,.5).unproject(cam);
        g.worldToLocal(q).sub(start);
        if(q.y>=0)continue;
        q.multiplyScalar((3.95-start.y)/q.y).add(start);
        if(Math.hypot(q.x+14,q.z-13)>7.4)continue;
        const x=Math.round(q.x*1000),z=Math.round(q.z*1000);
        if(b.water.waterLevel(x,z)>b.soil(x,z))wet++;
      }
      return wet/768;
    };
    let lo=-2,hi=12,coverage=[],pitch;
    for(let j=0;j<6;j++){
      pitch=j===0&&Number.isFinite(previous)?previous:(lo+hi)/2;
      await pose({from:[-14,5.62,16.3],target:[-14,5.62-pitch,6.3]});
      coverage=cameras.map(cover);
      const fraction=coverage.reduce((a,b)=>a+b)/coverage.length;
      if(Math.abs(fraction-.5)<.025)break;
      if(fraction<.5)lo=pitch;else hi=pitch;
    }
    return {coverage,pitch};
  };
  const halfSheet=async()=>{
    const sheet=f.group.getObjectByName("Polished sheet");
    if(!sheet)throw Error("Missing material stand");
    const cameras=f.inXR?r.xr.getCamera().cameras:[f.camera];
    const coverage=cam=>{
      const projected=(x,y)=>sheet.localToWorld(f.localEye.clone().set(x,y,0)).project(cam);
      const a=projected(-2,-1.5),b=projected(2,1.5);
      const length=(x,y)=>Math.max(0,Math.min(1,Math.max(x,y))-Math.max(-1,Math.min(x,y)));
      return .25*length(a.x,b.x)*length(a.y,b.y);
    };
    let distance=3.2,fractions=[];
    for(let j=0;j<5;j++){
      await pose({from:[-8.15,5.55,24.35-distance],target:[-8.15,5.55,24.35]});
      fractions=cameras.map(coverage);
      const average=fractions.reduce((a,b)=>a+b)/fractions.length;
      if(Math.abs(average-.5)<.025)break;
      if(j<4)distance*=Math.sqrt(average/.5);
    }
    return {coverage:fractions,distance};
  };
  const removeTree=async()=>{
    const b=f.blockout,s=structuredClone(b.state);
    if(s.plants[0].x!==-11300)throw Error("Unexpected tree");
    // Raindrops also change the screen. Check the stationary bank image
    // separately, looking through the tree's trunk toward the far side.
    // On the -Z cube face both +X and +Y run toward smaller coordinates.
    const trunk=()=>{
      const {target,from}=mirror.photos.find(p=>p.from.x===-14&&p.from.z===13);
      const side=target.width,depth=from.z-4.75;
      const texel=n=>Math.floor(side*.5*(1-n/depth));
      const x=texel(-10.4-from.x),y=texel(9-from.y);
      const w=texel(-12.2-from.x)-x+1,h=texel(4.35-from.y)-y+1;
      const pixels=new Uint8Array(w*h*4);
      r.readRenderTargetPixels(target,x,y,w,h,pixels,5);
      return pixels;
    };
    const before=trunk();
    s.plants.shift();
    const n=mirror.published,t=performance.now();
    await f.change(s);
    do{
      await frame();
      if(performance.now()-t>5000)throw Error("Edited bank never appeared");
    }while(mirror.published<=n||!ready()||mirror.busy);
    await frame();
    const ms=performance.now()-t,after=trunk();
    let opened=0;
    for(let i=0;i<before.length;i+=4){
      if(before[i+3]&&[0,1,2,3].some(c=>Math.abs(before[i+c]-after[i+c])>8))opened++;
    }
    return {ms,opened,texels:before.length/4,removed:!b.state.plants.some(p=>p.x===-11300),newPhotos:mirror.published-n};
  };
  // How far, in pixels of the eye, the picture on the water is from where this eye sees it now. A point of the
  // water's own surface falls on the same place in both, so a picture made for an earlier head shows here.
  const late=()=>{
    if(!plane||!mirror.u.bankPlaneArea.value.w)return null;
    const cameras=f.inXR?r.xr.getCamera().cameras:[f.camera],[x,y,z]=mirror.u.bankPlaneArea.value.toArray(),wide=plane.wide??1;
    let worst=0;
    for(const [i,cam] of cameras.entries())for(let a=-6;a<=6;a+=1.5)for(let b=-6;b<=6;b+=1.5){
      const p=f.localEye.clone().set(x+a,y,z+b),seen=f.group.localToWorld(p.clone()).project(cam);
      if(Math.abs(seen.x)>1||Math.abs(seen.y)>1||seen.z>1)continue;
      const q=p.applyMatrix4(mirror.u.bankPlaneVP.value[i]);
      worst=Math.max(worst,Math.hypot((q.x*wide-seen.x)*(cam.viewport?.z??innerWidth),(q.y*wide-seen.y)*(cam.viewport?.w??innerHeight))/2);
    }
    return worst;
  };
  const cameraState=()=>plane&&{...plane.status,late:late(),area:mirror.u.bankPlaneArea.value.toArray()};
  const waitCamera=async river=>{
    const t=performance.now();
    while(plane){
      await frame();
      const state=cameraState();
      if(state.share===1&&(state.calls>0||state.reused)&&mirror.u.bankPlaneBlend.value.y===Number(river))return;
      if(!plane.enabled||performance.now()-t>25000)throw Error("Mirror did not settle "+JSON.stringify(state));
    }
  };
  // Copy the visible canvas at the end of a real frame. Defer all PNG
  // compression and transfer until the two-second sequence is complete.
  const pictures=[];
  const sequence=async walk=>{
    const g=f.group,origin=g.position.clone(),count=walk?16:8;
    const delta=origin.clone().set(-3,0,0).applyQuaternion(g.quaternion);
    const at=[],cameras=[],first=frameIndex;
    let start,arrived=!walk;
    snapshot=()=>{
      const now=performance.now();
      start??=now;
      if(at.length>=count||now-start<at.length*2000/(count-1)||(!arrived&&at.length===count-1))return;
      const copy=document.createElement("canvas"),source=r.domElement;
      copy.width=innerWidth;copy.height=innerHeight;
      const rect=source.getBoundingClientRect();
      const ctx=copy.getContext("2d");
      if(rect.width&&rect.height)ctx.drawImage(source,rect.left,rect.top,rect.width,rect.height);
      else ctx.drawImage(source,0,0,innerWidth,innerHeight);
      pictures.push(copy);
      at.push(Math.round(now-start));
      cameras.push(cameraState());
    };
    try{
      while(at.length<count){
        const now=await frame();
        if(walk){
          const progress=Math.min(1,(now-start)/2000);
          arrived=progress===1;
          g.position.copy(origin).addScaledVector(delta,progress);
          g.updateMatrixWorld(true);
        }
      }
      return {at,cameras,frames:frameIndex-first,metres:g.position.distanceTo(origin),end:f.localEye.toArray()};
    }finally{snapshot=undefined;}
  };
  const take=()=>{
    const copy=pictures.shift(),png=copy.toDataURL().split(",")[1];
    copy.width=copy.height=0;
    return png;
  };
  // The post and a fir across the pond, themselves and in the water: linear colors with them, and of what is behind them,
  // for each eye. Eight pictures each, because rain moves the water.
  const haze=async()=>{
    const cameras=()=>f.inXR?r.xr.getCamera().cameras:[f.camera],level=mirror.u.bankPlaneArea.value.y,things=[];
    for(const [name,x0,x1,y0,y1,z] of [["post",-14.18,-13.82,4.5,6.7,7.43],["fir",-7.75,-6.95,5.6,7.6,6.6]]){
      const points=[];
      for(let i=0;i<7;i++)for(let j=0;j<24;j++)points.push([x0+(x1-x0)*i/6,y0+(y1-y0)*j/23,z]);
      things.push({name,points});
    }
    const lin=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
    const shown=async()=>{
      const sum=cameras().map(()=>things.map(()=>[[0,0,0,0],[0,0,0,0]]));
      for(let n=0;n<8;n++){
        for(let k=0;k<4;k++)await frame();
        await new Promise(done=>{snapshot=()=>{
          snapshot=undefined;
          const canvas=r.domElement,copy=new OffscreenCanvas(canvas.width,canvas.height).getContext("2d",{willReadFrequently:true});
          copy.drawImage(canvas,0,0);
          const {data,width,height}=copy.getImageData(0,0,canvas.width,canvas.height);
          for(const [e,cam] of cameras().entries()){
            const vp=cam.viewport??{x:0,y:0,z:width,w:height};
            for(const [t,{points}] of things.entries())for(const [w,row] of sum[e][t].entries())for(const [x,y,z] of points){
              const p=f.group.localToWorld(f.localEye.clone().set(x,w?2*level-y:y,z)).project(cam);
              if(Math.abs(p.x)>1||Math.abs(p.y)>1||p.z>1)continue;
              const at=4*(Math.floor(height-vp.y-(.5+.5*p.y)*vp.w)*width+Math.floor(vp.x+(.5+.5*p.x)*vp.z));
              for(let c=0;c<3;c++)row[c]+=lin(data[at+c]);
              row[3]++;
            }
          }
          done();
        };});
      }
      return sum.map(eye=>eye.map(thing=>thing.map(([a,b,c,n])=>[a/n,b/n,c/n])));
    };
    const full=await shown(),before=scene.onBeforeRender,b=f.blockout,was=new Map();
    scene.onBeforeRender=function(...a){
      for(const m of [...b.planting.batches.values(),...b.captureObjects()]){if(!was.has(m))was.set(m,m.visible);m.visible=false;}
      before.apply(this,a);
    };
    let empty;
    try{for(let k=0;k<4;k++)await frame();empty=await shown();}
    finally{
      scene.onBeforeRender=before;
      for(const [m,seen] of was)m.visible=seen;
    }
    const light=([r,g,b])=>.2126*r+.7152*g+.0722*b,color=a=>(Math.max(...a)-Math.min(...a))/Math.max(...a);
    return full.flatMap((eye,e)=>eye.map((pair,t)=>({eye:e,thing:things[t].name,...Object.fromEntries(["real","water"].map((key,w)=>
      [key,{full:pair[w],empty:empty[e][t][w],contrast:Math.abs(1-light(pair[w])/light(empty[e][t][w])),color:color(pair[w])}]))})));
  };
  window.bankTest={haze,cameraState,waitCamera,sequence,take,skyOnly:async value=>{skyOnly=value;await frame();},pose,compare,weather,size,frame,settle,removeTree,slots,halfView,halfSheet,summary:async()=>{
    for(let i=0;i<14&&pending.length;i++)await frame();
    const gpu=faces.map(f=>f.gpuMs).filter(Number.isFinite);
    const planeGPU=planes.map(p=>p.measurement.gpuMs).filter(Number.isFinite);
    return {timer:!ext?"unavailable":disjoint?"disjoint":"available",alreadyDrawn,faces,
      bySize:[256,512].map(side=>{
        const rows=faces.filter(row=>row.side===side),gpu=rows.map(r=>r.gpuMs).filter(Number.isFinite);
        return {side,count:rows.length,peakBytes:Math.max(0,...rows.map(r=>r.bytes)),
          gpuMs:disjoint?null:quantile(gpu),gpuIqr:disjoint?null:spread(gpu),maxGpuMs:disjoint||!gpu.length?null:Math.max(...gpu),
          cpuMs:quantile(rows.map(r=>r.cpuMs)),cpuIqr:spread(rows.map(r=>r.cpuMs))};
      }),
      camera:plane?{...plane.status,framesMeasured:planes.length,draws:quantile(planes.map(p=>p.calls)),
        gpuMs:disjoint?null:quantile(planeGPU),gpuIqr:disjoint?null:spread(planeGPU),
        cpuMs:quantile(planes.map(p=>p.ms)),cpuIqr:spread(planes.map(p=>p.ms))}:undefined,
      maxGpuMs:!disjoint&&gpu.length?Math.max(...gpu):null,status:mirror?.status};
  }};
  // Hide DOM bars without resizing the canvas or altering either eye.
  let layer=r.domElement;
  while(layer&&layer!==document.body){
    for(const sibling of layer.parentElement?.children??[])if(sibling!==layer&&sibling.style)
      sibling.style.setProperty("visibility","hidden","important");
    layer=layer.parentElement;
  }
}

// On calm water the bank's image goes on to the picture's own edge: beside it the picture changes with the mirror
// as much as a little further in. One value for each side of each eye.
async function rims({png,other,eyes}){
  const read=async data=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(atob(data),v=>v.charCodeAt(0))],{type:"image/png"}));
    const {width,height}=image,ctx=new OffscreenCanvas(width,height).getContext("2d");
    ctx.drawImage(image,0,0);image.close();
    return {width,height,data:ctx.getImageData(0,0,width,height).data};
  };
  const on=await read(png),off=await read(other),{width,height}=on,w=width/eyes;
  const gain=(from,to)=>{
    let sum=0,n=0;
    for(let y=Math.round(height*.54);y<height*.66;y++)for(let x=Math.round(from);x<to;x++){
      const i=4*(y*width+x);
      sum+=Math.abs(on.data[i]-off.data[i])+Math.abs(on.data[i+1]-off.data[i+1])+Math.abs(on.data[i+2]-off.data[i+2]);n++;
    }
    return sum/n;
  };
  return Array.from({length:eyes},(_,e)=>[[0,.012,.05,.08],[.988,1,.92,.95]].map(([a,b,c,d])=>{
    const inner=gain((e+c)*w,(e+d)*w);
    return {inner,share:gain((e+a)*w,(e+b)*w)/inner};
  }));
}

// Project the front of the post through each actual eye. Search the two
// silhouettes in real pixels. The first reflected row must have gained
// red vs the sky-only frame, so the submerged post cannot pass by itself.
async function inspect({png,other,tree=false,finishes=false,motion,index,bridge=false}){
  const f=window.__forge.theForge(),r=f.renderer,cameras=f.inXR?r.xr.getCamera().cameras:[f.camera];
  let width,height;
  const read=async data=>{
    const image=await createImageBitmap(new Blob([Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),v=>v.charCodeAt(0))],{type:"image/png"}));
    ({width,height}=image);
    const ctx=new OffscreenCanvas(width,height).getContext("2d");
    ctx.drawImage(image,0,0);image.close();
    return ctx.getImageData(0,0,width,height).data;
  };
  const on=await read(png),off=other?await read(other):undefined;
  if(motion&&index===0)window.bankTest.tracks=[];
  const pixels=width/cameras.length;
  const rect=r.domElement.getBoundingClientRect();
  return cameras.map((cam,i)=>{
    const vp=cam.viewport,canvas=r.domElement;
    const sx=width/window.innerWidth,sy=height/window.innerHeight;
    const area=rect.width&&rect.height?[
      sx*(rect.left+rect.width*(vp?vp.x/canvas.width:i/cameras.length)),
      sy*(rect.top+rect.height*(vp?1-(vp.y+vp.w)/canvas.height:0)),
      sx*rect.width*(vp?vp.z/canvas.width:1/cameras.length),
      sy*rect.height*(vp?vp.w/canvas.height:1)
    ]:[i*pixels,0,pixels,height];
    const project=(x,y,z)=>{
      const p=f.group.localToWorld(f.localEye.clone().set(x,y,z)).project(cam);
      return [area[0]+(.5+.5*p.x)*area[2],area[1]+(.5-.5*p.y)*area[3]];
    };
    if(bridge)return {eye:i,...window.bankTest.stripes(on,width,area)};
    if(motion){
      // Follow signed brightness edges in the lower trunk and in its
      // projected reflection. Keep only water edges absent in the off
      // frame. Match a short profile to ignore a uniform exposure change.
      const [x,z,level]=motion==="river"?[19,10.2,3.92]:motion==="puddle"?[7.45,-19.7,4.08]:[-11.3,4.75,3.95];
      const profile=(x,y,step)=>{
        const k=4*(width*y+x);
        const l=n=>(on[n]+2*on[n+1]+on[n+2])*.25;
        return [l(k-3*step),l(k-step),l(k+step),l(k+3*step)];
      };
      if(index===0){
        const track=water=>{
          const entries=[];
          // The oak is a fixed reference. Its virtual trunk on the
          // river can fall on a real rock. Track the reflected deck
          // and rail in the channel instead, from the same camera.
          const bridge=water&&motion==="river";
          const px=bridge?14.9:x,pz=bridge?15.06:z;
          const [cx,top]=project(px,water?2*level-(bridge?4.45:4.6):4.32,pz);
          const [ux,bottom]=project(px,water?2*level-(bridge?6.45:7.8):5.85,pz);
          const radius=Math.abs(project(px+(water?2:.68),4.4,pz)[0]-cx);
          const left=Math.max(Math.ceil(i*pixels+10),Math.floor(Math.min(cx,ux)-radius));
          const right=Math.min(Math.floor((i+1)*pixels-10),Math.ceil(Math.max(cx,ux)+radius));
          for(let v=Math.max(10,Math.round(Math.min(top,bottom)));v<=Math.min(height-10,Math.round(Math.max(top,bottom)));v+=3){
            for(let u=left;u<right;u+=3){
              const k=4*(v*width+u);
              if(water&&Math.max(...[0,1,2].map(c=>Math.abs(on[k+c]-off[k+c])))<10)continue;
              const a=profile(u,v,4),b=profile(u,v,width*4);
              const slope=t=>Math.abs(t[2]-t[1]);
              const vertical=slope(b)>slope(a),ref=vertical?b:a;
              if(slope(ref)<(water?6:14))continue;
              entries.push({u,v,vertical,ref,moves:[]});
            }
          }
          return entries;
        };
        window.bankTest.tracks[i]=[track(false),track(true)];
      }
      const [trunk,image]=window.bankTest.tracks[i].map(entries=>{
        if(index)for(const edge of entries){
          const {ref,u,v,vertical}=edge;
          let best=Infinity,move=0;
          for(const d of [0,-1,1,-2,2,-3,3,-4,4]){
            const t=profile(u+(vertical?0:d),v+(vertical?d:0),vertical?4*width:4);
            const cost=t.reduce((s,n,j)=>s+Math.abs(n-ref[j]),0);
            if(cost<best){move=d;best=cost;}
          }
          edge.moves.push(Math.abs(move));
        }
        const shifts=entries.flatMap(e=>e.moves).sort((a,b)=>a-b);
        return {edges:entries.length,median:shifts[shifts.length>>1],p75:shifts[Math.floor(.75*shifts.length)],
          moving:shifts.filter(n=>n>0).length/Math.max(1,shifts.length)};
      });
      return {eye:i,trunk,image};
    }
    if(finishes){
      const balls=[];
      const stand=f.group.getObjectByName("Pond finishes");
      for(const ball of stand.children){
        if(!/^(Metal|Paint) /.test(ball.name))continue;
        const {x,y,z}=ball.position;
        const [u,v]=project(x,y,z);
        const radius=Math.abs(project(x+.435,y,z)[0]-u);
        const differences=[];
        for(let a=-8;a<=8;a++)for(let b=-8;b<=8;b++){
          if(a*a+b*b>64)continue;
          const col=Math.floor(u+a*.11*radius),row=Math.floor(v+b*.11*radius);
          if(row<0||row>=height||col<i*pixels||col>=(i+1)*pixels)continue;
          const k=4*(row*width+col);
          differences.push(Math.max(...[0,1,2].map(n=>Math.abs(on[k+n]-off[k+n]))));
        }
        differences.sort((a,b)=>a-b);
        balls.push({name:ball.name,samples:differences.length,median:differences[differences.length>>1],
          p90:differences[Math.floor(.9*differences.length)]});
      }
      return {eye:i,balls};
    }
    if(tree){
      // Project the missing tree's trunk and lower branches into the pond.
      const hits=[];
      for(let h=1.45;h<5;h+=.09)for(let x=-.68;x<=.68;x+=.05){
        const [u,v]=project(-11.3+x,3.9-h,4.75);
        if(v<0||v>=height||u<i*pixels||u>=(i+1)*pixels)continue;
        const k=4*(Math.floor(v)*width+Math.floor(u));
        hits.push(Math.max(...[0,1,2].map(n=>Math.abs(on[k+n]-off[k+n]))));
      }
      return {eye:i,changed:hits.filter(n=>n>=12).length,total:hits.length};
    }
    const measured=f.blockout.water.waterLevel(-14000,7420);
    const level=Number.isFinite(measured)?measured/1000:3.95;
    const [x,y]=project(-14,level,7.42);
    const span=Math.max(3,Math.abs(project(-13.7,level,7.42)[0]-x));
    const left=Math.max(0,Math.ceil(area[0])),right=Math.min(width,Math.floor(area[0]+area[2]));
    const result=window.bankTest.contact({on,off,width,height,left,right,x,y,span});
    // Keep an unmarked crop beside a magnified copy with the two found
    // rows. Even a failed measurement should be inspectable by eye.
    const cx=result.post?.x??x,cy=result.post?.row??y;
    const w=Math.min(160,right-left),h=Math.min(112,height);
    const u=Math.max(left,Math.min(right-w,Math.floor(cx-w/2)));
    const v=Math.max(0,Math.min(height-h,Math.floor(cy-h/2)));
    const crop=document.createElement("canvas");
    crop.width=w*6;crop.height=h*3;
    const pen=crop.getContext("2d");
    pen.imageSmoothingEnabled=false;
    const src=new OffscreenCanvas(width,height);
    src.getContext("2d").putImageData(new ImageData(on,width,height),0,0);
    for(const dx of [0,w*3])pen.drawImage(src,u,v,w,h,dx,0,w*3,h*3);
    for(const [hit,color] of [[result.post,"#56f6ff"],[result.image,"#ffe656"]]){
      if(!hit)continue;
      pen.fillStyle=color;
      pen.fillRect((w+hit.x-u-hit.width/2)*3,(hit.row-v)*3+1,hit.width*3,1);
      pen.fillRect((w+hit.x-u)*3-1,(hit.row-v)*3-3,2,9);
    }
    return {eye:i,area,level,...result,crop:crop.toDataURL().split(",")[1]};
  });
}

const {chromium}=await import("playwright-core");
const {SEALED,GRAPHICS}=await import("./lib.mjs");
const {headset,origin,serveForge}=await import("./forge-seat-page.mjs");
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const watchdog=setTimeout(()=>{
  results.errors.push("Mirror trial timed out");
  void browser.close();
},Math.max(1,(audit?195000:115000)-(Date.now()-start)));
try{
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1600:1280,height:900}});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(site));
  await ctx.addInitScript(()=>{if(window===top){localStorage.setItem("kit:seen","1");localStorage.setItem("forge.waterReflections","1");localStorage.setItem("forge.waterReflectionsVR","1");}});
  const page=await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror",error=>results.errors.push(error.message));
  page.on("console",m=>{if(m.type()==="error"||/WebGLProgram|shader error|GL_INVALID|Water reflections unavailable|Water mirror camera unavailable/i.test(m.text()))results.errors.push(m.text().slice(0,1800));});
  const ev=(fn,arg)=>page.evaluate(fn,arg);
  const png=async name=>(await page.screenshot({path:join(out,device+"-"+name+".png")})).toString("base64");
  const check=(name,pass)=>results.checks.push({name,pass});
  const reference=new Map();
  const weather=kind=>ev(kind=>window.bankTest.weather(kind),kind);
  // A still headset can reuse the complete stereo image once.
  const checkCamera=(name,kind,camera)=>{
    const expected=kind==="sea"?-1:kind.startsWith("river")?2:kind.startsWith("lake")?3:0;
    check(name+" reflected water",camera?.eyes===(xr?2:1)&&(camera.calls>0||camera.reused)&&
      camera.water===expected&&camera.share===1&&camera.area[3]>0);
    return camera;
  };
  const cameraFor=async(name,kind)=>checkCamera(name,kind,await ev(()=>window.bankTest.cameraState()));
  const skyReference=async name=>{
    try{
      await ev(()=>window.bankTest.skyOnly(true));
      return await png(name);
    }finally{await ev(()=>window.bankTest.skyOnly(false));}
  };
  const motion=async (mode,kind)=>{
    const prefix=kind+"-"+mode,walk=kind==="pond-walk";
    if(mode==="off"){
      // Only the first reference is used by the profile matcher.
      reference.set(kind,await png(prefix+"-01"));
      return;
    }
    if(mode==="plane"){
      await ev(river=>window.bankTest.waitCamera(river),kind==="river");
      if(!walk&&!reference.has(kind))reference.set(kind,await skyReference(prefix+"-sky"));
    }
    const run=await ev(walk=>window.bankTest.sequence(walk),walk);
    const {at}=run,files=[],cameras=[];
    let eyes;
    const count=walk?16:8;
    assert.equal(at.length,count);
    for(let i=0;i<count;i++){
      const file=prefix+"-"+String(i+1).padStart(2,"0");
      files.push(file);
      const shot=await ev(()=>window.bankTest.take());
      await writeFile(join(out,device+"-"+file+".png"),Buffer.from(shot,"base64"));
      if(mode==="plane")cameras.push(checkCamera(file,kind,run.cameras[i]));
      if(!walk)eyes=await ev(inspect,{motion:kind,index:i,png:shot,other:i===0?reference.get(kind):undefined});
    }
    if(walk){
      const {frames,metres,end}=run;
      results.walk={frames,metres,end};
      check("walk along bank",Math.abs(metres-3)<.001&&frames>=count);
    }
    // Two pictures may share one reflection where the head stood still between them. A reflection made for another
    // place of the head may not be shown at all: in a headset it swims.
    if(cameras.length)check(prefix+" belongs to this view",cameras.every(c=>c.late!==null&&c.late<.25));
    if(walk)results.walk.late=Math.max(...cameras.map(c=>c.late));
    results.motion.push({mode,kind,at,files,eyes,cameras,tracked:walk?"camera":kind==="river"?"bridge":"tree"});
    check(prefix+" span",at.at(-1)>=1950&&at.at(-1)<=2250);
    // A puddle can show just sky. Keep the profile for inspection and
    // check that the wet street never pays for another mirror camera.
    if(kind==="puddle"&&mode==="on"){
      const state=await ev(()=>window.bankTest.cameraState());
      check(prefix+" no plane",!state.calls&&!state.reused&&state.area[3]===0);
    }else if(eyes)check(prefix+" moving reflection and fixed trunk",eyes.every(({image,trunk})=>
      trunk.edges>=3&&trunk.median<=1&&image.edges>=3&&image.moving>trunk.moving+.08));
    await save();
  };
  const halfWater=async name=>{
    const half=await ev(()=>window.bankTest.halfView());
    await ev(()=>window.bankTest.waitCamera(false));
    await png(name);
    const times=summarize(await ev(()=>window.bankTest.compare()));
    results.timing.push({place:name,...half,...times});
    check(name+" coverage",half.coverage.every(v=>Math.abs(v-.5)<.06));
    check(name+" camera",times.on.planeCalls>0&&times.off.planeCalls===0);
    if(xr)check(name+" draws",times.records.every(t=>t.planeCalls<=30));
  };
  if(part!=="sea")for(const mode of audit?["today","plane"]:["plane"]){
    await page.goto(origin+"/?mirror="+mode);
    await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]);
    await page.waitForFunction(()=>{const f=window.__forge.theForge();return f.ready&&!f.settling&&!f.transitioning;});
    if(xr){
      await ev(()=>{
        window.__xr.position.set(0,1.6,0);
        for(const hand of Object.values(window.__xr.controllers))hand.position.set(0,.5,1);
      });
      if(!await ev(()=>window.__nswpTest.state.xr==="presenting"))
        await page.getByLabel("Forge workspace",{exact:true}).locator('[data-tool="VR"]').click();
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await ev(()=>{const f=window.__forge.theForge();window.__nswpTest.console?.setOpen(false);f.kit.closeEditor?.();if(!f.view.active)f.toggleView(true);});
    await page.waitForFunction(()=>window.__forge.theForge().view.active);
    if(mode!=="today")await page.waitForFunction(()=>!!window.__forge.theForge().surroundings);
    const actual=await ev(()=>{const f=window.__forge.theForge();return [!!f.surroundings,f.recipe().studio.blocks[0]?.tint];});
    assert.deepEqual(actual,[mode!=="today",0xff160b],"A build with --water-mirror=off has no mirror");
    await ev(install);
    await ev(instruments);
    await ev(()=>window.bankTest.frame());
    // Deliver both bridge comparisons first even on a heavily loaded host.
    const views=audit?poses:["river","pond","lake"].flatMap(place=>poses.filter(p=>p.place===place));
    for(const pose of views){
      const water=["pond","river","lake"].includes(pose.place);
      const label=mode==="today"?"off":water?"plane":"on";
      if(pose.place==="road"&&pose.name==="standing")await weather("rain");
      const id=pose.place+"-"+pose.name;
      const state=await ev(p=>window.bankTest.pose(p),pose);
      if(pose===views[0]){
        await weather("calm");
        state.status=await ev(()=>window.__forge.theForge().surroundings?.status);
      }
      const name=id+"-"+label;
      if(label==="plane")await ev(river=>window.bankTest.waitCamera(river),pose.place==="river");
      const shot=await png(name);
      if(label==="plane")state.camera=await cameraFor(name,pose.place);
      if(label==="plane"&&pose.place==="river")
        state.stripes=await ev(inspect,{png:shot,bridge:true});
      results.shots.push({...pose,...state,file:name,ms:Date.now()-start});
      if(mode==="today"){
        if(pose.name==="row")reference.set(id,shot);
      }else{
        if(pose.name==="row"){
          const rows=await ev(inspect,{png:shot,other:reference.get(id),finishes:true});
          results.finishes=rows;
          check("both finish rows",rows.length===(xr?2:1)&&rows.every(row=>row.balls.length===14&&row.balls.every(b=>b.samples>0)));
        }
        if(pose.place==="pond"){
          // Same pose, page, eye buffers and materials. Suppress only the
          // water receiver so a different page's arrival cannot move it.
          const other=await skyReference(name+"-sky");
          if(pose.name==="standing"&&!audit)reference.set("pond-calm",other);
          const eyes=await ev(inspect,{png:shot,other});
          for(const eye of eyes){
            const file=device+"-"+name+"-foot-"+eye.eye+".png";
            await writeFile(join(out,file),Buffer.from(eye.crop,"base64"));
            eye.crop=file;
          }
          results.contacts.push({id:name,eyes});
          if(!eyes.every(e=>e.missPx!==null&&e.missPx<=2))console.log(name,"foot",eyes.map(({crop,...e})=>e));
          check(name+" foot",eyes.length===(xr?2:1)&&eyes.every(e=>e.missPx!==null&&e.missPx<=2));
        }
        if(audit&&pose.name==="standing"){
          const perf=summarize(await ev(place=>window.bankTest.compare(place==="road"?"rain":"water"),pose.place));
          results.timing.push({place:label==="plane"?pose.place+"-plane":pose.place,...perf});
          if(label==="plane"){
            check(name+" camera",perf.on.planeCalls>0&&perf.off.planeCalls===0&&perf.recaptures===0);
            if(xr)check(name+" draws",perf.records.every(t=>t.planeCalls<=30));
          }else{
            check(id+" idle",perf.extraDraws===0&&perf.recaptures===0&&perf.records.every(r=>r.planeCalls===0));
          }
        }
      }
      if(pose.name==="standing"){
        if(pose.place==="pond"){
          await motion(label,"pond-calm");
          await weather("wind");await motion(label,"pond-wind");
          await weather("rain");await motion(label,"pond-rain");
          if(mode==="plane"){
            // What stands in the haze stands in it in the water, too: never clearer, and the post never redder.
            results.haze=await ev(()=>window.bankTest.haze());
            console.table(results.haze.map(({eye,thing,real,water})=>({eye,thing,real:real.contrast,water:water.contrast,realColor:real.color,waterColor:water.color})));
            for(const {eye,thing,real,water} of results.haze){
              check("pond-rain "+thing+" as hazy in the water, eye "+eye,real.contrast>.1&&water.contrast>.1&&water.contrast<=real.contrast*1.05);
              if(thing==="post")check("pond-rain post no redder in the water, eye "+eye,water.color<=real.color*1.05);
            }
          }
          await weather("calm");
          if(mode==="plane")await motion(label,"pond-walk");
        }
        if(pose.place==="river")await motion(label,"river");
        if(pose.place==="road"){
          await ev(()=>window.bankTest.pose({from:[12.5,5.45,-12.6],target:[11.6,4.18,-16.1]}));
          await motion(label,"puddle");
        }
      }
      await save();
    }
    const slots=await ev(()=>window.bankTest.slots());
    results[mode==="today"?"offSlots":"planeSlots"]=slots;
    console.log(mode,"samplers",{standard:slots.standard,water:slots.water,wet:slots.wet,ground:slots.ground,max:slots.overall});
    check(mode+" sampler ceiling",slots.overall<=16&&slots.water>0&&slots.ground>0);
    if(mode==="today")continue;
    check("mirror camera linked",slots.shaders.some(s=>s.kind==="water"&&s.names.includes("bankPlane")));
    check("water uses no outdoor cube",slots.shaders.filter(s=>s.kind==="water").every(s=>!s.names.some(n=>n==="bankA"||n==="bankB")));
    if(audit){
      await weather("calm");
      check("standard material linked",slots.shaders.some(s=>s.kind==="standard"&&s.names.includes("bankA")));
      check("ground slots",slots.ground<=results.offSlots.ground+1);
      check("wet ground linked",
        slots.shaders.some(s=>s.kind==="ground"&&(s.names.includes("rainBank")||s.names.includes("bankA"))));
      const wall=await ev(()=>window.bankTest.halfSheet());
      await png("half-sheet");
      const wallTimes=summarize(await ev(()=>window.bankTest.compare("materials")));
      results.timing.push({place:"half-sheet",...wall,...wallTimes});
      check("half-sheet coverage",wall.coverage.every(v=>Math.abs(v-.5)<.06));
      check("half-sheet graphics",wallTimes.deltaMs===null?null:wallTimes.deltaMs<=.3);
      check("half-sheet idle",wallTimes.extraDraws===0&&wallTimes.recaptures===0);
      check("water slots",slots.water<=results.offSlots.water+2);
    }
    await halfWater("half-plane");
    const budget=results.budget=costs(await ev(()=>window.bankTest.compare("water",true)));
    check("still camera cadence",budget.normal.reused===(xr?12:0));
    check("no second plane",budget.normal.captures+budget.normal.reused===24);
    console.table(budget.rules);
    console.log(xr?"Both eyes together":"Desk",budget.normal.deltaMs,"ms, largest saving",budget.best);
    const {camera,timer}=await ev(()=>window.bankTest.summary());
    results.plane={...camera,timer};
    check("mirror per eye",camera?.eyes===(xr?2:1)&&camera?.draws>0&&camera?.framesMeasured>0);
    console.log("Plane",results.plane);
    if(audit){
      await weather("rain");
      await ev(p=>window.bankTest.pose(p),poses[0]);
      await ev(()=>window.bankTest.waitCamera(false));
      const prior=await png("tree-before");
      const tree=await ev(()=>window.bankTest.removeTree());
      await ev(()=>window.bankTest.waitCamera(false));
      const next=await png("tree-after");
      tree.eyes=await ev(inspect,{png:prior,other:next,tree:true});
      results.tree=tree;
      check("tree removal",tree.removed&&tree.newPhotos>0&&tree.opened>0&&tree.ms<=400&&tree.eyes.every(e=>e.changed>0));
      const alternate=xr?512:256;
      await ev(side=>window.bankTest.size(side),alternate);
      await ev(()=>window.bankTest.size(undefined));
      await ev(p=>window.bankTest.pose(p),poses[0]);
      const capture=results.capture=await ev(()=>window.bankTest.summary());
      console.table(capture.bySize);
      check("capture time",capture.maxGpuMs===null?null:capture.maxGpuMs<=1);
      check("bounded pictures",capture.status.bytes<=3*(56*capture.status.side**2-8));
      check("default size",capture.status.side===(xr?256:512));
      check("both bank sizes",capture.bySize.every(b=>b.count>=6&&b.peakBytes<=3*(56*b.side**2-8)));
      check("one face per frame",capture.faces.length>=6&&new Set(capture.faces.map(q=>q.frame)).size===capture.faces.length);
    }
    if(timer==="disjoint"||results.capture?.timer==="disjoint"){
      results.budget=costs({...budget,disjoint:true});
      for(const t of results.timing){t.deltaMs=null;t.verdict="can't tell";}
      for(const c of results.checks)if(c.name.endsWith(" graphics"))c.pass=null;
    }
  }
  if(part==="sea"){
    // Palm Bay is the actual bundled tiled example. Keep it read-only.
    await page.goto(origin+"/?example=palmbay640");
    await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"],null,{timeout:60000});
    if(xr){
      await ev(()=>{
        const a=-6*Math.PI/360;
        window.__xr.position.set(0,1.6,0);
        window.__xr.quaternion.set(Math.sin(a),0,0,Math.cos(a));
        for(const hand of Object.values(window.__xr.controllers))hand.position.set(0,.5,1);
        if(window.__nswpTest.state.xr!=="presenting")window.__nswpTest.controls.run("vr");
      });
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await page.waitForFunction(()=>{
      const f=window.__forge.theForge();
      return f.ready&&f.playing&&!f.view.active&&!!f.surroundings?.plane&&f.blockout.water.rollingLevel===4;
    },null,{timeout:30000});
    await ev(install);
    await ev(async()=>{
      const f=window.__forge.theForge(),t=window.__nswpTest;
      t.console?.setOpen(false);
      // Fixed tripod just offshore, framed on the rocky point and palms.
      // Stay in the visitor view so the sea grid follows the actual eye.
      t.teleport(148,-16);
      t.face(165,-6);
      // Compare exactly the same wave phase under the two skies.
      const w=f.blockout.water,roll=w.roll.bind(w);
      w.roll=()=>{w.time.value=7.25;roll(7.25);};
      const follow=f.follow.bind(f);
      f.follow=(head,dt)=>{
        follow(head,dt);
        f.groundOffset=5.8-head.y;
        f.group.position.y=-f.groundOffset;
      };
      await window.bankTest.frame();
      await window.bankTest.settle();
    });
    results.sea=[];
    for(const light of ["noon","low-sun"])for(const state of ["calm","usual","storm"]){
      const name="palm-bay-"+state+"-"+light;
      const info=await ev(async({light,state})=>{
        const f=window.__forge.theForge(),b=f.blockout,w=b.water;
        const s=structuredClone(b.state),fx=s.paint.waterFX;
        if(state==="calm")Object.assign(fx,{surf:0,still:{height:15,size:9,speed:40,noise:18,foam:0}});
        if(state==="storm")Object.assign(fx,{surf:95,steep:82,still:{height:600,size:10,speed:105,noise:95,foam:90}});
        s.atmosphere.minutes=light==="noon"?720:1040;
        // At 17:20 the sun shines through the gap left of the headland.
        s.azimuth=56;
        w.configure(s.paint,s.wind?.heading,s.waters);
        w.roll();
        b.atmosphere.apply(s,w.sky,w.sunlight);
        await window.bankTest.settle();
        await window.bankTest.waitCamera(2);
        const u=f.group.getObjectByName("forge-sea").material.uniforms;
        return {eye:f.localEye.toArray(),solar:w.sunlight.toArray(),waveMm:Math.round(u.swells.value[0].z*1000/.42),
          surface:fx,still:u.still.value,linked:u.bankPlane===f.surroundings.u.bankPlane};
      },{light,state});
      const shot=await png(name);
      const camera=await cameraFor(name,"sea");
      if(state==="calm"&&light==="noon"){
        results.rims=await ev(rims,{png:shot,other:await skyReference(name+"-sky"),eyes:xr?2:1});
        console.log("Beside the picture's edge",JSON.stringify(results.rims));
        check(name+" reaches the edge",results.rims.flat().every(({inner,share})=>inner>20&&share>.75));
      }
      results.sea.push({name,...info,camera,ms:Date.now()-start});
      check(name+" still level",info.linked&&Math.abs(camera.area[1]-info.still)<.001&&info.still===4);
      check(name+" waves",info.waveMm===({calm:15,usual:350,storm:600})[state]);
      check(name+" light",info.solar[3]>0&&(light==="noon"?info.solar[1]>.8:info.solar[1]>0&&info.solar[1]<.25));
      check(name+" viewpoint",Math.hypot(info.eye[0]-148,info.eye[1]-5.8,info.eye[2]+16)<.25);
      await save();
    }
    results.seaSlots=await ev(()=>window.bankTest.slots());
    check("sea mirror linked",results.seaSlots.shaders.some(s=>s.names.includes("shoreFar")&&s.names.includes("bankPlane")&&s.slots<=16));
    results.seaCapture=(await ev(()=>window.bankTest.summary())).camera;
    console.table(results.sea.map(({name,waveMm,camera})=>({name,waveMm,eyes:camera.eyes,draws:camera.calls,reused:camera.reused})));
  }
  if(part!=="sea"){
    console.table(results.timing.map(({place,side,bytes,deltaMs,uncertainty,verdict,extraDraws,recaptures})=>({place,side,bytes,deltaMs,uncertainty,verdict,extraDraws,recaptures})));
    if(audit)console.table(results.finishes.flatMap(row=>row.balls.map(ball=>({eye:row.eye,...ball}))));
    console.table(results.contacts.flatMap(({id,eyes})=>eyes.map(e=>({id,eye:e.eye,missPx:e.missPx}))));
    if(audit)console.log("Tree ms",results.tree.ms,"Max face CPU ms",results.capture.status.maxFaceMs,
      "Max face GPU ms",results.capture.maxGpuMs,"Bytes",results.capture.status.bytes);
  }
  console.table(results.checks);
  assert.deepEqual(results.errors,[]);
  assert.deepEqual(results.checks.filter(c=>c.pass===false),[]);
}finally{
  clearTimeout(watchdog);
  await save();await browser.close();
}
