import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {Group,Scene} from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {paint} from "../src/leaf-pictures.js";
import {studio,type Mark,type Plant,type Studio} from "../src/voxel/studio.js";
import {adjustedStudio,chunksTouched,fieldReader,keyOf} from "../src/voxel/field.js";
import {touchedGround} from "../src/voxel/touched.js";
import {isSlot} from "../src/tree-slots.js";
import {woodDesigns} from "../src/tree-design.js";
import {original} from "../src/catalog.js";
import {crowded,overTunnel,riverWood} from "../src/crowded.js";
import {normalize,type Recipe,type Stroke} from "../src/voxel/recipe.js";

// After a stroke only the plants change that the new ground turned. Here that is held against planting everything again, which is
// what the Forge did before: the same plants in the same order, the same rows, mulch and shade. Not a list of cases somebody
// thought of, but worlds and strokes from many seeds.
let needles:ReturnType<typeof paint.needles>|undefined;
const paintNeedles=paint.needles;
paint.needles=()=>needles??=paintNeedles();

type Ground=(x:number,z:number)=>number;
type Inside={turned:unknown;swapPlants:(...a:unknown[])=>boolean;visiblePlants:Plant[];decisions:{p:Plant;accepted:boolean;at?:number}[];
  cladding:{shade:{data:Uint8Array;wood:{map?:{data:Float32Array}}}}};
const inside=(b:Blockout)=>b as unknown as Inside;
const random=(n:number)=>()=>(n=(n*48271)%2147483647)/2147483647;

function build(state:Studio,terrain:Ground,half:number,whole=false){
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.halfExtent=half; b.terrain=terrain;
  b.apply(state); b.refreshPlants(true);
  if(whole)Object.defineProperty(b,"turned",{value:()=>undefined});
  return b;
}
const rows=(b:Blockout)=>Array.from(b.planting.batches,([id,m])=>[id,m.count,
  m.instanceMatrix.array.slice(0,m.count*16),m.instanceColor?.array.slice(0,m.count*3),m.geometry.getAttribute("forgeFade").array.slice(0,m.count*3)] as const)
  .filter(([,n])=>n).sort((a,b)=>a[0].localeCompare(b[0]));
