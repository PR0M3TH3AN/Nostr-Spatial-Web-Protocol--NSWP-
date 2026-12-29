import {expect,it} from "vitest";
import * as T from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {Workshop} from "../src/fx.js";
import {Stickers} from "../src/decals.js";
import {site} from "../src/fx-data.js";
import {empty} from "../src/effect-editor.js";
import {original} from "../src/catalog.js";
import {checked} from "../src/library.js";
import {studio} from "../src/voxel/studio.js";
import {capacity} from "../src/particles.js";
function world(layers:any[],count=1){
  const [first,...also]=layers;
  const r=checked({format:48,seed:11,studio:{...studio(),paint:{...original,effects:{own:[{...first,also,id:1,name:"Test"}]}},effects:Array.from({length:count},()=>({...site("Emitter"),burst:"Smoke",own:1}))}});
  expect(r.format).toBe(48);
  const group=new T.Group(),b=new Blockout(new T.Scene(),group,groundMaterial());
  const fx=new Workshop(group,b,new Stickers(group),{context:{state:"suspended"}} as any);
  b.apply(r.studio!);
  fx.apply(true);
  const eyes=[-.032,.032].map(x=>{
    const cam=new T.PerspectiveCamera(90,1,.05,100);
    cam.position.set(x,.12,2);cam.updateMatrixWorld();return cam;
  });
  const camera=new T.ArrayCamera(eyes);
  camera.position.set(0,.12,2);camera.updateMatrixWorld();
  const frame=()=>fx.tick(1/72,null,camera.position,false,false,()=>false,undefined,camera);
  return {fx,frame};
}
it("J. The one-screen thinning budget must include the velocity extension of a trail",()=>{
  const layer={...empty,shape:"Cone",area:0,life:1000,puff:1000,rate:576,start:40,end:40,wide:600,tall:10,trail:400,speed:8000,varySpeed:0,varySize:0,wander:0,lift:0,spread:0};
  const {fx,frame}=world(Array(6).fill(layer));
  frame();
  const g=fx.batch.mesh.geometry,attr=(key:string)=>g.getAttribute(key);
  // Sum projected octagons actually sent. Both 90° square eyes see the entire sprite.
  // No tumble or x velocity here. The trail runs vertically as in particles.ts vertex code.
  let area=0;
  for(let i=0;i<fx.batch.count;i++){
    const x=attr("centerFX").getX(i),y=attr("centerFX").getY(i)-.12,z=2-attr("centerFX").getZ(i);
    const size=Math.min(.24*z,attr("diameter").getX(i));
    const width=size*6,height=size*.1+Math.abs(attr("motion").getY(i))*.4;
    if(Math.abs(x)+.032+width/2>z||Math.abs(y)+height/2>z||attr("motion").getX(i)!==0)throw Error("clipped or tilted");
    area+=width*height*(2*Math.SQRT2-2)/(4*z*z);
  }
  console.log({live:fx.batch.live,shown:fx.batch.count,accounted:fx.batch.filling,projected:area});
  expect(fx.batch.live).toBeLessThanOrEqual(capacity);
  expect(area).toBeGreaterThan(0);
  expect(area).toBeLessThanOrEqual(1);
});
it("K. Burst work stays proportional to the live particle cap",()=>{
  const layer={...empty,rate:576,life:20000,puff:10000};
  const {fx,frame}=world(Array(6).fill(layer),24);
  let births=0;
  const add=fx.batch.add.bind(fx.batch);
  fx.batch.add=(...args:Parameters<typeof add>)=>{births+=args[3]??1;return add(...args);};
  const t=performance.now();frame();
  console.log({births,live:fx.batch.live,shown:fx.batch.count,ms:performance.now()-t});
  expect(fx.batch.live).toBeLessThanOrEqual(capacity);
  expect(births).toBe(capacity);
  frame();expect(births).toBe(capacity);
});
it("L. One with every second particle is local to the emitter",()=>{
  const first={...empty,title:"First",rate:4},second={...empty,title:"Second",every:2};
  const {fx,frame}=world([first,second,{...first,title:"Third"}]);
  const add=fx.batch.add.bind(fx.batch), born:Record<string,number>={};
  fx.batch.add=(...args:Parameters<typeof add>)=>{const k=args[0].title!;born[k]=(born[k]??0)+(args[3]??1);return add(...args);};
  for(let i=0;i<144;i++)frame();
  console.log(born);
  expect(born.First).toBeGreaterThanOrEqual(7);
  expect(born.Second??0).toBe(Math.floor(born.First/2));
});
it("keeps every-second companions even when the first puff must be thinned",()=>{
  const first={...empty,title:"First",rate:576,puff:10000},second={...empty,title:"Second",every:2};
  const {fx,frame}=world([first,second]);
  const add=fx.batch.add.bind(fx.batch), born:Record<string,number>={};
  fx.batch.add=(...args:Parameters<typeof add>)=>{const k=args[0].title!;born[k]=(born[k]??0)+(args[3]??1);return add(...args);};
  frame();
  expect(born.First).toBe(576);
  expect(born.Second).toBe(288);
});
