import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { readGlb } from "@nswp/core";
import { PaintedModel } from "../src/painted-model.js";
import { openFile } from "../src/painted-model-file.js";
import { brushMask, components } from "../src/painted-model-paint.js";

const identity=vi.hoisted(()=>({state:"unlocked",pubkey:"a".repeat(64),item:vi.fn(),pickFile:vi.fn(),saveFile:vi.fn()}));
vi.mock("nswp-sdk/three",async original=>({...await original<typeof import("nswp-sdk/three")>(),worldSigner:()=>identity}));
afterEach(()=>{ vi.unstubAllGlobals();identity.item.mockReset();identity.pickFile.mockReset();identity.saveFile.mockReset();identity.pubkey="a".repeat(64); });

const be=(n:number)=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
const side=32;
function png(rgba:Uint8Array) {
  function chunk(name:string,bytes:Uint8Array) {
    const body=Buffer.concat([Buffer.from(name),bytes]);
    return Buffer.concat([be(bytes.length),body,be(crc32(body))]);
  }
  const scan=Buffer.alloc((side*4+1)*side);
  for(let i=0;i<side;i++)scan.set(rgba.subarray(i*side*4,(i+1)*side*4),1+i*(side*4+1));
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk("IHDR",Buffer.concat([be(side),be(side),Buffer.from([8,6,0,0,0])])),
    chunk("IDAT",deflateSync(scan)),chunk("IEND",Buffer.alloc(0))]);
}
const pixels=Buffer.alloc(side*side*4,255);
const image=png(pixels);
function imageData(bytes:Buffer) {
  const scan=inflateSync(bytes.subarray(41,41+bytes.readUInt32BE(33)));
  return Buffer.concat(Array.from({length:side},(_,i)=>scan.subarray(i*(side*4+1)+1,(i+1)*(side*4+1))));
}
// Programmatic mesh, split vertices at the diagonal of the first panel. The
// image comes first so painting must relocate the following views correctly.
function source(paint=false,indexed=true,modify?:(d:any)=>void) {
  const position=new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,0,0, 1,1,0, 0,1,0, 2,0,0, 3,0,0, 3,1,0]);
  const uv=new Float32Array([0,0,.45,0,.45,1, 0,0,.45,1,0,1, .55,0,1,0,1,1]);
  const indices=Uint16Array.from({length:9},(_,i)=>i);
  const chunks=[new Uint8Array(position.buffer),new Uint8Array(uv.buffer),new Uint8Array(indices.buffer)];
  if (paint) chunks.unshift(image);
  let size=0;
  const views=chunks.map(c=>{
    const entry={buffer:0,byteOffset:size,byteLength:c.byteLength};
    size+=Math.ceil(c.byteLength/4)*4;
    return entry;
  });
  const data=Buffer.alloc(size);
  chunks.forEach((chunk,i)=>data.set(chunk,views[i].byteOffset));
  const doc={
    asset:{version:"2.0"},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{name:"Flags",primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},material:0,...(indexed?{indices:2}:{})}]}],
    materials:[{name:"Cloth",pbrMetallicRoughness:{baseColorFactor:[.7,.6,.5,1],roughnessFactor:.9,metallicFactor:.1,
      ...(paint?{baseColorTexture:{index:0}}:{})}}],
    ...(paint?{images:[{bufferView:0,mimeType:"image/png"}],textures:[{source:0}]}:{}),
    buffers:[{byteLength:size}],bufferViews:views,
    accessors:[{bufferView:+paint,componentType:5126,type:"VEC3",count:9,min:[0,0,0],max:[3,1,0]},
      {bufferView:+paint+1,componentType:5126,type:"VEC2",count:9},{bufferView:+paint+2,componentType:5123,type:"SCALAR",count:9}]
  };
  modify?.(doc);
  const json=Buffer.from(JSON.stringify(doc)), n=Math.ceil(json.length/4)*4;
  const out=Buffer.alloc(n+28+size,32);
  [0x46546c67,2,out.length,n,0x4e4f534a].forEach((v,i)=>out.writeUInt32LE(v,i*4));
  out.set(json,20);
  out.writeUInt32LE(size,n+20);
  out.writeUInt32LE(0x004e4942,n+24);
  out.set(data,n+28);
  return new Uint8Array(out);
}

