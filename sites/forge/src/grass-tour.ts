import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { Wind } from "./wind.js";
import type { ViewInstances } from "./visibility.js";
import { stream } from "./plant-recipe.js";
import { CoverDrawing, type Sprig } from "./grass-sprigs.js";

// A removable slice of bank. The visitor looks from +Z, with flowers
// along the near edge and two stands of reeds following the inlet.
const half = 3.3, end = 2.1, bottom = -.66;
const shore = (z:number) => .18 + .32*z + .48*Math.sin(1.7*z) - .09*Math.cos(3*z);
const span = (z:number) => half - .46*(z/end)**6;
const mound = (x:number,z:number) => .19 + .07*Math.sin(1.9*x+.61*z) + .047*Math.cos(2.8*z-x);
const clamp = T.MathUtils.clamp;

// Land, water, cut sides and underside share a single opaque draw. The
// shallow water is the surface of the model, not part of the map's lake.
function bank() {
  const points:number[]=[], colors:number[]=[], index:number[]=[];
  const color=new T.Color(), green=new T.Color(0x779449), sand=new T.Color(0xcbb17e);
  const pool=new T.Color(0x28687a), edge=new T.Color(0x7bb9aa);
  const rows=36, across=24, stride=2*across+1;
  function put(x:number,y:number,z:number,c:T.Color) {
    points.push(x,y,z);
    colors.push(c.r,c.g,c.b);
    return points.length/3-1;
  }
  for(let j=0;j<=rows;j++){
    const z=end*(2*j/rows-1), lip=shore(z), w=span(z);
    for(let i=0;i<stride;i++){
      const t=(i-across)/across;
      const x=lip+t*(w-Math.sign(t)*lip), d=x-lip;
      let y=0;
      if(d<0){
        y=mound(x,z)*T.MathUtils.smoothstep(-d,0,.58);
        color.copy(green).lerp(sand,1-T.MathUtils.smoothstep(-d,.08,.46))
          .multiplyScalar(.9+.09*Math.sin(x*5+z*3)+.07*Math.sin(z*13-x*7));
      }else{
        const glint=Math.sin(18*z+3*x+Math.cos(7*x));
        color.copy(edge).lerp(pool,T.MathUtils.smoothstep(d,0,2.15))
          .multiplyScalar(.92+.09*glint+.19*Math.max(0,glint)**6);
      }
      const k=put(x,y,z,color);
      if(i && j)index.push(k-stride-1,k-1,k, k-stride-1,k,k-stride);
    }
  }
  // Duplicate the perimeter for a crisp top edge and an inset foot.
  const rim:number[]=[];
  for(let i=0;i<stride-1;i++)rim.push(i);
  for(let j=0;j<rows;j++)rim.push(j*stride+stride-1);
  for(let i=stride-1;i>0;i--)rim.push(rows*stride+i);
  for(let j=rows;j>0;j--)rim.push(j*stride);
  const centre=put(0,bottom,0,color.setHex(0x26363a));
  for(let i=0;i<=rim.length;i++){
    const at=3*rim[i%rim.length], x=points[at], z=points[at+2], y=points[at+1];
    const wet=x>=shore(z);
    const a=put(x,y,z,color.setHex(wet?0x438995:0x735335));
    put(x,-.36,z,color.setHex(wet?0x184251:0x422e26));
    put(.98*x,bottom,.98*z,color.setHex(0x26363a));
    if(!i)continue;
    for(const k of [a,a+1])index.push(k-3,k,k+1,k-3,k+1,k-2);
    index.push(centre,a-1,a+2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(points,3));
  g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}));
  mesh.name="forge-grass-tour-bank";
  return mesh;
}

