import { expect, it } from "vitest";
import {type Material, Group, Scene, Vector3, Points, Mesh, LineSegments, PointLight } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { validateClearance } from "../src/voxel/architecture.js";
import { highlands } from "../src/highlands.js";
import { knots, rail } from "../src/voxel/sketch.js";
import { fieldReader } from "../src/voxel/field.js";
import { normalize } from "../src/voxel/recipe.js";
import type { Studio } from "../src/voxel/studio.js";
import { original } from "../src/catalog.js";
import type { FinishLayer } from "../src/environment.js";

function editor(){
  const model=new Group(), b=new Blockout(new Scene(),model,groundMaterial());
  const recipe=highlands();
  b.halfExtent=recipe.boundsMm[3];
  const reader=fieldReader(recipe);
  b.terrain=(x,z)=>reader.top(x,z);
  b.apply(recipe.studio!);
  return {b,model,recipe};
}

it("keeps noisy trail centres stable in both walk and tabletop editing, with exact endpoints and terrain grades",()=>{
  const {b,model,recipe}=editor();
  const before=b.state.blocks.length;
  b.tool="path";
  for(const scale of [1,.006]){
    model.scale.setScalar(scale);
    b.begin(new Vector3(63,4,42));
    for(let i=1;i<90;i++)b.move(new Vector3(63+i*.2,4,42+(i%2?1:-1)*.215));
    b.move(new Vector3(81,4,42));
    const state=b.finishDrag();
    expect(state.blocks.length).toBe(before+1);
    expect(()=>validateClearance(state, b.state)).not.toThrow();
    const path=state.blocks.at(-1)!;
    expect(knots(path)).toEqual([[63000,42000],[81000,42000]]);
    expect(path.sketch!.grades?.length).toEqual(rail(path).length);
    expect(normalize({...recipe,studio:state}).studio!.blocks.at(-1)).toEqual(path);
    expect(b.state.blocks.length).toBe(before);
  }
});

it("keeps intentional bends and explains missing support without changing the scene",()=>{
  const {b}=editor();
  b.tool="path";
  b.terrain=()=>NaN;
  const draw=()=>{
    b.begin(new Vector3(70,4,42));
    b.move(new Vector3(77,4,46));
    b.move(new Vector3(82,4,43));
    return b.finishDrag();
  };
  const state=b.state;
  expect(draw).toThrow(/Follow the ground/);
  expect(b.state).toBe(state);
  b.follow=false;
  const path=draw().blocks.at(-1)!;
  expect(knots(path)).toEqual([[70000,42000],[77000,46000],[82000,43000]]);
  expect(path.sketch!.grades).toBeUndefined();
});

it("keeps light guides out of play while the lights themselves still illuminate the world",()=>{
  const {b,model}=editor();
  const eye=new Vector3(70,10,70), down=new Vector3(0,-1,0);
  const guides=model.getObjectByName("forge-light-guides")!;
  const wire=guides.children.find(o=>o instanceof LineSegments)!;
  const icons=guides.children.find(o=>o instanceof Points)!;
  expect(b.overlays()).toContain(guides);
  expect(guides.children.some(o=>o instanceof Mesh)).toBe(false);
  b.viewer(eye,true,true);
  expect(guides.visible).toBe(true);
  expect(icons.geometry.drawRange.count).toBe(b.state.lights.length);
  b.tool="light";
  b.begin(new Vector3(70,4,70));
  expect(icons.geometry.drawRange.count).toBe(b.state.lights.length+1);
  expect(wire.visible).toBe(true);
  expect(wire.scale.x).toBeCloseTo(b.light.range/1000);
  b.apply(b.finishDrag());
  const lamp=b.state.lights.at(-1)!;
  expect(wire.position.y).toBeCloseTo(lamp.y/1000);
  expect(icons.geometry.drawRange.count).toBe(b.state.lights.length);
  b.tool="select";
  model.scale.setScalar(.01);
  const offset=eye.clone().add(new Vector3(.9,0,0));
  const hit=b.aim(offset,down,null,false);
  expect(hit).toBeTruthy();
  b.begin(hit!);
  expect(b.selectedLight).toBe(lamp);
  expect(b.aim(eye,down,null,true)).toBeNull();
  model.scale.setScalar(1);
  b.viewer(eye,false,true);
  expect(guides.visible).toBe(true);
  b.viewer(eye,false,false);
  expect(guides.visible).toBe(false);
  expect(model.children.some(o=>o instanceof PointLight && o.intensity>0)).toBe(true);
});