function localImages() {
  vi.stubGlobal("self",globalThis);
  vi.stubGlobal("createImageBitmap",async (b:Blob)=>({
    width:side,height:side,data:imageData(Buffer.from(await b.arrayBuffer())),close(){} }));
  const data=Buffer.alloc(pixels.length);
  const context={
    drawImage(img:{data:Buffer}){data.set(img.data);},
    getImageData(x:number,y:number,w:number,h:number){
      const result=new Uint8ClampedArray(w*h*4);
      for(let j=0;j<h;j++) result.set(data.subarray(((y+j)*side+x)*4,((y+j)*side+x+w)*4),j*w*4);
      return {width:w,height:h,data:result};
    },
    putImageData(img:ImageData,x:number,y:number){
      for(let j=0;j<img.height;j++) data.set(img.data.subarray(j*img.width*4,(j+1)*img.width*4),((y+j)*side+x)*4);
    }
  };
  vi.stubGlobal("document",{createElement:()=>({getContext:()=>context,
    toBlob:(done:(b:Blob)=>void)=>done(new Blob([new Uint8Array(png(data))],{type:"image/png"}))})});
}

it.each([true,false])("reshapes a connected panel across split corners, preserving independent parts and UVs (indexed %s)",async indexed=>{
  const input=source(false,indexed), m=await PaintedModel.open(input);
  const g=m.meshes[0].geometry;
  expect(new Set(components(g)).size).toBe(2);
  expect(await m.bytes()).toEqual(input);
  m.select(0,1);
  m.reshape("y",20,1.5);
  m.finish("Brass");
  const item=await m.item("Two flags");
  const reopened=await PaintedModel.open(item.files.model.bytes);
  const mesh=reopened.meshes[0], p=mesh.geometry.attributes.position;
  expect(p.getY(0)).toBeCloseTo(-.23);
  expect(p.getY(0)).toBe(p.getY(3));
  expect(p.getY(2)).toBe(p.getY(4));
  expect(p.getY(6)).toBe(0);
  expect(mesh.geometry.attributes.uv.array).toEqual(g.attributes.uv.array);
  expect(mesh.material.color.getHex()).toBe(0xe6a858);
  expect(mesh.material.metalness).toBeCloseTo(.28);
  expect(item.size[1]).toBe(1.5);
  m.history(false);
  m.history(false);
  expect(await m.bytes()).toEqual(input);
  m.history(true);
  m.history(true);
  expect(await m.bytes()).toEqual(item.files.model.bytes);
  reopened.dispose(); m.dispose();
});

it("keeps the original embedded image through PBR conversion, then paints only the chosen patch and reopens the GLB",async()=>{
  localImages();
  const input=source(true),m=await PaintedModel.open(input);
  m.finish("Brass");
  const preserved=await m.bytes();
  expect(Buffer.from(preserved).includes(image)).toBe(true);
  expect(m.meshes[0].material.color.toArray()).toEqual([.7,.6,.5]);
  const hit=new T.Raycaster(new T.Vector3(.92,.45,1),new T.Vector3(0,0,-1));
  m.root.position.set(0,0,0);
  m.root.scale.setScalar(1);
  expect(m.pick(hit,{color:0x123456,radius:6})).toBe(true);
  const made=await m.item("Painted flag");
  expect(readGlb(made.files.model.bytes).ok).toBe(true);
  const again=await PaintedModel.open(made.files.model.bytes);
  const tex=(again.meshes[0].material.map!.image as {data:Buffer}).data;
  expect(tex.equals(pixels)).toBe(false);
  for(let y=0;y<side;y++) expect(tex.subarray((y*side+15)*4,(y+1)*side*4).equals(pixels.subarray((y*side+15)*4,(y+1)*side*4))).toBe(true);
  expect(again.meshes[0].geometry.attributes.position.array).toEqual(m.meshes[0].geometry.attributes.position.array);
  m.history(false);
  expect(await m.bytes()).toEqual(preserved);
  m.history(true);
  expect(await m.bytes()).toEqual(made.files.model.bytes);
  again.dispose();m.dispose();
});

