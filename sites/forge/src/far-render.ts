import type { WebGLProgramParametersWithUniforms, Vector2 } from "three";

// Everything here runs only on a snapshot explicitly marked fit. horizon is measured
// in a 64 m destination frame, after yaw, independent of table zoom and camera pose.
export function fitShader(shader: WebGLProgramParametersWithUniforms, turn: Vector2) {
  shader.uniforms.farTurn = { value: turn };
  shader.vertexShader =
    "varying vec2 horizon; uniform vec3 skyOrigin; uniform float originHeight; uniform vec2 farTurn;\n" +
    shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vec2 pFar = (position.xz - skyOrigin.xy) * skyOrigin.z;
      horizon = mat2(farTurn.x,-farTurn.y,farTurn.y,farTurn.x) * pFar;
      float edgeFar = max(abs(horizon.x),abs(horizon.y));
      float apron = 1.0 - smoothstep(32.,64.,edgeFar);
      transformed.y -= apron * (max(0.,position.y-originHeight) + 10./skyOrigin.z);
    `).replace("#include <project_vertex>", `#include <project_vertex>
      // Keep each eye's real X,Y,W and all lighting distances. Past ~95% of
      // its far plane, continue monotonically towards depth 1 from below.
      // P[3][2] is negative (about -2 * near) for a perspective eye.
      if(projectionMatrix[2][3] < 0. && gl_Position.w > 0.) {
        gl_Position.z = min(gl_Position.z, gl_Position.w + .05 * projectionMatrix[3][2]);
      }
    `);
  shader.fragmentShader =
    "varying vec2 horizon; uniform vec3 haze;\n" +
    shader.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      if(max(abs(horizon.x),abs(horizon.y)) < 32.) discard;
    `).replace("#include <opaque_fragment>", `
      outgoingLight=mix(outgoingLight,haze,0.16+0.60*smoothstep(50.,320.,length(horizon)));
      #include <opaque_fragment>`);
}
