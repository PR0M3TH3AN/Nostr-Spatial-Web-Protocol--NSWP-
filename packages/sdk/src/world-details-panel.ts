/**
 * A world's details as a panel in the world: its store page, opened from a door without going through it
 * (docs/plans/door-title-and-world-details.md, "A world's details"). The same panel at a desk, on a phone and in a
 * headset: it hangs in the world (`createPanels`, a `custom` panel), so a mouse, a tap, a ray or a pinch all press it
 * the one way the page already presses panels. Never a flat page or another tab ("stay in the 3D world").
 *
 * Three parts, apart, as the crossing card's are: the layout (`layDetails`), which says where everything is from what
 * is shown and a way to measure words; the hit-test (`detailsAt`); and the drawing (`drawDetails`), in the menu's own
 * look (ui/sheet-look.ts). `createDetailsPanel` puts the drawing on a panel and loads what it shows.
 *
 * What it promises:
 *  - It shows what core's `worldDetails` says, and nothing else: one model, the same as BitPortal's store page.
 *  - Every picture and clip is fetched only when the panel is opened, from the address its signed announcement gives,
 *    and shown only once its bytes have the announced hash and are within NSWP-01's ceilings (`checkWorldFileBytes`).
 *    One that fails is said to have failed, and never shown.
 *  - A content-warned world's gallery waits behind a press, as its door's picture does.
 *  - Its description is Markdown, shown as plain text (`markdownToText`): nothing in it is run, linked or fetched.
 *  - A clip is checked whole, then plays in the kit's own video panel, which has its own sound button.
 */
import * as THREE from "three";
import { checkWorldFileBytes, type DetailsShown, type WorldDetails, type DetailsPrice } from "@nswp/core";
import { fetchAtByHash } from "./file-hosts.js";
import { takingMouse } from "./fps.js";
import type { Measure } from "./menu-drawing.js";
import type { Panel, Panels } from "./panels.js";
import { mayFetchUnasked } from "./unasked.js";
import { SHEET_LOOK as LOOK } from "./ui/sheet-look.js";
import { rgb } from "./ui/theme.js";
import { wrapWhole } from "./crossing-card.js";

/** The panel's size in the menu's CSS pixels, and its parts. */
export const DETAILS = {
  width: 640,
  height: 860,
  pad: 22,
  gap: 12,
  /** The gallery, 16:9 across the panel. */
  galleryH: 334,
  logo: { w: 96, h: 48 },
  button: 50,
  /** Drawn at this many canvas pixels to a CSS pixel: sharp at reading distance in a headset. */
  scale: 2,
  /** The most of the description a page holds before it is paged. */
  summaryLines: 4,
} as const;

const DT_SIZE = LOOK.text.size;
const DT_LINE = LOOK.text.line;
const DT_FAMILY = LOOK.text.family;
export const detailsFont = (part: "title" | "text" | "label" | "button" | "fact"): string =>
  part === "title" ? `600 ${1.6 * DT_SIZE}px ${DT_FAMILY}` : part === "button" ? `600 ${1.15 * DT_SIZE}px ${DT_FAMILY}` : part === "label" ? `500 ${1.0 * DT_SIZE}px ${DT_FAMILY}` : part === "fact" ? `400 ${1.1 * DT_SIZE}px ${DT_FAMILY}` : `400 ${1.2 * DT_SIZE}px ${DT_FAMILY}`;
const detailsLineH = (font: string) => Number.parseFloat(font.split(" ")[1]!) * DT_LINE;

/**
 * Markdown as plain text: what it says, with none of its marks, and nothing in it to follow. Headings, emphasis, code
 * marks, quotes and list marks are dropped; a link or picture keeps only its words; raw HTML is dropped whole.
 * Paragraphs stay apart, lines within one join.
 */
export function markdownToText(md: string): string {
  const text = String(md ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/```[^\n]*\n([\s\S]*?)```/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, "$1")
    .replace(/^[ \t]{0,3}\[[^\]]+\]:\s*\S+.*$/gm, "")
    .replace(/^[ \t]{0,3}#{1,6}\s+/gm, "")
    .replace(/^[ \t]{0,3}>\s?/gm, "")
    .replace(/^[ \t]{0,3}(?:[-*+]|\d+[.)])\s+/gm, "• ")
    .replace(/^[ \t]{0,3}(?:[-*_]\s*){3,}$/gm, "")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])[*_](?!\s)(.+?)(?<!\s)[*_](?=[^\w*]|$)/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/~~(.+?)~~/g, "$1");
  return text
    .split(/\n{2,}/)
    .map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean).reduce((out, l) => (l.startsWith("• ") || !out ? `${out}${out ? "\n" : ""}${l}` : `${out} ${l}`), ""))
    .filter(Boolean)
    .join("\n\n");
}