it("refuses ambiguous shared paint and bounds malformed or unsupported models before rendering",async()=>{
  const m=await PaintedModel.open(source()), g=m.meshes[0].geometry;
  const uv=g.attributes.uv;
  for(let i=0;i<3;i++) uv.setXY(6+i,uv.getX(i),uv.getY(i));
  expect(()=>brushMask(g,components(g,true),0,side,side,new T.Vector2(.23,.25),2)).toThrow(/Shared paint/);
  m.dispose();
  for(const bad of [
    (d:any)=>d.buffers[0].uri="unavailable.bin",
    (d:any)=>d.nodes[0].children=[0],
    (d:any)=>d.accessors[0].count=1e9,
    (d:any)=>d.accessors[0].byteOffset=-1,
    (d:any)=>d.bufferViews[1].byteOffset=0,
    (d:any)=>d.meshes[0].primitives[0].mode=5,
    (d:any)=>d.animations=[{}],
    (d:any)=>d.accessors[2].componentType=5126,
  ]) expect(()=>openFile(source(false,true,bad))).toThrow();
  const badIndex=source();
  badIndex[badIndex.length-4]=99;
  expect(()=>openFile(badIndex)).toThrow(/outside/);
  expect(()=>openFile(new Uint8Array(2000001))).toThrow();
});

it("runs Studio controls, protects the existing draft and requires review by the same account before sending any bytes",async()=>{
  const {PaintedBench}=await import("../src/painted-model-bench.js");
  const errors:string[]=[];
  const f={panel:"studio",group:new T.Group(),view:{active:true},editorCamera:new T.PerspectiveCamera(),inXR:false,
    blockout:{state:{},skyState:{}},warning:(s:string)=>errors.push(s)};
  const kit={scene:new T.Scene(),head:new T.Vector3(0,1.6,0),controls:{add(){},say:(s:string)=>errors.push(s)}};
  const bench=new PaintedBench(f as never,kit as never);
  const rows=new Map<string,import("nswp-sdk/ui").UiAction>();
  bench.actions(row=>{expect(rows.has(row.id)).toBe(false);rows.set(row.id,row);});
  const draft=JSON.stringify(bench.draft.model);
  const run=async (id:string,v?:string,b?:Blob)=>{
    const row=rows.get("fg-studio-import"+(id?"-"+id:""))!;
    expect(row.hidden?.(),id).toBeFalsy();
    await row.act(v,b);
  };
  bench.frame();
  await run("",undefined,new Blob([source()]));
  expect(errors).toEqual([]);
  expect(bench.view!.parts.group.visible).toBe(false);
  expect(rows.get("fg-studio-export")!.hidden!()).toBe(true);
  await run("name","Two flags");
  expect(rows.get("fg-studio-orbit")!.hidden!()).toBe(true);
  await run("orbit","30");
  expect(bench.yaw).toBe(30);
  await run("direction","0");
  expect(rows.get("fg-studio-import-direction")!.slider!.value()).toBe(0);
  await run("offset","950"); // zero-based slider, −50 mm
  expect(bench.importedHistory!.canUndo).toBe(true);
  bench.importedHistory!.stepHistory(false);
  expect(bench.importedHistory!.canUndo).toBe(false);
  await run("stretch","100"); // minimum 10%, so 110%

  expect(bench.safeToRefresh).toBe(false);
  bench.importedHistory!.stepHistory(false);
  expect(bench.importedHistory!.canRedo).toBe(true);
  f.inXR=true;
  bench.frame();
  expect(rows.get("fg-studio-import-download")!.hidden!()).toBe(true);
  await run("redo");
  expect(rows.get("fg-studio-import-orbit")!.hidden!()).toBe(true);
  expect(rows.get("fg-studio-orbit")!.hidden!()).toBe(false);
  await rows.get("fg-studio-orbit")!.act("90");
  expect(bench.yaw).toBe(90);
  expect(bench.handleSubject()).toBeUndefined();
  await run("publish");
  expect(errors).toEqual([]);
  expect(identity.item).not.toHaveBeenCalled();
  await run("name","Renamed flags");
  expect(rows.get("fg-studio-import-review")!.hidden!()).toBe(true);
  await run("publish");
  expect(identity.item).not.toHaveBeenCalled();
  identity.pubkey="b".repeat(64);
  await run("publish");
  expect(errors.pop()).toMatch(/changed/);
  expect(identity.item).not.toHaveBeenCalled();
  await run("publish");
  await run("iron");
  await run("publish");
  expect(identity.item).not.toHaveBeenCalled();
  identity.item.mockResolvedValue({event:{id:"test"},files:{}});
  await run("publish");
  expect(identity.item).toHaveBeenCalledTimes(1);
  expect(readGlb(identity.item.mock.calls[0][0].files.model.bytes).ok).toBe(true);
  await run("close");
  expect(bench.view!.parts.group.visible).toBe(false);
  await run("close");
  expect(bench.view!.parts.group.visible).toBe(true);
  expect(JSON.stringify(bench.draft.model)).toBe(draft);
  expect(errors).toEqual([]);
  f.panel="build";
  bench.frame();
});