const equal=(a:ArrayLike<number>|undefined,b:ArrayLike<number>|undefined)=>{
  if(a?.length!==b?.length)return false;
  for(let i=0;i<(a?.length??0);i++)if(!Object.is(a![i],b![i]))return false;
  return true;
};
type Drawn={instances:{detail:number;hidden?:boolean;top:number;trunk:number}[];selectDetail():boolean;draw():void};
/** Chooses every plant's detail as if nobody had looked before: how far off one changes depends on what it showed last. */
const look=(b:Blockout)=>{
  const p=b.planting as unknown as Drawn;
  for(const i of p.instances){i.detail=0;i.hidden=false;}
  p.selectDetail();p.draw();
  return rows(b);
};
/** Time enough for the trees that a stroke turned to come and go, and for the shade of the woods to follow them. */
const over=(b:Blockout)=>{
  b.planting.shade();
  const p=b.planting as unknown as {fadeClock:{value:number};pass():void;going:unknown[];coming:unknown[]};
  for(let i=0;i<2;i++){p.pass();p.fadeClock.value+=1;}
  p.pass();
  if(p.going.length||p.coming.length)throw Error("Trees still on their way.");
};
/** What differs, in words: a failing seed says where to look instead of printing a forest. */
function differs(a:Blockout,b:Blockout,all=true):string[]{
  over(a);over(b);
  const out:string[]=[],p=inside(a),q=inside(b),name=(v:Plant)=>`${v.kind} ${v.x},${v.z} ${v.scale}`;
  const list=(what:string,s:string[],t:string[])=>{
    if(s.join("|")===t.join("|"))return;
    const u=new Set(s),v=new Set(t);
    out.push(`${what}: ${s.length} for ${t.length}, too many ${s.filter(x=>!v.has(x)).slice(0,3)}, missing ${t.filter(x=>!u.has(x)).slice(0,3)}`);
  };
  list("plants",p.visiblePlants.map(name),q.visiblePlants.map(name));
  const told=(b:Inside)=>b.decisions.map(d=>name(d.p)+d.accepted+d.at);
  list("asked",told(p),told(q));
  if(!equal(p.cladding.shade.data,q.cladding.shade.data))out.push("shade");
  if(!equal(p.cladding.shade.wood.map?.data,q.cladding.shade.wood.map?.data))out.push("dark woods");
  const solid=(b:Blockout)=>(b.planting as unknown as Drawn).instances.map(i=>`${i.top} ${i.trunk}`);
  list("trunks",solid(a),solid(b));
  if(!all){
    if(!equal(a.plan!.atlas,b.plan!.atlas))out.push("mulch");
    return out;
  }
  // Only some batches were written again after a stroke. All of them written afresh have to show the same.
  const shown=rows(a);
  (a.planting as unknown as Drawn).draw();
  if(JSON.stringify(shown.map(([id,n,m,,f])=>[id,n,[...m],[...f]]))!==JSON.stringify(rows(a).map(([id,n,m,,f])=>[id,n,[...m],[...f]])))out.push("a batch still shows what stood there before");
  const r=look(a),s=look(b);
  const kinds=(list:typeof r)=>list.map(([id,n])=>`${id} ${n}`);
  list("rows",kinds(r),kinds(s));
  r.forEach(([id,,m,c,f],i)=>{
    const [other,,u,v,w]=s[i]??["",0,[],[],[]];
    if(id===other)for(const [what,one,two,size] of [["places",m,u,16],["colors",c,v,3],["light",f,w,3]] as const)
      if(!equal(one,two)){const at=Array.from(one??[]).findIndex((n,k)=>!Object.is(n,two?.[k]));out.push(`${what} of ${id}: ${at%size} of row ${Math.floor(at/size)}, ${one?.[at]} for ${two?.[at]}`);}
  });
  if(!equal(a.plan!.rgba,b.plan!.rgba))out.push("mulch");
  return out;
}
const keysOf=(x:number,z:number,r:number,half:number)=>{
  const keys:string[]=[],at=(v:number)=>Math.floor(Math.max(-half,Math.min(half-1,v))/8000);
  for(let i=at(x-r);i<=at(x+r);i++)for(let j=at(z-r);j<=at(z+r);j++)keys.push(`${i},0,${j}`);
  return keys;
};

/** A world from a seed: old forests plain and mixed, sown woods, clearings, a road, water, and plants set by hand. `x`, `z`: its middle. */
function world(seed:number,x:number,z:number,sown=seed%2===1):Studio{
  const next=random(seed*7919+13),between=(a:number,b:number)=>Math.round(a+(b-a)*next());
  const place=(reach=20000,y=4000):[number,number,number]=>[x+between(-reach,reach),z+between(-reach,reach),y];
  const marks:Mark[]=[];
  for(let i=0;i<5;i++)marks.push({kind:"forest",radius:between(7000,14000),scale:between(60,140),fringe:between(0,60),points:[place(),place()],
    ...(next()<.35?{mix:[between(10,60),between(10,40),between(20,60),between(10,40)]}:{})} as Mark);
  if(sown)marks.push({kind:"forest",radius:12000,scale:60,points:[place(9000),place(9000)],sow:{v:1,seed:between(1,99999),plants:[["oak",25],["pine",30],["treeA",35],["fern",40],["grass",30],["plantA",30]]}} as Mark);
  if(seed%3===0)marks.push({kind:"clear",radius:3000,points:[place()]} as Mark,{kind:"grow",radius:6000,points:[place()]} as Mark);
  if(seed%4===1)marks.push({kind:"road",radius:1500,points:[[x-20000,z-5000,4000],[x+20000,z+6000,4000]]} as Mark);
  if(seed%5===2)marks.push({kind:"pond",radius:6000,depth:900,points:[place(9000,3900)]} as Mark);
  const plants:Plant[]=Array.from({length:40},(_,i)=>{const [u,v]=place();return {kind:(["pine","oak","fern","grass","treeB"] as const)[i%5]!,x:u,z:v,scale:between(60,220)};});
  plants[0]!.form={height:120};
  return {...studio(),plants,marks};
}