/** What a price says: "500 sats for a day", "5,000 sats, yours to keep". */
export function priceWords(p: Pick<DetailsPrice, "sats" | "term">): string {
  const sats = `${p.sats.toLocaleString("en-US")} sats`;
  if (p.term === null) return `${sats}, yours to keep`;
  const days = p.term / 86400;
  const span = p.term % 86400 ? `${Math.max(1, Math.round(p.term / 3600))} hours` : days === 1 ? "a day" : days === 7 ? "a week" : days === 30 || days === 31 ? "a month" : days === 365 ? "a year" : `${days} days`;
  return `${sats} for ${span}`;
}

/** The line that says what a world costs. */
export function costWords(d: Pick<WorldDetails, "cost">): string {
  const c = d.cost;
  if (c.free) return "Free";
  if (!c.known) return "Paid: its price hasn't been read yet";
  const first = c.prices[0]!;
  return c.prices.length > 1 ? `From ${priceWords(first)}` : priceWords(first);
}

const DETAILS_AUDIENCE: Readonly<Record<string, string>> = { kids: "Children", general: "Everyone", adult: "Grown-ups only", unrated: "Not rated" };

/** The facts under the summary, each a short line: where it plays, its input and comfort, who it's for, its rooms. */
export function detailsFacts(d: WorldDetails): string[] {
  const out: string[] = [];
  if (d.runsOn.length) out.push(`Plays on: ${d.runsOn.map((r) => ({ desktop: "Desktop", mobile: "Mobile", vr: "VR" })[r]).join(" · ")}`);
  if (d.inputWords.length) out.push(`Input: ${d.inputWords.join(", ")}`);
  if (d.comfortWords.length) out.push(`Comfort: ${d.comfortWords.join(", ")}`);
  out.push(`For: ${DETAILS_AUDIENCE[d.audience] ?? d.audience}${d.contentWarning ? ` (${d.contentWarning})` : ""}`);
  if (d.together) out.push("Rooms where visitors meet");
  if (d.status && d.status !== "live") out.push(`Status: ${d.status}`);
  return out;
}

/** What one of the gallery's things is doing. */
export type ShotState = "loading" | "ready" | "failed" | "refused";

/** What the panel shows, as its layout reads it. */
export interface DetailsView {
  details: WorldDetails;
  /** Which page: the details, or the description on its own. */
  page: "main" | "about";
  /** Which of the gallery is up. */
  shot: number;
  /** Each of the gallery's state, by index. */
  shots: readonly ShotState[];
  /** Whether a content-warned gallery was let out. */
  revealed: boolean;
  /** The description's page, from 0. */
  aboutPage: number;
  /** Whether the logo has loaded. */
  logo: boolean;
  /** Said in place of everything its announcement would say, while that is read or where it couldn't be. */
  standing?: string;
  /** Nothing can be bought here: no Buy, whatever it costs. */
  noBuy?: boolean;
}

/** What it costs, where nothing can be bought from here and its price wasn't read. */
export const DETAILS_PAID_INSIDE = "Walking in is free. Part of this world is paid.";

export type DetailsTarget = "enter" | "buy" | "close" | "prev" | "next" | "play" | "reveal" | "about" | "back" | "page-prev" | "page-next";

export interface DetailsBox {
  id: DetailsTarget | "title" | "whose" | "summary" | "fact" | "cost" | "gallery" | "caption" | "logo" | "about-text" | "page";
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  lead?: boolean;
}

export interface DetailsLayout {
  width: number;
  height: number;
  boxes: DetailsBox[];
  /** The description's pages, each its lines: for paging. */
  aboutPages: string[][];
}

