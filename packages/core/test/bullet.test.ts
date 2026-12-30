import { describe, expect, it } from "vitest";
import { buildItem, buildShot, BULLET_LIMITS, bulletAt, bulletTakes, finalizeEvent, flownAs, GRAVITY, itemProblems, parseItem, parseShot, PLAY_LIMITS, SEND_BULLET_LIMITS, shotAt } from "../src/index.js";
import { TEST_KEY_1 } from "./helpers.js";

const BULLET = { speed: 920, slows: 0.03544, lift: 0.0016, spread: 0.0003 };
const H = "a".repeat(64);
const item = (sends: object) => ({ d: "rifle", title: "Rifle", model: { url: `https://items.example/${H}.glb`, sha256: H }, size: [0.06, 0.28, 0.88] as [number, number, number], script: { url: `https://items.example/${H}.js`, sha256: H }, sends: [{ name: "tracer", model: { url: `https://items.example/${H}.glb`, sha256: H }, size: [0.01, 0.01, 0.03], speed: 40, spread: 0.004, lift: 0.031, stick: 0.05, ...sends }], now: 1 }) as never;

describe("a bullet", () => {
  // Metres: seconds, metres a second, and centimetres above (+) or below (-) the sight's line, which runs 6.5 cm above the
  // barrel and is met at 50 m. Reckoned apart from this, in small steps, by the drag that is measured (RIFLE-REAL, 509).
  const table: [number, number, number, number, number][] = [
    [10, 0.011, 909, -4.9, 0.1],
    [25, 0.028, 893, -2.9, 0.1],
    [50, 0.056, 867, 0, 0.1],
    [100, 0.116, 815, 3.2, 0.2],
    [200, 0.246, 717, -1.9, 0.4],
    [300, 0.396, 626, -26, 1],
    [500, 0.767, 462, -160, 5],
  ];
  it("is where the table says, at every distance of it", () => {
    for (const [far, seconds, speed, over, near] of table) {
      const t = bulletTakes(BULLET.speed, BULLET.slows, far);
      const at = bulletAt(BULLET.speed, BULLET.slows, t);
      expect(at.way, `${far} m`).toBeCloseTo(far, 6);
      expect(t, `${far} m`).toBeCloseTo(seconds, 2);
      expect(Math.abs(at.speed - speed), `${far} m: ${at.speed} m/s`).toBeLessThan(2);
      expect(Math.abs(100 * (BULLET.lift * far - 0.065 - at.fall) - over), `${far} m: ${100 * (BULLET.lift * far - 0.065 - at.fall)} cm`).toBeLessThan(near);
    }
  });

  it("agrees with small steps of the same drag, falling included", () => {
    const [x, y, v] = [[0, 0], [0, 0], [BULLET.speed, 0]] as [number[], number[], number[]];
    const dt = 1e-5;
    for (let t = 0; t < 0.4; t += dt) {
      const speed = Math.hypot(v[0]!, v[1]!);
      const slowed = BULLET.slows * Math.sqrt(speed);
      v[0]! -= slowed * v[0]! * dt;
      v[1]! -= (slowed * v[1]! + GRAVITY) * dt;
      x[0]! += v[0]! * dt;
      y[0]! += v[1]! * dt;
    }
    const [, down, along] = shotAt({ from: [0, 0, 0], velocity: [0, 0, -BULLET.speed], slows: BULLET.slows }, 0.4);
    expect(-along).toBeCloseTo(x[0]!, 0);
    expect(Math.abs(down - y[0]!)).toBeLessThan(0.02);
  });

  it("leaves everything else to the byte as it flew before", () => {
    const shot = { from: [1.234, 1.4, -2.5] as [number, number, number], velocity: [3.3, 2.1, -37.7] as [number, number, number] };
    for (const slows of [undefined, 0]) for (const t of [0, 0.013, 0.5, 1.7, 4.99]) {
      expect(shotAt({ ...shot, slows }, t)).toEqual([shot.from[0] + shot.velocity[0] * t, shot.from[1] + shot.velocity[1] * t - 0.5 * GRAVITY * t * t, shot.from[2] + shot.velocity[2] * t]);
    }
  });

  it("goes as fast as its item says, and nothing else goes over 40", () => {
    const said = buildShot({ id: 4, name: "tracer", from: [0, 1, 0], velocity: [0, 0, -920], stick: 0.05, slows: BULLET.slows })!;
    expect(said).toBe("shot:4,tracer,0,1,0,0,0,-920,0.05");
    // Read by one who doesn't know the item yet, and then as the item lets it.
    const read = parseShot(said, BULLET_LIMITS.speed)!;
    expect(flownAs(read, BULLET)).toEqual({ ...read, velocity: [0, 0, -920], slows: BULLET.slows });
    expect(flownAs(read, { ...BULLET, speed: 300 }).velocity[2]).toBeCloseTo(-300, 6);
    const dart = flownAs(read);
    expect([dart.velocity[2], dart.slows]).toEqual([-PLAY_LIMITS.speed, undefined]);
    // An older kit reads the same words, and flies it at 40.
    expect(parseShot(said)!.velocity).toEqual([0, 0, -PLAY_LIMITS.speed]);
    expect(Math.hypot(...parseShot("shot:1,dart,0,1,0,0,0,-90000,3", BULLET_LIMITS.speed)!.velocity)).toBeCloseTo(BULLET_LIMITS.speed, 3);
  });

  it("is said in one word of its item's note, whole or not at all, beside the numbers an older kit flies it by", () => {
    expect([SEND_BULLET_LIMITS.speed, SEND_BULLET_LIMITS.slows, SEND_BULLET_LIMITS.spread]).toEqual([BULLET_LIMITS.speed, BULLET_LIMITS.slows, PLAY_LIMITS.spread]);
    const event = finalizeEvent(buildItem(item({ bullet: BULLET }))!, TEST_KEY_1);
    const tag = event.tags.find((t) => t[0] === "sends")!;
    expect(tag.slice(6)).toEqual(["speed=40", "stick=0.05", "spread=0.004", "lift=0.031", "bullet=920,0.03544,0.0016,0.0003"]);
    expect(parseItem(event)!.sends[0]).toMatchObject({ speed: 40, lift: 0.031, bullet: BULLET });
    for (const word of ["bullet=920,0.03544,0.0016", "bullet=1200,0.03544,0.0016,0.0003", "bullet=920,0,0,0", "bullet=920,0.03544,0.0016,0.0003,1", "bullet=920,,0,0", "bullet=fast"]) {
      const read = parseItem({ ...event, tags: event.tags.map((t) => (t === tag ? [...tag.slice(0, -1), word] : t)) })!.sends[0]!;
      expect([read.bullet, read.speed], word).toEqual([undefined, 40]);
    }
    expect(itemProblems(item({ bullet: { ...BULLET, speed: 2000 } })).errors.map((e) => e.code)).toEqual(["bullet"]);
    expect(buildItem(item({ bullet: { speed: 920 } }))).toBeNull();
  });
});