/** Strokes as ground, steep enough to turn a few plants: raise, dig, smooth and level, each over the ones before. */
function strokes(seed:number,count:number,x0:number,z0:number,half:number,wide=1){
  const next=random(seed*104729+7),done:{ground:Ground;keys:string[]}[]=[];
  let last:Ground=(x,z)=>4000+Math.round(700*Math.sin(x/5100)*Math.cos(z/4300));
  const first=last;
  for(let i=0;i<count;i++){
    const r=wide*(2000+Math.round(next()*7000)),x=x0+Math.round((2*next()-1)*17000),z=z0+Math.round((2*next()-1)*17000),tool=Math.floor(next()*4),amount=Math.min(14000,r*(.6+next()*.9)),was=last,level=was(x,z);
    const memo=new Map<number,number>();
    last=(u,v)=>{
      const d=((u-x)**2+(v-z)**2)/(r*r);
      if(d>=1)return was(u,v);
      const key=u*1048576+v,known=memo.get(key);
      if(known!==undefined)return known;
      const w=(1-d)**2,h=was(u,v);
      const y=Math.round(tool===0?h+w*amount:tool===1?h-w*amount:tool===2?h+w*((was(u+900,v)+was(u-900,v)+was(u,v+900)+was(u,v-900))/4-h):h+w*(level-h));
      memo.set(key,y);
      return y;
    };
    done.push({ground:last,keys:keysOf(x,z,r,half)});
  }
  return {first,done};
}
const counted=(b:Blockout)=>{
  const sum={swapped:0,whole:0,turned:0,most:0},own=inside(b),swap=own.swapPlants;
  own.swapPlants=function(...a){
    const ok=swap.apply(this,a),n=(a[0] as number[]).length;
    if(ok)sum.swapped++;else sum.whole++;
    sum.turned+=n;sum.most=Math.max(sum.most,n);
    return ok;
  };
  return sum;
};
const both=(few:Blockout,all:Blockout,ground:Ground,keys:string[])=>{for(const b of [few,all]){b.terrain=ground;b.refreshStroke(keys,8000);}};

// On 640 m the middle of the strokes is a corner where four regions meet, and each has its own room for plants.
for(const [half,x,z] of [[160000,0,0],[320000,64000,-64000]] as const)it(`plants the same as planting all again, stroke after stroke, on ${half/500} m from many seeds`,()=>{
  let swapped=0,turned=0;
  for(let seed=1;seed<=5;seed++){
    const state=world(seed,x,z),{first,done}=strokes(seed,12,x,z,half);
    const few=build(state,first,half),all=build(state,first,half,true),sum=counted(few);
    const go=(what:string,to:number,keys:string[])=>{
      both(few,all,done[to]!.ground,keys);
      expect(differs(few,all,false),`seed ${seed}, ${what}`).toEqual([]);
    };
    done.forEach(({keys},i)=>go(`stroke ${i}`,i,keys));
    // Undo three times, Redo twice.
    for(const [taken,to] of [[11,10],[10,9],[9,8],[9,9],[10,10]] as const)go(`back and forth ${taken}`,to,done[taken]!.keys);
    // Nothing adds up: it stands as a world does that is opened on this ground.
    expect(differs(few,all),`seed ${seed}, at the end`).toEqual([]);
    expect(differs(few,build(state,done[10]!.ground,half)),`seed ${seed}, opened afresh`).toEqual([]);
    swapped+=sum.swapped;turned+=sum.turned;
    // Only a plant set by hand beside a sown wood needs everything planted again.
    if(seed%2===0)expect(sum.whole,`seed ${seed}`).toBe(0);
  }
  expect(swapped).toBeGreaterThan(20);
  expect(turned).toBeGreaterThan(120);
},120000);