/** Where everything is, for what is shown. */
export function layDetails(v: DetailsView, measure: Measure): DetailsLayout {
  const { width: W, height: H, pad: P, gap: G } = DETAILS;
  const inner = W - 2 * P;
  const d = v.details;
  const boxes: DetailsBox[] = [];
  const text = (id: DetailsBox["id"], s: string, font: string, x: number, y: number, w: number, most = Infinity): DetailsBox => {
    let lines = wrapWhole(measure, s, font, w);
    if (lines.length > most) lines = [...lines.slice(0, most - 1), `${lines[most - 1]!.replace(/\s+\S*$/, "")} …`];
    const b = { id, x, y, w, h: lines.length * detailsLineH(font), lines };
    boxes.push(b);
    return b;
  };
  // The foot: Enter, Buy where it can be bought, Close. Always there, on every page.
  const footY = H - P - DETAILS.button;
  const foot: DetailsBox[] = [{ id: "enter", x: 0, y: footY, w: 0, h: DETAILS.button, lines: ["Enter"], lead: true }];
  if (!d.cost.free && d.cost.known && !v.noBuy && !v.standing) foot.push({ id: "buy", x: 0, y: footY, w: 0, h: DETAILS.button, lines: ["Buy"] });
  foot.push({ id: "close", x: 0, y: footY, w: 0, h: DETAILS.button, lines: ["Close"] });
  const bw = (inner - G * (foot.length - 1)) / foot.length;
  foot.forEach((b, i) => Object.assign(b, { x: P + i * (bw + G), w: bw }));
  boxes.push(...foot);
  // The top: the logo where it loaded, the title, and whose words these are.
  let y = P;
  const hasLogo = v.logo && !!d.logo;
  if (hasLogo) boxes.push({ id: "logo", x: P, y, w: DETAILS.logo.w, h: DETAILS.logo.h, lines: [] });
  const tx = hasLogo ? P + DETAILS.logo.w + G : P;
  const title = text("title", d.title, detailsFont("title"), tx, y, W - P - tx, 2);
  const whose = text("whose", d.whose, detailsFont("label"), tx, title.y + title.h + 2, W - P - tx, 2);
  y = Math.max(whose.y + whose.h, hasLogo ? y + DETAILS.logo.h : 0) + G;
  const aboutPages: string[][] = [];
  if (v.standing) {
    text("summary", v.standing, detailsFont("text"), P, y, inner, DETAILS.summaryLines);
    return { width: W, height: H, boxes, aboutPages };
  }
  if (v.page === "about") {
    const back: DetailsBox = { id: "back", x: P, y, w: 110, h: 40, lines: ["Back"] };
    boxes.push(back);
    y += back.h + G;
    const font = detailsFont("text");
    const room = Math.max(1, Math.floor((footY - G - 40 - G - y) / detailsLineH(font)));
    const lines = wrapWhole(measure, markdownToText(d.description), font, inner);
    for (let i = 0; i < lines.length; i += room) aboutPages.push(lines.slice(i, i + room));
    const at = Math.min(v.aboutPage, Math.max(0, aboutPages.length - 1));
    boxes.push({ id: "about-text", x: P, y, w: inner, h: room * detailsLineH(font), lines: aboutPages[at] ?? [] });
    if (aboutPages.length > 1) {
      const py = footY - G - 40;
      boxes.push({ id: "page-prev", x: P, y: py, w: 140, h: 40, lines: ["Previous"] });
      boxes.push({ id: "page", x: P + 150, y: py + 10, w: inner - 300, h: 20, lines: [`${at + 1} of ${aboutPages.length}`] });
      boxes.push({ id: "page-next", x: W - P - 140, y: py, w: 140, h: 40, lines: ["Next"] });
    }
    return { width: W, height: H, boxes, aboutPages };
  }
  // The gallery: the door's own picture first, then its pictures and clips; a warned world's behind a press.
  const n = d.gallery.length;
  if (n) {
    const g: DetailsBox = { id: "gallery", x: P, y, w: inner, h: DETAILS.galleryH, lines: [] };
    boxes.push(g);
    const shown = d.gallery[Math.min(v.shot, n - 1)]!;
    if (d.heldBehindPress && !v.revealed) {
      boxes.push({ id: "reveal", x: P + inner / 2 - 130, y: y + DETAILS.galleryH / 2 - 24, w: 260, h: 48, lines: ["Show its pictures"] });
    } else if (shown.kind === "clip" && v.shots[v.shot] !== "failed" && v.shots[v.shot] !== "refused") {
      boxes.push({ id: "play", x: P + inner / 2 - 90, y: y + DETAILS.galleryH / 2 - 24, w: 180, h: 48, lines: ["Play the clip"] });
    }
    if (n > 1 && (!d.heldBehindPress || v.revealed)) {
      boxes.push({ id: "prev", x: P + 8, y: y + DETAILS.galleryH / 2 - 26, w: 52, h: 52, lines: ["‹"] });
      boxes.push({ id: "next", x: P + inner - 60, y: y + DETAILS.galleryH / 2 - 26, w: 52, h: 52, lines: ["›"] });
    }
    y += DETAILS.galleryH + 6;
    const said = d.heldBehindPress && !v.revealed ? `Held back: ${d.contentWarning || "its maker warns about what it shows"}` : `${shown.alt}${n > 1 ? ` (${v.shot + 1} of ${n})` : ""}`;
    const cap = text("caption", said, detailsFont("label"), P, y, inner, 2);
    y = cap.y + cap.h + G;
  }
  if (d.summary) {
    const s = text("summary", d.summary, detailsFont("text"), P, y, inner, DETAILS.summaryLines);
    y = s.y + s.h + G;
  }
  const cost = text("cost", v.noBuy && !d.cost.free && !d.cost.known ? DETAILS_PAID_INSIDE : costWords(d), detailsFont("button"), P, y, inner, 2);
  y = cost.y + cost.h + G / 2;
  for (const f of detailsFacts(d)) {
    if (y + detailsLineH(detailsFont("fact")) > footY - G - 44 - G) break;
    const b = text("fact", f, detailsFont("fact"), P, y, inner, 1);
    y = b.y + b.h + 2;
  }
  if (markdownToText(d.description)) boxes.push({ id: "about", x: P, y: footY - G - 44, w: inner, h: 44, lines: ["About this world"] });
  return { width: W, height: H, boxes, aboutPages };
}

