// An adversary's tests of 28 December 2026 against the reader of world format 47, and some of ours.
import {it,expect} from 'vitest';
import {skinTools} from '../src/skin-tools.js';
import {askRows,checkRows,Rows,rowsAtMost} from '../src/voxel/skin-rows.js';
import * as T from 'three';
import {studio,layout,type Block} from '../src/voxel/studio.js';
import {trace,solids,type Point} from '../src/voxel/sketch.js';
import {piecesOf,shifted,angleFrame} from '../src/voxel/frame.js';
import {newRecipe,recipeText} from '../src/voxel/recipe.js';
import {checked,fromFile,MAX_BYTES} from '../src/library.js';
import {onFace,ownSkin,patternAt,patterns,worldBasis} from '../src/voxel/skins.js';
import {finishFace} from '../src/room-material.js';
import {architecture} from '../src/voxel/architecture.js';
import {clipCorner,pullEdge} from '../src/voxel/face-edit.js';
import {SkinRows,RoomSkins} from '../src/skin-draw.js';
import {SketchLayer} from '../src/sketch-layer.js';
import {Blockout,groundMaterial} from '../src/blockout.js';
import {made} from './workshop-page.js';

const look={pattern:'brick' as const,joint:0x123456,x:120,y:250,scale:80,turn:30};
const room=(more:Partial<Block>={}):Block=>({type:'room',x:10000,z:0,y:4000,w:6000,d:5000,h:3000,finish:'gray',thickness:200,...more});
const wall=(more:Partial<Block>={}):Block=>room({type:'wall',w:4000,d:200,x:0,look,...more});
const scene=(...blocks:Block[])=>checked({...newRecipe(37),studio:{...studio(),blocks}});
const path=(x:number,pattern:'wood'|'brick')=>({...trace('path',[[x,0],[x+1000,0],[x+2000,0]],4000,3000,200,'orange',1000),look:{...look,pattern}});
const inspect=async(w:ReturnType<typeof made>)=>(await w.run('look',{x:0,z:0,within:24})).pieces as any[];

it('a miniature with a 47 source advertises 47 to an older library',()=>{
  const r=checked({...newRecipe(3),studio:{...studio(),backdrop:{source:scene(wall()),scale:6,yaw:0,x:0,y:0,z:0}}});
  expect(r.studio!.backdrop!.source.format).toBe(47);
  expect(r.format).toBe(47);
  // One from before says what it always said, so its name in the save stays the same.
  expect(checked({...newRecipe(3),studio:{...studio(),backdrop:{source:scene(wall({look:undefined})),scale:6,yaw:0,x:0,y:0,z:0}}}).format).toBe(checked({...newRecipe(3),studio:{...studio(),blocks:[]}}).format);
});

it('an ordinary workshop path move must not repaint the other piece',async()=>{
  const r=scene(path(0,'brick'),path(2000,'wood'));
  expect(piecesOf(r.studio!.blocks,0)).toEqual([0,1]);
  const w=made(r),p=await inspect(w);
  const result=await w.build('raise',[{do:'change',piece:p[0].piece,set:{y:5}}]);
  expect(result.error).toBeUndefined();
  expect(w.state().blocks.map(b=>b.y)).toEqual([5000,5000]);
  expect.soft(w.state().blocks.map(b=>b.look)).toEqual(r.studio!.blocks.map(b=>b.look));
  w.undo();expect(recipeText(w.page.recipe())).toBe(recipeText(r));
  w.redo();expect(w.state().blocks[1].look?.pattern).toBe('wood');
});

it('workshop inspection reports a non-room pattern too',async()=>{
  const w=made(scene(wall(),room({look}))),p=await inspect(w);
  expect(p.find(a=>a.kind==='room')?.pattern?.pattern).toBe('brick');
  expect(p.find(a=>a.kind==='wall')?.pattern?.pattern).toBe('brick');
});

it('workshop can replace a whole pattern with boards like the hand',async()=>{
  const w=made(scene(wall())),p=await inspect(w);
  const out=await w.build('boards',[{do:'change',piece:p[0].piece,set:{cladding:'boards'}}]);
  expect(out.error).toBeUndefined();
  expect(w.state().blocks[0].look).toBeUndefined();
  w.undo();expect(w.state().blocks[0].look).toEqual(look);
});

it('a legal offset can still be shown and tinted on an individual wall',()=>{
  const s=scene(room({look:{...look,x:-1000000}})).studio!;
  expect(()=>ownSkin(s.blocks[0],'+Z','out')).not.toThrow();
  finishFace(s,0,{on:'+Z',side:'out'},{tint:0xffffff});
  expect(layout(s).blocks[0].skins![0].pattern).toBe('brick');
});

