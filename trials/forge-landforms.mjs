// node trials/forge-landforms.mjs --outline <file.svg>   (CPU skyline)
// node trials/forge-landforms.mjs --edges         (offline editor, mixed tile sizes)
// node trials/forge-landforms.mjs --tour          (offline, no browser or storage)
// node trials/forge-landforms.mjs --profile       (offline press and 72 Hz sweeps)
// node trials/forge-landforms.mjs --measure       (CPU only)
// node trials/forge-landforms.mjs <dist> <out> desk|headset [mountain|wear|rocks]
import "tsx/esm";
import * as T from "three";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const { original } = await import("../sites/forge/src/catalog.ts");
const { highland } = await import("../sites/forge/src/geology.ts");
const { MountainSheet, texels } = await import("../sites/forge/src/voxel/mountain-sheet.ts");
const { Crags, triangleLimit } = await import("../sites/forge/src/crags.ts");
const { RockTool } = await import("../sites/forge/src/rock-tool.ts");
const { kinds, specimen, seated } = await import("../sites/forge/src/rock-shape.ts");
const { MountainDraw } = await import("../sites/forge/src/voxel/mountain-draw.ts");
const { hillGrid, tilePlan } = await import("../sites/forge/src/voxel/residency.ts");
const { Range } = await import("../sites/forge/src/voxel/mountain-range.ts");
const { Peak } = await import("../sites/forge/src/voxel/mountain-path.ts");
const { landscapeTexture } = await import("../sites/forge/src/voxel/forms.ts");
const { prepareStroke } = await import("../sites/forge/src/voxel/stroke-job.ts");
const { landscapePitch, LARGE_BOUNDS, normalize, strokeFrame } = await import("../sites/forge/src/voxel/recipe.ts");
const { fieldReader } = await import("../sites/forge/src/voxel/field.ts");
const { transport } = await import("../sites/forge/src/voxel/transport.ts");
const { sculptBudget } = await import("../sites/forge/src/voxel/sculpt-budget.ts");

const valley = normalize({ seed:1, terrain:{ heightMm:0,baseMm:4000 }, boundsMm:LARGE_BOUNDS });
const mountain = radius => {
  const radiusMm=radius*1000, pitchMm=landscapePitch(radiusMm);
  const height=Math.min(pitchMm?320000:2000,radiusMm*.4);
  const profile={curve:"round",form:"mountain",core:25,height,...landscapeTexture(height,3000,60,pitchMm),...(pitchMm?{pitchMm}:{})};
  return {id:1,op:"add",profile,radiusMm,pointsMm:[[0,4000,0]]};
};
const range=s=>s.profile.pitchMm?new Range(s,valley):undefined;
const baked=s=>range(s)?.strokes()??[s];
const withEdits = (...edits) => normalize({...valley,edits});
const sheet = () => new MountainSheet(new Float32Array(texels*2));
const metric = n => +n.toFixed(4);

// Perspective from 200 m away, eye 1.7 m over the valley floor. Take
// the upper envelope of projected edges. No lighting, fog, UI or textures.
function silhouette(edges) {
  const width=1440,height=400,sky=new Float64Array(width).fill(300);
  const focal=1180;
  function segment(x,y,z,X,Y,Z){
    const a=focal/(200-z),b=focal/(200-Z);
    if(a<=0||b<=0)return;
    const x0=720+(x-76)*a,y0=300-(y-5.7)*a;
    const x1=720+(X-76)*b,y1=300-(Y-5.7)*b;
    const left=Math.max(0,Math.ceil(Math.min(x0,x1))),right=Math.min(width-1,Math.floor(Math.max(x0,x1)));
    for(let x=left;x<=right;x++)sky[x]=Math.min(sky[x],y0+(y1-y0)*(x-x0)/(x1-x0||1));
  }
  if(edges){
    for(let i=0;i<edges.length;i+=6)segment(edges[i],edges[i+1],edges[i+2],edges[i+3],edges[i+4],edges[i+5]);
    return {width,height,sky:Array.from(sky,y=>Math.round(y*10)/10)};
  }
  for(const mesh of window.__forge.theForge().meshes.values()){
    const g=mesh.geometry, p=g.attributes.position.array, ix=g.index.array;
    const box=g.boundingBox;
    if(box && (box.max.y<5.7 || box.max.x<-45 || box.min.x>195 || box.max.z<-80 || box.min.z>60))continue;
    const first=g.drawRange.start,end=Math.min(ix.length,first+g.drawRange.count);
    for(let j=first;j<end;j+=3)for(let q=0;q<3;q++){
      const a=ix[j+q]*3,b=ix[j+(q+1)%3]*3;
      segment(p[a],p[a+1],p[a+2],p[b],p[b+1],p[b+2]);
    }
  }
  const c=document.createElement("canvas");
  c.width=width;c.height=height;
  const pen=c.getContext("2d");
  pen.fillStyle="white";pen.fillRect(0,0,width,height);
  pen.fillStyle="black";pen.beginPath();pen.moveTo(0,height);
  sky.forEach((y,x)=>pen.lineTo(x,y));
  pen.lineTo(width,height);pen.fill();
  if(Math.min(...sky)>=299)throw Error("Empty silhouette");
  return c.toDataURL("image/png").split(",")[1];
}

function outline() {
  const s=mountain(55);
  s.profile.height=33000;
  s.pointsMm=[[16e3,4e3,0],[76e3,4e3,-18e3],[136e3,4e3,0]];
  const layers=baked(s);
  const world=withEdits(...layers),top=fieldReader(world).top,edges=[],crest=[];
  sculptBudget(world);
  for(let x=-42;x<193;x++){
    let high=0;
    for(let z=-76;z<57;z++){
      const h=top(1000*x,1000*z)/1000;
      high=Math.max(high,h-4);
      edges.push(x,h,z,x+1,top(1000*(x+1),1000*z)/1000,z);
    }
    crest.push(high);
  }
  const peaks=[];
  for(let i=0;i<crest.length;i++)if(crest[i]>10&&crest[i]===Math.max(...crest.slice(i-12,i+13)))peaks.push({x:i-42,rise:metric(crest[i])});
  const h=peaks.map(p=>p.rise);
  const spread=1-Math.min(...h)/Math.max(...h);
  console.log("200 m skyline",{peaks,spread,bytes:JSON.stringify(layers).length});
  const target=process.argv[2]==="--outline"&&process.argv[3];
  if(target){
    const {width,height,sky}=silhouette(edges);
    writeFileSync(target,'<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><title>Mountain skyline from 200 metres</title><desc>Four summits seen across the valley, projected from the finished terrain heights.</desc><rect width="100%" height="100%" fill="white"/><path d="M0 '+height+' L'+sky.map((y,x)=>x+' '+y).join(' ')+' V'+height+'Z"/></svg>\n');
  }
  assert.ok(peaks.length>=3&&spread>=1/3);
}

function sweep(hz){
  const s=mountain(55), peak=new Peak(s,.002), live=sheet();
  peak.lift(1);
  peak.lift(1.15);
  assert.equal(s.profile.height,55000);
  peak.lift(1);
  assert.equal(s.profile.height,22000);
  const times=[],shape=range(s);
  let warmMs=0;
  for(let i=0;i<100;i++){
    const now=performance.now(), done=live.prime(valley,s.profile,s.radiusMm,0,0);
    warmMs=Math.max(warmMs,performance.now()-now);
    if(done)break;
  }
  for(let i=0;i<=hz;i++) {
    const t=i/hz, start=performance.now();
    const points=peak.move([Math.round(t*120000),4000,Math.round(30000*(1-Math.abs(2*t-1)))]);
    if(points)s.pointsMm=points;
    peak.lift(1+.02*t);
    live.update(valley,s,shape);
    times.push(performance.now()-start);
  }
  const pressMs=times[0], a=performance.now();
  peak.lift(1.01);
  assert.equal(live.update(valley,s,shape),false);
  const liftMs=performance.now()-a;
  return {s,live,times,warmMs,pressMs,liftMs};
}

