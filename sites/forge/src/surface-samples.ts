import * as T from "three";
import { figureMaterials, millerSkin } from "./surface-fabric.js";
import { figureDetail } from "./surface-figure.js";
import type { Shade } from "./shade.js";
import { falloffTable, thinLight, thinProfiles, type ThinExample } from "./surface-thin.js";

// Local fittings trial only. Hand-shaped sections in millimetres, with
// optical thickness independent of the silhouette (a hollow candle rim,
// fingertips, the midrib of a leaf). No geometry allocated on arrival.
class Sample {
  points:number[]=[];
  depth:number[]=[];
  indices:number[]=[];
  point(x:number,y:number,z:number,mm:number){
    this.points.push(x*.001,y*.001,z*.001);
    this.depth.push(mm);
  }
  // Centre, lateral radius, front radius, thickness, forward offset.
  sections(rows:number[][],sides=16){
    const first=this.depth.length;
    rows.forEach(([x,y,w,r,mm,z=0],row)=>{
      for(let i=0;i<sides;i++){
        const angle=i*Math.PI*2/sides;
        this.point(x+w*Math.sin(angle),y,z+r*Math.cos(angle),mm*(.46+.54*Math.abs(Math.cos(angle))));
        if(row===0)continue;
        const a=first+(row-1)*sides+i,b=first+(row-1)*sides+(i+1)%sides;
        this.indices.push(a,b,a+sides,b,b+sides,a+sides);
      }
    });
  }
  geometry(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(this.points,3));
    geometry.setAttribute("depthMM",new T.Float32BufferAttribute(this.depth,1));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}

function wax(){
  const wax=new Sample();
  wax.sections([[0,-94,0,0,65],[0,-94,34,34,65],[0,-91,37,37,65],[0,-16,37,37,52],
    [0,7,37,37,26],[0,22,37,37,17],[0,36,37,37,12],[0,48,36,36,9],[0,56,35,35,6],[0,59,33,33,2],
    [0,57,30,30,4],[0,50,27,27,7],[0,46,18,18,11],[0,46,0,0,16]],48);
  for(let i=0;i<wax.depth.length;i++){
    const y=wax.points[3*i+1],a=i*Math.PI/24;
    wax.points[3*i+1]+=Math.max(0,y-.03)*(.09*Math.cos(3*a)+.06*Math.sin(5*a));
  }
  return wax.geometry();
}

export function handGeometry(){
  const palm=new Sample();
  palm.sections([[0,-101,24,14,33],[0,-74,26,13,28],[-2,-51,35,16,23],
    [-2,-30,42,16,20],[0,-6,43,14,18],[0,6,42,12,16],[0,12,40,10,13],
    [0,16,35,8,11],[0,17,0,0,10]],48);
  // The palm narrows into three thin webs. Lift only the skin between
  // adjacent knuckles, with a soft transition onto the backs of the fingers.
  for(let i=0;i<palm.depth.length;i++){
    const x=palm.points[3*i]*1000,y=palm.points[3*i+1]*1000;
    if(y<=-6)continue;
    const gap=Math.min(Math.abs(x+18.5),Math.abs(x-2.5),Math.abs(x-22.5));
    const web=Math.exp(-gap*gap/42)*Math.min(1,(y+6)/18);
    palm.depth[i]*=1-.37*web;
    palm.points[3*i+1]+=.004*web;
  }
  palm.sections([[-17,-54,9,10,20,4],[-31,-35,15,13,19,5],[-43,-18,13,11,16,4],
    [-54,-5,11,10,15,3],[-64,8,10,9,13,3],[-68,16,7,7,10,4],[-69,20,0,0,5,5]]);
  for(const [x,h,w,lean] of [[-29,91,10,-8],[-8,100,10,-1],[13,92,9,5],[32,73,8,10]]){
    palm.sections([[x,4,w,10,16],[x,17,w,9,15],[x+lean*.37,h*.54,w*.88,8,14],
      [x+lean*.47,h*.62,w*.92,8,14],[x+lean*.76,h*.79,w*.76,7,12,1],
      [x+lean*.85,h-10,w*.78,7,11,2],[x+lean,h-4,w*.63,6,9,3],[x+lean,h-1,w*.36,4,6,3],
      [x+lean,h,0,0,5,3]]);
  }
  return palm.geometry();
}