it("edits a single point across a split diagonal and rejects a collapsed face atomically",async()=>{
  const input=source(),m=await PaintedModel.open(input);
  m.root.position.set(0,0,0);
  m.root.scale.setScalar(1);
  const ray=new T.Raycaster(new T.Vector3(.06,.02,1),new T.Vector3(0,0,-1));
  expect(m.pick(ray,undefined,true)).toBe(true);
  expect(m.vertexSelected).toBe(true);
  expect(()=>m.reshape("x",1000)).toThrow(/face/);
  expect(await m.bytes()).toEqual(input);
  expect(m.canUndo).toBe(false);
  m.reshape("z",30);
  const next=await PaintedModel.open(await m.bytes());
  const p=next.meshes[0].geometry.attributes.position;
  for(let i=0;i<p.count;i++)expect(p.getZ(i)).toBeCloseTo((i===0||i===3) ? .03 : 0);
  m.history(false);
  expect(await m.bytes()).toEqual(input);
  next.dispose();m.dispose();
});

it("opens a generated GLB from Files in XR and privately saves the complete painted copy, without publishing",async()=>{
  const {PaintedBench}=await import("../src/painted-model-bench.js");
  localImages();
  const errors:string[]=[];
  const f={panel:"studio",group:new T.Group(),view:{active:true},editorCamera:new T.PerspectiveCamera(),inXR:true,
    blockout:{state:{},skyState:{}},warning:(s:string)=>errors.push(s)};
  const kit={scene:new T.Scene(),head:new T.Vector3(0,1.6,0),controls:{add(){},say:(s:string)=>errors.push(s)}};
  const bench=new PaintedBench(f as never,kit as never);
  const rows=new Map<string,import("nswp-sdk/ui").UiAction>();
  bench.actions(row=>rows.set(row.id,row));
  const run=async (id:string)=>{
    const row=rows.get("fg-studio-import-"+id)!;
    expect(row.hidden?.()).toBeFalsy();
    await row.act();
  };
  bench.frame();
  identity.pickFile.mockResolvedValue({name:"Harbor.glb",bytes:source(true)});
  await run("files");
  expect(errors).toEqual([]);
  // The wrist now scales with one signed gesture instead of a step button.
  const {wristNumber}=await import("../src/precision-wrist.js");
  const scale=rows.get("fg-studio-import-stretch")!;
  expect(scale.hidden?.()).toBeFalsy();
  const commit=vi.fn((raw:string)=>scale.act(raw));
  const drag=wristNumber(scale.slider,()=>false,()=>true,commit)!;
  drag(.005,"drag");
  expect(commit).not.toHaveBeenCalled();
  drag(.010,"release");
  expect(commit).toHaveBeenCalledExactlyOnceWith("100"); // minimum 10%, so 110%
  await commit.mock.results[0].value;
  identity.saveFile.mockResolvedValueOnce(null);
  await run("private");
  expect(bench.safeToRefresh).toBe(false);
  identity.saveFile.mockImplementation(async file=>({private:true,name:file.name,size:file.bytes.length}));
  await run("private");
  expect(errors).toEqual([]);
  expect(identity.item).not.toHaveBeenCalled();
  const saved=identity.saveFile.mock.calls.at(-1)![0];
  expect(saved).toMatchObject({name:"harbor.glb",type:"model/gltf-binary",private:true});
  expect(Buffer.from(saved.bytes).includes(image)).toBe(true);
  expect(bench.safeToRefresh).toBe(true);
  const again=await PaintedModel.open(saved.bytes);
  expect(again.meshes[0].geometry.attributes.position.getY(2)).toBeCloseTo(1.05);
  again.dispose();
  await run("close");
  expect(bench.view!.parts.group.visible).toBe(true);
  f.panel="build";bench.frame();
});

