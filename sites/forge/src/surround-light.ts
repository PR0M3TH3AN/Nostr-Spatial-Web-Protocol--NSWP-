import {patchProjection} from "./mirror-light.js";

const outside=`
 uniform mat4 bankInverse;
 uniform vec3 bankLow,bankHigh,bankEye,bankSky;
 uniform vec4 bankFromA;
 uniform float bankFade;
 uniform bool bankOpen;
 uniform bool bankSmall;
 // A dressed finish can blend with the wall beneath it. Both lobes see
 // the same outdoor radiance, without fetching another cube texel.
 vec4 bankSample=vec4(0.,0.,0.,-1.);
 vec3 outsideReflection(samplerCube photoMap,vec3 p,vec3 ray,float rough,vec3 sky){
   vec3 offset=p-bankEye;
   float dist2=dot(offset,offset);
   if(dist2>900.)return sky;
   vec3 lookup=ray;
   // A material gets one filtered read. Intersect the nearby walls,
   // canopy or ground before it, using the bounds fitted at capture.
   if(!bankSmall && dist2<144.){
     vec3 side=step(vec3(0.),ray);
     vec3 t=(mix(bankLow,bankHigh,side)-p)*(side*2.-1.)/max(abs(ray),vec3(.0001));
     float travel=min(t.x,min(t.y,t.z));
     if(travel>.01){
       vec3 target=p+ray*travel-bankFromA.xyz;
       lookup=mix(target,ray*travel,smoothstep(64.,144.,dist2));
     }
   }
   // Keep the angular blur of the finish as capture size changes.
   float extra=log2(float(textureSize(photoMap,0).x)/128.);
   float lod=rough*rough*11.+extra*smoothstep(.03,.24,rough);
   if(bankSample.a<0.)bankSample=textureLod(photoMap,lookup,lod);
   vec4 photo=bankSample;
   float cover=1.-smoothstep(400.,900.,dist2);
   return sky+(photo.rgb*.86-sky*photo.a)*cover*bankFade*(1.-smoothstep(.49,.60,rough));
 }
`;

// The ground has one slot left. Its finish and the rain above it use
// one binding, selected by the room containing the viewer.
const ground=outside+patchProjection+`
 vec3 localReflection(vec3 eyeVec,vec3 norm,float rough,vec3 sky,vec3 fallback){
   if(rainFrom.w<=0.||rough>=.60)return sky;
   vec3 eyeWorld=cameraPosition-(vec4(eyeVec,0.)*viewMatrix).xyz;
   vec3 dir=(vec4(reflect(-normalize(eyeVec),norm),0.)*viewMatrix).xyz;
   vec3 p=(bankInverse*vec4(eyeWorld,1.)).xyz;
   vec3 ray=normalize(mat3(bankInverse)*dir);
   if(rainHalf.y>0.)return patchRoom(rainBank,p,ray,sky,rough*6.);
   return bankOpen?outsideReflection(rainBank,p,ray,rough,sky):sky;
 }
 vec3 localReflection(vec3 eyeVec,vec3 norm,float rough,vec3 sky){
   return localReflection(eyeVec,norm,rough,sky,sky);
 }`;
// Existing room projection stays authoritative inside. At the threshold
// use the outdoor sample as the room's fallback instead of plain sky.
// The rain film and a shiny finish on the same shader share a sampler.
export function surfaceShader(auto:boolean,roomProjection:string){
  if(!auto)return ground;
  return `
 #ifndef FG_WET_SURROUND
 uniform samplerCube roomCube,bankA;
 #endif
 ${roomProjection}
 uniform mat4 roomInverse;
 uniform vec3 roomCentre,roomExtent;
 uniform bool roomReady;
 ${outside}
 vec3 localReflection(vec3 eyeVec,vec3 norm,float rough,vec3 sky,vec3 fallback){
   bool outsideOn=bankOpen && rough<.60;
   bool insideOn=roomReady || roomAuto;
   if(!insideOn&&!outsideOn)return sky;
   vec3 eyeWorld=cameraPosition-(vec4(eyeVec,0.)*viewMatrix).xyz;
   vec3 dir=(vec4(reflect(-normalize(eyeVec),norm),0.)*viewMatrix).xyz;
   // The outdoor sheet has no room projection or doorway blend.
   if(!insideOn)return outsideReflection(bankA,(bankInverse*vec4(eyeWorld,1.)).xyz,
     normalize(mat3(bankInverse)*dir),rough,sky);
   vec3 p=(roomInverse*vec4(eyeWorld,1.)).xyz;
   vec3 ray=mat3(roomInverse)*dir;
   float edge=-1.;
   if(roomAuto){
     vec3 d=p-roomBox;
     d.xz=mat2(roomTurn.x,-roomTurn.y,roomTurn.y,roomTurn.x)*d.xz;
     vec3 gap=roomHalf-abs(d);
     edge=min(gap.y,min(gap.x,gap.z));
   }else if(roomReady){
     vec3 gap=roomExtent-abs(p-roomCentre);
     edge=min(gap.y,min(gap.x,gap.z));
   }
   if(outsideOn && edge<.14){
     vec3 at=(bankInverse*vec4(eyeWorld,1.)).xyz;
     sky=outsideReflection(bankA,at,normalize(mat3(bankInverse)*dir),rough,sky);
   }
   if(roomAuto)return roomSample(p,ray,clamp(rough,0.,1.)*6.,sky,fallback);
   if(!roomReady || edge<=-.14)return sky;
   vec3 offset=clamp(p-roomCentre,-roomExtent,roomExtent);
   vec3 extent=(roomExtent-sign(ray)*offset)/max(abs(ray),vec3(.00001));
   vec3 hit=offset+ray*min(extent.x,min(extent.y,extent.z));
   return mix(sky,textureLod(roomCube,hit,clamp(rough*5.,0.,5.)).rgb,smoothstep(-.14,.14,edge));
 }
 vec3 localReflection(vec3 eyeVec,vec3 norm,float rough,vec3 sky){
   return localReflection(eyeVec,norm,rough,sky,sky);
 }`;
}
