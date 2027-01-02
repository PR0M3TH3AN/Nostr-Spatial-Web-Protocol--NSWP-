import * as T from "three";
import { art, casting, decal, amber, ink, steel, zinc, ivory, rust, cyan } from "./paint";

function mountainGlass(sun=false){
  return art(1024,512,c=>{
    const sky=c.createLinearGradient(0,0,0,370);
    sky.addColorStop(0,"#53b9db"); sky.addColorStop(1,"#ffefd0");
    c.fillStyle=sky; c.fillRect(0,0,1024,512);
    if(sun){c.fillStyle="#fff8dc"; c.beginPath(); c.arc(614,150,70,0,7); c.fill();}
    for(let i=0;i<4;i++){
      c.fillStyle=["#a3c5ce","#709dae","#447582","#254f5a"][i];
      c.beginPath();c.moveTo(0,512);
      for(let x=0;x<=1024;x+=4){
        const ridge=65*Math.sin(x*.011+i*6)+27*Math.sin(x*.034+2*i)+5*Math.sin(x*.63);
        c.lineTo(x,225+i*70+ridge);
      }
      c.lineTo(1024,512);c.fill();
    }
  });
}

function deck(){
  return art(1536,1536,c=>{
    c.fillStyle="#4a606b"; c.fillRect(0,0,1536,1536);
    for(let i=0;i<1536;i+=96){
      c.fillStyle="#293f4c";c.fillRect(i,0,2,1536);c.fillRect(0,i,1536,2);
      c.fillStyle="#657780";c.fillRect(i+2,0,1,1536);c.fillRect(0,i+2,1536,1);
      for(let j=0;j<1536;j+=96){c.fillStyle="#2c4148";c.fillRect(i+5,j+6,3,3);}
    }
    const shadow=c.createRadialGradient(768,670,120,768,670,800);
    shadow.addColorStop(0,"#8cb2c333");shadow.addColorStop(1,"#071825ea");
    c.fillStyle=shadow;c.fillRect(0,0,1536,1536);
    for(const side of [-1,1]){
      c.save();c.translate(768,0);c.scale(side,1);
      c.fillStyle="#f8ac48";c.fillRect(205,120,7,1220);
      c.fillStyle="#d1e0d0";c.fillRect(219,120,2,1220);
      for(let i=250;i<1024;i+=44)c.fillRect(189,i,11,2);
      c.fillStyle="#1c2d37";
      c.fillRect(250,80,35,1250);
      for(let i=80;i<1330;i+=10){c.fillStyle="#46555e";c.fillRect(252,i,31,6);}
      c.restore();
    }
    for(let i=0;i<37;i++){
      c.fillStyle="#ffc157"; c.beginPath();
      const x=580+i*10;
      c.moveTo(x,585);c.lineTo(x+6,585);c.lineTo(x+15,598);c.lineTo(x+9,598);c.fill();
    }
    c.fillStyle="#c4d0c9";c.font="bold 22px monospace";c.textAlign="center";c.fillText("STAND CLEAR",768,640);
    // Daylight under the left glazing, interrupted by mullions.
    c.transform(1,-.15,.7,1,-430,160);c.fillStyle="#ffda982b";
    for(let i=0;i<7;i++)c.fillRect(160,300+i*89,630,77);
  });
}