it('rejects damaged null placement rather than treating it as default',()=>{
  for(const key of ['x','y','turn','scale'])expect.soft(()=>scene(wall({look:{...look,[key]:null}})),key).toThrow();
});

it('control: limits, cut, clip, move, turn, save and reopen',()=>{
  for(const more of [{x:-1000001},{y:1000001},{turn:360},{scale:1001},{scale:9},{joint:0x1000000},{joint:-1},{joint:.2},{x:Infinity},{y:'6'},{pattern:'image'},{pattern:'bad'},{extra:'x'.repeat(10000)}])
    expect(()=>scene(wall({look:{...look,...more} as any}))).toThrow();
  expect(()=>scene(...Array.from({length:257},()=>wall()))).toThrow();
  const b=room({look,skins:[{on:'-Z',side:'in',finish:'gray',pattern:'planks',joint:0}]});
  const cut=scene({...b,cuts:[{on:'-Z',depth:-100,points:[[1500,800],[2200,800],[2200,1700],[1500,1700]]}]}).studio!.blocks[0];
  const parts=architecture(cut),rows=new SkinRows(),dress=new RoomSkins(cut,rows);
  const niche=parts.find(p=>p.z===0&&p.d===100)!;
  expect(dress.box(niche,[0,0,0,0,0,0])[2]).toBe(dress.face('-Z','in'));
  const clipped=clipCorner(b,1,600);
  const pulled=pullEdge(clipped,0,0,-200,1);
  const moved=shifted(pulled,-3000,2000);
  const next=scene({...moved,frame:angleFrame(moved,3100)}).studio!.blocks[0];
  expect(next.skins![0]).toMatchObject({on:0,pattern:'planks',joint:0});
  expect(next.look).toEqual(look);
});

it('accepted 24-knot traced walls never fall through to row zero',()=>{
  const walls=Array.from({length:200},(_,i)=>{
    const line=Array.from({length:24},(_,j):Point=>[j*1000-12000,250*i-25000]);
    return {...trace('wall',line,4000,3000,200,'gray',0),look};
  });
  const r=scene(...walls),bytes=recipeText(r).length;
  expect(bytes).toBeLessThan(MAX_BYTES);
  const mesh=new SketchLayer(),rows=mesh.rows=new SkinRows();
  let first=-1,missing=0;
  const add=rows.add.bind(rows);
  rows.add=(...args)=>{const n=add(...args);if(!n)missing++;return n;};
  r.studio!.blocks.forEach((b,i)=>{mesh.add(b,i,0xffffff);if(missing&&first<0)first=i;});
  mesh.finish();
  const g=mesh.mesh.geometry,last=g.drawRange.count-g.drawRange.count/walls.length;
  const ids=Array.from(g.index!.array.slice(last,g.drawRange.count),i=>g.getAttribute("skinRow").getX(i));
  expect.soft(ids.filter(x=>!x).length).toBe(0);
  expect(missing).toBe(0);
},30000);

it('changing only the color of a traced side keeps the brick courses in place',()=>{
  const b=trace('room',[[1123,1278],[7444,1278],[7444,6000],[1123,6000]],4000,3000,200,'gray',0);
  b.look={pattern:'brick'};
  const s=scene(b).studio!;
  function atSide(block:Block) {
    const mesh=new SketchLayer(),rows=mesh.rows=new SkinRows();
    mesh.add(block,0,0xffffff);mesh.finish();
    const g=mesh.mesh.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal'),id=g.getAttribute('skinRow');
    const out=new Map<string,number[]>();
    for(let i=0;i<g.drawRange.count;i++) {
      const j=g.index!.getX(i);
      if(n.getX(j)<0.99||p.getX(j)<7.4||p.getY(j)<4)continue;
      const v=[p.getX(j),p.getY(j),p.getZ(j),1],row=id.getX(j);
      expect(row).toBeGreaterThan(0);
      out.set(v.join(),[0,4].map(k=>rows.data.slice(row*12+k,row*12+k+4).reduce((a,b,i)=>a+b*v[i],0)));
    }
    expect(out.size).toBeGreaterThan(1);
    return out;
  }
  const before=atSide(s.blocks[0]);
  finishFace(s,0,{on:1,side:'out'},{tint:0x802020});
  const after=atSide(scene(s.blocks[0]).studio!.blocks[0]);
  for(const [point,uv] of before) uv.forEach((x,i)=>expect(after.get(point)![i]).toBeCloseTo(x,3));
});