for(const half of [160000,320000])it(`gives a freed place to whoever waits for one, on a map of ${half/500} m that is full`,()=>{
  const forest=(scale:number,...points:[number,number,number][])=>({kind:"forest",radius:128000,scale,fringe:0,points}) as Mark;
  const line=half-128000,state:Studio={...studio(),marks:[forest(50,[-line,-line,4000],[line,-line,4000],[line,line,4000],[-line,line,4000],[-line,-line,4000])]};
  const {first,done}=strokes(half,8,line,line,half,half/80000),few=build(state,first,half),all=build(state,first,half,true),sum=counted(few);
  const trees=(b:Blockout)=>inside(b).visiblePlants.filter(p=>p.kind==="pine"||p.kind==="oak").length,least=half>160000?12288:3072;
  expect(trees(few)).toBe(least);
  const go=(to:number,keys:string[])=>{both(few,all,done[to]!.ground,keys);expect(differs(few,all,false),`to ${to}`).toEqual([]);expect(trees(few)).toBe(least);};
  done.forEach(({keys},i)=>go(i,keys));
  go(6,done[7]!.keys);go(5,done[6]!.keys);go(6,done[6]!.keys);
  expect(differs(few,all)).toEqual([]);
  expect(sum.whole).toBe(0);
  expect(sum.turned).toBeGreaterThan(20);
},60000);

it("plants all again when the rules, the plants set by hand or the water change, and goes on from there",()=>{
  const half=160000,at=(seed:number)=>world(seed,0,0,false),{first,done}=strokes(77,12,0,0,half),few=build(at(2),first,half),all=build(at(2),first,half,true),sum=counted(few);
  let state=at(2),ground=first;
  const same=(what:string)=>expect(differs(few,all,false),what).toEqual([]);
  const change=(what:string,next:Studio)=>{state=next;for(const b of [few,all]){b.apply(next);b.refreshPlants();}same(what);};
  const draw=(what:string,i:number)=>{ground=done[i]!.ground;both(few,all,ground,done[i]!.keys);same(what);};
  draw("a stroke",0);draw("a stroke",1);
  change("a new forest",{...state,marks:[...state.marks!,{kind:"forest",radius:9000,scale:90,points:[[3000,3000,4000]]} as Mark]});
  draw("after a new forest",2);draw("after a new forest",3);
  change("a clearing",{...state,marks:[...state.marks!,{kind:"clear",radius:5000,points:[[-4000,2000,4000]]} as Mark]});
  draw("after a clearing",4);
  change("plants by hand",{...state,plants:[...state.plants!,{kind:"oak",x:1200,z:-2300,scale:180},{kind:"pine",x:-5200,z:6100,scale:90,form:{height:130}}]});
  draw("after plants by hand",5);draw("after plants by hand",6);
  // A river cut anew by the stroke itself: its water moves with the ground.
  const river=(level:number):Studio=>({...state,marks:[...state.marks!,{kind:"river",radius:1800,depth:700,points:[[-14000,-9000,level+200],[0,1000,level+100],[14000,7000,level]]} as Mark]});
  change("a river",river(3300));
  for(const [i,level] of [[7,3500],[8,4600],[9,2900],[10,3300]] as const){
    for(const b of [few,all])b.resolvedLand(river(level),true);
    draw(`the river at ${level}`,i);
  }
  expect(differs(few,all),"at the end").toEqual([]);
  expect(differs(few,build(river(3300),ground,half)),"opened afresh").toEqual([]);
  expect(sum.swapped).toBeGreaterThan(5);
},60000);