function measure() {
  const results=[];
  for (const radius of [8,24,55,120]) {
    const s=mountain(radius), live=sheet(), t=performance.now();
    live.update(valley,s,range(s));
    const firstMs=performance.now()-t;
    const primed=sheet();
    let prepared=false;
    for(let i=0;i<256&&!prepared;i++)prepared=primed.prime(valley,s.profile,s.radiusMm,0,0);
    assert.ok(prepared);
    const pressed=performance.now();
    primed.update(valley,s,range(s));
    const warmedMs=performance.now()-pressed;
    const world=withEdits(...baked(s)), top=fieldReader(world).top;
    sculptBudget(world);
    let high=0, max=0, total=0, n=0;
    for(let i=-20;i<=20;i++) for(let j=-20;j<=20;j++) {
      const x=Math.round(radius*i/5)*250,z=Math.round(radius*j/5)*250;
      const actual=top(x,z)-4000;
      assert.equal(primed.lift(x/1000,4,z/1000),live.lift(x/1000,4,z/1000));
      const cm=Math.abs(live.lift(x/1000,4,z/1000)*1000-actual)/10;
      high=Math.max(high,actual);
      max=Math.max(max,cm);
      total+=cm;
      n++;
    }
    assert.equal(live.lift(radius+1,4,0),0);
    assert.ok(max<.2,"peak max cm "+max);
    results.push({radius,requested:s.profile.height/1000,high:high/1000,n,maxCm:metric(max),meanCm:metric(total/n),firstMs:metric(firstMs),warmedMs:metric(warmedMs),bytes:JSON.stringify(baked(s)).length});
  }
  console.table(results);

  // World boundary in two quadrants. Compare a second press on top of a
  // prior edit with the ordered replay, including two overlapping pages.
  let edgeCm=0;
  for(const sign of [-1,1]){
    const first=mountain(24),second=mountain(55),x=sign*314000,z=sign*317000;
    first.pointsMm=[[x,4000,z]];
    const one=withEdits(first);
    second.id=2;
    second.pointsMm=[[x,fieldReader(one).top(x,z),z]];
    const two=withEdits(first,second),top=fieldReader(two).top,draw=new MountainDraw();
    draw.show(1,valley,first);draw.show(2,one,second);
    for(let i=0;i<56;i++)for(let j=0;j<56;j++){
      const a=sign*(320000-i*1000),b=sign*(320000-j*1000);
      edgeCm=Math.max(edgeCm,Math.abs(4000+1000*draw.sample(a/1000,4,b/1000)-top(a,b))/10);
    }
    draw.hide(2);draw.hide(1);
    assert.equal(draw.sample(x/1000,4,z/1000),0);
  }
  console.log("opposite corners and overlapping presses max cm",edgeCm);
  assert.ok(edgeCm<.21);
  // A width of two radii, even on the smallest landscape brush. Read
  // the local high point at each expected crown on the finished field.
  let minimum=1;
  for(const radius of [16,24,55,120])for(const seed of [1,2,3,4,98765,191982]){
    const s=mountain(radius),r=s.radiusMm,pitch=s.profile.pitchMm;
    s.pointsMm=[[-r,4000,0],[0,4000,0],[r,4000,0]];
    const base={...valley,seed},edits=new Range(s,base).strokes();
    const recipe=normalize({...base,edits});
    sculptBudget(recipe);
    const {top}=fieldReader(recipe);
    const peaks=[0,1,2,3].map(i=>{
      const x=Math.round(Math.min(1,i*.72-1)*r/pitch);
      let high=0;
      for(let a=-5;a<=5;a++)for(let b=-5;b<=5;b++)high=Math.max(high,top((x+a)*pitch,b*pitch)-4000);
      return high;
    });
    minimum=Math.min(minimum,1-Math.min(...peaks)/Math.max(...peaks));
  }
  console.log("24 sweeps, smallest difference relative to taller summit",metric(minimum));
  assert.ok(minimum>=1/3);
  const run = hz => {
    const {s,live,times,warmMs,pressMs,liftMs}=sweep(hz);
    times.sort((a,b)=>a-b);
    console.log({hz,warmMs:metric(warmMs),preparedPressMs:metric(pressMs),p50:metric(times[Math.floor(hz*.5)]),p95:metric(times[Math.floor(hz*.95)]),maxMs:metric(times.at(-1)),liftMs:metric(liftMs)});
    const world=withEdits(...baked(s));
    const reader=fieldReader(world);
    let worst=0;
    for(let i=-20000;i<=140000;i+=1250)for(let j=-20000;j<=60000;j+=1750) {
      const delta=reader.top(i,j)-4000;
      worst=Math.max(worst,Math.abs(delta-1000*live.lift(i/1000,4,j/1000))/10);
    }
    console.log("range max cm",metric(worst),"bytes",JSON.stringify(baked(s)).length);
    // The final lift was uniform-only. Every baked layer rounds to
    // integer mm both at its nodes and after bilinear interpolation.
    assert.ok(worst<.31,"lifted range max cm "+worst);
    return s;
  };
  const ridge=run(30);
  for(const hz of [72,120])assert.deepEqual(run(hz),ridge);
  assert.equal(ridge.pointsMm.length,3);
  const draw=new MountainDraw(), tiles=tilePlan(valley,[{x:128,z:0,minSpan:16}]);
  draw.show(ridge.id,valley,ridge,range(ridge));
  draw.frame(new Map(),tiles);
  let vertices=0, maxCm=0, seams=0;
  const ground=withEdits(...baked(ridge));
  for(const p of tiles.values()){
    if(p.x+p.span<55 || p.x>170 || p.z+p.span<-30 || p.z>65)continue;
    const xyz=hillGrid(ground,p).positions;
    for(let j=0;j<xyz.length;j+=3){
      const x=xyz[j],z=xyz[j+2],y=draw.sample(x,4,z)+4;
      maxCm=Math.max(maxCm,100*Math.abs(y-xyz[j+1]));
      if((x===p.x || x===p.x+p.span || z===p.z || z===p.z+p.span) && y>4)seams++;
      vertices++;
    }
  }
  console.log({vertices,seams,maxCm:metric(maxCm)});
  assert.ok(seams && maxCm<.21);
  draw.frame(new Map(),tiles,valley);
  const mask=()=>draw.texture.image.data.slice(2*512*256).filter((_,k)=>k%512>=256);
  const held=mask();
  assert.ok(held.some(Boolean));
  draw.hide(ridge.id);
  draw.frame(new Map(),tiles,ground);
  assert.deepEqual(mask(),held,"same slope coverage after landing");
  draw.frame(new Map(),tiles,valley);
  assert.ok(!mask().some(Boolean),"Undo restores the apron");
  assert.equal(draw.sample(0,4,0),0);
  // Keep the original face for the old picture pair. Also expose
  // fresh ranges with steep new upper faces at two landscape pitches.
  measureWear([mountain(24)]);
  for(const radius of [24,55]){
    const s=mountain(radius);
    s.pointsMm.push([s.radiusMm,4000,0]);
    measureWear(baked(s));
  }
}

function measureWear(edits){
  const r=withEdits(...edits),top=fieldReader(r).top;
  const wear={id:edits.length+1,op:"erode",pattern:"hydraulic",strength:3,radiusMm:6000,
    profile:{curve:"round",height:900,noise:65,scale:3000,core:45},
    pointsMm:[6000,9000,12000,15000].map(z=>[0,top(0,z),z])};
  const t=performance.now();
  wear.flow=transport(r,wear);
  const transportMs=performance.now()-t;
  const worn=withEdits(...edits,wear), after=fieldReader(worn).top;
  const live=sheet(), start=performance.now();
  live.update(r,wear);
  const paintMs=performance.now()-start;
  let cut=0,deposit=0,max=0;
  for(let x=-6000;x<=6000;x+=250)for(let z=0;z<=21000;z+=250) {
    const y=top(x,z), diff=after(x,z)-y;
    cut=Math.min(cut,diff);deposit=Math.max(deposit,diff);
    max=Math.max(max,Math.abs(live.lift(x/1000,y/1000,z/1000)*1000-diff)/10);
  }
  console.log({cut,deposit,maxCm:metric(max),transportMs:metric(transportMs),paintMs:metric(paintMs),activeCells:wear.flow.filter(Boolean).length,bytes:JSON.stringify(wear).length});
  assert.ok(cut<0 && deposit>0 && max<.2);
  assert.equal(top(6500,9000),after(6500,9000));
  assert.equal(wear.flow.reduce((a,b)=>a+b,0),0);
  // Size estimate for the report only. Never emit a new world format.
  const bits=row=>{
    const folded=row.map(d=>d<0?-2*d-1:d*2);
    return Math.min(row.length*11,...Array.from({length:11},(_,k)=>
      folded.reduce((n,v)=>n+1+k+(v>>k),0)));
  };
  const fixed=bits(wear.flow);
  const rows=Array.from({length:17},(_,i)=>4+bits(wear.flow.slice(i*17,i*17+17))).reduce((a,b)=>a+b);
  const raw=4+Math.ceil((wear.pointsMm.length*59+Math.min(rows,fixed))/8);
  console.log("Wear size estimate",{fixed,rows,raw,quoted:2+Math.ceil(4*raw/3)});
  const patch={x:0,z:8,span:8,edges:[.25,.25,.25,.25],surface:true,cy:0};
  const m=hillGrid(worn,patch), g=new T.BufferGeometry(), mesh=new T.Mesh(g);
  g.setAttribute("position",new T.BufferAttribute(m.positions,3));
  g.setAttribute("exposureMask",new T.BufferAttribute(m.wear,1,true));
  const exposed=new MountainDraw();
  assert.ok(!m.wear.some(Boolean));
  const meshes=new Map([["wear",mesh]]),plan=new Map([["wear",patch]]);
  assert.ok(exposed.frame(meshes,plan,worn));
  let worstByte=0;
  for(let k=0;k<m.wear.length;k++){
    const x=m.positions[k*3],z=m.positions[k*3+2],y=top(x*1000,z*1000)/1000;
    const expected=Math.min(255,Math.max(0,Math.round(-1250*live.lift(x,y,z))));
    worstByte=Math.max(worstByte,Math.abs(m.wear[k]-expected));
  }
  console.log("Wear exposure",{radius:edits[0].radiusMm/1000,layers:edits.length,painted:m.wear.filter(Boolean).length,worstByte});
  assert.ok(m.wear.some(Boolean)&&worstByte<=1);
  assert.equal(exposed.frame(meshes,plan,worn),false);
}