const DETAILS_PRESSED: ReadonlySet<DetailsBox["id"]> = new Set<DetailsBox["id"]>(["enter", "buy", "close", "prev", "next", "play", "reveal", "about", "back", "page-prev", "page-next"]);

/** What is pressed at `x`, `y` (the panel's CSS pixels), or null. */
export function detailsAt(L: DetailsLayout, x: number, y: number): DetailsTarget | null {
  // Last drawn is on top: the gallery's arrows and buttons over the gallery.
  for (let i = L.boxes.length - 1; i >= 0; i--) {
    const b = L.boxes[i]!;
    if (DETAILS_PRESSED.has(b.id) && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id as DetailsTarget;
  }
  return null;
}

type G2 = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Drawable = CanvasImageSource;

export interface DetailsDrawOptions {
  accent: string;
  ink: string;
  glass: string;
  hot?: DetailsTarget | null;
  /** The gallery's thing that is up, decoded, where it is ready. */
  shot?: Drawable | null;
  shotState?: ShotState;
  logo?: Drawable | null;
}

/** Paint a laid-out panel onto `g`, at `DETAILS.scale`, in the menu's look. */
export function drawDetails(g: G2, L: DetailsLayout, o: DetailsDrawOptions): void {
  const k = DETAILS.scale;
  const A = rgb(o.accent);
  const I = rgb(o.ink);
  const Gl = rgb(o.glass);
  const acc = (a: number) => `rgba(${A}, ${a})`;
  const ink = (a: number) => `rgba(${I}, ${a})`;
  const R = LOOK.row;
  const round = (x: number, y: number, w: number, h: number, r: number) => {
    g.beginPath();
    g.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r);
  };
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, L.width, L.height);
  round(0, 0, L.width, L.height, LOOK.sheet.corners[0]);
  g.fillStyle = `rgba(${Gl}, 0.96)`;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = acc(LOOK.glass.edge);
  g.stroke();
  g.fillStyle = acc(1);
  g.fillRect(LOOK.sheet.corners[0], 0, L.width - 2 * LOOK.sheet.corners[0], LOOK.sheet.top.line);
  const words = (b: DetailsBox, font: string, color: string, centre = false) => {
    g.font = font;
    g.fillStyle = color;
    g.textBaseline = "middle";
    g.textAlign = centre ? "center" : "left";
    const lh = detailsLineH(font);
    const x = centre ? b.x + b.w / 2 : b.x;
    const top = centre ? b.y + b.h / 2 - (b.lines.length * lh) / 2 : b.y;
    b.lines.forEach((l, i) => g.fillText(l, x, top + i * lh + lh / 2));
    g.textAlign = "left";
  };
  const fit = (img: Drawable, b: DetailsBox, cover: boolean) => {
    const iw = (img as { width: number }).width || 1;
    const ih = (img as { height: number }).height || 1;
    const s = cover ? Math.max(b.w / iw, b.h / ih) : Math.min(b.w / iw, b.h / ih);
    const w = iw * s;
    const h = ih * s;
    g.save();
    round(b.x, b.y, b.w, b.h, R.corners);
    g.clip();
    g.drawImage(img, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h);
    g.restore();
  };
  for (const b of L.boxes) {
    switch (b.id) {
      case "title":
        words(b, detailsFont("title"), ink(1));
        break;
      case "whose":
      case "caption":
      case "page":
        words(b, detailsFont("label"), ink(0.66), b.id === "page");
        break;
      case "summary":
      case "about-text":
        words(b, detailsFont("text"), ink(0.9));
        break;
      case "fact":
        words(b, detailsFont("fact"), ink(0.78));
        break;
      case "cost":
        words(b, detailsFont("button"), acc(1));
        break;
      case "logo":
        if (o.logo) fit(o.logo, b, false);
        break;
      case "gallery": {
        round(b.x, b.y, b.w, b.h, R.corners);
        g.fillStyle = ink(0.06);
        g.fill();
        const reveal = L.boxes.some((x) => x.id === "reveal");
        if (!reveal && o.shot && o.shotState === "ready") fit(o.shot, b, true);
        else if (!reveal) {
          const said = o.shotState === "failed" ? "This one couldn't be checked, so it isn't shown" : o.shotState === "refused" ? "This one is at an address this page won't fetch" : L.boxes.some((x) => x.id === "play") ? "" : "Loading…";
          if (said) words({ ...b, lines: [said] }, detailsFont("label"), ink(0.6), true);
        }
        round(b.x, b.y, b.w, b.h, R.corners);
        g.strokeStyle = acc(R.edge * 2);
        g.stroke();
        break;
      }
      default: {
        const hot = o.hot === b.id;
        const lead = b.lead === true;
        round(b.x, b.y, b.w, b.h, R.corners);
        g.fillStyle = b.id === "prev" || b.id === "next" ? `rgba(${Gl}, ${hot ? 0.9 : 0.7})` : acc(lead ? R.primaryFill : hot ? R.hoverFill : R.fill);
        g.fill();
        g.strokeStyle = acc(hot ? R.hoverEdge : lead ? R.primaryEdge : R.edge * 2);
        g.stroke();
        words(b, b.id === "prev" || b.id === "next" ? `600 ${2.4 * DT_SIZE}px ${DT_FAMILY}` : detailsFont("button"), ink(1), true);
      }
    }
  }
}

