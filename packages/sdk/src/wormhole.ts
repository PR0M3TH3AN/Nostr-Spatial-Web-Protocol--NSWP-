import * as THREE from "three";

import type { DoorSurface } from "./portal-threshold.js";
import { heldFront } from "./arrive.js";
import { HYPERSPACE, hyperspaceClock, hyperspaceField } from "./hyperspace.js";
import { mainDoorDetail, MAIN_DOOR_HYPERSPACE, MAIN_DOOR_HEIGHT } from "./main-door.js";

// One triangle per eye. Both views sample the same field in metres, including to the sides and behind.
const vertexShader = `
  varying vec3 ray;
  void main(){
    vec4 nearPoint = inverse(projectionMatrix) * vec4(position.xy, -1., 1.);
    ray = nearPoint.xyz * mat3(viewMatrix);
    gl_Position = vec4(position.xy, 0., 1.);
  }`;
const fragmentShader = `
  varying vec3 ray;
  uniform vec3 front, origin, uBlue;
  uniform float opening, uTime, uLayers;
  #ifdef APERTURE
    varying vec2 local;
    uniform vec3 profile;
    uniform float blend;
  #endif
  ${hyperspaceField}
  void main(){
    vec3 v = normalize(ray);
    vec3 right = vec3(-front.z, 0., front.x);
    vec3 eye = cameraPosition - origin;
    vec3 D = vec3(dot(v, right), v.y, dot(v, front));
    // Reveal the actual scene from the vanishing point out, with no frame or second arch.
    float alpha = 1.;
    #ifdef APERTURE
      vec2 tip = vec2(local.x, max(0., local.y - profile.z));
      if (dot(tip,tip) > profile.x * profile.x) discard;
      alpha = blend;
    #else
    if (opening > 0.) {
      float edge = 1. - D.z - 2.16 * opening * opening;
      alpha = smoothstep(-min(.16, .3 * opening), .0, edge);
      if (alpha <= 0.) discard;
    }
    #endif
    vec3 c = hyperspace(D, vec2(dot(eye,right), eye.y), dot(eye,front), true);
    gl_FragColor = vec4(c, alpha);
    #include <colorspace_fragment>
  }`;

const oneEye = new THREE.Vector3();
/** Where their eyes are, in the world: between the two in a headset, where three's own camera stands at the left one. */
export function eyesAt(renderer: THREE.WebGLRenderer, camera: THREE.Camera, out: THREE.Vector3): THREE.Vector3 {
  const eyes = renderer.xr.isPresenting ? renderer.xr.getCamera().cameras : [];
  if (eyes.length < 2) return camera.getWorldPosition(out);
  out.set(0, 0, 0);
  for (const eye of eyes) out.addScaledVector(oneEye.setFromMatrixPosition(eye.matrixWorld), 1 / eyes.length);
  return out;
}

