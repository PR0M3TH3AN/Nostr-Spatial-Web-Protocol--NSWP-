// Local fittings build only. Render the checked Studio parts once. The trial
// and both Store surfaces use the same PNG bytes, without a second WebGL view.
import { crc32, deflateSync, gunzipSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tsImport } from "tsx/esm/api";
import * as T from "three";

const { furnitureModels } = await tsImport("./src/furniture-models.ts",import.meta.url);
const { Parts } = await tsImport("./src/studio-mesh.ts",import.meta.url);
const { libraryStock } = await tsImport("./library-stock.ts",import.meta.url);
const { describe } = await tsImport("./src/store-shelf.ts",import.meta.url);
const { pieces } = await tsImport("./src/library-models.ts",import.meta.url);
const { Baked } = await tsImport("./src/vehicle-tour.ts",import.meta.url);
const { vanAssets } = await tsImport("./src/van-assets.ts",import.meta.url);
const { feet } = await tsImport("./src/studio-contact.ts",import.meta.url);
const angles = {
  "yard-leaves":[-16,63], "yard-pallets":[-25,28], "works-lamp":[-19,34], "works-pipe":[-17,26],
  signpost:[-17,11], streetlamp:[23,12], stall:[-29,14], ladder:[-35,17], woodpile:[20,12],
  armchair:[-29,24], loaf:[-26,34], sack:[19,16],
  rug:[-12,64], clock:[-10,9], picture:[12,9], coat:[-13,9], sign:[14,9],
  lamp:[-18,13], tankard:[21,25], mug:[20,32], firewood:[-24,19],
  chandelier:[23,24], bottles:[17,14], lantern:[-33,13], cart:[-59,22],
  van:[34,14], bed:[-36,26], bunk:[31,16], stool:[-31,20], barrel:[17,23], well:[26,18],
};
const size=512, W=size*2,H=W*3/4;
const light=new T.Vector3(-.52,.87,.56).normalize();
const unit=(x,y,z)=>new T.Vector3(x,y,z).normalize();

// Orthographic camera. Frame the actual edited vertices with equal margins.
function setup(parts,name) {
  const [yaw,pitch]=(angles[name]??[26,18]).map(d=>d*Math.PI/180);
  const look=unit(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
  const right=unit(Math.cos(yaw),0,-Math.sin(yaw)), up=look.clone().cross(right);
  const half=look.clone().add(light).normalize();
  const bounds=new T.Box3();
  const meshes=parts.meshes.map(mesh=>{
    const {attributes:{position,normal,uv},index}=mesh.geometry;
    const nm=new T.Matrix3().getNormalMatrix(mesh.matrix);
    const pts=Array.from({length:position.count},(_,i)=>{
      const p=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrix);
      const n=new T.Vector3().fromBufferAttribute(normal,i).applyMatrix3(nm).normalize();
      const v=new T.Vector3(p.dot(right),p.dot(up),p.dot(look));
      bounds.expandByPoint(v);
      return {...v,p,n,u:uv.getX(i),v:uv.getY(i)};
    });
    return {pts,index:index.array,m:mesh.material,both:mesh.userData.both};
  }).sort((a,b)=>b.m.opacity-a.m.opacity);
  const mid=bounds.getCenter(new T.Vector3()), span=bounds.getSize(new T.Vector3());
  const scale=.82*Math.min(W/span.x,H/span.y);
  const project=(x,y,z)=>[W/2+(x*right.x+z*right.z-mid.x)*scale,H/2-(x*up.x+y*up.y+z*up.z-mid.y)*scale];
  for(const {pts} of meshes) for(const v of pts) {
    [v.x,v.y]=project(v.p.x,v.p.y,v.p.z);
    // Project along the single soft key onto the ground.
    [v.s,v.t]=project(v.p.x-v.p.y*light.x/light.y,0,v.p.z-v.p.y*light.z/light.y);
  }
  return {project,scale,meshes,look,half};
}

