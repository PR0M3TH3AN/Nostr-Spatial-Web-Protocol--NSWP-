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

/** The plate's picture: dots to a metre, and where things stand on it. */
const PLATE = { dots: 200, pad: 26, face: 150, name: 84, about: 42, line: 50 } as const;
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

export function createNameplate(says: NameplateSays, o: { color?: string } = {}): { object: THREE.Mesh; dispose(): void } {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const H = Math.round(FOYER.nameplate.high * PLATE.dots);
  const most = Math.round(FOYER.nameplate.wide * PLATE.dots);
  const face = says.picture || says.key ? PLATE.face + PLATE.pad : 0;
  const room = most - 2 * PLATE.pad - face;
  const measure = (font: string) => (s: string) => ((g.font = font), g.measureText(s).width);
  const nameFont = `bold ${PLATE.name}px ${FONT}`;
  const aboutFont = `${PLATE.about}px ${FONT}`;
  const name = plateLines(says.name, 1, room, measure(nameFont));
  // As wide as its name, and at least a hand's few words: so a short name isn't lost on a wide plate.
  const least = Math.max(700, ...name.map(measure(nameFont)));
  const about = plateLines(says.about ?? "", 2, Math.min(room, Math.max(least, 1060)), measure(aboutFont));
  const wide = Math.ceil(Math.max(...name.map(measure(nameFont)), ...about.map(measure(aboutFont)), 1));
  canvas.width = wide + 2 * PLATE.pad + face;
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
    g.drawImage(says.picture, PLATE.pad, H / 2 - PLATE.face / 2, PLATE.face, PLATE.face);
    g.restore();
  } else if (says.key) {
    // Every renderer draws the same five by five cells from the same key, so it is the mark they wear in a room too.
    g.fillStyle = "#0a0f15";
    g.beginPath();
    g.arc(PLATE.pad + PLATE.face / 2, H / 2, PLATE.face / 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = o.color ?? "#f2f3f6";
    const cell = 18;
    const from = [PLATE.pad + PLATE.face / 2 - 2.5 * cell, H / 2 - 2.5 * cell] as const;
    markGrid(markFor(says.key)).forEach((row, r) => row.forEach((on, c) => on && g.fillRect(from[0] + c * cell, from[1] + r * cell, cell, cell)));
  }
  g.fillStyle = o.color ?? "#f2f3f6";
  g.textBaseline = "middle";
  const tall = PLATE.name + about.length * PLATE.line;
  let y = (H - tall) / 2 + PLATE.name / 2;
  g.font = nameFont;
  for (const l of name) g.fillText(l, PLATE.pad + face, y);
  y += PLATE.name / 2 + PLATE.line / 2;
  g.font = aboutFont;
  g.globalAlpha = 0.86;
  for (const l of about) {
    g.fillText(l, PLATE.pad + face, y);
    y += PLATE.line;
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false });
  const plane = new THREE.PlaneGeometry(canvas.width / PLATE.dots, H / PLATE.dots);
  const object = new THREE.Mesh(plane, material);
  object.name = "nameplate";
  object.position.set(0, FOYER.nameplate.y, FOYER.back + 0.17);
  return { object, dispose: () => (object.removeFromParent(), plane.dispose(), material.dispose(), map.dispose()) };
}
