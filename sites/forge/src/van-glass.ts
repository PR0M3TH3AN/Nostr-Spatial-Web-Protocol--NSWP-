import * as T from "three";
import type { LocalReflection } from "./local-reflection.js";

// One view-dependent lookup. Use the current room only, never its crossfade
// partner. Derive dirt from pane coordinates to leave that single slot free.
export function surveyGlass(probe:LocalReflection){
  const {roomCube,roomInverse,roomReady,roomCentre,roomExtent,roomAuto,roomBox,roomHalf,roomTurn,roomOffsetNow}=probe.uniforms;
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,fog:true,
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),roomCube,roomInverse,roomReady,roomCentre,
      roomExtent,roomAuto,roomBox,roomHalf,roomTurn,roomOffsetNow},
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 eye,facet;
      varying vec2 st;
      void main(){
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        eye=-mvPosition.xyz; facet=normalMatrix*normal;
        st=uv;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      uniform samplerCube roomCube;
      uniform mat4 roomInverse;
      uniform vec3 roomCentre,roomExtent,roomBox,roomHalf,roomOffsetNow;
      uniform vec4 roomTurn;
      uniform bool roomReady,roomAuto;
      varying vec3 eye,facet;
      varying vec2 st;
      float hash(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
        a+=dot(a,a.yzx+19.19);
        return fract((a.x+a.y)*a.z);
      }
      vec3 reflected(vec3 ray,float film){
        vec3 sky=mix(vec3(.041,.051,.035),vec3(.47,.6,.69),smoothstep(-.13,.21,ray.y));
        if(!roomReady&&!roomAuto)return sky;
        vec3 world=cameraPosition-(vec4(eye,0.)*viewMatrix).xyz;
        vec3 p=(roomInverse*vec4(world,1.)).xyz-(roomAuto?roomBox:roomCentre);
        vec3 d=mat3(roomInverse)*ray;
        vec3 extent=roomAuto?roomHalf:roomExtent;
        mat2 axes=mat2(roomTurn.x,-roomTurn.y,roomTurn.y,roomTurn.x);
        if(roomAuto){p.xz=axes*p.xz;d.xz=axes*d.xz;}
        vec3 gap=extent-abs(p);
        if(any(lessThan(gap,vec3(0.))))return sky;
        vec3 t=(extent-sign(d)*p)/max(abs(d),vec3(.00001));
        vec3 hit=p+d*min(t.x,min(t.y,t.z));
        if(roomAuto){hit.xz=hit.xz*axes;hit-=roomOffsetNow;}
        return textureLod(roomCube,hit,film*4.).rgb;
      }
      void main(){
        vec2 p=vec2(mod(st.x,.25)/.22,st.y);
        float edge=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
        float arc=distance(p,vec2(.77,-.07));
        float wipe=st.x<.25&&arc>.2&&arc<.94&&p.x<.93?.12+.14*hash(vec2(floor(arc*207.),1.)):1.;
        vec2 grid=p*vec2(79.,54.);
        vec2 bead=fract(grid)-.25-.5*vec2(hash(floor(grid)),hash(floor(grid)+11.));
        float drop=(1.-smoothstep(.09,.17,length(bead)))*step(.71,hash(floor(grid)+.3));
        float trail=hash(vec2(floor(p.x*187.),1.));
        float drying=smoothstep(.55,.88,hash(vec2(floor(p.x*194.),13.)))*(1.-p.y);
        float film=wipe*(.23+.17*trail+.14*hash(floor(p*367.))+.32*exp(-edge*16.))*(1.-drop)*(1.-.65*drying);
        bool cut=st.x>.74, rim=st.x>.49&&!cut;
        if(cut||rim){film=.02;drop=0.;}
        vec3 v=normalize(eye);
        vec3 base=normalize(facet);
        vec3 a=normalize(cross(base,vec3(0.,1.,.01)));
        vec3 n=normalize(base+drop*(bead.x*a+bead.y*cross(a,base))*2.3);
        vec3 ray=(vec4(reflect(-v,n),0.)*viewMatrix).xyz;
        vec3 light=reflected(ray,film);
        float glint=pow(max(0.,dot(ray,normalize(vec3(.38,.68,.49)))),58.);
        float fresnel=pow(1.-min(1.,abs(dot(v,n))),5.);
        vec3 color=mix(light,vec3(.22,.19,.126),.67*film)+glint*(1.-film);
        float alpha=.30+.55*fresnel+.36*film;
        if(cut){
          float side=smoothstep(.03,.62,ray.y);
          color=color*(.5+.7*side)+vec3(.36,.43,.44)*side;
          alpha=.39+.5*side;
        }
        if(rim){color=.63*color+vec3(.028,.116,.075);alpha=.84;}
        gl_FragColor=vec4(color,min(.97,alpha));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  material.forceSinglePass=true;
  return material;
}