/** Fern Falls, all of whose plants are Tree Gen's. A map of its 64 m is always planted whole, so here it lies in one of 320 m. */
function fernFalls():Recipe{
  const r=normalize(JSON.parse(readFileSync(new URL("../examples/fern-falls.json",import.meta.url),"utf8")));
  return {...r,boundsMm:[-160000,-8000,-160000,160000,24000,160000]};
}
for(const [name,make,places] of [
  ["the crowded map",crowded,[["the wood",overTunnel[0]*1000,overTunnel[2]*1000],["the river",riverWood[0]*1000,riverWood[2]*1000]]],
  ["Fern Falls",fernFalls,[["its wood",-14000,-10000],["its other side",12000,12000]]],
] as const)it(`holds for real strokes of every tool on ${name}, for Undo, Redo and what somebody else draws`,()=>{
  const start=make(),half=start.boundsMm[3],first=start.edits.at(-1)!.id+1;
  const few=build(adjustedStudio(start)!,fieldReader(start).top,half),all=build(adjustedStudio(start)!,few.terrain!,half,true),sum=counted(few);
  let r:Recipe=start;
  const go=(what:string,edits:Stroke[])=>{
    const next={...r,edits},moved=[...edits.filter(s=>!r.edits.includes(s)),...r.edits.filter(s=>!edits.includes(s))],touched=touchedGround(r,next);
    const keys=[...new Set(moved.flatMap(s=>chunksTouched(next,s).map(keyOf)))],ground=fieldReader(next).top,land=adjustedStudio(next)!;
    const recut=JSON.stringify(land.marks)!==JSON.stringify(adjustedStudio(r)!.marks);
    r=next;
    for(const b of [few,all]){b.terrain=ground;b.resolvedLand(land,recut);b.refreshStroke(keys,8000,undefined,touched);}
    expect(differs(few,all,false),what).toEqual([]);
  };
  const profile={curve:"round" as const,core:35,height:1500,noise:30,scale:4000};
  let id=first;
  const at=(x:number,z:number,op:Stroke["op"],more:Partial<Stroke>={}):Stroke=>({id:id++,op,radiusMm:7000,pointsMm:[[x,6000,z],[x+4000,6000,z+1500]],profile,...more} as Stroke);
  if(name==="Fern Falls")expect(inside(few).visiblePlants.every(p=>isSlot(p.kind))).toBe(true);
  for(const [where,x,z] of places){
    for(const [what,s] of [["raise",at(x,z,"add")],["smooth",at(x+2000,z,"smooth",{strength:3})],["dig",at(x-3000,z+2000,"dig")],
      ["level",at(x,z-3000,"add",{profile:{...profile,curve:"level" as const}})]] as const)go(`${what} in ${where}`,[...r.edits,s]);
    const now=r.edits;
    go("Undo",now.slice(0,-1));go("Undo twice",now.slice(0,-2));go("Redo",now.slice(0,-1));go("Redo twice",now);
    go("somebody else's",[...now.slice(0,-1),at(x+5000,z+4000,"add"),now.at(-1)!]);
  }
  expect(differs(few,all),"at the end").toEqual([]);
  // Five of the strokes there cost a tree its footing that was set by hand in a sown wood.
  expect(sum.whole).toBe(name==="Fern Falls"?5:0);
  expect(sum.swapped).toBeGreaterThan(8);
},60000);

it("keeps painted outcrops, an autumn wood and a meadow seated across a four-way seam",()=>{
  const half=320000,x=64000,z=-64000,{first,done}=strokes(77,10,x,z,half);
  const wood=woodDesigns("Oak and bluebells",{}),meadow=woodDesigns("High meadow",wood.next);
  const patch=(plants:typeof wood.mix,offset:number,seed:number):Mark=>({
    kind:"forest",radius:9000,points:[[x+offset,z,4000]],sow:{v:1,seed,plants}
  });
  const marks=[...world(4,x,z,false).marks!,patch(wood.mix,-6500,42),patch(meadow.mix,6500,43)];
  const state:Studio={...studio(),paint:{...original,garden:meadow.next,season:287},marks};
  const few=build(state,first,half),all=build(state,first,half,true),sum=counted(few);
  const rock=(b:Blockout)=>b.water.crags.find(marks.length,0)?.box;
  const place=(s:Studio)=>{for(const b of [few,all]){b.apply(s);b.refreshPlants(false,true);}};
  const outcrop:Mark={kind:"outcrop",radius:3000,points:[[x,z,4000]],formation:{stone:"granite",seed:5,density:75,rise:100}};
  const painted={...state,marks:[...marks,outcrop]};
  place(painted);
  const y=rock(few)!.max.y;
  for(const mix of [wood.mix,meadow.mix])expect(inside(few).visiblePlants.some(p=>p.kind===mix[0]![0])).toBe(true);
  const raised:Ground=(u,v)=>first(u,v)+Math.round(1500*Math.max(0,Math.min(1,(6000-Math.hypot(u-x,v-z))/3000)));
  const keys=keysOf(x,z,6000,half);
  both(few,all,raised,keys);
  expect(rock(few)!.max.y).toBeCloseTo(y+1.5);
  expect(differs(few,all)).toEqual([]);
  both(few,all,first,keys);
  expect(rock(few)!.max.y).toBe(y);
  place(state);
  expect(rock(few)).toBeUndefined();
  place(painted);
  for(const {ground,keys} of done){
    both(few,all,ground,keys);
    expect(differs(few,all,false)).toEqual([]);
  }
  const reopened=build(painted,done.at(-1)!.ground,half);
  expect(rock(few)).toEqual(rock(reopened));
  expect(differs(few,reopened)).toEqual([]);
  expect(sum.swapped).toBeGreaterThan(0);
  expect(sum.whole).toBe(0);
},60000);

