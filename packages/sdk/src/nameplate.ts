/**
 * The name on a Home's wall: whose place this is, over the doors. A flat plate, read from where visitors arrive: the
 * name on one line, a few words of their own on two at most, and their picture, or their key's own mark where there is
 * none (protocol/05-looks.md, "The mark"). The site reads all three from the profile of the key in its address, so it is never out of date; nothing in the layout says them.
 */
import * as THREE from "three";
import { FOYER, markFor, markGrid } from "@nswp/core";

export interface NameplateSays {
  name: string;
  about?: string;
  /** Their picture, already fetched and checked by the page. Left out: their key's mark in its place. */
  picture?: CanvasImageSource | null;
  /** Their key (hex), for its mark where there is no picture. With neither, the plate has the words alone. */
  key?: string;
}

/**
 * The plate's picture: dots to a metre, and where things stand on it. Read from `FOYER.arrive`: the name is the largest
 * thing on the wall, and never smaller than a door's far name there (`nameLeast`); the words beside it are about 15
 * points tall on an upright phone.
 */
const PLATE = { dots: 200, pad: 30, face: 200, name: 116, nameLeast: 70, nameLine: 1.15, about: 54, line: 64 } as const;
const FONT = "system-ui, sans-serif";

/** Words on at most `most` lines, the last cut with "…". */
export function plateLines(words: string, most: number, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  const all = words.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const cut = (s: string) => {
    let t = s;
    while (t && measure(`${t}…`) > width) t = [...t].slice(0, -1).join("");
    return `${t.trimEnd()}…`;
  };
  for (let i = 0; i < all.length; i++) {
    const next = line ? `${line} ${all[i]}` : all[i]!;
    if (measure(next) <= width) line = next;
    else if (!line) return [...lines, cut(next)];
    else if (lines.length === most - 1) return [...lines, cut(next)];
    else {
      lines.push(line);
      line = "";
      i--;
    }
  }
  return line ? [...lines, line] : lines;
}

/** Words where a Home's first door would stand (`FOYER.doors`), at eye height: letters as large as a door's far name. */
const WORDS = { dots: 160, letter: 45, line: 56, pad: 22, wide: 5, lines: 3, y: 1.6 } as const;

/**
 * A sentence of the page's own where the first door would be: that there is no world yet, that the page is still
 * looking, that it couldn't ask. The page knows which; the hall only says it.
 */
export function createHallWords(words: string, o: { color?: string } = {}): { object: THREE.Mesh; dispose(): void } {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const font = `600 ${WORDS.letter}px ${FONT}`;
  g.font = font;
  const measure = (s: string) => g.measureText(s).width;
  const lines = plateLines(words, WORDS.lines, WORDS.wide * WORDS.dots - 2 * WORDS.pad, measure);
  canvas.width = Math.ceil(Math.max(1, ...lines.map(measure))) + 2 * WORDS.pad;
  canvas.height = lines.length * WORDS.line + 2 * WORDS.pad;
  g.fillStyle = "rgba(10,12,18,0.82)";
  g.beginPath();
  g.roundRect(0, 0, canvas.width, canvas.height, 20);
  g.fill();
  g.font = font;
  g.fillStyle = o.color ?? "#f2f3f6";
  g.textBaseline = "middle";
  g.textAlign = "center";
  lines.forEach((l, i) => g.fillText(l, canvas.width / 2, WORDS.pad + (i + 0.5) * WORDS.line));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false });
  const plane = new THREE.PlaneGeometry(canvas.width / WORDS.dots, canvas.height / WORDS.dots);
  const object = new THREE.Mesh(plane, material);
  object.name = "hall-words";
  const [x, , z] = FOYER.doors[0];
  object.position.set(x, WORDS.y, z);
  return { object, dispose: () => (object.removeFromParent(), plane.dispose(), material.dispose(), map.dispose()) };
}

