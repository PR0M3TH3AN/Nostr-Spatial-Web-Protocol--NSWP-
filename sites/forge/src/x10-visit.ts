import { Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { HeadsetClock } from "./room-costs.js";
import type { CostSpot } from "./x10-spots.js";

/** Move the rig once per visit. A visitor's own head is always free. */
export function visit(kit: WorldKit, forge: Forge) {
  const { camera, renderer } = kit.drawnWith!, rig = camera.parent!;
  const from = rig.position.clone(), facing = rig.rotation.clone(), look = camera.quaternion.clone();
  const floor = forge.groundOffset, height = forge.group.position.y, xr = renderer.xr.isPresenting;
  // As its three angles, never as a quaternion: past a quarter turn that reads back as two half turns and the angle the other
  // way round, and whatever adds to the angle then (the stick as well) turns the wrong way.
  const stand = rig.position.clone(), turn = rig.rotation.clone();
  const hold = () => {
    rig.position.copy(stand);
    rig.rotation.copy(turn);
    camera.getWorldPosition(kit.head);
  };
  forge.standingTest = hold;
  const home = () => {
    forge.groundOffset = floor;
    forge.group.position.y = height;
    stand.copy(from); turn.copy(facing);
    if (!xr && !renderer.xr.isPresenting) camera.quaternion.copy(look);
    hold();
  };
  const place = (s: CostSpot) => {
    if (!renderer.xr.isPresenting) camera.quaternion.identity();
    // Three puts the tracked pose on the camera under the rig at each XR frame.
    const offset = camera.getWorldPosition(new Vector3()).sub(rig.position);
    const d = camera.getWorldDirection(new Vector3());
    const angle = s.yaw * Math.PI / 180 - Math.atan2(-d.x, -d.z);
    offset.applyAxisAngle(new Vector3(0,1,0), angle);
    // The rig stands upright, so this is its heading however its angles are written.
    turn.set(0, 2 * Math.atan2(rig.quaternion.y, rig.quaternion.w) + angle, 0);
    stand.set(s.x - offset.x, 0, s.z - offset.z);
    forge.groundOffset = s.y;
    forge.group.position.y = -s.y;
    hold();
  };
  // Clip space covers both eyes, even when the headset is turned. No draw
  // or GPU reading for the benchmark until this is out of the scene.
  const dark = new Mesh(new PlaneGeometry(2,2), new ShaderMaterial({
    vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: "void main(){gl_FragColor=vec4(0.,0.,0.,1.);}",
    transparent: true, depthTest: false, depthWrite: false,
  }));
  dark.frustumCulled = false;
  dark.renderOrder = Number.MAX_SAFE_INTEGER;
  let clear: (() => void) | undefined;
  return {
    move(spot?: CostSpot, clock?: HeadsetClock) {
      return new Promise<void>((resolve, reject) => {
        kit.scene.add(dark);
        if (clock) {
          // A wall timer can run on the chair or after XR has ended. Only
          // relocate from a tracked picture, under cover of the dark view.
          const start = clock.elapsed, timer = setInterval(() => clock.check(performance.now()), 500);
          let moved = false;
          clear = () => {
            clearInterval(timer);
            clock.page.listen();
            dark.removeFromParent();
            clear = undefined;
            resolve();
          };
          clock.page.listen(now => {
            try {
              if (!clock.check(now, true)) {
                if (clock.expired) clear?.();
                return;
              }
              const ms = clock.elapsed - start;
              if (!moved && ms >= 80) {
                if (spot) place(spot); else home();
                moved = true;
              } else if (moved && ms >= 200) clear?.();
            } catch (e) { reject(e); }
          });
          return;
        }
        const move = setTimeout(() => {
          try { if (spot) place(spot); else home(); }
          catch (e) { reject(e); }
        }, 80);
        const end = setTimeout(() => clear?.(), 200);
        clear = () => {
          clearTimeout(move); clearTimeout(end);
          dark.removeFromParent();
          clear = undefined;
          resolve();
        };
      });
    },
    restore() {
      clear?.();
      forge.standingTest = undefined;
      home();
      dark.geometry.dispose(); dark.material.dispose();
    },
  };
}
