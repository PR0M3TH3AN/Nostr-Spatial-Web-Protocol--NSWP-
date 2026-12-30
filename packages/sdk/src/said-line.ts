/**
 * What the kit says (`controls.say`), in a headset: one line, low in view, for a few seconds. At a desk and on a
 * phone the flat controls show what is said in their strip; in a headset that page isn't drawn, so until this, "In
 * your hand.", "Put away.", a refusal's reason and the like were a sound at most (the orchestrator, 2026-12-01: every
 * flat function is in VR).
 *
 * As the desk's strip: one line at a time, the newest in place of the last, gone after as long as the strip keeps it
 * (`sayStays`: 4.2 seconds for a short line, a little more for each letter past sixty, ten at most), so the same
 * words are up as long in both ways. Not a thing to read while moving: it stays where it came up, and follows only
 * once the visitor has turned or walked well away.
 *
 * Where: low in front of the eyes, `SAID_LINE.ahead` out and `below` down (about 24 degrees under the line of sight),
 * just above the console's Menu button while the menu is put away, and under the open menu's bar: below what is
 * aimed at, which is mostly ahead. It is never in the way of a ray: what is pointed at through it is what is pressed.
 * Only the word More, on a line with the rest of its words behind it (`controls.say(text, more)`, the room's notice),
 * can be pointed at and pressed, by the console's own `pick` (`hit`): pressed, the rest shows in place, as the flat
 * strip's More does (the orchestrator, 2026-12-15: "VR is the point: the headset should be able to read the rest too").
 * And More gives way to a door or a button behind it, which is what they came for (`SAID_MORE`, menu-aim.ts): just
 * arrived, a near door's middle is behind this line, and a press meant for it read out the rest (BitPortal, 2026-12-24).
 *
 * One line comes before what is being said: where to look for what they just opened (`rowsNow.waits`, "It's on your
 * wrist."). What it takes the place of is said on afterwards, for the time it had left.
 *
 * The console owns it (console.ts), so every world with the kit's console has it, with nothing for the world to do.
 */
import * as THREE from "three";
import { sayStays, sayWhole, type Controls } from "./ui/model.js";
import { SHEET_LOOK as LOOK } from "./ui/sheet-look.js";
import { hypot } from "@nswp/core";
import { noteHit } from "./press-pointer.js";
import type { PressBoard } from "./press-boxes.js";

export const SAID_LINE = {
  /** How far ahead of the eyes, and how far below them, in metres. */
  ahead: 0.8,
  below: 0.36,
  /** How wide, in metres, and in the canvas's own pixels (the menu's words come out a little larger than the sheet's). */
  wide: 0.36,
  px: 360,
  /** The most rows a long line wraps to; past that it ends in "…". */
  rows: 3,
  /** The most rows the whole of a line takes once its More is pressed (the room's notice is six). */
  opened: 8,
  /** Seconds to come up, and to go. */
  fadeIn: 0.15,
  fadeOut: 0.3,
  /** How far, in metres, where it would be now is from where it is before it moves there. */
  settle: 0.35,
  /** What a line that waits took the place of comes back within so many seconds, and with so many left at least. */
  keeps: 10,
  worth: 1,
  /** Drawn after the menu (30) and before the hands (40). */
  order: 35,
} as const;

/**
 * What the console's `pick` says for the word More. A page that asks `pick` itself, not through `createMenuAim`, lets a
 * door or a button of its own on the same ray go first where it hears this.
 */
export const SAID_MORE = "said-more";
/** How far round the word More a press is still More's, in the line's own pixels (a millimetre each, at arm's length and a little more). */
const MORE_ROUND = 8;

/** The canvas's pixels for each of the line's own. */
const SHARP = 2;
const PAD = [10, 14] as const;
const TEXT = 15;
const LINE = TEXT * LOOK.text.line;

export interface SaidLine {
  object: THREE.Mesh;
  /** The words up now, or "" (for tests). */
  readonly showing: string;
  /** Up now with the rest of its words behind More, not yet pressed: the console picks it then (`hit`). */
  readonly pressable: boolean;
  /** Whether a ray falls on the word More (only while `pressable`): the console's `pick` asks. */
  hit(raycaster: THREE.Raycaster): boolean;
  /** Where it can be pressed, while it can (menu-aim.ts). */
  board(): PressBoard | null;
  /**
   * Each frame, with the eyes, the way they face (level part used), and the object it hangs in (the console's group),
   * or with `presenting` false to put it away.
   */
  update(
    dt: number,
    head: THREE.Vector3,
    facing: THREE.Vector3,
    parent: THREE.Object3D,
    presenting: boolean,
    beside?: SaidBeside | null,
  ): void;
}

