import {describe,it,expect} from "vitest";
import {survey} from "../src/vehicle-recipe.js";
import {form,unwrap,bake} from "../src/vehicle-sheet.js";
import {Press,plain} from "../src/vehicle-skin.js";
import {cabPanes,glazing,windscreen,sorted,fracture} from "../src/vehicle-glass.js";
import {abandoned} from "../src/vehicle-wear.js";
import {makeOld,windowStudy,half,cards} from "../src/vehicle-tools.js";
import {Choices} from "../src/vehicle-commands.js";
describe("Survey van",()=>{
  it("pads every island and meets all three budgets even with loose shards",()=>{
    const tiles=unwrap(survey(),2048),taken=new Uint8Array(2048**2);
    let used=0;
    for(const {x,y,w,h,pad} of tiles){
      for(let j=y-pad;j<y+h+pad;j++){
        const start=2048*j+x-pad,end=start+w+2*pad;
        if(taken.subarray(start,end).includes(1))throw Error("Overlapping paint");
        taken.fill(1,start,end);
      }
      used+=w*h;
    }
    expect(used).toBeGreaterThan(2048**2*.45);
    const panes=glazing(cabPanes(),{...windscreen,look:"Broken"});
    const stats=[0,1,2].map(i=>{
      const mesh=form(tiles,2048,i);
      expect(mesh.p.every(Number.isFinite)&&mesh.n.every(Number.isFinite)).toBe(true);
      expect(mesh.index.every(k=>k<mesh.p.length/3)).toBe(true);
      expect(mesh.uv.every(k=>k>0&&k<1)).toBe(true);
      const count=(mesh.index.length+(i<2?panes.geo.index.length:0))/3;
      expect(count).toBeLessThanOrEqual([30000,9000,1500][i]);
      return count;
    });
    console.log("islands, painted texels, broken totals",tiles.length,used,stats);
  });
  it("keeps an impact stable and opens only broken panes",()=>{
    const a=fracture(windscreen),b=fracture(windscreen);
    expect(a.map.every((x,i)=>x===b.map[i])).toBe(true);
    const k=4*(Math.round(.62*512)+512*Math.round(.58*512));
    expect(a.map[k+3]).toBeGreaterThan(0);
    const g=glazing(cabPanes(),{...windscreen,look:"Broken"});
    expect(g.map[k+3]).toBe(0);
    const order=g.geo.index.slice();
    sorted(g,[0,1,4],order);
    expect(order[0]).not.toBe(g.geo.index[0]);
    expect(order.sort()).toEqual(g.geo.index.slice().sort());
    for(const inn of [true,false]){
      const s=windowStudy(inn);
      expect(s.shell.index.length).toBeGreaterThan(60);
      expect(glazing([s.pane],windscreen).geo.index.length).toBe(6);
    }
  });
  it("changes a Studio model without writing to its points and keeps one undo",()=>{
    const choices=new Choices(),old=choices.value;
    const model={points:[[0,0,0],[200,0,0],[200,200,0],[0,200,0]] as [number,number,number][],
      faces:[{v:[0,1,2,3],material:"steel",color:0x478399}]};
    const before=JSON.stringify(model);
    choices.edit({do:"Make it old",model,wear:{rust:.9}});
    const b=makeOld(choices.value.wear,model,128);
    expect(b.maps.length).toBe(3);expect(half(b.maps[0]).length).toBe(64*64*4);
    expect(cards(b.levels[0],b.maps)[0].some(x=>x>0)).toBe(true);
    expect(JSON.stringify(model)).toBe(before);
    expect(choices.edit({do:"Undo"})).toBe(old);
    choices.edit({do:"Crack point",point:[.2,.35]});
    expect(choices.edit({do:"Undo"})).toBe(old);
    expect(()=>choices.edit({do:"Make it old",wear:{rust:NaN}})).toThrow();
  });
  it("records relief and weather in spare channels",()=>{
    const p=new Press();
    p.skin("sill",plain,plain,(u,v)=>[300*u,400+v*200,u*u*60]);
    const {maps}=bake(unwrap(p.skins,128),128,abandoned);
    for(const channel of maps)expect(channel.some((x,k)=>k%4===3&&x>0)).toBe(true);
  });
});