it("keeps a moved specimen's lift through local sculpt, undo and reopening",()=>{
  const half=320000,x=64000,z=-64000;
  const state:Studio={...studio(),plants:[{kind:"oak",x,z,form:{},lift:350,origin:[x-5000,z]}]};
  const first=()=>4000,raised=()=>4600;
  const few=build(state,first,half),all=build(state,first,half,true),sum=counted(few);
  for(const ground of [raised,first]){
    both(few,all,ground,keysOf(x,z,3000,half));
    expect(differs(few,all)).toEqual([]);
    expect(differs(few,build(state,ground,half))).toEqual([]);
  }
  expect(sum.whole).toBe(0);
});

it("lets the shade of a wood go with its last tree, a little in each picture",()=>{
  const half=320000,state:Studio={...studio(),plants:Array.from({length:20},(_,i)=>({kind:"oak" as const,x:(i%5)*2500,z:Math.floor(i/5)*2500,scale:300}))};
  const b=build(state,()=>4000,half),p=b.planting,wood=()=>inside(b).cladding.shade.wood.map;
  expect(Math.min(...wood()!.data.filter((_,i)=>i%4===0))).toBeLessThan(.9);
  const all=state.plants!,before=wood();
  expect(p.swap(all,[],new Set(all),new Set(),new Map(all.map(q=>[q.x*1048576+q.z,-Infinity])),()=>4000,original,()=>true,24,640)).toBe(true);
  expect(wood()).toBe(before);
  for(let i=0;i<200 && wood();i++)p.viewer(0,0,false);
  expect(wood()).toBeUndefined();
});

it("makes ready what will stand without touching what stands, and puts it in at once",()=>{
  const half=320000,oak=(x:number,z:number)=>({kind:"oak" as const,x,z,scale:300}),old:Plant[]=Array.from({length:900},(_,i)=>oak((i%30)*2500,Math.floor(i/30)*2500));
  for(let i=0;i<1400;i++)old.push({kind:"fern",x:-(i%40)*900-900,z:Math.floor(i/40)*900});
  const gone=new Set([old[3]!,old[500]!,old[1200]!]),came=new Set([oak(-60000,-60000)]),now=[...old.filter(p=>!gone.has(p)),...came];
  const make=()=>build({...studio(),plants:old},()=>4000,half).planting,args=[old,now,gone,came,()=>4000,original,()=>true,24,640] as const,heights=new Map([[oak(0,0).x*1048576,4600]]);
  const a=make(),b=make(),c=make(),drawn=(p:typeof a)=>rows({planting:p} as unknown as Blockout);
  const run=(p:typeof a,between=()=>{})=>{const steps=p.stageSwap(...args);for(;;){const {done,value}=steps.next();if(done)return value!;between();}};
  for(const p of [a,b])p.viewer(0,0,false);
  const before=drawn(a);let pieces=0;
  const install=run(a,()=>{pieces++;a.viewer(0,0,false);expect(a.clear(7.5,4,0,1.65)).toBe(false);});
  expect(pieces).toBeGreaterThan(10);
  a.shade();a.viewer(0,0,false);
  expect(drawn(a)).toEqual(before);
  expect(install(heights)).toBe(true);
  expect(b.swap(old,now,gone,came,heights,()=>4000,original,()=>true,24,640)).toBe(true);
  for(const p of [a,b]){p.shade();p.viewer(0,0,false);}
  expect(a.clear(7.5,4,0,1.65)).toBe(true);expect(a.clear(-60,4,-60,1.65)).toBe(false);
  expect(drawn(a)).toEqual(drawn(b));
  // Planted anew meanwhile: what was made ready is for plants that stand no longer.
  const late=run(c),kept=(c.apply(old.slice(0,40),()=>4000,original,()=>true),drawn(c));
  expect(late(heights)).toBe(false);
  expect(drawn(c)).toEqual(kept);
});
