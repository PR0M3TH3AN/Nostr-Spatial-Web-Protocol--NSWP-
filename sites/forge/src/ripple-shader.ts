declare const __waterRipples:boolean;
export const rippleBuild=typeof __waterRipples!=="undefined"&&__waterRipples;
export const limit=12;
// The step between two cells of still water, and of a stream on its way
// down, in cm. A higher one is a fall, or another water.
export const rippleSteps={still:3,stream:25};

const roofGLSL=`
// The highest thing over a place, from the rain's own look from above.
bool roofed(sampler2D map,vec2 center,vec3 at){
  vec2 uv=.5+(at.xz-center)*vec2(1.,-1.)/32.;
  if(any(greaterThanEqual(abs(uv-.5),vec2(.5))))return false;
  float y=512.-dot(textureLod(map,uv,0.).rg,vec2(256.,1.))*(768.*255./65535.);
  return y>at.y+.12;
}`;

// RG16F holds the last two heights in metres. Backtrace both along
// the same current, so transport by itself cannot create a velocity.
export const rippleStep=`
uniform sampler2D history,bedMap,roof;
uniform vec3 bedArea;
uniform vec4 grid,hits[${limit}]; // lower corner, cell size, resolution
uniform vec2 shift,shower,roofCenter;
uniform int count;
uniform float hold;
${roofGLSL}
vec4 bed(vec2 at){
  return textureLod(bedMap,(at-bedArea.xy)/bedArea.z,0.)*255.;
}
bool wet(vec4 b){return b.z+b.w>.5;}
bool still(vec4 b){return all(lessThan(abs(b.xy-128.),vec2(.5)));}
// One water: both wet, and no fall or step between them.
bool joined(vec4 a,vec4 b){
  float rise=abs(dot(a.zw-b.zw,vec2(256.,1.)));
  return wet(a)&&wet(b)&&rise<(still(a)&&still(b)?${rippleSteps.still}.5:${rippleSteps.stream}.5);
}
// Whether water runs straight from one place to the other. Visit each
// quarter-metre cell in between. Nothing here reaches further than .8 m.
bool open(vec2 from,vec2 to){
  vec2 a=(from-bedArea.xy)*4.,b=(to-bedArea.xy)*4.;
  vec2 at=floor(a),way=sign(b-a),each=1./max(abs(b-a),vec2(1e-9));
  vec2 next=each*mix(a-at,at+1.-a,step(0.,way));
  vec2 left=abs(floor(b)-at);
  vec4 here=bed(bedArea.xy+(at+.5)*.25);
  for(int i=0;i<10;i++){
    if(left.x+left.y<.5)break;
    vec2 go=left.y<.5||(left.x>.5&&next.x<next.y)?vec2(1.,0.):vec2(0.,1.);
    at+=go*way;next+=go*each;left-=go;
    vec4 there=bed(bedArea.xy+(at+.5)*.25);
    if(!joined(here,there))return false;
    here=there;
  }
  return wet(here);
}
vec2 prior(vec2 q){
  if(any(lessThan(q,vec2(.5)))||any(greaterThan(q,vec2(grid.w-.5))))return vec2(0.);
  return textureLod(history,q/grid.w,0.).rg;
}
vec2 neighbor(bool on,vec2 q,vec2 h){return on?prior(q):h;}
float drop(vec2 p,float level){
  // One independent throw per square metre and fixed step. Leave
  // room for a whole drop inside its square to avoid clipped edges.
  vec2 key=floor(p);
  vec3 h=fract(vec3(key,shower.y)*vec3(.1031,.103,.0973));
  h+=dot(h,h.yxz+33.33);
  vec3 seed=fract((h.xxy+h.yzz)*h.zyx);
  if(seed.z>min(.68,shower.x)*.13)return 0.;
  vec2 site=key+.14+.72*seed.xy;
  vec2 r=(site-p)/max(.108,grid.z*1.12);
  float k=max(0.,1.-dot(r,r));
  if(k<=0.)return 0.;
  if(roofed(roof,roofCenter,vec3(site.x,level,site.y))||!open(site,p))return 0.;
  return k*k*.004;
}
void main(){
  vec2 cell=gl_FragCoord.xy,p=grid.xy+cell*grid.z;
  vec4 b=bed(p);
  if(!wet(b)){gl_FragColor=vec4(0.);return;}
  vec2 q=cell+shift;
  vec2 h=vec2(0.);
  if(all(greaterThan(q,vec2(0.))) && all(lessThan(q,vec2(grid.w)))){
    // Zero is a stream held back beside a step.
    vec2 back=b.x+b.y<.5?vec2(0.):(b.xy-128.)/(64.*60.*grid.z);
    if(wet(bed(p-back*grid.z)))q-=back;
    h=prior(q);
    // All eight around it: with four of them a ring is a square with round
    // corners. A corner counts only where the water goes around on both sides.
    const vec3 d=vec3(1.,0.,-1.);
    bool right=joined(b,bed(p+d.xy*grid.z)),left=joined(b,bed(p+d.zy*grid.z)),
         down=joined(b,bed(p+d.yx*grid.z)),up=joined(b,bed(p+d.yz*grid.z));
    vec2 lap=(4.*(neighbor(right,q+d.xy,h)+neighbor(left,q+d.zy,h)+neighbor(down,q+d.yx,h)+neighbor(up,q+d.yz,h))
      +neighbor(right&&down&&joined(b,bed(p+d.xx*grid.z)),q+d.xx,h)+neighbor(left&&down&&joined(b,bed(p+d.zx*grid.z)),q+d.zx,h)
      +neighbor(right&&up&&joined(b,bed(p+d.xz*grid.z)),q+d.xz,h)+neighbor(left&&up&&joined(b,bed(p+d.zz*grid.z)),q+d.zz,h)-20.*h)/6.;
    // A metre a second, so that a ring can be followed with the eye.
    float c=1./(60.*grid.z);
    float edge=min(min(cell.x,cell.y),grid.w-max(cell.x,cell.y));
    float drag=mix(.56,hold,smoothstep(0.,9.,edge));
    // What is as small as a cell dies down first, or it stays as crumbs.
    h=vec2(h.x+drag*(h.x-h.y)+lap.x*c*c+.006*(lap.x-lap.y),h.x);
  }
  float pulse=0.;
  for(int i=0;i<${limit};i++){
    if(i>=count)break;
    vec2 d=(hits[i].xy-p)/max(hits[i].z,grid.z*1.25);
    float shape=max(0.,1.-dot(d,d));
    if(shape>0.&&open(hits[i].xy,p))pulse+=hits[i].w*shape*shape;
  }
  if(shower.x>0.)pulse+=drop(p,(dot(b.zw,vec2(256.,1.))-32768.)*.01);
  gl_FragColor=vec4(clamp(h+pulse,vec2(-.12),vec2(.12)),0.,1.);
}
`;