function leaf(){
  const leaf=new Sample();
  for(let j=0;j<=64;j++){
    const v=j/64,y=185*v-84;
    const width=51*Math.sin(Math.PI*v)**.83*(1.25-.56*v)*(1+.023*Math.cos(28*Math.PI*v));
    for(let i=0;i<=32;i++){
      const u=(i-16)/16;
      const branch=Math.max(0,1-9*Math.abs((v-.17*Math.abs(u))*8-Math.round((v-.17*Math.abs(u))*8)));
      const rib=(1-v)*(i===16 ? .8 : .24*branch);
      leaf.point(.16*y+u*width,y,11*Math.sin(v*4)+Math.abs(u)*9+6*u*Math.sin(v*7)+rib*2,
        .13+.09*Math.abs(u)+rib);
      if(!i || !j)continue;
      const k=leaf.depth.length-1;
      leaf.indices.push(k-34,k-33,k,k-34,k,k-1);
    }
  }
  leaf.sections([[-17,-104,2,2,1],[-13,-83,2,2,1],[-9,-55,1,1,1]],8);
  return leaf.geometry();
}

export function thinSample(kind:ThinExample, shade:Shade, range:T.IUniform<T.Vector2>){
  const geometry={candle:wax,hand:handGeometry,leaf}[kind]();
  const material=new T.MeshLambertMaterial({color:{candle:0xffe0b0,hand:millerSkin,leaf:0x457938}[kind]});
  const mesh=new T.Mesh(geometry,material);
  const group=new T.Group();
  group.add(mesh);
  const table=falloffTable();
  let enabled=false;
  material.customProgramCacheKey=()=>enabled ? (kind==="hand" ? "thin-sample-hand" : "thin-sample") : "plain-sample";
  shade.programs.own(material,"rooms","probes");
  material.onBeforeCompile=shader=>{
    shade.bind(shader,group.matrix);
    if(enabled)thinLight(shader,table,thinProfiles[kind],range);
  };
  if(kind==="candle"){
    const wick=new Sample(), flame=new Sample();
    wick.sections([[0,45,1.3,1.3,0],[2,65,1,1,0]],8);
    flame.sections([[2,62,0,0,0],[2,67,5,5,0],[2,74,5.5,5.5,0],[0,81,4,4,0],[-4,94,0,0,0]]);
    group.add(new T.Mesh(wick.geometry(),new T.MeshBasicMaterial({color:0x302014})),
      new T.Mesh(flame.geometry(),new T.MeshBasicMaterial({color:0xffed99})));
  }
  return {
    group,material,
    set(on:boolean){enabled=on;material.needsUpdate=true;},
    dispose(){
      group.removeFromParent();
      table.dispose();
      for(const child of group.children){
        const part=child as T.Mesh<T.BufferGeometry,T.Material>;
        part.geometry.dispose();
        part.material.dispose();
      }
    },
  };
}

// Seven bent swatches, one indexed mesh. The trial uses the same linear
// colours, raw surface byte and Phong response as a character colour pass.
export function figureSample(range:T.IUniform<T.Vector2>){
  const position:number[]=[],index:number[]=[],surface:number[]=[],colour:number[]=[],rough:number[]=[];
  for(let id=1;id<figureMaterials.length;id++){
    const recipe=figureMaterials[id];
    const x0=id<=3 ? (id-2)*.086 : (id-5.5)*.086, y0=id<=3 ? .054 : -.054;
    for(let j=0;j<=8;j++)for(let i=0;i<=16;i++){
      const k=surface.length,u=i/8-1,v=j/4-1;
      position.push(x0+u*.041,y0+v*.051,.02*(1-u*u)+.004*Math.sin(v*3+u));
      surface.push(id);
      colour.push(...recipe.rgb);
      rough.push(recipe.roughness);
      if(i && j)index.push(k-18,k-17,k,k-18,k,k-1);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position",new T.Float32BufferAttribute(position,3));
  geometry.setAttribute("color",new T.Uint8BufferAttribute(colour,3,true));
  geometry.setAttribute("chrSurfaceId",new T.Uint8BufferAttribute(surface,1));
  geometry.setAttribute("sampleRough",new T.Float32BufferAttribute(rough,1));
  geometry.computeVertexNormals();
  const material=new T.MeshPhongMaterial({vertexColors:true});
  const group=new T.Group(),mesh=new T.Mesh(geometry,material);
  mesh.receiveShadow=true;
  group.add(mesh);
  let enabled=false;
  material.customProgramCacheKey=()=>enabled?"figure-sample":"plain-figure";
  material.onBeforeCompile=shader=>{
    shader.vertexShader="attribute float sampleRough; varying float sampleR;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\nsampleR=sampleRough;");
    shader.fragmentShader="varying float sampleR;\n"+shader.fragmentShader.replace("#include <lights_phong_fragment>",`
      #include <lights_phong_fragment>
      material.specularColor=vec3(.045);
      material.specularShininess=mix(100.,4.,sampleR);
      material.specularStrength=1.-.9*sampleR;
    `);
    if(enabled)figureDetail(shader,range);
  };
  return {
    group,material,
    set(on:boolean){enabled=on;material.needsUpdate=true;},
    dispose(){group.removeFromParent();geometry.dispose();material.dispose();},
  };
}
