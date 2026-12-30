// What throws a shadow in the flashlight's light, where a mesh alone doesn't show it. The rule is the kit's (castingBodies): everything
// solid that is lit does, whatever the sun leaves out. Here is what the Forge knows better:
//
//   grass        lit and solid, and throws none: thousands of blades a few millimetres wide. The only thing left out.
//   plants       lean in the wind in their own program, so their depths lean by the same words, cut by the same picture.
//   far trees    are a card with a picture, turned to the eye. For the lamp it turns to the lamp, and throws the picture's shape.
import * as T from "three";
import { leafFragment, leafVertex } from "./leaf-size.js";
import { cardPars, cardVertex } from "./plant-card-draw.js";
import { type Wind, windGLSL } from "./wind.js";

/** What draws a mesh's depths for the lamp, or null: it throws no shadow. Not in here: as any other mesh. */
const known = new WeakMap<T.Object3D, T.Material | null>();
export const leavesShadow = (mesh: T.Object3D, depth: T.Material | null) => void known.set(mesh, depth);
export const casterRules = {
  leave: (mesh: T.Object3D) => known.get(mesh) === null || mesh.userData.nswpNoLampShadow === true,
  also: (mesh: T.Object3D) => solidFaces.has(mesh.name),
  depth: (mesh: T.Object3D) => known.get(mesh),
};
/** Solid things that glow by themselves: a panel's face, a button. */
const solidFaces = new Set(["Forge panels", "Forge push buttons"]);

/** How a plant leans, after three's begin_vertex: `forgeFlex` x says how far, y which part. Used by what is seen and by its shadow. */
export const plantSway = `
        float radius=length(instanceMatrix[0].xyz);
        if(forgeWind.z>0. && forgeFlex.x>0.){
          vec2 root=instanceMatrix[3].xz;
          float power=forgeWindAt(root);
          float phase=forgeWindClock*mix(2.2,5.8,step(.99,abs(forgeFlex.y)))+dot(root,vec2(.67,.31))+position.y*.41;
          vec2 across=vec2(-forgeWind.y,forgeWind.x);
          vec2 bend=forgeFlex.x*power*(forgeWind.xy*(.71+.29*sin(phase))+across*(.16*sin(phase*1.41)));
          if(forgeFlex.y>0. && forgeFlex.y<.99) bend+=across*.028*power*sin(phase*3.6);
          // Undo the instance yaw so that every plant leans downwind.
          transformed.xz+=vec2(dot(instanceMatrix[0].xz,bend),dot(instanceMatrix[2].xz,bend))/radius;
        }
`;
/** Where the lamp stands, in the plants' own space. */
const lampAt = { value: new T.Vector3() };
export const lampStands = (at: T.Vector3, plants: T.Object3D) => void plants.worldToLocal(lampAt.value.copy(at));

type Stance = Record<string, T.IUniform>;
const made = new WeakMap<T.Material, T.MeshDepthMaterial>();
function depthFor(material: T.Material, key: string, build: (shader: T.WebGLProgramParametersWithUniforms) => void) {
  let d = made.get(material);
  if (!d) {
    made.set(material, d = new T.MeshDepthMaterial());
    d.onBeforeCompile = build;
    d.customProgramCacheKey = () => key;
    material.addEventListener("dispose", () => { d!.dispose(); made.delete(material); });
  }
  return d;
}
/** A plant's depths: it leans as it does to the eye. A far one's card (`stance`) stands towards the lamp and is cut by its picture.
 *  A leaf piece of a design (`twigs`, tree-batches.ts) has many twigs on it: its shadow has the same ones, with the same gaps. */
export function plantDepth(material: T.Material, wind: Wind, stance?: Stance) {
  const twigs = !stance && !!material.userData.twigs;
  return depthFor(material, stance ? "forge-lamp-card" : twigs ? "forge-lamp-twigs" : "forge-lamp-plant", shader => {
    Object.assign(shader.uniforms, { forgeWind: wind.vector, forgeWindClock: wind.clock }, stance && { ...stance, lampAt });
    shader.vertexShader = windGLSL + "attribute vec2 forgeFlex;\nattribute vec3 forgeLevel;\n" + (stance ? "uniform vec3 lampAt;\n" + cardPars : "") + shader.vertexShader.replace("#include <begin_vertex>", `
        ${stance ? "standCard(lampAt);\n" + cardVertex : "#include <begin_vertex>"}
        // Where a finer level stands in the same place, that one throws the shadow alone.
        if(instanceMatrix[3].y < -999. || forgeLevel.x<0.){gl_Position=vec4(2.,2.,2.,1.);return;}${plantSway}`);
    if (twigs) {
      shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>" + leafVertex);
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", leafFragment);
    }
    if (stance) shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", "if(texture2D(map,vMapUv).a<.4)discard;");
  });
}
/** A flower's, a clover's or a reed's: `shape` is what its own program does to it. */
export function sprigDepth(material: T.Material, kind: string, wind: Wind, shape: string, cut = "") {
  return depthFor(material, "forge-lamp-" + kind, shader => {
    Object.assign(shader.uniforms, { forgeWind: wind.vector, forgeWindClock: wind.clock });
    const pars = cut ? "varying vec3 cloverUV;\n" : "";
    shader.vertexShader = windGLSL + pars + "attribute vec2 forgeFlex;\n" + shader.vertexShader.replace("#include <begin_vertex>",
      `float part=forgeFlex.y,variety=instanceColor.r;${cut ? "cloverUV=vec3(uv,part==1.?1.:0.);" : ""}
        ${shape}`);
    if (cut) shader.fragmentShader = pars + shader.fragmentShader.replace("#include <map_fragment>", cut);
  });
}