function measureStones(){
  const base=()=>4000;
  const results=[];
  for(const kind of kinds){
    const shape=specimen(kind,27);
    assert.deepEqual(shape,specimen(kind,27));
    assert.notDeepEqual(shape,specimen(kind,28));
    const pose={kind,seed:27,x:-7200,z:2400,yaw:75,radius:1770};
    const a=seated(shape,pose,base);
    const b=seated(shape,pose,(x,z)=>4000+(z-pose.z)*.91);
    const cs=Math.cos(pose.yaw*Math.PI/180),sn=Math.sin(pose.yaw*Math.PI/180);
    let foot=0,worst=0;
    for(let i=0;i<a.length;i+=3) {
      if(a[i+1]!==b[i+1]){assert.ok(shape.feet.includes(i/3));foot++;}
      const x=a[i]*1000-pose.x,z=a[i+2]*1000-pose.z;
      const err=Math.hypot(x*cs-z*sn-shape.xyz[i]*pose.radius,a[i+1]*1000-base()-shape.xyz[i+1]*pose.radius,
        x*sn+z*cs-shape.xyz[i+2]*pose.radius);
      worst=Math.max(worst,err);
    }
    assert.ok(worst<.001 && foot>0);
    const counts=[];
    for(const ix of [shape.indices,shape.middle,shape.far]){
      assert.ok(ix.every(i=>i>=0&&i<a.length/3));
      const edges=new Map();
      for(let j=0;j<ix.length;j+=3)for(let k=0;k<3;k++){
        const i=ix[j+k],other=ix[j+(k+1)%3];
        assert.notEqual(i,other);
        const edge=Math.min(i,other)*65536+Math.max(i,other);
        edges.set(edge,(edges.get(edge)??0)+(i<other?1:-1));
      }
      assert.ok([...edges.values()].every(v=>!v),"Open edge in "+kind);
      counts.push(ix.length/3);
    }
    const [near,middle,far]=counts;
    assert.ok(Math.abs(near-1500)<60 && Math.abs(middle-400)<35 && Math.abs(far-80)<8);
    results.push({kind,points:a.length/3,foot,near,middle,far,maxMm:worst});
  }
  console.table(results);
  const group=new T.Group(),crags=new Crags(group),steps=[];
  const f={group,blockout:{water:{crags},terrainRevision:0,soil:base,halfExtent:320000,interval:50},ready:true,
    note(){},setMode(){},rockStep(fn){steps.push(fn);},refuse(){},editorCamera:new T.PerspectiveCamera(),
    handles:{show(s){this.source=s;}}};
  const rocks=new RockTool(f,()=>{}),menu=new Map();
  rocks.actions(row=>menu.set(row.id,row));
  menu.get("fg-form-rock").act();
  const original=kinds.map((_,i)=>rocks.choice(i));
  menu.get("fg-rock-next").act();
  assert.ok(original.every((r,i)=>r.seed!==rocks.choice(i).seed));
  const pt=(x,z)=>new T.Vector3(x,4,z);
  for(let i=0;i<6;i++){menu.get("fg-rock-"+kinds[i]).act();rocks.begin(pt(i*5,0));rocks.end();}
  const mesh=group.getObjectByName("forge-chosen-rocks"), read=()=>mesh.geometry.attributes.position.array.slice();
  const before=read();
  const material={...T.ShaderLib.phong,uniforms:{}};
  mesh.material.onBeforeCompile(material);
  assert.ok(material.fragmentShader.includes("rockGrain")&&material.vertexShader.includes("specimenPosition"));
  const tiers=[];
  for(const distance of [4,20,80,20,4]){
    crags.viewer(pt(25,distance));
    const item=rocks.pieces.pieces[5];
    tiers.push(item.tier);
    assert.ok(crags.floor(25,0,20)>4);
    assert.deepEqual(read(),before);
  }
  assert.deepEqual(tiers,[0,1,2,1,0]);
  const originalMesh=mesh.geometry, normal=originalMesh.attributes.normal;
  const fixed=3*rocks.pieces.pieces[5].base, originalNormal=normal.array.slice(0,fixed);
  for(const [op,value] of [["z",2800],["turn",65],["size",1.3]]){
    rocks.handles(false);
    f.handles.source.preview(op,value);
    f.handles.source.commit(op,value);
    assert.equal(mesh.geometry,originalMesh,"one changed pose must preserve the batch");
    assert.deepEqual(read().slice(0,fixed),before.slice(0,fixed));
    assert.deepEqual(normal.array.slice(0,fixed),originalNormal);
    assert.ok(normal.updateRanges.every(r=>r.start===fixed&&r.count===before.length-fixed));
  }
  const r=rocks.selected;
  assert.equal(r.radius,1885);
  assert.equal(r.yaw,65);
  assert.equal(r.z,2800);
  const hit=rocks.aim(pt(25,2.8).setY(20),new T.Vector3(0,-1,0),pt(25,2.8));
  assert.ok(hit.y>4);
  assert.equal(rocks.pieces.pick(hit).id,5);
  assert.ok(Math.abs(crags.floor(25,2.8,24)-hit.y)<.001);
  assert.equal(crags.clear(25,4,2.8,1.6),false);
  menu.get("fg-rock-copy").act();rocks.begin(pt(30,3));rocks.end();
  assert.deepEqual(rocks.shape(r),rocks.shape(rocks.selected));
  menu.get("fg-rock-group").act();rocks.begin(pt(30,9));
  for(let i=1;i<=40;i++)rocks.move(pt(30+4*i,9));
  rocks.end();
  assert.ok(rocks.pieces.triangles<=triangleLimit && rocks.state.list.length>10);
  let most=0;
  for(let x=0;x<95;x+=2){
    crags.viewer(pt(x,7));
    most=Math.max(most,rocks.pieces.triangles);
    assert.ok(rocks.pieces.triangles<=triangleLimit);
    assert.ok(Math.abs(crags.floor(25,2.8,24)-hit.y)<.001);
  }
  console.log("crowded",rocks.state.list.length,"pieces",most,"maximum drawn triangles",tiers);
  for(let i=0;i<5;i++)steps.pop()(false);
  assert.deepEqual(read(),before);
  rocks.reset();
  assert.equal(crags.floor(25,0,24),-Infinity);
}
async function editorFixture(base){
  const {Forge}=await import("../sites/forge/src/forge.ts");
  const {Landforms}=await import("../sites/forge/src/voxel/mountain-tool.ts");
  const f=Object.create(Forge.prototype), group=new T.Group();
  const noop=()=>{}, material=new T.MeshLambertMaterial();
  let transports=0;
  Object.assign(f,{
    displayed:{recipe:base,history:base.edits.slice()}, requested:base.edits.length,historyLength:base.edits.length, group, built:true, view:{active:true},
    pen:{enabled:false,cancel:noop},elevation:{open:false,cancel:noop},building:null,fx:{},
    gizmo:{dragging:false,cancel:noop}, stroke:null, changes:[],cursor:0,
    kit:{controls:{add:noop,say:noop}},jobs:{async run(r,_,__,s){transports++;return [{fieldMs:1,flow:transport(r,s)}];}},
    blockout:{soil:(x,z)=>fieldReader(f.recipe()).top(x,z),halfExtent:320000,tool:null,
      terrainMaterial:()=>material,water:{crags:new Crags(group)}},
    strokeClock:{begin:noop,point:noop,drop:noop,release:noop},terrainSample:{invalidate:noop},radii:{},
    profile:{curve:"round",core:25,scale:3000,noise:60,height:1600},sculptScale:"Auto",softenPeaks:true,strength:2,
    setMode(mode){this.mode=mode;this.landforms.rocks.close();},note(){this.landforms.sync();},clearPreviews:noop,
    async schedule(history){
      this.historyLength=history.length;
      const edits=history.slice(0,this.requested);
      this.displayed={recipe:{...withEdits(...edits),edits},history,work:0};
    },
    refuse(why){throw Error(why);},toMm:p=>p.toArray().map(n=>Math.round(n*1000)),
  });
  group.scale.setScalar(.005);
  const l=f.landforms=new Landforms(f,noop);
  const frame=()=>l.frame(f.jobs,new Map(),{visible:false});
  return {f,l,frame,transports:()=>transports};
}
async function measureEditor(){
  // Real Forge stroke, cancellation, validation and Undo. Substitute the
  // scheduler and scene only. Browser mode below uses the real workers.
  const {groundMaterial}=await import("../sites/forge/src/weathering.ts");
  const ground=groundMaterial(), render=new MountainDraw();
  render.bind(ground);
  const source={...T.ShaderLib.lambert,uniforms:{}};
  ground.onBeforeCompile(source);
  assert.ok(source.vertexShader.includes("transformed.y += hill.x;"));
  assert.ok(source.vertexShader.includes("vLand = vec4(transformed,"));
  assert.ok(source.vertexShader.includes("vUp = objectNormal.y;"));
  assert.ok(source.fragmentShader.includes("vAlpine>0.")&&source.fragmentShader.includes("vec3 debris"));
  const slots=src=>Array.from(src.matchAll(/uniform (?:highp )?sampler\w+ ([^;]+);/g),m=>m[1].split(",").length).reduce((a,b)=>a+b,0);
  const vertex=slots(source.vertexShader),fragment=slots(source.fragmentShader);
  console.log("Declared terrain samplers before renderer chunks",{vertex,fragment});
  assert.ok(vertex+fragment<=15);
  const base=structuredClone(valley);
  const {f,l,frame,transports}=await editorFixture(base);
  const start=new T.Vector3(0,4,0);
  f.useForm("mountain");
  assert.equal(f.brushHeight,9600);
  l.toggle();f.radiusM=55;f.note();
  assert.equal(f.brushHeight,9600);
  l.toggle();
  assert.equal(f.brushHeight,22000);
  assert.ok(f.begin(start,0));
  l.hand(1);l.hand(1.1);
  assert.equal(l.peak.stroke.profile.height,42000);
  l.hand(1.02);
  assert.equal(l.peak.stroke.profile.height,26000);
  frame();
  assert.ok(l.draw.sample(0,4,0)>0);
  await f.undo();
  assert.equal(l.draw.sample(0,4,0),0);
  assert.equal(f.recipe(),base);
  assert.ok(f.begin(start,"mouse"));
  l.peak.turn(1);f.extend(new T.Vector3(35,4,0));frame();
  await f.end();
  const rangeSize=f.strokes;assert.ok(rangeSize>1);
  const recipe=f.recipe(),focus={x:0,z:0,minSpan:16};
  const prepared=await prepareStroke(recipe,{frame:strokeFrame(recipe).frame,from:0,removed:[],focus,prior:new Set(tilePlan(valley,[focus]).keys())});
  assert.ok(prepared.plan.keys.length);
  assert.deepEqual(normalize(JSON.parse(prepared.text)),normalize(recipe));
  assert.equal(f.recipe().edits[0].pointsMm.length,2);
  assert.equal(l.draw.sample(0,4,0),0);
  await f.undo();assert.equal(f.strokes,0);
  await f.redo();assert.equal(f.strokes,rangeSize);
  await f.undo();assert.equal(f.strokes,0);
  await l.apply({tool:"mountain",radiusMm:24000,heightMm:9600,pathMm:[[0,0]]});
  const single=f.strokes;assert.ok(single>1);
  l.wear();
  assert.ok(f.begin(new T.Vector3(0,f.blockout.soil(0,6000)/1000,6),"mouse"));
  f.extend(new T.Vector3(0,f.blockout.soil(0,14000)/1000,14));
  frame();
  await Promise.resolve();
  assert.equal(l.costs.storms,1);
  await f.end();
  assert.equal(transports(),1);
  assert.ok(f.recipe().edits.at(-1).flow.some(Boolean));
  await f.undo();assert.equal(f.strokes,single);
  await l.apply({tool:"rock",radiusMm:1450,kind:"basalt",seed:12,yaw:45,pathMm:[[45000,0]]});
  assert.equal(l.rocks.selected.seed,12);
  await f.undo();assert.equal(l.rocks.state.list.length,0);
  await f.redo();assert.equal(l.rocks.selected.seed,12);
  await f.undo();await f.undo();assert.equal(f.strokes,0);
  await l.apply({tool:"rock",radiusMm:1450,kind:"slate",seed:12,yaw:45,group:true,pathMm:[[45000,0],[55000,0]]});
  assert.equal(l.rocks.state.list.length,5);
  await f.undo();assert.equal(l.rocks.state.list.length,0);
  console.log("Forge gesture, cancel, release, cached transport, local commands and undo passed with in-memory scheduler");
}