/** Loads one of a world's files: its bytes, checked, or why not. A page's own may stand in (a test, a cache). */
export type DetailsFetch = (file: { url: string; sha256: string; type: string }, use: "logo" | "media") => Promise<{ bytes: Uint8Array } | { bytes: null; why: "failed" | "refused" }>;

/** The kit's own: an address someone else wrote is fetched only where this page may fetch it unasked; then its hash and ceilings. */
export const fetchWorldFile: DetailsFetch = async (file, use) => {
  if (!mayFetchUnasked(file.url)) return { bytes: null, why: "refused" };
  const got = await fetchAtByHash(file.sha256, file.url);
  if (!got.bytes) return { bytes: null, why: "failed" };
  // The door's own picture is a preview (NSWP-04), checked by its hash; the rest by NSWP-01's ceilings too.
  if (file.type === "pano" || file.type === "flat") return { bytes: got.bytes };
  const check = checkWorldFileBytes(file as Parameters<typeof checkWorldFileBytes>[0], got.bytes, use);
  return check.ok ? { bytes: got.bytes } : { bytes: null, why: "failed" };
};

const detailsFileOf = (s: DetailsShown) => ("preview" in s ? { url: s.preview.url, sha256: s.preview.sha256, type: s.kind } : { url: s.media.url, sha256: s.media.sha256, type: s.media.type });
const DETAILS_MIME: Readonly<Record<string, string>> = { webp: "image/webp", jpeg: "image/jpeg", png: "image/png", mp4: "video/mp4", webm: "video/webm", pano: "image/webp", flat: "image/webp" };