export function workshop(scene:T.Scene) {
  scene.background=new T.Color(0x7598af);
  scene.add(new T.HemisphereLight(0xdff6ff,0xffd8b5,1.74));
  const sun=new T.DirectionalLight(0xffedd0,1.89);
  sun.position.set(-4,7,4);
  const rim=new T.DirectionalLight(0xacdeff,1.12);rim.position.set(4,3,-5);
  scene.add(sun,rim);
  const g=casting(scene),glow=casting(scene,false);
  const dark=0x0f202c,blue=0x295965;
  const floor=decal(scene,deck(),13,13,0,0,-.5);floor.rotation.x=-Math.PI/2;
  // Structural bays around the viewer. Keep a real ceiling and a back wall for XR.
  g.box(ink,0,4.71,-.5,13.1,.2,13);
  g.box(steel,0,2.3,6,13,4.6,.15);
  g.box(ink,0,2.3,-7,13,4.6,.15);
  const glass=mountainGlass();
  for(const s of [-1,1]){
    g.box(blue,s*6.5,2.3,-.5,.12,4.6,13);
    decal(scene,glass,12,3,s*6.42,2.75,-.5).rotation.y=-s*Math.PI/2;
    g.box(steel,s*6.33,.7,-.5,.25,1.4,13);
    for(const y of [1.4,2.9,4.15])g.box(ink,s*6.33,y,-.5,.19,.1,13);
    g.box(ink,s*3.6,4.36,-.5,.22,.25,13);
    for(let z=-6.8;z<6.1;z+=1.6){
      g.box(ink,s*6.33,2.4,z,.22,4.8,.14);
      g.box(amber,s*6.28,.5,z,.28,.99,.18);
    }
    for(let z=-6.2;z<6;z+=2.8){
      g.box(steel,0,4.47,z,13,.23,.12);
      g.box(ink,s*2.4,4.1,z,2.7,.13,.42);
      glow.box(0xfff9db,s*2.4,4.019,z,2.46,.04,.3);
      g.box(ink,s*5.93,3.93,z,.16,1.65,.18,0,-s*.92);
    }
    // Tall rear windows, duct pipes and orange load-bearing columns.
    decal(scene,s<0?mountainGlass(true):glass,3.53,2.81,s*4.62,2.91,-6.88);
    for(let x=3.05;x<=6.43;x+=.84)g.box(ink,s*x,2.92,-6.8,.07,3.05,.18);
    for(let y=1.5;y<=4.33;y+=1.4)g.box(ink,s*4.62,y,-6.81,3.61,.065,.17);
    g.box(steel,s*4.62,.72,-6.79,3.63,1.45,.26);
    g.box(ink,s*2.97,2.26,-6.39,.48,4.52,.69);
    g.box(amber,s*2.97,2.25,-6.02,.26,4.5,.11);
    for(let j=0;j<4;j++)g.box(ink,s*2.97,.35+j*.15,-5.96,.32,.073,.01,0,.31);
    for(let y=.17;y<.6;y+=.16)g.round(steel,s*4.6,y,-6.48,.064,3.3,"x");
    // Service consoles. Pulls, drawer reveals and a lip on each worktop.
    const x=s*4.18,z=-4.44;
    g.box(dark,x,.46,z,2.18,.91,.88);
    g.box(zinc,x,.94,z,2.29,.1,1.02);
    g.box(ink,x,.05,z,2.23,.1,.96);
    for(const u of [-1,1])for(let i=0;i<4;i++){
      g.box(s===-1?blue:rust,x+.54*u,.204+i*.194,z+.45,1.025,.176,.04);
      g.box(zinc,x+.54*u,.25+i*.194,z+.48,.61,.025,.04);
    }
    g.box(ink,x,1.43,z-.32,2.14,1.03,.19);
    g.box(steel,x,1.43,z-.211,2,.89,.03);
    for(let i=-6;i<=6;i++){
      const h=.22+Math.abs(i)*.033;
      g.round(zinc,x+i*.137,1.62-h/2,z-.15,.019,h);
      g.round(i%2?amber:ink,x+i*.137,1.62-h,z-.15,.038,.17);
      g.round(zinc,x+i*.137,1.67,z-.15,.038,.043,"z");
    }
    glow.box(0xccffff,x,1.91,z-.196,1.85,.029,.08);
    // Stackable instrument cases with reinforced corners, locks and bolt holes.
    for(let i=0;i<3;i++){
      const cx=s*(i===2?2.99:3.85),cy=.3+(i===1?.6:0),cz=-2.78;
      g.box(dark,cx,cy,cz,.77,.58,.68);
      g.box(i===1?blue:steel,cx,cy,cz+.03,.69,.49,.67);
      g.box(ink,cx,cy+.133,cz,.79,.049,.76);
      g.box(ink,cx,cy-.044,cz+.38,.35,.087,.045);
      for(const u of [-1,1]){
        g.box(zinc,cx+u*.23,cy+.12,cz+.39,.062,.11,.047);
        g.box(i===1?rust:amber,cx+u*.34,cy,cz+.37,.049,.57,.056);
      }
    }
  }
  // Recessed target housing, segmented sliding panels and overhead gantry.
  g.box(dark,0,2.18,-6.66,5.65,4.36,.27);
  for(let i=-2;i<=2;i++){
    g.box(blue,i*1.07,1.66,-6.44,1.045,3.22,.17);
    g.box(0x224350,i*1.07,1.62,-6.335,.88,2.94,.047);
    for(const s of [-1,1])g.box(steel,i*1.07+.46*s,1.62,-6.293,.035,2.93,.07);
  }
  for(let y=.16;y<.64;y+=.11)g.box(ink,0,y,-6.24,5.5,.052,.2);
  g.box(ink,0,3.36,-6.14,5.78,.31,.64);
  g.box(amber,0,3.37,-5.81,5.89,.23,.044);
  glow.box(0xe5ffff,0,3.199,-5.895,4.94,.061,.065);
  for(let x=-2.5;x<=2.5;x+=.5)g.round(ink,x,3.37,-5.78,.031,.031,"z",.031,6);
  const sign=art(1024,128,c=>{
    c.fillStyle="#182d37";c.fillRect(0,0,1024,128);
    c.fillStyle="#f4b149";c.fillRect(0,0,169,128);
    c.fillStyle="#14272e";c.font="900 108px sans-serif";c.fillText("03",24,102);
    c.fillStyle="#ecf4ee";c.font="bold 72px sans-serif";c.fillText("CALIBRATION   BAY",212,91);
  });
  decal(scene,sign,4.5,.563,0,3.8,-5.68);
  const instructions=art(1024,160,c=>{
    c.fillStyle="#0e1f27";c.fillRect(0,0,1024,160);
    c.fillStyle="#91eff5";c.font="bold 38px monospace";c.textAlign="center";
    c.fillText("TRIGGER   USE     •     A / X   TOOL",512,63);
    c.fillStyle="#f9eeda";c.fillText("B / Y   GLOVE     •     GRIP   TAKE",512,122);
  });
  const guide=decal(scene,instructions,3.8,.59,0,.62,-5.94);
  const targets:T.Mesh[]=[];
  for(const i of [-1,0,1]){
    const x=i*1.66,y=1.6+i*.265,z=-5.56;
    g.box(ink,x,(3.14+y)/2,z-.19,.09,3.14-y,.13);
    g.box(zinc,x,(3.14+y)/2,z-.12,.025,3.14-y,.03);
    g.round(ink,x,y,z-.1,.49,.17,"z",.49,40);
    g.round(zinc,x,y,z,.453,.043,"z",.453,40);
    const face=art(384,384,c=>{
      for(const [r,color] of [[188,"#17262f"],[176,"#e2ece4"],[162,"#233a47"],[126,"#aabcb9"],[123,"#233a47"],[85,"#d7e1d9"],[76,"#c45219"],[43,"#ffac3c"]] as const){
        c.fillStyle=color;c.beginPath();c.arc(192,192,r,0,7);c.fill();
      }
      c.fillStyle="#e6ebd1";
      for(let a=0;a<4;a++){c.translate(192,192);c.rotate(Math.PI/2);c.fillRect(-3,90,6,57);c.translate(-192,-192);}
    });
    const plate=decal(scene,face,.902,.902,x,y,z+.024);
    targets.push(plate);
    for(const s of [-1,1])glow.box(cyan,x+s*.144,3.028,z-.14,.23,.037,.16);
  }
  g.finish();glow.finish();
  const ray=new T.Raycaster();
  let marked=-1,life=0;
  return {
    fire(origin:T.Vector3,direction:T.Vector3){
      ray.set(origin,direction);
      const hit=ray.intersectObjects(targets,false)[0];
      if(!hit||!hit.uv||Math.hypot(hit.uv.x-.5,hit.uv.y-.5)>.49)return 0;
      marked=targets.findIndex(m=>m===hit.object);life=.3;
      return Math.round(100*(1-2*Math.hypot(hit.uv.x-.5,hit.uv.y-.5)));
    },
    draw(dt:number,vr:boolean){
      guide.visible=vr;
      life=Math.max(0,life-dt);
      for(let i=0;i<targets.length;i++){
        const m=targets[i] as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
        const k=i===marked?life/.3:0;
        m.material.color.setRGB(1-k*.79,1+k*3,1+k*2);
      }
    }
  };
}