it("turns the implicit glTF default into a Studio finish on an edit only",async()=>{
  const input=source(false,true,d=>{delete d.materials;delete d.meshes[0].primitives[0].material;});
  const m=await PaintedModel.open(input);
  expect(await m.bytes()).toEqual(input);
  m.finish("Iron");
  const again=await PaintedModel.open(await m.bytes());
  expect(again.meshes[0].material.color.getHex()).toBe(0x35323a);
  expect(again.count.materials).toBe(1);
  again.dispose(); m.dispose();
});

it("keeps a drag on its starting island and handles the entire gesture as one undo step",async()=>{
  localImages();
  const input=source(true),model=await PaintedModel.open(input);
  model.root.position.set(0,0,0);
  model.root.scale.setScalar(1);
  const ray=(x:number,y:number)=>new T.Raycaster(new T.Vector3(x,y,1),new T.Vector3(0,0,-1));
  expect(model.beginStroke(ray(.12,.35),0x123456,2)).toBe(true);
  model.dragStroke(ray(.82,.35));
  model.dragStroke(ray(2.75,.35));
  await expect(model.bytes()).rejects.toThrow(/stroke/);
  model.endStroke();
  const exported=await model.bytes(), cooked=await PaintedModel.open(exported);
  const ink=(cooked.meshes[0].material.map!.image as {data:Buffer}).data;
  for(let x=1;x<=11;x++)expect(ink[4*(11*side+x)]).toBe(0x12);
  expect(ink[4*(11*side+28)]).toBe(255);
  model.history(false);
  expect(model.canUndo).toBe(false);
  expect(await model.bytes()).toEqual(input);
  model.history(true);
  expect(await model.bytes()).toEqual(exported);
  model.beginStroke(ray(.25,.6),0x441212,3);
  model.dragStroke(ray(.82,.6));
  model.endStroke(true);
  expect(await model.bytes()).toEqual(exported);
  cooked.dispose();model.dispose();
});

it("opens Studio's own exporter output and changes one of two parts without disturbing the other material", async()=>{
  vi.stubGlobal("FileReader",class {
    result?:ArrayBuffer;
    onloadend?:()=>void;
    async readAsArrayBuffer(blob:Blob){
      this.result=await blob.arrayBuffer();
      this.onloadend?.();
    }
  });
  const {prepareModel}=await import("../src/studio-export.js");
  const {lantern}=await import("../src/studio-model.js");
  const model=lantern();
  delete model.grip;
  model.parts=model.parts.slice(0,2);
  model.parts[0].finish="Iron";
  model.parts[1].finish="Brass";
  const original=await prepareModel(model,"Two parts");
  const m=await PaintedModel.open(original.files.model.bytes);
  expect(m.meshes.length).toBe(2);
  const untouched=m.meshes[1].geometry.attributes.position.array.slice();
  m.select(0,0);
  m.reshape("x",10);
  m.finish("Porcelain");
  const reopened=await PaintedModel.open(await m.bytes());
  expect(reopened.meshes[0].material.color.getHex()).toBe(0xf3e9cc);
  expect(reopened.meshes[1].material.color.getHex()).toBe(0xe6a858);
  expect(reopened.meshes[1].geometry.attributes.position.array).toEqual(untouched);
  reopened.dispose();m.dispose();
});

