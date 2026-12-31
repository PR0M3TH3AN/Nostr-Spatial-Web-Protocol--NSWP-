import * as T from "three";

// Offline, one sample per pixel. The sealed seen trial additionally captures
// the actual GPU commands, including terrain, moving props and shader cuts.
export const W=640,H=900;
export function raster(eye:T.Camera, models=false) {
  const z=new Uint32Array(W*H).fill(0xffffff),owners=new Int32Array(W*H);
  const vp=new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
  const totals={triangles:0,raw:0,depth:0,color:0,seen:0};
  let owner=0,pre=false,wall=false;
  function scan(a:T.Vector4,b:T.Vector4,c:T.Vector4) {
    const x=(v:T.Vector4)=>(1+v.x/v.w)*W/2,y=(v:T.Vector4)=>(1+v.y/v.w)*H/2;
    const ax=x(a),ay=y(a),bx=x(b),by=y(b),cx=x(c),cy=y(c);
    const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,area=dx*ey-dy*ex;
    if(area<1e-10)return;
    const x0=Math.ceil(Math.min(ax,bx,cx)-.5),x1=Math.floor(Math.max(ax,bx,cx)-.5);
    const y0=Math.ceil(Math.min(ay,by,cy)-.5),y1=Math.floor(Math.max(ay,by,cy)-.5);
    const za=a.z/a.w,zb=(b.z/b.w-za)/area,zc=(c.z/c.w-za)/area;
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const u=i+.5-ax,v=j+.5-ay,s=u*ey-v*ex,t=v*dx-u*dy;
      if(s<0||t<0||s+t>=area)continue;
      if(wall)totals.raw++;
      const k=i+j*W,d=Math.round((1+za+zb*s+zc*t)*0xffffff/2);
      if(d>z[k])continue;
      z[k]=d;
      if(!pre)owners[k]=owner;
      if(wall)pre?totals.depth++:totals.color++;
    }
  }
  function triangle(a:T.Vector4,b:T.Vector4,c:T.Vector4){
    let p=[a,b,c];
    for(const axis of ["x","y","z"] as const)for(const s of [-1,1]){
      const dist=(v:T.Vector4)=>v.w+s*v[axis];
      if(p.every(v=>dist(v)>=0))continue;
      const next:T.Vector4[]=[];
      let prev=p.at(-1)!,d=dist(prev);
      for(const v of p){
        const e=dist(v);
        if((d<0)!==(e<0))next.push(prev.clone().lerp(v,d/(d-e)));
        if(e>=0)next.push(v);
        prev=v;d=e;
      }
      if(next.length<3)return;
      p=next;
    }
    for(let i=2;i<p.length;i++)scan(p[0],p[i-1],p[i]);
  }
  function draw(m:T.InstancedMesh,kind:number,depth=false){
    pre=depth;wall=kind!==0;
    const g=m.geometry,attr=g.attributes,idx=g.index,p=attr.position,edge=attr.edgeRadius;
    const n=idx?.count??p.count,at=(i:number)=>idx?idx.getX(i):i;
    if(wall)totals.triangles+=n/3*m.count;
    const mat=new T.Matrix4(),size=new T.Vector3(),pt=new T.Vector3();
    const corners=Array.from({length:p.count},()=>new T.Vector4());
    for(let slot=0;slot<m.count;slot++){
      m.getMatrixAt(slot,mat);
      size.setFromMatrixScale(mat);
      mat.premultiply(m.matrixWorld).premultiply(vp);
      owner=kind?kind*100000+((m as any).wallSlots?.[slot]??slot)+1:models?-m.id:0;
      for(let k=0;k<p.count;k++){
        pt.fromBufferAttribute(p,k);
        if(edge){
          const step=edge.getY(slot)<0, end=pt.x<0?edge.getY(slot):edge.getZ(slot);
          const inset=new T.Vector3().fromBufferAttribute(attr.edgeInset,k),axis=Math.abs(inset.x)>.5?"x":"z";
          const move=new T.Vector3().setScalar(edge.getX(slot));
          if(step){if(Math.abs(inset.y)>.5)move.x=move.z=0;}
          else move[axis]+=end;
          pt.add(inset.multiply(move).divide(size));
        }
        corners[k].set(pt.x,pt.y,pt.z,1).applyMatrix4(mat);
      }
      for(let k=0;k<n;k+=3)triangle(corners[at(k)],corners[at(k+1)],corners[at(k+2)]);
    }
  }
  return {draw,owners,totals};
}
