// Quieter mirror, softer light on the bed, water that answers.
import {readFileSync,readdirSync} from "node:fs";
import {expect,it,vi} from "vitest";
import * as T from "three";
vi.hoisted(()=>{for(const flag of ["__bedLight","__waterRipples","__waterMirror"])vi.stubGlobal(flag,true);});
import {Water} from "../src/water.js";
import {Wind} from "../src/wind.js";
import {original} from "../src/catalog.js";
import {seaFragment} from "../src/sea-shader.js";
import {WaterLamps} from "../src/water-lamps.js";
import {weatherTile} from "../src/weathering.js";
import {RippleContacts,type Touch} from "../src/ripple-contacts.js";
import {RippleClock} from "../src/ripples.js";
import {rippleStep} from "../src/ripple-shader.js";
import {Workshop} from "../src/fx.js";
import {shaderFunction,textureOf} from "./run-glsl.js";

const group=new T.Group(),water=new Water(group,new Wind());
const material=(group.getObjectByName("forge-water") as T.Mesh).material as T.ShaderMaterial,shader=material.fragmentShader;
const cos=(degrees:number)=>Math.cos(degrees*Math.PI/180);

/** The mirror's share as the shader's own line has it, still water, looked at so many degrees from straight down. */
function mirror(text:string,reflect:number,degrees:number,rough=46){
  water.configure({...original,finishes:{water:{reflect,rough}}} as never);
  const line=/float mirror=submerged\?0\.:(.*);/.exec(text)![1]!.replace(/abs\(dot\(v,facet\)\)|\bface\b(?!t)/,"facing");
  const shine=shaderFunction(text,"waterShine");
  return shaderFunction("float share(float facing,vec4 surface,float cascade){return "+line+";}","share",{waterShine:shine})(cos(degrees),material.uniforms.surface.value.toArray(),0) as number;
}
it.each([["ponds and rivers",()=>shader],["the sea",()=>seaFragment]])("%s: looking down one sees the bed, along the water the far bank",(_,text)=>{
  const at=(degrees:number)=>mirror(text(),36,degrees);
  for(const degrees of [0,30,45])expect(at(degrees)).toBeLessThan(.02);
  expect(at(60)).toBeLessThan(.05);
  expect(at(75)).toBeGreaterThan(.14);expect(at(75)).toBeLessThan(.22);
  expect(at(85)).toBeGreaterThan(.44);
  // Smooth across one pond: no degree changes it by more than .07.
  for(let a=0;a<90;a++){const step=at(a+1)-at(a);expect(step).toBeGreaterThanOrEqual(0);expect(step).toBeLessThan(.07);}
});
it("0 is no mirror, 100 is real water's and never more, and rough water has less",()=>{
  for(const text of [shader,seaFragment]){
    expect(mirror(text,0,89)).toBe(0);
    for(const a of [0,30,60,80,90])expect(mirror(text,100,a,0)).toBeCloseTo(.02+.98*(1-cos(a))**5,6);
    let last=0;
    for(let r=10;r<=100;r+=10){const now=mirror(text,r,80);expect(now).toBeGreaterThan(last);last=now;}
    expect(mirror(text,36,80,100)).toBeLessThan(.65*mirror(text,36,80,0));
  }
});
it("the bank's picture follows the same angle as the sky's",()=>{
  // Nothing after the first line may give the mirror another strength, or a bank stands in the water looked at from above.
  const after=shader.slice(shader.indexOf("float mirror="));
  expect(after.match(/\bmirror\s*[*+-]?=(?!=)[^;]*;/g)).toEqual(["mirror=submerged?0.:(1.-cascade)*surface.w*waterShine(abs(dot(v,facet)))*(1.-.46*surface.y*surface.y);","mirror*=edge;","mirror=max(mirror,max(ringShine(lit),-lit));"]);
  expect(seaFragment.slice(seaFragment.indexOf("float mirror=")).match(/\bmirror\s*[*+-]?=(?!=)[^;]*;/g)).toHaveLength(3);
});

