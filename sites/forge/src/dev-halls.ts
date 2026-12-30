/**
 * The dev world's five halls as one hall of doors (nswp-sdk's `DoorHall`), so that together they keep to one hall's
 * limits on doors standing and pictures shown. Each is the kit's own hall with only its first rows fed, until somebody
 * walks up to it: then it gets all of its doors and the others give theirs up. A door that isn't standing is an unlit
 * arch in its place, so no hall ever looks empty and nothing moves when it lights up.
 */
import * as THREE from "three";
import { AtlasLabel, createDoorHall, HALL_DOORS_MOST, HALL_WALL_X, HALL_WALLS_PAST_END, setLabelText,
  type DoorHall, type HallDevice, type HallDoor } from "nswp-sdk/three";
import { createGlowWalls, wireFrameGeometry } from "nswp-sdk/home";
import { kitDoor, type DevDoor, type DevHall } from "./dev-list.js";
import { BACK, DEEP, endOf, LOWER, FIRST, fromHall, hallAt, inHall, onEntrance, onHallFloor, RADIUS, shares, SIDE, signLevel, SPACING, turnOf } from "./dev-plan.js";

/** What a sign says: the name, and its line over at most two rows. Never an address. */
export function signWords(name: string, line: string, most = 42): string {
  if (line.length <= most) return name + "\n" + line;
  const middle = line.length / 2;
  const at = [...line.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? most;
  return name + "\n" + line.slice(0, at) + "\n" + line.slice(at + 1);
}

/** The kit's plate behind a sign is always 2.2 m wide. Here it is as wide as the words, which then stand over the middle of their door. */
function fitted(sign: THREE.Sprite, ink: string) {
  if (!(sign instanceof AtlasLabel)) return;
  const { maker } = sign, per = sign.scale.x / sign.canvas.width, font = (row: number) => (row ? "44px" : "bold 56px") + " system-ui, sans-serif";
  maker.paint = (canvas, text) => {
    const g = canvas.getContext("2d")!, rows = text.split("\n");
    const wide = Math.max(...rows.map((row, i) => { g.font = font(i); return g.measureText(row).width; }));
    canvas.width = Math.min(1024, Math.ceil(wide) + 80);
    canvas.height = 64 + rows.length * 72;
    g.fillStyle = "rgba(10,12,18,0.72)";
    g.beginPath();
    g.roundRect(0, 0, canvas.width, canvas.height, 32);
    g.fill();
    g.fillStyle = ink;
    g.textBaseline = "top";
    rows.forEach((row, i) => { g.font = font(i); g.fillText(row, 40, 32 + i * 72, canvas.width - 80); });
  };
  maker.shape = (it, canvas) => void it.scale.set(canvas.width * per, canvas.height * per, 1);
}

export interface DevHalls extends DoorHall {
  /** The hall somebody is in or before, or -1 at the entrance. */
  readonly active: number;
  /** The door the kit's own knows by this, for the menu's list. */
  asHallDoor(door: DevDoor): HallDoor;
  devDoorOf(door: HallDoor): DevDoor | undefined;
}

export function createDevHalls(o: { halls: readonly DevHall[]; doors: readonly DevDoor[]; device(): HallDevice; motion(): boolean; text: string }): DevHalls {
  const group = new THREE.Group();
  group.name = "dev-halls";
  const here = new URL("/dev/", location.origin).href;
  /** What the page is told of a door. Its own address is what its way in uses, never drawn. */
  const told = new Map<DevDoor, HallDoor>(), devOf = new Map<HallDoor, DevDoor>(), byWay = new Map<unknown, HallDoor>();
  /** What the kit's hall is given: the same, under an address of this page, so no doorway takes another shape or says where it is. */
  const fed = new Map<DevDoor, HallDoor>();
  for (const d of o.doors) {
    const page = kitDoor(d), inside: HallDoor = { ...page, destination: { url: here } };
    told.set(d, page);
    devOf.set(page, d);
    fed.set(d, inside);
    byWay.set(inside.destination, page);
  }
  const color = new THREE.Color();
  const rows = o.halls.map((hall, i) => {
    const doors = o.doors.filter((d) => d.hall === hall.id), place = new THREE.Group();
    place.position.set(Math.sin(turnOf(i)) * RADIUS, 0, -Math.cos(turnOf(i)) * RADIUS);
    place.rotation.y = -turnOf(i);
    group.add(place);
    const walls = createGlowWalls({ color: hall.color, motes: 40, motion: o.motion,
      runs: [{ at: [0, 0], half: HALL_WALL_X, length: endOf(doors.length) + HALL_WALLS_PAST_END, closed: true }] });
    place.add(walls.group);
    return { hall, doors, place, walls, live: null as DoorHall | null, given: 0, more: null as (() => void) | null };
  });
  // Round the back of the entrance, from the first hall's outer side to the last one's.
  const round = createGlowWalls({ color: rows[2]!.hall.color, motes: 60, motion: o.motion, segments: Array.from({ length: 18 }, (_, i) => {
    const at = (n: number): [number, number] => {
      const a = Math.min(1, Math.max(0, (n - 1) / 16)) * Math.PI;
      return [Math.cos(a) * BACK, n % 18 ? Math.sin(a) * BACK + DEEP : 0];
    };
    return { from: at(i), to: at(i + 1) };
  }) });
  group.add(round.group);

  // Every door's place, in one draw. A hall ends at its wall: an arch there led nowhere.
  const places = rows.flatMap((r, i) => r.doors.map((_, k) => ({ i, k })));
  const arches = new THREE.InstancedMesh(wireFrameGeometry(), new THREE.MeshBasicMaterial({ toneMapped: false }), places.length);
  arches.name = "dev-arches";
  arches.frustumCulled = false;
  arches.raycast = () => {};
  const still = new THREE.Matrix4(), turned = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), nought = new THREE.Vector3(0, 0, 0), spot = new THREE.Vector3();
  let drawn = "";
  const drawArches = () => {
    // Which of its doors stand, by where they do: the kit's hall lays them out as we do.
    const lit = rows.map((r) => new Set(r.live?.gates().map(({ group: { position: p } }) => Math.round((-p.z - FIRST) / SPACING) * 2 + (p.x > 0 ? 1 : 0))));
    const now = lit.map((s) => [...s].join()).join("|");
    if (now === drawn) return;
    drawn = now;
    places.forEach(({ i, k }, n) => {
      const side = k % 2 ? 1 : -1, stands = lit[i]!.has(k);
      const [x, z] = fromHall(i, side * SIDE, -(FIRST + Math.floor(k / 2) * SPACING));
      turned.setFromAxisAngle(up, -turnOf(i) - (side * Math.PI) / 2);
      arches.setMatrixAt(n, still.compose(spot.set(x, 0, z), turned, stands ? nought : one));
      arches.setColorAt(n, color.set(rows[i]!.hall.color).multiplyScalar(0.3));
    });
    arches.instanceMatrix.needsUpdate = true;
    if (arches.instanceColor) arches.instanceColor.needsUpdate = true;
  };
  group.add(arches);

  const watchers = new Set<() => void>();
  const changed = () => { for (const fn of [...watchers]) fn(); };
  /**
   * The kit's signs name a door's address too, and further down a hall they stand on one another. Here one says what
   * there is to see, and only near enough to be read: whole, then the name alone, then nothing (`signLevel`), each
   * faded into the next as one walks.
   */
  type Said = { sign: THREE.Sprite; words: [string, string]; level: 0 | 1 | 2; ink: number; y: number };
  const said = new WeakMap<THREE.Object3D, Said>();
  const letter = (live: DoorHall, hall: number, head: THREE.Vector3, dt: number) => {
    const along = inHall(hall, head.x, head.z)[1];
    for (const gate of live.gates()) {
      let s = said.get(gate.group);
      if (!s) {
        const door = live.doorOf(gate), sign = gate.group.children.find((c): c is THREE.Sprite => (c as THREE.Sprite).isSprite);
        if (!door || !sign) continue;
        fitted(sign, o.text);
        said.set(gate.group, (s = { sign, words: [door.label, signWords(door.label, door.why ?? "")], level: 0, ink: 0, y: sign.position.y }));
      }
      const want = hall === active ? signLevel(Math.abs(along - gate.group.position.z), s.level) : 0, step = o.motion() ? dt * 5 : 1;
      if (s.level !== want && (s.ink -= step) <= 0) s.level = want;
      if (s.level === want) s.ink = want ? Math.min(1, Math.max(0, s.ink) + step) : 0;
      if (s.level) setLabelText(s.sign, s.words[s.level - 1]!);
      // A name alone hangs a little lower: clear of the whole sign before it.
      s.sign.position.y = s.y - (s.level === 1 ? LOWER : 0);
      s.sign.visible = s.ink > 0;
      s.sign.material.opacity = Math.max(0, s.ink);
    }
  };
  let active = -1, disposed = false;
  const fill = (i: number, want: number) => {
    const r = rows[i]!;
    r.given = want;
    if (r.live) return r.more?.();
    const live: DoorHall = (r.live = createDoorHall({
      look: "neon", color: r.hall.color, textColor: o.text, device: o.device, motion: o.motion, endWords: () => null,
      // Names readable from far off are lettered here (`letter`), so the kit's own stay out.
      farNames: false,
      // The large pictures are for the hall one is in.
      get sharpen() { return active === i ? "near" as const : "never" as const; },
      async feed(cursor) {
        const from = Number(cursor ?? 0);
        while (r.live === live && r.given <= from) await new Promise<void>((go) => { r.more = go; });
        const to = Math.max(from, r.given);
        return { doors: r.doors.slice(from, to).map((d) => fed.get(d)!), next: to < r.doors.length ? String(to) : null };
      },
    }));
    // Its own end stands where its fed doors end. Ours stands where the hall does.
    live.group.getObjectByName("hall-beyond")!.visible = false;
    live.onGates(changed);
    r.place.add(live.group);
  };
  const empty = (i: number) => {
    const r = rows[i]!, { live, more } = r;
    r.live = r.more = null;
    r.given = 0;
    live?.dispose();
    more?.();
  };

  const eachLive = <T,>(fn: (live: DoorHall) => T | null | false | undefined): T | null => {
    for (const r of rows) { const got = r.live && fn(r.live); if (got) return got; }
    return null;
  };
  const canStand = (x: number, z: number) => onEntrance(x, z) || rows.some((r, i) => onHallFloor(i, r.doors.length, x, z));
  const info = (): ReturnType<DoorHall["info"]> => {
    const all = rows.flatMap((r) => (r.live ? [r.live.info()] : [])), sum = (of: (x: (typeof all)[number]) => number) => all.reduce((n, x) => n + of(x), 0);
    const want = shares(rows.map((r) => r.doors.length), HALL_DOORS_MOST[o.device()], active);
    return { doors: o.doors.length, gates: sum((x) => x.gates), pictures: sum((x) => x.pictures), softs: sum((x) => x.softs), still: sum((x) => x.still),
      asking: false, state: "done", says: null, to: Math.max(...rows.map((r) => Math.ceil(r.doors.length / 2))), arriving: sum((x) => x.arriving),
      end: { at: 0, to: 0 }, walls: null, names: [], time: Math.max(0, ...all.map((x) => x.time)),
      // At the far end of a longer hall with an odd number of doors, one row holds a single door.
      settled: rows.every((r, i) => { const stand = r.live?.info().gates ?? 0; return stand === want[i] || (stand === want[i]! - 1 && r.doors.length > stand && r.doors.length % 2 === 1); }) };
  };
  return {
    group, canStand,
    canStandThrough: (x, z) => canStand(x, z) || !!eachLive((h) => h.canStandThrough(x, z)),
    get active() { return active; },
    update(dt, head, camera) {
      if (disposed) return;
      active = hallAt(head.x, head.z, active);
      const want = shares(rows.map((r) => r.doors.length), HALL_DOORS_MOST[o.device()], active);
      // Room is made first, then one hall a frame takes it, the one they stand in before any other.
      // The one they stand in has its whole list: the kit's hall itself stands no more of it than fit.
      if (active >= 0) want[active] = rows[active]!.doors.length;
      const over = rows.flatMap((r, i) => (r.given > want[i]! ? [i] : []));
      if (over.length) over.forEach(empty);
      else {
        const grows = [active, 2, 1, 3, 0, 4].find((i) => i >= 0 && rows[i]!.given < want[i]!);
        if (grows !== undefined) fill(grows, want[grows]!);
      }
      rows.forEach((r, i) => {
        r.walls.update(dt);
        r.live?.update(dt, head, camera);
        if (r.live) letter(r.live, i, head, dt);
      });
      round.update(dt);
      drawArches();
    },
    gates: () => rows.flatMap((r) => r.live?.gates() ?? []),
    onGates(fn) { watchers.add(fn); return () => void watchers.delete(fn); },
    // Nothing is asked about these doors anywhere: no ratings, no listing.
    onPage: () => () => {},
    doorOf: (gate) => { const door = eachLive((h) => h.doorOf(gate)); return door ? byWay.get(door.destination) ?? null : null; },
    seeWhereItLeads(gate) { for (const r of rows) if (r.live?.doorOf(gate)) r.live.seeWhereItLeads(gate); },
    again() { rows.forEach((_, i) => empty(i)); },
    info,
    dispose() {
      if (disposed) return;
      disposed = true;
      rows.forEach((r, i) => { empty(i); r.walls.dispose(); });
      round.dispose();
      arches.dispose();
      (arches.material as THREE.Material).dispose();
      group.removeFromParent();
      watchers.clear();
    },
    asHallDoor: (door) => told.get(door)!,
    devDoorOf: (door) => devOf.get(door),
  };
}
