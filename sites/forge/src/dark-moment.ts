// Ground that lifts somebody in a headset, or lets them down, changes while their picture is black. The kit's own fade is about
// steps, which people make themselves, and is off for most: this one holds for everybody, since nobody asked to be carried.
import { Mesh, PlaneGeometry, ShaderMaterial, type Object3D } from "three";

/** From clear to black, and back (s). As long as the kit's fade of a step. */
export const DARK_S = 0.1;

export class DarkMoment {
  /** How dark the picture is, 0 to 1. */
  alpha = 0;
  private sheet?: Mesh<PlaneGeometry, ShaderMaterial>;
  private waiting: (() => void)[] = [];
  /** Pictures drawn wholly black so far. */
  private black = 0;
  /** Resolves once a black picture has been drawn. What is changed right then is first seen as the view comes back. */
  begin(on: Object3D): Promise<void> {
    if (!this.sheet) {
      // Over the whole of each eye, whatever the lens.
      this.sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { alpha: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false,
        vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "uniform float alpha;void main(){gl_FragColor=vec4(0.,0.,0.,alpha);}" }));
      this.sheet.frustumCulled = this.sheet.visible = false;
      this.sheet.renderOrder = 100001;
      this.sheet.raycast = () => {};
    }
    if (this.sheet.parent !== on) on.add(this.sheet);
    return new Promise((go) => { this.waiting.push(go); });
  }
  /** No pictures come: it isn't dark for this any more, nor in the first ones that come again. */
  drop() {
    this.waiting.length = this.alpha = 0;
    if (this.sheet) this.sheet.visible = false;
  }
  /** Before each picture. */
  tick(dt: number) {
    if (!this.sheet || (!this.waiting.length && !this.alpha)) return;
    if (this.waiting.length) {
      if (this.alpha < 1) { this.alpha = Math.min(1, this.alpha + dt / DARK_S); this.black = 0; }
      else for (const go of this.waiting.splice(0)) go();
    } else if (this.black++ > 0) this.alpha = Math.max(0, this.alpha - dt / DARK_S);
    this.sheet.material.uniforms.alpha!.value = this.alpha;
    this.sheet.visible = this.alpha > 0;
  }
}
