import * as T from "three";
import { reflectionGLSL, type LocalReflection } from "./local-reflection.js";

/** One narrow wisp that bends the room's own picture above something hot. No copy of the frame is made. */
export function shimmer(probe: LocalReflection, clock: { value: number }, gain: { value: number }) {
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { ...probe.uniforms, clock, shimmerGain: gain },
    vertexShader: `varying vec3 eyeFX;varying vec2 st;
    void main(){vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
    p.xy+=position.xy*length(modelViewMatrix[0].xyz);eyeFX=-p.xyz;st=uv;gl_Position=projectionMatrix*p;}`,
    fragmentShader: reflectionGLSL + `
    varying vec3 eyeFX;varying vec2 st;uniform float clock,shimmerGain;
    void main(){
     vec3 ray=-normalize(eyeFX);
     ray.x+=.025*sin(32.*st.y-7.*clock+sin(st.x*12.));
     vec3 c=vec3(.96,.69,.35);
     vec3 bend=localReflection(-ray*length(eyeFX),vec3(0.),0.,c);
     float mask=1.-smoothstep(.0,.25,dot(st-.5,st-.5));
     gl_FragColor=vec4(bend,shimmerGain*mask*((roomReady||roomAuto)?.21:.03));
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`,
  });
  m.forceSinglePass = true;
  const plane = new T.Mesh(new T.PlaneGeometry(0.65, 1.25), m);
  plane.name = "forge-heat";
  return plane;
}
