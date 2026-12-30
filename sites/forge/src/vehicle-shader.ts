import {reflectionGLSL} from "./local-reflection.js";
export const vertex=`
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
out vec3 P,N;
out vec2 st;
void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  P=world.xyz; N=mat3(modelMatrix)*normal; st=uv;
  gl_Position=projectionMatrix*(viewMatrix*world);
}`;
export const fragment=`
precision highp float;
precision highp samplerCube;
uniform mat4 viewMatrix,modelMatrix;
uniform vec3 cameraPosition;
uniform sampler2D baseSheet,detailSheet,finishSheet;
uniform int stage,mode,hour;
uniform float thickness;
uniform bool own;
in vec3 P,N;
in vec2 st;
out vec4 pixel;
`+reflectionGLSL+`
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){
 vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
vec3 sky(vec3 r,float rough){
 vec2 q=r.xz/(abs(r.y)+.075);
 float haze=.54*noise(q*.55)+.29*noise(q*1.68)+.17*noise(q*4.);
 float line=.015+.048*noise(r.xz*22.)+.034*noise(r.xz*104.)+.016*noise(r.xz*401.);
 float branches=noise(r.xz*780.+r.y*397.);
 line+=.031*branches;
 vec3 c=hour==2?vec3(.012,.021,.037):hour==1?mix(vec3(2.3,.95,.48),vec3(.29,.39,.61),sat(r.y*2.)):vec3(.84,.94,1.);
 float blur=.006+.55*rough*rough;
 return mix(vec3(.04,.055,.038)*(.3+2.9*branches+haze)*(hour==2?.04:1.),c*(.46+1.25*haze),smoothstep(line-blur,line+blur,r.y));
}
vec3 encode(vec3 c){return pow(max(c,vec3(0.))/(1.+.72*c),vec3(.45455));}
void main(){
 vec3 eye=cameraPosition-P,v=normalize(eye),n=normalize(N);
 vec3 sun=hour==2?vec3(2.,2.6,3.1)-P:hour==1?vec3(-1.,.21,.47):vec3(.5,1.,.57);
 vec3 L=normalize(sun),H=normalize(L+v);
 vec3 fill=hour==2?vec3(.019,.033,.062):hour==1?vec3(.25,.32,.49):vec3(.55,.64,.72);
 vec3 key=hour==2?vec3(6.,3.,1.25)/(1.+dot(sun,sun)*.39):hour==1?vec3(2.3,1.14,.45):vec3(.91,.88,.8);
 if(stage==7){
   vec4 card=texture(baseSheet,st);
   if(card.a<.45)discard;
   pixel=vec4(card.rgb*sqrt(fill),1.);return;
 }
 if(stage==4){
   vec3 r=-v;
   vec3 haze=fill*.64;
   vec3 distanceSky=mix(sky(r,.04),haze,.57);
   pixel=vec4(encode(distanceSky),1.);return;
 }
 float ao=1.,rough=.7,metal=0.;
 vec3 albedo=vec3(.43,.385,.32);
 if(stage==5){
   if(dot(P.xz,cameraPosition.xz)>dot(P.xz,P.xz))discard;
   float h=st.y*1.28;
   float a=st.x;
   vec2 f=vec2(a*182.,h*14.);
   float foliage=.4*noise(f)+.24*noise(f*3.6)+.23*noise(f*12.)+.13*noise(f*43.);
   float crown=.17+noise(vec2(a*51.,1.))*.52+foliage*.57;
   float trunk=abs(fract(a*107.+noise(f*.19)*.16+noise(vec2(f.x*.45,0.))*.58)-.5);
   if(h>crown||((foliage<.39+.42*max(0.,h-.52)||h<.09+.12*noise(f*.65))&&trunk>.013+.072*(.5-h)))discard;
   float mist=.21+.09*h+.16*noise(f*.51);
   vec3 trees=mix(vec3(.047,.045,.041),vec3(.16,.19,.081)*foliage*foliage,smoothstep(.22,.4,h));
   pixel=vec4(encode(mix(trees,vec3(.48,.56,.63),mist)*fill),1.);return;
 }
 if(stage==6){
   float a=noise(P.xy*85.)*.14+.79;
   float grain=noise(P.xy*vec2(34.,3.));
   albedo=st.x>.5?vec3(.18,.087,.042)*(.61+grain):vec3(.66,.61,.51)*a;
   ao=P.z<-.12?.29:.84;
 }else if(stage==2){
   vec2 t=P.xz;
   float gravel=.33*noise(t*272.)+.41*noise(t*28.)+.51*noise(t*6.)+.28;
   float wet=smoothstep(.66,.91,noise(t*1.2)+.18*gravel);
   albedo=vec3(.095,.081,.06)*gravel*gravel*(1.-.65*wet);
   rough=mix(.87,.087,wet);
   n=normalize(vec3(.085*(noise(t*66.)-.5),1.,.085*(noise(t*78.)-.5)));
   vec2 gap=max(abs(t)-vec2(.72,2.),vec2(0.));
   ao=(.095+.905*smoothstep(.0,.94,length(gap)))*(.63+.37*noise(t*3.));
   ao*=.14+.86*smoothstep(.09,.53,length(abs(t)-vec2(.72,1.33)));
 }else if(stage==3){albedo=st.x<0.?vec3(.46,.19,.04)*abs(st.x):mix(vec3(.037,.061,.018),vec3(.32,.29,.105),st.x*st.x);
 ao=st.y*(.38+.62*smoothstep(.05,.69,length(max(abs(P.xz)-vec2(.79,2.14),vec2(0.)))));}
 else if(stage==1){
   vec4 sheet=texture(detailSheet,st);
   if(st.x>1.5)sheet=vec4(.5,.5,.23+.17*noise(st*43.),.32);
   bool edge=st.x<0.;
   if(sheet.a<.002&&!edge)discard;
   vec3 face=dot(n,v)<0.?-n:n;
   vec3 t=normalize(cross(vec3(0.,1.,0.),n));
   vec3 micro=normalize(face+(t*(sheet.r-.5)+cross(n,t)*(sheet.g-.5))*1.78);
   float cosI=sat(dot(face,v));
   float F=.0426+.9574*pow(1.-cosI,5.);
   float blur=sheet.a;
   vec3 front=localReflection(mat3(viewMatrix)*eye,mat3(viewMatrix)*micro,blur,sky(reflect(-v,micro),blur));
   vec3 ray=refract(-v,face,1./1.52);
   vec3 shift=ray*(thickness/max(.1,abs(dot(ray,face))));
   vec3 backEye=eye-shift;
   vec3 back=localReflection(mat3(viewMatrix)*backEye,mat3(viewMatrix)*face,blur*.66,sky(reflect(-normalize(backEye),face),blur*.66));
   float second=F*(1.-F)*(1.-F)*smoothstep(.001,.004,thickness);
   vec3 reflected=front*F+back*vec3(.81,.94,.86)*second;
   float fracture=sat((sheet.b-sheet.a)*3.);
   vec3 haze=fill*(vec3(.26,.29,.23)*sheet.b+fracture*.61);
   float alpha=sat(.12+F+second+.37*sheet.b+.32*fracture);
   vec3 c=(reflected+haze*.52+key*pow(sat(dot(micro,H)),115.)*(.2+fracture))/alpha;
   if(edge){c=vec3(.05,.33,.21)+front*.44;alpha=.93;}
   pixel=vec4(encode(c),alpha);return;
 }
 else if(mode==0){
   albedo=pow(texture(baseSheet,st).rgb,vec3(2.2));
   vec3 detail=mat3(modelMatrix)*(texture(detailSheet,st).rgb*2.-1.);
   if(dot(detail,detail)>.25)n=normalize(detail);
   vec3 packedValues=texture(finishSheet,st).rgb;
   float grain=hash(floor(P.xy*1420.)+floor(P.z*1437.));
   float scale=sat(1.-length(eye)*.68)*packedValues.r;
   float stain=sat((albedo.r-albedo.b)*9.);
   vec2 micro=P.xy+vec2(P.z,.0);
   float bits=noise(micro*251.)+.49*noise(micro*578.)+.24*grain-.86;
   float pitting=1.61*scale*stain;
   albedo*=max(.08,1.+scale*(grain-.5)*.64+pitting*bits*1.28);
   albedo=mix(albedo,vec3(.27,.095,.033),sat((bits-.28)*3.)*pitting);
   n=normalize(n+vec3(grain-.5,bits,noise(micro*249.)-.5)*pitting*.65);
   rough=clamp(packedValues.r+scale*(grain-.5)*.26,.095,.99);metal=packedValues.g;ao=packedValues.b;
   if(!own){
   // The far wall inside the cargo hold has no exterior lettering.
   if(abs(P.x)>.81&&P.z<.81&&P.z> -2.09&&P.y>1.3&&P.y<2.03&&v.x*P.x<0.){
     albedo=vec3(.092,.081,.063)*(1.+.09*bits);ao*=.44;
   }
   if(abs(P.x)<.815&&abs(P.z)<2.065&&P.y>.69&&P.y<1.98)ao*=.49;
   if(abs(P.x)>.83&&P.y<2.03)ao*=.72+.28*smoothstep(0.,.13,2.03-P.y);
   if(P.z>2.30&&length(vec2(abs(P.x)-.601,P.y-.898))<.102){
     float ridge=sin(P.x*875.);
     float ring=sin(533.*length(vec2(abs(P.x)-.601,P.y-.898)));
     n=normalize(n+vec3(.083*ridge,.017*ring,0.));
     albedo*=1.+.18*ridge+.062*ring;
     rough=.155+.05*grain;
   }
   if(abs(P.z)>2.216&&P.y<1.28&&P.y>.49)ao*=.68+.32*smoothstep(.01,.08,abs(abs(P.x)-.44));
   }
 }
 if(dot(v,n)<0.)n=-n;
 float nl=sat(dot(n,L)),nv=sat(dot(n,v)),nh=sat(dot(n,H));
 float a=rough*rough,k=(rough+1.)*(rough+1.)*.125;
 float d=a*a/pow(max(.00001,nh*nh*(a*a-1.)+1.),2.);
 vec3 f=mix(vec3(.04),albedo,metal);
 vec3 gloss=f+(1.-f)*pow(1.-sat(dot(H,v)),5.);
 vec3 spec=gloss*d/(4.*mix(nv,1.,k)*mix(nl,1.,k));
 vec3 r=reflect(-v,n);
 vec3 env=sky(r,rough);
 vec3 fresnel=f+(max(vec3(1.-rough),f)-f)*pow(1.-nv,5.);
 vec3 c=(albedo*(1.-metal)*(fill*(.68+.32*n.y)+key*nl)+spec*key*nl+env*fresnel*(1.-rough*.93))*ao;
 float fog=1.-exp(-.023*max(0.,length(eye)-10.));
 if(stage==2&&length(P.xz)>5.){
   vec2 q=P.xz;
   float grass=noise(q*23.)*.54+.26*noise(q*3.)+.32*noise(q*.61);
   c=mix(c,fill*vec3(.18,.195,.084)*grass,smoothstep(5.,8.,length(q)+grass*2.));
 }
 c=mix(c,fill*.57,fog);
 pixel=vec4(encode(c),1.);
}`;