// The light on the bed, as far as the eye sees it: 15 m in squares of 6 cm.
const net=shaderFunction(shader,"bedNet",{grain:0,textureLod:textureOf(weatherTile().image as never)});
const light=(x:number,z:number,time:number,down:number,lens=0)=>net([x,z],time,down,.002,lens) as number;
function field(side:number,cell:number,time:number,down:number){
  const v=new Float64Array(side*side);
  for(let j=0;j<side;j++)for(let i=0;i<side;i++)v[i+j*side]=light(-14+i*cell,12+j*cell,time,down);
  return v;
}
function alike(a:Float64Array,b:Float64Array){
  const mean=(v:Float64Array)=>v.reduce((s,x)=>s+x,0)/v.length,p=mean(a),q=mean(b);
  let ab=0,aa=0,bb=0;
  for(let i=0;i<a.length;i++){const x=a[i]!-p,y=b[i]!-q;ab+=x*y;aa+=x*x;bb+=y*y;}
  return ab/Math.sqrt(aa*bb);
}
it("the light on the bed repeats nowhere within 15 m and at no time within a minute",()=>{
  // A picture of it laid over itself, moved by .6 to 15 m: the old net matched itself at .75 and more.
  const wide=240,cell=.0625,part=64,v=field(wide,cell,1,.6);
  const square=(x:number,z:number)=>{const out=new Float64Array(part*part);for(let j=0;j<part;j++)for(let i=0;i<part;i++)out[i+j*part]=v[x+i+(z+j)*wide]!;return out;};
  const here=square(0,0);let most=0;
  for(let z=0;z<=wide-part;z+=2)for(let x=0;x<=wide-part;x+=2)if(Math.hypot(x,z)*cell>.6)most=Math.max(most,alike(here,square(x,z)));
  expect(most).toBeLessThan(.5);
  const first=field(48,.0625,0,.6);
  for(let s=2;s<=60;s+=1)expect(alike(first,field(48,.0625,s,.6))).toBeLessThan(.55);
},60000);
it("is sharp in places and soft in others, wider and softer with depth, and leaves patches nearly alone",()=>{
  const side=96,cell=.02;
  // How steep its edges are, against how much of it there is.
  const edge=(x0:number,down:number)=>{let steep=0,sum=0;for(let j=0;j<side;j+=2)for(let i=0;i<side;i+=2){
    const a=light(x0+i*cell,12+j*cell,1,down);sum+=a;steep=Math.max(steep,Math.abs(light(x0+(i+1)*cell,12+j*cell,1,down)-a)/cell);}
    return {steep,mean:sum/(side*side/4)};};
  const places=Array.from({length:12},(_,k)=>edge(-14+k*2.3,.5)),steep=places.map(p=>p.steep),mean=places.map(p=>p.mean);
  expect(Math.max(...steep)).toBeGreaterThan(2.5*Math.min(...steep));
  expect(Math.max(...mean)).toBeGreaterThan(3*Math.min(...mean));
  const at=[.4,1,2].map(d=>Math.max(...Array.from({length:6},(_,k)=>edge(-14+k*2.3,d).steep)));
  expect(at[1]).toBeLessThan(at[0]!);expect(at[2]).toBeLessThan(.7*at[1]!);
},60000);
it("one's own ring gathers light under its crest and leaves its hollow dark, also where there is little else",()=>{
  let crest=0,flat=0,hollow=0;
  for(let i=0;i<400;i++){const x=-14+(i%20)*.37,z=12+Math.floor(i/20)*.37;crest+=light(x,z,1,.6,-.4);flat+=light(x,z,1,.6);hollow+=light(x,z,1,.6,.4);}
  expect(crest).toBeGreaterThan(2*flat);expect(hollow).toBeLessThan(.7*flat);
  // From the waves' own map, over the place where the light comes in: a crest is curved downwards.
  const heights=(_:unknown,uv:number[])=>{const d=Math.hypot(uv[0]!-.5,uv[1]!-.5)*8;return [.01*Math.exp(-d*d*20),0,0,1];};
  const bend=shaderFunction(shader,"rippleBend",{rippleArea:[0,0,8,.0625],rippleMap:0,textureLod:heights})([0,0]) as number[];
  expect(bend[2]).toBeLessThan(-.5);expect(Math.hypot(bend[0]!,bend[1]!)).toBeCloseTo(0,9);
  expect(shader).toContain("bedNet(site,clocks.x,down,pixels,lens)");
});
it("in dull light, without sun or lamp, a ring two metres off is seen from straight above and at 45 degrees",()=>{
  for(const text of [shader,seaFragment]){
    const shade=shaderFunction(text,"ringShade") as (...a:unknown[])=>number,dull=[0,0];
    // 2 mm high and .4 m from crest to crest: curved by .5, and between the two a slope of .03.
    const down=[0,1,0],aslant=[0,.707,.707];
    expect(shade([0,0,0,.5],down,dull,.003)).toBeGreaterThan(.1);
    expect(shade([0,0,0,-.5],down,dull,.003)).toBeLessThan(-.1);
    expect(shade([0,-.03,0,0],aslant,dull,.003)).toBeGreaterThan(.1);
    expect(shade([0,.03,0,0],aslant,dull,.003)).toBeLessThan(-.1);
    // Still water, and rings finer than the picture's dots, get nothing.
    expect(shade([0,0,0,0],down,dull,.003)).toBe(0);expect(shade([.03,0,0,1],down,dull,.2)).toBe(0);
    // Never a white band: at most half as bright again and half as dark, and a steep ring no brighter than that.
    expect(shade([0,-.6,0,2],aslant,dull,.003)).toBeLessThanOrEqual(.5);
    const shine=shaderFunction(text,"ringShine"),light=shaderFunction(text,"ringLight",{ringShine:shine}) as (...a:unknown[])=>number[];
    const teal=[.05,.2,.22],white=[1,1,1],most=light(teal,white,.5);
    most.forEach((v,i)=>expect((v-teal[i]!)/(1-teal[i]!)).toBeLessThanOrEqual(.3501));
    // At night it is still the bright side, and the dark side stays dark.
    expect(light(teal,[0,0,0],.5)[1]).toBeGreaterThan(teal[1]!);expect(light(teal,white,-.5)[1]).toBeLessThan(.4*teal[1]!+.001);
    // Under a blue sky it stays water and doesn't turn blue.
    const under=light(teal,[.1,.3,.8],.5);expect(under[2]!/under[1]!).toBeLessThan(1.6);
    expect(text).toContain("ringLight(");
    expect(text).toContain("lampsOnWater(p,r,");
  }
});
it("the two lamps that matter light the water: no jump when they change, and none through a wall",()=>{
  const lamp=(x:number,power=7)=>({x:x*1000,power,color:0xff9a62,range:14000}),at=(x:number)=>({position:new T.Vector3(x,2,0),visible:true});
  const xs=[0,3,7,11],room=(a:number,b:number)=>new T.Box3(new T.Vector3(a,-1,-2),new T.Vector3(b,3,2));
  const b={water:{visible:true},structureRevision:1,roomFixtures:xs.map(x=>lamp(x)),roomPoints:xs.map(at),
    state:{blocks:[{type:"room"}]},roomGeometry:{plans:[{bounds:room(-1,9)}]}};
  const lamps=new WaterLamps(),m=lamps.uniforms.waterLamps.value.elements,frame=(x:number,n=1)=>{for(let i=0;i<n;i++)lamps.frame(b as never,new T.Vector3(x,1,0),1/60);};
  frame(.5,40);
  expect([m[0],m[8]]).toEqual([0,3]);expect(m[3]).toBeCloseTo(7/Math.PI,5);expect(m[7]).toBe(14);
  expect(lamps.uniforms.waterRoom.value.toArray()).toEqual([-1,-2,9,2]);
  // On the way to the last lamp of the room its strength comes and goes by small steps.
  for(let x=.5;x<8;x+=.02){const was=[...m];frame(x);for(const o of [0,8]){
    expect(Math.abs(m[o+3]!-was[o+3]!)).toBeLessThan(.2);
    if(m[o]!==was[o])expect(m[o+3]).toBeLessThan(.2);}}
  frame(8.4,40);
  // The lamp at 11 m is nearer than the one at 3, but in the next room.
  expect([m[0],m[8]].sort()).toEqual([3,7]);
  frame(9.5,40);
  expect([m[3],m[11]].filter(Boolean)).toHaveLength(1);
  b.roomFixtures.length=0;frame(8);expect(m.every(v=>v===0)).toBe(true);
});
it("adds no picture to the water's",()=>{
  for(const text of [shader,seaFragment])expect(new Set(text.match(/uniform sampler(2D|Cube) \w+/g)).size).toBeLessThanOrEqual(9);
});