async function editedFixture(){
  // Verify the current reader and actual Forge schedule/drain on a
  // separate in-memory fixture. No device or save operation is installed.
  const {recipeText}=await import("../sites/forge/src/voxel/recipe.ts");
  const {studio}=await import("../sites/forge/src/voxel/studio.ts");
  const {pack}=await import("../sites/forge/src/voxel/skin.ts");
  const {encodePatch}=await import("../sites/forge/src/voxel/skin-code.ts");
  const patch=encodePatch([2,...Array.from({length:81},(_,i)=>
    (i%9-4)**2+(Math.floor(i/9)-4)**2<=16?pack(i*5,45,7,7):0)]);
  const prior=mountain(24);
  prior.pointsMm=[[143000,4000,110000]];
  const base=normalize({...valley,edits:[prior,
    {id:8,op:"dig",radiusMm:1750,pointsMm:[[-99000,1800,30000],[-95000,1800,30000]]},
    {id:9,op:"smooth",strength:3,radiusMm:500,pointsMm:[[-99000,3500,30000]],skin:{patches:[patch]}}],
    studio:{...studio(),paint:{...original,season:287},plants:[{kind:"treeA",x:5000,z:40000,
      form:{model:0},origin:[-210,110],lift:350,turn:30}],marks:[{kind:"outcrop",points:[[0,42000,4000]],
      radius:3000,formation:{stone:"granite",seed:5,density:75,rise:100}}]}});
  assert.equal(base.format,31);
  const originalText=recipeText(base);
  const {f,l,frame}=await editorFixture(base);
  delete f.schedule; // use real Forge.schedule and drain
  let revisions=0;
  f.replace=async function(recipe,history,_,kind,save,valid,resizing,from){
    const verified=await prepareStroke(recipe,{frame:strokeFrame(recipe).frame,from,removed:this.recipe().edits.slice(from)});
    assert.equal(verified.text,recipeText(recipe));
    const reopened=normalize(JSON.parse(verified.text));
    assert.equal(reopened.format,31);
    assert.deepEqual(reopened.edits.slice(0,3),base.edits);
    assert.deepEqual(reopened.studio,base.studio);
    if(kind==="commit")this.changes.splice(this.cursor);
    this.displayed={recipe,history,work:verified.work};
    this.blockout.terrainRevision=++revisions;
    return true;
  };
  return {f,l,frame,base,originalText,recipeText,get revisions(){return revisions;}};
}