it("draws the measured lines while somebody builds, and for a visitor only where they belong to the world",()=>{
  const {b}=editor();
  // What each kind of surface is told: boxes, traced walls and bare ground.
  const all=b as unknown as {ground:Mesh["material"];boxes:Mesh},told=[all.ground,all.boxes.material].map(m=>{
    const shader={uniforms:{},vertexShader:"",fragmentShader:""} as unknown as Parameters<Material["onBeforeCompile"]>[0];
    (m as Material).onBeforeCompile(shader,undefined as never);
    return shader.uniforms.showGuides;
  });
  const shown=(building:boolean)=>{b.measure(building);return told.map(u=>u.value);};
  const before=JSON.stringify(b.state);
  expect(shown(true)).toEqual([1,1]);
  expect(shown(false)).toEqual([0,0]);
  b.measured=true;
  expect(shown(false)).toEqual([1,1]);
  // Whoever builds can still switch them off, and finds them as they were after a walk.
  b.measured=false;b.guides.value=0;
  expect(shown(true)).toEqual([0,0]);
  b.guides.value=1;
  expect([shown(false),shown(true)]).toEqual([[0,0],[1,1]]);
  expect(JSON.stringify(b.state)).toBe(before);
});

it("draws the measured lines only on what is still plain, and leaves Switchyard its own",()=>{
  const {b}=editor(),of=b as unknown as {ground:Mesh["material"];boxes:Mesh;state:Studio},told=[of.boxes.material,of.ground].map(m=>{
    const shader={uniforms:{},vertexShader:"",fragmentShader:""} as unknown as Parameters<Material["onBeforeCompile"]>[0];
    (m as Material).onBeforeCompile(shader,undefined as never);
    return shader.uniforms.plainLook;
  });
  const shown=(orange:FinishLayer,surface="gray")=>{
    of.state={...b.state,surface:surface as Studio["surface"],paint:{...original,finishes:{orange}}};
    b.measure(true);
    const {x,y}=told[0].value;
    return [x,y,told[1].value];
  };
  expect(shown({color:0x885522,rough:20})).toEqual([1,1,1]);
  expect(shown({pattern:"brick",mix:60},"orange")).toEqual([1,0,0]);
  expect(shown({pattern:"brick",mix:60})).toEqual([1,0,1]);
  // A pattern turned all the way down shows nothing, so the piece is as plain as before.
  expect(shown({pattern:"brick",mix:0,bump:0})).toEqual([1,1,1]);
  b.measured=true;
  expect(shown({pattern:"brick",mix:60},"orange")).toEqual([1,1,1]);
});

it("allows precise hands to keep a subtle freehand bend without changing the saved geometry of prior paths",()=>{
  const {b,model}=editor();
  model.scale.setScalar(.006);
  b.tool="path";
  b.free=true;
  const draw=()=>{
    b.begin(new Vector3(-42,4,74));
    for(let i=1;i<=64;i++)b.move(new Vector3(-42+i/8,4,74+.35*Math.sin(i*Math.PI/64)));
    return b.finishDrag();
  };
  const smooth=draw();
  expect(knots(smooth.blocks.at(-1)!)).toHaveLength(2);
  b.apply(smooth);
  b.steadyPath=false;
  const precise=draw();
  expect(knots(precise.blocks.at(-1)!).length).toBeGreaterThan(2);
  expect(precise.blocks.at(-2)).toEqual(smooth.blocks.at(-1));
});

it("exercises build, planting, roads, water, paint and volume gestures without overwriting the village",()=>{
  const {b,recipe}=editor();
  const finish=(x:number,z:number,w:number,d:number)=>{
    b.begin(new Vector3(x,4,z));
    b.move(new Vector3(x+w,4,z+d));
    const next=b.finishDrag();
    expect(b.drawing).toBe(false);
    b.apply(next);
  };
  const village=b.state.blocks;
  const planting=b.state.plants!.length;
  for(const [i,tool] of (["room","floor","wall"] as const).entries()){
    b.tool=tool;
    finish(68+i*8,57,5,tool==="wall"?0:4);
    expect(b.state.blocks.at(-1)!.type).toBe(tool);
  }
  b.tool="plant";
  finish(97,63,1,0);
  expect(b.state.plants!.length).toBeGreaterThan(planting);
  b.tool="land";
  // The pond by brush, along a line. Its outline has tests of its own (draw-a-pond.test.ts).
  b.enclosePond=false;
  for(const [i,layer] of (["road","pond","river","grass","rock","forest"] as const).entries()){
    b.layer=layer;
    finish(61,75+i*8,8,3);
    expect(b.state.marks!.at(-1)!.kind).toBe(layer);
  }
  b.tool="zone";
  finish(63,69,4,3);
  expect(b.state.zones!.length).toBeGreaterThan(0);
  expect(b.state.blocks.slice(0,village.length)).toEqual(village);
  expect(normalize({...recipe,studio:b.state}).studio).toEqual(b.state);
});

it("keeps an existing stair conflict local while still rejecting new obstructions",()=>{
  const s=highlands().studio!;
  const next=structuredClone(s);
  next.blocks.splice(1,1);
  expect(()=>validateClearance(next,s)).not.toThrow();
  next.blocks.push({...s.blocks[7]});
  expect(()=>validateClearance(next,s)).toThrow(/stairs/);
});
