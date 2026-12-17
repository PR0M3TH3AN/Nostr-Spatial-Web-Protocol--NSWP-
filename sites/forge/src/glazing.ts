import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LocalReflection, reflectionGLSL } from "./local-reflection.js";
import type { Shade } from "./shade.js";
import { panes, glazing, lighting } from "./fx-data.js";

export function finish(probe: LocalReflection, sky: T.Color, g: typeof glazing, l: typeof lighting, metal = false) {
  const mode = metal ? -1 : panes.indexOf(g.style);
  const m = new T.ShaderMaterial({
    uniforms: {
      ...probe.uniforms,
      sky: { value: sky },
      base: { value: new T.Color(metal ? l.brass : g.tint) },
      optics: {
        value: new T.Vector4(
          g.opacity / 100,
          metal ? l.shine / 100 : g.rim / 100,
          metal ? 0.22 : g.rough / 100,
          g.ripple * 0.001,
        ),
      },
      pattern: { value: new T.Vector4(mode, g.scale, g.lead * 0.01, g.seed) },
    },
    transparent: !metal,
    depthWrite: metal,
    side: metal ? T.FrontSide : T.DoubleSide,
    vertexShader: `
    varying vec3 vEye,vN;
    varying vec2 st;
    void main(){
      vec4 local=vec4(position,1.);
      vec3 surfaceNormal=normal;
      #ifdef USE_INSTANCING
        local=instanceMatrix*local;
        mat3 axes=mat3(instanceMatrix);
        surfaceNormal=axes*(normal/vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])));
      #endif
      vec4 pos=modelViewMatrix*local;
      vEye=-pos.xyz;
      vN=normalMatrix*surfaceNormal;
      st=uv;
      gl_Position=projectionMatrix*pos;
    }`,
    fragmentShader:
      reflectionGLSL +
      `
    varying vec3 vEye,vN;
    varying vec2 st;
    uniform vec3 base,sky;
    uniform vec4 optics,pattern;
    float hash(vec2 cell){return fract(sin(dot(cell,vec2(13.16,71.09))+pattern.w)*1743.); }
    void main(){
      vec3 n=normalize(vN),v=normalize(vEye);
      vec3 body=base;
      float rough=optics.z,opacity=optics.x;
      vec2 p=st*pattern.y;
      float lead=0.;
      if(pattern.x<0.){
        body*=.28+.72*abs(dot(n,normalize(vec3(.3,.75,.4))));
      }else{
        n.xy+=optics.w*sin(p.yx*5.+pattern.w);
        if(pattern.x>3.5){
          vec2 a=vec2(p.x+p.y,p.y-p.x);
          vec2 f=abs(fract(a)-.5);
          lead=smoothstep(.5-pattern.z-.015,.5-pattern.z,max(f.x,f.y));
          float h=hash(floor(a));
          vec3 color=h<.3?vec3(.02,.45,.63):h<.65?vec3(.95,.28,.035):h<.85?vec3(.65,.045,.08):vec3(.48,.82,.76);
          body*=color*2.;
        }else if(pattern.x>2.5)n.x+=sin(p.x*17.)*.28;
        else if(pattern.x>1.5){rough=max(rough,.7);body+=.12*hash(floor(p*54.));}
        else if(pattern.x>.5)body*=.16;
      }
      n=normalize(n);
      float edge=pow(1.-clamp(abs(dot(v,n)),0.,1.),4.);
      float reflectance=optics.y*(pattern.x<0.?.58:.1+.86*edge);
      vec3 env=localReflection(vEye,n,rough,sky*(.35+.65*max(n.y,0.)));
      vec3 color=mix(body,env*(pattern.x<0.?base*1.6:vec3(1.)),reflectance);
      gl_FragColor=vec4(mix(color,vec3(.016),lead),pattern.x<0.?1.:mix(opacity,1.,max(lead,reflectance)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  m.forceSinglePass = true;
  return m;
}
// Share Three's existing light list, shadow map and local reflection. Only
// brass needs a specular lobe. No point-light shadow faces or extra passes.
export function wheelMaterial(probe: LocalReflection, shade: Shade, l: typeof lighting, fixture?: T.Matrix4) {
  const polish = l.shine / 100;
  const m = new T.MeshPhongMaterial({
    color: l.brass,
    specular: new T.Color(l.brass).lerp(new T.Color(0xffffff), 0.24).multiplyScalar(0.47 * polish),
    shininess: 12 + 38 * polish,
  });
  m.onBeforeCompile = (shader) => {
    shade.bind(shader, fixture);
    Object.assign(shader.uniforms, probe.uniforms, { polish: { value: polish } });
    shader.fragmentShader = reflectionGLSL + "uniform float polish;\n" + shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
       // A polished control picks up broad reflected light even outside
       // the lamp cone. Sample existing light inputs only. No emissive floor.
       vec3 fill = reflectedLight.indirectDiffuse * (.18 + .22*polish);
       #if NUM_SPOT_LIGHTS > 0
         vec3 toLamp = spotLights[0].position - geometryPosition;
         float reach = max(.001, spotLights[0].distance);
         float d2 = dot(toLamp, toLamp);
         float soft = max(0., 1. - d2 / (reach*reach));
         fill += diffuse * spotLights[0].color * (.12 * soft*soft / (d2 + .2*reach*reach));
       #endif
       vec3 outgoingFill = fill * (1.-daylight) * mix(.44,1.,openness);`,
    ).replace(
      "#include <opaque_fragment>",
      `// The probe is static. Keep live fire highlights when it is dark.
       float rim = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
       vec3 env = localReflection(vViewPosition, normal, .42 - .23*polish, vec3(0.));
       outgoingLight += outgoingFill + env * diffuse * openness * polish * (.42 + .62*rim*rim);
       #include <opaque_fragment>`,
    );
  };
  return m;
}

export function wheel() {
  const parts: T.BufferGeometry[] = [
    new T.TorusGeometry(0.42, 0.05, 6, 24),
    new T.CylinderGeometry(0.108, 0.108, 0.22, 12).rotateX(Math.PI / 2),
  ];
  for (let i = 0; i < 3; i++) parts.push(new T.BoxGeometry(0.8, 0.052, 0.055).rotateZ((i * Math.PI) / 3));
  const geo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return geo;
}