async function tour(pressOnly=false){
  const {createLandformsTour}=await import("../sites/forge/src/voxel/mountain-tour.ts");
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,1,.05,100);
  const started=performance.now(),stop=createLandformsTour(),createMs=performance.now()-started;
  scene.add(stop.root);
  stop.root.position.set(.12,.85,-1.1);
  stop.root.rotation.y=.23;
  camera.position.set(.12,1.65,.2);
  camera.lookAt(stop.root.position);
  scene.updateMatrixWorld(true);
  const advance=(xr=true)=>stop.frame(camera,xr,1/72);
  const run=id=>{
    const action=stop.actions.find(a=>a.id==="fg-tour-"+id);
    assert.ok(action&&!action.hidden?.(),id);
    action.act();
  };
  const mesh=stop.root.getObjectByName("forge-tour-valley");
  const positions=()=>mesh.geometry.attributes.position.array.slice();
  const y=(x,z)=>mesh.geometry.attributes.position.getY((44+z)*129+64+x);
  const stone=()=>stop.root.getObjectByName("forge-chosen-rocks");
  const vertices=()=>stone().geometry.attributes.position.array.slice();
  const ray=(x,z,h=80)=>new T.Ray(stop.root.localToWorld(new T.Vector3(x,h,z)),new T.Vector3(0,-1,0));
  const shader={...T.ShaderLib.lambert,uniforms:{}};
  mesh.material.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes("float vAlpine="));
  advance();
  const bare=positions(),low=y(-25,0);
  assert.equal(stop.canUndo,false);
  assert.equal(stop.press(1,ray(80,3),1.65),false);
  stop.move(1,ray(-25,0),1.65);
  const start=performance.now();
  assert.ok(stop.press(1,ray(-25,0),1.65));
  const pressMs=performance.now()-start;
  const first=y(-25,0);
  assert.ok(first>low+5);
  stop.move(1,ray(-25,0,91),1.76);
  const high=y(-25,0);
  assert.ok(high>first+6);
  assert.equal(stop.press(2,ray(30,12)),false);
  stop.move(2,ray(30,12));
  assert.equal(stop.release(2),false);
  assert.equal(y(-25,0),high);
  stop.move(1,ray(-25,0,85),1.7);
  assert.ok(y(-25,0)<high&&y(-25,0)>first);
  stop.undo();
  assert.equal(stop.owner,undefined);
  assert.deepEqual(positions(),bare);
  assert.ok(!stop.canUndo&&!stop.canRedo);

  if(pressOnly){stop.dispose();return pressMs;}

  // The example uses the same tools and leaves two independent steps.
  run("show");
  assert.ok(stop.showing);
  const timings=[];
  for(let i=0;i<450&&stop.showing;i++){
    const now=performance.now();advance();
    timings.push(performance.now()-now);
  }
  const sorted=timings.slice().sort((a,b)=>a-b);
  const worst=Math.max(...timings);
  console.log("CPU only, ms",{create:metric(createMs),press:metric(pressMs),frames:timings.length,
    p50:metric(sorted[Math.floor(sorted.length*.5)]),p95:metric(sorted[Math.floor(sorted.length*.95)]),
    max:metric(worst),worstFrame:timings.indexOf(worst)});
  assert.ok(!stop.showing&&stop.rockCount===1);
  const ridge=positions(),column=vertices(),kind=stone().geometry.attributes.rockKind;
  assert.ok(kind.array.every(v=>v===3));
  assert.ok(y(-33,-7)>20&&y(31,-7)>9);
  assert.ok(ridge.every(Number.isFinite)&&column.every(Number.isFinite));
  run("undo");assert.equal(stop.rockCount,0);assert.deepEqual(positions(),ridge);
  run("undo");assert.deepEqual(positions(),bare);assert.ok(!stop.canUndo);
  run("redo");run("redo");
  assert.deepEqual(positions(),ridge);assert.deepEqual(vertices(),column);
  // Aim at the real violet ring in world space on the turned table.
  advance();
  const handle=stop.root.getObjectByName("forge-transform");
  assert.ok(handle?.parent.visible);
  const centre=handle.parent.getWorldPosition(new T.Vector3());
  const radius=handle.getWorldScale(new T.Vector3()).x*1.22;
  const normal=camera.position.clone().sub(centre).normalize();
  const right=camera.up.clone().cross(normal).normalize();
  const up=normal.clone().cross(right);
  const ring=v=>new T.Ray(camera.position.clone(),centre.clone().addScaledVector(v,radius).sub(camera.position).normalize());
  assert.ok(stop.press(8,ring(right)));
  stop.move(8,ring(up));
  assert.notDeepEqual(vertices(),column);
  stop.release(8);
  stop.undo();
  assert.deepEqual(vertices(),column);
  advance();
  // Select from the bed, and keep that hand through release.
  run("rock-select");advance();
  assert.ok(stop.press(11,ray(15,21)));
  assert.equal(stop.owner,11);
  assert.ok(stop.release(11));
  run("rock-copy");
  advance();
  assert.ok(stop.press(7,ray(-28,24)));
  stop.release(7);
  assert.equal(stop.rockCount,2);
  const local=stone().geometry.attributes.specimenPosition.array,half=local.length/2;
  assert.deepEqual(local.slice(0,half),local.slice(half));
  const paired=vertices();
  run("mountain");
  assert.ok(stop.press(0,ray(-28,24)));
  assert.ok(stop.wheel(3));
  stop.move(0,ray(10,19));
  const held=positions(),heldRocks=vertices();
  assert.notDeepEqual(heldRocks,paired);
  assert.ok(stop.release(0));
  assert.deepEqual(positions(),held);
  assert.deepEqual(vertices(),heldRocks);
  assert.notDeepEqual(vertices(),paired);
  stop.undo();
  assert.deepEqual(positions(),ridge);
  assert.deepEqual(vertices(),paired);
  assert.ok(stop.canRedo);
  run("form-rock");
  run("rock-next");
  run("rock-limestone");
  assert.ok(stop.press(1,ray(-42,12)));
  stop.cancel();
  assert.ok(stop.canRedo);
  assert.deepEqual(vertices(),paired);
  assert.ok(stop.press(1,ray(-42,12)));
  stop.release(1);
  assert.ok(!stop.canRedo&&stop.rockCount===3);
  run("rock-group");
  assert.ok(stop.press(1,ray(-39,31)));
  stop.move(1,ray(38,31));
  stop.release(1);
  const groupCount=stop.rockCount-3;
  assert.ok(groupCount>3);
  stop.undo();
  assert.equal(stop.rockCount,3);
  while(stop.canUndo)stop.undo();
  assert.deepEqual(positions(),bare);
  assert.equal(stop.rockCount,0);
  let disposed=0,shared=0;
  mesh.geometry.addEventListener("dispose",()=>disposed++);
  shader.uniforms.coatNoise.value.addEventListener("dispose",()=>shared++);
  stop.dispose();stop.dispose();
  assert.equal(disposed,1);
  assert.equal(shared,0);
  assert.ok(!scene.children.length&&!stop.root.children.length);
  assert.equal(stop.press(1,ray(0,0)),false);
  console.log("Quest table",{liftMetres:metric(high-first),groupCount,triangles:mesh.geometry.index.count/3,
    localRockPoints:half/3,heldReleaseAndUndo:"exact",disposed});

  // Exercise every silhouette on the same changing bed, including
  // the downward-only seating rule on a steep bank.
  const {fitHeight}=await import("../sites/forge/src/rock-shape.ts");
  for(const kind of kinds){
    const r={kind,seed:27,x:12300,z:-7800,radius:4800,yaw:65},shape=specimen(kind,r.seed);
    const bed=(x,z)=>4000+.88*(x-r.x)-.37*(z-r.z);
    const flat=()=>4000,xyz=seated(shape,r,flat),fixed=xyz.slice();
    assert.equal(fitHeight(shape,r,flat,xyz),false);
    assert.equal(fitHeight(shape,r,bed,xyz),true);
    const feet=new Set(shape.feet);
    for(let i=0;i<xyz.length;i+=3){
      const height=feet.has(i/3)?Math.fround((bed(Math.round(xyz[i]*1000),Math.round(xyz[i+2]*1000))-60)*.001):Infinity;
      assert.equal(xyz[i+1],Math.min(fixed[i+1],height));
      assert.equal(xyz[i],fixed[i]);assert.equal(xyz[i+2],fixed[i+2]);
    }
    assert.equal(fitHeight(shape,r,bed,xyz),false);
    fitHeight(shape,r,flat,xyz);assert.deepEqual(xyz,fixed);
  }
  console.log("Restored rock beds",kinds.length);

  const fixture=await editedFixture();
  const {f,l,frame,recipeText,base,originalText}=fixture;
  const point=(x,z)=>new T.Vector3(x,4,z);
  f.useForm("mountain");
  f.radiusM=32;f.note();
  assert.ok(f.begin(point(-33,-7),0));
  l.hand(1);l.hand(1.08);
  f.extend(point(0,-16));f.extend(point(33,-7));frame();
  await f.end();
  const peakText=recipeText(f.recipe()),added=f.strokes-base.edits.length;
  assert.ok(added>1);
  await l.apply({tool:"rock",kind:"basalt",seed:27,radiusMm:4800,yaw:30,pathMm:[[15000,21000]]});
  assert.equal(l.rocks.state.list.length,1);
  assert.equal(recipeText(f.recipe()),peakText);
  await f.undo();assert.equal(l.rocks.state.list.length,0);
  assert.equal(recipeText(f.recipe()),peakText);
  await f.undo();assert.equal(recipeText(f.recipe()),originalText);
  await f.redo();await f.redo();
  assert.equal(l.rocks.selected.seed,27);
  assert.equal(recipeText(f.recipe()),peakText);
  await f.undo();await f.undo();
  assert.equal(recipeText(f.recipe()),originalText);
  assert.equal(recipeText(base),originalText);
  console.log("Current format",{format:base.format,existingStrokes:base.edits.length,added,revisions:fixture.revisions,
    restoredBytes:Buffer.byteLength(originalText),savedRockBytes:0});
}