function planting() {
  const roll=stream(1781), meadow:Sprig[]=[], reeds:Sprig[]=[];
  // Single flowers at local minima, leaving a patch of blades between heads.
  const rank=Array.from({length:15*23},stream(579));
  for(let j=0;j<13;j++)for(let i=0;i<21;i++){
    const x=(i-10)*.3+.19*(roll()-.5), z=(j-6)*.3+.19*(roll()-.5);
    const d=x-shore(z), wet=d>0;
    if(Math.abs(x)>span(z)-.23 || Math.abs(d)<.19)continue;
    // Keep the front of the inlet open. Uneven islands further back
    // let the visitor see both the water and the submerged stems.
    if(wet && (z>1.1 || d>1.13+.28*Math.cos(5*z) || roll()<.17))continue;
    const depth=.04+.36*d;
    const lift=wet ? -depth : mound(x,z)*T.MathUtils.smoothstep(-d,0,.58);
    const height=wet ? .84+.28*roll()+.14*Math.cos(z*4) : .85+.31*roll();
    const k=(j+1)*23+i+1;
    const bloom=wet?roll()<.62:rank[k]<Math.min(rank[k-1],rank[k+1],rank[k-23],rank[k+23]);
    (wet?reeds:meadow).push({
      kind:wet?"reeds":"flowers",x:Math.round(1000*x),z:Math.round(1000*z),
      lift:Math.round(1000*lift),height,turn:roll()*Math.PI*2,dry:0,
      variation:roll(),bloom:Number(bloom),
    });
  }
  return {meadow,reeds};
}

const views={both:"Meadow and reeds",meadow:"Flower meadow",reeds:"Reeds",bare:"Bare bank"};
export type GrassTourView=keyof typeof views;

/**
 * Lazy tour entry. Attach group to the stop's stationary anchor, with
 * the waterline at y=0. Uses the world's wind uniforms, never its brush,
 * camera, clock, quality settings, terrain or recipe. No frame callback.
 */
export function createGrassTour(wind:Wind,season=0) {
  const group=new T.Group(), base=bank();
  group.name="forge-grass-tour";
  group.scale.setScalar(1/3);
  group.add(base);
  function stand(roots:Sprig[]) {
    const holder=new T.Group();
    group.add(holder);
    const drawing=new CoverDrawing(holder,wind,roots.length);
    // Put every other patch first. Both densities now use the same buffers
    // and the full stand's conservative bounds, even while the bank is bare.
    const ordered=roots.filter((_,i)=>i%2===0);
    const fewer=ordered.length;
    for(let i=1;i<roots.length;i+=2)ordered.push(roots[i]);
    drawing.apply(ordered,true,season);
    const batch=holder.children[0] as ViewInstances;
    const bounds=batch.boundingSphere!.clone();
    let version=batch.instanceMatrix.version;
    function draw(light:boolean) {
      // The tour culls the whole stand. If a host has also culled individual
      // instances, restore their order before taking the shorter prefix.
      if(batch.instanceMatrix.version!==version){
        drawing.apply(ordered,true,season);
        version=batch.instanceMatrix.version;
      }
      batch.resetView();
      batch.boundingSphere!.copy(bounds);
      batch.count=light?fewer:ordered.length;
    }
    return {holder,draw,drawing};
  }
  const roots=planting(), meadow=stand(roots.meadow), reeds=stand(roots.reeds);
  let view:GrassTourView="both", light=false, disposed=false;
  function show(next:GrassTourView, fewer=light) {
    if(disposed)return;
    if(fewer!==light){
      meadow.draw(fewer);
      reeds.draw(fewer);
    }
    view=next;
    light=fewer;
    meadow.holder.visible=view==="both" || view==="meadow";
    reeds.holder.visible=view==="both" || view==="reeds";
  }
  function rows(section:string,refresh:()=>void):UiAction[] {
    const shared={section,careful:false,hidden:()=>disposed};
    return [
      ...(Object.keys(views) as GrassTourView[]).map(key=>({
        ...shared,id:"fg-grass-tour-"+key,label:views[key],on:()=>view===key,
        act(){if(!disposed){show(key);refresh();}},
      })),
      {...shared,id:"fg-grass-tour-fewer",label:"Fewer plants",on:()=>light,
        act(){if(!disposed){show(view,!light);refresh();}}},
    ];
  }
  // Submitted upper bounds per eye. No timing or visibility claim.
  function cost() {
    let draws=0,triangles=0,patches=0;
    group.traverseVisible(child=>{
      if(!(child instanceof T.Mesh))return;
      const instances=child instanceof T.InstancedMesh?child.count:1;
      if(child instanceof T.InstancedMesh)patches+=instances;
      draws++;
      triangles+=instances*child.geometry.index.count/3;
    });
    return {draws,triangles,patches};
  }
  function dispose() {
    if(disposed)return;
    disposed=true;
    group.removeFromParent();
    meadow.drawing.clear();
    reeds.drawing.clear();
    base.geometry.dispose();
    base.material.dispose();
    group.clear();
  }
  return {group,rows,show,cost,reset:()=>show("both",false),dispose};
}
