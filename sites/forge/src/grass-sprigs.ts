import * as T from "three";
import {leavesShadow,sprigDepth} from "./flashlight-casters.js";
import { shape, stream } from "./plant-recipe.js";
import { forgeLighting } from "./light-lod.js";
import { windGLSL, type Wind } from "./wind.js";
import { ViewInstances } from "./visibility.js";

// The renderer can also be used without the editor brush or its undo state.
type Cover = "flowers" | "clover" | "reeds";

export type Sprig = {
  kind:Cover; x:number; z:number; lift:number; height:number; turn:number;
  dry:number; variation:number; bloom:number;
};
const tau=2*Math.PI;
const flowers=[0xfffaf0,0xf9bd24,0x849afa,0xd23c30];
const green=0x6e9b46, stalk=0x679238;
const foliage=0, leaflet=1, flowerStem=2, petal=3, pollen=4, plume=5;

// A cell is 30 cm across. Build one indexed specimen per cover, with
// separate growth points inside it. Turn, size, seed and bloom vary per cell.
export function sprigShape(kind:Cover,xr:boolean) {
  const {put,index,done}=shape(), random=stream(211), p=new T.Vector3(), n=p.clone(), color=new T.Color();
  const vertex=(x:number,y:number,z:number,hex:number,light:number,role=foliage,
    u=0,v=0,nx=0,nz=0)=>{
    const flex=kind==="reeds"?.13*y*y:kind==="flowers"?.32*y*y:.035*y;
    return put(p.set(x,y,z),n.set(nx,1,nz).normalize(),color.setHex(hex),light,u,v,Math.max(0,flex),role);
  };
  const quad=(a:number,b:number,c:number,d:number)=>index.push(a,b,c,a,c,d);
  // A curved ribbon with a standing rib and a drooping tip.
  function strip(x:number,y:number,z:number,a:number,h:number,reach:number,fall:number,
    width:number,taper:number,steps:number,hex:number,role=foliage,cross=false){
    const dx=Math.cos(a),dz=Math.sin(a);
    for(let k=0;k<=steps;k++) {
      const t=k/steps, w=width*(1-taper*t*t), lean=reach*t*(.35+.65*t);
      for(const sign of [-1,1]) {
        const i=vertex(x+dx*lean+(cross?dx:-dz)*w*sign,y+h*t-fall*t*t*t,z+dz*lean+(cross?dz:dx)*w*sign,
          hex,.52+.61*t+.07*sign,role,0,0,-dx*.28-dz*sign*.18,-dz*.28+dx*sign*.18);
        if(k && sign===1)quad(i-3,i-2,i,i-1);
      }
    }
  }
  if(kind==="clover") {
    const count=xr?8:16;
    for(let i=0;i<count;i++){
      const a=i*2.4, r=Math.sqrt((i+.3)/count)*.19;
      const x=r*Math.cos(a),z=r*Math.sin(a), y=.036+random()*.047;
      const leaf=(.036+random()*.011)*(xr?1.19:1);
      strip(x,-.009,z,a,y+.009,0,0,.0013,.1,1,stalk);
      for(let j=0;j<3;j++) {
        const b=a+j*tau/3, dx=Math.cos(b),dz=Math.sin(b), tilt=random()*.35-.11;
        const wide=leaf*.42, tone=.72+random()*.27;
        // All three leaflets meet at one petiole. Fold the two halves
        // along the midrib. The shader trims the round, notched outline.
        const steps=xr?1:2;
        for(let k=0;k<=steps;k++) {
          const u=k*2/steps-1;
          for(const v of [0,1]) {
            const id=vertex(x+leaf*v*dx+wide*u*dz,y+leaf*v*(tilt+.12*Math.abs(u)),
              z+leaf*v*dz-wide*u*dx,0x579343,tone*(.73+.35*v),leaflet,u,v,
              -tilt*dx-.38*u*dz,-tilt*dz+.38*u*dx);
            if(k && v)quad(id-3,id-2,id,id-1);
          }
        }
      }
    }
    // A 24 mm flower head, with cream florets above older pink ones.
    const y=.111, sides=xr?5:10, bands=xr?3:6;
    strip(0,-.01,0,0,y+.01,0,0,.0014,.14,1,stalk,flowerStem);
    for(let k=0;k<=bands;k++) {
      const t=k/bands, lat=Math.PI*(t-.5);
      for(let j=0;j<=sides;j++) {
        const a=tau*(j+.42*(k%2))/sides,dx=Math.cos(a),dz=Math.sin(a);
        const r=.012*Math.cos(lat)*(1+.075*Math.sin(3*a+4*k));
        const id=vertex(dx*r,y+.011*Math.sin(lat),dz*r,t<.45?0xe4c7b7:0xfff9e2,
          (.65+.42*t)*(.89+.19*random()),flowerStem,0,0,dx*r*95,dz*r*95);
        if(k && j) {
          const prev=id-1-sides;
          if(k>1)index.push(prev-1,prev,id);
          if(k<bands)index.push(prev-1,id,id-1);
        }
      }
    }
  } else if(kind==="flowers") {
    const count=xr?14:42;
    for(let i=0;i<count;i++) {
      const a=i*2.4, r=.195*Math.sqrt((i+.5)/count), h=.145+.14*random();
      strip(r*Math.cos(a),-.023,r*Math.sin(a),tau*random(),h,.042+.103*random(),.072*random(),
        (xr?.016:.011)*(.72+.5*random()),.93,xr?2:3,i%3?green:0x85aa53);
    }
    const y=.314, petals=xr?7:10;
    strip(0,-.016,0,0,y+.016,0,0,.0022,.3,1,stalk,flowerStem);
    const centre=vertex(0,y+.005,0,0xffac21,1,pollen);
    for(let i=0;i<petals;i++) {
      const a=i*tau/petals,dx=Math.cos(a),dz=Math.sin(a);
      const disk=vertex(.005*dx,y+.002,.005*dz,0xf6b821,1,pollen);
      const next=vertex(.005*Math.cos(a+tau/petals),y+.002,.005*Math.sin(a+tau/petals),0xd99113,1,pollen);
      index.push(centre,disk,next);
      const steps=xr?1:3;
      for(let j=0;j<=steps;j++){
        const t=j/steps,r=.003+.018*t,w=.002+.0047*Math.sin(2.45*t);
        for(const sign of [-1,1]){
          const id=vertex(dx*r-dz*w*sign,y+.006*t*t+.007*dx*t,dz*r+dx*w*sign,
            0xffffff,.74+.29*t,petal,sign,t,dx*.5,dz*.5);
          if(j && sign===1)quad(id-3,id-2,id,id-1);
        }
      }
    }
  } else {
    const count=xr?3:5;
    for(let i=0;i<count;i++) {
      const a=i*2.4,r=.035+.122*random(),x=r*Math.cos(a),z=r*Math.sin(a);
      const h=1.02+.68*random(), sway=.04+.13*random();
      const at=(t:number)=>sway*t*(.35+.65*t);
      const stem=(t:number)=>[x+Math.cos(a)*at(t),h*t,z+Math.sin(a)*at(t)] as const;
      strip(x,-.06,z,a,h+.06,sway,0,.008,.57,xr?2:4,0x8d9b48);
      strip(x,-.06,z,a,h+.06,sway,0,.006,.57,xr?2:4,0x8d9b48,foliage,true);
      const leaves=xr?4:7;
      for(let j=0;j<leaves;j++) {
        const t=.19+.63*j/leaves;
        strip(...stem(t),a+j*2.86,.28+.18*random(),.28+.18*random(),.21+.22*random(),
          .019+.01*random(),.96,xr?2:4,j%2?0x729448:0x93a958);
      }
      if(i%2===0)for(let k=0;k<(xr?2:8);k++)
        strip(...stem(.93+.04*random()),a+k*2.4,.18+.12*random(),.04+.044*random(),.025,
          xr?.023:.012,.9,xr?1:3,k%2?0xb48b62:0xc7a673,plume);
    }
  }
  return done();
}

