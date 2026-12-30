import { spawnSync } from "node:child_process";
import * as T from "three";
import { expect, it, vi } from "vitest";
import { Celestial, celestialShader } from "../src/celestial.js";
import { noon } from "../src/environment.js";
import { oldAtlas, oldDome } from "../../../trials/forge-stars-reference.mjs";

const ppd = 20, focal = ppd * 180 / Math.PI;
const compactFocal = 195/Math.tan(35*Math.PI/180);
const reference = Number(celestialShader.match(/highp vec3 ray=d\*([\d.]+)/)?.[1]);
const sky = new Celestial();
sky.apply({ ...noon, space: true, stars: 70 }, 1, 0);
const table = sky.uniforms.starAtlas.value!;
const faces = table.images.map(t=>t.image);
const side = faces[0].width;

type Star = { ray: T.Vector3; power: number; warmth: number };
const lights: Star[] = [];
for (const face of faces) {
  const data=face.data as Uint16Array;
  for (let i=0;i<data.length;i+=4) {
    if (!data[i+3]) continue;
    const [x,y,z,power]=Array.from(data.subarray(i,i+4),n=>T.DataUtils.fromHalfFloat(n));
    const ray=new T.Vector3(x,y,z), warmth=ray.length()-.5;
    lights.push({ray:ray.normalize(),power,warmth});
  }
}
const unique = [...new Map(lights.map(l=>[l.ray.toArray().join(),l])).values()];

it("keeps the live star count with dark gaps and a steep brightness distribution",()=>{
  const sorted=unique.map(s=>s.power).sort((a,b)=>a-b);
  const mid=sorted[Math.floor(sorted.length*.5)];
  console.log("stars",unique.length,"occupied",lights.length/(side*side*6),"median",mid);
  expect.soft(unique.length).toBeGreaterThan(6400);
  expect.soft(unique.length).toBeLessThan(8000);
  expect.soft(lights.length/(side*side*6)).toBeLessThan(.20);
  expect.soft(mid).toBeLessThan(.09);
  expect.soft(sorted[Math.floor(sorted.length*.9)]).toBeGreaterThan(20*mid);
  // Equal solid angles inside the band and near its poles.
  const axis=new T.Vector3(.58,.47,.665).normalize();
  const distances=unique.filter(s=>s.power<.3).map(s=>Math.abs(s.ray.dot(axis)));
  expect(distances.filter(d=>d<.2).length).toBeGreaterThan(2*distances.filter(d=>d>.8).length);
});

it("keeps the pixel distance calculation in range even at half precision",()=>{
  expect(celestialShader).not.toContain("dot(offset,offset)/max(area*area,1.e-24)");
  const half=(n:number)=>T.DataUtils.fromHalfFloat(T.DataUtils.toHalfFloat(n));
  for(const f of [280,880,focal,2200,4000]){
    const dx=half(reference/f),area=half(dx*dx),offset=half(dx*half(.5*dx));
    expect(area).toBeGreaterThan(0);
    const distance=half(offset*half(1/area));
    expect(half(distance*distance)).toBeCloseTo(.25,2);
  }
});

it("uses one direct lookup with empty cells and varied colors",()=>{
  expect(table.isCubeTexture).toBe(true);
  expect([table.magFilter,table.minFilter,table.generateMipmaps]).toEqual([T.NearestFilter,T.NearestFilter,false]);
  expect(faces.length).toBe(6);
  expect(celestialShader.match(/texture\w*\(starAtlas[^)]*\)/g)).toEqual(["textureLod(starAtlas,d,0.)"]);
  expect(unique.filter(s=>s.warmth>.7).length).toBeGreaterThan(100);
  expect(unique.filter(s=>s.warmth<.2).length).toBeGreaterThan(100);
  expect(unique.filter(s=>s.power<.3).length).toBeGreaterThan(unique.filter(s=>s.power>.45).length*2);
  expect(celestialShader).not.toMatch(/\b(for|while)\s*\(/);
});

it("keeps every stored direction inside its own cell after half-float rounding",()=>{
  const edges=Array.from({length:side+1},(_,i)=>2*i/side-1);
  let margin=Infinity;
  for(const [face,image] of faces.entries()){
    const data=image.data!;
    for(let k=0;k<data.length;k+=4)if(data[k+3]){
      const x=T.DataUtils.fromHalfFloat(data[k]),y=T.DataUtils.fromHalfFloat(data[k+1]),z=T.DataUtils.fromHalfFloat(data[k+2]);
      const [u,v,h]=[[-z,-y,x],[z,-y,-x],[x,z,y],[x,-z,-y],[x,-y,z],[-x,-y,-z]][face];
      const i=k/4%side,j=Math.floor(k/4/side);
      for(const [n,a] of [[i,u],[j,v]]){
        const distance=(e:number)=>(a-h*e)/Math.sqrt((1+e*e)*(x*x+y*y+z*z));
        margin=Math.min(margin,distance(edges[n]),-distance(edges[n+1]));
      }
    }
  }
  console.log("minimum guard, pixels",margin*focal);
  expect(margin*focal).toBeGreaterThan(2);
  expect(margin*compactFocal).toBeGreaterThan(1.2);
});

