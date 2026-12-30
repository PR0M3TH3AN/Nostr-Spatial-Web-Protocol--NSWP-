import * as T from "three";
import { FarCards, FarModels } from "./far-draw.js";
import { FarChoice, farPhase, type FarBody, type FarBook, type FarVan } from "./far-sheet.js";

export type FarMode = "auto" | "pictures" | "models";
export type FarLight = "Morning" | "Evening" | "Rain";
export const farMoods = {
  Morning: { sky: 0xb9d8e4, ground: 0xaca67a, sun: 0xffe1a3, power: 2.6, fill: 1.72, x: -5, y: 5, z: 4 },
  Evening: { sky: 0xcb9680, ground: 0x927060, sun: 0xff9462, power: 2.9, fill: 1.06, x: 6, y: 1.9, z: 1 },
  Rain: { sky: 0x81969e, ground: 0x616e68, sun: 0xb8d5ea, power: 0.85, fill: 2.15, x: -1, y: 6, z: -4 },
};
export function farMotion(i: number, b: FarBody, time: number, distance: number, out: T.Vector4) {
  // Long straights and rounded ends, at constant speed. Both views use
  // exactly the same path, clock and initial spacing.
  const run = 10.6,
    radius = 1.55,
    half = run + Math.PI * radius,
    row = Math.floor(i / 9);
  const travel = time * b.speed * (0.84 + 0.32 * ((i * 0.381966) % 1));
  const along = (travel + (((i % 9) + 0.31 + row * 0.16) * 2 * half) / 9) % (2 * half);
  const side = along < half ? 1 : -1,
    d = along % half,
    turn = Math.max(0, d - run) / radius;
  return out.set(
    side * (Math.min(run, d) - run * 0.5 + radius * Math.sin(turn)),
    -distance + side * radius * Math.cos(turn) - radius - 5.1 * row - (row ? 4.4 : 0),
    (side * Math.PI) / 2 + turn,
    farPhase(travel, b.stride, i * 0.618034),
  );
}
function farGround() {
  const data = new Uint8Array(512 * 512 * 4);
  let seed = 927;
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = (seed % 39) + (i % 256 < 132 && i >> 11 < 2 ? 216 : 198);
    data[i] = value;
    data[i + 1] = value - 3;
    data[i + 2] = value - 18;
    data[i + 3] = 255;
  }
  const map = new T.DataTexture(data, 512, 512);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(48, 48);
  const ground = new T.Mesh(new T.PlaneGeometry(320, 320), new T.MeshLambertMaterial({ map }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -45;
  return ground;
}
function farContacts() {
  const data = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    data[4 * i + 3] = Math.max(0, 1 - Math.hypot((i % 64) - 31.5, (i >> 6) - 31.5) / 32) * 160;
  }
  const map = new T.DataTexture(data, 64, 64);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    202,
  );
  mesh.frustumCulled = false;
  return mesh;
}