/** What a part does to its own shape, and how it leans: for the eye, and for a flashlight's shadow. */
const sprigShapeOf=(kind:Cover)=>`#include <begin_vertex>
        ${kind==="flowers"?`
          if(part==3.) {
            // Narrow rays, cupped yellow petals, blue notched tips, broad red petals.
            float t=uv.y;
            vec2 axis=normalize(position.xz);
            transformed.xz+=vec2(-axis.y,axis.x)*uv.x*t*
              (variety<.25?-.002:variety<.5?.001:variety<.75?-.001:.003);
            transformed.y+=t*(variety<.25?-.005:variety<.5?.005:variety<.75?.004*abs(uv.x):.009);
          }`:""}
        vec2 root=instanceMatrix[3].xz;
        float phase=forgeWindClock*2.2+dot(root,vec2(.67,.31));
        vec2 wind=forgeWind.xy*forgeWindAt(root)*forgeFlex.x*(.71+.29*sin(phase));
        transformed.xz+=vec2(dot(instanceMatrix[0].xz,wind),dot(instanceMatrix[2].xz,wind))
          /length(instanceMatrix[0].xz);
        if(part>=2. && instanceColor.b==0.)transformed=vec3(0.);`;
/** A clover's leaf is cut round. Leaves its block open. */
const cloverCut=`if(cloverUV.z>.5){
        float side=abs(cloverUV.x), v=cloverUV.y;
        float notch=.084*exp(-side*side*45.);
        vec2 leaf=vec2(side*(1.24-.52*v),2.05*(v+notch-.49));
        if(dot(leaf,leaf)>1.)discard;`;
