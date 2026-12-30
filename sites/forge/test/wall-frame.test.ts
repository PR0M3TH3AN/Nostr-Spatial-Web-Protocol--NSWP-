import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as T from "three";

// The guard room's walls, whose light was finished ahead of time (place-light.ts). In a file of its own: the address decides, once.
beforeAll(() => {
  vi.stubGlobal("__roomFittings", true);
  vi.stubGlobal("__questTour", true);
  vi.stubGlobal("location", { pathname: "/", search: "?tour=guard", href: "https://forge.invalid/?tour=guard" });
});
afterAll(() => { vi.unstubAllGlobals(); });

/** A material's fragment program as three.js would get it. */
const program = (m: T.Material) => {
  const lib = T.ShaderLib.lambert, shader = { defines: m.defines, uniforms: T.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(shader as never, undefined as never);
  return shader.fragmentShader;
};

it("works a wall's frame out once, and lets go of it before the lamps", async () => {
  const { pixelWork } = await import("../src/pixel-work.js");
  const { Blockout } = await import("../src/blockout.js"), b = new Blockout(new T.Scene(), new T.Group(), new T.MeshBasicMaterial()), fine = b.coatings.fine!;
  const walls = [(b as unknown as { boxes: T.Mesh<T.BoxGeometry, T.Material> }).boxes.material, b.sketches.mesh.material as T.Material];
  // As the stop does it (quest-stops.ts): a wall stands, the finished light comes and is shown, and the walls ask what they are to carry.
  const { contacts, rooms } = b.coatings.shade, one = new T.Vector3(1, 1, 1);
  contacts.add(new T.Vector3(), one, new T.Quaternion());
  rooms.place.add((await import("../src/place-file.js")).readPlace(gunzipSync(readFileSync(new URL("../places/guard-evening.light", import.meta.url)))));
  b.placeLit = rooms.place.show("evening");
  rooms.enabled = true;
  fine.close.on = true;
  vi.spyOn(fine, "active").mockReturnValue(true);
  b.coatings.shade.programs.touch();
  for (const m of walls) expect(m.defines).toMatchObject({ FG_ROOMS: 1, FG_FINISHED: 1 });
  const main = (f: string) => f.slice(f.lastIndexOf("void main()"));
  try {
    for (const m of walls) {
      pixelWork.oneFrame = false;
      const apart = main(program(m));
      pixelWork.oneFrame = true;
      const once = main(program(m));
      // Its slopes on the screen are read in one place, not again for the holes and for the finish.
      expect(apart).toContain("closeSx=dFdx(-vViewPosition)");
      expect(once).not.toMatch(/closeSx|closePx/);
      expect(once.match(/closeBent=/g)).toHaveLength(1);
      expect(once).toMatch(/#ifdef FG_NO_MAPS\n\s*normal=normalize\(normal-closeBent/);
      // A hole's shade is one number by the time the finished light is read, and the relief takes over what the lamp's own part knew.
      expect(once).toContain("#define FG_ONE_LAMP");
      const shade = once.indexOf("closeShade=1.-smoothstep"), lamp = once.indexOf("closeTurn=clamp"), gain = once.indexOf("closeGain=mix");
      expect(shade).toBeGreaterThan(once.indexOf("closeBent="));
      expect(lamp).toBeGreaterThan(shade);
      expect(gain).toBeGreaterThan(lamp);
      expect(once.slice(once.indexOf("#if", gain - 700), gain)).not.toContain("closeHole");
    }
  } finally { pixelWork.oneFrame = true; }
}, 20000);
