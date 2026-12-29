// Offline CPU census. Run from the repo root with node --import tsx.
// Instrument a temporary copy of Forge, never the served program. Count source
// evaluations, not bytes on the heap (a JS engine may elide an allocation).
import { build } from "esbuild";
import { parseAst } from "rolldown/parseAst";
import { readFileSync, unlinkSync } from "node:fs";
import { relative } from "node:path";
import * as T from "three";

// To compare without changing the checkout, pass the original source of
// these three modules on stdin, separated by NUL (command in CODEX-REPORT).
const originals = new Map();
if (process.argv.includes("--baseline-stdin")) {
  const modules = ["blockout.ts", "particles.ts", "forge.ts"];
  const files = readFileSync(0, "utf8").split("\0");
  if (files.length !== modules.length + 1 || files.pop() || files.some(s=>!s.length))
    throw Error("Expected three NUL-terminated source files");
  modules.forEach((name,i)=>originals.set(name, files[i]));
}
const names = [], hits = globalThis.__hits = new Float64Array(500000);
function instrument(path) {
  const text = originals.get(relative("sites/forge/src",path)) ?? readFileSync(path, "utf8");
  const source = parseAst(text,{lang:"ts"},path);
  const edits = [];
  const lines=[0];
  for (let i=0;i<text.length;i++) if(text[i]==="\n") lines.push(i+1);
  function visit(node, parent, enclosing) {
    if(!node?.type||node.type.startsWith("TS")&&!node.expression)return;
    const start=node.start;
    const counter = (kind, label) => {
      let line=1;
      while(lines[line]<=start)line++;
      const id = names.push([kind, relative("sites/forge/src",path)+":"+line+" "+label]) - 1;
      return "globalThis.__hits["+id+"]++";
    };
    const wrap = (body, code) => {
      edits.push([body.start, "("+code+","]);
      edits.push([body.end, ")"]);
    };
    let scope = node.type==="ClassDeclaration"?node.id?.name:parent;
    if (["FunctionDeclaration","FunctionExpression","ArrowFunctionExpression"].includes(node.type) && node.body) {
      const name=node.id?.name??enclosing.key?.name??enclosing.id?.name;
      scope = enclosing.type==="MethodDefinition"?parent+"."+name:name??parent+"/cb";
      const code = counter("calls",scope);
      if (node.body.type==="BlockStatement") edits.push([node.body.start+1, code+";"]);
      else wrap(node.body,code);
    }
    if (["ObjectExpression","ArrayExpression","NewExpression","ArrowFunctionExpression"].includes(node.type)) {
      wrap(node,counter("creates",parent+" "+node.type));
    }
    for(const child of Object.values(node)){
      if(Array.isArray(child)){for(const n of child)visit(n,scope,node);}
      else if(child?.type)visit(child,scope,node);
    }
  }
  visit(source,"module");
  edits.sort((a,b)=>a[0]-b[0]);
  let at=0, out="";
  for(const [i,code] of edits){out+=text.slice(at,i)+code;at=i;}
  return {loader:"ts",contents:out+text.slice(at)};
}