// Keep all the parts of one cover in one draw. Instance colour stores
// variety, dryness and bloom. The two flex channels hold bend and part.
function sprigMaterial(kind:Cover,wind:Wind) {
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  mat.customProgramCacheKey=()=>"cover-"+kind;
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{forgeWind:wind.vector,forgeWindClock:wind.clock,
      petals:{value:flowers.map(c=>new T.Color(c))}});
    const varying=kind==="clover"?"varying vec3 cloverUV;\n":"";
    shader.vertexShader=windGLSL+varying+"attribute vec2 forgeFlex; uniform vec3 petals[4];\n"+
      shader.vertexShader.replace("#include <color_vertex>",`
        float part=forgeFlex.y;
        float variety=instanceColor.r;
        float dry=instanceColor.g;
        vec3 pigment=color.rgb;
        if(part<1.5){
          pigment*=.82+.32*variety;
          pigment=mix(pigment,vec3(.50,.36,.105)*(.4+pigment.g),dry);
        }
        ${kind==="flowers"?`
          if(part==3.)pigment*=petals[int(variety*4.)];
          if(part==4. && variety>.75)pigment*=vec3(.065,.055,.12);`:""}
        ${kind==="clover"?"cloverUV=vec3(uv,part==1.?1.:0.);":""}
        vColor=vec4(pigment,1.);`)
      .replace("#include <begin_vertex>",`${sprigShapeOf(kind)}
      `);
    shader.fragmentShader=varying+shader.fragmentShader
      .replace("#include <lights_fragment_begin>",forgeLighting)
      .replace("#include <normal_fragment_begin>","#include <normal_fragment_begin>\nnormal*=faceDirection;");
    if(kind==="clover")shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      ${cloverCut}
        float pale=1.-smoothstep(.015,.095,abs(v-.66+.24*side));
        diffuseColor.rgb*=.92+.36*pale+.08*cos(30.*(v-.35*side))+.11*(1.-smoothstep(0.,.07,side));
      }`);
  };
  return mat;
}

export class CoverDrawing {
  private readonly batches=new Map<Cover,ViewInstances>();
  private readonly matrix=new T.Matrix4();
  private readonly tint=new T.Color();
  private xr=false;
  constructor(private readonly group:T.Group,private readonly wind:Wind,private readonly capacity:number){}
  get count(){return this.batches.size;}
  // An edit to one stand leaves other stands' instance buffers and bounds intact.
  apply(roots:Iterable<Sprig>,xr:boolean,season:number,changed?:ReadonlySet<Cover>) {
    if(xr!==this.xr){this.clear();changed=undefined;}
    this.xr=xr;
    const autumn=Math.max(0,1-Math.abs(season-288)/52);
    for(const [kind,batch] of this.batches)if(!changed || changed.has(kind))batch.count=0;
    for(const p of roots) {
      if(!Number.isFinite(p.lift) || (changed && !changed.has(p.kind)))continue;
      let batch=this.batches.get(p.kind);
      if(!batch) {
        batch=new ViewInstances(sprigShape(p.kind,xr),sprigMaterial(p.kind,this.wind),this.capacity);
        batch.name="forge-cover-"+p.kind;
        leavesShadow(batch,sprigDepth(batch.material as T.Material,p.kind,this.wind,sprigShapeOf(p.kind),p.kind==="clover"?cloverCut+"}":""));
        batch.receiveShadow=true;
        batch.count=0;
        this.group.add(batch);
        this.batches.set(p.kind,batch);
      }
      const w=.96+.12*p.variation,c=Math.cos(p.turn)*w,s=Math.sin(p.turn)*w;
      batch.setMatrixAt(batch.count,this.matrix.set(c,0,s,p.x/1000, 0,p.height,0,p.lift/1000, -s,0,c,p.z/1000, 0,0,0,1));
      batch.setColorAt(batch.count++,this.tint.setRGB(Math.min(.9999,p.variation),Math.max(p.dry,.73*autumn),p.bloom));
    }
    for(const [kind,batch] of this.batches) {
      if(changed && !changed.has(kind))continue;
      if(!batch.count){this.remove(kind,batch);continue;}
      batch.resetView();
      batch.instanceMatrix.needsUpdate=batch.instanceColor!.needsUpdate=true;
      batch.computeBoundingSphere();
    }
  }
  private remove(kind:Cover,batch:ViewInstances) {
    this.batches.delete(kind);
    this.group.remove(batch);
    batch.geometry.dispose();
    (batch.material as T.Material).dispose();
    batch.dispose();
  }
  clear(){for(const [kind,batch] of this.batches)this.remove(kind,batch);}
}

// Small, square field-guide illustrations for the library and wrist.
// Draw only a requested view, once. No second renderer or worker.
export function coverPictures() {
  const saved=new Map<string,HTMLCanvasElement>();
  return (kind:Cover,turn:number)=>{
    if(typeof document==="undefined")return null;
    const key=kind+turn, prior=saved.get(key);
    if(prior)return prior;
    const c=document.createElement("canvas");
    c.width=c.height=240;
    const g=c.getContext("2d")!, random=stream(43+turn);
    const sky=g.createLinearGradient(0,0,0,240);
    sky.addColorStop(0,"#b2d2dc");
    sky.addColorStop(.48,"#e2e7c6");
    sky.addColorStop(.52,kind==="reeds"?"#70a5ae":"#91aa5c");
    sky.addColorStop(1,kind==="reeds"?"#265663":"#234225");
    g.fillStyle=sky;g.fillRect(0,0,240,240);
    const oval=(x:number,y:number,w:number,h:number,a:number,col:string)=>{
      g.fillStyle=col;g.beginPath();g.ellipse(x,y,w,h,a,0,tau);g.fill();
    };
    if(kind==="reeds")for(let i=0;i<34;i++){
      const x=random()*240,y=163+random()*71,h=62+random()*97,dx=38*(random()-.35);
      oval(x,y,22,1,0,"#c4ecdf77");
      g.strokeStyle=i%2?"#566e34":"#779242";g.lineWidth=2;
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x,y-h*.57,x+dx,y-h);g.stroke();
      for(let k=1;k<6;k++){
        const t=k*.14, s=k%2?1:-1;
        const u=x+t*t*dx,v=y-t*h;
        g.fillStyle=k%2?"#85a346":"#45672e";
        g.beginPath();g.moveTo(u,v);
        g.quadraticCurveTo(u+19*s,v-38,u+37*s,v-16);
        g.quadraticCurveTo(u+19*s,v-31,u,v+5);g.fill();
      }
      if(i%3)for(let j=0;j<12;j++)
        oval(x+dx+(random()-.5)*8,y-h-random()*19,2,7,random()*.8,i%2?"#9a663b":"#d7ae6b");
    } else if(kind==="clover") {
      for(let i=0;i<110;i++) {
        const x=240*random(),y=55+186*i/110,a=random()*tau,r=8+10*i/110;
        for(let k=0;k<3;k++){
          const t=a+k*tau/3,dx=Math.cos(t),dy=Math.sin(t);
          oval(x+r*dx,y+r*dy,.99*r,.82*r,t,["#548835","#38713a","#6d9e45"][i%3]);
          g.strokeStyle="#e3efac70";g.lineWidth=2;g.beginPath();
          g.moveTo(x+r*(dx-.54*dy),y+r*(dy+.54*dx));
          g.lineTo(x+r*1.43*dx,y+r*1.43*dy);
          g.lineTo(x+r*(dx+.54*dy),y+r*(dy-.54*dx));g.stroke();
        }
      }
      for(const [x,y,r] of [[48,84,12],[139,116,14],[189,55,9],[82,172,16],[207,162,13]]){
        oval(x,y+r*1.65,1,r*1.7,-.14,"#889c55");
        oval(x,y,r,r,0,"#d2aa94");
        for(let j=0;j<36;j++){
          const t=j*2.4,d=r*Math.sqrt(j/36);
          oval(x+d*Math.cos(t),y+d*Math.sin(t)-2,2.6,4,t,j%3?"#fffde9":"#ece3cb");
        }
      }
    } else {
      for(let i=0;i<700;i++) {
        const x=240*random(),y=124+120*i/700,h=24+46*random();
        g.strokeStyle=["#83a754","#476e33","#9ab359","#638f39"][i%4];g.lineWidth=2;
        g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x,y-h*.7,x+42*random()-21,y-h);g.stroke();
      }
      for(let i=0;i<13;i++){
        const x=15+((i*89+turn*13)%210),y=42+11*i+random()*15;
        oval(x,y+31,1.2,32,0,"#527f31");
        for(let j=0;j<8;j++){
          const a=j*tau/8;
          oval(x+6*Math.cos(a),y+6*Math.sin(a),7,i%4?4:2,a,"#"+flowers[i%4].toString(16));
        }
        oval(x,y,4,4,0,i%4===3?"#402739":"#ddb331");
      }
    }
    saved.set(key,c);
    return c;
  };
}