async function edges(){
  const {TerrainMesh}=await import("../sites/forge/src/visibility.ts");
  const {f,l,base,recipeText,originalText}=await editedFixture();
  const focus=[{x:108,z:110,minSpan:8}], tiles=tilePlan(base,focus);
  // Two 16 m tiles meet a 32 m tile at the shoulder of the earlier peak.
  const x=160,z=112, meshes=new Map(), bounds=new Map();
  for(const [key,t] of tiles){
    if(x<t.x || x>t.x+t.span || z<t.z || z>t.z+t.span)continue;
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.BufferAttribute(hillGrid(base,t).positions,3));
    g.computeBoundingBox();
    meshes.set(key,new TerrainMesh(g));
    bounds.set(key,g.boundingBox.clone());
  }
  assert.deepEqual([...meshes.keys()].map(k=>tiles.get(k).span).sort(),[16,16,32]);
  const frame=()=>l.frame(f.jobs,meshes,{visible:false},tiles);
  const point=u=>new T.Vector3(u,f.blockout.soil(u*1000,z*1000)/1000,z);
  const read=()=>f.group.getObjectByName("forge-chosen-rocks").geometry.attributes;
  const rock={tool:"rock",kind:"basalt",seed:27,radiusMm:4800,yaw:30};
  await l.apply({...rock,kind:"slate",radiusMm:1500,pathMm:[[160000,104000]]});
  const slate=read().position.array.slice(), local=read().specimenPosition.array.slice();
  f.useForm("mountain");f.radiusM=32;f.note();
  function fold(){
    assert.ok(f.begin(point(x),0));
    l.hand(1);
    for(const u of [x+46.08,x,x+46.08,x])f.extend(point(u));
    frame();
    l.hand(1.07);frame();
  }
  const restored=()=>{
    for(const [k,m] of meshes)assert.deepEqual(m.geometry.boundingBox,bounds.get(k));
    assert.equal(l.draw.sample(x,4,z),0);
  };
  fold();f.cancel();restored();
  assert.equal(recipeText(f.recipe()),originalText);
  assert.deepEqual(read().position.array,slate);
  fold();
  const live=new Map();
  for(const [key,m] of meshes){
    const p=m.geometry.attributes.position.array;
    const heights=Float64Array.from({length:p.length/3},(_,i)=>
      p[3*i+1]+l.draw.sample(p[3*i],p[3*i+1],p[3*i+2]));
    live.set(key,heights);
    const high=Math.max(...heights);
    assert.ok(high<=m.geometry.boundingBox.max.y,
      JSON.stringify({key,high,limit:m.geometry.boundingBox.max.y}));
    const camera=new T.OrthographicCamera(-40,40,.01,-.01,.1,100);
    camera.position.set(x,high,z+50);camera.updateMatrixWorld();
    const view=new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    assert.ok(m.intersectsFrustum(view));
  }
  await f.end();restored();frame();
  const up=read().position.array.slice();
  assert.deepEqual(read().specimenPosition.array,local);
  assert.ok(up[1]>slate[1]);
  const after=f.recipe(), raised=recipeText(after), plan=tilePlan(after,focus);
  assert.ok(after.edits.length>base.edits.length+1);
  const finished=new Map();
  let max=0,vertices=0,seam=0;
  for(const [key,a] of live){
    assert.ok(plan.has(key));
    const p=hillGrid(after,plan.get(key)).positions;
    const b=Float64Array.from(a,(_,i)=>p[3*i+1]);
    finished.set(key,b);
    for(let i=0;i<a.length;i++)max=Math.max(max,Math.abs(a[i]-b[i]));
    vertices+=a.length;
  }
  // The finer border includes a midpoint between each coarse pair.
  const coarse=[...live.keys()].find(k=>tiles.get(k).span===32);
  for(const rows of [live,finished]){
    const c=rows.get(coarse);
    for(const [key,fine] of rows){
      if(key===coarse)continue;
      const offset=tiles.get(key).z-tiles.get(coarse).z;
      for(let j=0;j<=32;j++){
        const v=offset+j/2;
        const expected=(c[33*Math.floor(v)]+c[33*Math.ceil(v)])/2;
        seam=Math.max(seam,Math.abs(expected-fine[33*j+32]));
      }
    }
  }
  // A lift after the sweep scales the existing page. Native layers
  // each round again at the new height. Keep the total below 1 cm.
  assert.ok(seam<.00001 && max<.01,JSON.stringify({seam,max}));

  f.camera=new T.PerspectiveCamera();
  f.gizmo.show=function(s){this.source=s;};
  f.blockout.interval=1;
  await l.apply({...rock,pathMm:[[159750,112000]]});
  const shape=read().specimenPosition.array.slice(), before=read().position.array.slice();
  assert.deepEqual(before.slice(0,up.length),up);
  l.rocks.handles(false);
  f.handles.source.preview("x",500);
  const moved=read().position.array.slice();
  f.handles.source.commit("x",500);
  assert.equal(l.rocks.selected.x,160250);
  assert.deepEqual(read().specimenPosition.array,shape);
  assert.deepEqual(read().position.array,moved);
  assert.deepEqual(moved.slice(0,up.length),up);
  assert.notDeepEqual(moved,before);
  await assert.rejects(l.apply({...rock,pathMm:[[320001,112000]]}),/on the map/);
  assert.equal(recipeText(f.recipe()),raised);
  await f.undo();assert.deepEqual(read().position.array,before);
  await f.undo();assert.deepEqual(read().position.array,up);
  assert.equal(recipeText(f.recipe()),raised);
  await f.undo();frame();assert.equal(recipeText(f.recipe()),originalText);
  assert.deepEqual(read().position.array,slate);
  await f.redo();frame();assert.equal(recipeText(f.recipe()),raised);
  assert.deepEqual(read().position.array,up);
  await f.redo();assert.deepEqual(read().position.array,before);
  await f.redo();assert.deepEqual(read().position.array,moved);
  assert.deepEqual(read().specimenPosition.array,shape);
  await f.undo();await f.undo();await f.undo();frame();
  assert.deepEqual(read().position.array,slate);
  await f.undo();assert.equal(l.rocks.state.list.length,0);
  assert.equal(recipeText(f.recipe()),originalText);
  assert.equal(recipeText(base),originalText);
  console.log("Tile junction",{vertices,seamCm:metric(seam*100),heldToReleasedCm:metric(max*100),
    slatePoints:local.length/3,basaltPoints:(shape.length-local.length)/3,
    format:base.format,restoredBytes:Buffer.byteLength(originalText)});
}

// Keep the ordinary valueNoise path as an independent reference for
// the rolling noise cells. Reuse both pages through seed and pitch changes.
function compareCorners(){
  const cached=sheet(),direct=sheet(),prepare=direct.prepare;
  direct.prepare=function(...args){prepare.apply(this,args);this.corners=undefined;};
  let pages=0;
  for(const [radius,seed,district,x] of [
    [8,1,undefined,0],[16,2,[0,0],-314000],[24,6543,[4,-8],104000],
    [32,1,undefined,-25000],[55,1,[0,0],0],[55,2,[0,0],0],
    [55,123,[-2147483648,2147483647],0],[55,123,[2147483647,-2147483648],285000],
    [120,3,undefined,0],[256,1,[9,-4],-220000],[512,1,[1,1],0],
  ]){
    const world={...valley,seed,district},s=mountain(radius);
    const ribs=()=>s.profile.pitchMm?new Range(s,world):undefined;
    const a=ribs(),b=ribs();
    s.pointsMm=[];
    for(const d of [0,12000,0,46080,0]){
      const u=x+(x>160000?-d:d);
      s.pointsMm=[...s.pointsMm,[u,4000,-16000]];
      cached.update(world,s,a);
      direct.update(world,s,b);
      assert.deepEqual(cached.waves,direct.waves);
      assert.deepEqual(cached.data,direct.data);
      assert.equal(cached.riseScale,direct.riseScale);
      pages++;
    }
  }
  assert.ok(cached.corners.some(Boolean));
  console.log("Identical noise, displacement and bounds",pages);
}

// Run once per fresh process. Only this mode wraps methods. No timers
// inside the per-node loops or changes to the normal trial thresholds.
async function profile(){
  const {MountainTable}=await import("../sites/forge/src/voxel/mountain-table.ts");
  const samples={},restore=[];
  for(const [type,name] of [[MountainSheet,"base"],[Range,"paint"],[MountainTable,"write"]]){
    const proto=type.prototype,run=proto[name];
    restore.push(()=>{proto[name]=run;});
    samples[name]=[];
    proto[name]=function(...args){
      const t=performance.now(),answer=run.apply(this,args);
      samples[name].push(performance.now()-t);
      return answer;
    };
  }
  try{
    const press=await tour(true);
    // One write constructed the table, the next displayed the press.
    const initial={press:metric(press),base:metric(samples.base[0]),paint:metric(samples.paint[0]),
      write:metric(samples.write[1])};
    const stats=values=>{
      values.sort((a,b)=>a-b);
      return [values[Math.floor(values.length*.5)],values[Math.floor(values.length*.95)],values.at(-1)].map(metric);
    };
    const pass=count=>{
      const times=[],base=[],paint=[];
      for(let i=0;i<count;i++){
        samples.base.length=samples.paint.length=0;
        const result=sweep(72);
        // Exclude the prepared press and final vertical-only lift.
        times.push(...result.times.slice(1));
        base.push(...samples.base.slice(1,result.times.length));
        paint.push(...samples.paint.slice(1,result.times.length));
      }
      return {frames:times.length,total:stats(times),base:stats(base),paint:stats(paint)};
    };
    console.log(JSON.stringify({ms:["median","p95","max"],initial,first:pass(1),repeated:pass(5)}));
  }finally{for(const undo of restore)undo();}
  compareCorners();
}

if(process.argv[2]==="--profile")await profile();
if(process.argv[2]==="--edges")await edges();
if(process.argv[2]==="--tour")await tour();
if (process.argv[2]==="--measure") {await measureEditor();measure();measureStones();outline();}
if(process.argv[2]==="--outline")outline();

