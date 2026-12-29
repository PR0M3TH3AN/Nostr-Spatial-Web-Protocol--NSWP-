import * as T from "three"; import fs from "fs";
import { createControls } from "../../../packages/sdk/src/ui/model.js"; import { Wrist } from "../../../sites/forge/src/wrist.js"; import { particleTools } from "../../../sites/forge/src/particle-tool.js"; import { armWorkspace } from "../../../sites/forge/src/arm-workspace.js";
import { LocalReflection } from "../../../sites/forge/src/local-reflection.js"; import { studio } from "../../../sites/forge/src/voxel/studio.js"; import { withStepRows } from "../../../sites/forge/src/slider-steps.js";
const {createCanvas,Path2D,GlobalFonts}=(await import("module")).createRequire("/opt/node-tools/")("@napi-rs/canvas");(globalThis as any).Path2D=Path2D;
const controls=createControls({title:"Forge"} as any);controls.addSection({id:"forge",label:"Editor"} as any);
const f:any={inXR:true,playing:false,panel:"terrain",mode:"off",group:new T.Group(),view:{active:true,landing:false,inclination:0},pen:{enabled:false,reviews:{}},elevation:{open:false},previewMode:{mode:"game",lighting:"off",lightReadout:""},
 blockout:{state:studio(),tool:null,alignment:{mode:"Guide"},penFace:{}},fx:{probe:new LocalReflection(),nodes:[]},handles:{},closeStudio(){},setMode(){},refuse:console.log,canUndo:true,canRedo:false,wake(){}};
f.wrist=new Wrist(f);const kit:any={scene:new T.Scene(),head:new T.Vector3(0,1.6,0),controls};const rows:any[]=[];
const tool=particleTools(f,kit,a=>rows.push(a),async fn=>{fn(f.blockout.state)});
controls.add(...withStepRows([...f.wrist.navigation(),...f.wrist.rows(...rows)],()=>true),...f.wrist.shortcuts([],()=>false));
tool.open("Fire");const pages=["",...process.argv.slice(2)];const W=1190,H=760,c=createCanvas(W*pages.length,H),g=c.getContext("2d");g.fillStyle="#3a4048";g.fillRect(0,0,c.width,H);
const real=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(g),"font")!;Object.defineProperty(g,"font",{get(){return real.get!.call(this);},set(v:string){real.set!.call(this,v.replace(/^(\d+)/,(m:string)=>+m>=700?"700":+m>=570?"600":"500").replace("system-ui,sans-serif","Inter"));}});
pages.forEach((p,i)=>{f.wrist.open(p||undefined);if(p==="particle-look")controls.run("fg-particle-set-look-tint");const sec=controls.view().sections.find((s:any)=>s.id==="forge")!;g.save();g.translate(W*i,0);
 const s=armWorkspace(f,false,p||undefined);const out=s.draw(g as any,sec,null,0,(b:any,v:any)=>({left:b.x+12,wide:b.w-90}));g.restore();console.log(p,out.content,out.viewport);});
fs.writeFileSync("/tmp/wrist.png",c.toBuffer("image/png"));process.exit();
