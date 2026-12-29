import { roomStride, type RoomBounds } from "./room-depth.js";

export type RoomAperture={x:number;z:number;w:number;d:number;thickness:number};

// A ring of coplanar ceiling panels. Verify the union in room space
// before replacing its fitted-map contribution with a finite opening.
// Irregular roofs and multiple holes stay in the ordinary projection.
export function roomAperture(boxes:Float32Array,r:RoomBounds){
  const ceiling=r.centre[1]+r.half[1],w=r.half[0],d=r.half[2];
  const panels:{i:number;x:number;z:number;right:number;back:number}[]=[];
  const xs=new Set([-w,w]),zs=new Set([-d,d]);
  const snap=(x:number)=>Math.round(x*1000)/1000;
  let thickness=0;
  for(let i=0;i<boxes.length;i+=roomStride){
    const h=boxes[i+4]*2;
    if(Math.abs(boxes[i+1]-h*.5-ceiling)>.0005 || Math.abs(boxes[i+6]-r.cos)>.00001 ||
      Math.abs(boxes[i+7]+r.sin)>.00001)continue;
    const dx=boxes[i]-r.centre[0],dz=boxes[i+2]-r.centre[2];
    const cx=dx*r.cos+dz*r.sin,cz=dz*r.cos-dx*r.sin;
    const x=snap(cx-boxes[i+3]),right=snap(cx+boxes[i+3]);
    const z=snap(cz-boxes[i+5]),back=snap(cz+boxes[i+5]);
    if(x < -w || right>w || z < -d || back>d)continue;
    if((thickness && Math.abs(thickness-h)>.0005) || panels.length>=16)return;
    thickness=h;
    panels.push({i,x,z,right,back});
    xs.add(x).add(right);zs.add(z).add(back);
  }
  if(panels.length<4)return;
  const sorted=(s:Set<number>)=>[...s].sort((a,b)=>a-b);
  const X=sorted(xs),Z=sorted(zs);
  let minX=w,minZ=d,maxX=-w,maxZ=-d,area=0;
  for(let i=1;i<X.length;i++)for(let j=1;j<Z.length;j++){
    const x=X[i-1],z=Z[j-1],right=X[i],back=Z[j];
    if(panels.some(p=>p.x<=x && p.right>=right && p.z<=z && p.back>=back))continue;
    if(x===-w || z===-d || right===w || back===d)return;
    minX=Math.min(minX,x);maxX=Math.max(maxX,right);
    minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,back);
    area+=(right-x)*(back-z);
  }
  if(!area || Math.abs(area-(maxX-minX)*(maxZ-minZ))>1e-6)return;
  const hole:RoomAperture={x:(maxX+minX)*.5,z:(maxZ+minZ)*.5,w:(maxX-minX)*.5,d:(maxZ-minZ)*.5,thickness};
  return {hole,omit:new Set(panels.map(p=>p.i))};
}

// The ray must clear all four edges at both faces of the slab.
// The sun's angular radius gives a soft edge proportional to distance.
export const roomAperturePars=`
uniform vec4 fgRoomHole;
uniform float fgRoomSlab;
float fgRoomAperture(vec3 p){
  float rise=fgRoomCeiling.y+fgRoomSize.y-p.y;
  if(rise<=0.)return 1.;
  mat2 axes=mat2(fgRoomCeiling.w,-fgRoomSize.w,fgRoomSize.w,fgRoomCeiling.w);
  vec2 origin=axes*(p.xz-fgRoomCeiling.xz);
  vec2 slope=axes*fgRoomAxis.xz/max(fgRoomAxis.y,.00001);
  vec2 bottom=origin+rise*slope;
  vec2 top=bottom+fgRoomSlab*slope;
  vec2 clearance=fgRoomHole.zw-max(abs(bottom-fgRoomHole.xy),abs(top-fgRoomHole.xy));
  float radius=max(.003,.00465*(rise+fgRoomSlab)/max(fgRoomAxis.y,.01));
  vec2 width=radius*sqrt(1.+slope*slope);
  vec2 inside=smoothstep(-width,width,clearance);
  // A ray leaving through a side window may miss the roof entirely.
  vec2 outside=smoothstep(-width,width,abs(bottom)-fgRoomSize.xz);
  return max(inside.x*inside.y,max(outside.x,outside.y));
}
`;