export interface DetailsPanelOptions {
  panels: Panels;
  /**
   * The visitor's camera, and whether they are on a flat screen now (not in a headset). On a flat screen the panel
   * opens a metre ahead, as wide as the screen lets all of it be seen: full width on a phone, full height at a desk.
   * In a headset it opens 1.1 m ahead, 0.75 m wide, just below the eyes: its words about 0.9° high, as the crossing
   * card's. With no camera it opens where panels open.
   */
  camera?: THREE.PerspectiveCamera;
  flat?: () => boolean;
  /** What the page's own bars cover of a flat screen now, as shares of its height: the panel opens clear of them. */
  cover?: () => DetailsCover;
  accent?: string;
  ink?: string;
  glass?: string;
  /** How a file is loaded and checked. The kit's own (`fetchWorldFile`) unless a page hands one. */
  fetch?: DetailsFetch;
  /** Turns checked picture bytes into something to draw. The browser's own (`createImageBitmap`) unless handed one. */
  decode?: (bytes: Uint8Array, mime: string) => Promise<Drawable | null>;
  /** Measures words. A canvas's own unless handed one. */
  measure?: Measure;
}

export interface DetailsOpen {
  /** Going through: the same as through the door. */
  onEnter(d: WorldDetails): void;
  /** Buying one of its listings (the cheapest, as shown). */
  onBuy?(price: DetailsPrice, d: WorldDetails): void;
  onClose?(): void;
  /** Said in place of its details while they are read: `update` puts it away. */
  standing?: string;
}

export interface DetailsHandle {
  readonly panel: Panel;
  /** What is drawn, for a test to read: the layout and the gallery's states. */
  readonly view: () => { layout: DetailsLayout; view: DetailsView };
  /** New details for the same world: a price read late, say. `standing`: said in their place (see `DetailsOpen`). */
  update(d: WorldDetails, standing?: string): void;
  /** Press a target, as a visitor would: for a test, and for a page's own keys. */
  press(t: DetailsTarget): void;
  close(): void;
}

export interface DetailsPanel {
  /** Open a world's details, in front of the visitor. One at a time: opening another puts the last away. */
  open(d: WorldDetails, on: DetailsOpen): DetailsHandle;
  readonly current: DetailsHandle | null;
}

/** The panel's bar, its gaps and its frame, as a share of its width, over what it shows (panels.ts). */
const DETAILS_FRAME = 0.11;

type DetailsPlace = { position: [number, number, number]; yaw: number; pitch: number; width: number };

/** Where the visitor's head is and which way they face, level. */
const detailsAhead = (camera: THREE.PerspectiveCamera) => {
  camera.updateMatrixWorld(true);
  const head = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
  const dir = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
  dir.y = 0;
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
  dir.normalize();
  // `|| 0`: straight ahead is 0, never -0.
  return { head, dir, yaw: THREE.MathUtils.radToDeg(Math.atan2(-dir.x, -dir.z)) || 0 };
};

/** Where the panel goes in a headset: 1.1 m ahead, 0.75 m wide, its middle just below the eyes. */
export function detailsHeadsetPlace(camera: THREE.PerspectiveCamera): DetailsPlace {
  const { head, dir, yaw } = detailsAhead(camera);
  return { position: [head.x + dir.x * 1.1, head.y - 0.1, head.z + dir.z * 1.1], yaw, pitch: 0, width: 0.75 };
}

/** How much of each edge of the screen the page's own bars cover, as a share of it (0 to 1). */
export interface DetailsCover {
  top: number;
  bottom: number;
}

/**
 * Where the panel goes on a flat screen: a metre along the view, square to it whether they look level, up at a door's
 * title or down, and as large as the part of the screen no bar covers lets all of it be seen.
 */
