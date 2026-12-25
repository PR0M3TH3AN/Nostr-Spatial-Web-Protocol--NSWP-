/**
 * Whether something costs, on the thing itself (docs/plans/creators-earn-one-experience.md, "Does it cost?"): one sign for
 * a thing on a stand, a door or a shelf, the same everywhere. Its name, a mark, and who made it.
 *
 * The mark says it by its shape and its words, not only by its colour: solid with a coin costs sats, an outline is free, a
 * tick is the visitor's already. "Paid" is never said of a thing for sale: it only ever means that they have paid.
 */
import * as THREE from "three";
import { makeLabel, setLabelText, type LabelMaker } from "./label-atlas.js";

/** What a thing is to the visitor: its price as told, free, theirs, or for sale at a price not known (yet). */
export type PriceMark = { is: "costs"; price: string } | { is: "costs-unknown" } | { is: "free" } | { is: "yours" };

export interface PriceSignSays {
  name: string;
  mark?: PriceMark | null;
  /** The lines under it: "Made by Ada", "Look around free, pay inside". */
  lines?: readonly string[];
}

export const PRICE_SIGN = {
  /** The height of a capital letter of the name and the price, in metres: to be read from four metres. */
  capital: 0.08,
  /** How tall a capital is of its letters' size, and how much smaller the lines are. */
  capitalShare: 0.716,
  small: 0.7,
  /** The widest it gets, in metres: a longer name is cut with "…". */
  widest: 1.9,
  colours: { ground: "rgba(6, 11, 16, 0.9)", edge: "#2c4350", ink: "#eaf2f4", soft: "#c6d3d8", costs: "#3ddc91", onCosts: "#05160d" },
} as const;

/** The mark's words: "900 sats", "Costs sats", "Free", "Yours". */
export const markWords = (m: PriceMark): string => (m.is === "costs" ? m.price : m.is === "costs-unknown" ? "Costs sats" : m.is === "free" ? "Free" : "Yours");

type SignDraw = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The coin or the tick before a mark's words, `s` high from (`x`, `y`), in the pen's own colour. */
export function markIcon(g: SignDraw, is: "coin" | "tick", x: number, y: number, s: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s / 16, s / 16);
  g.lineWidth = is === "tick" ? 2.4 : 1.6;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  if (is === "coin") {
    g.arc(8, 8, 6.6, 0, Math.PI * 2);
    g.moveTo(8, 4.8);
    g.lineTo(8, 11.2);
  } else {
    g.moveTo(3, 8.6);
    g.lineTo(6.5, 12);
    g.lineTo(13, 4.6);
  }
  g.stroke();
  g.restore();
}

const SIGN_FAMILY = 'ui-sans-serif, system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';
/** Canvas pixels to the size of the name's letters: sharp from arm's length on. */
const SIGN_PX = 56;
/** Metres to one of those pixels. */
const signMetres = () => PRICE_SIGN.capital / (SIGN_PX * PRICE_SIGN.capitalShare);

const cutTo = (g: SignDraw, words: string, w: number): string => {
  if (g.measureText(words).width <= w) return words;
  let s = [...words];
  while (s.length > 1 && g.measureText(`${s.join("").trimEnd()}…`).width > w) s = s.slice(0, -1);
  return `${s.join("").trimEnd()}…`;
};