it("is byte-identical on a fresh load, shared between skies and off at zero",async()=>{
  vi.resetModules();
  const {Celestial: Fresh} = await import("../src/celestial.js");
  const a = new Fresh(), b = new Fresh();
  a.apply({...noon,stars:0},1,0);
  expect(a.uniforms.starPower.value).toBe(0);
  expect(a.uniforms.starAtlas.value).toBeNull();
  const prep=Fresh.prepareStars();
  prep.next();
  a.apply({...noon,stars:70},1,0);
  expect(prep.next().done).toBe(true);
  b.apply({...noon,stars:100,space:true},1,1);
  expect(b.uniforms.starAtlas.value).toBe(a.uniforms.starAtlas.value);
  expect(b.uniforms.starPower.value).toBeCloseTo(2.1);
  expect(a.uniforms.starPower.value).toBeCloseTo(1.47);
  const other = a.uniforms.starAtlas.value!;
  expect(other).not.toBe(table);
  for (let i=0;i<6;i++)
    expect(Buffer.from(other.images[i].image.data!.buffer).equals(Buffer.from(faces[i].data!.buffer))).toBe(true);
});

// Integrate the old bilinear footprint at 20 pixels/degree, weighted by
// the solid angle per octahedral texel. Isolated points dominate this map.
function oldFlux() {
  const pixels = oldAtlas(), n=1024;
  let total=0;
  for(let i=0;i<pixels.length;i++)if(pixels[i]){
    const u=Math.abs(2*((i%n)+.5)/n-1),v=Math.abs(2*(Math.floor(i/n)+.5)/n-1),y=1-u-v;
    const length=Math.hypot(y<0?1-v:u,y,y<0?1-u:v);
    const area=(2*focal/n)**2/length**3;
    for(let j=0;j<16;j++)for(let k=0;k<16;k++){
      const s=pixels[i]/255*(j+.5)*(k+.5)/256,t=T.MathUtils.clamp((s-.03)/.51,0,1);
      total+=area/64*s*(.38+1.2*t*t*(3-2*t));
    }
  }
  return total*(.2126*.79+.7152*.88+.0722);
}
it("keeps mean linear star light at 70 within 10% of the old night sky",()=>{
  const old=oldFlux();
  let flux=0;
  for(const {power,warmth} of unique){
    const tint=.2126*(.74+.26*warmth)+.7152*(.86+.06*warmth)+.0722*(1-.27*warmth);
    flux+=tint*Math.PI/Math.LN2*(power/2.32)*(focal/reference)**2;
  }
  console.log("catalog",{count:unique.length,flux,old,ratio:flux/old});
  expect(Math.abs(flux/old-1),JSON.stringify({flux,old})).toBeLessThan(.1);
});

// Run the actual fragment code on Mesa when the optional GLES helper is present.
const spots = [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0],[0,-1,0],
  [1,0,1],[-1,0,-1],[0,-1,1],[1,-1,0],[1,1,1],[-1,-1,-1]];