export function detailsFlatPlace(camera: THREE.PerspectiveCamera, distance = 1, cover: DetailsCover = { top: 0, bottom: 0 }): DetailsPlace {
  const { head, yaw } = detailsAhead(camera);
  const looks = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
  const pitch = THREE.MathUtils.radToDeg(Math.asin(Math.min(1, Math.max(-1, looks.y)))) || 0;
  const v = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  // A bar over more than a third of the screen is a menu that is up: not made room for.
  const top = Math.min(0.34, Math.max(0, cover.top));
  const bottom = Math.min(0.34, Math.max(0, cover.bottom));
  const free = 1 - top - bottom;
  const width = Math.min(2 * distance * v * camera.aspect * 0.96, (2 * distance * v * free * 0.92) / (DETAILS.height / DETAILS.width + DETAILS_FRAME));
  const at = new THREE.Vector3(0, distance * v * (bottom - top), -distance).applyEuler(new THREE.Euler(THREE.MathUtils.degToRad(pitch), THREE.MathUtils.degToRad(yaw), 0, "YXZ"));
  return { position: [head.x + at.x, head.y + at.y, head.z + at.z], yaw, pitch, width };
}

const detailsDecode = async (bytes: Uint8Array, mime: string): Promise<Drawable | null> => {
  if (typeof createImageBitmap !== "function") return null;
  try {
    return await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }));
  } catch {
    return null;
  }
};

