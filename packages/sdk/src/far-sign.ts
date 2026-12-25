/**
 * A door's name alone, as its far sign shows it (far-names.ts): one or two short lines on the sign's own dark plate, as
 * wide as they are. A label in the shared atlas, sized each frame by where the visitor stands.
 */
import type * as THREE from "three";
import { makeLabel, setLabelText, type LabelMaker } from "./label-atlas.js";

/** The font's size on its canvas, in pixels: the sign's own. */
const FONT_PX = 56;
const FONT = `bold ${FONT_PX}px system-ui, sans-serif`;
const LINE_PX = 66;
/** `FAR_NAME_PAD` of a letter's size beside the words (far-names.ts reckons with it), and as much over and under them. */
const PAD_PX = 17;
/** Where the sign's own first line starts, under its top, in pixels of its 1024 to 2.2 m. */
const SIGN_TOP = (32 / 1024) * 2.2;

export interface FarSign {
  sprite: THREE.Sprite;
  /** `up`: the sign's middle over the floor; `tall`: its height, both in metres. */
  place(far: { words: string; letter: number; down: number; name: number }, up: number, tall: number): void;
  dispose(): void;
}

export function createFarSign(words: string, color: string): FarSign {
  /** Its size, in letters' sizes. */
  const size = { w: 1, h: 1 };
  const maker: LabelMaker = {
    paint(canvas, text) {
      const lines = text.split("\n");
      const g = canvas.getContext("2d")!;
      g.font = FONT;
      canvas.width = Math.ceil(Math.max(1, ...lines.map((l) => g.measureText(l).width))) + 2 * PAD_PX;
      canvas.height = lines.length * LINE_PX + 2 * PAD_PX;
      g.fillStyle = "rgba(10,12,18,0.72)";
      g.beginPath();
      g.roundRect(0, 0, canvas.width, canvas.height, 16);
      g.fill();
      g.fillStyle = color;
      g.font = FONT;
      g.textAlign = "center";
      g.textBaseline = "middle";
      lines.forEach((line, i) => g.fillText(line, canvas.width / 2, PAD_PX + LINE_PX * (i + 0.5)));
    },
    shape(_sprite, canvas) {
      size.w = canvas.width / FONT_PX;
      size.h = canvas.height / FONT_PX;
    },
  };
  const sprite = makeLabel(words, maker, { depthWrite: false });
  sprite.name = "far-name";
  return {
    sprite,
    place(far, up, tall) {
      setLabelText(sprite, far.words);
      const h = size.h * far.letter;
      sprite.scale.set(size.w * far.letter, h, 1);
      // From its first line on the sign's first line, to its foot on the sign's foot.
      const high = up + tall / 2 - SIGN_TOP + (PAD_PX / FONT_PX) * far.letter - h / 2;
      const low = up - tall / 2 + h / 2;
      sprite.position.set(0, high + (low - high) * far.down, 0);
      sprite.material.opacity = far.name;
      sprite.visible = true;
    },
    dispose() {
      sprite.removeFromParent();
      sprite.material.map?.dispose();
      sprite.material.dispose();
    },
  };
}
