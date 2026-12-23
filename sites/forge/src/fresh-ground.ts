import * as T from "three";

/** As many bends of a line as the light follows. */
export const bends = 32;
/** How long the light stands after letting go, and how long it takes to go out. In ms. */
export const standsMs = 2000, fadesMs = 1000;

/** A line with at most `most` points, evenly picked, with both ends. */
export function thinned<P>(points: readonly P[], most = bends): P[] {
  if (points.length <= most) return [...points];
  return Array.from({ length: most }, (_, i) => points[Math.round((i * (points.length - 1)) / (most - 1))]!);
}
/** How bright the light still is, from 1 to 0. While they draw, it is full. */
export const brightness = (released: number | undefined, now: number) =>
  released === undefined ? 1 : Math.min(1, Math.max(0, 1 - (now - released - standsMs) / fadesMs));

type Line = { pointsMm: readonly (readonly number[])[]; radiusMm: number };

/**
 * Lights the ground a line has just raised, in the brush's green, for the sculpting test. It draws the patches of ground
 * under the line once more, over themselves: so it shows what stands there, not where the hand is, and a slow ground can
 * be seen trailing behind. Nothing of the ground's own drawing changes, and without a line it draws nothing.
 */
export class FreshGround {
  readonly root = new T.Group();
  private readonly at = Array.from({ length: bends }, () => new T.Vector2());
  private readonly uniforms = { freshAt: { value: this.at }, freshCount: { value: 0 }, freshRadius: { value: 1 }, freshLight: { value: 0 } };
  private readonly material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    uniforms: this.uniforms,
    vertexShader: `
      uniform vec2 freshAt[${bends}]; uniform int freshCount; uniform float freshRadius; varying float lit;
      void main(){
        float d=1e9; vec2 p=position.xz;
        for(int i=0;i<${bends};i++){
          if(i>=freshCount)break;
          vec2 a=freshAt[max(i-1,0)],ab=freshAt[i]-a,ap=p-a;
          d=min(d,length(ap-ab*clamp(dot(ap,ab)/max(dot(ab,ab),1e-6),0.,1.)));
        }
        lit=1.-smoothstep(.55,1.,d/freshRadius);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float freshLight; varying float lit;
      void main(){ float a=lit*freshLight*.42; if(a<.004)discard; gl_FragColor=vec4(.55,1.,.42,a); }`,
  });
  private readonly box = new T.Box2();
  private readonly drawn = new Map<string, T.Mesh>();
  private released?: number;

  constructor() {
    this.root.name = "forge-fresh-ground";
  }
  /** The ground of this much of the line stands there now. */
  landed(line: Line) {
    const points = thinned(line.pointsMm);
    this.box.makeEmpty();
    points.forEach((p, i) => this.box.expandByPoint(this.at[i]!.set(p[0]! / 1000, p[2]! / 1000)));
    this.box.expandByScalar(line.radiusMm / 1000);
    this.uniforms.freshCount.value = points.length;
    this.uniforms.freshRadius.value = line.radiusMm / 1000;
    this.released = undefined;
  }
  release(now: number) { this.released ??= now; }
  clear() {
    this.uniforms.freshCount.value = 0;
    for (const m of this.drawn.values()) m.removeFromParent();
    this.drawn.clear();
  }
  /** Each frame, before the world is drawn: the patches that stand under the line, as they are now. */
  update(now: number, previews: ReadonlyMap<string, T.Mesh | null>, meshes: ReadonlyMap<string, T.Mesh>) {
    if (!this.uniforms.freshCount.value) return;
    const light = (this.uniforms.freshLight.value = brightness(this.released, now));
    if (!light) return this.clear();
    const under = new Map<string, T.BufferGeometry>();
    const take = (key: string, mesh: T.Mesh) => {
      const b = mesh.geometry.boundingBox, s = mesh.geometry.boundingSphere;
      const [x0, z0, x1, z1] = b ? [b.min.x, b.min.z, b.max.x, b.max.z] : s ? [s.center.x - s.radius, s.center.z - s.radius, s.center.x + s.radius, s.center.z + s.radius] : [0, 0, 0, 0];
      if (x1 >= this.box.min.x && x0 <= this.box.max.x && z1 >= this.box.min.y && z0 <= this.box.max.y) under.set(key, mesh.geometry);
    };
    for (const [key, mesh] of previews) if (mesh) take(key, mesh);
    for (const [key, mesh] of meshes) if (!previews.has(key)) take(key, mesh);
    for (const [key, m] of this.drawn) if (!under.has(key)) { m.removeFromParent(); this.drawn.delete(key); }
    for (const [key, geometry] of under) {
      let m = this.drawn.get(key);
      if (!m) {
        m = new T.Mesh(geometry, this.material);
        // Over water and the land's own things, under the brush.
        m.renderOrder = 2;
        m.raycast = () => {};
        this.drawn.set(key, m);
        this.root.add(m);
      }
      // The ground's own shape, never a copy: it is thrown away by the ground alone.
      m.geometry = geometry;
    }
  }
  dispose() {
    this.clear();
    this.root.removeFromParent();
    this.material.dispose();
  }
}