/**
 * Where the line goes while the menu is open, so it is never over it: a point by the menu, the line's top there and
 * hanging down from it (`up` false: under the open menu's bar), or its bottom there (`up` true: over the menu on the
 * wrist, where the hand is under it). The line is as big in view there as it is low in front of the eyes.
 */
export interface SaidBeside {
  at: THREE.Vector3;
  up: boolean;
  /**
   * The way the menu lies, in the room, for one that lies along an arm: the line lies the same way, below the menu's own
   * lower edge. Upright and turned to the eyes, it stood slanted across a menu looked down on (seen 2026-12-21). Left
   * out for an upright menu.
   */
  lies?: THREE.Quaternion | null;
}

export function createSaidLine(controls: Controls): SaidLine {
  const canvas = document.createElement("canvas");
  canvas.width = SAID_LINE.px * SHARP;
  canvas.height = Math.ceil((PAD[0] * 2 + LINE * Math.max(SAID_LINE.rows, SAID_LINE.opened)) * SHARP);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    opacity: 0,
  });
  const tall = (SAID_LINE.wide * canvas.height) / canvas.width;
  const object = new THREE.Mesh(
    new THREE.PlaneGeometry(SAID_LINE.wide, tall),
    material,
  );
  object.name = "nswp-said";
  object.renderOrder = SAID_LINE.order;
  object.visible = false;
  // Never in the way of a ray: what is pointed at through it is what is pressed.
  object.raycast = () => {};

  let words = "";
  /** The line as it was said, whose words More makes longer. */
  let line = "";
  /** The rest of the words, behind More, and whether More has been pressed. */
  let more = "";
  let opened = false;
  /** How much of the plane's height the painted box takes, from its top: 0 to 1. */
  let painted = 1;
  /** Where the word More can be pressed, in parts of the plane from its top left. */
  let moreAt = { x: 0, y: 0, w: 0, h: 0 };
  /** When the words came up, and when they go, by the clock (seconds): a slow headset's frames are each counted as
   * no more than a tenth of a second (world.ts), so their steps can't be added up for this. */
  let since = 0;
  let until = 0;
  const now = () => performance.now() / 1000;
  let placed = false;
  let settling = false;
  const at = new THREE.Vector3();
  const want = new THREE.Vector3();
  const local = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const parentScale = new THREE.Vector3();
  const parentTurn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const lineUp = new THREE.Vector3();

  const paint = () => {
    const t = controls.theme;
    const c = canvas.getContext("2d")!;
    c.setTransform(SHARP, 0, 0, SHARP, 0, 0);
    c.clearRect(0, 0, SAID_LINE.px, canvas.height / SHARP);
    c.font = `500 ${TEXT}px ${LOOK.text.family}`;
    const room = SAID_LINE.px - 2 * PAD[1] - 4;
    const rows: string[] = [];
    let line = "";
    // A line with the rest behind More ends in "More", in the accent: the word to press.
    const asks = !!more && !opened;
    const most = opened ? SAID_LINE.opened : SAID_LINE.rows;
    for (const word of `${words}${asks ? " More" : ""}`.replace(/\s+/g, " ").trim().split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (!line || c.measureText(next).width <= room) line = next;
      else {
        rows.push(line);
        line = word;
      }
    }
    if (line) rows.push(line);
    if (rows.length > most) {
      rows.length = most;
      let last = rows[most - 1]!;
      // Cut short, it still ends in the word to press.
      const end = asks ? "… More" : "…";
      while (last && c.measureText(`${last}${end}`).width > room)
        last = last.slice(0, -1);
      rows[most - 1] = `${last.trimEnd()}${end}`;
    }
    const widest = Math.max(...rows.map((r) => c.measureText(r).width));
    const w = Math.min(SAID_LINE.px, widest + 2 * PAD[1] + 4);
    const h = PAD[0] * 2 + rows.length * LINE;
    painted = h / (canvas.height / SHARP);
    // Hung from its top, in the middle: a short line is a short box, a long one wraps downward.
    const x = (SAID_LINE.px - w) / 2;
    c.beginPath();
    c.roundRect(x, 1, w, h - 2, 10);
    c.globalAlpha = 0.9;
    c.fillStyle = t.glass;
    c.fill();
    c.globalAlpha = 1;
    c.lineWidth = 1.5;
    c.strokeStyle = t.accent;
    c.globalAlpha = 0.55;
    c.stroke();
    c.globalAlpha = 1;
    c.fillStyle = t.accent;
    c.fillRect(x + 1, 10, 3, h - 20);
    c.fillStyle = t.ink;
    c.textBaseline = "middle";
    rows.forEach((r, i) => {
      const y = PAD[0] + LINE * (i + 0.5);
      const tail = asks && i === rows.length - 1 && r.endsWith("More");
      const head = tail ? r.slice(0, -4) : r;
      c.fillStyle = t.ink;
      c.fillText(head, x + PAD[1] + 4, y);
      if (!tail) return;
      const at = x + PAD[1] + 4 + c.measureText(head).width;
      c.font = `700 ${TEXT}px ${LOOK.text.family}`;
      c.fillStyle = t.accent;
      c.fillText("More", at, y);
      const wide = c.measureText("More").width;
      c.fillRect(at, y + TEXT * 0.55, wide, 1.5);
      const [left, top] = [at - MORE_ROUND, y - LINE / 2 - MORE_ROUND];
      const high = canvas.height / SHARP;
      moreAt = { x: left / SAID_LINE.px, y: Math.max(0, top / high), w: (wide + 2 * MORE_ROUND) / SAID_LINE.px, h: (LINE + 2 * MORE_ROUND) / high };
      c.font = `500 ${TEXT}px ${LOOK.text.family}`;
    });
    texture.needsUpdate = true;
  };

  controls.onSay((text, rest) => {
    const next = String(text ?? "").trim();
    if (!next) return;
    // The newest in place of the last: where it is, if one is up.
    if (!words) placed = false;
    if (!words || next !== words) since = now();
    asks = false;
    aside = null;
    // Said after the one that waits came up: newer, so it has its turn first.
    before = controls.rowsNow?.waits ?? "";
    words = line = next;
    more = String(rest ?? "").trim();
    opened = false;
    // A line with the rest behind More stays as long as the whole would: time to read it and to press More.
    until = now() + sayStays(sayWhole(next, more)) / 1000;
    paint();
  });
  // Taken back: it goes as it would have gone in the end, at once. Set aside for one that waits, it doesn't come back.
  controls.onUnsay?.((text) => {
    if (text.trim() !== line) return;
    if (aside) aside = null;
    else if (words && !asks) until = Math.min(until, now() + SAID_LINE.fadeOut);
  });
  // More pressed, here or on the menu's own strip (`said:more`): the rest in place, for as long as the whole needs.
  controls.onSignal((name) => {
    if (name !== "said:more" || !more || opened || !words) return;
    opened = true;
    words = sayWhole(words, more);
    until = now() + sayStays(words) / 1000;
    paint();
  });

  /**
   * Their sign-in address is asking in its own window, over the world (ui/row-now.ts): said for as long as that is up,
   * and again once anything said meanwhile has gone. Nothing in the world can be pressed then, so there is no button.
   */
  let asks = false;
  const asking = (): string => {
    const now = controls.rowsNow?.asks();
    return now?.is === "asking" ? `${now.words}.` : (controls.rowsNow?.waits ?? "");
  };
  /** What one that waits took the place of, with the seconds it had left, and when. */
  let aside: { words: string; more: string; opened: boolean; left: number; at: number } | null = null;
  /** The one that waited already as the words up now were said. */
  let before = "";

  const hits: THREE.Intersection[] = [];
  return {
    object,
    get showing() {
      return words;
    },
    get pressable() {
      return !!more && !opened && !!words && object.visible;
    },
    hit(raycaster) {
      if (!(more && !opened && words && object.visible)) return false;
      hits.length = 0;
      THREE.Mesh.prototype.raycast.call(object, raycaster, hits);
      const on = hits.find(({ uv }) => !!uv && uv.x >= moreAt.x && uv.x <= moreAt.x + moreAt.w && 1 - uv.y >= moreAt.y && 1 - uv.y <= moreAt.y + moreAt.h);
      if (on) noteHit(raycaster, on);
      return !!on;
    },
    board: () => (more && !opened && words && object.visible ? { surface: object, width: 1, height: 1, boxes: [{ id: SAID_MORE, ...moreAt, careful: true }], areas: [moreAt], menu: false } : null),
    update(dt, head, facing, parent, presenting, beside) {
      const waits = presenting ? (controls.rowsNow?.waits ?? "") : "";
      if (waits !== before) {
        before = "";
        if (waits && words && !asks) {
          aside = { words, more, opened, left: until - now(), at: now() };
          words = "";
        }
      }
      const stands = presenting && (asks || !words) ? asking() : "";
      if (asks && !stands) {
        words = "";
        asks = false;
        if (aside && aside.left > SAID_LINE.worth && now() - aside.at < SAID_LINE.keeps) {
          ({ words, more, opened } = aside);
          since = now();
          until = since + aside.left;
          paint();
        }
        aside = null;
      } else if (stands && stands !== words && (!words || stands === waits)) {
        asks = true;
        if (!aside && !words) placed = false;
        words = stands;
        more = "";
        since = now();
        until = Infinity;
        paint();
      }
      if (!presenting || !words) {
        object.visible = false;
        material.opacity = 0;
        if (!presenting) {
          words = "";
          asks = false;
          aside = null;
        }
        return;
      }
      const t = now();
      const left = until - t;
      const age = t - since;
      if (left <= 0) {
        words = "";
        object.visible = false;
        material.opacity = 0;
        return;
      }
      let size = 1;
      if (beside) {
        // By the open menu: where it says, as big in view as low in front of the eyes. Put away, the menu leaves it
        // low in front of the eyes again.
        // On an arm it is nearer than that, and held to the same size in view there.
        size = Math.max(
          beside.lies ? 0.3 : 0.5,
          beside.lies
            ? beside.at.distanceTo(head) / hypot(SAID_LINE.ahead, SAID_LINE.below)
            : hypot(beside.at.x - head.x, beside.at.z - head.z) /
                SAID_LINE.ahead,
        );
        at.copy(beside.at);
        if (beside.up) at.y += painted * tall * size;
        placed = false;
      } else {
        const flat = hypot(facing.x, facing.z) || 1;
        want.set(
          head.x + (facing.x / flat) * SAID_LINE.ahead,
          head.y - SAID_LINE.below,
          head.z + (facing.z / flat) * SAID_LINE.ahead,
        );
        if (!placed) {
          at.copy(want);
          placed = true;
          settling = false;
        } else {
          // Where it came up, until they have turned or walked well away: then it comes round, eased.
          if (at.distanceTo(want) > SAID_LINE.settle) settling = true;
          if (settling) {
            at.lerp(want, Math.min(1, dt * 6));
            if (at.distanceTo(want) < 0.02) settling = false;
          }
        }
      }
      // Turned to the eyes, upright, or as the menu on an arm lies; its top edge at `at`, so the words hang down from there.
      if (beside?.lies) turn.copy(beside.lies);
      else turn.setFromAxisAngle(up, Math.atan2(head.x - at.x, head.z - at.z));
      parent.updateWorldMatrix(true, false);
      lineUp.copy(up);
      if (beside?.lies) lineUp.applyQuaternion(turn);
      local.copy(at).addScaledVector(lineUp, (-tall / 2) * size);
      // The anchor and reading distance above are already in viewer metres.
      // The console changes scale when mounted on the wrist, even mid-message.
      parent.getWorldScale(parentScale);
      object.scale.setScalar(size / Math.max(1e-8, Math.abs(parentScale.x)));
      parent.worldToLocal(local);
      object.position.copy(local);
      parent.getWorldQuaternion(parentTurn);
      object.quaternion.copy(parentTurn.invert().multiply(turn));
      const motion = controls.theme.motion;
      material.opacity = Math.min(
        motion ? Math.min(1, age / SAID_LINE.fadeIn) : 1,
        Math.min(1, left / SAID_LINE.fadeOut),
      );
      object.visible = true;
    },
  };
}
