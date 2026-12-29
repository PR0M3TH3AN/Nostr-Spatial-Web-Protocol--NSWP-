// The reader ships a release before the editor. No meshes or images in a world.
declare const __readSurveyVan:boolean, __surveyVan:boolean;
export const FORMAT_WAITING=9001;
export const readVan=typeof __readSurveyVan!=="undefined"&&__readSurveyVan;
export const writeVan=typeof __surveyVan!=="undefined"&&__surveyVan;
export type Van={x:number;y:number;z:number;yaw:number};
export const vanDetailLimit=17;
const width=1100,length=2390,height=2350;
/** Its box in millimeters, and the name a chosen one goes by. */
export const vanSize={x:2*width,y:height,z:2*length},VAN="van";
const angle=(v:Pick<Van,"yaw">)=>v.yaw*Math.PI/180;

// Workshop uses plan coordinates in millimeters. The van's positive
// turn takes +Z toward +X, opposite to a building's plan angle.
export function vanRim(v:Van):[number,number][]{
  const t=angle(v),c=Math.cos(t),s=Math.sin(t);
  const corner=(x:number,z:number):[number,number]=>[v.x+c*x+s*z,v.z-s*x+c*z];
  return [corner(-width,-length),corner(width,-length),corner(width,length),corner(-width,length)];
}

export const vanPose=({x,y,z,yaw}:Van,index:number)=>({number:index+1,x:x/1000,y:y/1000,z:z/1000,yaw});

// The four stations of the tires, sampled in the same snapped millimeters
// for placement and playback. Fit a rigid plane and reject a twisted axle.
export function vanRoad(v:Pick<Van,"x"|"z"|"yaw">,ground:(x:number,z:number)=>number){
  const t=angle(v),c=Math.cos(t),s=Math.sin(t);
  const at=(x:number,z:number)=>{
    const mm=ground(Math.round(v.x+c*x+s*z),Math.round(v.z-s*x+c*z));
    // A whole millimeter can pick up a few ulps on the Workshop round
    // trip through meters. Preserve genuinely fractional readings.
    return Math.abs(mm-Math.round(mm))<1e-8?Math.round(mm):mm;
  };
  const a=at(-720,-1330),b=at(720,-1330),d=at(-720,1330),e=at(720,1330);
  const feet=[a,b,d,e];
  if(!feet.every(Number.isFinite))return;
  const y=Math.round((a+b+d+e)/4);
  const across=(b+e-a-d)/2880,along=(d+e-a-b)/5320;
  const pitch=-Math.atan(along),roll=Math.atan(across*Math.cos(pitch));
  // Each station misses the fitted plane by a quarter of the diagonal
  // imbalance. Keep that error below a centimeter, even on a gentle grade.
  const fits=Math.max(...feet)-Math.min(...feet)<=320 && Math.abs(a+e-b-d)<=36;
  return {y,pitch,roll,feet,fits};
}
export type VanRoad=ReturnType<typeof vanRoad>;
// Later excavation keeps the saved altitude and drops an unsupported tilt.
export function vanFit(v:Van,road:VanRoad){
  return road?.fits&&Math.abs(road.y-v.y)<=1?road:undefined;
}

// Separating axes of the two turned footprints. Mirrors have a little give.
function overlap(a:Van,b:Van){
  if(Math.abs(a.y-b.y)>=height)return false;
  const d=angle(a)-angle(b),c=Math.abs(Math.cos(d)),s=Math.abs(Math.sin(d));
  const dx=a.x-b.x,dz=a.z-b.z;
  for(const v of [a,b]){
    const t=angle(v),u=Math.cos(t),w=Math.sin(t);
    if(Math.abs(u*dx-w*dz)>=width*(1+c)+length*s||Math.abs(w*dx+u*dz)>=length*(1+c)+width*s)return false;
  }
  return true;
}
export function readVans(input:unknown,half:number,bottom:number,top:number):Van[]{
  if(!readVan)throw Error("This world has a survey van. Open it in a newer Forge.");
  if(!Array.isArray(input)||input.length<1||input.length>3)throw Error("A level can have up to three vans.");
  const out:Van[]=[];
  for(const raw of input){
    if(!raw||typeof raw!=="object"||Object.keys(raw).some(k=>!["x","y","z","yaw"].includes(k)))
      throw Error("This van needs a newer Forge.");
    const {x,y,z,yaw}=raw;
    if(![x,y,z,yaw].every(Number.isSafeInteger)||yaw<0||yaw>=360)throw Error("Check the van’s position and turn.");
    const v={x,y,z,yaw},c=Math.abs(Math.cos(angle(v))),s=Math.abs(Math.sin(angle(v)));
    if(y<bottom||y+height>top||Math.abs(x)+Math.round(c*width+s*length)>half||Math.abs(z)+Math.round(c*length+s*width)>half)
      throw Error("Keep the whole van inside the world.");
    if(out.some(o=>overlap(o,v)))throw Error("Leave more space between vans.");
    out.push(v);
  }
  return out;
}

// Inverse turn into the van frame. Sweep artificial steps through both
// slabs, including a fast step whose endpoints both miss the van.
export function clearVans(vans:readonly Van[]|undefined,x:number,y:number,z:number,head:number,from?:{x:number;z:number}|null){
  if(!vans)return true;
  for(const v of vans){
    if(y*1000>=v.y+height||(y+head)*1000<=v.y)continue;
    const t=angle(v),c=Math.cos(t),s=Math.sin(t);
    const dx=x*1000-v.x,dz=z*1000-v.z,u=dx*c-dz*s,w=dx*s+dz*c;
    const a=width+210,b=length+210;
    if(Math.abs(u)<a&&Math.abs(w)<b)return false;
    if(!from)continue;
    const fx=from.x*1000-v.x,fz=from.z*1000-v.z,i=fx*c-fz*s,j=fx*s+fz*c;
    if(Math.abs(i)<a&&Math.abs(j)<b)continue; // allow leaving after physical movement
    if(Math.min(i,u)>=a||Math.max(i,u)<=-a||Math.min(j,w)>=b||Math.max(j,w)<=-b)continue;
    const du=u-i,dw=w-j;
    if(Math.abs(i*dw-j*du)<a*Math.abs(dw)+b*Math.abs(du))return false;
  }
  return true;
}