const out = new URL(".forge-count-"+process.pid+".mjs",import.meta.url);
await build({
  stdin:{contents:["forge","preview-levels","new-kinds","stress640","guard-dressing","game","library","voxel/recipe"].map(m=>'export * from "./'+m+'.ts";').join("\n"),resolveDir:process.cwd()+"/sites/forge/src"},
  logLimit:2,bundle:true, platform:"node", packages:"external", format:"esm", outfile:out.pathname,
  plugins:[{name:"count",setup(b){b.onLoad({filter:/\/sites\/forge\/src\/.*\.ts$/},({path})=>instrument(path));}}],
});
globalThis.__questTour=true;
const mod=await import(out.href).finally(()=>unlinkSync(out));
const stub=(o={})=>new Proxy(o,{get:(t,k)=>k in t?t[k]:k==="then"?undefined:()=>undefined});
const el=()=>stub({dataset:{},style:{},querySelector:el,attachShadow:el,getContext:()=>stub({createRadialGradient:()=>stub(),createLinearGradient:()=>stub(),measureText:()=>({width:10})})});
Object.assign(globalThis,{
  location:new URL("https://forge.invalid/"),window:stub(),document:stub({baseURI:"https://forge.invalid/",body:el(),createElement:el,querySelector:()=>null}),
  Worker:class{postMessage(){} terminate(){}}, fetch:()=>{throw Error("offline");},
});
for(const type of ["Object3D","Matrix4","Quaternion","Vector3","Box3","Sphere","Frustum","FrustumArray","Plane","Color","Ray","InstancedMesh"]){
  const proto=T[type].prototype;
  for(const name of Object.getOwnPropertyNames(proto)){
    const fn=Object.getOwnPropertyDescriptor(proto,name).value;
    if(name==="constructor"||typeof fn!=="function")continue;
    const id=names.push(["three",type+"."+name])-1;
    proto[name]=function(...args){hits[id]++;return fn.apply(this,args);};
  }
}
for(const guard of [true,false]){
  mod.roomFittings.open=mod.faceCuts.open=true;
  const recipe=guard?await mod.previewLevel("bunker"):mod.stressWorld640();
  if(guard)Object.assign(recipe.studio.entities.find(e=>e.kind==="spawn"),{x:4400,z:7200});
  mod.roomFittings.open=mod.faceCuts.open=false;
  const s=recipe.studio;
  const scene=new T.Scene(), camera=new T.ArrayCamera([new T.PerspectiveCamera(85,1,.05,500),new T.PerspectiveCamera(85,1,.05,500)]);
  const arch=new T.Group();arch.name="nswp-arch";scene.add(arch);
  const head=new T.Vector3(guard?4.4:0,1.6,guard?7.2:0);
  camera.position.copy(head);camera.rotation.y=(guard?275:-24)*Math.PI/180;camera.updateMatrixWorld();
  camera.cameras.forEach((eye,i)=>{
    eye.position.copy(head);
    eye.quaternion.copy(camera.quaternion);
    eye.translateX(i ? .032 : -.032);
    eye.updateMatrixWorld();
  });
  const kit={scene,head,camera,editView:c=>c(),sign:()=>new T.Sprite(),note(){},sound(){},
    controls:stub({means:()=>stub(),theme:{motion:true}}),audio:stub({context:stub({state:"suspended"})})};
  const f=new mod.Forge(kit,recipe), b=f.blockout;
  f.published=f.built=true;
  f.camera=camera;
  f.renderer={xr:{isPresenting:true,getCamera:()=>camera,getSession:()=>null}};
  b.placeLit=guard;
  b.apply(s);b.arrive();
  if(guard)f.objects.previewDressing=mod.guardDressing(readFileSync("sites/forge/rifle-trial/rifle.forge-model.json","utf8"));
  f.objects.apply(s.models,(_x,_z,from)=>from-.08,s.effects);
  f.volumes.apply(s.zones);
  f.displays.apply(s.signs,true);f.displays.play(true);f.volumes.play(true);
  f.fx.apply(true);f.displays.equipment(f.fx);
  f.groundOffset=f.footing(recipe,head.x,head.z,guard ? .4 : recipe.boundsMm[4]/1000)??0;
  f.group.position.y=-f.groundOffset;
  const hud=mod.gameInterface(kit,f,undefined,guard);
  const dt=1/72;
  function frame(){
    f.buttonNames(dt);f.follow(head,dt);f.updateDetail(head,dt);f.updateEffects(dt);
    b.water.update(kit,dt,f.groundOffset,false,s.sky,false);
    b.wind.update(kit,dt,b.planting,false,b.water.submerged,s.sounds);
    b.weather.update(kit,dt,s.climate,b,b.water.submerged,f.groundOffset,undefined,false);
    b.atmosphere.update(dt,true,false,b.water.submerged,b.weather.fog,b.weather.tint,!!s.climate,b.wind.vector.value);
    hud(dt);
    scene.updateMatrixWorld();
    f.visibility.begin(f.group,camera);
    f.visibility.end(f.group);
  }
  for(let i=0;i<72;i++)frame();
  hits.fill(0);
  const frames=72;
  for(let i=0;i<frames;i++)frame();
  const rows=names.flatMap(([kind,label],i)=>hits[i]?[[kind,hits[i]/frames,label]]:[])
    .sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]) || a[2].localeCompare(b[2]));
  console.log(guard?"guard":"bellwater",f.group.children.length, "children",f.view.active, "table",f.ready,"ready", f.groundOffset,recipe.terrain.heightMm,"height",f.respawns,"respawns",f.fx.batch.mesh.geometry.instanceCount,"particles");
  if(process.argv.includes("--all"))console.log(JSON.stringify(rows));
  else for(const kind of ["calls","creates","three"]) console.table(rows.filter(r=>r[0]===kind).slice(0,16));
}
