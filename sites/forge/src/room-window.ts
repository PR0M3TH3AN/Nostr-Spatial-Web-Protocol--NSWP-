import {roomStride,type RoomBounds,type RoomXYZ} from "./room-depth.js";

type Rect=[number,number,number,number];
export type RoomWindow={
  // Outward normal in room XZ, inside face, horizontal half-span.
  wall:Rect;
  // Clear rectangle and opaque strips projected onto the inside face.
  clear:Rect;
  bars:Rect;
};

type Panel={i:number;left:number;right:number;bottom:number;top:number;near:number;far:number};
const close=(x:number,y:number)=>Math.abs(x-y)<.0006;
// The wall's own edge, or a casing's: it leaves 5 mm of the wall bare.
const rims=(back:number)=>back>-.0006 && back<.0056;

// Fit one sunward rectangular opening. A side pair reaching the full
// storey and two infills spanning exactly the gap describe its reveal.
// Other cuts, moving objects and furnishings stay in the depth map.
export function roomWindow(boxes:Float32Array,count:number,r:RoomBounds,axis:RoomXYZ){
  const {centre,half,cos,sin}=r;
  const sun=[axis[0]*cos+axis[2]*sin,axis[1],axis[2]*cos-axis[0]*sin];
  const first=Math.abs(sun[2])>=Math.abs(sun[0])?2:0;
  for(const k of [first,2-first]){
    const speed=Math.abs(sun[k]);
    if(speed<.05)continue;
    const sign=Math.sign(sun[k]),extent=half[k],side=2-k;
    const panels:Panel[]=[],detail:Panel[]=[];
    for(let i=0;i<boxes.length;i+=roomStride){
      if(!close(boxes[i+6],cos)||!close(boxes[i+7],-sin))continue;
      const dx=boxes[i]-centre[0],dz=boxes[i+2]-centre[2];
      const x=dx*cos+dz*sin,z=dz*cos-dx*sin,y=boxes[i+1]-centre[1];
      const centreD=sign*(k===2?z:x),u=k===2?x:z;
      const w=boxes[i+3+side],h=boxes[i+4],d=boxes[i+3+k];
      const near=centreD-d,far=centreD+d;
      if(i<count*roomStride ? !close(far,extent) || d>.3 : near>extent+.15 || far<extent-.65)continue;
      if(y-h < -half[1]-.001 || y+h>half[1]+.001 || Math.abs(u)+w>half[side]+.001)continue;
      (i<count*roomStride?panels:detail).push({i,left:u-w,right:u+w,bottom:y-h,top:y+h,near,far});
    }
    if(panels.length!==4)continue;
    const jambs=panels.filter(p=>close(p.bottom,-half[1])&&close(p.top,half[1])).sort((a,b)=>a.left-b.left);
    if(jambs.length!==2)continue;
    const [a,b]=jambs,left=a.right,right=b.left,near=a.near;
    const fill=panels.filter(p=>close(p.left,left)&&close(p.right,right)).sort((a,b)=>a.bottom-b.bottom);
    if(fill.length!==2 || right<=left || !close(fill[0].bottom,-half[1]) || !close(fill[1].top,half[1]) ||
       !close(a.left,-b.right) || panels.some(p=>!close(p.near,near)))continue;
    const bottom=fill[0].top,top=fill[1].bottom;
    if(top<=bottom)continue;

    // Project each limiting edge at both faces of its own slab. The
    // permitted interval is their intersection, a bar casts their union.
    const sx=sun[side]/speed,sy=sun[1]/speed;
    const clear:Rect=[left,bottom,right,top],bars:Rect=[0,0,-1,-1];
    const omit=new Set(panels.map(p=>p.i));
    let valid=true;
    for(const p of [...panels,...detail]){
      const x0=(p.near-near)*sx,x1=(p.far-near)*sx;
      const y0=(p.near-near)*sy,y1=(p.far-near)*sy;
      const vertical=p.bottom<=bottom+.0006 && p.top>=top-.0006;
      const horizontal=p.left<=left+.0006 && p.right>=right-.0006;
      if(vertical && rims(left-p.right))clear[0]=Math.max(clear[0],p.right-Math.min(x0,x1));
      else if(vertical && rims(p.left-right))clear[2]=Math.min(clear[2],p.left-Math.max(x0,x1));
      else if(horizontal && rims(bottom-p.top))clear[1]=Math.max(clear[1],p.top-Math.min(y0,y1));
      else if(horizontal && rims(p.bottom-top))clear[3]=Math.min(clear[3],p.bottom-Math.max(y0,y1));
      else if(vertical && p.left>left && p.right<right && bars[0]>bars[2]){
        bars[0]=p.left-Math.max(x0,x1);bars[2]=p.right-Math.min(x0,x1);
      }else if(horizontal && p.bottom>bottom && p.top<top && bars[1]>bars[3]){
        bars[1]=p.bottom-Math.max(y0,y1);bars[3]=p.top-Math.min(y0,y1);
      }else continue;
      if(p.near<near-.15 || p.far>extent+.15){valid=false;break;}
      omit.add(p.i);
    }
    if(!valid)continue;
    const wall:Rect=[k===0?sign:0,k===2?sign:0,near,b.right];
    return {window:{wall,clear,bars},omit};
  }
}