const probe = process.env.FORGE_STAR_GL;
const w=16, steps=50;
function render(bases:Float32Array,rays:string,width:number,height:number,phase=0,power=1.47,legacy=false) {
  const fs=`#version 300 es
precision highp float;
precision highp samplerCube;
#define texture2D texture
uniform sampler2D skyNoise;
uniform float glare;
uniform mat3 basis;
out vec4 result;
${legacy?oldDome(celestialShader):celestialShader}
void main(){
  ${rays}
  result=vec4(astronomy(vec3(0.),d,.4),1.);
}`;
  const input=Buffer.concat([Buffer.from(`${Buffer.byteLength(fs)} ${legacy?1024:side} ${legacy?0:1} ${bases.length/9} ${width} ${height}\n${fs}`),
    ...(legacy ? [Buffer.from(oldAtlas())] : faces.map(({data})=>Buffer.from(data!.buffer))),Buffer.from(bases.buffer)]);
  const p=spawnSync(probe!,[String(phase),String(power)],{input,maxBuffer:20*1024*1024,timeout:10000,env:{...process.env,LP_NUM_THREADS:"1",MESA_SHADER_CACHE_DISABLE:"true"}});
  if (p.status!==0) throw Error(p.stderr?.toString()||p.error?.message);
  return new Float32Array(p.stdout.buffer,p.stdout.byteOffset,p.stdout.byteLength/4);
}
function draw(stars:Star[],scale=1,slant=0,phase=0,power=1.47) {
  const bases = new Float32Array(stars.flatMap(({ray})=>{
    const dx=new T.Vector3(Math.abs(ray.y)<.9?0:1,Math.abs(ray.y)<.9?1:0,0).cross(ray).normalize();
    const dy=ray.clone().cross(dx);
    return [...dx.clone().multiplyScalar(scale/focal).toArray(),
      ...dy.addScaledVector(dx,slant).multiplyScalar(scale*(1-slant/2)/focal).toArray(),...ray.toArray()];
  }));
  return render(bases,`vec2 at=vec2(mod(gl_FragCoord.x,16.),gl_FragCoord.y)-vec2(5.5,7.5);
  at.x-=floor(gl_FragCoord.x/16.)*.1;
  vec3 d=normalize(basis*vec3(at,1.));`,w*steps,w,phase,power);
}
function near(target:number[],bright=false){
  const aim=new T.Vector3(...target).normalize();
  let nearest:Star|undefined, distance=Infinity;
  for(const s of unique){
    if((s.power>.56)!==bright)continue;
    const r=s.ray.distanceToSquared(aim);
    if(r<distance){distance=r;nearest=s;}
  }
  return nearest!;
}
it.skipIf(!probe)("measures round cores at twelve sky locations, including seams, with the live GLSL",()=>{
  const stars=spots.map(s=>near(s));
  for(const [scale,shear] of [[1,0],[.5,.45],[1.5,0]]) {
    const pixels=draw(stars,scale,shear);
    const widths=stars.flatMap((_,i)=>{
      const at=4*(i*w*w*steps+7*w*steps+5), center=pixels[at];
      // Diameter of the half-maximum contour from centered samples on each axis.
      return [4,4*w*steps].map(stride=>2*Math.sqrt(Math.LN2/Math.log(center/pixels[at+stride])));
    });
    console.log("width",{scale,shear,min:Math.min(...widths),max:Math.max(...widths)});
    expect(widths.every(v=>v>1.2&&v<1.42),JSON.stringify(widths)).toBe(true);
  }
});
it.skipIf(!probe)("sums the light through 50 tenth-pixel turns, including a bright star",()=>{
  const stars=spots.map(s=>near(s));
  stars.push(near(spots[0],true));
  const pixels=draw(stars);
  // Follow the source so the measurement does not include a neighbor
  // entering the other side of the patch over the five-pixel pan.
  const swings=stars.map(({power},i)=>{
    const sums=Array.from({length:steps},(_,k)=>{
      let sum=0;
      for(let y=0;y<w;y++)for(let x=0;x<w;x++){
        if((x-5-k*.1)**2+(y-7)**2 > (power>.56 ? 25 : 9))continue;
        const at=4*((i*w+y)*w*steps+k*w+x);
        sum+=.2126*pixels[at]+.7152*pixels[at+1]+.0722*pixels[at+2];
      }
      return sum;
    });
    return Math.max(...sums)/Math.min(...sums)-1;
  });
  console.log("peak swing",Math.max(...swings));
  expect(Math.max(...swings),JSON.stringify(swings)).toBeLessThan(.1);
});

it.skipIf(!probe)("occludes stars across both faces of the moon, even in twilight",()=>{
  const star=near([0,1,0]);
  for(const phase of [-1,1]){
    const on=draw([star],1,0,phase),off=draw([star],1,0,phase,0);
    expect(on[0]).toBeGreaterThan(0);
    expect(on.reduce((m,n,i)=>Math.max(m,Math.abs(n-off[i])),0)).toBeLessThan(1e-7);
  }
});

// Equal solid-angle samples. Each 2x2 quad has its own tangent frame so
// the derivatives correspond to the chosen pixel density even at the poles.
it.skipIf(!probe)("keeps the same sky brightness across drawing densities at Stars 70",()=>{
  function mean(legacy:boolean,density=ppd){
    const rgba=render(new Float32Array(9),`
      vec2 k=floor(gl_FragCoord.xy*.5);
      float y=(k.y+.5)/256.-1., a=6.28318531*((k.x+.5)/512.+fract(k.y*.61803399));
      float r=sqrt(1.-y*y);
      vec3 v=vec3(r*cos(a),y,r*sin(a)), u=vec3(sin(a),0.,-cos(a));
      vec2 dp=(mod(gl_FragCoord.xy,2.)-1.)/${(density*180/Math.PI).toFixed(5)};
      vec3 d=normalize(v+dp.x*u+dp.y*cross(u,v));`,1024,1024,0,1.47,legacy);
    let total=0;
    for(let i=0;i<rgba.length;i+=4)total+=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2];
    return total/(1024*1024);
  }
  const before=mean(true), after=mean(false);
  console.log("sky means",{before,after});
  expect(Math.abs(after/before-1)).toBeLessThan(.1);
  for(const density of [12,30]){
    const sample=mean(false,density);
    expect.soft(Math.abs(sample/after-1),JSON.stringify({density,sample,after})).toBeLessThan(.05);
  }
},20000);

