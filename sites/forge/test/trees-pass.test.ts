import {Group} from "three";
import {expect,it} from "vitest";
import {passLimit,Planting} from "../src/planting.js";
import {original} from "../src/catalog.js";
import type {Plant} from "../src/voxel/studio.js";
import type {Wind} from "../src/wind.js";

// A stroke makes a slope too steep for a tree, or flat enough for one. Such a tree goes or comes softly once the hand has let go; the
// others stand still, and what a visitor walks into changes at once.
const wind={vector:{value:{}},clock:{value:0}} as unknown as Wind,clear=()=>true;
const tree=(i:number,kind:Plant["kind"]="pine"):Plant=>({kind,x:i*3000,z:0,scale:100} as Plant);
type Inside={going:unknown[];coming:unknown[];fadeClock:{value:number}};
function wood(n:number){
  const p=new Planting(new Group(),wind);
  let stand=Array.from({length:n},(_,i)=>tree(i));
  expect(p.apply(stand,()=>0,original,clear)).toBe(true);
  /** A stroke lands: these stand now, on ground of this height at some places. */
  const land=(now:Plant[],heights=new Map<number,number>())=>{
    const a=new Set(stand),b=new Set(now);
    expect(p.swap(stand,now,new Set(stand.filter(t=>!b.has(t))),new Set(now.filter(t=>!a.has(t))),heights,()=>0,original,clear,24,0)).toBe(true);
    stand=now;
  };
  const frame=(dt=0)=>p.viewer(0,0,false,1.6,undefined,dt);
  /** What is drawn: where, and how far it has come (1 to 0 with a sign: still to come, still there while it goes). */
  const drawn=()=>{
    const out:Record<string,number[]>={},now=(p as unknown as Inside).fadeClock.value;
    for(const m of p.batches.values())for(let i=0,a=m.instanceMatrix.array,f=m.geometry.getAttribute("forgeFade").array;i<m.count;i++){
      const t=f[i*3],part=t?Math.sign(t)*Math.min(1,Math.max(0,1-(now-Math.abs(t))/.32)):0;
      (out[Math.round(a[i*16+12]/3)]??=[]).push(+part.toFixed(2));
    }
    return out;
  };
  const places=()=>[...p.batches.values()].flatMap(m=>Array.from({length:m.count},(_,i)=>[...m.instanceMatrix.array.slice(i*16,i*16+16)].join())).sort();
  const calls=()=>[...p.batches.values()].filter(m=>m.count).length;
  frame();
  return {p,land,frame,drawn,places,calls,stand:()=>stand};
}

it("lets a tree go and another come softly, moves no other, and needs no draw call for it",()=>{
  const w=wood(6),before=w.places();
  w.land([...w.stand().filter((_,i)=>i!==2),tree(9)]);
  // The picture as the hand lets go: the old tree is all there, the new one not yet.
  expect(w.drawn()).toEqual({0:[0],1:[0],2:[-1],3:[0],4:[0],5:[0],9:[1]});
  expect(before.filter(m=>!w.places().includes(m))).toEqual([]);
  const calls=w.calls();
  // What somebody walks into goes by the new ground from the first moment.
  expect([w.p.clear(6,0,0,1.6),w.p.clear(27,0,0,1.6),w.p.clear(9,0,0,1.6)]).toEqual([true,false,false]);
  let gone=0;w.p.gone=()=>gone++;
  w.frame(.01);w.frame(.16);
  expect(w.drawn()).toMatchObject({2:[-.5],9:[.5],3:[0]});
  expect(gone).toBe(0);
  w.frame(.2);
  expect(w.drawn()).toEqual({0:[0],1:[0],3:[0],4:[0],5:[0],9:[0]});
  expect(gone).toBe(1);
  // The wood as it stands now needs as many: none was only there for the change.
  expect(w.calls()).toBe(calls);
});

it("waits while the next line is in the hand, and shows nothing of a tree the next stroke turns back",()=>{
  const w=wood(4),all=w.stand();
  w.land(all.filter((_,i)=>i!==1));
  w.p.preview(new Set([0]),()=>200);   // the hand is drawing
  for(let i=0;i<30;i++)w.frame(.1);
  expect(w.drawn()[1]).toEqual([-1]);
  w.p.restore();
  w.land([all[0],{...all[1]},all[2],all[3]]);
  expect(w.drawn()).toEqual({0:[0],1:[0],2:[0],3:[0]});
  w.p.preview(new Set([0]),()=>200);
  // The other way round: one that came and goes again before the hand rests was never seen.
  w.p.restore();
  w.land([...w.stand(),tree(9)]);
  w.land(w.stand().slice(0,4));
  expect(w.drawn()).toEqual({0:[0],1:[0],2:[0],3:[0]});
});

it("goes on from where it was when it is turned back on its way",()=>{
  const w=wood(3),all=w.stand();
  w.land(all.slice(0,2));
  w.frame(.01);w.frame(.08);
  expect(w.drawn()[2]).toEqual([-.75]);
  w.land([all[0],all[1],{...all[2]}]);
  expect(w.drawn()[2]).toEqual([.25]);
});

it("changes at once where many go, where a design has no tree left, and where the ground under one is gone",()=>{
  const w=wood(passLimit+38);
  w.land(w.stand().slice(-20));
  expect(Object.values(w.drawn()).filter(([v])=>v).length).toBe(passLimit);
  // The last tree of a design: its batch would be drawn only for that.
  const last=wood(6);
  last.land(last.stand().slice(0,1));
  expect(last.calls()).toBe(1);
  const hole=wood(3);
  hole.land(hole.stand().slice(0,2),new Map([[6000*1048576,-Infinity]]));
  expect(Object.keys(hole.drawn())).toEqual(["0","1"]);
});

it("asks for the ground at rest once for each plant, however long the line goes on",()=>{
  const w=wood(5),asked:string[]=[],rest=(x:number,z:number)=>{asked.push(x+","+z);return 12;};
  // The brush moves on from one piece of the map to the next and back, and the ground rises under it at every move.
  for(let i=1;i<=40;i++)w.p.preview(new Set(i%2?[0]:[0,128]),()=>12+i*10,32000,rest);
  expect(asked).toHaveLength(5);
  expect(new Set(asked)).toEqual(new Set([0,1,2,3,4].map(i=>i*3000+",0")));
  // Let go, the next line asks again: the ground has changed.
  w.p.restore();asked.length=0;
  for(let i=1;i<=40;i++)w.p.preview(new Set([0,128]),()=>12+i*10,32000,rest);
  expect(asked).toHaveLength(5);
});

it("keeps each plant's own few millimetres to the drawn ground while it is lifted",()=>{
  const w=wood(2),at=()=>[...w.p.batches.values()].flatMap(m=>Array.from({length:m.count},(_,i)=>+m.instanceMatrix.array[i*16+13].toFixed(3)));
  // They stand on 0, and the triangles run 12 mm above: under a line that doesn't reach them nothing moves.
  w.p.preview(new Set([0]),()=>12,32000,()=>12);
  expect(at()).toEqual([0,0]);
  w.p.preview(new Set([0]),()=>512,32000,()=>12);
  expect(at()).toEqual([.5,.5]);
  // The line goes on: the drawn ground from before it counts, not the last one.
  w.p.preview(new Set([0]),()=>712,32000,()=>12);
  expect(at()).toEqual([.7,.7]);
  w.p.restore();
  expect(at()).toEqual([0,0]);
});