it('control: forty distinct walls share a batch and the same sampler declarations as one old face',()=>{
  const b=new Blockout(new T.Scene(),new T.Group(),groundMaterial()),boxes=(b as any).boxes as T.InstancedMesh;
  const all=Array.from({length:40},(_,i)=>wall({x:-30000+7000*(i%8),z:-14000+Math.floor(i/8)*7000,
    look:{pattern:patterns[i%patterns.length],joint:0x202020+i*1500,turn:i*9,scale:60+i*3},tint:0x806040+i*2000}));
  const show=(blocks:Block[])=>{
    b.apply(scene(...blocks).studio!);
    return [boxes.material,b.sketches.mesh.material].map(m=>{
      expect(Array.isArray(m)).toBe(false);
      const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader};
      (m as T.Material).onBeforeCompile(shader as any,undefined as never);
      return [shader.vertexShader,shader.fragmentShader].map(code=>Array.from(code.matchAll(/uniform\s+(?:highp\s+)?sampler\w+\s+(\w+)/g),match=>match[1]).sort());
    });
  };
  const none=show(all.map(b=>({...b,look:undefined})));
  const skinned=show([room({skins:[{on:'+Z',side:'in',finish:'gray'}]})]);
  const own=show(all),image=b.skins.uniforms.skinRows.value,up=boxes.geometry.getAttribute('skinUp'),down=boxes.geometry.getAttribute('skinDown');
  expect(boxes.count).toBe(40);
  expect(own).toEqual(skinned);
  for(let i=0;i<8;i++){
    show([wall({look:undefined})]);show(all);
    expect(b.skins.uniforms.skinRows.value).toBe(image);
    expect(boxes.geometry.getAttribute('skinUp')).toBe(up);
    expect(boxes.geometry.getAttribute('skinDown')).toBe(down);
  }
});

it('Materials does not mark Plain active on a brick inside face',async()=>{
  const s=scene(room({skins:[{on:'+Z',side:'in',finish:'gray',pattern:'brick',joint:0x123456}]})).studio!;
  const rows=new Map<string,any>();
  skinTools({blockout:{selectedBlock:s.blocks[0],state:s,pick:{index:0}}} as any,{
    add:row=>{rows.set(row.id,row);},change:async edit=>edit(s),environment:{slider:()=>{},openMaterial:()=>{}} as any,
    wall:()=>'+Z',hidden:()=>false,refresh:()=>{}
  });
  await rows.get('fg-skin-more').act();
  const own=rows.get('fg-skin-own'),plain=rows.get('fg-skin-pattern-plain');
  expect([own.hidden(),own.label()]).toEqual([false,'Pattern · Brick']);
  for(const [id,row] of rows)if(/^fg-skin-(look|pattern|use)-/.test(id))expect.soft(row.on(),id).toBe(false);
  expect(plain.hidden()).toBe(false);
  expect.soft(plain.on()).toBe(false);
  await plain.act();
  expect(s.blocks[0].skins?.[0]?.pattern).toBeUndefined();
});

it('control: 50 room faces are accepted only once, duplicate, missing wall and oversized files refused',async()=>{
  const points=Array.from({length:24},(_,i):Point=>[Math.round(Math.cos(i*Math.PI/12)*16000),Math.round(Math.sin(i*Math.PI/12)*16000)]);
  const b=trace('room',points,4000,3000,200,'gray',0);b.roof=true;
  b.skins=points.flatMap((_,on)=>(['out','in'] as const).map(side=>({on,side,finish:'gray' as const,...look})));
  b.skins.push({on:'floor',finish:'gray',...look},{on:'ceiling',finish:'orange',...look});
  expect(scene(b).studio!.blocks[0].skins).toHaveLength(50);
  expect(()=>scene({...b,skins:[...b.skins!,b.skins![0]]})).toThrow(/per face/);
  expect(()=>scene(room({gone:['-Z'],skins:[{on:'-Z',side:'in',finish:'gray',...look}]}))).toThrow(/gone/);
  await expect(fromFile(new Uint8Array(MAX_BYTES+1))).rejects.toThrow();
});