export class FarStage {
  readonly scene = new T.Scene();
  readonly reference;
  readonly comparison;
  readonly changing;
  readonly cards;
  readonly sun = new T.DirectionalLight();
  readonly sky = new T.HemisphereLight(0xe0efff, 0xcebaa4);
  readonly lamp = new T.PointLight(0xffb570, 0, 10);
  readonly fog = new T.FogExp2(0xb9d8e4);
  private floor = farGround();
  private shadows = farContacts();
  private drops;
  private choices = Array.from({ length: 101 }, () => new FarChoice());
  private place = new T.Vector4();
  private tmp = new T.Matrix4();
  private scale = new T.Vector3();
  private skyColor = new T.Color();
  light: FarLight = "Morning";
  distance = 25;
  count = 9;
  vanHeading = -0.64;
  mark = false;
  mode: FarMode = "pictures";
  pictures = 0;
  constructor(
    readonly bodies: FarBody[],
    readonly van: FarVan,
    book: FarBook,
  ) {
    this.reference = new FarModels(bodies, van);
    this.comparison = new FarModels(bodies, van);
    // Only fading meshes test the mask. A solid foreground object must
    // still occlude a change happening on the path behind it.
    this.changing = new FarModels(bodies, van, true);
    this.cards = new FarCards(book);
    const drops = new Float32Array(1000 * 6);
    for (let i = 0; i < 1000; i++) {
      const x = 32 * (((i * 0.618034) % 1) - 0.5),
        z = -32 * ((i * 0.41421) % 1),
        y = 13 * ((i * 0.743) % 1);
      drops.set([x, y, z, x - 0.04, y - 0.26, z], i * 6);
    }
    this.drops = new T.LineSegments(
      new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(drops, 3)),
      new T.LineBasicMaterial({ color: 0xc5e0e8, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.scene.add(
      this.floor,
      this.shadows,
      this.sun,
      this.sky,
      this.lamp,
      this.drops,
      this.reference.group,
      this.comparison.group,
      this.changing.group,
      this.cards.group,
    );
    this.scene.background = this.skyColor;
    this.scene.fog = this.fog;
    this.weather(this.light);
  }
  weather(name: FarLight) {
    this.light = name;
    const mood = farMoods[name];
    this.skyColor.set(mood.sky);
    this.fog.color.copy(this.skyColor);
    this.fog.density = name === "Rain" ? 0.01 : 0.0045;
    this.floor.material.color.set(mood.ground);
    this.sun.position.set(mood.x, mood.y, mood.z);
    this.sun.color.set(mood.sun);
    this.sun.intensity = mood.power;
    this.sky.intensity = mood.fill;
    this.lamp.intensity = name === "Morning" ? 0 : 16;
    this.drops.visible = name === "Rain";
  }
  update(time: number, dt: number, eye: T.Vector3, focal: number, headset: boolean, stereo = false) {
    const offset = stereo ? this.distance * 0.46 : 0;
    this.lamp.position.set(3, 3, -this.distance + 1);
    this.drops.position.set(0, 3 - ((time * 7) % 4), -Math.max(0, this.distance - 10));
    this.reference.begin();
    this.comparison.begin();
    this.changing.begin();
    this.cards.begin(eye, this.mark);
    this.shadows.count = 0;
    this.pictures = 0;
    for (let i = 0; i <= this.count; i++) {
      const van = i === this.count;
      const body = van ? this.van : this.bodies[i % 9];
      const p = van
        ? this.place.set(3.4, -this.distance - 6.2, this.vanHeading, 0)
        : farMotion(i, this.bodies[i % 9], time, this.distance, this.place);
      const x = p.x + offset,
        z = p.y,
        yaw = p.z,
        phase = p.w;
      const d = Math.hypot(eye.x - x, eye.z - z);
      const size = (Math.max(body.span, body.tall) * 128) / Math.max(body.width, body.height);
      const mix = this.choices[body.slot === 9 ? 100 : i].update(
        (size * focal) / Math.max(0.001, d),
        d,
        headset,
        dt,
        this.mode,
      );
      this.reference.add(body, p.x - offset, z, yaw, phase, Math.hypot(eye.x - p.x + offset, eye.z - z));
      if (mix < 1) (mix > 0 ? this.changing : this.comparison).add(body, x, z, yaw, phase, d);
      if (mix > 0) {
        this.cards.add(body, x, z, yaw, phase, mix);
        if (!van) this.pictures++;
      }
      this.tmp.makeRotationY(yaw).scale(this.scale.set(van ? 5 : body.span * 0.76, 1, van ? 3 : body.span * 0.9));
      this.shadows.setMatrixAt(this.shadows.count++, this.tmp.setPosition(x, 0.008, z));
      if (stereo) this.shadows.setMatrixAt(this.shadows.count++, this.tmp.setPosition(p.x - offset, 0.008, z));
    }
    this.reference.finish();
    this.comparison.finish();
    this.changing.finish();
    this.cards.finish();
    this.shadows.instanceMatrix.needsUpdate = true;
  }
  show(left: boolean, right: boolean) {
    this.shadows.visible=left || right;
    this.reference.group.visible = left;
    this.comparison.group.visible = this.changing.group.visible = this.cards.group.visible = right;
  }
  stats() {
    const n = this.cards.geometry.instanceCount,
      passes = Number(n > 0) + Number(this.cards.fading);
    return {
      people: this.count,
      light: this.light,
      distance: this.distance,
      pictures: this.pictures,
      models: { draws: this.reference.draws, triangles: this.reference.triangles },
      mixed: {
        draws: this.comparison.draws + this.changing.draws + passes,
        triangles: this.comparison.triangles + this.changing.triangles + 2 * n * passes,
      },
      fading: this.cards.fading,
      vanPicture: this.cards.motion.array[(n - 1) * 4 + 3] === 9,
    };
  }
  dispose() {
    this.reference.dispose();
    this.comparison.dispose();
    this.changing.dispose();
    this.cards.dispose();
    this.shadows.dispose();
    this.shadows.material.map!.dispose();
    this.floor.material.map!.dispose();
    for (const o of [this.floor, this.shadows, this.drops]) {
      o.material.dispose();
      o.geometry.dispose();
    }
    this.scene.clear();
  }
}