type Hit={t:number;x:number;z:number;r:number;w:number};
/** What something stirs on its way through `at`, second by second, in water at height 0. */
function moves(at:(s:number)=>[number,number,number],seconds:number,[width,height,mass]=[.11,.15,1]){
  const contacts=new RippleContacts(),clock=new RippleClock(),hits:Hit[]=[],touches:{how:Touch;force:number}[]=[];
  const put=(s:number)=>contacts.sample("it",s*60,...at(s),width!,height!,mass!,()=>0);
  put(0);
  for(let f=1;f<=seconds*72;f++){
    put(f/72);
    clock.advance(1/72,t=>contacts.tick(t,(x,z,r,w)=>hits.push({t,x,z,r,w}),(_id,_x,_z,_y,how,force)=>touches.push({how,force})));
  }
  return {hits,touches};
}
const legs=[.32,1.4,37];
const down=(speed:number)=>moves(s=>[0,.02-speed*Math.min(s,.1/speed),0],.6);
it("a tap presses the water down for a clear ring, a slap more and wider",()=>{
  const tap=down(.5),slap=down(3);
  expect(tap.hits[0]!.w).toBeLessThan(-.055);expect(tap.hits[0]!.w).toBeGreaterThan(-.07);
  expect(slap.hits[0]!.w).toBeCloseTo(-.11,3);expect(slap.hits[0]!.r).toBeGreaterThan(1.3*tap.hits[0]!.r);
  expect(tap.touches.map(t=>t.how)).toEqual(["in"]);
  expect(slap.touches[0]!.force).toBeGreaterThan(3*tap.touches[0]!.force);
});
it("a hand lifted out draws the water up, and that is another touch than going in",()=>{
  const {hits,touches}=moves(s=>[0,-.05+.6*s,0],.5);
  expect(touches.map(t=>t.how)).toEqual(["out"]);
  expect(hits.some(h=>h.w>.03)).toBe(true);
});
it("legs and a drawn hand heap the water up ahead of them and leave a hollow behind",()=>{
  for(const [speed,body] of [[1.2,legs],[1.2,[.11,.15,1]]] as [number,number[]][]){
    const {hits}=moves(s=>[speed*s,-.08,0],1,body);
    const bow=hits.filter((h,i)=>h.w>0&&h.w<.03&&hits[i+1]?.t===h.t&&hits[i+1]!.w<0);
    expect(bow.length).toBeGreaterThan(8);
    for(const h of bow){expect(h.x).toBeGreaterThan(speed*h.t/60+.05);expect(hits[hits.indexOf(h)+1]!.x).toBeLessThan(speed*h.t/60-.05);}
  }
  // Its rings: one every step, the legs' higher than the hand's.
  const ring=(body:number[])=>Math.max(...moves(s=>[1.2*s,-.08,0],1,body).hits.map(h=>h.w));
  for(const body of [legs,[.11,.15,1]]){expect(ring(body)).toBeGreaterThan(.03);expect(ring(body)).toBeLessThan(.045);}
  // Narrow, so that there are many fine crests behind and no broad band.
  for(const h of moves(s=>[1.2*s,-.08,0],1,legs).hits.slice(2))expect(h.r).toBeLessThan(.13);
});
it("what is dropped stirs the water by its size and speed, and what floats while it rises and sinks",()=>{
  const drop=(size:number,mass:number,speed:number)=>moves(s=>[0,.5-speed*s,0],.5/speed+.05,[size,size,mass]).hits[0]!;
  expect(drop(.6,40,3).r).toBeGreaterThan(1.5*drop(.15,.5,3).r);
  expect(-drop(.3,8,2).w).toBeGreaterThan(1.3*-drop(.3,8,.7).w);
  expect(moves(s=>[0,-.2+.05*Math.sin(s*6),0],3,[.5,.5,20]).hits.length).toBeGreaterThan(5);
});
/** The highest wave that is left at a distance after one push, by the shader's own step in still water. */
function ringAt(w:number,r:number,distance:number){
  const n=112,cell=.0625,hold=new RippleClock();
  hold.wake();
  expect(rippleStep).toContain("h=vec2(h.x+drag*(h.x-h.y)+lap.x*c*c+.006*(lap.x-lap.y),h.x);");
  let a=new Float64Array(n*n),b=new Float64Array(n*n),most=0;
  const mid=n/2;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const s=Math.max(0,1-((i-mid)**2+(j-mid)**2)*cell*cell/r/r);a[i+j*n]=b[i+j*n]=w*s*s;}
  const drag=hold.hold,c=1/(60*cell);
  for(let t=0;t<60*distance*1.3;t++){
    const next=new Float64Array(n*n);
    for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){const k=i+j*n;
      const lap=(h:Float64Array)=>(4*(h[k-1]!+h[k+1]!+h[k-n]!+h[k+n]!)+h[k-n-1]!+h[k-n+1]!+h[k+n-1]!+h[k+n+1]!-20*h[k]!)/6,now=lap(a);
      next[k]=a[k]!+drag*(a[k]!-b[k]!)+now*c*c+.006*(now-lap(b));}
    b=a;a=next;most=Math.max(most,Math.abs(a[Math.round(mid+distance/cell)+mid*n]!));
  }
  return most;
}
it("a step's ring can be followed for two metres, and before the water sleeps it dies down",()=>{
  const step=moves(s=>[1.2*s,-.4,0],1,legs).hits.reduce((a,b)=>b.w>a.w?b:a);
  // Fine crests are low by then, .4 mm, which along the water still bends what is mirrored.
  expect(ringAt(step.w,step.r,2)).toBeGreaterThan(.0003);
  const tap=down(.5).hits[0]!;
  expect(ringAt(tap.w,tap.r,1)).toBeGreaterThan(.0018);
  const clock=new RippleClock();clock.wake();
  const early=clock.hold;
  clock.advance(.1,()=>{});for(let i=0;i<36;i++)clock.advance(.1,()=>{});
  expect(clock.awake).toBe(true);expect(clock.hold).toBeLessThan(early-.03);
  expect(rippleStep).toContain("mix(.56,hold,");
});
it("drops and sound go by how hard it was",()=>{
  const add=vi.fn(),gain=vi.fn();
  const ramp={setValueAtTime:gain,exponentialRampToValueAtTime:vi.fn()},node={connect:(n:unknown)=>n,start:vi.fn(),stop:vi.fn(),frequency:ramp,gain:ramp};
  const it_={kit:{},root:{visible:false},batch:{add},seq:0,time:{value:0},lastSound:-1,
    audio:{context:{state:"running",currentTime:0,createOscillator:()=>node,createGain:()=>node},effects:node}};
  const splash=(force:number,how:Touch)=>{it_.time.value+=1;Workshop.prototype.splash.call(it_ as never,new T.Vector3(),force,how);const c=add.mock.lastCall!;return {drops:c[3] as number,speed:(c[0] as {speed:number}).speed,loud:gain.mock.lastCall![0] as number};};
  const tap=splash(.17,"in"),slap=splash(1,"in"),lift=splash(.2,"out");
  expect(tap.drops).toBeGreaterThan(3);expect(slap.drops).toBeGreaterThan(3*tap.drops);
  expect(slap.speed).toBeGreaterThan(2*tap.speed);expect(slap.loud).toBeGreaterThan(2*tap.loud);
  expect(lift.drops).toBeLessThan(tap.drops);
});
it("no shader multiplies its two cameras first: far from the origin that rounds two close surfaces onto each other",()=>{
  const src=new URL("../src/",import.meta.url);
  const wrong=readdirSync(src).filter(n=>n.endsWith(".ts")&&/projectionMatrix\s*\*\s*viewMatrix\s*\*/.test(readFileSync(new URL(n,src),"utf8")));
  expect(wrong).toEqual([]);
  expect(readFileSync(new URL("sky-horizon.ts",src),"utf8")).toContain('replace("gl_Position=projectionMatrix*(viewMatrix*world);"');
  expect(material.vertexShader).toContain("projectionMatrix*(viewMatrix*world)");
});