it('counts every row that is drawn, and never fewer than are needed',()=>{
  const ring=Array.from({length:9},(_,i):Point=>[Math.round(Math.cos(i*Math.PI/4.5)*9000),Math.round(Math.sin(i*Math.PI/4.5)*9000)]);
  const curved=(n:number):Block=>({...trace('wall',Array.from({length:n},(_,i):Point=>[Math.round(9000*Math.sin(i/8)),Math.round(9000*Math.cos(i/8))]),4000,3000,200,'gray',0),look});
  const every:Block[]=[wall(),room({look,roof:true}),room({look,skins:[{on:'+Z',side:'out',finish:'gray',pattern:'brick'},{on:'-X',side:'in',finish:'orange'},{on:'ceiling',finish:'orange'}],roof:true}),
    curved(3),curved(12),curved(24),path(0,'brick'),{...trace('room',ring,4000,3000,200,'gray',0),look,roof:true},{...trace('floor',ring,4000,3000,200,'gray',0),look}];
  for(const b of every.map(b=>scene(b).studio!.blocks[0])) {
    const asked=new Rows();askRows(b,asked);
    const v=new Blockout(new T.Scene(),new T.Group(),groundMaterial());
    let drawn:SkinRows|undefined;
    const install=v.skins.install.bind(v.skins);
    v.skins.install=rows=>{drawn=rows;install(rows);};
    v.apply({...studio(),blocks:[b]});
    const name=b.type+' '+(b.sketch?.points.length??0);
    expect(drawn!.count,name).toBeGreaterThan(1);
    expect(drawn!.count,name).toBeLessThanOrEqual(asked.count);
    expect(asked.count,name).toBeLessThanOrEqual(1+rowsAtMost(b));
  }
});
it('refuses curved patterned walls that no table holds, before they are taken, and says so',()=>{
  const bent=(i:number)=>({...trace('wall',Array.from({length:24},(_,j):Point=>[j*1000-12000,(j%2)*(300+i)+100*i-25000]),4000,3000,200,'gray',0),look});
  const walls=Array.from({length:256},(_,i)=>bent(i));
  expect(()=>scene(...walls)).toThrow('patterns of their own');
  expect(scene(...walls.slice(0,100)).format).toBe(47);
  // From before the patterns: opens as ever.
  expect(()=>checkRows(walls.map(b=>({...b,look:undefined})))).not.toThrow();
});
it('a face keeps what it has from its room far out, but nobody can ask for more than the limits, and boards begin anew',()=>{
  const s=scene(room({look:{...look,x:-1000000}})).studio!,at={on:'+Z',side:'out'} as const;
  finishFace(s,0,at,{tint:0xffffff});
  expect(Math.abs(s.blocks[0].skins![0].x!)).toBeGreaterThan(1000000);
  expect(()=>finishFace(s,0,at,{x:1000001})).toThrow('limits');
  finishFace(s,0,at,{pattern:'boards'});
  expect(layout(s).blocks[0].skins![0]).toMatchObject({cladding:'boards'});
  expect(s.blocks[0].skins![0].x).toBeUndefined();
});
it('cutting a corner off a room leaves the pattern on its other walls where it was',()=>{
  // The place in the brick that shows at one spot of the wall, drawn from the room and as a face of its own.
  const spot=[13000,5000,0] as [number,number,number];
  const at=(b:Block)=>{
    const on=b.sketch?0:'-Z',own=ownSkin(b,on,'out'),rows=new SkinRows();
    const row=new RoomSkins(b,rows).whole([0,0,-1]);
    return [...patternAt(own,onFace(worldBasis(b,on,'out'),spot)),...[0,4].map(k=>rows.data.slice(row*12+k,row*12+k+4).reduce((a,n,i)=>a+n*[13,5,0,1][i],0))].map(n=>+n.toFixed(6));
  };
  const b=scene(room({look})).studio!.blocks[0],cut=clipCorner(b,2,600);
  expect(at(cut)).toEqual(at(b));
});
it('a path asked for a color gives it to every section and leaves each its pattern; asked for boards, all get boards',async()=>{
  const r=scene(path(0,'brick'),path(2000,'wood')),w=made(r),p=await inspect(w);
  expect((await w.build('color',[{do:'change',piece:p[0].piece,set:{color:'#112233'}}])).error).toBeUndefined();
  expect(w.state().blocks.map(b=>[b.tint,b.look?.pattern])).toEqual([[0x112233,'brick'],[0x112233,'wood']]);
  expect((await w.build('boards',[{do:'change',piece:p[0].piece,set:{cladding:'boards'}}])).error).toBeUndefined();
  expect(w.state().blocks.map(b=>[b.cladding,b.look])).toEqual([['boards',undefined],['boards',undefined]]);
});

it('a build that makes no patterns offers an agent none',async()=>{
  const {commands}=await import('../src/workshop.js');
  expect(JSON.stringify(commands)).not.toContain('"joint"');
  const w=made(scene(wall({look:undefined}))),p=await inspect(w);
  expect((await w.build('no',[{do:'change',piece:p[0].piece,set:{pattern:{pattern:'brick'}}}])).error).toContain('Unknown field');
  expect(w.state().blocks[0].look).toBeUndefined();
});