it("routes a headset trigger stroke through Studio and cancels a lost hand without adding history",async()=>{
  const {PaintedBench}=await import("../src/painted-model-bench.js");
  localImages();
  const errors:string[]=[];
  const f={panel:"studio",group:new T.Group(),view:{active:true},editorCamera:new T.PerspectiveCamera(),inXR:true,
    blockout:{state:{},skyState:{}},warning:(s:string)=>errors.push(s)};
  const kit={scene:new T.Scene(),head:new T.Vector3(0,1.6,0),controls:{add(){},say:(s:string)=>errors.push(s)}};
  const bench=new PaintedBench(f as never,kit as never);
  const rows=new Map<string,import("nswp-sdk/ui").UiAction>();
  bench.actions(row=>rows.set(row.id,row));
  bench.frame();
  await bench.openModel(new Blob([source(true)]));
  await rows.get("fg-studio-import-paint")!.act();
  const mesh=bench.view!.root.getObjectByName("Flags")!;
  const ray=(x:number)=>{
    const from=mesh.localToWorld(new T.Vector3(x,.35,1));
    const hit=mesh.localToWorld(new T.Vector3(x,.35,0));
    return new T.Raycaster(from,hit.sub(from).normalize());
  };
  bench.pick(ray(.25),-1);
  expect(bench.brushPointer).toBe(-1);
  bench.dragPaint(ray(.7));
  bench.release(-1,true);
  expect(bench.canUndo).toBe(false);
  bench.pick(ray(.25),-1);
  bench.dragPaint(ray(.7));
  bench.release(-1);
  expect(bench.canUndo).toBe(true);
  bench.stepHistory(false);
  expect(bench.canUndo).toBe(false);
  expect(bench.canRedo).toBe(true);
  await rows.get("fg-studio-import-close")!.act();
  expect(errors).toEqual([]);
  f.panel="build";bench.frame();
});

it("opens the fixed tour model only on entry, turns it in place, and releases it after leaving",async()=>{
  const {tidekeeperScene}=await import("../src/quest-tidekeeper.js");
  const request=vi.fn(async()=>new Response(source()));
  vi.stubGlobal("fetch",request);
  const events=new EventTarget();
  vi.stubGlobal("addEventListener",events.addEventListener.bind(events));
  vi.stubGlobal("removeEventListener",events.removeEventListener.bind(events));
  const rows=new Map<string,import("nswp-sdk/ui").UiAction>();
  const controls={add(action?:import("nswp-sdk/ui").UiAction){if(action)rows.set(action.id,action);}};
  const scene=tidekeeperScene();
  const group=new T.Group();
  expect(request).not.toHaveBeenCalled();
  const initial=JSON.stringify(scene.recipe);
  await scene.enter({controls} as never,{group,blockout:{atmosphere:{invalidate(){}}},groundBelow:()=>3.5} as never);
  expect(request).toHaveBeenCalledWith("/Tidekeeper.glb",{mode:"same-origin",credentials:"omit",redirect:"error"});
  const model=group.getObjectByName("quest-tidekeeper")!;
  expect(model.position.toArray()).toEqual([0,3.5,1.15]);
  expect(model.scale.toArray()).toEqual([1,1,1]);
  const turn=rows.get("fg-tour-tidekeeper-yaw")!;
  await turn.act("180");
  await turn.act("361");
  expect(model.rotation.y).toBe(Math.PI);
  expect(JSON.stringify(scene.recipe)).toBe(initial);
  events.dispatchEvent(Object.assign(new Event("pagehide"),{persisted:true}));
  expect(model.parent).toBe(group);
  events.dispatchEvent(new Event("pagehide"));
  expect(model.parent).toBeNull();
});

