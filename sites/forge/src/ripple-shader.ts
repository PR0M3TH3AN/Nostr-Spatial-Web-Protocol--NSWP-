declare const __waterRipples:boolean;
export const rippleBuild=typeof __waterRipples!=="undefined"&&__waterRipples;
export const limit=12;

// RG16F holds the last two heights in metres. Backtrace both along
// the same current, so transport by itself cannot create a velocity.
export const rippleStep=`
uniform sampler2D history,bedMap,roof;
uniform vec3 bedArea;
uniform vec4 grid,hits[${limit}]; // lower corner, cell size, resolution
uniform vec2 shift,shower,roofCenter;
uniform int count;
vec4 bed(vec2 at){
  return textureLod(bedMap,(at-bedArea.xy)/bedArea.z,0.)*255.;
}
bool wet(vec4 b){return b.z+b.w>.5;}
vec2 prior(vec2 q){
  if(any(lessThan(q,vec2(.5)))||any(greaterThan(q,vec2(grid.w-.5))))return vec2(0.);
  return textureLod(history,q/grid.w,0.).rg;
}
float neighbor(vec2 p,vec2 q,vec2 d,float h){
  return wet(bed(p+d*grid.z))?prior(q+d).x:h;
}
float drop(vec2 p,float level){
  // One independent throw per square metre and fixed step. Leave
  // room for a whole drop inside its square to avoid clipped edges.
  vec2 key=floor(p);
  vec3 h=fract(vec3(key,shower.y)*vec3(.1031,.103,.0973));
  h+=dot(h,h.yxz+33.33);
  vec3 seed=fract((h.xxy+h.yzz)*h.zyx);
  if(seed.z>min(.68,shower.x)*.19)return 0.;
  vec2 site=key+.14+.72*seed.xy;
  vec2 r=(site-p)/max(.108,grid.z*1.12);
  float k=max(0.,1.-dot(r,r));
  if(k<=0.)return 0.;
  vec2 uv=.5+(site-roofCenter)*vec2(1.,-1.)/32.;
  if(all(lessThan(abs(uv-.5),vec2(.5)))){
    vec2 rg=textureLod(roof,uv,0.).rg;
    float y=512.-dot(rg,vec2(256.,1.))*(768.*255./65535.);
    if(y>level+.12)return 0.;
  }
  return k*k*.004;
}
void main(){
  vec2 cell=gl_FragCoord.xy,p=grid.xy+cell*grid.z;
  vec4 b=bed(p);
  if(!wet(b)){gl_FragColor=vec4(0.);return;}
  vec2 q=cell+shift;
  vec2 h=vec2(0.);
  if(all(greaterThan(q,vec2(0.))) && all(lessThan(q,vec2(grid.w)))){
    vec2 back=(b.xy-128.)/(64.*60.*grid.z);
    if(wet(bed(p-back*grid.z)))q-=back;
    h=prior(q);
    float lap=neighbor(p,q,vec2(1.,0.),h.x)+neighbor(p,q,vec2(-1.,0.),h.x)
             +neighbor(p,q,vec2(0.,1.),h.x)+neighbor(p,q,vec2(0.,-1.),h.x)-4.*h.x;
    float c=1.8/(60.*grid.z);
    float edge=min(min(cell.x,cell.y),grid.w-max(cell.x,cell.y));
    float drag=mix(.56,.972,smoothstep(0.,9.,edge));
    h=vec2(h.x+drag*(h.x-h.y)+lap*c*c,h.x);
  }
  float pulse=0.;
  for(int i=0;i<${limit};i++){
    if(i>=count)break;
    vec2 d=(hits[i].xy-p)/max(hits[i].z,grid.z*1.25);
    float shape=max(0.,1.-dot(d,d));
    pulse+=hits[i].w*shape*shape;
  }
  if(shower.x>0.)pulse+=drop(p,(dot(b.zw,vec2(256.,1.))-32768.)*.01);
  gl_FragColor=vec4(clamp(h+pulse,vec2(-.08),vec2(.08)),0.,1.);
}
`;

export const ripplePars=rippleBuild?`
uniform sampler2D rippleMap;
uniform vec4 rippleArea; // centre in recipe metres, width, texel size
uniform vec2 rippleRain;
vec3 rippleNormal(vec2 at,float pixels){
  vec2 tilt=vec2(0.);
  float foam=0.,weight=0.;
  if(rippleArea.z>0.){
    vec2 d=(at-rippleArea.xy)/rippleArea.z;
    weight=1.-smoothstep(.3125,.5,length(d));
    if(weight>0.){
      vec2 uv=d+.5;
      vec2 dx=vec2(rippleArea.w/rippleArea.z,0.);
      vec2 slope=vec2(textureLod(rippleMap,uv-dx,0.).r-textureLod(rippleMap,uv+dx,0.).r,
                      textureLod(rippleMap,uv-dx.yx,0.).r-textureLod(rippleMap,uv+dx.yx,0.).r);
      tilt=slope*(weight*.5/rippleArea.w);
      foam=smoothstep(.105,.28,length(tilt))*.32;
    }
  }
  float rate=rippleRain.y;
  float paint=rate-weight*min(.68,rate);
  if(paint>.001 && pixels<.026)
    tilt+=rainRings(at*3.1,rippleRain.x,rate,0.).xy*(.035*paint*(1.-smoothstep(.006,.026,pixels)));
  return vec3(tilt,foam);
}
`:"";