const signLook: LabelMaker = {
  paint(canvas, text) {
    const says = JSON.parse(text) as PriceSignSays;
    const C = PRICE_SIGN.colours;
    const g = canvas.getContext("2d")!;
    const [pad, gap, pill] = [30, 14, SIGN_PX * 1.36];
    const most = PRICE_SIGN.widest / signMetres() - 2 * pad;
    const big = `700 ${SIGN_PX}px ${SIGN_FAMILY}`;
    const small = `400 ${SIGN_PX * PRICE_SIGN.small}px ${SIGN_FAMILY}`;
    g.font = big;
    const name = cutTo(g, says.name, most);
    const icon = says.mark ? (says.mark.is === "yours" ? "tick" : says.mark.is === "free" ? null : "coin") : null;
    const words = says.mark ? cutTo(g, markWords(says.mark), most - 110) : "";
    const pillW = words ? g.measureText(words).width + (icon ? SIGN_PX * 1.05 : 0) + 48 : 0;
    let w = Math.max(g.measureText(name).width, pillW);
    g.font = small;
    const lines = (says.lines ?? []).map((l) => cutTo(g, l, most));
    for (const l of lines) w = Math.max(w, g.measureText(l).width);
    const lineH = SIGN_PX * PRICE_SIGN.small * 1.3;
    canvas.width = Math.ceil(w + 2 * pad);
    canvas.height = Math.ceil(2 * pad + SIGN_PX * 1.15 + (words ? gap + pill : 0) + (lines.length ? gap + lines.length * lineH : 0));
    // A canvas given a size is a new one: every setting of its pen is the first again.
    g.textBaseline = "middle";
    g.beginPath();
    g.roundRect(1.5, 1.5, canvas.width - 3, canvas.height - 3, 24);
    g.fillStyle = C.ground;
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = C.edge;
    g.stroke();
    let y = pad;
    g.font = big;
    g.fillStyle = C.ink;
    g.fillText(name, pad, y + (SIGN_PX * 1.15) / 2);
    y += SIGN_PX * 1.15;
    if (says.mark && words) {
      y += gap;
      const solid = says.mark.is === "costs" || says.mark.is === "costs-unknown";
      g.beginPath();
      g.roundRect(pad + 2, y + 2, pillW - 4, pill - 4, pill / 2);
      g.lineWidth = 4;
      g.fillStyle = g.strokeStyle = says.mark.is === "free" ? C.soft : C.costs;
      if (solid) g.fill();
      else g.stroke();
      g.fillStyle = g.strokeStyle = solid ? C.onCosts : C.ink;
      if (says.mark.is === "yours") g.strokeStyle = C.costs;
      if (icon) markIcon(g, icon, pad + 22, y + pill / 2 - SIGN_PX * 0.44, SIGN_PX * 0.88);
      g.fillText(words, pad + 24 + (icon ? SIGN_PX * 1.05 : 0), y + pill / 2 + 2);
      y += pill;
    }
    if (lines.length) {
      y += gap;
      g.font = small;
      g.fillStyle = C.soft;
      for (const l of lines) {
        g.fillText(l, pad, y + lineH / 2);
        y += lineH;
      }
    }
  },
  shape(sprite, canvas) {
    const m = signMetres();
    sprite.scale.set(canvas.width * m, canvas.height * m, 1);
  },
};

export interface PriceSign {
  /** Its foot is at its own place, so that it grows upwards from the thing it stands over. */
  readonly object: THREE.Sprite;
  says(now: PriceSignSays): void;
  /** Words in place of its price for a while, each sentence a line ("BitLogin asks. Look at your wrist."), and null for what it says itself again. */
  tells(words: string | null): void;
  dispose(): void;
}

/** The sign over a thing: it turns to whoever looks, and is drawn with the kit's other labels in one go. */
export function createPriceSign(first: PriceSignSays): PriceSign {
  const sprite = makeLabel(JSON.stringify(first), signLook, { depthWrite: false, transparent: true });
  sprite.name = "nswp-price-sign";
  sprite.center.set(0.5, 0);
  // Read, not pressed: a ray goes on to the thing under it.
  sprite.raycast = () => {};
  let own = first;
  let told: string | null = null;
  const draw = () => void setLabelText(sprite, JSON.stringify(told === null ? own : { name: own.name, lines: told.split(/(?<=\.) /) }));
  return {
    object: sprite,
    says(now) {
      own = now;
      draw();
    },
    tells(words) {
      if (words === told) return;
      told = words;
      draw();
    },
    dispose() {
      sprite.removeFromParent();
      sprite.material.map?.dispose();
      sprite.material.dispose();
    },
  };
}