async function trial(dist,folder,device,part) {
  const {chromium}=await import("playwright-core");
  const {SEALED,GRAPHICS,fulfill}=await import("./lib.mjs");
  const {headset,origin,serveForge}=await import("./forge-seat-page.mjs");
  const started=Date.now(), xr=device==="headset";
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const errors=[], name=s=>join(folder,[device,part,s].join("-"));
  try {
    const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1600:1280,height:900}});
    await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
    if(xr)await headset(ctx);
    await serveForge(ctx,dist);
    const fixture=part==="wear"?withEdits(mountain(24)):structuredClone(valley);
    fixture.studio={blocks:[],lights:[],sky:0x637184,fill:115,sun:195,azimuth:45,elevation:50,surface:"natural"};
    await ctx.route(origin+"/valley.json",route=>fulfill(route,{status:200,contentType:"application/json",body:JSON.stringify(fixture)}));
    await ctx.addInitScript(()=>{if(window===top)localStorage.setItem("kit:seen","1");});
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on("pageerror",error=>errors.push(error.message));
    page.on("console",m=>{if(/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))errors.push(m.text().slice(0,1200));});
    const ev=(fn,arg)=>page.evaluate(fn,arg);
    const settle=()=>page.waitForFunction(()=>{
      const f=window.__forge.theForge();
      return f.ready && !f.refining && !f.switching && !f.pending && !f.transitioning;
    });
    const shot=async label=>{
      await ev(()=>window.frame());
      await page.screenshot({path:name(label)+".png"});
    };
    const look=async ([x,y,z],wide,pitch,turn=0)=>ev(([x,y,z,wide,pitch,turn])=>{
      const f=window.__forge.theForge(), g=f.group, camera=f.camera;
      // Move only the table. Use the same view in both halves of a pair.
      f.view.stopArrival();
      const q=g.quaternion.clone().setFromRotationMatrix(camera.matrixWorld);
      const eye=g.position.clone().setFromMatrixPosition(camera.matrixWorld);
      g.quaternion.copy(q);
      g.rotateX(pitch);
      g.rotateY(turn);
      g.scale.setScalar(2.1/wide);
      g.position.copy(eye).add(eye.clone().set(0,0,-2).applyQuaternion(q))
        .sub(eye.clone().set(x,y,z).applyQuaternion(g.quaternion).multiplyScalar(g.scale.x));
      g.updateMatrixWorld(true);
    },[x,y,z,wide,pitch,turn]);

    const frameView=async enabled=>{
      await page.goto(origin+"/?recipe=/valley.json"+(enabled?"&landforms=1":""));
      await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]);
      await settle();
      if(xr){
        await ev(()=>window.__xr.position.set(0,1.6,0));
        if(!await ev(()=>window.__nswpTest.state.xr==="presenting"))
          await page.getByLabel("Forge workspace",{exact:true}).locator('[data-tool="VR"]').click();
        await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
        await settle();
      }
      assert.equal(await ev(()=>{
        const f=window.__forge.theForge();
        f.kit.closeEditor?.();
        if(!f.view.active)f.toggleView(true);
        return !!f.landforms;
      }),enabled);
      await page.waitForFunction(()=>window.__forge.theForge().view.active);
      await settle();
      await ev(()=>{
        const f=window.__forge.theForge(), scene=f.kit.scene, previous=scene.onAfterRender;
        f.kit.closeEditor?.();
        const waiting=[];
        window.frame=()=>new Promise(resolve=>waiting.push(resolve));
        scene.onAfterRender=function(renderer,scene,camera,...args){
          previous.call(this,renderer,scene,camera,...args);
          if(renderer.xr.isPresenting ? camera!==renderer.xr.getCamera() : renderer.getRenderTarget())return;
          for(const resolve of waiting.splice(0))resolve(performance.now());
        };
        window.terrainSamplers=()=>{
          const renderer=f.renderer,gl=renderer.getContext(),counts=[];
          const samplers=new Set([gl.SAMPLER_2D,gl.SAMPLER_2D_ARRAY,gl.SAMPLER_3D,gl.SAMPLER_CUBE,
            gl.SAMPLER_2D_SHADOW,gl.SAMPLER_2D_ARRAY_SHADOW,gl.SAMPLER_CUBE_SHADOW,
            gl.INT_SAMPLER_2D,gl.UNSIGNED_INT_SAMPLER_2D]);
          for(const p of renderer.info.programs??[]){
            const program=p.program;
            if(!program||!gl.isProgram(program)||!gl.getUniformLocation(program,"peakMap"))continue;
            let n=0;
            for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
              const uniform=gl.getActiveUniform(program,i);
              if(uniform&&samplers.has(uniform.type))n+=uniform.size;
            }
            counts.push(n);
          }
          return counts;
        };
        window.point=(x,z)=>new f.brush.position.constructor(x,f.blockout.soil(x*1000,z*1000)/1000,z);
        window.probes=(x0,z0,radius)=>{
          // Sample actual rendered triangle vertices over the footprint.
          // Evaluating the shader at arbitrary interior points would skip
          // the linear interpolation of the displayed triangles.
          const readings=[];
          for(const mesh of f.meshes.values()){
            const g=mesh.geometry,box=g.boundingBox;
            if(box && (box.min.x>x0+radius||box.max.x<x0-radius||box.min.z>z0+radius||box.max.z<z0-radius))continue;
            const xyz=g.attributes.position.array,ix=g.index.array;
            const start=g.drawRange.start,count=Math.min(g.drawRange.count,ix.length-start);
            const stride=3*Math.max(1,Math.floor(count/240));
            for(let j=start;j<start+count;j+=stride){
              const k=3*ix[j],x=xyz[k],y=xyz[k+1],z=xyz[k+2];
              if(Math.abs(x-x0)>radius||Math.abs(z-z0)>radius)continue;
              const lift=f.landforms.draw.sample(x,y,z);
              const byte=(g.attributes.exposureMask?.array[ix[j]]??0)-1250*lift;
              readings.push([x,z,y+lift,Math.min(255,Math.max(0,Math.round(byte)))]);
            }
          }
          return readings.filter((_,i)=>i%Math.max(1,Math.ceil(readings.length/768))===0);
        };
      });
      if(part==="mountain")await look([76,14,0],235,.42);
      if(part==="wear")await look([0,8,10],26,.64);
      if(part==="rocks")await look([0,6,0],38,.2);
      await settle();
      await page.waitForFunction(()=>!window.__forge.theForge().kit.crossingActive?.());
      // The crossing can already be down while the canvas is still fading.
      await page.waitForTimeout(1250);
      await settle();
      await ev(async()=>{for(let i=0;i<4;i++)await window.frame();});
      await shot(enabled?"on":"off");
      return ev(()=>window.__nswpTest.drawn?.()?.calls);
    };
    const offDraws=await frameView(false), onDraws=await frameView(true);
    const report={part,device,offDraws,onDraws,source:"scripted Forge contacts, rendered frames, CPU displacement vs finished mesh at probes"};
    if(part==="rocks")await stones(ev,shot,report,look);
    else {
      const peak=part==="mountain";
      await ev(peak=>{
        const f=window.__forge.theForge();
        if(peak){
          f.useForm("mountain");f.radiusM=55;f.note();
          f.brush.position.copy(window.point(16,0));f.brush.visible=true;
        }else f.landforms.wear();
      },peak);
      await page.waitForTimeout(300);
      // Exercise cancellation before a real release. No world or history changes.
      assert.ok(await ev(peak=>{
        const f=window.__forge.theForge(), was=JSON.stringify(f.recipe());
        if(!f.begin(peak?window.point(16,0):window.point(0,6),"mouse"))throw Error(f.refused.why);
        f.cancel();
        return !f.landforms.live && JSON.stringify(f.recipe())===was;
      },peak));
      report.firstMs=await ev(async ({peak,xr})=>{
        const f=window.__forge.theForge(), at=peak?window.point(16,0):window.point(0,6);
        const start=performance.now();
        if(!f.begin(at,"mouse"))throw Error(f.refused.why);
        if(peak&&xr)f.landforms.hand(1);
        let end=await window.frame();
        while(!peak && !f.landforms.costs.storms){
          if(end-start>4000)throw Error("No Wear away preview in four seconds");
          end=await window.frame();
        }
        return end-start;
      },{peak,xr});
      if(peak){
        await shot("lift-1");
        const lift=steps=>ev(async ({steps,xr})=>{
          const f=window.__forge.theForge(), peak=f.landforms.peak;
          let worst=0, last=await window.frame();
          for(const step of steps){
            if(xr)f.landforms.hand(1+step*.05*55*f.group.scale.x);
            else {
              const height=peak.stroke.profile.height;
              f.renderer.domElement.dispatchEvent(new WheelEvent("wheel",{deltaY:-step*120,bubbles:true,cancelable:true}));
              if(peak.stroke.profile.height===height)throw Error("Wheel did not lift");
            }
            const now=await window.frame();
            worst=Math.max(worst,now-last);
            last=now;
          }
          return worst;
        },{steps,xr});
        report.longestLiftMs=await lift(xr?[1,2,3,4]:[1,1,1,1]);
        await shot("lift-2");
        report.longestLiftMs=Math.max(report.longestLiftMs,await lift(xr?[5,6,7,8]:[1,1,1,1]));
        await shot("lift-3");
        await lift(xr?[7,6,5,4]:[-1,-1,-1,-1]);
      }
      report.longestDragMs=await ev(async peak=>{
        const f=window.__forge.theForge();
        let worst=0,last=await window.frame();
        for(let i=1;i<=12;i++){
          f.extend(peak?window.point(16+i*10,-18*(1-Math.abs(i/6-1))):window.point(0,6+i*.75));
          const now=await window.frame();
          worst=Math.max(worst,now-last); last=now;
        }
        return worst;
      },peak);
      if(!peak)await page.waitForFunction(()=>{
        const l=window.__forge.theForge().landforms;
        return !l.storm && !l.waiting;
      });
      await shot("held");
      report.heldDraws=await ev(()=>window.__nswpTest.drawn?.()?.calls);
      Object.assign(report,await ev(async peak=>{
        const f=window.__forge.theForge(), n=f.strokes;
        const points=peak?[...window.probes(16,0,55),...window.probes(76,-18,55),...window.probes(136,0,55)]:window.probes(0,10,6);
        const start=performance.now();
        await f.end();
        const finishMs=await window.frame()-start;
        if(f.strokes!==n+f.landforms.stride(f.recipe().edits,n,true))throw Error(f.refused.why||"No stroke");
        const diff=points.map(([x,z,y])=>Math.abs(window.point(x,z).y-y)*100);
        if(!diff.length||!diff.every(Number.isFinite))throw Error("Missing surface");
        let exposure;
        if(!peak){
          const held=new Map(points.map(([x,z,,byte])=>[x+","+z,byte]));
          let compared=0,heldPainted=0,finishedPainted=0,maxByte=0,total=0;
          for(const mesh of f.meshes.values()){
            const {position,exposureMask}=mesh.geometry.attributes;
            if(!exposureMask)continue;
            for(let i=0;i<position.count;i++){
              const x=position.getX(i),z=position.getZ(i);
              if(Math.abs(x)>6||Math.abs(z-10)>6)continue;
              const key=x+","+z,b=held.get(key);
              if(b===undefined)continue;
              held.delete(key);
              const a=exposureMask.array[i],error=Math.abs(a-b);
              compared++;heldPainted+=Number(b>0);finishedPainted+=Number(a>0);
              maxByte=Math.max(maxByte,error);total+=error;
            }
          }
          if(!compared)throw Error("No shared wear vertices");
          exposure={compared,heldPainted,finishedPainted,maxByte,meanByte:total/compared};
        }
        const counts=window.__nswpTest.drawn?.();
        return {finishMs,exposure,probes:diff.length,maxCm:Math.max(...diff),meanCm:diff.reduce((a,b)=>a+b)/diff.length,
          finishedDraws:counts?.calls,
          bytes:JSON.stringify(f.recipe().edits.slice(n)).length,...f.landforms.costs};
      },peak));
      await shot("released");
      if(peak){
        await look([63,13,18],135,.13,-.6); await shot("foot");
        await look([76,14,0],260,.25,.15); await shot("valley");
        writeFileSync(name("outline-200m")+".png",Buffer.from(await ev(silhouette),"base64"));
        await look([76,15,-6],210,.065,0);await shot("across");
        // Same material controls as Ground & rock. No change to the recipe.
        await ev(p=>window.__forge.theForge().blockout.terrainMaterial(false).paint(p),{...original,geology:{...highland,snow:23000}});
        await shot("snow");
        await ev(p=>window.__forge.theForge().blockout.terrainMaterial(false).paint(p),original);
      }
      assert.deepEqual(await ev(async ()=>{const f=window.__forge.theForge();await f.undo();return f.recipe().edits;}),fixture.edits);
    }
    report.terrainSamplers=await ev(()=>window.terrainSamplers());
    report.errors=errors;
    report.elapsedMs=Date.now()-started;
    writeFileSync(name("measurements")+".json",JSON.stringify(report,null,2)+"\n");
    console.log(report);
    assert.deepEqual(errors,[]);
    assert.ok(report.terrainSamplers.length && Math.max(...report.terrainSamplers)<=16,"Ground sampler count");
  } finally { await browser.close(); }
}