it("moves X −12 mm and scales Y to 120%, then undoes twice and reopens both versions",async()=>{
  const {paintedControls}=await import("../src/studio-painted-controls.js");
  const {precision}=await import("../src/ux-precision.js");
  const {numberGesture}=await import("../src/studio-controls.js");
  const before=precision.enabled, original=source(), model=await PaintedModel.open(original);
  const rows=new Map<string,import("nswp-sdk/ui").UiAction>();
  model.select(0,1);
  let axis=0,version=0;
  try {
    precision.enabled=true;
    paintedControls((id,row)=>rows.set(id,{...row,id}),{
      inXR:()=>true,painting:()=>false,pointMode:()=>false,vertexSelected:()=>false,
      axis:()=>axis,setAxis:n=>{axis=n;},editVersion:()=>version,
      yaw:()=>0,turn(){},brush(){},radius:()=>3,
      reshape:(k,n,s)=>{model.reshape(k,n,s);version++;}
    });
    for(const [id,value] of [["offset",-12],["stretch",120]] as const){
      const row=rows.get(id)!;
      expect(row.hidden?.()).toBeFalsy();
      const edit=numberGesture(row.slider!,raw=>row.act(raw));
      edit.move(value-1);edit.move(value);edit.finish();edit.finish();
      axis=1;
    }
    const altered=await PaintedModel.open(await model.bytes());
    const pos=altered.meshes[0].geometry.attributes.position;
    expect(pos.getX(0)).toBeCloseTo(-.012);
    expect(pos.getY(2)-pos.getY(0)).toBeCloseTo(1.2);
    expect(pos.getX(6)).toBe(2);
    altered.dispose();
    model.history(false);
    expect(model.meshes[0].geometry.attributes.position.getX(0)).toBeCloseTo(-.012);
    model.history(false);
    expect(await model.bytes()).toEqual(original);
    const restored=await PaintedModel.open(await model.bytes());
    expect(restored.meshes[0].geometry.attributes.position.getX(0)).toBe(0);
    restored.dispose();
  }finally{precision.enabled=before;model.dispose();}
});

it("does not spend Undo on the same shared finish twice or clear Redo with a zero move",async()=>{
  const input=source(), model=await PaintedModel.open(input);
  model.finish("Iron");
  const revised=model.revision;
  model.finish("Iron");
  expect(model.revision).toBe(revised);
  model.history(false);
  expect(await model.bytes()).toEqual(input);
  model.reshape("x",0);
  expect(model.dirty).toBe(false);
  model.history(true);
  expect(model.meshes[0].material.color.getHex()).toBe(0x35323a);
  model.dispose();
});

it("keeps imported edits separate from native grouping, clay studies and world copies on all three surfaces",async()=>{
  const {PaintedBench}=await import("../src/painted-model-bench.js");
  const f={panel:"studio",group:new T.Group(),view:{active:true},editorCamera:new T.PerspectiveCamera(),inXR:false,
    studioShell:true,blockout:{state:{},skyState:{}},warning:(s:string)=>{throw Error(s);}};
  const kit={scene:new T.Scene(),head:new T.Vector3(0,1.6,0),controls:{add(){},say:(s:string)=>{throw Error(s);}}};
  const b=new PaintedBench(f as never,kit as never);
  const actions=new Map<string,import("nswp-sdk/ui").UiAction>();
  b.actions(a=>actions.set(a.id.slice(10),a));
  b.frame();
  const original=b.draft.model;
  await b.openModel(new Blob([source()]));
  for(const [desk,xr] of [[true,false],[false,false],[false,true]]){
    f.studioShell=desk; f.inXR=xr;
    b.frame();
    const ids=[...actions].filter(([,a])=>!a.hidden?.()).map(([id])=>id);
    expect(ids).toContain("import-iron");
    for (const key of ["add","group-make","solid-Union","mesh-Face","mesh-Edge","mesh-bench-smooth","place","world-save","recall"])
      expect(ids).not.toContain(key);
  }
  await actions.get("import-iron")!.act();
  f.inXR=false; f.studioShell=true; b.frame();
  await actions.get("import-undo")!.act();
  expect(b.importedHistory!.canRedo).toBe(true);
  await actions.get("import-close")!.act();
  expect(b.importedHistory).toBeUndefined();
  expect(b.draft.model).toBe(original);
  expect(actions.get("place")!.hidden?.()).toBeFalsy();
});
