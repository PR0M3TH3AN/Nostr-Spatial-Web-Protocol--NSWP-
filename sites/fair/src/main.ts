/**
 * The Fair, a graybox (docs/plans/worlds-studio.md): a night fair of stalls round a green. It exists to find out
 * what a place of small games feels like to stand in, and where the kit stops a maker. Nothing here is finished:
 * shapes are plain, there are no sounds of its own, and what is won is kept for the visit only.
 *
 *   - West, the shooting gallery: played with the dart blaster a visitor holds (items are in play here). The round
 *     starts with their first dart from the counter and runs thirty seconds.
 *   - East, the cans: three balls at six cans. In a headset a ball is taken with the grip and thrown; at a desk and
 *     on a phone a press on a can lobs one at it (the kit has no throw there yet).
 *   - In the middle, the bandstand: a stage laid out as a venue for a choir and an orchestra. Nobody performs yet.
 *   - North, the prize shelf: a hat for each stall, offered once its line is beaten.
 */
import * as THREE from "three";
import { addBench, addLamp, MeshBuilder } from "nswp-sdk/home";
import { startWorld } from "../../shared/world.js";

type V3 = [number, number, number];

const GREEN: [number, number] = [0, -6];
/** The gallery: its counter runs north to south along this x; visitors stand east of it, targets are west. */
const COUNTER_X = -8;
const TARGET_X = -13.6;
const ROUND = 30;
const GALLERY_PRIZE = 10;
/** Each target is up for UP seconds of every EVERY, each from its own start: the same pattern for every visitor. */
const EVERY = 5;
const UP = 2.2;
/** The cans: a shelf at this x, thrown at from behind a line. */
const CANS_X = 9;
const LINE_X = 6.4;
const BALLS: [number, number] = [6.1, -5];
const SHELF_TOP = 1.02;
const CAN = { r: 0.06, h: 0.17 };
const BALL = 0.065;
/**
 * The bandstand's stage, in the world's own metres: half its width, its back and front edges (z), its riser's height,
 * and where the orchestra's ground ends towards the audience. A choir of twelve is about 7.4 m by 2.5 m with one
 * riser; an orchestra wants another 4 to 6 m in front (the agents session's numbers, 2026-12-04).
 */
const STAGE = { half: 4, north: -11, south: -8, riser: 0.3, pit: -3.4 };