if(!["--measure","--outline","--tour","--edges","--profile"].includes(process.argv[2])){
  const [dist,out,device,part]=process.argv.slice(2);
  assert.ok(dist && out && ["desk","headset"].includes(device),"Give <dist> <out> desk|headset [mountain|wear|rocks]");
  mkdirSync(out,{recursive:true});
  for(const which of part?[part]:["mountain","wear","rocks"]){
    assert.ok(["mountain","wear","rocks"].includes(which));
    const timer=setTimeout(()=>{console.error(which+" exceeded 59 s");process.exit(2);},59000);
    try {await trial(resolve(dist),resolve(out),device,which);} finally {clearTimeout(timer);}
  }
}

async function stones(ev,shot,report,look) {
  await ev(async ()=>{
    const f=window.__forge.theForge(), rocks=f.landforms.rocks;
    rocks.open();
    window.place=async (r,x,z,group=false)=>{
      rocks.hold(r,group);
      if(!f.begin(window.point(x,z),"mouse"))throw Error("Rock press refused");
      if(group)for(let i=1;i<=5;i++)f.extend(window.point(x+3*i,z));
      await f.end();
    };
    window.rockPose=(op,value)=>{
      f.syncHandles();
      const s=f.handles.source;
      if(!s)throw Error("No handles");
      s.preview(op,value);s.commit(op,value);
    };
    window.rockMesh=()=>f.group.getObjectByName("forge-chosen-rocks");
    window.rockVertices=()=>{
      const {position,specimenPosition}=window.rockMesh().geometry.attributes;
      return {local:Array.from(specimenPosition.array),xyz:Array.from(position.array)};
    };
    window.sameStone=(a,b,r)=>{
      const cs=Math.cos(r.yaw*Math.PI/180),sn=Math.sin(r.yaw*Math.PI/180);
      const n=b.local.length-a.local.length;
      const different=a.local.filter((x,i)=>x!==b.local[n+i]).length;
      let maxCm=0;
      for(let i=n;i<b.xyz.length;i+=3){
        const x=b.local[i],z=b.local[i+2];
        const dx=b.xyz[i]-(r.x+r.radius*(x*cs+z*sn))/1000;
        const dz=b.xyz[i+2]-(r.z+r.radius*(z*cs-x*sn))/1000;
        const dy=b.xyz[i+1]-(4000+r.radius*b.local[i+1])/1000;
        maxCm=Math.max(maxCm,100*Math.hypot(dx,dy,dz));
      }
      return {vertices:a.local.length/3,different,maxCm};
    };
    for(let i=0;i<6;i++)await window.place(rocks.choice(i),i*5-12.5,0);
    if(rocks.state.list.length!==6)throw Error("Incomplete palette");
    rocks.state={...rocks.state,selected:-1};
    f.syncHandles();
  });
  await look([0,6,0],31.5,.14);
  await shot("six");
  await ev(()=>{
    const m=window.rockMesh();
    window.stoneFinish=m.material;
    m.material=new m.material.constructor({color:0x999999,flatShading:true});
  });
  await shot("grey-30m");
  await ev(()=>{
    const m=window.rockMesh();
    m.material.dispose(); m.material=window.stoneFinish;
    window.beforeRock=window.rockVertices();
    const rocks=window.__forge.theForge().landforms.rocks;
    rocks.state={...rocks.state,selected:5};
  });
  await look([12.5,5.4,1.5],9,.4);
  await shot("before");
  Object.assign(report,await ev(()=>{
    const f=window.__forge.theForge(),rocks=f.landforms.rocks;
    window.rockPose("z",2800);
    window.rockPose("turn",65);
    window.rockPose("size",1.3);
    const b=window.rockVertices(),r=rocks.selected;
    if(r.yaw!==65||r.z!==2800||r.radius!==1885)throw Error("Pose unchanged");
    const n=rocks.shape(r).xyz.length;
    const result=window.sameStone({local:window.beforeRock.local.slice(-n)},b,r);
    const neighbours=b.xyz.slice(0,-n).every((x,i)=>x===window.beforeRock.xyz[i]);
    return {result,neighbours,triangles:rocks.pieces.triangles};
  }));
  assert.equal(report.result.different,0);
  assert.ok(report.neighbours && report.result.maxCm<.001);
  await shot("turned");
  await ev(()=>{
    const f=window.__forge.theForge(),rocks=f.landforms.rocks;
    rocks.state={...rocks.state,selected:-1};
    f.syncHandles();
  });
  const tiers=()=>ev(()=>window.__forge.theForge().landforms.rocks.pieces.pieces.map(p=>p.tier));
  await look([12.5,5.45,2.8],6,.22,-.43);
  await shot("detail");
  report.tiers={near:await tiers()};
  await look([7.5,6,0],7,.12,.45);
  await shot("limestone");
  await look([0,6,0],31.5,.14);
  await ev(()=>window.frame());
  report.tiers.middle=await tiers();
  await look([0,6,0],80,.2);
  await ev(()=>window.frame());
  report.tiers.far=await tiers();
  await ev(()=>{
    const rocks=window.__forge.theForge().landforms.rocks;
    rocks.state={...rocks.state,selected:5};
  });
  Object.assign(report,await ev(async ()=>{
    const f=window.__forge.theForge(),rocks=f.landforms.rocks,r=rocks.selected;
    await window.place(r,7,3);
    const copy=window.sameStone({local:window.beforeRock.local.slice(-rocks.shape(r).xyz.length)},window.rockVertices(),rocks.selected);
    await window.place(r,-9,6,true);
    const seeds=rocks.state.list.slice(7).map(p=>p.seed);
    return {copy,seeds};
  }));
  assert.ok(report.copy.different===0 && report.seeds.length>1 && new Set(report.seeds).size===report.seeds.length);
  await look([0,6,3],34,.59);await shot("group");
  assert.equal(await ev(async ()=>{
    const f=window.__forge.theForge();
    await f.undo();
    if(f.landforms.rocks.state.list.length!==7)return false;
    for(let i=0;i<4;i++)await f.undo();
    return f.strokes===0 && window.rockVertices().xyz.every((x,i)=>x===window.beforeRock.xyz[i]);
  }),true);
}
