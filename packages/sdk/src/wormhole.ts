import * as THREE from "three";

// A single triangle per view. Reconstruct the ray from *that eye's* projection. The opening is at a
// common point in the world, so the two eyes see the same arch, even with asymmetric XR frusta.
const vertexShader = `
  varying vec3 ray;
  void main(){
    vec4 nearPoint = inverse(projectionMatrix) * vec4(position.xy, -1., 1.);
    ray = nearPoint.xyz * mat3(viewMatrix);
    gl_Position = vec4(position.xy, 0., 1.);
  }`;
const fragmentShader = `
  varying vec3 ray;
  uniform vec3 front, origin;
  uniform float opening, phase, moving;
  void main(){
    vec3 v = normalize(ray);
    vec3 right = vec3(-front.z, 0., front.x);
    float along = dot(v, front);
    vec2 radial = vec2(dot(v, right), v.y);
    float radius = length(radial);
    vec3 navy = vec3(.001518, .004025, .014444);
    vec3 blue = vec3(.102, .391, 1.);
    vec3 gold = vec3(1., .456, .107);
    vec3 color = navy;
    if (along > .001) {
      // A dim rim until arrival, then open onto the live world. No roll, FOV or camera animation.
      vec3 delta = cameraPosition - origin;
      vec3 p = delta + v * (1.8 - dot(delta, front)) / along;
      vec2 a = vec2(dot(p, right), p.y);
      float w = .39 + 4. * opening * opening;
      float edge = max(length(vec2(a.x, max(0., a.y - .12))) - w, -a.y - w * 1.75);
      float aa = max(.006, fwidth(edge));
      if (opening > .0 && edge < -aa) discard;
      color += gold * (1. - smoothstep(.0, aa + .012, abs(edge))) * (.22 + .78 * opening);
      color += blue * (.018 / (.12 + abs(edge)));
      if (moving > .5 && radius > .07) {
        // Integer angular frequency joins across the seam. One layer with a quiet centre.
        float lane = atan(radial.y, radial.x) * 42.;
        float streak = max(0., cos(lane));
        streak *= streak;
        float train = max(0., sin(22. * radius - phase + 4. * sin(lane * .5)));
        color += mix(blue, vec3(1.), .25 * train) * streak * streak * train * train *
          smoothstep(.07, .32, radius) * smoothstep(.0, .4, along) * .35;
      }
    }
    gl_FragColor = vec4(color, 1. - smoothstep(.55, 1., opening));
    #include <colorspace_fragment>
  }`;

/** The protected frame and the one concealed draw before reveal. No second scene target or XR session. */
export function wormhole(scene: THREE.Scene, camera: THREE.Camera) {
  const backdrop = new THREE.Scene();
  backdrop.name = "nswp-wormhole";
  const origin = new THREE.Vector3();
  const front = new THREE.Vector3(0, 0, -1);
  const uniforms = { origin: { value: origin }, front: { value: front }, opening: { value: 0 }, phase: { value: 0 }, moving: { value: 0 } };
  const shader = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const triangle = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const shell = new THREE.Mesh(triangle, shader);
  shell.frustumCulled = false;
  shell.layers.enableAll();
  backdrop.add(shell);
  // Count a view only if Three actually visited it in the scene being tested. The world draw must
  // also return successfully. This establishes app submission only, never compositor presentation.
  const probe = new THREE.Mesh(triangle, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
  probe.frustumCulled = false;
  probe.layers.enableAll();
  probe.name = "nswp-view-probe";
  const views = new Set<THREE.Camera>();
  probe.onAfterRender = (_r, drawn, eye) => {
    if (drawn === scene) views.add(eye);
  };
  const clear = new THREE.Color();
  const foreground = new THREE.Scene();
  foreground.name = "nswp-crossing-controls";
  let available = true;
  return {
    orient() {
      camera.getWorldPosition(origin);
      camera.getWorldDirection(front);
      front.y = 0;
      if (front.lengthSq() < 1e-6) front.set(0, 0, -1);
      else front.normalize();
    },
    warm(renderer: THREE.WebGLRenderer) {
      try {
        renderer.compile(backdrop, camera);
      } catch {
        available = false; // the opaque clear below works without any shader
      }
    },
    probe(renderer: THREE.WebGLRenderer, draw: () => void) {
      const xr = renderer.xr;
      // A suspended XR session can still have the previous array camera. Only test a live pose.
      const space = xr.isPresenting ? xr.getReferenceSpace() : null;
      const pose = space ? xr.getFrame()?.getViewerPose(space) : null;
      if (xr.isPresenting && !pose) return false;
      views.clear();
      scene.add(probe);
      try {
        draw();
        const eyes: readonly THREE.Camera[] | null = renderer.xr.isPresenting ? renderer.xr.getCamera().cameras : null;
        if (renderer.getContext().isContextLost() || (eyes ? eyes.length === 0 || eyes.length !== pose?.views.length || !eyes.every((eye) => views.has(eye)) : !views.has(camera)))
          throw new Error("Incomplete crossing view set");
        return true;
      } finally {
        probe.removeFromParent();
        views.clear();
      }
    },
    draw(renderer: THREE.WebGLRenderer, opening: number, moving: boolean, time: number, sign: THREE.Object3D | null, card: THREE.Object3D | null, keep?: THREE.Object3D[]) {
      const auto = renderer.autoClear, shadows = renderer.shadowMap.enabled, scissor = renderer.getScissorTest();
      const alpha = renderer.getClearAlpha();
      const cameraVisible = camera.visible;
      renderer.getClearColor(clear);
      try {
        renderer.autoClear = false;
        renderer.shadowMap.enabled = false;
        if (scissor) renderer.setScissorTest(false);
        if (opening <= 0) {
          renderer.setClearColor(0x050d20, 1);
          renderer.clear(true, true, true);
        }
        uniforms.opening.value = opening;
        uniforms.moving.value = moving ? 1 : 0;
        uniforms.phase.value = time * 6 % (Math.PI * 2);
        if (available) {
          try {
            renderer.render(backdrop, camera);
          } catch {
            available = false;
          }
        }
        if (sign) foreground.children.push(sign);
        if (card) foreground.children.push(card);
        if (keep) {
          // A HUD or toast parented to the camera must not accompany the rig into the trusted foreground.
          camera.visible = false;
          // Borrow the existing controller roots without reparenting them or changing their transforms.
          for (const root of keep) if (root !== scene && root.parent) foreground.children.push(root);
        }
        if (foreground.children.length) renderer.render(foreground, camera);
      } finally {
        camera.visible = cameraVisible;
        foreground.children.length = 0;
        renderer.setClearColor(clear, alpha);
        if (scissor) renderer.setScissorTest(true);
        renderer.shadowMap.enabled = shadows;
        renderer.autoClear = auto;
      }
    },
    dispose() {
      triangle.dispose();
      shader.dispose();
      probe.material.dispose();
    },
  };
}