function triangles({pts,index,both},shadow,visit) {
  const x=shadow?"s":"x",y=shadow?"t":"y";
  for(let i=0;i<index.length;i+=3) {
    const a=pts[index[i]],b=pts[index[i+1]],c=pts[index[i+2]];
    const X=a[x], Y=a[y], dx=b[x]-X,dy=b[y]-Y, ex=c[x]-X,ey=c[y]-Y;
    const area=dx*ey-dy*ex;
    if(shadow||both?Math.abs(area)<1e-7:area>=-1e-7)continue;
    const x0=Math.max(0,Math.ceil(Math.min(X,b[x],c[x]))), x1=Math.min(W-1,Math.floor(Math.max(X,b[x],c[x])));
    const y0=Math.max(0,Math.ceil(Math.min(Y,b[y],c[y]))), y1=Math.min(H-1,Math.floor(Math.max(Y,b[y],c[y])));
    for(let j=y0;j<=y1;j++) for(let k=x0;k<=x1;k++){
      const u=((k-X)*ey-(j-Y)*ex)/area, v=((j-Y)*dx-(k-X)*dy)/area;
      if(u>=0 && v>=0 && u+v<=1)visit(j*W+k,a,b,c,1-u-v,u,v);
    }
  }
}

function ground(resting,scene,rgb) {
  let cast=new Float32Array(W*H), tmp=new Float32Array(W*H);
  for(const mesh of scene.meshes) if(!mesh.m.transparent)
    triangles(mesh,true,i=>{cast[i]=1;});
  // Three separable box filters give the cast shadow a soft penumbra.
  function blur(n,rows,stride,step,r) {
    for(let row=0;row<rows;row++) {
      const base=row*step;
      let sum=0;
      for(let i=-r;i<n;i++){
        if(i+r<n)sum+=cast[base+(i+r)*stride];
        if(i>r)sum-=cast[base+(i-r-1)*stride];
        if(i>=0)tmp[base+i*stride]=sum/(2*r+1);
      }
    }
    [cast,tmp]=[tmp,cast];
  }
  for(let i=0;i<3;i++){blur(W,H,1,W,33);blur(H,W,W,1,16);}
  // Tighten at the actual resting vertices. Combine by maximum where
  // adjacent staves or stones would otherwise stamp the same patch twice.
  const contact=new Float32Array(W*H);
  for(const matrix of resting) {
    const center=new T.Vector3().setFromMatrixPosition(matrix);
    const [x,y]=scene.project(center.x,0,center.z);
    const [ux,uy]=scene.project(center.x+matrix.elements[0],0,center.z+matrix.elements[2]);
    const [vx,vy]=scene.project(center.x+matrix.elements[8],0,center.z+matrix.elements[10]);
    const rx=45+.81*Math.hypot(ux-x,vx-x),ry=14+.81*Math.hypot(uy-y,vy-y);
    for(let j=Math.max(0,Math.floor(y-ry));j<=Math.min(y+ry,H-1);j++)
      for(let k=Math.max(0,Math.floor(x-rx));k<=Math.min(x+rx,W-1);k++) {
        const i=j*W+k;
        contact[i]=Math.max(contact[i],Math.max(0,1-((k-x)/rx)**2-((j-y)/ry)**2)**2);
      }
  }
  for(let i=0;i<cast.length;i++) {
    const value=(210+16*i/cast.length-8*(i%W)/W)*(1-.16*cast[i]-.22*contact[i]);
    rgb[3*i]=value+5;rgb[3*i+1]=value+2;rgb[3*i+2]=value-6;
  }
}