/** The plate laid out in its own dots: how large the name is, the lines, where they stand, and the plate's size. */
export function layPlate(says: NameplateSays, measure: (font: string, s: string) => number) {
  const face = says.picture || says.key ? PLATE.face + PLATE.pad : 0;
  const room = Math.round(FOYER.nameplate.wide * PLATE.dots) - 2 * PLATE.pad - face;
  const nameFont = (size: number) => `bold ${size}px ${FONT}`;
  const aboutFont = `${PLATE.about}px ${FONT}`;
  const words = says.name.replace(/\s+/g, " ").trim();
  // A long name is smaller, never smaller than its doors' names, and only then cut.
  let size: number = PLATE.name;
  while (size > PLATE.nameLeast && measure(nameFont(size), words) > room) size -= 2;
  const name = plateLines(words, 1, room, (s) => measure(nameFont(size), s));
  const about = plateLines(says.about ?? "", 2, room, (s) => measure(aboutFont, s));
  const wide = Math.ceil(Math.max(1, ...name.map((l) => measure(nameFont(size), l)), ...about.map((l) => measure(aboutFont, l))));
  const tall = Math.round(size * PLATE.nameLine) + about.length * PLATE.line;
  const high = Math.max(tall, face ? PLATE.face : 0) + 2 * PLATE.pad;
  const top = (high - tall) / 2;
  return {
    size, name, about, nameFont: nameFont(size), aboutFont, high,
    wide: wide + 2 * PLATE.pad + face,
    x: PLATE.pad + face,
    nameY: top + (size * PLATE.nameLine) / 2,
    aboutY: about.map((_, i) => top + size * PLATE.nameLine + (i + 0.5) * PLATE.line),
  };
}

/** The square a round picture shows: cut from the middle, so a wide or a tall one is never squeezed. */
export function middleSquare(wide: number, high: number): { x: number; y: number; side: number } {
  const side = Math.min(wide, high);
  return { x: (wide - side) / 2, y: (high - side) / 2, side };
}

const sizeOf = (p: CanvasImageSource): [number, number] => {
  const o = p as { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; displayWidth?: number; displayHeight?: number; width?: unknown; height?: unknown };
  const n = (v: unknown) => (typeof v === "number" ? v : 0);
  return [o.naturalWidth || o.videoWidth || o.displayWidth || n(o.width), o.naturalHeight || o.videoHeight || o.displayHeight || n(o.height)];
};

export function createNameplate(says: NameplateSays, o: { color?: string } = {}): { object: THREE.Mesh; dispose(): void } {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const at = layPlate(says, (font, s) => ((g.font = font), g.measureText(s).width));
  const H = at.high;
  canvas.width = at.wide;
  canvas.height = H;
  g.fillStyle = "rgba(10,12,18,0.82)";
  g.beginPath();
  g.roundRect(0, 0, canvas.width, H, 24);
  g.fill();
  if (says.picture) {
    g.save();
    g.beginPath();
    g.arc(PLATE.pad + PLATE.face / 2, H / 2, PLATE.face / 2, 0, Math.PI * 2);
    g.clip();
    const [w, h] = sizeOf(says.picture);
    const from = middleSquare(w || 1, h || 1);
    if (w && h) g.drawImage(says.picture, from.x, from.y, from.side, from.side, PLATE.pad, H / 2 - PLATE.face / 2, PLATE.face, PLATE.face);
    g.restore();
  } else if (says.key) {
    // Every renderer draws the same five by five cells from the same key, so it is the mark they wear in a room too.
    g.fillStyle = "#0a0f15";
    g.beginPath();
    g.arc(PLATE.pad + PLATE.face / 2, H / 2, PLATE.face / 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = o.color ?? "#f2f3f6";
    const cell = 24;
    const from = [PLATE.pad + PLATE.face / 2 - 2.5 * cell, H / 2 - 2.5 * cell] as const;
    markGrid(markFor(says.key)).forEach((row, r) => row.forEach((on, c) => on && g.fillRect(from[0] + c * cell, from[1] + r * cell, cell, cell)));
  }
  g.fillStyle = o.color ?? "#f2f3f6";
  g.textBaseline = "middle";
  g.font = at.nameFont;
  for (const l of at.name) g.fillText(l, at.x, at.nameY);
  g.font = at.aboutFont;
  g.globalAlpha = 0.9;
  at.about.forEach((l, i) => g.fillText(l, at.x, at.aboutY[i]!));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false });
  const plane = new THREE.PlaneGeometry(canvas.width / PLATE.dots, H / PLATE.dots);
  const object = new THREE.Mesh(plane, material);
  object.name = "nameplate";
  object.position.set(0, FOYER.nameplate.foot + H / PLATE.dots / 2, FOYER.back + 0.17);
  return { object, dispose: () => (object.removeFromParent(), plane.dispose(), material.dispose(), map.dispose()) };
}