export const ripplePars=rippleBuild?`
uniform sampler2D rippleMap;
uniform vec4 rippleArea; // centre in recipe metres, width, texel size
uniform vec2 rippleRain;
uniform sampler2D rippleRoof;
uniform vec3 rippleCover; // its center, and whether there is one
${roofGLSL}
// How the waves over a place bend the light on its way down: by their slope, and by how strongly they are curved.
vec3 rippleBend(vec2 at){
  if(rippleArea.z<=0.)return vec3(0.);
  vec2 d=(at-rippleArea.xy)/rippleArea.z;
  float weight=1.-smoothstep(.3125,.5,length(d));
  if(weight<=0.)return vec3(0.);
  vec2 uv=d+.5,dx=vec2(rippleArea.w/rippleArea.z,0.);
  vec4 h=vec4(textureLod(rippleMap,uv-dx,0.).r,textureLod(rippleMap,uv+dx,0.).r,
              textureLod(rippleMap,uv-dx.yx,0.).r,textureLod(rippleMap,uv+dx.yx,0.).r);
  return vec3((h.xz-h.yw)*.5,(dot(h,vec4(1.))-4.*textureLod(rippleMap,uv,0.).r)/rippleArea.w)*(weight/rippleArea.w);
}
// The slope, the foam, and how strongly it is curved: above 0 under a crest, below in a hollow.
vec4 rippleNormal(vec3 p,float pixels){
  vec2 at=p.xz;
  vec2 tilt=vec2(0.);
  float foam=0.,weight=0.,crest=0.;
  if(rippleArea.z>0.){
    vec2 d=(at-rippleArea.xy)/rippleArea.z;
    weight=1.-smoothstep(.3125,.5,length(d));
    if(weight>0.){
      vec2 uv=d+.5;
      vec2 dx=vec2(rippleArea.w/rippleArea.z,0.);
      vec4 h=vec4(textureLod(rippleMap,uv-dx,0.).r,textureLod(rippleMap,uv+dx,0.).r,
                  textureLod(rippleMap,uv-dx.yx,0.).r,textureLod(rippleMap,uv+dx.yx,0.).r);
      tilt=(h.xz-h.yw)*(weight*.5/rippleArea.w);
      crest=clamp((4.*textureLod(rippleMap,uv,0.).r-dot(h,vec4(1.)))*weight/(rippleArea.w*rippleArea.w),-2.,2.);
      foam=smoothstep(.3,.7,length(tilt))*.32;
    }
  }
  float rate=rippleRain.y;
  // The youngest rings, too fine for the map. Beyond it they are all there is.
  // Two layers, turned and sized differently, leave no rows to see.
  float paint=min(rate*6.,.35+.65*rate)*(1.-.4*weight)*(1.-smoothstep(.012,.045,pixels));
  if(paint>.001 && (rippleCover.z<.5 || !roofed(rippleRoof,rippleCover.xy,p))){
    vec2 other=vec2(at.x*.8+at.y*.6,at.y*.8-at.x*.6);
    vec2 more=rainRings(other*2.2,rippleRain.x,rate,5.).xy;
    tilt+=(rainRings(at*1.6,rippleRain.x,rate,0.).xy+vec2(more.x*.8-more.y*.6,more.y*.8+more.x*.6))*(.5*paint);
  }
  return vec4(tilt,foam,crest);
}
`:"";