function render(parts,name,resting=()=>feet(parts)) {
  const scene=setup(parts,name),rgb=new Uint8ClampedArray(W*H*3),depth=new Float32Array(W*H).fill(-Infinity);
  ground(resting(),scene,rgb);
  for(const mesh of scene.meshes) {
    const m=mesh.m, tex=m.map?.image, base=m.color.clone().convertLinearToSRGB().toArray();
    const n=new T.Vector3();
    triangles(mesh,false,(i,a,b,c,r,s,t)=>{
      const z=r*a.z+s*b.z+t*c.z;
      if(z<=depth[i])return;
      depth[i]=z;
      n.copy(a.n).multiplyScalar(r).addScaledVector(b.n,s).addScaledVector(c.n,t).normalize();
      if(mesh.both && n.dot(scene.look)<0)n.negate();
      const diffuse=.67+.53*Math.max(0,n.dot(light))+.065*n.y;
      const rim=(1-Math.abs(n.dot(scene.look)))**4;
      const alpha=m.transparent?m.opacity+.76*rim:1;
      let off=0;
      if(tex) {
        const x=r*a.u+s*b.u+t*c.u,y=r*a.v+s*b.v+t*c.v;
        off=4*(Math.floor((x-Math.floor(x))*tex.width)+tex.width*Math.floor((y-Math.floor(y))*tex.height));
      }
      // A painted surface multiplies both channels by its baked maps.
      const rough=m.roughness*(m.roughnessMap ? m.roughnessMap.image.data[off+1]/255 : 1);
      const metal=m.metalness*(m.metalnessMap ? m.metalnessMap.image.data[off+2]/255 : 1);
      const spec=(15+75*metal+45*(1-rough))*Math.max(0,n.dot(scene.half))**(14+65*(1-rough));
      for(let j=0;j<3;j++){
        const k=i*3+j,albedo=tex?tex.data[off+j]:base[j]*255;
        const value=m.name==="Amber"?albedo*1.19:m.name==="Embers"?albedo:
          albedo*diffuse+spec+rim*(m.transparent?186:12);
        rgb[k]=rgb[k]*(1-alpha)+value*alpha;
      }
    });
  }
  // Resolve four samples per pixel, with one PNG filter byte per scanline.
  const rows=Buffer.alloc((W*1.5+1)*H/2);
  let k=0;
  for(let y=0;y<H;y+=2) {
    k++;
    for(let x=0;x<W;x+=2)for(let c=0;c<3;c++) {
      const i=3*(y*W+x)+c,j=i+3*W;
      rows[k++]=(rgb[i]+rgb[i+3]+rgb[j]+rgb[j+3]+2)>>2;
    }
  }
  return png(rows);
}

function png(rows) {
  const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
  function chunk(name,data) {
    const bytes=Buffer.concat([Buffer.from(name),data]);
    return Buffer.concat([word(data.length),bytes,word(crc32(bytes))]);
  }
  return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),
    chunk("IHDR",Buffer.concat([word(W/2),word(H/2),Buffer.from([8,2,0,0,0])])),
    chunk("IDAT",deflateSync(rows)),chunk("IEND",Buffer.alloc(0))]);
}

export function shelfPictures(out) {
  const index={};
  const folder=join(out,"shelf");
  mkdirSync(folder,{recursive:true});
  for(const [name,build] of Object.entries(furnitureModels)) {
    const parts=new Parts();
    try {
      const model=build();
      index[name]=describe(model);
      parts.draw(model);
      writeFileSync(join(folder,name+".png"),render(parts,name));
    } finally { parts.dispose(); }
  }
  return index;
}

/** The van from its own near mesh and sheet, in the same light as every other card. */
export function vanPicture(out) {
  const spec=vanAssets.near,file=gunzipSync(readFileSync(new URL("./survey-van/"+spec.filename,import.meta.url)));
  const pack=new Baked();
  pack.read("near",file.buffer.slice(file.byteOffset,file.byteOffset+file.length),spec);
  const paint=new T.MeshStandardMaterial({map:pack.textures[0],roughness:.62,metalness:0}),glass=new T.MeshStandardMaterial({color:0x9fb6bd,roughness:.1,transparent:true,opacity:.34});
  const meshes=[new T.Mesh(pack.geometry[0],paint),new T.Mesh(pack.geometry[2],glass)];
  // Its panels are single sheets, seen from either side.
  for(const mesh of meshes)mesh.userData.both=true;
  const wheels=()=>[[-.72,-1.33],[.72,-1.33],[-.72,1.33],[.72,1.33]].map(([x,z])=>new T.Matrix4().makeScale(.16,1,.3).setPosition(x,0,z));
  mkdirSync(join(out,"shelf"),{recursive:true});
  writeFileSync(join(out,"shelf","van.png"),render({meshes},"van",wheels));
}

/** The Library's pictures and the index of drawings available to the page. */
export function libraryShelf(out,furniture) {
  const folder=join(out,"shelf");
  mkdirSync(folder,{recursive:true});
  const shot=(name,model)=>{
    const parts=new Parts();
    try { parts.draw(model); writeFileSync(join(folder,name+".png"),render(parts,name)); } finally { parts.dispose(); }
  };
  for(const p of pieces())shot("own-"+p.id,p.load());
  return furniture ? libraryStock().map(({id,hash,title,tags,load})=>{
    const model=load();
    shot(id,model);
    writeFileSync(join(folder,id+".json"),JSON.stringify(model));
    return {id,hash,title,tags};
  }) : [];
}
