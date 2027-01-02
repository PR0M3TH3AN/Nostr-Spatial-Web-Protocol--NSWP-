import * as T from 'three';
import { PlateWindow } from '../sites/forge/src/plate-window.ts';
import { PlateDebris } from '../sites/forge/src/plate-debris.ts';
import { plateOptions } from '../sites/forge/src/plate-options.ts';
import { LocalReflection } from '../sites/forge/src/local-reflection.ts';
import { finish } from '../sites/forge/src/glazing.ts';
import { glazing, lighting } from '../sites/forge/src/fx-data.ts';

window.plateStudy=async (movie=false)=>{
 const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 r.setSize(960,640);
 const scene=new T.Scene(),root=new T.Group(),camera=new T.PerspectiveCamera(43,1.5,.03,40);
 camera.position.set(.29,1.59,3.46);camera.lookAt(0,1.34,0);
 scene.background=new T.Color(0x192836);scene.add(root);
 const key=new T.DirectionalLight(0xffe3c4,2);
 key.position.set(1,2,-.5);
 scene.add(new T.HemisphereLight(0xaacfff,0xebb681,1.4),key);
 function box(x,y,z,w,h,d,color,lit=false){
  const obj=new T.Mesh(new T.BoxGeometry(w,h,d),lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color}));
  obj.position.set(x,y,z);root.add(obj);
 }
 box(0,-.05,0,16,.1,15,0x475768);
 for(let i=-6;i<7;i++){
  box(i*.8,.001,-2,.008,.002,7,0x152431);
  box(0,.001,i*.8,10,.002,.008,0x152431);
  box(i*.82,1.7,-3,.808,3.4,.14,0x253849);
  if(i%3===0)box(i*.82+.98,1.85,-2.9,.085,1.8,.045,0xffc682,true);
 }
 for(const x of [-3.18,0,3.18]){
  for(const side of [-1,1])box(x+side*1.55,1.4,0,.1,2.2,.2,0x77858c);
  for(const y of [.35,2.45])box(x,y,0,3,.1,.2,0x8d989e);
  box(x,.17,0,3.15,.34,.13,0x374959);
  box(x,2.85,0,3.15,.7,.13,0x273541);
  box(x,2.62,.07,.5,.032,.02,0xe6f6ff,true);
 }
 const sky=new T.Color(0xadcfe4),probe=new LocalReflection(),debris=new PlateDebris(root);
 // One static room reflection behind the observer, shared by all pieces.
 box(0,1.5,4.1,12,3,.12,0x172235);
 for(const x of [-2,0,2])box(x,2.35,4,1.15,.12,.06,0xffdf99,true);
 const cube=new T.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
 const capture=new T.CubeCamera(.02,24,cube);
 capture.position.y=1.4;
 capture.update(r,scene);
 probe.uniforms.roomCube.value=cube.texture;
 probe.uniforms.roomCentre.value.set(0,1.4,0);
 probe.uniforms.roomExtent.value.set(5,1.6,4);
 probe.uniforms.roomReady.value=true;
 const face=()=>finish(probe,sky,{...glazing,opacity:5,rim:32},lighting);
 const pane=new T.Mesh(new T.PlaneGeometry(),face());
 pane.position.y=1.4;pane.scale.set(3,2,.1);root.add(pane);
 for(const x of [-3.18,3.18]){const side=pane.clone();side.position.x=x;root.add(side)}
 const glass=new PlateWindow(pane,debris,probe,sky,plateOptions,face);
 const shots={},counts={};
 const take=name=>{
  r.render(scene,camera);
  shots[name]=r.domElement.toDataURL();
  counts[name]={calls:r.info.render.calls,triangles:r.info.render.triangles,pieces:debris.count};
 };
 const ray=x=>new T.Raycaster(new T.Vector3(x,1.4,3),new T.Vector3(0,0,-1)).intersectObject(pane,false).length>0;
 const step=frames=>{for(let i=0;i<frames;i++){glass.tick(1/60);debris.tick(1/60,()=>0)}};
 const hit=(x,y)=>glass.strike(new T.Vector3(x,1.4+y,0),new T.Vector3(.1,.05,-1));
 if(movie) {
   // Fixed 60 Hz steps. Slow to quarter speed during the first release.
   for(let i=0;i<222;i++){
     if(i===20)hit(0,0);
     if(i===65)hit(.31,.06);
     if(i===171)hit(-.36,-.14);
     if(i<86 || i>155)step(2);else if(i%2)step(1);
     camera.position.set(Math.sin((i-54)*.021)*.92,1.55-.29*Math.sin(i*.018),2.33+.62*Math.cos(i*.028));
     camera.lookAt(.08,1.38-.42*Math.exp(-((i-128)**2)/250),0);
     r.render(scene,camera);
     await window.record(i,r.domElement.toDataURL("image/jpeg",.96));
   }
   return {gl:r.getContext().getError()};
 }
 take('intact');
 hit(0,0);step(8);take('first');
 const hole=ray(0),other=ray(1);
 hit(.31,.06);step(21);take('second');
 step(34);take('falling');
 const falling=debris.count;
 step(60);take('landed');
 hit(-.36,-.14);step(11);take('third');
 step(49);take('released');
 step(90);
 camera.position.set(-.5,1.8,-.25);camera.lookAt(.05,0,-.75);
 take('floor');
 debris.clear();glass.restore();
 return {shots,counts,hole,other,falling,restored:ray(0),remaining:debris.count,gl:r.getContext().getError()};
};
