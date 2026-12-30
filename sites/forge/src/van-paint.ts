// A 128-pixel repeating patch in the bottom margin of the SAME paint sheet.
// Match the texture footprint to millimeters, independent of the panel charts.
// One extra lookup only at arm's length. No extra sampler or uniform.
export const grainGLSL=`
  void vanSurface(vec3 p, float distanceToEye, inout vec4 base, inout vec3 n){
    if(distanceToEye>3.6)return;
    float weight=1.-smoothstep(1.4,3.6,distanceToEye);
    vec2 q=vec2(p.x+.79*p.z,p.y+.29*p.z-.14*p.x)*5.8;
    vec4 grain=textureLod(baseSheet,(vec2(8.,1912.)+128.*fract(q))/2048.,clamp(log2(max(.001,distanceToEye*1.05)),0.,3.));
    float rough=base.a;
    float oxide=smoothstep(.002,.058,base.r-base.g)*smoothstep(.52,.84,rough);
    float blister=smoothstep(.12,.81,oxide)*(1.-smoothstep(.82,.98,oxide));
    float flake=smoothstep(.42,.58,grain.a+.4*(oxide-.53));
    float chip=blister*(flake-.5);
    float tooth=grain.b-.5;
    float porous=weight*smoothstep(.19,.68,rough);
    base.rgb*=1.+porous*((grain.a-.5)*.42+tooth*(.49+oxide*.81));
    base.rgb=mix(base.rgb,vec3(.26,.074,.018),porous*max(0.,chip)*.82);
    base.rgb*=1.+porous*min(0.,chip)*1.17;
    vec2 slope=grain.rg-.5;
    vec3 shift=mat3(viewMatrix)*mat3(modelMatrix)*vec3(slope.x,slope.y,.79*slope.x+.29*slope.y);
    n=normalize(n+shift*porous*(.14+.63*oxide+abs(chip)*.51));
  }`;