export const roomWindowPars=`
uniform vec4 fgWall,fgClear,fgBars;
float fgRoomWindow(vec3 p){
  mat2 axes=mat2(fgRoomCeiling.w,-fgRoomSize.w,fgRoomSize.w,fgRoomCeiling.w);
  vec2 sun=axes*fgRoomAxis.xz;
  vec2 side=abs(fgWall.yx);
  float speed=dot(sun,fgWall.xy);
  float t=(fgWall.z-dot(p.xz,fgWall.xy))/speed;
  vec2 slope=vec2(dot(sun,side),fgRoomAxis.y)/speed;
  vec2 q=vec2(dot(p.xz,side),p.y)+slope*(t*speed);
  vec2 width=max(.003,.00465*t)*sqrt(1.+slope*slope);
  vec2 distanceIn=min(q-fgClear.xy,fgClear.zw-q);
  vec2 distanceOut=max(fgBars.xy-q,q-fgBars.zw);
  vec2 inside=smoothstep(-width,width,min(distanceIn,distanceOut));
  vec2 outside=smoothstep(-width,width,vec2(abs(q.x),q.y)-vec2(fgWall.w,fgRoomSize.y));
  return max(inside.x*inside.y,max(outside.x,outside.y));
}
`;

// Treat shallow casing lying entirely on a wall as part of that wall
// in the lamp map. A mullion across open air remains a separate caster.
// A sill may span three coplanar panels, so check the union of strips.
export function backedCasing(boxes:Float32Array,count:number){
  const omit=new Set<number>(),end=count*roomStride;
  for(let i=end;i<boxes.length;i+=roomStride){
    const c=boxes[i+6],s=boxes[i+7],y=boxes[i+1],h=boxes[i+4];
    for(const k of [0,2]){
      const d=boxes[i+3+k],w=boxes[i+5-k];
      if(d>.055 || Math.min(w,h)>.07)continue;
      const strips:[number,number][]=[];
      for(let j=0;j<end;j+=roomStride){
        const depth=boxes[j+3+k];
        if(depth>.3 || !close(boxes[j+6],c) || !close(boxes[j+7],s))continue;
        if(Math.abs(y-boxes[j+1])+h>boxes[j+4]+.0006)continue;
        const dx=boxes[j]-boxes[i],dz=boxes[j+2]-boxes[i+2];
        const x=c*dx-s*dz,z=s*dx+c*dz;
        if(!close(Math.abs(k===0?x:z),d+depth))continue;
        const u=k===0?z:x,half=boxes[j+5-k];
        if(Math.abs(u)<w+half)strips.push([u-half,u+half]);
      }
      let right=-w;
      for(const [a,b] of strips.sort((a,b)=>a[0]-b[0])){
        if(a>right+.0006)break;
        right=Math.max(right,b);
      }
      if(right>=w-.0006){omit.add(i);break;}
    }
  }
  return omit;
}
