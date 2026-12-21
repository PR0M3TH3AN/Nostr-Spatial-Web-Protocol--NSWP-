// The page scripts/item-pictures.mjs draws in: one small studio, the same for every item. Not a page anyone visits.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/**
 * Three quarters round and a little above, as a thing on a shelf at chest height is seen: each thing's own front to
 * the front. What is worn faces -z, away from its wearer's eyes, so it is turned about; what is aimed is seen from its side.
 */
const TURN = { shelf: -32, worn: 180 - 24, aimed: 112 };
/** The few that hide what they are about from their own front. Bubbles: its hose runs back from the valve. */
const OWN_TURN = { bubbles: 112, propeller: 180 + 34 };
const ABOVE = 17;
const FOV = 24;
/** How much of the picture's width and height the item may fill. */
const FILL = { width: 0.62, height: 0.68 };

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
// The curve made for pictures of products: a thing keeps its own colours, as the worlds draw them.
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

/** The backdrop: night blue, lighter behind the item, so that a dark thing and a bright one both stand out. */
const backdrop = (width, height) => {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d");
  const glow = g.createRadialGradient(width * 0.5, height * 0.46, 0, width * 0.5, height * 0.46, width * 0.68);
  glow.addColorStop(0, "#4a5f86");
  glow.addColorStop(0.45, "#26344f");
  glow.addColorStop(1, "#0f1626");
  g.fillStyle = glow;
  g.fillRect(0, 0, width, height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

const key = new THREE.DirectionalLight(0xfff1de, 3.1);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.radius = 9;
key.shadow.blurSamples = 20;
const rim = new THREE.DirectionalLight(0x8fb4ff, 2.6);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.5 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(key, key.target, rim, rim.target, ground);

const base64Of = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
};

async function draw(note, size, most) {
  renderer.setPixelRatio(1);
  renderer.setSize(size.width, size.height, false);
  scene.background?.dispose?.();
  scene.background = backdrop(size.width, size.height);
  const { scene: model, animations } = await new GLTFLoader().loadAsync(`/${note.model}.glb`);
  model.traverse((part) => {
    if (!part.isMesh) return;
    part.castShadow = part.receiveShadow = true;
    // A tint's part is in the colour its note gives, as the kit draws it before anyone has chosen another.
    for (const m of [part.material].flat()) {
      const slot = /^tint:(.+)$/.exec(m.name)?.[1];
      if (slot && note.tints[slot]) m.color.set(note.tints[slot]);
      // A part that glows is lit by itself: with the studio's light on it as well, its colour would burn to white.
      if (m.emissive?.getHex()) {
        if (slot && note.tints[slot]) m.emissive.set(note.tints[slot]);
        m.color.multiplyScalar(0.18);
        m.emissiveIntensity = 0.85;
        m.envMapIntensity = 0.4;
      }
    }
  });
  if (animations.length && animations.some((a) => a.name === "idle")) {
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(animations.find((a) => a.name === "idle")).play();
    mixer.setTime(0.6);
  }
  const turned = new THREE.Group();
  turned.add(model);
  turned.rotation.y = THREE.MathUtils.degToRad(OWN_TURN[note.d] ?? TURN[note.seen]);
  turned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(turned, true);
  const middle = box.getCenter(new THREE.Vector3());
  turned.position.set(-middle.x, -box.min.y, -middle.z);
  scene.add(turned);
  turned.updateMatrixWorld(true);
  const tall = box.max.y - box.min.y;
  const reach = box.getSize(new THREE.Vector3()).length();

  // As near as lets the whole of it, every corner of what is drawn, sit inside the part of the picture it may fill.
  const camera = new THREE.PerspectiveCamera(FOV, size.width / size.height, reach * 0.05, reach * 40);
  const points = [];
  turned.traverse((part) => {
    if (!part.isMesh) return;
    const at = part.geometry.attributes.position;
    for (let i = 0; i < at.count; i += Math.max(1, Math.floor(at.count / 3000))) points.push(part.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(part.matrixWorld));
  });
  const above = THREE.MathUtils.degToRad(ABOVE);
  const aim = new THREE.Vector3(0, tall / 2, 0);
  const stand = (away) => {
    camera.position.set(aim.x, aim.y + Math.sin(above) * away, aim.z + Math.cos(above) * away);
    camera.lookAt(aim);
    camera.updateMatrixWorld(true);
    const seen = points.map((p) => p.clone().project(camera));
    const x = [Math.min(...seen.map((p) => p.x)), Math.max(...seen.map((p) => p.x))];
    const y = [Math.min(...seen.map((p) => p.y)), Math.max(...seen.map((p) => p.y))];
    return { x, y, fits: (x[1] - x[0]) / 2 <= FILL.width && (y[1] - y[0]) / 2 <= FILL.height };
  };
  let near = reach * 0.6;
  let far = reach * 20;
  for (let i = 0; i < 40; i++) {
    const half = (near + far) / 2;
    if (stand(half).fits) far = half;
    else near = half;
  }
  const seen = stand(far);
  // In the middle from side to side, and a touch below it from top to bottom, with room for its shadow.
  camera.setViewOffset(size.width, size.height, ((seen.x[0] + seen.x[1]) / 4) * size.width, (-(seen.y[0] + seen.y[1]) / 4 - 0.02) * size.height, size.width, size.height);

  key.position.set(-reach * 1.6, reach * 3, reach * 1.9);
  key.shadow.camera.left = key.shadow.camera.bottom = -reach * 1.6;
  key.shadow.camera.right = key.shadow.camera.top = reach * 1.6;
  key.shadow.camera.near = reach * 0.1;
  key.shadow.camera.far = reach * 9;
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = reach * 0.004;
  rim.position.set(reach * 2, reach * 1.4, -reach * 2.4);
  ground.scale.setScalar(reach * 30);
  renderer.render(scene, camera);
  scene.remove(turned);
  // The best that weighs no more than a picture may.
  for (const quality of [0.92, 0.85, 0.75, 0.6]) {
    const blob = await new Promise((done) => renderer.domElement.toBlob(done, "image/webp", quality));
    if (blob?.type === "image/webp" && blob.size <= most) return base64Of(blob);
  }
  throw new Error(`${note.d}: its picture would weigh more than ${most} bytes`);
}

/** Every picture on one sheet, each with its title, to look at together. */
async function sheet(all) {
  const across = 6;
  const cell = { width: 384, height: 288, words: 40, gap: 14 };
  const c = document.createElement("canvas");
  c.width = across * (cell.width + cell.gap) + cell.gap;
  c.height = Math.ceil(all.length / across) * (cell.height + cell.words + cell.gap) + cell.gap;
  const g = c.getContext("2d");
  g.fillStyle = "#0a0f1a";
  g.fillRect(0, 0, c.width, c.height);
  g.font = "600 20px system-ui, sans-serif";
  g.imageSmoothingQuality = "high";
  for (const [i, one] of all.entries()) {
    const x = cell.gap + (i % across) * (cell.width + cell.gap);
    const y = cell.gap + Math.floor(i / across) * (cell.height + cell.words + cell.gap);
    const bytes = Uint8Array.from(atob(one.base64), (ch) => ch.charCodeAt(0));
    g.drawImage(await createImageBitmap(new Blob([bytes], { type: "image/webp" })), x, y, cell.width, cell.height);
    g.fillStyle = "#e6ecf7";
    g.fillText(one.title, x + 4, y + cell.height + 27);
  }
  return base64Of(await new Promise((done) => c.toBlob(done, "image/png")));
}

window.itemPictures = { draw, sheet };
