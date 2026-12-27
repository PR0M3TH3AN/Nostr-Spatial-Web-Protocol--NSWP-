import { expect, it, vi } from "vitest";
import * as T from "three";
import { figureCast, FigureGallery } from "../src/figure-gallery.js";
import { catalogue, type ChrFigure } from "../src/figure-index.js";

// Drive the actual worker entry in this test thread. No renderer or extra worker.
class Port {
  onmessage?: (event: { data: { result?: ChrFigure; error?: string } }) => void;
  postMessage = vi.fn((_id: string) => {});
  terminate = vi.fn();
}

it("fits the complete cast into the gallery and releases all three cuts and each palette", async () => {
  const scope = { onmessage: (_event: { data: string }) => {}, postMessage: vi.fn() };
  vi.stubGlobal("self", scope);
  try {
    await import("../src/figure-worker.js");
    const scene = new T.Scene(), requests: string[] = [];
    const gallery = new FigureGallery(scene, () => {
      const port = new Port();
      port.postMessage.mockImplementation((id) => {
        requests.push(id);
        scope.postMessage.mockImplementationOnce((data, { transfer }) =>
          port.onmessage!({ data: structuredClone(data, { transfer }) }));
        scope.onmessage({ data: id });
      });
      return port as unknown as Worker;
    });
    expect(requests).toEqual([]);
    expect(await gallery.show()).toBe(true);
    expect(requests).toEqual(figureCast.map(m => m.id));
    expect(requests.slice(0, 3)).toEqual(["villager", "dog", "spider"]);
    expect([...requests].sort()).toEqual([...catalogue].sort());
    const cast = gallery.root.children as T.SkinnedMesh<T.BufferGeometry, T.MeshPhongMaterial>[];
    expect(cast.length).toBe(9);
    const material = cast[0].material;
    const shader = { ...T.ShaderLib.phong, uniforms: {} } as Parameters<T.Material["onBeforeCompile"]>[0];
    material.onBeforeCompile(shader, {} as T.WebGLRenderer);
    expect(shader.vertexShader).toContain("vCastFinish = castPalette");
    expect(shader.fragmentShader).toContain("totalEmissiveRadiance +=");
    const released = vi.fn(), textures = vi.fn(), paint = vi.fn();
    material.addEventListener("dispose", paint);
    scene.updateMatrixWorld(true);
    let boneBytes = 0;
    const v = new T.Vector3(), rest = new T.Vector3();
    // Test the bound positions, including each actor's rotation and offset.
    const spans = cast.map(mesh => {
      expect(mesh.material).toBe(material);
      const rig = mesh.skeleton;
      expect(rig.bones.length).toBeLessThanOrEqual(32);
      rig.computeBoneTexture();
      rig.update();
      boneBytes += rig.boneMatrices!.byteLength;
      rig.boneTexture!.addEventListener("dispose", textures);
      const positions = mesh.geometry.attributes.position;
      let left = Infinity, right = -Infinity, drift = 0;
      for (let i = 0; i < positions.count; i++) {
        mesh.getVertexPosition(i, v);
        drift = Math.max(drift, v.distanceTo(rest.fromBufferAttribute(positions, i)));
        v.applyMatrix4(mesh.matrixWorld);
        const angle = Math.atan2(v.x, -v.z);
        left = Math.min(left, angle);
        right = Math.max(right, angle);
      }
      expect(drift).toBeLessThan(0.00001);
      return { left, right };
    }).sort((a, b) => a.left - b.left);
    const clearance = Math.min(...spans.slice(1).map((s, i) => s.left - spans[i].right));
    expect(clearance).toBeGreaterThan(T.MathUtils.degToRad(5));
    const rows = gallery.costs();
    console.table(rows);
    console.log("Palette bytes", boneBytes, "gap in degrees", T.MathUtils.radToDeg(clearance));
    expect(rows.reduce((a, b) => a + b.bytes, 0)).toBeLessThan(3_500_000);
    expect(rows.every(row => row.tier === 1 && row.triangles <= 3000)).toBe(true);
    // Check all cuts from a translated gallery. No new jobs on LOD changes.
    gallery.root.position.set(10, 2, 6);
    const far = new T.Vector3(-10, 2, 0);
    for (const mesh of cast) {
      const at = mesh.position.clone().add(gallery.root.position);
      for (const [tier, eye] of [at, gallery.root.position, far].entries()) {
        gallery.update(eye, 1);
        expect(gallery.costs().find(c => c.id === mesh.userData.figureId)?.tier).toBe(tier);
        mesh.geometry.addEventListener("dispose", released);
      }
    }
    expect(await gallery.show("spider")).toBe(true);
    expect(cast.length).toBe(1);
    expect(cast[0].position.x).toBe(0);
    expect(gallery.costs()[0]).toMatchObject({ id: "spider", tier: 0, joints: 30, triangles: 6956 });
    expect(requests.length).toBe(9);
    expect(released).toHaveBeenCalledTimes(24);
    expect(paint).not.toHaveBeenCalled();
    gallery.dispose();
    gallery.dispose();
    expect(scene.children).toHaveLength(0);
    expect(released).toHaveBeenCalledTimes(27);
    expect(textures).toHaveBeenCalledTimes(9);
    expect(paint).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
}, 30000);

it("only loads the selection, cancels pending work and permits a retry", async () => {
  const ports: Port[] = [];
  const g = new FigureGallery(new T.Group(), () => {
    const p = new Port();
    ports.push(p);
    return p as unknown as Worker;
  });
  const dog = g.show("dog");
  expect(g.show("dog")).toBe(dog);
  expect(ports[0].postMessage).toHaveBeenCalledWith("dog");
  const spider = g.show("spider");
  expect(await dog).toBe(false);
  expect(ports[0].terminate).toHaveBeenCalledOnce();
  expect(ports[1].postMessage).toHaveBeenCalledWith("spider");
  ports[1].onmessage!({ data: { error: "worker failed" } });
  await expect(spider).rejects.toThrow("worker failed");
  const again = g.show("spider");
  g.dispose();
  expect(await again).toBe(false);
  expect(await g.show()).toBe(false);
  expect(g.costs()).toHaveLength(0);
  expect(ports.length).toBe(3);
  for (const p of ports) expect(p.terminate).toHaveBeenCalledOnce();
});