void startWorld({
  site: "fair",
  title: "The Fair",
  // What this world offers to put in a visitor's bag, as its world.json's items_offered says (the build checks the
  // two agree): the dart blaster the gallery is played with, and the two hats that are its prizes.
  itemsOffered: ["37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:dart-blaster", "37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:party", "37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:crown"],
  // Items work here: what a visitor's blaster sends flies, sticks and is counted (protocol/17-items.md).
  items: "play",
  boards: [
    { id: "gallery", title: "Shooting gallery", order: "high", format: "number" },
    { id: "cans", title: "Cans", order: "high", format: "number" },
  ],
  achievements: [
    { id: "first-hit", title: "Bullseye", about: "Hit a target at the shooting gallery" },
    { id: "gallery-prize", title: "Sharp eye", about: `Hit ${GALLERY_PRIZE} targets in one round` },
    { id: "cans-prize", title: "Clean sweep", about: "Knock all six cans down with three balls" },
  ],
  purpose: "A night fair, as a graybox. West: the shooting gallery. East: the cans. Beat a stall and its prize is on the shelf to the north.",
  palette: { ground: 0x07060f, accent: 0xffc24a, text: "#fff2d8" },
  entryPoints: { "main-entrance": { position: [0, 0, 12], yaw: 0, places: [{ position: [-1.2, 0, 12], yaw: 0 }, { position: [1.2, 0, 12], yaw: 0 }, { position: [-2.4, 0, 12], yaw: 0 }, { position: [2.4, 0, 12], yaw: 0 }, { position: [0, 0, 13.2], yaw: 0 }, { position: [-1.2, 0, 13.2], yaw: 0 }, { position: [1.2, 0, 13.2], yaw: 0 }] } },
  doors: [
    { to: "arcade", label: "The Arcade", position: [-3.2, 0, -21] },
    { to: "grove", label: "The Grove", position: [3.2, 0, -21] },
  ],
  middle: GREEN,
  reach: 23,
  welcome: [-3.4, 2.5, 7],
  quiet: true,
  build(kit) {
    const fair = kit.builder;
    const [gx, gz] = GREEN;
    let now = 0;

    // ---- The ground plan: a midway from the way in to the green, and on the green a bandstand built as a venue
    // (docs/plans/worlds-studio.md, "the bandstand as a venue"): a stage for a choir of twelve, about 8 m across and
    // 3 m deep with one riser, room in front of it for an orchestra, a conductor's spot before that, and benches in
    // an arc for an audience. Nobody performs here yet: the marks are where performers would stand, and stand in
    // for the stage's places as data, which are the agents session's to give.
    fair.at();
    for (const x of [-1.7, 1.7]) fair.line([x, 0.012, 10.5], [x, 0.012, 4.6], 0.05, [0, 1, 0], { glow: 0.7 });
    const [sw, sn, ss] = [STAGE.half, STAGE.north, STAGE.south];
    for (const [a, b] of [[[-sw, sn], [sw, sn]], [[sw, sn], [sw, ss]], [[sw, ss], [-sw, ss]], [[-sw, ss], [-sw, sn]]] as const) fair.line([a[0], 0.012, a[1]], [b[0], 0.012, b[1]], 0.06, [0, 1, 0], { glow: 0.6 });
    // The riser along the back, and a post at each corner.
    fair.box([sw * 2, STAGE.riser, 1], [0, STAGE.riser / 2, sn + 0.5], { bevel: 0.02, glow: 0.1 });
    for (const [x, z] of [[-sw - 0.2, sn - 0.2], [sw + 0.2, sn - 0.2], [-sw - 0.2, ss + 0.2], [sw + 0.2, ss + 0.2]] as const) fair.lathe([[0.16, 0], [0.16, 0.06], [0.06, 0.1], [0.05, 2.9], [0.14, 2.96], [0.0005, 3.15]], [x, 0, z], 6, (row) => (row === 4 ? { glow: 0.9 } : { shade: 1 }));
    // Twelve places: six on the riser, six before it. Then the orchestra's ground and the conductor's spot.
    for (let i = 0; i < 6; i++) {
      const x = -3.3 + i * 1.32;
      fair.lathe([[0.13, STAGE.riser + 0.012], [0.0005, STAGE.riser + 0.012]], [x, 0, sn + 0.5], 10, () => ({ glow: 0.5 }));
      fair.lathe([[0.13, 0.012], [0.0005, 0.012]], [x, 0, sn + 1.9], 10, () => ({ glow: 0.5 }));
    }
    fair.line([-5, 0.012, STAGE.pit], [5, 0.012, STAGE.pit], 0.04, [0, 1, 0], { glow: 0.35 });
    fair.lathe([[0.45, 0.014], [0.36, 0.014]], [0, 0, STAGE.pit + 0.8], 20, () => ({ glow: 0.8 }));
    // The audience: four benches in an arc, all facing the stage, with an aisle up the middle.
    for (const turn of [-54, -22, 22, 54]) {
      const a = (turn * Math.PI) / 180;
      addBench(fair.at([Math.sin(a) * 6.6, 0, STAGE.pit + Math.cos(a) * 6.6], turn + 180), kit.soft);
    }
    for (const [x, z] of [[-2.6, 9.5], [2.6, 9.5], [-7.6, 1], [7.6, 1], [-5.5, -13], [5.5, -13]] as const) {
      addLamp(fair.at([x, 0, z]));
      kit.halo([x, 1.64, z]);
    }
    fair.at();

    /** A board that faces its reader, written again whenever what it says changes. */
    const boards: THREE.Sprite[] = [];
    const board = (at: V3, width: number) => {
      let sprite = kit.sign("", "", at, width);
      let said = "";
      boards.push(sprite);
      return (heading: string, text: string) => {
        if (said === `${heading}\n${text}`) return;
        said = `${heading}\n${text}`;
        kit.scene.remove(sprite);
        sprite.material.map?.dispose();
        sprite.material.dispose();
        boards.splice(boards.indexOf(sprite), 1);
        sprite = kit.sign(heading, text, at, width);
        boards.push(sprite);
      };
    };

    // ---- The prize shelf: a plinth for each stall's prize. A prize is a plain shape standing in for its hat, and is
    // offered (kit.offerItem) only once its stall's line is beaten, for this visit.
    const prizes = ([["party", -1.2], ["crown", 1.2]] as const).map(([name, x]) => {
      fair.at([x, 0, -15]);
      fair.lathe([[0.3, 0], [0.3, 0.06], [0.2, 0.1], [0.2, 0.86], [0.26, 0.9], [0.26, 0.94], [0.0005, 0.94]], [0, 0, 0], 8, (row) => (row === 4 ? { glow: 0.7 } : { shade: 1 }));
      const shape = new MeshBuilder().at();
      shape.tone = kit.accent.clone();
      shape.light = kit.accent.clone();
      if (name === "party") shape.lathe([[0.0005, 0], [0.07, 0], [0.0005, 0.21]], [0, 0, 0], 10, (row) => (row === 1 ? { glow: 0.8 } : { shade: 1 }));
      else shape.lathe([[0.075, 0], [0.095, 0], [0.095, 0.08], [0.075, 0.08], [0.075, 0]], [0, 0, 0], 12, (row) => (row === 1 ? { glow: 0.8 } : { shade: 1 }));
      const thing = shape.build(kit.alloy({ gloss: 0.9 }));
      thing.name = `fair-prize-${name}`;
      thing.position.set(x, 0.96, -15);
      thing.visible = false;
      kit.scene.add(thing);
      return { name, thing, won: false, item: `37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:${name}` };
    });
    const prizeBoard = board([0, 2.5, -15.6], 2.6);
    const showPrizes = () => prizeBoard("Prizes", prizes.map((p) => `${p.name === "party" ? "Gallery" : "Cans"}: ${p.won ? "won, take it" : "not yet"}`).join(". ") + ".");
    showPrizes();
    board([-6.2, 2.3, STAGE.south], 2.4)("Bandstand", "Nothing is on tonight. A stage for a choir of twelve and a conductor, with room in front for an orchestra.");
    const win = (name: "party" | "crown") => {
      const prize = prizes.find((p) => p.name === name)!;
      if (prize.won) return;
      prize.won = true;
      prize.thing.visible = true;
      kit.offerItem(prize.thing, prize.item);
      kit.sound("notice");
      kit.controls.say(name === "party" ? "A prize: the party hat is on the shelf to the north." : "A prize: the crown is on the shelf to the north.");
      kit.note("prizes", prizes.filter((p) => p.won).map((p) => p.name));
      showPrizes();
    };

    // ---- The shooting gallery.
    fair.at([COUNTER_X, 0, gz]);
    fair.box([0.5, 1, 6.4], [0, 0.5, 0], { bevel: 0.02, panel: { margin: 0.14, depth: 0.02, glow: 0.5, faces: "x+" } });
    fair.at([-14.4, 0, gz]);
    fair.box([0.3, 3.4, 8.4], [0, 1.7, 0], { shade: 0.8 });
    for (const z of [gz - 4.2, gz + 4.2]) {
      fair.at([-11.3, 0, z]);
      fair.box([6.5, 3.4, 0.3], [0, 1.7, 0], { shade: 0.9 });
    }
    // The blaster, to take: a plain block on the counter standing in for it until it is in hand.
    const crate = new MeshBuilder().at();
    crate.tone = kit.soft.clone();
    crate.light = kit.accent.clone();
    crate.box([0.34, 0.16, 0.2], [0, 0.08, 0], { bevel: 0.02, glow: 0.35 });
    const blaster = crate.build(kit.alloy({ gloss: 0.7 }));
    blaster.name = "fair-blaster";
    blaster.position.set(COUNTER_X + 0.05, 1.0, gz + 2.4);
    kit.scene.add(blaster);
    kit.halo([COUNTER_X + 0.05, 1.25, gz + 2.4], 0.9);
    kit.offerItem(blaster, "37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:dart-blaster");

    // Ten targets, two rows of five, each a disc facing the counter. A target that is down is below the ground: it
    // stays a seen mesh, since the kit looks again for what is solid to a dart only every second and a half.
    const disc = new MeshBuilder().at();
    disc.tone = kit.soft.clone();
    disc.light = kit.accent.clone();
    disc.lathe([[0.0005, 0], [0.26, 0], [0.26, 0.04], [0.17, 0.04], [0.09, 0.04], [0.0005, 0.04]], [0, 0, 0], 20, (row) => (row === 4 ? { glow: 1 } : row === 2 ? { glow: 0.55 } : { shade: 0.8 }));
    const discShape = disc.geometry();
    const discMetal = kit.alloy({ gloss: 0.6 });
    const targets = Array.from({ length: 10 }, (_, i) => {
      const mesh = new THREE.Mesh(discShape, discMetal);
      mesh.name = `fair-target-${i}`;
      mesh.rotation.z = -Math.PI / 2;
      const y = i < 5 ? 1.25 : 2.0;
      const z = gz - 2.6 + (i % 5) * 1.3 + (i < 5 ? 0 : 0.3);
      mesh.position.set(TARGET_X, y, z);
      kit.scene.add(mesh);
      // Where in its five seconds this one comes up, and the window it was last hit in.
      return { mesh, y, phase: (i * 1.37) % EVERY, hitIn: -1 };
    });
    const galleryBoard = board([-11, 3.9, gz], 3.6);
    const gallery = { running: false, startedAt: 0, hits: 0, best: 0, restUntil: 0, left: -1 };
    const atCounter = () => kit.head.x < COUNTER_X + 3.2 && kit.head.x > COUNTER_X && Math.abs(kit.head.z - gz) < 4.4;
    const showGallery = () => {
      const best = gallery.best ? ` Best this visit: ${gallery.best}.` : "";
      if (gallery.running) galleryBoard("Shooting gallery", `${gallery.hits} hit. ${gallery.left} s left.${best}`);
      else galleryBoard("Shooting gallery", `Take the blaster from the counter. Your first dart starts thirty seconds. ${GALLERY_PRIZE} hits wins a hat.${best}`);
      kit.note("gallery", { running: gallery.running, hits: gallery.hits, best: gallery.best });
    };
    const endGallery = () => {
      gallery.running = false;
      gallery.restUntil = now + 2;
      kit.controls.setPlaying(false);
      gallery.best = Math.max(gallery.best, gallery.hits);
      kit.scores?.record("gallery", gallery.hits);
      kit.controls.say(`Time. ${gallery.hits} hit.`);
      if (gallery.hits >= GALLERY_PRIZE) {
        kit.achievements?.earn("gallery-prize");
        win("party");
      }
      for (const t of targets) t.hitIn = -1;
      showGallery();
    };
    // Each of this visitor's own darts that comes to rest: the first from the counter starts a round, and one on a
    // target that is up is a hit. The same in every way of playing, since it is the held item that fires.
    kit.play?.onLanded((landed) => {
      if (!landed.mine) return;
      if (!gallery.running) {
        if (!atCounter() || now < gallery.restUntil) return;
        gallery.running = true;
        gallery.startedAt = now;
        gallery.hits = 0;
        gallery.left = ROUND;
        kit.controls.setPlaying(true);
        kit.controls.say(`Go: ${ROUND} seconds.`);
      }
      const target = landed.on === "world" ? targets.find((t) => t.mesh === landed.object) : undefined;
      const since = now - gallery.startedAt;
      if (target && target.hitIn !== Math.floor((since + target.phase) / EVERY)) {
        target.hitIn = Math.floor((since + target.phase) / EVERY);
        gallery.hits++;
        kit.sound("land");
        if (gallery.hits === 1) kit.achievements?.earn("first-hit");
      }
      showGallery();
    });
    showGallery();
    // More than walking about, offered while a visitor is at the counter: the stick and Fire on a phone, the intense
    // way at a desk. Theirs to take or not; put away as they leave it.
    let offered: { done(): void } | null = null;

    // ---- The cans: six in a pyramid on a shelf, three balls, thrown from behind a line.
    fair.at([CANS_X, 0, gz]);
    fair.box([0.2, 0.04, 1.1], [0, SHELF_TOP - 0.02, 0], { glow: 0.2 });
    for (const z of [-0.5, 0.5]) fair.box([0.06, SHELF_TOP - 0.04, 0.06], [0, (SHELF_TOP - 0.04) / 2, z]);
    fair.at();
    fair.line([LINE_X, 0.012, gz - 1.6], [LINE_X, 0.012, gz + 1.6], 0.07, [0, 1, 0], { glow: 0.9 });
    fair.at([BALLS[0], 0, BALLS[1]]);
    fair.lathe([[0.2, 0], [0.2, 0.04], [0.06, 0.09], [0.05, 0.84], [0.24, 0.88], [0.24, 0.9], [0.0005, 0.9]], [0, 0, 0], 10, (row) => (row === 4 ? { glow: 0.6 } : { shade: 1 }));
    const tin = new MeshBuilder().at();
    tin.tone = kit.soft.clone().lerp(kit.accent, 0.35);
    tin.light = kit.accent.clone();
    tin.lathe([[0.0005, 0], [CAN.r, 0], [CAN.r, CAN.h * 0.45], [CAN.r, CAN.h * 0.55], [CAN.r, CAN.h], [0.0005, CAN.h]], [0, 0, 0], 10, (row) => (row === 2 ? { glow: 0.8 } : { shade: 1 }));
    const tinShape = tin.geometry();
    const tinMetal = kit.alloy({ gloss: 0.8 });
    // Bottom row three, then two, then one. `on` is what each stands on: it falls when either goes.
    const cans = ([[0, -0.18, []], [0, 0, []], [0, 0.18, []], [1, -0.09, [0, 1]], [1, 0.09, [1, 2]], [2, 0, [3, 4]]] as [number, number, number[]][]).map(([row, dz, on], i) => {
      const mesh = new THREE.Mesh(tinShape, tinMetal);
      mesh.name = `fair-can-${i}`;
      const home = new THREE.Vector3(CANS_X, SHELF_TOP + row * CAN.h, gz + dz);
      mesh.position.copy(home);
      kit.scene.add(mesh);
      return { mesh, home, on, down: false, fall: 0 };
    });
    const cansBoard = board([CANS_X + 2, 2.9, gz], 2.6);
    const toss = { thrown: 0, best: 0, resetAt: -1 };
    const standing = () => cans.filter((c) => !c.down).length;
    const showCans = () => {
      const best = toss.best ? ` Best this visit: ${toss.best}.` : "";
      cansBoard("Cans", `${6 - standing()} of 6 down, ${Math.max(0, 3 - toss.thrown)} balls left. All six with three balls wins a hat.${best}`);
      kit.note("cans", { down: 6 - standing(), thrown: toss.thrown });
    };
    const setUp = () => {
      for (const c of cans) {
        c.down = false;
        c.fall = 0;
        c.mesh.position.copy(c.home);
        c.mesh.rotation.set(0, 0, 0);
      }
      toss.thrown = 0;
      toss.resetAt = -1;
      showCans();
    };
    /** A can is struck: it goes, and so does whatever stood on it. */
    const knock = (i: number) => {
      const can = cans[i]!;
      if (can.down) return;
      can.down = true;
      kit.sound("grab");
      cans.forEach((c, j) => void (!c.down && c.on.some((k) => cans[k]!.down) && knock(j)));
    };
    /** A ball has been thrown and has done what it will: counted, and the turn ended after the third or the last can. */
    const thrown = () => {
      toss.thrown++;
      const down = 6 - standing();
      if (toss.thrown >= 3 || down === 6) {
        toss.best = Math.max(toss.best, down);
        kit.scores?.record("cans", down);
        kit.controls.say(down === 6 ? "All six." : `${down} of 6.`);
        if (down === 6 && toss.thrown <= 3) {
          kit.achievements?.earn("cans-prize");
          win("crown");
        }
        toss.resetAt = now + 4;
      }
      showCans();
    };
    // The balls. In a headset each is taken with the grip and leaves with the hand's own speed (the kit's throw).
    const round = new MeshBuilder().at();
    round.tone = kit.soft.clone();
    round.light = kit.accent.clone();
    round.lathe(Array.from({ length: 9 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 8) * Math.PI;
      return [Math.max(0.0005, Math.cos(a) * BALL), Math.sin(a) * BALL] as [number, number];
    }), [0, 0, 0], 12, (row) => (row === 4 ? { glow: 0.9 } : { shade: 0.9 + (row % 2) * 0.2 }));
    const ballShape = round.geometry();
    const ballMetal = kit.alloy({ gloss: 0.8 });
    const balls = [-0.14, 0, 0.14].map((dz, i) => {
      const mesh = new THREE.Mesh(ballShape, ballMetal);
      mesh.name = `fair-ball-${i}`;
      const home = new THREE.Vector3(BALLS[0], 0.9 + BALL, BALLS[1] + dz);
      mesh.position.copy(home);
      kit.scene.add(mesh);
      const ball = { mesh, home, held: false, flying: false, counted: false, was: home.clone(), restedAt: null as number | null };
      kit.grabbable(mesh, {
        release: "throw",
        reach: 0.15,
        onGrab: () => void (ball.held = true),
        onRelease: () => {
          ball.held = false;
          ball.restedAt = null;
          // A throw counts from behind the line, and only while balls are left.
          ball.flying = kit.head.x <= LINE_X + 0.3 && toss.thrown < 3 && toss.resetAt < 0;
          ball.counted = false;
          if (!ball.flying && kit.head.x > LINE_X + 0.3) kit.controls.say("Throw from behind the line.");
        },
      });
      return ball;
    });
    // At a desk and on a phone: a press on a can lobs a ball at it. The kit's own throw there (a drag, a swipe) is not
    // built, so this borrows "fire", the one meaning a press gives from any distance. A stand-in for the stall's real
    // game, which is the throw.
    const lob = { mesh: new THREE.Mesh(ballShape, ballMetal), at: -1, to: -1 };
    lob.mesh.visible = false;
    kit.scene.add(lob.mesh);
    const means = kit.controls.means([{ meaning: "fire", says: "Throw a ball at this can", things: cans.map((c) => c.mesh) }]);
    means.on("fire", (down, thing) => {
      const i = cans.findIndex((c) => c.mesh === thing);
      if (down !== true || i < 0 || lob.at >= 0 || toss.thrown >= 3 || toss.resetAt >= 0 || cans[i]!.down) return;
      if (kit.head.x > LINE_X + 0.3) return void kit.controls.say("Throw from behind the line.");
      lob.at = now;
      lob.to = i;
      lob.mesh.visible = true;
    });
    showCans();
    kit.controls.addSection({ id: "play", label: "Play", icon: "turn", note: "West, the shooting gallery: take the blaster from the counter, and your first dart starts thirty seconds. East, the cans: three balls from behind the line. Beat a stall and its prize is on the shelf to the north." });
    kit.controls.add({ id: "cans-again", section: "play", icon: "turn", label: "Set the cans up again", short: "Cans", act: setUp });

    const from = new THREE.Vector3();
    return {
      canStand: (x, z) => {
        // Behind the gallery's counter, and its walls.
        if (x < COUNTER_X + 0.55 && x > -14.9 && Math.abs(z - gz) < 4.65) return false;
        // The cans' shelf: a thin slot, so a thrown ball (which the kit stops where nobody could stand) gets close.
        if (Math.abs(x - CANS_X) < 0.12 && Math.abs(z - gz) < 0.7) return false;
        if (Math.hypot(x - BALLS[0], z - BALLS[1]) < 0.4) return false;
        // The stage's riser, and its corner posts.
        if (Math.abs(x) < STAGE.half + 0.1 && z > STAGE.north - 0.1 && z < STAGE.north + 1.1) return false;
        for (const p of prizes) if (Math.hypot(x - p.thing.position.x, z + 15) < 0.5) return false;
        return true;
      },
      update(t, dt) {
        now = t;
        // The gallery: the clock, and each target up or down by its place in the pattern.
        if (gallery.running) {
          const left = Math.max(0, Math.ceil(ROUND - (t - gallery.startedAt)));
          if (left !== gallery.left) {
            gallery.left = left;
            showGallery();
          }
          if (t - gallery.startedAt >= ROUND) endGallery();
        }
        const since = t - gallery.startedAt;
        for (const target of targets) {
          const window = Math.floor((since + target.phase) / EVERY);
          const up = !gallery.running || ((since + target.phase) % EVERY < UP && target.hitIn !== window);
          const goal = up ? target.y : -0.6;
          const at = target.mesh.position;
          at.y += Math.sign(goal - at.y) * Math.min(Math.abs(goal - at.y), dt * 7);
        }
        // The counter's offer, made as they come to it and put away as they go.
        if (atCounter() && !offered) offered = kit.controls.offer({ pad: true, intense: true, says: "The gallery is played with a stick and a Fire button, or the intense way." });
        else if (!atCounter() && offered && !gallery.running) {
          offered.done();
          offered = null;
        }
        // The cans: a lobbed ball in its arc, thrown balls meeting cans, cans falling, and the shelf set up again.
        if (lob.at >= 0) {
          const k = Math.min(1, (t - lob.at) / 0.5);
          const to = cans[lob.to]!.home;
          from.set(Math.min(kit.head.x + 0.3, LINE_X), 1.2, kit.head.z);
          lob.mesh.position.lerpVectors(from, to, k).setY(THREE.MathUtils.lerp(from.y, to.y + CAN.h / 2, k) + Math.sin(k * Math.PI) * 0.5);
          if (k >= 1) {
            lob.at = -1;
            lob.mesh.visible = false;
            knock(lob.to);
            thrown();
          }
        }
        for (const ball of balls) {
          if (ball.held || ball.mesh.position.distanceToSquared(ball.home) < 1e-8) continue;
          const at = ball.mesh.position;
          if (ball.flying) for (const [i, c] of cans.entries()) if (!c.down && Math.hypot(at.x - c.home.x, at.z - c.home.z) < 0.28 && Math.abs(at.y - (c.home.y + CAN.h / 2)) < 0.12) knock(i);
          const still = at.distanceToSquared(ball.was) < 1e-8;
          if (!still) {
            ball.was.copy(at);
            ball.restedAt = null;
          } else if (ball.restedAt === null) ball.restedAt = t;
          // Come to rest: a counted throw is counted once; then back on its stand after three seconds.
          if (still && ball.flying && !ball.counted) {
            ball.counted = true;
            ball.flying = false;
            thrown();
          }
          if ((ball.restedAt !== null && t - ball.restedAt >= 3) || at.y < -0.5 || Math.hypot(at.x - gx, at.z - gz) > 23) {
            at.copy(ball.home);
            ball.mesh.quaternion.identity();
            ball.was.copy(ball.home);
            ball.restedAt = null;
            ball.flying = false;
          }
        }
        for (const c of cans) {
          if (!c.down || c.mesh.position.y <= 0.05) continue;
          c.fall += dt;
          c.mesh.position.x += dt * 0.9;
          c.mesh.position.z += dt * (c.home.z - gz) * 4;
          c.mesh.position.y = Math.max(0.05, c.mesh.position.y - c.fall * dt * 9.8);
          c.mesh.rotation.z -= dt * 6;
        }
        if (toss.resetAt >= 0 && t >= toss.resetAt) setUp();
      },
      get hideFromPreview() {
        return [...boards];
      },
    };
  },
});