/** The protected frame and the one concealed draw before reveal. No second scene target or XR session. */
export function wormhole(scene: THREE.Scene, camera: THREE.Camera) {
  const backdrop = new THREE.Scene();
  backdrop.name = "nswp-wormhole";
  const origin = new THREE.Vector3();
  const front = new THREE.Vector3(0, 0, -1);
  const localOrigin = new THREE.Vector3(), localFront = new THREE.Vector3();
  const inverse = new THREE.Matrix4();
  const layers = mainDoorDetail() === "light" ? 2 : 3;
  const uniforms = { origin: { value: origin }, front: { value: front }, opening: { value: 0 },
    uTime: { value: 0 }, uLayers: { value: layers }, uBlue: { value: new THREE.Color(MAIN_DOOR_HYPERSPACE) } };
  const shader = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const triangle = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const shell = new THREE.Mesh(triangle, shader);
  shell.frustumCulled = false;
  shell.layers.enableAll();
  backdrop.add(shell);
  // One depth-tested window shared by all doors. The same field extends beyond the pane in metres. The main door's own
  // runs faster, on a clock of its own: this one fades in over it too, so that nothing jumps as the visitor steps in.
  const profile = new THREE.Vector3();
  const blend = { value: 0 };
  const windowMaterial = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, profile: { value: profile }, blend }, defines: { APERTURE: 1 },
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 local;
      varying vec3 ray;
      uniform vec3 profile;
      void main(){
        local = vec2(position.x * 2. * profile.x, (position.y + .5) * profile.y);
        vec4 p = modelMatrix * vec4(local, 0., 1.);
        ray = p.xyz - cameraPosition;
        gl_Position = projectionMatrix * (viewMatrix * p);
      }`,
    fragmentShader,
  });
  windowMaterial.forceSinglePass = true;
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1,1), windowMaterial);
  pane.name = "nswp-approach";
  pane.frustumCulled = pane.matrixAutoUpdate = false;
  pane.renderOrder = 8;
  pane.layers.enableAll();
  const offset = new THREE.Matrix4();
  let approaching = false;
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
  const ground = new THREE.Color(`rgb(${HYPERSPACE.ground.join(",")})`);
  const clock = hyperspaceClock();
  const foreground = new THREE.Scene();
  foreground.name = "nswp-crossing-controls";
  let available = true;
  return {
    approach(surface?: DoorSurface, side: number = 1, mix = 0) {
      approaching = false;
      // Retain the destination picture until close. Retreat reverses the blend.
      if (!surface || mix <= .56) return;
      const { frame, profile: p } = surface;
      profile.set(p.width / 2, p.height, p.shape === "rect" ? p.height : p.spring);
      blend.value = THREE.MathUtils.smoothstep(mix, .56, .96);
      frame.updateWorldMatrix(true, false);
      pane.matrix.multiplyMatrices(frame.matrixWorld, offset.makeTranslation(0,0,side * (.009 + (surface.useOnly?.faceOffset ?? 0))));
      pane.matrixWorldNeedsUpdate = true;
      approaching = true;
    },
    world(renderer: THREE.WebGLRenderer, draw: () => void, moving: boolean, step: number) {
      if (!approaching || !available) return draw();
      uniforms.uLayers.value = renderer.xr.isPresenting ? 2 : layers;
      uniforms.uTime.value = clock(step, moving);
      scene.add(pane);
      try { draw(); } finally { pane.removeFromParent(); }
    },
    orient(surface?: DoorSurface, side = 1) {
      const gate = surface?.frame;
      camera.getWorldPosition(origin);
      camera.getWorldDirection(front);
      front.y = 0;
      if (front.lengthSq() < 1e-6) front.set(0, 0, -1);
      else front.normalize();
      if (gate) {
        gate.updateWorldMatrix(true, false);
        const normal = localFront.set(0, 0, 1).transformDirection(gate.matrixWorld);
        normal.y = 0;
        if (normal.lengthSq() > .001) {
          normal.normalize();
          normal.multiplyScalar(-side);
          front.copy(normal);
        }
        origin.set(0, (surface?.profile.height ?? MAIN_DOOR_HEIGHT) / 2, 0).applyMatrix4(gate.matrixWorld);
      }
      // The rig may be placed at a new spawn while covered. Follow that transform only,
      // never the tracked pose. A physical lean keeps changing the eye offset.
      if (camera.parent) inverse.copy(camera.parent.matrixWorld).invert();
      else inverse.identity();
      localOrigin.copy(origin).applyMatrix4(inverse);
      localFront.copy(front).transformDirection(inverse);
    },
    /** The quiet room (arrive.ts) drew these stars in this session before now: they go on running the same way. */
    goOn(renderer: THREE.WebGLRenderer): boolean {
      const held = renderer.xr.isPresenting ? heldFront() : null;
      if (!held) return false;
      renderer.xr.updateCamera(camera as THREE.PerspectiveCamera);
      eyesAt(renderer, camera, localOrigin);
      if (camera.parent) localOrigin.applyMatrix4(inverse.copy(camera.parent.matrixWorld).invert());
      localFront.set(held[0], 0, held[1]);
      return true;
    },
    /** The level way the stars come from, in the space the camera stands in (its rig's). */
    far: localFront as Readonly<THREE.Vector3>,
    warm(renderer: THREE.WebGLRenderer) {
      try {
        backdrop.add(pane);
        try { renderer.compile(backdrop, camera); } finally { pane.removeFromParent(); }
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
          renderer.setClearColor(ground, 1);
          renderer.clear(true, true, true);
        }
        uniforms.opening.value = opening;
        origin.copy(localOrigin);
        front.copy(localFront);
        if (camera.parent) {
          camera.parent.updateWorldMatrix(true, false);
          origin.applyMatrix4(camera.parent.matrixWorld);
          front.transformDirection(camera.parent.matrixWorld);
        }
        uniforms.uLayers.value = renderer.xr.isPresenting ? 2 : layers;
        uniforms.uTime.value = clock(time, moving);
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
      pane.removeFromParent();
      pane.geometry.dispose();
      windowMaterial.dispose();
      triangle.dispose();
      shader.dispose();
      probe.material.dispose();
    },
  };
}
