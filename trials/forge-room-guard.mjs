// Offline point-light comparison. Use --compare for the three local revisions,
// or pass tour-guard.json from a build matching this checkout's recipe reader.
// TSX_DISABLE_CACHE=1 sh scripts/heavy.sh node --import tsx trials/forge-room-guard.mjs --compare
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as T from "three";

const revisions = {
  join: "c9ebc9de4bdb8bf5bc9ec890d03bd3e083362155",
  duet: "5b1251ca0be56ead7039766063c4e0867a813e89",
  atmosphere: "45444af5b456c787843ab2e9f730ac7aa9e36557",
};
// The inspected tour-guard.json has authored fixture data only. Do not infer
// the contents of a different recipe from whether a runtime mask is ready.
const knownGuard = "5c2c5f4d0c3fa829034d1f8eef6e3cbb9ddd2755e02de2a92e689e0a42937b0e";
const root = new URL("../", import.meta.url);
globalThis.__questTour = true;

// Each revision installs its own Three shader chunks. Keep them in separate processes.
function pinned(name, revision) {
  const dir = mkdtempSync(fileURLToPath(new URL(".room-guard-", root)));
  try {
    execFileSync("git", ["--no-optional-locks", "archive", "-o", dir + "/sources.tar", revision,
      "sites/forge/src", "sites/shared", "packages/sdk/src"],
      {cwd:root, env:{...process.env, GIT_NO_LAZY_FETCH:"1"}, stdio:"inherit"});
    execFileSync("tar", ["-xf", "sources.tar"], {cwd:dir, stdio:"inherit"});
    execFileSync(process.execPath, ["--import", "tsx", fileURLToPath(import.meta.url), "--sample"],
      {cwd:dir, stdio:"inherit"});
    return {name, revision, ...JSON.parse(readFileSync(dir + "/result.json", "utf8"))};
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
}

async function sample(base, file) {
  const load = mod => import(new URL("sites/forge/src/" + mod + ".ts", base).href);
  const { Blockout, groundMaterial } = await load("blockout");
  const { PlacedModels } = await load("studio-instances");
  const { checked } = await load("library");
  let text;
  if (file) text = readFileSync(file, "utf8");
  else {
    // Guard branch of quest-rooms.mjs, including its spawn override and file round trip.
    const { roomFittings, faceCuts } = await load("new-kinds");
    const { previewLevel } = await load("preview-levels");
    const { recipeText } = await load("voxel/recipe");
    roomFittings.open = faceCuts.open = true;
    const guard = await previewLevel("bunker");
    Object.assign(guard.studio.entities.find(e => e.kind === "spawn"), {x:4400,z:7200});
    text = recipeText(guard);
    roomFittings.open = faceCuts.open = false;
  }
  const recipeSha256 = createHash("sha256").update(text).digest("hex");
  const s = checked(JSON.parse(text)).studio;
  const model = new T.Group(), scene = new T.Scene();
  scene.add(model);
  const b = new Blockout(scene, model, groundMaterial()), objects = new PlacedModels(model);
  const rooms = b.coatings.shade.rooms;
  rooms.enabled = rooms.bounce = true;
  rooms.reflections = false;
  b.apply(s);
  objects.apply(s.models, (_x, _z, from) => from - .08, s.effects);
  b.arrive?.();

  const eye = new T.Vector3(), surface = new T.Vector3(6.70, .765, 6.36);
  const fixtures = b.roomFixtures ?? s.lights;
  const desk = fixtures.findIndex(l => l.x === 6000 && l.y === 1950 && l.z === 6040);
  assert.ok(desk >= 0, "Expected Guard desk point");
  function hold(x, z) {
    eye.set(x, 1.6, z);
    for (let i = 0; i < 72; i++) b.viewer(eye, false, false, 1/72);
    objects.viewer(eye);
    scene.updateMatrixWorld(true);
  }
  function clear(from) {
    if (b.obstructed(from, surface)) return false;
    const dir = surface.clone().sub(from), distance = dir.length();
    const ray = new T.Raycaster(from, dir.normalize(), .002, distance-.002);
    const hits = [];
    model.traverseVisible(mesh => {
      if (mesh.isMesh && mesh.count !== 0 && mesh.material.visible && !mesh.material.transparent)
        ray.intersectObject(mesh, false, hits);
    });
    return !hits.length;
  }
  function observe() {
    hold(1.2, 5.96);
    assert.ok(clear(eye), "Expected a clear view of the writing surface");
    const owners = Array.from(b.roomOwners);
    const lamps = [];
    for (const [i, l] of fixtures.entries()) {
      const at = b.roomPoints?.[i].position ?? new T.Vector3(l.x, l.y, l.z).multiplyScalar(.001);
      const d = at.distanceTo(surface), range = l.range/1000;
      const slot = owners.indexOf(i);
      const reachable = d < range && at.y > surface.y && l.power > 0;
      if (!reachable && slot < 0 && i !== desk) continue;
      const unobstructed = clear(at);
      const geometric = reachable && unobstructed ? (at.y-surface.y) / d**3 * (1-(d/range)**4)**2 : 0;
      const live = slot < 0 ? undefined : b.roomLamps[slot];
      if (live) assert.ok(live.position.distanceTo(at) < 1e-5, "Fixture and slot disagree");
      const intensity = live?.visible ? live.intensity : 0;
      const gain = intensity ? intensity / (l.power * model.scale.x**2) : 0;
      assert.ok(gain >= 0 && gain <= 1.000001);
      lamps.push({fixture:i, xyz:at.toArray(), slot, gain, intensity, clear:unobstructed,
        authored:l.power*geometric, selected:intensity*geometric});
    }
    const point = lamps.find(l => l.fixture === desk);
    assert.ok(point.clear && point.authored > 0, "Expected an unobstructed desk point");
    assert.ok(owners.every(i => i === -1 || lamps.some(l => l.fixture === i)));
    return {owners, lamps, deskGain:point.gain, authored:lamps.reduce((sum,l) => sum+l.authored, 0),
      selected:lamps.reduce((sum,l) => sum+l.selected, 0)};
  }
  hold(4.4, 7.2);
  const outbound = observe();
  hold(0, -2.9);
  hold(0, 5.96);
  const inbound = observe();
  assert.ok(Math.abs(outbound.authored-inbound.authored) < 1e-6, "Authored desk illumination changed");
  const pointLightDifference = Math.abs(outbound.selected-inbound.selected);

  // Probe the mode selector after measuring the points. No worker or renderer runs.
  let runtime = {requested:"new", supported:false, selector:null, fallback:null};
  if (rooms.mask) {
    const { setLampShadows, drawnShadows } = await load("room-shadow-test");
    const initial = drawnShadows(rooms);
    setLampShadows(rooms, "new");
    assert.ok(rooms.sharp && rooms.baked, "Guard mask disabled");
    const selector = drawnShadows(rooms);
    runtime = {initial, requested:"new", supported:true, selector, fallback:selector !== "new",
      ready:rooms.mask.ready, lighted:rooms.mask.lighted, failed:rooms.mask.failed};
  }
  return {recipeSha256, rendered:false, savedFixtures:s.lights.length,
    savedBake:recipeSha256 === knownGuard ? "unavailable" : "unchecked",
    runtime, eye:eye.toArray(), surface:surface.toArray(), desk, outbound, inbound,
    pointLightDifference, samePointLight:pointLightDifference < 1e-6};
}

if (process.argv[2] === "--sample") {
  const result = await sample(pathToFileURL(process.cwd() + "/"));
  writeFileSync("result.json", JSON.stringify(result), {flag:"wx"});
} else if (process.argv[2] === "--compare") {
  const runs = Object.entries(revisions).map(([name, revision]) => pinned(name, revision));
  for (const run of runs) assert.equal(run.recipeSha256, knownGuard, "Guard recipe changed");
  console.log(JSON.stringify(runs, null, 2));
} else {
  console.log(JSON.stringify(await sample(root, process.argv[2] ?? "sites/forge/dist/tour-guard.json"), null, 2));
}
