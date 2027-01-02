import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { fitToSize, type HeldGrip } from "nswp-sdk/three";
import { amber, art, casting, cyan, decal, ink, ivory, rust, steel, zinc } from "./paint";

type Point = [number,number,number];
export type ToolId = "lamp"|"scanner"|"rifle";
export interface Tool {
  id: ToolId;
  model: T.Group;
  grips: HeldGrip[];
  size: Point;
  sight: Point;
  support?: T.Object3D;
  moving?: T.Object3D;
  cover?: T.Group;
  light?: T.SpotLight;
  indicator?: T.Mesh;
  shot?: T.AnimationAction;
  mixer?: T.AnimationMixer;
}

function grip(at:Point):HeldGrip {
  return {at,palm:[-1,0,0],fingers:[0,0,-1],close:"wrap",closed:.64};
}

function handle(model:T.Group,c:number,z:number) {
  const g=casting(model);
  g.box(ink,0,.08,z,.04,.154,.047,.009);
  for(let i=0;i<10;i++)g.box(0x29383f,0,.032+i*.009,z,.042,.004,.049,.002);
  g.box(c,0,.018,z,.053,.023,.066,.007);
  g.box(ink,0,.006,z,.058,.012,.07,.005);
  g.box(rust,0,.122,z-.026,.024,.027,.013,.003);
  g.finish();
}

export function lamp():Tool {
  const model=new T.Group();
  model.name="Arc lamp";
  handle(model,amber,.048);
  const g=casting(model);
  g.round(ink,0,.174,-.055,.065,.1,"z",.08,32);
  for(let i=0;i<5;i++)g.round(steel,0,.174,-.094+i*.011,.08-i*.002,.005,"z",.08-i*.002,32);
  g.round(amber,0,.174,-.036,.073,.014,"z",.073,32);
  g.round(ink,0,.174,-.107,.084,.019,"z",.084,32);
  g.round(ivory,0,.174,-.118,.074,.004,"z",.074,32);
  g.round(zinc,0,.174,-.122,.071,.004,"z",.069,32);
  g.box(amber,0,.174,.03,.115,.109,.124,.021);
  g.box(ink,0,.174,.087,.101,.097,.029,.014);
  g.box(steel,0,.174,.101,.086,.083,.009,.007);
  g.box(ink,0,.174,.105,.063,.048,.007,.004);
  for(const s of [-1,1]){
    for(let i=0;i<5;i++)g.box(ink,s*.057,.178,-.006+i*.012,.003,.044,.005);
    for(const j of [-1,1])g.round(zinc,s*.033,.174+j*.032,.106,.004,.004,"z",.004,6);
  }
  g.box(ink,0,.227,.044,.048,.012,.068,.006);
  g.box(rust,0,.233,.052,.032,.006,.028,.003);
  g.finish();
  const light=new T.SpotLight(0xffdf98,48,12,.44,.65,1.65);
  light.position.set(0,.174,-.125);
  light.target.position.set(0,.174,-1);
  model.add(light,light.target);
  const indicator=decal(model,art(256,128,c=>{
    c.fillStyle="#80ffe1";
    for(let i=0;i<4;i++)c.fillRect(12+i*60,20,40,88);
  }),.045,.022,0,.174,.11);
  return {id:"lamp",model,grips:[grip([0,.076,.048])],size:[.168,.258,.234],sight:[0,-.245,-.41],light,indicator};
}

export function scanner():Tool {
  const model=new T.Group();
  model.name="Field scanner";
  handle(model,cyan,.034);
  const g=casting(model);
  g.box(ink,0,.153,0,.163,.071,.202,.016);
  g.box(0x14868e,0,.166,0,.167,.042,.208,.013);
  g.box(ink,0,.186,0,.148,.019,.194,.009);
  g.box(steel,0,.158,.104,.12,.046,.013,.006);
  for(let i=0;i<8;i++)g.box(ink,-.04+.0115*i,.158,.111,.005,.025,.003);
  g.round(ink,.083,.173,-.056,.025,.04,"x");
  g.round(amber,.107,.173,-.056,.018,.011,"x");
  for(const s of [-1,1])g.round(zinc,s*.054,.198,-.084,.014,.039,"x");
  g.finish();
  const face=art(512,640,c=>{
    c.fillStyle="#001d26";c.fillRect(0,0,512,640);
    c.lineWidth=3;
    for(let i=0;i<512;i+=32){c.fillStyle="#08404b";c.fillRect(i,0,2,640);c.fillRect(0,i,512,2);}
    c.strokeStyle="#22adaf";
    for(let i=1;i<=4;i++){c.beginPath();c.arc(256,312,i*57,0,2*Math.PI);c.stroke();}
    c.fillStyle="#76ffe1";c.font="bold 38px monospace";c.fillText("SIGNAL   04",25,58);c.fillText("TRACKING",25,603);
    c.fillRect(73,310,372,4); c.fillRect(254,107,4,408);
    for(const [x,y] of [[280,202],[105,325],[395,352],[311,416]]){c.beginPath();c.arc(x,y,12,0,7);c.fill();}
  });
  decal(model,face,.132,.16,0,.196,.004).rotation.x=-Math.PI/2;
  const cover=new T.Group();cover.name="Cover";cover.position.set(0,.202,-.084);model.add(cover);
  const lid=casting(cover);
  lid.box(0xc8d7d5,0,0,.085,.14,.01,.17,.004);
  lid.box(ink,0,.005,.08,.126,.005,.126,.003);
  lid.box(0x207479,0,.009,.08,.115,.004,.119,.002);
  lid.box(amber,0,.005,.172,.054,.018,.026,.005);
  for(let i=-2;i<=2;i++)lid.box(rust,i*.008,.014,.172,.003,.002,.018);
  lid.finish();
  const faceplate=art(256,256,c=>{
    c.fillStyle="#183943";c.fillRect(0,0,256,256);
    c.fillStyle="#ccebe4";c.font="bold 64px sans-serif";c.fillText("RX–4",45,125);
    c.fillStyle="#45e9e8";for(let i=0;i<7;i++)c.fillRect(50+i*23,150,16,28);
  });
  decal(cover,faceplate,.103,.103,0,.012,.08).rotation.x=-Math.PI/2;
  const moving=new T.Object3D();moving.name="Latch";moving.position.set(0,.015,.172);cover.add(moving);
  return {id:"scanner",model,grips:[grip([0,.076,.034])],size:[.2,.22,.222],sight:[0,-.2,-.41],moving,cover};
}

export async function rifle():Promise<Tool>{
  // The practice model's raw origin differs from the fitted item frame by 55 mm.
  const {scene,animations}=await new GLTFLoader().loadAsync("./practice.glb");
  const model=new T.Group(),size:Point=[.098,.275,.882];
  model.name="Practice rifle";
  model.add(fitToSize(scene,size));
  const flash=scene.getObjectByName("flash");
  if(flash)flash.visible=false;
  const mixer=new T.AnimationMixer(scene);
  const clip=T.AnimationClip.findByName(animations,"fire");
  if(!clip)throw Error("Practice prop needs fire clip");
  const shot=mixer.clipAction(clip).setLoop(T.LoopOnce,1);
  const grips=[grip([.036,.087,.221]),grip([.005,.155,-.075])];
  grips[0].fingers=[0,-.35,-1];
  const support=new T.Object3D();support.name="Fore-end";support.position.set(...grips[1].at);model.add(support);
  return {id:"rifle",model,size,grips,support,mixer,shot,sight:[-.005,-.256,-.297]};
}
