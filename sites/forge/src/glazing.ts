import { paneFilm } from "./pane-film.js";
import { glassOptions, paneReflection } from "./water-glass-options.js";
import { roomStain } from "./room-glass.js";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LocalReflection, reflectionGLSL } from "./local-reflection.js";
import type { Shade } from "./shade.js";
import { panes, glazing, lighting } from "./fx-data.js";

export function finish(probe: LocalReflection, sky: T.Color, g: typeof glazing, l: typeof lighting, metal = false, clock:T.IUniform<number> = { value:0 }) {
  const mode = metal ? -1 : panes.indexOf(g.style);
  const m = new T.ShaderMaterial({
    name: "forge-glazing",
    uniforms: {
      ...probe.uniforms, paneReflection,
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
    #ifdef FG_PANE_DETAIL
    varying vec3 paneRight;
    #endif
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
      #ifdef FG_PANE_DETAIL
        #ifdef USE_INSTANCING
          paneRight=mat3(modelViewMatrix)*axes[0];
        #else
          paneRight=modelViewMatrix[0].xyz;
        #endif
      #endif
      st=uv;
      gl_Position=projectionMatrix*pos;
    }`,
    fragmentShader:
      reflectionGLSL + roomStain +
      `
    varying vec3 vEye,vN;
    varying vec2 st;
    uniform bool paneReflection;
    uniform vec3 base,sky;
    uniform vec4 optics,pattern;
    ${paneFilm}
    float hash(vec2 cell){return fract(sin(dot(cell,vec2(13.16,71.09))+pattern.w)*1743.); }
    void main(){
      vec3 n=normalize(vN),v=normalize(vEye);
      vec3 body=base;
      float rough=optics.z,opacity=optics.x;
      vec2 p=st*pattern.y;
      #ifdef FG_PANE_DETAIL
        paneDetail(st,v,n,body,rough,opacity);
      #endif
      float lead=0.;
      if(pattern.x<0.){
        body*=.28+.72*abs(dot(n,normalize(vec3(.3,.75,.4))));
      }else{
        n.xy+=optics.w*sin(p.yx*5.+pattern.w);
        if(pattern.x>3.5){
          body*=fgPaneColor(p,pattern.z,pattern.w,lead)*2.;
        }else if(pattern.x>2.5)n.x+=sin(p.x*17.)*.28;
        else if(pattern.x>1.5){rough=max(rough,.7);body+=.12*hash(floor(p*54.));}
        else if(pattern.x>.5)body*=.16;
      }
      n=normalize(n);
      // Both sides face the viewer. Keep the projection offset on the
      // observer's side of the wall, even when looking through the back.
      if(pattern.x>=0. && dot(v,n)<0.)n=-n;
      float edge=pow(1.-clamp(abs(dot(v,n)),0.,1.),4.);
      float reflectance=optics.y*(pattern.x<0.?.58:(paneReflection?.20+.76*edge:0.));
      float alpha=pattern.x<0.?1.:mix(opacity,1.,max(lead,reflectance));
      vec3 color=body;
      if(reflectance>0.){
        vec3 env=localReflection(vEye,n,rough,sky*(.35+.65*max(n.y,0.)));
        // Straight-alpha blending already attenuates the transmitted
        // scene. Do not attenuate the reflected image by opacity again.
        float weight=pattern.x<0.?reflectance:reflectance/max(alpha,.0001);
        color=mix(body,env*(pattern.x<0.?base*1.6:vec3(1.)),weight);
      }
      gl_FragColor=vec4(mix(color,vec3(.016),lead),alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  if (!metal) glassOptions(m,clock);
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
  shade.programs.own(m, "rooms", "probes");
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
         // Not a flashlight's (flashlight-shader.ts): that one is worked out like any other light.
         if (spotLights[0].decay >= 0.) {
         vec3 toLamp = spotLights[0].position - geometryPosition;
         float reach = max(.001, spotLights[0].distance);
         float d2 = dot(toLamp, toLamp);
         float soft = max(0., 1. - d2 / (reach*reach));
         fill += diffuse * spotLights[0].color * (.12 * soft*soft / (d2 + .2*reach*reach));
         }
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
