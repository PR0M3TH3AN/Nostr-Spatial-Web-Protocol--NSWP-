import * as T from "three"; import fs from "fs";
import {open,canvasFor,pixels} from "./webgl.mjs";
import { worlds } from "../../../sites/forge/test/effects-before.js";
const src=process.argv[2],tag=process.argv[3];
const {createCanvas}=(await import("module")).createRequire("/opt/node-tools/")("@napi-rs/canvas");
const { Blockout, groundMaterial }=await import(src+"/blockout.ts"),{ Workshop }=await import(src+"/fx.ts"),{ Stickers }=await import(src+"/decals.ts"),{ original }=await import(src+"/catalog.ts"),{ layout, studio }=await import(src+"/voxel/studio.ts");
const W=700,H=500;const gl=open(W,H);(globalThis as any).self=globalThis;
const r=new T.WebGLRenderer({canvas:canvasFor(gl) as any,context:gl as any});r.setSize(W,H,false);r.toneMapping=T.ACESFilmicToneMapping;
fs.mkdirSync("/tmp/cmp",{recursive:true});
for(const name of ["Fire","painted fire","Smoke","Sparks","Steam","Splash","Shards","a fire someone changed"]){
  const {effects,kit}=worlds[name];
  const scene=new T.Scene();scene.background=new T.Color(0x30343c);scene.add(new T.HemisphereLight(0xffffff,0x777777,1));
  const floor=new T.Mesh(new T.PlaneGeometry(20,20).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x777777}));floor.position.y=-.03;scene.add(floor);
  const group=new T.Group();scene.add(group);const b=new Blockout(new T.Scene(),group,groundMaterial());
  const fx=new Workshop(group,b,new Stickers(group),{context:{state:"suspended"}} as any);
  b.apply(layout({...studio(),effects:structuredClone(effects),...(kit?{paint:{...original,effects:structuredClone(kit)}}:{})}));fx.apply(true);
  group.traverse((o:any)=>{if(o!==fx.root&&o.isMesh){let p=o;while(p&&p!==fx.root)p=p.parent;if(!p)o.visible=false;}});
  const cam=new T.PerspectiveCamera(60,W/H,.05,100);cam.position.set(.4,1.4,3);cam.lookAt(0.3,.7,0);cam.updateMatrixWorld();
  for(let i=0;i<150;i++)fx.tick(1/72,null,cam.position,false,false,()=>false,undefined,cam);
  scene.updateMatrixWorld();r.render(scene,cam);
  const c=createCanvas(W,H),g=c.getContext("2d"),im=g.createImageData(W,H);im.data.set(pixels(gl));g.putImageData(im,0,0);
  fs.writeFileSync("/tmp/cmp/"+tag+"-"+name.replace(/ /g,"_")+".png",c.toBuffer("image/png"));
}
gl.close();process.exit();