it.skipIf(!probe)("keeps isolated stars steady beside cube edges in a 390 px high window",()=>{
  const f=compactFocal;
  function gap({ray}:Star){
    const [major,next]=ray.toArray().map(Math.abs).sort((a,b)=>b-a);
    return (major-next)*Math.SQRT1_2;
  }
  const stars=unique.filter(s=>s.ray.y>.18&&s.power>.2&&s.power<.56)
    .sort((a,b)=>gap(a)-gap(b)).slice(0,600)
    .filter(s=>!unique.some(t=>s!==t&&s.ray.distanceToSquared(t.ray)<(4.5/f)**2)).slice(0,24);
  expect(stars.length).toBeGreaterThan(5);
  const bases=new Float32Array(stars.flatMap(s=>{
    const d=s.ray,a=d.toArray(),[i,j]=[0,1,2].sort((i,j)=>Math.abs(a[j])-Math.abs(a[i]));
    const u=new T.Vector3().setComponent(i,Math.sign(a[i])).setComponent(j,-Math.sign(a[j]));
    u.addScaledVector(d,-u.dot(d)).normalize().divideScalar(f);
    return [...u.toArray(),...d.clone().cross(u).toArray(),...a];
  }));
  const p=render(bases,`vec2 xy=vec2(mod(gl_FragCoord.x,8.),gl_FragCoord.y)-3.5;
    xy.x-=floor(gl_FragCoord.x/8.)*.05;
    vec3 d=normalize(basis*vec3(xy,1.));`,160,8);
  const swings=stars.map((_,i)=>{
    const sums=Array.from({length:20},(_,step)=>{
      let sum=0;
      for(let y=0;y<8;y++)for(let x=0;x<8;x++)
        if(Math.hypot(x-3-step*.05,y-3)<2.3)sum+=p[((i*8+y)*160+step*8+x)*4+1];
      return sum;
    });
    return Math.max(...sums)/Math.min(...sums)-1;
  });
  console.log("compact window",stars.length,Math.max(...swings));
  expect(Math.max(...swings)).toBeLessThan(.1);
});

it.skipIf(!probe)("keeps the visible population close to the live sky at the headset trial's up view",()=>{
  const tilt=57*Math.PI/180;
  for(const f of [500,880]){
    const basis=new Float32Array([1/f,0,0,0,Math.cos(tilt)/f,Math.sin(tilt)/f,0,Math.sin(tilt),-Math.cos(tilt)]);
    const [live,now]=[true,false].map(legacy=>{
      const pixels=render(basis,"vec3 d=normalize(basis*vec3(gl_FragCoord.xy-256.,1.));",512,512,0,1.615,legacy);
      let count=0;
      const offsets=[-513,-512,-511,-1,1,511,512,513];
      for(let y=1;y<511;y++)for(let x=1;x<511;x++){
        const i=4*(y*512+x)+1;
        if(pixels[i]>.02&&offsets.every(n=>pixels[i]>pixels[i+4*n]))count++;
      }
      return count;
    });
    console.log("visible peaks",f,live,now);
    expect(now/live).toBeGreaterThan(.7);
    expect(now/live).toBeLessThan(1.3);
  }
},15000);

it.skipIf(!probe)("bounds the peak under magnification and spreads the remaining light",()=>{
  const star=near([0,0,1]);
  const peak=1.47*star.power*(.74+.26*star.warmth);
  function profile(scale:number){
    const p=draw([star],scale);
    const at=4*(7*w*steps+5);
    return {gain:p[at]/peak,wing:p[at+4]/p[at]};
  }
  const a=profile(.25),b=profile(.125);
  expect(a.gain).toBeLessThanOrEqual(6.01);
  expect(b.gain).toBeCloseTo(a.gain,2);
  expect(b.wing-a.wing).toBeGreaterThan(.2);
  const brightest=unique.reduce((a,b)=>a.power>b.power?a:b);
  const centered=draw([brightest]);
  expect(centered[4*(7*w*steps+5)]/(1.47*(.74+.26*brightest.warmth))).toBeCloseTo(4,2);
});