/** The details panel, hung through the page's panels. */
export function createDetailsPanel(o: DetailsPanelOptions): DetailsPanel {
  const fetchFile = o.fetch ?? fetchWorldFile;
  const decode = o.decode ?? detailsDecode;
  const accent = o.accent ?? "#7fd8ff";
  const inkColor = o.ink ?? "#eef6ff";
  const glass = o.glass ?? "#0b1020";
  let current: DetailsHandle | null = null;
  const canvas: HTMLCanvasElement | OffscreenCanvas | null =
    typeof OffscreenCanvas === "function" ? new OffscreenCanvas(DETAILS.width * DETAILS.scale, DETAILS.height * DETAILS.scale)
    : typeof document !== "undefined" ? Object.assign(document.createElement("canvas"), { width: DETAILS.width * DETAILS.scale, height: DETAILS.height * DETAILS.scale })
    : null;
  const g = (canvas?.getContext("2d") ?? null) as G2 | null;
  const measure: Measure = o.measure ?? ((t, f) => (g ? ((g.font = f), g.measureText(t).width) : t.length * Number.parseFloat(f.split(" ")[1]!) * 0.55));
  const texture = new THREE.CanvasTexture(canvas as never);
  texture.colorSpace = THREE.SRGBColorSpace;

  function open(details: WorldDetails, on: DetailsOpen): DetailsHandle {
    current?.close();
    let d = details;
    let closed = false;
    const view: DetailsView = { details: d, page: "main", shot: 0, shots: d.gallery.map(() => "loading"), revealed: false, aboutPage: 0, logo: false, ...(on.standing ? { standing: on.standing } : {}), ...(on.onBuy ? {} : { noBuy: true }) };
    const shots = view.shots as ShotState[];
    const decoded = new Map<number, Drawable>();
    const clips = new Map<number, string>();
    let logo: Drawable | null = null;
    let layout = layDetails(view, measure);
    let hot: DetailsTarget | null = null;
    const draw = () => {
      if (closed) return;
      layout = layDetails(view, measure);
      if (g) drawDetails(g, layout, { accent, ink: inkColor, glass, hot, shot: decoded.get(view.shot) ?? null, shotState: shots[view.shot], logo });
      texture.needsUpdate = true;
    };
    // Each thing of the gallery, loaded when it is first up (and the next one, so stepping on is quick).
    const loading = new Set<number>();
    // Which gallery these are of: another announcement's may come (`update`), and what was on its way is then not for it.
    let galleryOf = 0;
    const load = (i: number) => {
      const mine = galleryOf;
      const s = d.gallery[i];
      if (!s || loading.has(i) || (d.heldBehindPress && !view.revealed)) return;
      loading.add(i);
      const file = detailsFileOf(s);
      void fetchFile(file, "media").then(async (got) => {
        if (closed || mine !== galleryOf) return;
        if (!got.bytes) shots[i] = got.why;
        else if (s.kind === "clip") {
          clips.set(i, URL.createObjectURL(new Blob([got.bytes as BlobPart], { type: DETAILS_MIME[file.type] ?? "video/mp4" })));
          shots[i] = "ready";
        } else {
          const img = await decode(got.bytes, DETAILS_MIME[file.type] ?? "image/webp");
          if (closed || mine !== galleryOf) return;
          if (img) decoded.set(i, img);
          shots[i] = img ? "ready" : "failed";
        }
        draw();
      });
    };
    let logoAsked = false;
    const loadLogo = () => {
      if (logoAsked || !d.logo || d.logo.type === "glb") return;
      logoAsked = true;
      const file = d.logo;
      void fetchFile(file, "logo").then(async (got) => {
        if (closed || !got.bytes) return;
        logo = await decode(got.bytes, DETAILS_MIME[file.type] ?? "image/png");
        view.logo = !!logo;
        draw();
      });
    };
    const showShot = (i: number) => {
      const n = d.gallery.length;
      if (!n) return draw();
      view.shot = ((i % n) + n) % n;
      load(view.shot);
      load((view.shot + 1) % n);
      draw();
    };
    const panel = o.panels.open(
      {
        kind: "custom",
        title: "World details",
        texture,
        aspect: DETAILS.width / DETAILS.height,
        onPress(x, y) {
          const t = detailsAt(layout, x * DETAILS.width, y * DETAILS.height);
          // Leaving for the world, or buying it, is meant: never the click that only brought the mouse back (fps.ts).
          if (t && !((t === "enter" || t === "buy") && takingMouse())) handle.press(t);
        },
        // Leaving for the world, buying it and showing what its maker warns of are pressed on themselves, never by a near miss.
        buttons: () =>
          layout.boxes
            .filter((b) => DETAILS_PRESSED.has(b.id))
            .map((b) => ({ id: b.id, x: b.x / DETAILS.width, y: b.y / DETAILS.height, w: b.w / DETAILS.width, h: b.h / DETAILS.height, careful: b.id === "enter" || b.id === "buy" || b.id === "reveal" })),
        onClose() {
          if (closed) return;
          closed = true;
          for (const u of clips.values()) URL.revokeObjectURL(u);
          if (current === handle) current = null;
          on.onClose?.();
        },
      },
      { keep: false, ...(o.camera ? { place: (o.flat?.() ?? true) ? detailsFlatPlace(o.camera, 1, o.cover?.()) : detailsHeadsetPlace(o.camera) } : {}) },
    );
    const handle: DetailsHandle = {
      panel,
      view: () => ({ layout, view }),
      update(next, standing) {
        if (closed) return;
        const files = (w: WorldDetails) => w.gallery.map((s) => detailsFileOf(s).sha256).join();
        if (files(next) !== files(d)) {
          galleryOf++;
          loading.clear();
          decoded.clear();
          for (const u of clips.values()) URL.revokeObjectURL(u);
          clips.clear();
          shots.splice(0, shots.length, ...next.gallery.map(() => "loading" as const));
          view.shot = 0;
        }
        d = next;
        view.details = next;
        if (standing) view.standing = standing;
        else delete view.standing;
        loadLogo();
        showShot(view.shot);
      },
      press(t) {
        if (closed) return;
        switch (t) {
          case "enter":
            on.onEnter(d);
            return;
          case "buy":
            if (!d.cost.free && d.cost.known && d.cost.prices[0]) on.onBuy?.(d.cost.prices[0], d);
            return;
          case "close":
            handle.close();
            return;
          case "prev":
            return showShot(view.shot - 1);
          case "next":
            return showShot(view.shot + 1);
          case "reveal":
            view.revealed = true;
            return showShot(view.shot);
          case "play": {
            const url = clips.get(view.shot);
            const s = d.gallery[view.shot];
            if (url && s?.kind === "clip") o.panels.open({ kind: "video", title: s.alt || `${d.title}: a clip`, src: url }, { keep: false });
            return;
          }
          case "about":
            view.page = "about";
            view.aboutPage = 0;
            return draw();
          case "back":
            view.page = "main";
            return draw();
          case "page-prev":
            view.aboutPage = Math.max(0, view.aboutPage - 1);
            return draw();
          case "page-next":
            view.aboutPage = Math.min(layout.aboutPages.length - 1, view.aboutPage + 1);
            return draw();
        }
      },
      close() {
        if (!closed) panel.close();
      },
    };
    current = handle;
    showShot(0);
    loadLogo();
    return handle;
  }

  return {
    open,
    get current() {
      return current;
    },
  };
}
