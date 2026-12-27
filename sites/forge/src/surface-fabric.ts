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

// Continuous in rest space, including across seams. Hash two planes of
// four corners at a time. All frequencies refer to metres in the bind pose.
export const fabricGLSL=`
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
  // Signed pigment change, polish and grazing sheen. Fade threads before
  // the projected pitch crosses two pixels. Broad wear can remain longer.
  vec3 fabric(int id,vec3 p,float pixel){
    float small=1.-smoothstep(.0008,.0025,pixel);
    if(id==4){
      float hide=fibreNoise(p*31.);
      float scuff=smoothstep(.09,.38,hide);
      float pebble=fibreNoise(p*285.+hide);
      float crease=small*(1.-smoothstep(.01,.067,abs(pebble)));
      return vec3(.25*hide+.38*scuff+.29*small*pebble-.15*crease,.14*scuff+.09*small*pebble-.07*crease,0.);
    }
    if(id==5){
      float nap=fibreNoise(p*119.);
      float loops=small*fibreNoise(p*347.+nap);
      return vec3(.35*nap+.42*loops,-.03*loops,.21);
    }
    if(id==6){
      float slub=fibreNoise(p*vec3(127.,28.,117.));
      vec2 loom=vec2(p.x+.58*p.z,p.y-.76*p.z)*1510.+.52*slub;
      vec2 yarn=cos(loom);
      vec2 ridge=2.*yarn*yarn-1.;
      float weave=dot(ridge,vec2(.12))+.22*yarn.x*yarn.y*(ridge.x-ridge.y);
      return vec3(.18*slub+weave*small,.04*weave*small,.10);
    }
    // Tufts lean and fan in the direction of growth.
    float tuft=fibreNoise(p*vec3(83.,19.,83.));
    vec2 across=p.xz+vec2(.19,-.13)*p.y+.003*tuft;
    float hair=small*fibreNoise(vec3(across*452.,p.y*62.));
    return vec3(.52*tuft+.61*hair,.04*hair,.28+.21*tuft);
  }
`;
