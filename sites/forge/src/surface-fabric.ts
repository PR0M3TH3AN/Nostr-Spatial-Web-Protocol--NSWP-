// Linear RGB bytes are a starting colour for the modeller. They go into
// "color" once, leaving corner shading and painted accents intact.
// Array index = surface byte. Zero keeps the character's own finish.
export const figureMaterials = [
  {name:"plain",   rgb:[255,255,255], roughness:.70},
  {name:"light",   rgb:[176, 95, 65], roughness:.56},
  {name:"medium",  rgb:[103, 43, 24], roughness:.55},
  {name:"deep",    rgb:[ 43, 15,  9], roughness:.54},
  {name:"leather", rgb:[ 57, 19,  7], roughness:.48},
  {name:"wool",    rgb:[ 28, 49, 63], roughness:.91},
  {name:"linen",   rgb:[159,134, 91], roughness:.81},
  {name:"fur",     rgb:[ 72, 39, 18], roughness:.86},
] as const;

export const millerSkin=0xc88361;

// Continuous in rest space, including across seams. Hash two planes of
// four corners at a time. All frequencies refer to metres in the bind pose.
export const fibreNoiseGLSL=`
  vec4 fibreHash(vec4 h){
    h=fract(h);
    h*=h+33.33;
    return fract(h*(h+h));
  }
  float fibreNoise(vec3 p){
    vec3 cell=floor(p), w=smoothstep(vec3(0.),vec3(1.),fract(p));
    vec4 h=dot(cell,vec3(.1031,.29267,.42753))+vec4(0.,.1031,.29267,.39577);
    vec4 sheet=mix(fibreHash(h),fibreHash(h+.42753),w.z);
    vec2 row=mix(sheet.xz,sheet.yw,w.x);
    return mix(row.x,row.y,w.y)-.5;
  }
`;
export const fabricGLSL=fibreNoiseGLSL+`
  float threadFade(float metres){return 1.-smoothstep(.65,1.65,metres);}
  // Signed pigment change, polish and grazing sheen in the bind pose.
  vec3 fabric(int id,vec3 p,float pixel){
    float small=1.-smoothstep(.0008,.0025,pixel);
    if(id==4){
      // Fine pores in two directions. Keep wear separate from the hide.
      vec3 grain=vec3(.8*p.x+.6*p.y,.8*p.y-.6*p.x,p.z);
      float relief=fibreNoise(grain*435.)+.45*fibreNoise(p*690.);
      float pore=smoothstep(.15,.48,relief);
      return small*vec3(.018-.14*pore,.035*relief,0.);
    }
    if(id==5){
      float nap=fibreNoise(p*119.);
      float loops=small*fibreNoise(p*347.+nap);
      return vec3(.35*nap+.42*loops,-.03*loops,.21);
    }
    if(id==6){
      float slub=fibreNoise(p*118.);
      vec2 loom=vec2(p.x+.58*p.z,p.y-.76*p.z)*1510.+.52*slub;
      vec2 yarn=cos(loom);
      vec2 ridge=2.*yarn*yarn-1.;
      float weave=dot(ridge,vec2(.12))+.22*yarn.x*yarn.y*(ridge.x-ridge.y);
      return small*vec3(weave,.04*weave,.10);
    }
    // Tufts lean and fan in the direction of growth.
    float tuft=fibreNoise(p*vec3(83.,19.,83.));
    vec2 across=p.xz+vec2(.19,-.13)*p.y+.003*tuft;
    float hair=small*fibreNoise(vec3(across*452.,p.y*62.));
    return vec3(.52*tuft+.61*hair,.04*hair,.28+.21*tuft);
  }
`;
